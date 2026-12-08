import { useCallback, useRef, useState } from 'react';

export class VoicePermissionError extends Error {
  constructor() {
    super('PERMISSION_DENIED');
    this.name = 'VoicePermissionError';
  }
}

/** No microphone, unsupported browser, or the device is busy/unreadable. Not a network problem. */
export class VoiceMicrophoneError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'VoiceMicrophoneError';
  }
}

const MIC_UNAVAILABLE = new Set([
  'NotFoundError',
  'NotReadableError',
  'NotSupportedError',
  'OverconstrainedError',
  'AbortError',
  // Blocked by permissions policy or an insecure context.
  'SecurityError',
]);

export function useVoiceRecord() {
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new VoiceMicrophoneError('UNSUPPORTED');
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        throw new VoicePermissionError();
      }
      if (err instanceof DOMException && MIC_UNAVAILABLE.has(err.name)) {
        throw new VoiceMicrophoneError(err.name);
      }
      throw err;
    }

    streamRef.current = stream;
    chunksRef.current = [];

    const mimeType = MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.start();
    recorderRef.current = recorder;
    setIsRecording(true);
  }, []);

  const stop = useCallback((): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const recorder = recorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        reject(new Error('NOT_RECORDING'));
        return;
      }

      recorder.onstop = () => {
        const type = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        recorderRef.current = null;
        chunksRef.current = [];
        setIsRecording(false);
        resolve(blob);
      };

      recorder.onerror = () => reject(new Error('RECORDING_FAILED'));
      recorder.stop();
    });
  }, []);

  return { isRecording, start, stop };
}