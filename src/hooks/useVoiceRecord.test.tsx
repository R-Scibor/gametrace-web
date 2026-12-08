import { renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useVoiceRecord, VoiceMicrophoneError } from './useVoiceRecord';

const original = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');

afterEach(() => {
  if (original) Object.defineProperty(navigator, 'mediaDevices', original);
});

test.each(['SecurityError', 'NotFoundError'])(
  'classifies getUserMedia %s as a microphone error',
  async (name) => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockRejectedValue(new DOMException('x', name)) },
    });
    const { result } = renderHook(() => useVoiceRecord());
    await expect(result.current.start()).rejects.toBeInstanceOf(VoiceMicrophoneError);
  },
);
