import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Circle,
  Download,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Square,
  Video,
  X,
} from 'lucide-react';
import { triggerBlobDownload } from '../storage/assetManager';
import {
  chooseScreenRecordingMimeType,
  formatDisplayCaptureError,
  getExtensionForVideoMime,
  isScreenRecordingSupported,
  openScreenAndMicStreams,
  type ScreenCaptureSession,
} from './screenRecorder';

interface ScreenRecorderBarProps {
  open: boolean;
  onClose: () => void;
}

type RecorderPhase = 'idle' | 'recording' | 'paused' | 'ready';

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ScreenRecorderBar: React.FC<ScreenRecorderBarProps> = ({ open, onClose }) => {
  const supported = isScreenRecordingSupported();
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [includeMic, setIncludeMic] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState<string>('video/webm');

  const sessionRef = useRef<ScreenCaptureSession | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef(0);
  const segmentStartRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopStreamsAndRecorder = () => {
    clearTimer();
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (sessionRef.current) {
      sessionRef.current.cleanup();
      sessionRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopStreamsAndRecorder();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!recordedUrl) return;
    return () => URL.revokeObjectURL(recordedUrl);
  }, [recordedUrl]);

  if (!open || !supported) return null;

  const startTimer = () => {
    clearTimer();
    segmentStartRef.current = Date.now();
    timerRef.current = window.setInterval(() => {
      if (segmentStartRef.current !== null) {
        setElapsedMs(accumulatedMsRef.current + (Date.now() - segmentStartRef.current));
      }
    }, 250);
  };

  const handleStart = async () => {
    setErrorMsg(null);
    setWarningMsg(null);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    setRecordedBlob(null);
    chunksRef.current = [];
    accumulatedMsRef.current = 0;
    setElapsedMs(0);

    try {
      const session = await openScreenAndMicStreams(includeMic);
      sessionRef.current = session;
      if (session.micWarning) setWarningMsg(session.micWarning);

      const mimeType = chooseScreenRecordingMimeType();
      const recorder = mimeType
        ? new MediaRecorder(session.composedStream, { mimeType })
        : new MediaRecorder(session.composedStream);
      recorderRef.current = recorder;

      const resolvedMime = recorder.mimeType || mimeType || 'video/webm';
      setRecordedMime(resolvedMime);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        setErrorMsg('The browser screen recorder encountered an error while capturing.');
        stopStreamsAndRecorder();
        setPhase('idle');
      };

      recorder.onstop = () => {
        clearTimer();
        if (segmentStartRef.current !== null) {
          accumulatedMsRef.current += Date.now() - segmentStartRef.current;
          segmentStartRef.current = null;
          setElapsedMs(accumulatedMsRef.current);
        }
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        if (blob.size > 0) {
          setRecordedBlob(blob);
          setRecordedUrl(URL.createObjectURL(blob));
          setPhase('ready');
        } else {
          setPhase('idle');
        }
        if (sessionRef.current) {
          sessionRef.current.cleanup();
          sessionRef.current = null;
        }
        recorderRef.current = null;
      };

      // Stop cleanly if the user clicks the browser's built-in "Stop sharing" banner
      const firstVideo = session.displayStream.getVideoTracks()[0];
      if (firstVideo) {
        firstVideo.onended = () => {
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
        };
      }

      recorder.start(500);
      setPhase('recording');
      startTimer();
    } catch (err) {
      setErrorMsg(formatDisplayCaptureError(err));
      setPhase('idle');
    }
  };

  const handlePauseResume = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      clearTimer();
      if (segmentStartRef.current !== null) {
        accumulatedMsRef.current += Date.now() - segmentStartRef.current;
        segmentStartRef.current = null;
        setElapsedMs(accumulatedMsRef.current);
      }
      setPhase('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      setPhase('recording');
      startTimer();
    }
  };

  const handleStop = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      stopStreamsAndRecorder();
      setPhase('idle');
    }
  };

  const handleDownload = () => {
    if (!recordedBlob) return;
    const ext = getExtensionForVideoMime(recordedMime);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    triggerBlobDownload(recordedBlob, `inkdesk-lesson-${stamp}.${ext}`);
  };

  const handleReset = () => {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedUrl(null);
    setRecordedBlob(null);
    setElapsedMs(0);
    accumulatedMsRef.current = 0;
    setErrorMsg(null);
    setWarningMsg(null);
    setPhase('idle');
  };

  const handleClose = () => {
    stopStreamsAndRecorder();
    onClose();
  };

  return (
    <div
      role="region"
      aria-label="Screen recorder"
      className="fixed right-4 bottom-16 z-50 w-80 max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--ink-border)] bg-[var(--ink-surface)]/95 p-3.5 text-xs text-[var(--ink-text)] shadow-2xl backdrop-blur-md"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold">
          <Video className="h-4 w-4 text-[var(--ink-accent)]" />
          <span>Screen &amp; Mic Recorder</span>
        </div>
        <button
          type="button"
          onClick={handleClose}
          title="Close recorder"
          aria-label="Close screen recorder"
          className="rounded p-1 text-[var(--ink-text-muted)] hover:bg-[var(--ink-surface-muted)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {errorMsg && (
        <div className="mb-2.5 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-2 text-[11px] text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {warningMsg && (
        <p className="mb-2 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
          {warningMsg}
        </p>
      )}

      {phase === 'idle' && (
        <div className="space-y-2.5">
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-2.5 py-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              {includeMic ? (
                <Mic className="h-3.5 w-3.5 text-[var(--ink-accent)]" />
              ) : (
                <MicOff className="h-3.5 w-3.5 text-[var(--ink-text-muted)]" />
              )}
              <span>Include microphone audio</span>
            </span>
            <input
              type="checkbox"
              checked={includeMic}
              onChange={(e) => setIncludeMic(e.target.checked)}
              className="accent-[var(--ink-accent)]"
            />
          </label>
          <button
            type="button"
            onClick={() => void handleStart()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#C22F2F] px-3 py-2 text-xs font-semibold text-white hover:opacity-95"
          >
            <Circle className="h-3.5 w-3.5 fill-current" />
            <span>Start recording</span>
          </button>
        </div>
      )}

      {(phase === 'recording' || phase === 'paused') && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface-muted)] px-3 py-2">
            <span className="font-semibold">
              {phase === 'paused' ? 'Paused' : 'Recording screen'}
            </span>
            <span className="font-mono text-sm font-bold tabular-nums">
              {formatElapsed(elapsedMs)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePauseResume}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--ink-surface)] px-2.5 py-1.5 font-semibold hover:border-[var(--ink-accent)]"
            >
              {phase === 'paused' ? (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-2.5 py-1.5 font-semibold text-white hover:opacity-95"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Stop</span>
            </button>
          </div>
        </div>
      )}

      {phase === 'ready' && recordedUrl && (
        <div className="space-y-2.5">
          <video
            src={recordedUrl}
            controls
            className="max-h-40 w-full rounded-lg border border-[var(--ink-border)] bg-black"
          />
          <div className="flex items-center justify-between text-[11px] text-[var(--ink-text-muted)] tabular-nums">
            <span>Duration: {formatElapsed(elapsedMs)}</span>
            {recordedBlob && <span>{(recordedBlob.size / (1024 * 1024)).toFixed(1)} MB</span>}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--ink-accent)] px-3 py-1.5 font-semibold text-white hover:opacity-95"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="Record another video"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--ink-border)] px-2.5 py-1.5 font-medium hover:border-[var(--ink-accent)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>New</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
