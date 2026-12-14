import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Camera, Check, Mic, Pause, Play, RotateCcw, Square, Video, X } from 'lucide-react';
import { formatBytes } from '../storage/assetManager';

interface RecorderModalProps {
  open: boolean;
  initialMode: 'audio' | 'video';
  onSaveRecording: (blob: Blob, kind: 'audio' | 'video', title: string, mimeType: string) => Promise<void>;
  onClose: () => void;
}

const AUDIO_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];

const VIDEO_MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
];

function pickSupportedMimeType(kind: 'audio' | 'video'): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const list = kind === 'audio' ? AUDIO_MIME_CANDIDATES : VIDEO_MIME_CANDIDATES;
  for (const mime of list) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore invalid mime query
    }
  }
  return '';
}

function formatDuration(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function explainDeviceError(err: unknown, kind: 'audio' | 'video'): string {
  const target = kind === 'audio' ? 'microphone' : 'camera and microphone';
  if (err instanceof DOMException || err instanceof Error) {
    const name = err.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return `Permission to use your ${target} was refused. Open your browser's site settings (lock or camera icon in the address bar), allow ${target} access, then click Retry.`;
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return `No ${target} was found on this device. Connect a ${target} and click Retry.`;
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return `Your ${target} is currently busy in another app or tab. Close the other app using it and click Retry.`;
    }
    if (name === 'SecurityError') {
      return `Recording is blocked in this browser frame. Open the app in a secure HTTPS tab with ${target} permissions allowed.`;
    }
    return `Could not start ${kind} recording (${err.message}). Check your device permissions and try again.`;
  }
  return `Could not access your ${target}. Check browser permissions and try again.`;
}

export const RecorderModal: React.FC<RecorderModalProps> = ({
  open,
  initialMode,
  onSaveRecording,
  onClose,
}) => {
  const [mode, setMode] = useState<'audio' | 'video'>(initialMode);
  const [status, setStatus] = useState<'idle' | 'preparing' | 'recording' | 'paused' | 'recorded'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [level, setLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState<string>('audio/webm');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const supportedAudioMime = useMemo(() => pickSupportedMimeType('audio'), []);
  const supportedVideoMime = useMemo(() => pickSupportedMimeType('video'), []);
  const canRecordApi =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const stopHardwareAndTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (analyserRafRef.current !== null) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setLevel(0);
  }, []);

  const clearRecordedPreview = useCallback(() => {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedUrl(null);
    setRecordedBlob(null);
  }, [recordedUrl]);

  useEffect(() => {
    if (!open) {
      stopHardwareAndTimers();
      clearRecordedPreview();
      setStatus('idle');
      setErrorMsg(null);
      setElapsedSec(0);
      return;
    }
    setMode(initialMode);
    setStatus('idle');
    setErrorMsg(null);
    setElapsedSec(0);
    const stamp = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    setTitle(initialMode === 'audio' ? `Audio note (${stamp})` : `Video clip (${stamp})`);
  }, [open, initialMode, stopHardwareAndTimers, clearRecordedPreview]);

  // Always release hardware on unmount
  useEffect(() => {
    return () => {
      stopHardwareAndTimers();
    };
  }, [stopHardwareAndTimers]);

  const startRecording = async () => {
    if (!canRecordApi) {
      setErrorMsg(
        'This browser does not support MediaRecorder audio/video capture. Try a recent version of Chrome, Edge, or Firefox.',
      );
      return;
    }
    clearRecordedPreview();
    stopHardwareAndTimers();
    setErrorMsg(null);
    setStatus('preparing');
    setElapsedSec(0);

    try {
      const constraints: MediaStreamConstraints =
        mode === 'audio'
          ? { audio: true, video: false }
          : { audio: true, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (mode === 'video' && liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        void liveVideoRef.current.play().catch(() => {});
      }

      // Live audio level meter
      try {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tickMeter = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          setLevel(Math.min(1, (sum / Math.max(1, data.length)) / 96));
          analyserRafRef.current = requestAnimationFrame(tickMeter);
        };
        analyserRafRef.current = requestAnimationFrame(tickMeter);
      } catch {
        // level meter is optional
      }

      const preferredMime = mode === 'audio' ? supportedAudioMime : supportedVideoMime;
      const recorder =
        preferredMime && preferredMime.length > 0
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onerror = () => {
        setErrorMsg(`Recording interrupted unexpectedly. Please try recording again.`);
        stopHardwareAndTimers();
        setStatus('idle');
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType || preferredMime || (mode === 'audio' ? 'audio/webm' : 'video/webm');
        const blob = new Blob(chunksRef.current, { type: mime });
        chunksRef.current = [];
        // Release camera & microphone tracks immediately after stopping
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        if (liveVideoRef.current) liveVideoRef.current.srcObject = null;
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        if (analyserRafRef.current !== null) {
          cancelAnimationFrame(analyserRafRef.current);
          analyserRafRef.current = null;
        }
        if (audioCtxRef.current) {
          void audioCtxRef.current.close().catch(() => {});
          audioCtxRef.current = null;
        }
        setLevel(0);

        if (blob.size > 0) {
          setRecordedMime(mime);
          setRecordedBlob(blob);
          setRecordedUrl(URL.createObjectURL(blob));
          setStatus('recorded');
        } else {
          setErrorMsg('No audio or video data was captured. Please try again.');
          setStatus('idle');
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setStatus('recording');
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      stopHardwareAndTimers();
      setStatus('idle');
      setErrorMsg(explainDeviceError(err, mode));
    }
  };

  const pauseOrResume = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setStatus('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      timerRef.current = window.setInterval(() => setElapsedSec((p) => p + 1), 1000);
      setStatus('recording');
    }
  };

  const finishRecording = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      stopHardwareAndTimers();
    }
  };

  const handleSave = async () => {
    if (!recordedBlob || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const stamp = new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
      const finalTitle =
        title.trim() || (mode === 'audio' ? `Audio note (${stamp})` : `Video clip (${stamp})`);
      await onSaveRecording(recordedBlob, mode, finalTitle, recordedMime);
      clearRecordedPreview();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save recording to storage.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const activeFormatLabel =
    mode === 'audio'
      ? supportedAudioMime || 'Browser default audio'
      : supportedVideoMime || 'Browser default video';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Record audio or video"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)] text-[var(--ink-text)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--ink-border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            {mode === 'audio' ? (
              <Mic className="h-5 w-5 text-[var(--ink-accent)]" />
            ) : (
              <Video className="h-5 w-5 text-[var(--ink-accent)]" />
            )}
            <h2 className="text-base font-semibold">
              {mode === 'audio' ? 'Record microphone audio' : 'Record webcam video'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopHardwareAndTimers();
              onClose();
            }}
            aria-label="Close recorder"
            className="rounded-lg p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {/* Switch audio / video when idle */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-0.5 text-xs">
              <button
                type="button"
                disabled={status === 'recording' || status === 'paused' || status === 'preparing'}
                onClick={() => {
                  clearRecordedPreview();
                  setMode('audio');
                  setErrorMsg(null);
                  setStatus('idle');
                  setTitle(`Audio note (${new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })})`);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium disabled:opacity-50 ${
                  mode === 'audio'
                    ? 'bg-[var(--ink-surface)] text-[var(--ink-accent)] shadow-xs'
                    : 'text-[var(--ink-text-muted)]'
                }`}
              >
                <Mic className="h-3.5 w-3.5" />
                <span>Audio only</span>
              </button>
              <button
                type="button"
                disabled={status === 'recording' || status === 'paused' || status === 'preparing'}
                onClick={() => {
                  clearRecordedPreview();
                  setMode('video');
                  setErrorMsg(null);
                  setStatus('idle');
                  setTitle(`Video clip (${new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })})`);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium disabled:opacity-50 ${
                  mode === 'video'
                    ? 'bg-[var(--ink-surface)] text-[var(--ink-accent)] shadow-xs'
                    : 'text-[var(--ink-text-muted)]'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Webcam video</span>
              </button>
            </div>

            <span className="text-[11px] text-[var(--ink-text-muted)]">
              Format: {activeFormatLabel}
            </span>
          </div>

          {/* Preview / capture stage */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] p-4">
            {mode === 'video' && (status === 'recording' || status === 'paused' || status === 'preparing') && (
              <video
                ref={liveVideoRef}
                muted
                playsInline
                className="mb-3 max-h-56 w-full rounded-lg bg-black object-contain"
              />
            )}

            {status === 'recorded' && recordedUrl ? (
              <div className="w-full space-y-3">
                {mode === 'audio' ? (
                  <audio controls src={recordedUrl} className="w-full" />
                ) : (
                  <video controls playsInline src={recordedUrl} className="max-h-60 w-full rounded-lg bg-black object-contain" />
                )}
                <div className="flex items-center justify-between text-xs text-[var(--ink-text-muted)]">
                  <span>Duration: {formatDuration(elapsedSec)}</span>
                  {recordedBlob && <span>Size: {formatBytes(recordedBlob.size)}</span>}
                </div>
              </div>
            ) : (
              <div className="flex w-full flex-col items-center gap-3 py-3">
                <div className="font-mono text-2xl font-bold tabular-nums">
                  {formatDuration(elapsedSec)}
                </div>
                {/* Audio level bar */}
                <div className="h-2.5 w-52 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-[var(--ink-accent)] transition-all duration-75"
                    style={{ width: `${Math.max(4, Math.round(level * 100))}%` }}
                  />
                </div>
                <p className="text-xs text-[var(--ink-text-muted)]">
                  {status === 'idle' &&
                    (mode === 'audio'
                      ? 'Click Start recording to capture from your microphone.'
                      : 'Click Start recording to open your webcam and microphone.')}
                  {status === 'preparing' && 'Requesting device access…'}
                  {status === 'recording' && 'Recording in progress… Hardware is released automatically on Stop.'}
                  {status === 'paused' && 'Recording paused.'}
                </p>
              </div>
            )}
          </div>

          {status === 'recorded' && (
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-[var(--ink-text-muted)]">
                Recording title
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-3 py-2 text-sm focus:border-[var(--ink-accent)] focus:outline-none"
              />
            </label>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-[var(--ink-danger)]/40 bg-[var(--ink-danger)]/10 p-3 text-xs text-[var(--ink-danger)]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p>{errorMsg}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ink-border)] px-5 py-3">
          {status === 'idle' && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--ink-border)] px-4 py-1.5 text-sm font-medium hover:bg-[var(--ink-surface-muted)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void startRecording()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-danger)] px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-white" />
                <span>{errorMsg ? 'Retry recording' : 'Start recording'}</span>
              </button>
            </>
          )}

          {(status === 'preparing' || status === 'recording' || status === 'paused') && (
            <>
              <button
                type="button"
                onClick={pauseOrResume}
                disabled={status === 'preparing'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-3.5 py-1.5 text-sm font-medium hover:bg-[var(--ink-surface-muted)] disabled:opacity-40"
              >
                {status === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                <span>{status === 'paused' ? 'Resume' : 'Pause'}</span>
              </button>
              <button
                type="button"
                onClick={finishRecording}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop & preview</span>
              </button>
            </>
          )}

          {status === 'recorded' && (
            <>
              <button
                type="button"
                onClick={() => {
                  clearRecordedPreview();
                  setStatus('idle');
                  setElapsedSec(0);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ink-border)] px-3.5 py-1.5 text-sm font-medium hover:bg-[var(--ink-surface-muted)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Record again</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-4 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                <span>{saving ? 'Saving…' : 'Insert onto page'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
