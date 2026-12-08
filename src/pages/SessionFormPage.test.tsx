import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { test, expect, beforeEach, afterEach, vi } from 'vitest';
import { SessionFormPage } from './SessionFormPage';
import { renderAppRoutes, renderWithProviders, resetStores } from '../../test/utils';
import { isoToZonedValue } from '../lib/dateTime';
import { server } from '../../test/server';
import { fixtures } from '../../test/fixtures';
import { setVoiceTranscriptPrefill } from '../lib/voicePrefill';
import { useToastStore } from '../store/toastStore';
import { SESSION_MAX_DURATION_MS } from '../lib/sessionBounds';
import i18n from '../i18n';

const FROZEN = new Date('2026-06-15T12:00:00.000Z');

beforeEach(() => {
  resetStores();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FROZEN);
});

afterEach(() => {
  vi.useRealTimers();
});

async function pickFirstGame(user: ReturnType<typeof userEvent.setup>) {
  const gameInput = await screen.findByRole('combobox');
  await user.click(gameInput);
  await user.type(gameInput, 'Wiedź');
  const options = await screen.findAllByRole('option');
  await user.click(options[0]);
}

// The form works in the profile timezone, which the fixtures set to Europe/Warsaw.
function localInput(date: Date) {
  return isoToZonedValue(date.toISOString(), 'Europe/Warsaw');
}

// Drives the DateTimePicker the way a user would: open it, page to the month,
// pick the day, hour and minute, confirm.
function setTime(id: string, value: string) {
  const [date, time] = value.split('T');
  const [hh, mm] = time.split(':');
  fireEvent.click(document.getElementById(id) as HTMLElement);
  const dialog = screen.getByRole('dialog');
  const target = date.slice(0, 7);
  for (let i = 0; i < 24 && !dialog.querySelector(`[data-date="${date}"]`); i++) {
    const shown = dialog.querySelector('[data-date]')?.getAttribute('data-date')?.slice(0, 7) ?? '';
    fireEvent.click(within(dialog).getByRole('button', { name: i18n.t(shown < target ? 'datetime:nextMonth' : 'datetime:prevMonth') }));
  }
  fireEvent.click(dialog.querySelector(`[data-date="${date}"]`) as HTMLElement);
  const [hours, minutes] = within(dialog).getAllByRole('listbox');
  fireEvent.click(within(hours).getByRole('option', { name: hh }));
  fireEvent.click(within(minutes).getByRole('option', { name: mm }));
  fireEvent.click(within(dialog).getByRole('button', { name: i18n.t('datetime:confirm') }));
}

test('SessionFormPage create shows 409 ConflictNotice', async () => {
  server.use(
    http.post('/api/v1/sessions', () =>
      HttpResponse.json({ detail: fixtures.conflictResponse }, { status: 409 }),
    ),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/new" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/new' },
  );

  await screen.findByText('Gra');

  await pickFirstGame(user);
  setTime('session-start', localInput(new Date(FROZEN.getTime() - 60 * 60 * 1000)));
  setTime('session-end', localInput(FROZEN));
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));

  expect(await screen.findByText('Nakładające się sesje')).toBeInTheDocument();
  expect(screen.getByText('Ten przedział nachodzi na inną sesję.')).toBeInTheDocument();
  expect(screen.queryByText('Session overlaps with an existing session')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Edytuj/i })).toHaveAttribute('href', '/sessions/42/edit');
  // The notice sits above the buttons, right where the eye is after pressing save.
  const notice = screen.getByText('Nakładające się sesje');
  const saveButton = screen.getByRole('button', { name: /Zapisz sesję/i });
  expect(notice.compareDocumentPosition(saveButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(document.querySelector('form')).toContainElement(notice);
});

test('SessionFormPage create 409 with ongoing conflicting session links to library', async () => {
  server.use(
    http.post('/api/v1/sessions', () =>
      HttpResponse.json({
        detail: {
          ...fixtures.conflictResponse,
          conflicting_session: {
            ...fixtures.conflictResponse.conflicting_session,
            status: 'ONGOING',
            end_time: null,
            game: { id: 1, primary_name: 'Wiedźmin 3', cover_image_url: null },
          },
        },
      }, { status: 409 }),
    ),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/new" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/new' },
  );

  await screen.findByText('Gra');
  await pickFirstGame(user);
  setTime('session-start', localInput(new Date(FROZEN.getTime() - 60 * 60 * 1000)));
  setTime('session-end', localInput(FROZEN));
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));

  expect(await screen.findByText('Nakładające się sesje')).toBeInTheDocument();
  expect(screen.getByText('Ta sesja nadal trwa, więc nie da się jej tu edytować. Zakończ ją w bocie, a potem zapisz ponownie.')).toBeInTheDocument();
  const link = screen.getByRole('link', { name: /Zobacz grę/i });
  expect(link).toHaveAttribute('href', '/library/1');
  expect(link).not.toHaveAttribute('href', '/sessions/42/edit');
  expect(screen.queryByRole('link', { name: /Edytuj/i })).not.toBeInTheDocument();
});

test('SessionFormPage edit PATCH 409 with writer conflict shows writer notice and no link', async () => {
  server.use(
    http.get('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)),
    http.patch('/api/v1/sessions/1', () =>
      HttpResponse.json({ detail: fixtures.writerConflictResponse }, { status: 409 }),
    ),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Zapisz zmiany/i })).toBeInTheDocument();
  await screen.findByText('Test session');
  await user.click(screen.getByRole('button', { name: /Zapisz zmiany/i }));

  expect(await screen.findByText('Sesja zmieniona')).toBeInTheDocument();
  expect(screen.getByText('Ta sesja została zapisana w innej karcie, w aplikacji albo przez bota. Odśwież stronę i spróbuj ponownie.')).toBeInTheDocument();
  expect(screen.queryByText(/Ktoś inny/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Someone else/i)).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Edytuj/i })).not.toBeInTheDocument();
  expect(document.querySelector('a[href="/sessions/1/edit"]')).toBeNull();
  expect(useToastStore.getState().toasts).toHaveLength(0);
});

test('SessionFormPage edit PATCH 409 with writer ongoing conflict links to library and hides writer message', async () => {
  server.use(
    http.get('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)),
    http.patch('/api/v1/sessions/1', () =>
      HttpResponse.json({ detail: fixtures.writerOngoingConflictResponse }, { status: 409 }),
    ),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Zapisz zmiany/i })).toBeInTheDocument();
  await screen.findByText('Test session');
  await user.click(screen.getByRole('button', { name: /Zapisz zmiany/i }));

  expect(await screen.findByText('Sesja zmieniona')).toBeInTheDocument();
  expect(screen.getByText('Ta sesja nadal trwa, więc nie da się jej tu edytować. Zakończ ją w bocie, a potem zapisz ponownie.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Zobacz grę/i })).toHaveAttribute('href', '/library/1');
  expect(screen.queryByText('Ta sesja została zapisana w innej karcie, w aplikacji albo przez bota. Odśwież stronę i spróbuj ponownie.')).not.toBeInTheDocument();
});

test('SessionFormPage edit PATCH 409 with writer trashed conflict shows trashed message without links', async () => {
  server.use(
    http.get('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)),
    http.patch('/api/v1/sessions/1', () =>
      HttpResponse.json({ detail: fixtures.writerTrashedConflictResponse }, { status: 409 }),
    ),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Zapisz zmiany/i })).toBeInTheDocument();
  await screen.findByText('Test session');
  await user.click(screen.getByRole('button', { name: /Zapisz zmiany/i }));

  expect(await screen.findByText('Sesja zmieniona')).toBeInTheDocument();
  expect(screen.getByText('Ta sesja jest w koszu. Nie da się jej tu zapisać.')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Edytuj/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Zobacz grę/i })).not.toBeInTheDocument();
  expect(screen.queryByText('Ta sesja została zapisana w innej karcie, w aplikacji albo przez bota. Odśwież stronę i spróbuj ponownie.')).not.toBeInTheDocument();
});

test('SessionFormPage edit prefills session data', async () => {
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Zapisz zmiany/i })).toBeInTheDocument();
  await waitFor(() => {
    expect(screen.getByText('Test session')).toBeInTheDocument();
  });
});

test('SessionFormPage ERROR session hides trash delete button', async () => {
  server.use(http.get('/api/v1/sessions/2', () => HttpResponse.json(fixtures.sessionError)));

  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/2/edit' },
  );

  expect(await screen.findByRole('button', { name: /Odrzuć sesję/i })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Usuń sesję/i })).not.toBeInTheDocument();
});

test('SessionFormPage create shows voice transcript preview from sessionStorage', async () => {
  setVoiceTranscriptPrefill('grałem dwa godziny w cyberpunka');

  renderAppRoutes(
    <>
      <Route path="/sessions/new" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/new' },
  );

  expect(await screen.findByText('Podgląd transkrypcji')).toBeInTheDocument();
  expect(screen.getByText('Tylko podgląd: nie zapisuje się w sesji.')).toBeInTheDocument();
  expect(screen.getByText('grałem dwa godziny w cyberpunka')).toBeInTheDocument();
});

test('SessionFormPage discard sends DELETE not PATCH', async () => {
  let patchCalled = false;
  let deleteCalled = false;

  server.use(
    http.get('/api/v1/sessions/2', () => HttpResponse.json(fixtures.sessionError)),
    http.patch('/api/v1/sessions/2', () => {
      patchCalled = true;
      return HttpResponse.json(fixtures.sessionError);
    }),
    http.delete('/api/v1/sessions/2', () => {
      deleteCalled = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/" element={<div>Dashboard</div>} />
    </>,
    { route: '/sessions/2/edit' },
  );

  await user.click(await screen.findByRole('button', { name: /Odrzuć sesję/i }));

  await waitFor(() => {
    expect(deleteCalled).toBe(true);
    expect(patchCalled).toBe(false);
  });
});

test('seeds the game picker from a voice gameName param', async () => {
  renderWithProviders(<SessionFormPage />, {
    route: '/sessions/new?gameName=hades',
    authenticated: true,
  });

  expect(await screen.findByRole('combobox')).toHaveValue('hades');
  expect(await screen.findByText('Hades')).toBeInTheDocument();
});

test('untouched create prefill posts and does not show a future-end error', async () => {
  let posted = false;
  server.use(http.post('/api/v1/sessions', async () => {
    posted = true;
    return HttpResponse.json(fixtures.session, { status: 201 });
  }));
  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/new" element={<SessionFormPage />} />
      <Route path="/" element={<div>Dashboard</div>} />
    </>,
    { route: '/sessions/new' },
  );
  await pickFirstGame(user);
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));
  await waitFor(() => expect(posted).toBe(true));
  expect(screen.queryByText('Zakończenie może być najwyżej 5 minut w przyszłości.')).not.toBeInTheDocument();
  expect(screen.queryByText('Zakończenie musi być późniejsze niż rozpoczęcie.')).not.toBeInTheDocument();
});

test('create with end equal to start shows endBeforeStart and does not post', async () => {
  let posted = false;
  server.use(http.post('/api/v1/sessions', () => {
    posted = true;
    return HttpResponse.json(fixtures.session, { status: 201 });
  }));
  const user = userEvent.setup();
  renderAppRoutes(<Route path="/sessions/new" element={<SessionFormPage />} />, { route: '/sessions/new' });
  await pickFirstGame(user);
  const value = localInput(FROZEN);
  setTime('session-start', value);
  setTime('session-end', value);
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));
  expect(await screen.findByText('Zakończenie musi być późniejsze niż rozpoczęcie.')).toBeInTheDocument();
  expect(posted).toBe(false);
});

test('voice prefill without an end asks for it and does not post', async () => {
  let posted = false;
  server.use(http.post('/api/v1/sessions', () => {
    posted = true;
    return HttpResponse.json(fixtures.session, { status: 201 });
  }));
  const user = userEvent.setup();
  const start = localInput(new Date(FROZEN.getTime() - 60 * 60 * 1000));
  renderAppRoutes(<Route path="/sessions/new" element={<SessionFormPage />} />, {
    route: `/sessions/new?startTime=${start}`,
  });
  await pickFirstGame(user);
  expect(document.getElementById('session-end')).toHaveTextContent('Wybierz...');
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));
  expect(await screen.findByText('Podaj zakończenie.')).toBeInTheDocument();
  expect(document.getElementById('session-end')).toHaveAttribute('aria-invalid', 'true');
  expect(posted).toBe(false);

  setTime('session-end', localInput(FROZEN));
  expect(screen.queryByText('Podaj zakończenie.')).not.toBeInTheDocument();
});

test('create longer than 48 hours shows the duration message and does not post', async () => {
  let posted = false;
  server.use(http.post('/api/v1/sessions', () => {
    posted = true;
    return HttpResponse.json(fixtures.session, { status: 201 });
  }));
  const user = userEvent.setup();
  renderAppRoutes(<Route path="/sessions/new" element={<SessionFormPage />} />, { route: '/sessions/new' });
  await pickFirstGame(user);
  setTime('session-start', localInput(new Date(FROZEN.getTime() - 49 * 60 * 60 * 1000)));
  setTime('session-end', localInput(FROZEN));
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));
  expect(await screen.findByText('Sesja nie może trwać dłużej niż 48 godzin.')).toBeInTheDocument();
  expect(posted).toBe(false);
});

test('create older than 30 days shows lookback and does not post', async () => {
  let posted = false;
  server.use(http.post('/api/v1/sessions', () => {
    posted = true;
    return HttpResponse.json(fixtures.session, { status: 201 });
  }));
  const user = userEvent.setup();
  renderAppRoutes(<Route path="/sessions/new" element={<SessionFormPage />} />, { route: '/sessions/new' });
  await pickFirstGame(user);
  const start = new Date(FROZEN.getTime() - 31 * 24 * 60 * 60 * 1000);
  setTime('session-start', localInput(start));
  setTime('session-end', localInput(new Date(start.getTime() + 60 * 60 * 1000)));
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));
  expect(await screen.findByText('Początek nie może być starszy niż 30 dni.')).toBeInTheDocument();
  expect(posted).toBe(false);
});

test('create ending six minutes ahead is blocked and four minutes ahead posts Z', async () => {
  let body: { start_time?: string; end_time?: string } | null = null;
  server.use(http.post('/api/v1/sessions', async ({ request }) => {
    body = await request.json() as { start_time: string; end_time: string };
    return HttpResponse.json(fixtures.session, { status: 201 });
  }));
  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/new" element={<SessionFormPage />} />
      <Route path="/" element={<div>Dashboard</div>} />
    </>,
    { route: '/sessions/new' },
  );
  await pickFirstGame(user);
  setTime('session-start', localInput(FROZEN));
  setTime('session-end', localInput(new Date(FROZEN.getTime() + 6 * 60_000)));
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));
  expect(await screen.findByText('Zakończenie może być najwyżej 5 minut w przyszłości.')).toBeInTheDocument();
  expect(body).toBeNull();

  setTime('session-end', localInput(new Date(FROZEN.getTime() + 4 * 60_000)));
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));
  await waitFor(() => expect(body).not.toBeNull());
  expect(body!.start_time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  expect(body!.end_time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
});

test('ERROR with an empty end does not patch and asks for an end', async () => {
  let patched = false;
  server.use(
    http.get('/api/v1/sessions/2', () => HttpResponse.json(fixtures.sessionError)),
    http.patch('/api/v1/sessions/2', () => {
      patched = true;
      return HttpResponse.json(fixtures.sessionError);
    }),
  );
  const user = userEvent.setup();
  renderAppRoutes(<Route path="/sessions/:id/edit" element={<SessionFormPage />} />, { route: '/sessions/2/edit' });
  const saveBtn = await screen.findByRole('button', { name: /Zapisz zmiany/i });
  await user.click(saveBtn);
  expect(await screen.findByText('Podaj zakończenie albo odrzuć sesję.')).toBeInTheDocument();
  expect(patched).toBe(false);
  expect(useToastStore.getState().toasts).toHaveLength(0);
});

test('ERROR older than 30 days with a one hour end still patches', async () => {
  let body: Record<string, unknown> | null = null;
  const start = new Date(FROZEN.getTime() - 40 * 24 * 60 * 60 * 1000);
  server.use(
    http.get('/api/v1/sessions/2', () => HttpResponse.json({
      ...fixtures.sessionError,
      start_time: start.toISOString(),
      end_time: null,
    })),
    http.patch('/api/v1/sessions/2', async ({ request }) => {
      body = await request.json() as Record<string, unknown>;
      return HttpResponse.json(fixtures.sessionError);
    }),
  );
  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/" element={<div>Dashboard</div>} />
    </>,
    { route: '/sessions/2/edit' },
  );
  const saveBtn = await screen.findByRole('button', { name: /Zapisz zmiany/i });
  setTime('session-end', localInput(new Date(start.getTime() + 60 * 60 * 1000)));
  await user.click(saveBtn);
  await waitFor(() => expect(body).not.toBeNull());
  expect(body).not.toHaveProperty('start_time');
  expect(String(body!.end_time)).toMatch(/Z$/);
  expect(screen.queryByText('Początek nie może być starszy niż 30 dni.')).not.toBeInTheDocument();
});

test('ERROR open longer than 48 hours warns and rejects an end of now', async () => {
  let patched = false;
  const start = new Date(FROZEN.getTime() - SESSION_MAX_DURATION_MS - 60_000);
  server.use(
    http.get('/api/v1/sessions/2', () => HttpResponse.json({
      ...fixtures.sessionError,
      start_time: start.toISOString(),
      end_time: null,
    })),
    http.patch('/api/v1/sessions/2', () => {
      patched = true;
      return HttpResponse.json(fixtures.sessionError);
    }),
  );
  const user = userEvent.setup();
  renderAppRoutes(<Route path="/sessions/:id/edit" element={<SessionFormPage />} />, { route: '/sessions/2/edit' });
  expect(await screen.findByText(/Ta sesja trwa już ponad 48 godzin/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Odrzuć sesję/i })).toBeInTheDocument();
  setTime('session-end', localInput(FROZEN));
  await user.click(screen.getByRole('button', { name: /Zapisz zmiany/i }));
  expect(await screen.findByText('Sesja nie może trwać dłużej niż 48 godzin.')).toBeInTheDocument();
  expect(patched).toBe(false);
  setTime('session-end', localInput(new Date(start.getTime() + 60 * 60 * 1000)));
  await user.click(screen.getByRole('button', { name: /Zapisz zmiany/i }));
  await waitFor(() => expect(patched).toBe(true));
});

test('a mapped duration 422 shows the field message and no toast', async () => {
  server.use(http.post('/api/v1/sessions', () =>
    HttpResponse.json({ detail: 'session duration exceeds 48 hours' }, { status: 422 })));
  const user = userEvent.setup();
  renderAppRoutes(<Route path="/sessions/new" element={<SessionFormPage />} />, { route: '/sessions/new' });
  await pickFirstGame(user);
  setTime('session-start', localInput(new Date(FROZEN.getTime() - 60 * 60 * 1000)));
  setTime('session-end', localInput(FROZEN));
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));
  expect(await screen.findByText('Sesja nie może trwać dłużej niż 48 godzin.')).toBeInTheDocument();
  expect(screen.queryByText('session duration exceeds 48 hours')).not.toBeInTheDocument();
  expect(useToastStore.getState().toasts).toHaveLength(0);
});

test('a pydantic list 422 toasts the generic save failure', async () => {
  server.use(http.post('/api/v1/sessions', () =>
    HttpResponse.json({
      detail: [{
        type: 'value_error',
        loc: ['body', 'start_time'],
        msg: 'Value error, datetime must include a timezone offset',
      }],
    }, { status: 422 })));
  const user = userEvent.setup();
  renderAppRoutes(<Route path="/sessions/new" element={<SessionFormPage />} />, { route: '/sessions/new' });
  await pickFirstGame(user);
  setTime('session-start', localInput(new Date(FROZEN.getTime() - 60 * 60 * 1000)));
  setTime('session-end', localInput(FROZEN));
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));
  await waitFor(() => {
    expect(useToastStore.getState().toasts[0]?.message).toBe('Nie udało się zapisać sesji.');
  });
  expect(screen.queryByText(/Value error/)).not.toBeInTheDocument();
  expect(screen.queryByText('Sesja nie może trwać dłużej niż 48 godzin.')).not.toBeInTheDocument();
});

test('no game selected disables save button and shows hint, selecting game enables it', async () => {
  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/new" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/new' },
  );

  const saveBtn = await screen.findByRole('button', { name: /Zapisz sesję/i });
  expect(saveBtn).toBeDisabled();
  expect(saveBtn).toHaveAttribute('aria-describedby', 'session-game-hint');
  expect(screen.getByText('Najpierw wybierz grę')).toBeInTheDocument();

  await pickFirstGame(user);

  expect(saveBtn).toBeEnabled();
  expect(saveBtn).not.toHaveAttribute('aria-describedby');
  expect(screen.queryByText('Najpierw wybierz grę')).not.toBeInTheDocument();
});

test('no game selected shows English hint when language is en', async () => {
  await i18n.changeLanguage('en');
  renderAppRoutes(
    <>
      <Route path="/sessions/new" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/new' },
  );

  const saveBtn = await screen.findByRole('button', { name: /Save session/i });
  expect(saveBtn).toBeDisabled();
  expect(saveBtn).toHaveAttribute('aria-describedby', 'session-game-hint');
  expect(screen.getByText('Choose a game first')).toBeInTheDocument();
});

test('SessionFormPage edit mode shows Cancel and back link pointing to the game page; clicking Cancel navigates to the game page', async () => {
  server.use(
    http.get('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/library/:id" element={<div>Game Detail Screen</div>} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Zapisz zmiany/i })).toBeInTheDocument();

  const backLink = screen.getByRole('link', { name: /Wróć do gry/i });
  expect(backLink).toBeInTheDocument();
  expect(backLink).toHaveAttribute('href', `/library/${fixtures.session.game_id}`);

  const cancelBtn = screen.getByRole('button', { name: /Anuluj/i });
  expect(cancelBtn).toBeInTheDocument();

  await user.click(cancelBtn);
  expect(await screen.findByText('Game Detail Screen')).toBeInTheDocument();
});

test('SessionFormPage edit mode shows Cancel and back link in English', async () => {
  await i18n.changeLanguage('en');
  server.use(
    http.get('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)),
  );

  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/library/:id" element={<div>Game Detail Screen</div>} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Save changes/i })).toBeInTheDocument();

  const backLink = screen.getByRole('link', { name: /Back to game/i });
  expect(backLink).toBeInTheDocument();
  expect(backLink).toHaveAttribute('href', `/library/${fixtures.session.game_id}`);

  const cancelBtn = screen.getByRole('button', { name: /Cancel/i });
  expect(cancelBtn).toBeInTheDocument();
});

test('SessionFormPage add mode shows Cancel button', async () => {
  renderAppRoutes(
    <>
      <Route path="/sessions/new" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/new' },
  );

  expect(await screen.findByRole('button', { name: /Anuluj/i })).toBeInTheDocument();
});

test('SessionFormPage edit mode dirty Cancel shows discard dialog, cancelling stays and confirming navigates', async () => {
  server.use(
    http.get('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/library/:id" element={<div>Game Detail Screen</div>} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Zapisz zmiany/i })).toBeInTheDocument();

  setTime('session-end', localInput(new Date(FROZEN.getTime() + 60 * 60 * 1000)));

  const cancelBtn = screen.getByRole('button', { name: /Anuluj/i });
  await user.click(cancelBtn);

  expect(screen.getByText('PORZUCIĆ ZMIANY?')).toBeInTheDocument();
  expect(screen.getByText('Zmiany w tej sesji nie zostały zapisane.')).toBeInTheDocument();
  expect(screen.queryByText('Game Detail Screen')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /Edytuj dalej/i }));
  expect(screen.queryByText('PORZUCIĆ ZMIANY?')).not.toBeInTheDocument();
  expect(screen.queryByText('Game Detail Screen')).not.toBeInTheDocument();

  await user.click(cancelBtn);
  expect(screen.getByText('PORZUCIĆ ZMIANY?')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /^Porzuć$/i }));
  expect(await screen.findByText('Game Detail Screen')).toBeInTheDocument();
});

test('SessionFormPage edit mode dirty back link shows discard dialog and confirm navigates', async () => {
  server.use(
    http.get('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/library/:id" element={<div>Game Detail Screen</div>} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Zapisz zmiany/i })).toBeInTheDocument();

  setTime('session-end', localInput(new Date(FROZEN.getTime() + 60 * 60 * 1000)));

  const backLink = screen.getByRole('link', { name: /Wróć do gry/i });
  await user.click(backLink);

  expect(screen.getByText('PORZUCIĆ ZMIANY?')).toBeInTheDocument();
  expect(screen.queryByText('Game Detail Screen')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /^Porzuć$/i }));
  expect(await screen.findByText('Game Detail Screen')).toBeInTheDocument();
});

test('SessionFormPage edit mode not dirty back link navigates directly', async () => {
  server.use(
    http.get('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/library/:id" element={<div>Game Detail Screen</div>} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Zapisz zmiany/i })).toBeInTheDocument();

  const backLink = screen.getByRole('link', { name: /Wróć do gry/i });
  await user.click(backLink);

  expect(screen.queryByText('PORZUCIĆ ZMIANY?')).not.toBeInTheDocument();
  expect(await screen.findByText('Game Detail Screen')).toBeInTheDocument();
});

test('SessionFormPage add mode dirty Cancel shows discard dialog and confirming navigates', async () => {
  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
      <Route path="/sessions/new" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/new', history: ['/dashboard'] },
  );

  const cancelBtn = await screen.findByRole('button', { name: /Anuluj/i });
  await pickFirstGame(user);

  await user.click(cancelBtn);

  expect(screen.getByText('PORZUCIĆ ZMIANY?')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /Edytuj dalej/i }));
  expect(screen.queryByText('PORZUCIĆ ZMIANY?')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Anuluj/i })).toBeInTheDocument();

  await user.click(cancelBtn);
  expect(screen.getByText('PORZUCIĆ ZMIANY?')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /^Porzuć$/i }));
  expect(screen.queryByText('PORZUCIĆ ZMIANY?')).not.toBeInTheDocument();
  expect(await screen.findByText('Dashboard Screen')).toBeInTheDocument();
});

test('SessionFormPage discard dialog shows English strings when language is en', async () => {
  await i18n.changeLanguage('en');
  server.use(
    http.get('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/library/:id" element={<div>Game Detail Screen</div>} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Save changes/i })).toBeInTheDocument();

  setTime('session-end', localInput(new Date(FROZEN.getTime() + 60 * 60 * 1000)));

  const cancelBtn = screen.getByRole('button', { name: /Cancel/i });
  await user.click(cancelBtn);

  expect(screen.getByText('DISCARD CHANGES?')).toBeInTheDocument();
  expect(screen.getByText('Your changes to this session are not saved.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'DISCARD' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'KEEP EDITING' })).toBeInTheDocument();
});

test('SessionFormPage registers beforeunload listener when dirty and removes on clean', async () => {
  server.use(
    http.get('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)),
  );

  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByRole('button', { name: /Zapisz zmiany/i })).toBeInTheDocument();

  const cleanEvent = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(cleanEvent);
  expect(cleanEvent.defaultPrevented).toBe(false);

  setTime('session-end', localInput(new Date(FROZEN.getTime() + 60 * 60 * 1000)));

  const dirtyEvent = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(dirtyEvent);
  expect(dirtyEvent.defaultPrevented).toBe(true);
});

test('SessionFormPage edit mode with ONGOING session renders ongoing message without duplicate title', async () => {
  server.use(
    http.get('/api/v1/sessions/1', () =>
      HttpResponse.json({ ...fixtures.session, status: 'ONGOING' }),
    ),
  );

  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/1/edit' },
  );

  expect(await screen.findByText('Nie można edytować aktywnej sesji.')).toBeInTheDocument();
  expect(screen.queryByText('Edytuj sesję')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Wróć do gry/i })).toHaveAttribute(
    'href',
    `/library/${fixtures.session.game_id}`,
  );
});




test('opening the overlapping session from the notice loads it fresh without a writer notice', async () => {
  const target = fixtures.sessions[0];
  server.use(
    http.post('/api/v1/sessions', () =>
      HttpResponse.json(
        {
          detail: {
            ...fixtures.conflictResponse,
            conflicting_session: { ...fixtures.conflictResponse.conflicting_session, id: target.id },
          },
        },
        { status: 409 },
      ),
    ),
  );

  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/new" element={<SessionFormPage />} />
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
    </>,
    { route: '/sessions/new' },
  );

  await screen.findByText('Gra');
  await pickFirstGame(user);
  const typedStart = localInput(new Date(FROZEN.getTime() - 60 * 60 * 1000));
  setTime('session-start', typedStart);
  setTime('session-end', localInput(FROZEN));
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));

  await user.click(await screen.findByRole('link', { name: /Edytuj/i }));
  // The typed values are about to be dropped, so leaving asks first.
  await user.click(await screen.findByRole('button', { name: /^Porzuć$/i }));

  expect(await screen.findByRole('link', { name: 'Wróć do gry' })).toBeInTheDocument();
  await waitFor(() =>
    expect(document.getElementById('session-start')).toHaveAttribute(
      'data-value',
      localInput(new Date(target.start_time)),
    ),
  );
  expect(document.getElementById('session-start')).not.toHaveAttribute('data-value', typedStart);
  expect(screen.queryByText('Sesja zmieniona')).not.toBeInTheDocument();
  expect(screen.queryByText('Nakładające się sesje')).not.toBeInTheDocument();
});

function profileIn(timezone: string) {
  server.use(http.get('/api/v1/profile/me', () => HttpResponse.json({ ...fixtures.profileMe, timezone })));
}

function editRoutes() {
  return (
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/library/:gameId" element={<div>Strona gry</div>} />
    </>
  );
}

test('edit shows the session times on the profile wall clock', async () => {
  // 20:00 UTC in June is 22:00 in Warsaw (CEST) and 16:00 in New York (EDT).
  renderAppRoutes(editRoutes(), { route: '/sessions/1/edit' });
  await screen.findByRole('button', { name: /Zapisz zmiany/i });
  expect(document.getElementById('session-start')).toHaveTextContent('10.06.2026, 20:00');
  expect(document.getElementById('session-end')).toHaveTextContent('10.06.2026, 22:00');
});

test('edit follows a profile timezone that is not the browser zone', async () => {
  profileIn('America/New_York');
  renderAppRoutes(editRoutes(), { route: '/sessions/1/edit' });
  await screen.findByRole('button', { name: /Zapisz zmiany/i });
  expect(document.getElementById('session-start')).toHaveTextContent('10.06.2026, 14:00');
  expect(document.getElementById('session-end')).toHaveTextContent('10.06.2026, 16:00');
});

test('saving an edit converts the profile wall clock back to UTC and opens the game page', async () => {
  let body: Record<string, unknown> | null = null;
  server.use(http.patch('/api/v1/sessions/1', async ({ request }) => {
    body = await request.json() as Record<string, unknown>;
    return HttpResponse.json(fixtures.session);
  }));
  profileIn('America/New_York');
  const user = userEvent.setup();
  renderAppRoutes(editRoutes(), { route: '/sessions/1/edit' });
  const saveBtn = await screen.findByRole('button', { name: /Zapisz zmiany/i });
  // 17:30 in New York (EDT, UTC-4) is 21:30 UTC.
  setTime('session-end', '2026-06-10T17:30');
  await user.click(saveBtn);
  await waitFor(() => expect(body).not.toBeNull());
  expect(body).toEqual({ end_time: '2026-06-10T21:30:00.000Z' });
  expect(await screen.findByText('Strona gry')).toBeInTheDocument();
});

test('saving without touching the end time sends the stored UTC instant', async () => {
  let body: Record<string, unknown> | null = null;
  server.use(http.patch('/api/v1/sessions/1', async ({ request }) => {
    body = await request.json() as Record<string, unknown>;
    return HttpResponse.json(fixtures.session);
  }));
  const user = userEvent.setup();
  renderAppRoutes(editRoutes(), { route: '/sessions/1/edit' });
  await user.click(await screen.findByRole('button', { name: /Zapisz zmiany/i }));
  await waitFor(() => expect(body).not.toBeNull());
  expect(body).toEqual({ end_time: '2026-06-10T20:00:00.000Z' });
});

test('create posts the profile wall clock as UTC', async () => {
  let body: { start_time?: string; end_time?: string } | null = null;
  server.use(http.post('/api/v1/sessions', async ({ request }) => {
    body = await request.json() as { start_time: string; end_time: string };
    return HttpResponse.json(fixtures.session, { status: 201 });
  }));
  profileIn('America/New_York');
  const user = userEvent.setup();
  renderAppRoutes(
    <>
      <Route path="/sessions/new" element={<SessionFormPage />} />
      <Route path="/" element={<div>Dashboard</div>} />
    </>,
    { route: '/sessions/new' },
  );
  await pickFirstGame(user);
  // FROZEN is 12:00 UTC, 08:00 in New York.
  setTime('session-start', '2026-06-15T06:00');
  setTime('session-end', '2026-06-15T07:00');
  await user.click(screen.getByRole('button', { name: /Zapisz sesję/i }));
  await waitFor(() => expect(body).not.toBeNull());
  expect(body).toEqual({ game_id: 1, start_time: '2026-06-15T10:00:00.000Z', end_time: '2026-06-15T11:00:00.000Z' });
});

test('the start time is read only on edit and says why', async () => {
  renderAppRoutes(editRoutes(), { route: '/sessions/1/edit' });
  await screen.findByRole('button', { name: /Zapisz zmiany/i });
  expect(document.getElementById('session-start')).toBeDisabled();
  expect(screen.getByText(/Początku sesji nie można zmienić po jej zapisaniu/)).toBeInTheDocument();
  expect(document.getElementById('session-start')).toHaveAttribute('aria-describedby', 'session-start-hint');
});

test('the start time hint is not shown when adding a session', async () => {
  renderAppRoutes(<Route path="/sessions/new" element={<SessionFormPage />} />, { route: '/sessions/new' });
  await screen.findByRole('button', { name: /Zapisz sesję/i });
  expect(screen.queryByText(/Początku sesji nie można zmienić/)).not.toBeInTheDocument();
});

test('leaving the dirty edit form by any route is held until confirmed', async () => {
  const user = userEvent.setup();
  const { router } = renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/stats" element={<div>Statystyki</div>} />
    </>,
    { route: '/sessions/1/edit' },
  );
  await screen.findByRole('button', { name: /Zapisz zmiany/i });
  setTime('session-end', '2026-06-10T23:30');

  // What a sidebar link does: a plain router navigation from outside the form.
  await act(() => router.navigate('/stats'));
  expect(screen.getByText('PORZUCIĆ ZMIANY?')).toBeInTheDocument();
  expect(router.state.location.pathname).toBe('/sessions/1/edit');

  await user.click(screen.getByRole('button', { name: /Edytuj dalej/i }));
  expect(router.state.location.pathname).toBe('/sessions/1/edit');

  await act(() => router.navigate('/stats'));
  await user.click(screen.getByRole('button', { name: /^Porzuć$/i }));
  expect(await screen.findByText('Statystyki')).toBeInTheDocument();
});

test('leaving a clean edit form is not held', async () => {
  const { router } = renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/stats" element={<div>Statystyki</div>} />
    </>,
    { route: '/sessions/1/edit' },
  );
  await screen.findByRole('button', { name: /Zapisz zmiany/i });
  await act(() => router.navigate('/stats'));
  expect(await screen.findByText('Statystyki')).toBeInTheDocument();
  expect(screen.queryByText('PORZUCIĆ ZMIANY?')).not.toBeInTheDocument();
});

test('saving a dirty edit leaves without asking to discard', async () => {
  server.use(http.patch('/api/v1/sessions/1', () => HttpResponse.json(fixtures.session)));
  const user = userEvent.setup();
  const { router } = renderAppRoutes(editRoutes(), { route: '/sessions/1/edit' });
  const saveBtn = await screen.findByRole('button', { name: /Zapisz zmiany/i });
  setTime('session-end', '2026-06-10T23:30');
  await user.click(saveBtn);
  expect(await screen.findByText('Strona gry')).toBeInTheDocument();
  expect(router.state.location.pathname).toBe('/library/1');
  expect(screen.queryByText('PORZUCIĆ ZMIANY?')).not.toBeInTheDocument();
});

function sessionEndingAt(start: string, end: string) {
  server.use(http.get('/api/v1/sessions/1', () =>
    HttpResponse.json({ ...fixtures.session, start_time: start, end_time: end })));
}

function patchCapture() {
  const captured: { body: Record<string, unknown> | null } = { body: null };
  server.use(http.patch('/api/v1/sessions/1', async ({ request }) => {
    captured.body = await request.json() as Record<string, unknown>;
    return HttpResponse.json(fixtures.session);
  }));
  return captured;
}

test('saving an untouched edit keeps the stored end with its seconds', async () => {
  sessionEndingAt('2026-06-10T18:00:00Z', '2026-06-10T20:00:42Z');
  const captured = patchCapture();
  const user = userEvent.setup();
  renderAppRoutes(editRoutes(), { route: '/sessions/1/edit' });
  await user.click(await screen.findByRole('button', { name: /Zapisz zmiany/i }));
  await waitFor(() => expect(captured.body).not.toBeNull());
  expect(captured.body).toEqual({ end_time: '2026-06-10T20:00:42.000Z' });
});

test.each([
  // Warsaw 26 Oct 2025: 00:30Z is the first 02:30 (CEST), 01:30Z the second (CET).
  ['Europe/Warsaw', '2025-10-25T20:00:00Z', '2025-10-26T00:30:00.000Z'],
  ['Europe/Warsaw', '2025-10-25T20:00:00Z', '2025-10-26T01:30:00.000Z'],
  // New York 2 Nov 2025: 05:30Z is the first 01:30 (EDT), 06:30Z the second (EST).
  ['America/New_York', '2025-11-02T02:00:00Z', '2025-11-02T05:30:00.000Z'],
  ['America/New_York', '2025-11-02T02:00:00Z', '2025-11-02T06:30:00.000Z'],
])('saving an untouched edit in the repeated DST hour keeps the stored end (%s, start %s, end %s)', async (tz, start, end) => {
  profileIn(tz);
  sessionEndingAt(start, end);
  const captured = patchCapture();
  const user = userEvent.setup();
  renderAppRoutes(editRoutes(), { route: '/sessions/1/edit' });
  await user.click(await screen.findByRole('button', { name: /Zapisz zmiany/i }));
  await waitFor(() => expect(captured.body).not.toBeNull());
  expect(captured.body).toEqual({ end_time: end });
});

test('a discard whose history step goes nowhere does not switch off the unsaved changes prompt', async () => {
  server.use(
    http.get('/api/v1/sessions/2', () => HttpResponse.json(fixtures.sessionError)),
    http.delete('/api/v1/sessions/2', () => new HttpResponse(null, { status: 204 })),
  );
  const user = userEvent.setup();
  // Opened directly, so there is no earlier entry for the discard's navigate(-1).
  renderAppRoutes(
    <>
      <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
      <Route path="/" element={<div>Dashboard</div>} />
    </>,
    { route: '/sessions/2/edit' },
  );

  await user.click(await screen.findByRole('button', { name: /Odrzuć sesję/i }));
  await act(() => new Promise((r) => setTimeout(r, 400)));
  expect(screen.queryByText('Dashboard')).not.toBeInTheDocument();

  setTime('session-end', localInput(new Date(FROZEN.getTime() - 60 * 60 * 1000)));
  await user.click(screen.getByRole('button', { name: /Anuluj/i }));
  expect(await screen.findByText('PORZUCIĆ ZMIANY?')).toBeInTheDocument();
  expect(screen.queryByText('Dashboard')).not.toBeInTheDocument();
});
