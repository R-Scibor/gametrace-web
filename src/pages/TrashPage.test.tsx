import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { test, expect, beforeEach } from 'vitest';
import { TrashPage } from './TrashPage';
import { renderPage, resetStores } from '../../test/utils';
import { server } from '../../test/server';
import { fixtures } from '../../test/fixtures';

beforeEach(() => {
  resetStores();
});

test('TrashPage renders trashed sessions', async () => {
  renderPage(<TrashPage />, { route: '/trash' });

  expect(await screen.findByText('Wiedźmin 3')).toBeInTheDocument();
  expect(screen.getByText(/2h 0m/)).toBeInTheDocument();
  expect(screen.getByText('Test session')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Przywróć/i })).toBeInTheDocument();
});

test('TrashPage restore 409 shows ConflictNotice', async () => {
  server.use(
    http.post('/api/v1/sessions/:id/restore', () =>
      HttpResponse.json({ detail: fixtures.conflictResponse }, { status: 409 }),
    ),
  );

  const user = userEvent.setup();
  renderPage(<TrashPage />, { route: '/trash' });

  await screen.findByText('Wiedźmin 3');
  await user.click(screen.getByRole('button', { name: /Przywróć/i }));

  expect(await screen.findByText('Nakładające się sesje')).toBeInTheDocument();
  expect(screen.getByText('Ten przedział nachodzi na inną sesję.')).toBeInTheDocument();
});

test('TrashPage restore 409 with ongoing conflicting session links to library', async () => {
  server.use(
    http.post('/api/v1/sessions/:id/restore', () =>
      HttpResponse.json({
        detail: {
          ...fixtures.conflictResponse,
          conflicting_session: {
            ...fixtures.conflictResponse.conflicting_session,
            status: 'ONGOING',
            end_time: null,
          },
        },
      }, { status: 409 }),
    ),
  );

  const user = userEvent.setup();
  renderPage(<TrashPage />, { route: '/trash' });

  await screen.findByText('Wiedźmin 3');
  await user.click(screen.getByRole('button', { name: /Przywróć/i }));

  expect(await screen.findByText('Nakładające się sesje')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Zobacz grę/i })).toHaveAttribute(
    'href',
    `/library/${fixtures.game.id}`,
  );
});

test('TrashPage hard-delete confirms and removes session', async () => {
  let deleted = false;
  server.use(
    http.get('/api/v1/sessions/trash', () =>
      HttpResponse.json(deleted ? [] : fixtures.trash),
    ),
    http.delete('/api/v1/sessions/:id', ({ request }) => {
      const url = new URL(request.url);
      if (url.searchParams.get('hard') === 'true') {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }
      return new HttpResponse(null, { status: 204 });
    }),
  );

  const user = userEvent.setup();
  renderPage(<TrashPage />, { route: '/trash' });

  await screen.findByText('Wiedźmin 3');
  const deleteButtons = screen.getAllByRole('button', { name: /Usuń trwale/i });
  await user.click(deleteButtons[0]);

  const dialog = await screen.findByRole('alertdialog');
  await user.click(within(dialog).getByRole('button', { name: 'USUŃ TRWALE' }));

  await waitFor(() => {
    expect(screen.getByText('Kosz jest pusty.')).toBeInTheDocument();
  });
});

test('TrashPage shows error banner with retry on query failure', async () => {
  server.use(
    http.get('/api/v1/sessions/trash', () =>
      HttpResponse.json({ detail: 'fail' }, { status: 500 }),
    ),
  );

  renderPage(<TrashPage />, { route: '/trash' });

  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /spróbuj ponownie/i })).toBeInTheDocument();
  expect(screen.queryByText('Kosz jest pusty.')).not.toBeInTheDocument();
});
test('TrashPage uses the compact format in the list and the full one in the delete dialog', async () => {
  const user = userEvent.setup();
  renderPage(<TrashPage />, { route: '/trash' });

  await screen.findByText('Wiedźmin 3');
  // Deleted at 14 Jun 2026 14:00 Warsaw, the session ran 10 Jun 20:00 to 22:00.
  expect(screen.getByText('14 cze, 14:00')).toBeInTheDocument();
  expect(screen.getByText('10 cze, 20:00 - 22:00')).toBeInTheDocument();

  await user.click(screen.getAllByRole('button', { name: /Usuń trwale/i })[0]);
  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText('10.06.2026, 20:00 - 10.06.2026, 22:00')).toBeInTheDocument();
});
