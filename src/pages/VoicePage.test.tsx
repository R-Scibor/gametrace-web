import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';
import { test, expect, beforeEach, vi } from 'vitest';
import { VoicePage } from './VoicePage';
import { renderAppRoutes, resetStores } from '../../test/utils';

const voiceMock = vi.hoisted(() => ({ denyPermission: false, noMicrophone: false }));

vi.mock('../hooks/useVoiceRecord', () => {
  class VoicePermissionError extends Error {
    constructor() {
      super('PERMISSION_DENIED');
      this.name = 'VoicePermissionError';
    }
  }

  class VoiceMicrophoneError extends Error {
    constructor(reason: string) {
      super(reason);
      this.name = 'VoiceMicrophoneError';
    }
  }

  return {
    VoicePermissionError,
    VoiceMicrophoneError,
    useVoiceRecord: () => {
    const [isRecording, setIsRecording] = React.useState(false);
    return {
      isRecording,
      start: async () => {
        if (voiceMock.denyPermission) {
          throw new VoicePermissionError();
        }
        if (voiceMock.noMicrophone) {
          throw new VoiceMicrophoneError('NotFoundError');
        }
        setIsRecording(true);
      },
      stop: async () => {
        setIsRecording(false);
        return new Blob(['audio'], { type: 'audio/webm' });
      },
    };
  },
  };
});

beforeEach(() => {
  resetStores();
  voiceMock.denyPermission = false;
  voiceMock.noMicrophone = false;
});

function renderVoice() {
  return renderAppRoutes(
    <>
      <Route path="/voice" element={<VoicePage />} />
      <Route path="/sessions/new" element={<div data-testid="session-form">Session Form</div>} />
    </>,
    { route: '/voice' },
  );
}

test('VoicePage renders recording UI', async () => {
  renderVoice();

  expect(await screen.findByRole('button', { name: 'ROZPOCZNIJ NAGRYWANIE' })).toBeInTheDocument();
});

test('VoicePage shows permission error when mic is blocked', async () => {
  voiceMock.denyPermission = true;
  const user = userEvent.setup();
  renderVoice();

  const startBtn = await screen.findByRole('button', { name: 'ROZPOCZNIJ NAGRYWANIE' });
  await user.click(startBtn);

  expect(await screen.findByText('Zezwól na mikrofon w ustawieniach przeglądarki.')).toBeInTheDocument();
});

test('VoicePage says no microphone instead of a connection error when no mic is found', async () => {
  voiceMock.noMicrophone = true;
  const user = userEvent.setup();
  renderVoice();

  await user.click(await screen.findByRole('button', { name: 'ROZPOCZNIJ NAGRYWANIE' }));

  expect(await screen.findByText('BRAK MIKROFONU')).toBeInTheDocument();
  expect(screen.queryByText('BŁĄD POŁĄCZENIA')).not.toBeInTheDocument();
});

test('VoicePage record flow transcribes and navigates to session form', async () => {
  const user = userEvent.setup();
  renderVoice();

  const startBtn = await screen.findByRole('button', { name: 'ROZPOCZNIJ NAGRYWANIE' });
  await user.click(startBtn);
  await user.click(screen.getByRole('button', { name: 'ZAKOŃCZ I PRZETWÓRZ' }));

  expect(await screen.findByTestId('session-form')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByTestId('session-form')).toBeInTheDocument());
});