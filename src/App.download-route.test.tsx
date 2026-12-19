import { screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test } from 'vitest';
import App from './App';
import { renderWithProviders, resetStores } from '../test/utils';

beforeEach(() => {
  resetStores();
});

test('full App: unauthenticated /download stays on download hub (not /welcome)', async () => {
  renderWithProviders(<App />, { route: '/download', authenticated: false });

  await waitFor(() => {
    expect(screen.getByRole('heading', { level: 1, name: /pobierz aplikację/i })).toBeInTheDocument();
  });
  expect(screen.queryByRole('heading', { name: /każda godzina gry/i })).not.toBeInTheDocument();
});

test('full App: unauthenticated /download/ stays on download hub (not /welcome)', async () => {
  renderWithProviders(<App />, { route: '/download/', authenticated: false });

  await waitFor(() => {
    expect(screen.getByRole('heading', { level: 1, name: /pobierz aplikację/i })).toBeInTheDocument();
  });
  expect(screen.queryByRole('heading', { name: /każda godzina gry/i })).not.toBeInTheDocument();
});

test('full App: unauthenticated / renders landing page directly', async () => {
  renderWithProviders(<App />, { route: '/', authenticated: false });

  await waitFor(() => {
    expect(screen.getByRole('heading', { level: 1, name: /każda godzina gry/i })).toBeInTheDocument();
  });
});

test('full App: /welcome redirects to / preserving query params', async () => {
  renderWithProviders(<App />, { route: '/welcome?onboarding=1', authenticated: false });

  await waitFor(() => {
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

test('full App: unauthenticated /app is redirected to / via ProtectedRoute', async () => {
  renderWithProviders(<App />, { route: '/app', authenticated: false });

  await waitFor(() => {
    expect(screen.getByRole('heading', { level: 1, name: /każda godzina gry/i })).toBeInTheDocument();
  });
});
