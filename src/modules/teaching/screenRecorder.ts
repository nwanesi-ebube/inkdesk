export function isScreenRecordingSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function') &&
    typeof MediaRecorder !== 'undefined'
  );
}

export function chooseScreenRecordingMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=h264,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore unsupported check
    }
  }
  return '';
}

export function getExtensionForVideoMime(mimeType: string): string {
  return mimeType.includes('mp4') ? 'mp4' : 'webm';
}

export function formatDisplayCaptureError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
      return 'Screen recording was cancelled or blocked by browser permissions. Allow screen sharing (and microphone if enabled) when prompted, then try again.';
    }
    if (err.name === 'NotFoundError') {
      return 'No screen or capture source was available to record.';
    }
    if (err.name === 'NotReadableError' || err.name === 'AbortError') {
      return 'The screen capture stream could not be started or was interrupted by the browser.';
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Could not start screen recording in this browser window.';
}

export interface ScreenCaptureSession {
  displayStream: MediaStream;
  micStream: MediaStream | null;
  composedStream: MediaStream;
  micWarning: string | null;
  cleanup: () => void;
}

export async function openScreenAndMicStreams(
  includeMic: boolean,
): Promise<ScreenCaptureSession> {
  if (!isScreenRecordingSupported()) {
    throw new Error('Screen recording is not supported in this browser.');
  }

  const displayStream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: { ideal: 30 } },
    audio: true,
  });

  let micStream: MediaStream | null = null;
  let micWarning: string | null = null;

  if (includeMic && navigator.mediaDevices?.getUserMedia) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch (err) {
      micWarning =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission was refused — recording screen without microphone audio.'
          : 'Microphone could not be accessed — recording screen without microphone audio.';
      micStream = null;
    }
  }

  const composed = new MediaStream();
  for (const vt of displayStream.getVideoTracks()) {
    composed.addTrack(vt);
  }

  const displayAudioTracks = displayStream.getAudioTracks();
  const micAudioTracks = micStream ? micStream.getAudioTracks() : [];

  let audioCtx: AudioContext | null = null;
  if (displayAudioTracks.length > 0 && micAudioTracks.length > 0 && typeof AudioContext !== 'undefined') {
    try {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      const dispSrc = audioCtx.createMediaStreamSource(new MediaStream(displayAudioTracks));
      const micSrc = audioCtx.createMediaStreamSource(new MediaStream(micAudioTracks));
      dispSrc.connect(dest);
      micSrc.connect(dest);
      for (const mixedTrack of dest.stream.getAudioTracks()) {
        composed.addTrack(mixedTrack);
      }
    } catch {
      for (const t of micAudioTracks) composed.addTrack(t);
    }
  } else if (micAudioTracks.length > 0) {
    for (const t of micAudioTracks) composed.addTrack(t);
  } else if (displayAudioTracks.length > 0) {
    for (const t of displayAudioTracks) composed.addTrack(t);
  }

  const cleanup = () => {
    for (const track of composed.getTracks()) {
      try {
        track.stop();
      } catch {
        // ignore
      }
    }
    for (const track of displayStream.getTracks()) {
      try {
        track.stop();
      } catch {
        // ignore
      }
    }
    if (micStream) {
      for (const track of micStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => undefined);
    }
  };

  return {
    displayStream,
    micStream,
    composedStream: composed,
    micWarning,
    cleanup,
  };
}
