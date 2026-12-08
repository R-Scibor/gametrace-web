import React from 'react';
import { render, renderHook } from '@testing-library/react';
import {
  createMemoryRouter,
  createRoutesFromElements,
  MemoryRouter,
  RouterProvider,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '../src/store/authStore';
import { clearScheduledDeletion } from '../src/lib/accountDeletion';
import { resumeAuthTeardown } from '../src/lib/authTeardown';
import { useGamesStore } from '../src/store/gamesStore';
import { useLocalCoversStore } from '../src/store/localCoversStore';
import { useToastStore } from '../src/store/toastStore';
import { clearReminderDayKeys } from '../src/lib/botReminder';

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

export function resetStores() {
  useAuthStore.getState().logout();
  useToastStore.setState({ toasts: [] });
  sessionStorage.removeItem('gametrace.discord-oauth');
  useGamesStore.setState({ stale: false });
  useLocalCoversStore.setState({ covers: {} });
  localStorage.removeItem('local-covers-storage');
  localStorage.removeItem('auth-storage');
  clearReminderDayKeys();
  // Module-level flags that outlive sessionStorage.clear(), so a test that
  // mounts the scheduled screen would otherwise leak "already consumed" (or a
  // suspended teardown) into every test after it.
  clearScheduledDeletion();
  resumeAuthTeardown();
}

export function seedAuth(isAdmin = true) {
  useAuthStore.getState().login(
    'test-token',
    { discordId: '123', username: 'testuser' },
    isAdmin,
  );
}

interface RenderOptions {
  route?: string;
  authenticated?: boolean;
  queryClient?: QueryClient;
}

export function renderWithProviders(
  ui: React.ReactElement,
  { route = '/', authenticated = false, queryClient }: RenderOptions = {},
) {
  if (authenticated) {
    seedAuth();
  } else {
    useAuthStore.getState().logout();
  }

  const client = queryClient ?? createTestQueryClient();

  return {
    queryClient: client,
    ...render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

export function renderPage(
  page: React.ReactElement,
  { route = '/', authenticated = true, queryClient }: RenderOptions = {},
) {
  return renderWithProviders(page, { route, authenticated, queryClient });
}

export function renderHookWithProviders<T>(hook: () => T, queryClient?: QueryClient) {
  const client = queryClient ?? createTestQueryClient();
  return renderHook(hook, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

export function renderAppRoutes(
  routes: React.ReactNode,
  { route = '/', authenticated = true }: RenderOptions = {},
) {
  if (authenticated) seedAuth();
  const client = createTestQueryClient();
  // A data router, like the app, so `useBlocker` works in tests.
  const router = createMemoryRouter(createRoutesFromElements(<>{routes}</>), {
    initialEntries: [route],
  });
  return {
    queryClient: client,
    router,
    ...render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} useTransitions={false} />
      </QueryClientProvider>,
    ),
  };
}
/**
 * Matches the innermost element whose full text is `text`, for values split
 * across spans like a duration with separately styled h and m units.
 */
export function splitText(text: string) {
  return (_content: string, el: Element | null) =>
    el != null &&
    el.textContent === text &&
    !Array.from(el.children).some((child) => child.textContent === text);
}
