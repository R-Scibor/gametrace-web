# GameTrace Web — Design Spec

> Status: Approved 2026-06-04. Companion document to `IMPLEMENTATION_PLAN.md`.

## 1. Concept & Positioning

GameTrace Web is the **desktop, "serious-view" companion** to the existing GameTrace mobile app
(React Native / Expo, in `../gametrace-mobile`). Both clients talk to the same backend
(`../gametrace-backend`, FastAPI at `http://homelab:8010`).

- **Mobile** = quick capture on the go (dashboard, add session, voice, light stats).
- **Web** = the **analytics powerhouse**: deep stats, full library management, and bulk
  housekeeping that a phone screen can't do justice. Computer-first layouts: persistent
  sidebar, multi-column dashboards, dense tables, real charts.

The web client achieves **full feature parity** with mobile **plus** every analytics and
management endpoint the backend already exposes but mobile never surfaced (heatmap, streak,
weekly trend, genres, themes, companies, release-years, trash/restore, game ignore/merge).

## 2. Goals & Non-Goals

**Goals**
- Surface 100% of the backend's read/write surface relevant to a single end user.
- Polished, distinctive desktop UI in the GameTrace visual language (dark industrial, orange).
- Deployable in the homelab the same way as `portfolio-site` / `lifeos` (Vite build → nginx in
  Docker → behind Nginx Proxy Manager at a `.home` hostname).
- Same-origin networking (nginx reverse-proxy) so the browser only talks to `gametrace.home`.

**Non-Goals (YAGNI)**
- No push notifications (FCM is mobile-only; the `/notifications/*` endpoints are out of scope).
- No multi-tenant operator console. A thin **homelab admin panel** exists for `is_admin` users (catalog review, merge, global covers); regular users see one library per session.
- No offline mode / PWA / service worker.
- No SSR. Plain client-rendered SPA.
- ~~No i18n~~ — **superseded**: UI uses `react-i18next` (PL default + EN). Product copy remains Polish-first; legal pages (e.g. `/privacy`) ship PL+EN. See **UI copy** under §10 for punctuation rules.

## 3. Users & Auth

- Primary auth: **6-digit link code** from the Discord `/login` slash command →
  `POST /api/v1/auth/link`. Dev fallback: username + `X-Dev-Login-Secret` when
  `VITE_DEV_LOGIN_SECRET` is set (`POST /api/v1/auth/login`, backend-gated).
- Bearer token; 30-day sliding-window expiry. `LoginResponse` and `/profile/me` include
  `is_admin` for gating admin routes and actions.
- Token + minimal user profile persist in `localStorage` (Zustand `persist`).
- A 401 from any call clears auth (and query cache). Unauthenticated access to protected routes redirects to `/welcome` (not `/login`); `/login` remains the explicit sign-in page.
- Login captures the browser timezone (`Intl.DateTimeFormat().resolvedOptions().timeZone`) and
  sends it so the backend's timezone-aware stats are correct.

## 4. Tech Stack

| Concern            | Choice                                  | Rationale |
|--------------------|------------------------------------------|-----------|
| Framework          | React 19 + TypeScript                   | Matches `portfolio-site`/`lifeos`. |
| Build tool         | Vite                                    | Homelab convention; fast HMR. |
| Routing            | React Router v7 (data router)           | Deep-linkable routes (`/analytics`, `/library/:id`). `createBrowserRouter` + `RouterProvider` with one splat route, so `useBlocker` can guard unsaved edits. Router transitions are off (`useTransitions={false}`). |
| Server state       | TanStack Query v5                       | Caching, polling (30s dashboard), invalidation. |
| Client state       | Zustand (+ `persist`)                   | Auth token + UI prefs only. Ported from mobile. |
| HTTP               | axios                                   | Single client w/ bearer + 401 interceptor (ported). |
| Charts             | Recharts                                | Bars/lines/areas. Heatmap = custom CSS grid. |
| Fonts              | `@fontsource/space-grotesk`, `@fontsource/dm-sans` | Same type pairing as mobile. |
| Styling            | CSS Modules + CSS custom properties     | Matches `portfolio-site`; tokens from mobile palette. |
| Testing            | Vitest + React Testing Library + MSW    | Unit/component/integration with a mocked backend. |
| Serving            | nginx (multi-stage Docker)              | Static SPA + reverse-proxy `/api` & `/covers`. |

## 5. Architecture

```
Browser ──(https://gametrace.home)──► Nginx Proxy Manager (SSL)
                                          │
                                          ▼
                         gametrace-web container (nginx :80, host :8020)
                          ├─ /                serve static SPA (try_files → index.html)
                          ├─ /api/v1/*  ─────► proxy_pass http://<backend>:8010
                          └─ /covers/*  ─────► proxy_pass http://<backend>:8010
```

- **Same-origin by design.** The SPA calls relative `/api/v1/...` and renders covers from
  relative `/covers/...`. nginx proxies both to the backend. The backend has **no CORS
  middleware** (verified), so this is the only clean option — never point the browser directly
  at `homelab:8010`.
- **Dev mode**: Vite dev server proxies `/api` and `/covers` to `http://homelab:8010`
  (configured in `vite.config.ts`), reproducing the same-origin shape locally.
- **Cover images**: server cover upload (`PUT /games/{id}/cover`) is not available to the
  web client (403). Custom covers are stored **locally** in `localCoversStore` (browser
  `localStorage`), matching the mobile pattern. Server `cover_image_url` is the fallback.

## 6. Navigation & Layout

Persistent **left sidebar** (collapses to icons under ~1100px):

```
◈ GAMETRACE
─────────────
▣ Pulpit         (Dashboard, /)
▤ Biblioteka     (Library, /library)
▦ Statystyki     (Analytics, /analytics)
＋ Dodaj sesję   (Add session, /sessions/new)
◉ Sesja głosowa  (Voice, /voice)
🗑 Kosz           (Trash, /trash)
⚙ Ustawienia     (Settings, /settings)
─────────────
◆ Administracja  (Admin hub, /admin — **admins only**)
```

### Responsive navigation

- **769px and wider:** the sidebar is persistent. Between 769px and 1100px it collapses to the 64px icon rail.
- **768px and narrower:** the sidebar is hidden and the top bar shows a **burger button** on its left. The
  burger carries `aria-expanded`, `aria-controls` (the sidebar id) and a translated `aria-label`
  (`nav.openMenu`, PL and EN).
- The burger opens the sidebar as an **off-canvas drawer** (up to 300px, at most 85% of the viewport width)
  over a dimmed backdrop. The drawer shows full labels, a close button and the usual footer actions.
- The drawer closes on backdrop click, on the close button, on `Escape`, on any route change and when the
  viewport grows past 768px. `Escape` is ignored while a dialog such as logout confirmation is open, so the
  dialog closes first.
- Focus moves to the close button when the drawer opens, `Tab` and `Shift+Tab` wrap inside it, the page
  behind it is `inert`, and focus returns to the burger on close.
- The page behind the drawer cannot scroll while it is open. The slide and fade transitions are dropped under
  `prefers-reduced-motion: reduce`.
- Below 560px the top bar wraps onto two rows so the title, the active session pill and the bot status
  stay readable.
- Navigating renders the new page's title and a skeleton right away. Lazy page chunks load under an inner
  `Suspense` in `AppLayout` and router transitions are off, so the previous page never stays on screen while
  the next chunk loads. The main column scrolls back to the top on every path change.

The sidebar has a single admin entry point. It lands on `/admin`, an internal three-tab
shell (**Przegląd · Zgłoszenia · Katalog**) — see §7. Admin actions (enrich, IGDB link,
alias, merge, global cover) live only inside this panel; game detail exposes no admin
controls to anyone, admin or not.

Top bar (sticky): page title on the left; on the right a **bot/health status pill**
(**dashboard only**, it is flavour and covered content or navigation elsewhere)
and, whenever a session is `ONGOING`, a **pinned live timer** ("AKTYWNA SESJA · 01:23:45")
that links to the active game. Both pull from the dashboard poll / health query already in
cache.

## 7. Pages

| Route               | Page             | Contents |
|---------------------|------------------|----------|
| `/welcome`          | Landing          | Public onboarding — what GameTrace is, how to get started. Footer links to privacy policy. |
| `/download`         | Download hub     | Public APK download + install help (also `/download/`). |
| `/login`            | Auth             | Link-code form (default); optional dev username mode. Redirects to `/` when already authed. Footer links to privacy policy. |
| `/auth/discord/callback` | OAuth callback | Public Discord OAuth PKCE authentication callback. |
| `/faq`              | Knowledge base   | **Public** (no auth). PL/EN via `faq` i18n namespace. Interactive FAQ accordion with live search, category navigation, permalinks, and troubleshooting guides. |
| `/privacy`          | Privacy policy   | **Public** (no auth). PL/EN via `privacy` i18n namespace. Full GDPR notice (`https://gametrace.rscibor.dev/privacy`). Language switcher on-page. Contact + 7-day account deletion note. |
| `/delete-account`   | Delete request   | **Public** (no auth). Self-service account deletion request initiating 7-day grace period. |
| `/account/deletion-scheduled` | Deletion scheduled | Public confirmation screen after requesting account deletion. |
| `/account/pending-deletion`   | Pending deletion   | Blocking intercept screen for accounts pending deletion (with cancel option). |
| `/`                 | Dashboard        | Active-session card (live timer, 30s poll) · today/7d/avg-session tiles · idle hero spotlight · pending-error banner · recent sessions (last 5, COMPLETED+ERROR). |
| `/library`          | Library          | Cover grid; tabs **Wszystkie / Do sprawdzenia / Inne**; server-side search; pagination; click → detail. |
| `/library/:gameId`  | Game detail      | Header (cover, name, enrichment status) · total time · paginated sessions · **local cover** (everyone) · **ignore toggle**. No admin controls here — merge and global cover live only in the admin catalog. |
| `/analytics`        | Analytics        | The powerhouse — see §8. |
| `/sessions/new`     | Add session      | Game search/resolve, start/end via `DateTimePicker`, notes. **409 conflict** rendered inline with the conflicting session. Prefill via query params (from Voice). |
| `/sessions/:id/edit`| Edit session     | Edit `end_time` only (`PATCH`); the start stays read-only with a short explanation next to it (whether it should stay locked is still open). **Discard ERROR** → `DELETE` (soft-delete to trash). ONGOING is read-only. System notes displayed read-only when present. Times are wall clocks in the **profile timezone**, converted back to UTC on save. Saving opens the game page, like Cancel. Leaving with unsaved changes (Cancel, back link, sidebar, browser back) asks first through `useBlocker`. The form's own navigations after a save, a delete or a discard are never held. If such a navigation does not happen (a history step with nowhere to go), the form goes back to holding the next attempt to leave. The game field loads the game by id, so a session of a game "Do sprawdzenia" (absent from the picker) still shows its name. If that fetch fails, it shows the name from the session's own `game`. The overlap notice (409) sits above the buttons. |
| `/voice`            | Voice            | Browser `MediaRecorder` capture → `POST /voice/transcribe` → resolve game → redirect to `/sessions/new` prefilled. |
| `/trash`            | Trash            | Trashed sessions, **`purges_at` countdown**, **restore** (re-validates conflict), **hard-delete**. |
| `/settings`         | Settings         | Profile · timezone · `weekly_report_enabled` + `push_enabled` toggles · bot/health/version · logout. |
| `/admin`            | Przegląd         | **Admin only.** Overview hub (`GET /admin/stats/overview`). Passive context tiles (users, sessions, hours, games) plus attention tiles (do sprawdzenia, w kolejce, otwarte zgłoszenia) that link into the other two surfaces pre-filtered. Tiles at zero render inert. |
| `/admin/reports`    | Zgłoszenia       | **Admin only.** User report inbox — status filter, list + inspector, triage to `triaged`/`closed`. |
| `/admin/catalog`    | Katalog          | **Admin only.** Master-detail catalog surface. Filter/search/sort/paginate state lives entirely in the URL query string. Selecting a row opens an inspector with re-queue enrich, IGDB link, add alias, merge, and global cover upload. The merge target picker searches the **global** admin catalog (not the admin's personal library), so games the admin never played are still mergeable. Honours an incoming `?status=` from the overview tiles. On narrow screens the catalog table scrolls horizontally inside the list pane (edge fade and a visible scrollbar). Pagination stays outside the scroller. User-facing lists such as session history and trash already stack into cards, so they do not use this pattern. |

## 8. Analytics Page (the differentiator)

A window selector (`?days=`, default 7; presets 7/30/90/365) drives a grid of independent
panels, each with its own query and its own loading / error / empty state so one failing panel
never blanks the page:

1. **Łącznie** — `total_seconds` for the window (big number).
2. **Ranking gier** — full `per_game` breakdown (sortable table + horizontal bars).
3. **Mapa aktywności** — `GET /stats/heatmap` 7×24 grid (custom CSS grid, orange intensity).
4. **Passa** — `GET /stats/streak` current + longest streak.
5. **Trend** — `GET /stats/trend?days=N` line/area chart (granularity adapts to window).
6. **Gatunki** — `GET /stats/genres` horizontal bars (note: tag exposure, can exceed total).
7. **Motywy** — `GET /stats/themes` horizontal bars (same caveat).
8. **Studia / Wydawcy** — `GET /stats/companies?role=developer|publisher` top-N, role toggle.
9. **Dekady premier** — `GET /stats/release-years` decade buckets bar chart.

On narrow screens (900px and below) the activity block stacks under the ranking and the ranking stays visible, it no
longer collapses to an empty panel.

Pending errors (from `/stats/summary`) surface a "napraw" link to the relevant edit page.

## 9. Data Layer

API modules mirror the backend, ported and extended from the mobile `app/api/*`:

- `auth` (link, login, logout), `profile` (me, settings), `sessions` (list, get, trash, create,
  patch `{ end_time? }`, delete, restore, hard-delete), `games` (list as `GameListResponse`,
  get by id, resolve, sessions, stats), `admin` (overview, catalog list, enrich, IGDB
  match/link, aliases, merge, global cover, reports list/triage), `stats` (summary, dashboard, heatmap, streak, trend,
  genres, themes, companies, release-years), `voice` (transcribe), `preferences` (upsert, delete), `health`.

One typed TanStack Query hook per concern. Query keys are structured for targeted
invalidation — e.g. creating/patching/deleting a session invalidates
`['dashboard']`, `['sessions']`, the affected `['game', id, 'sessions']`, and `['stats', ...]`.

Session mutations (create, patch, delete, discard, restore) also invalidate `qk.game(gameId)`, so the Total and
Average tiles on the game page follow a change without a reload.

Shared types live in `src/types/api.ts`, ported from mobile and extended with the
endpoint shapes mobile never used (heatmap cell, streak, trend bucket, genre/theme/company
entry, release-year bucket, trash row with `purges_at`, profile/settings).

## 10. Design System (evolved/refined)

Keep the spirit — dark industrial, orange `#ff7a1a`, sharp corners (2–4px radius), uppercase
letter-spaced labels, orange accent bars — but refine for desktop:

- Port the mobile palette (`theme/colors.ts`) verbatim into CSS custom properties.
- Type pairing: **Space Grotesk** (display/labels) + **DM Sans** (body), via `@fontsource`.
- Type scale: no user-visible text is smaller than **12px**. The floor lives in `theme/global.css` as
  `--fs-xs: 0.75rem`, and small text uses `font-size: var(--fs-xs)` instead of a hard-coded px value.
  Do not add `10px`, `11px` or other sub-12px sizes to text, including badges, table headers, legends and captions.
- Uppercase labels may stay uppercase, but only at `--fs-xs` or larger, with modest tracking. Use
  `letter-spacing: var(--ls-caps)` (`0.12em`) instead of wide px values such as `2px` or `3px`.
- Sizes of icons, borders and gaps are not part of the type scale. When a bigger label breaks a tight layout
  (badges, stat tiles, table headers, period pills), fix the layout and keep the 12px floor.
- Dense admin tables that cannot stack keep a readable column width and scroll horizontally
  inside a wrapper, with an edge fade and a visible scrollbar. Do not clip columns with `overflow: hidden`.
  This still applies at 390px with the sidebar hidden, because the catalog table needs about 520px of width
  and the content area is about 340px.
- **Color meaning.** Red (`--error`, with `--error-tint` and `--error-border`) is for errors and destructive
  actions: the error banner (including the missing microphone banner), error toasts, field errors and invalid
  input borders, the delete and permanent delete buttons (`Button` variant `danger`), delete confirmations and the
  account deletion dialog. Gold (`--warn`) is for warnings and things that need attention: the overlap notice,
  sessions that need fixing, pending errors, sample data notices. Orange stays the brand accent.
- Add a small **chart color ramp** derived from orange/warn for multi-series charts.
- Desktop affordances: hover/focus states, denser tables, skeleton loaders, a toast system.
- Reusable primitives: `Button`, `StatTile`, `SectionHeader`, `Cover`, `LiveTimer`,
  `ErrorBanner`, `Toast`, `Skeleton`, `Panel`.

**UI copy.** User-visible strings (locale JSON and hardcoded UI text) follow a
fixed punctuation rule:

- No em dashes (`—`), en dashes (`–`), semicolons, middle dots, or arrows.
- Inside a sentence, a dash becomes a comma. If the next clause explains the
  first, use a colon. If a new thought starts, end the sentence with a period.
- Document and page titles use ` | `, for example `Usuwanie konta | GameTrace`.
- Empty-value placeholders and date or time ranges use a plain hyphen (`-`).
- Polish copy must read naturally and stay grammatically correct. The same
  rule applies to the English locale.

## 11. Error Handling

- Global axios 401 interceptor → `teardownAuth()` (clear token + query cache). Route guard sends unauthenticated users to `/welcome`.
- Per-panel/query error UI (ported `ErrorBanner`), never a full-page blank for one failure.
- **409 conflict** on session create/edit/restore: parse `ConflictResponse`
  (`detail.detail` + `detail.conflicting_session`) and render the conflicting session inline.
  A 409 whose body has no renderable `conflicting_session` (missing, null, array, or partial
  object without session/game fields) is not parsed as a conflict. `useSessions` then shows
  the generic `sessions:toast.conflictUnknown` toast instead of failing silently. A parsed 409
  never toasts, the page shows it inline.
- Mutation feedback via toasts (success/failure).
- Voice flow explicit state machine: `idle → recording → processing → (prefill | error)`,
  including a `PERMISSION_DENIED` path when the mic is blocked. A missing, busy or unsupported microphone
  or one blocked by the browser's permissions policy (`SecurityError`, also `VoiceMicrophoneError`) is told apart from a connection error and shows the red "BRAK MIKROFONU" banner, not the
  connection one.
- The welcome wizard closes on `Escape`, like its close button.

## 12. Time & Timezone

- All timestamps are rendered in the **user's timezone** (from `/profile/me`), using
  `Intl.DateTimeFormat` / `toLocaleString('pl', { timeZone })`.
- Session start/end use `DateTimePicker` (`components/ui`), not the native `datetime-local`
  input. The native input formats by the browser locale, so an English browser showed
  US month-first dates with AM/PM. The picker labels the value in the app language
  (`pl-PL` or `en-GB`, 24-hour) and mirrors the mobile `DateTimeSheet`: Monday-first month
  grid, hour and minute columns, arrow keys on the grid and columns. It still reads and
  writes the same `YYYY-MM-DDTHH:mm` wall-clock string (helpers in `lib/dateTime.ts`), and
  an empty end on submit shows "Podaj zakończenie." since there is no native `required`.
- **Session form timezone.** The add and edit forms read and write wall clocks in the profile timezone, the
  same one the lists use, not the browser zone. `isoToZonedValue` and `zonedValueToDate` (`lib/dateTime.ts`) convert
  with `Intl` and are DST safe: a wall clock in the spring gap resolves to the instant just after the gap, and the
  repeated autumn hour resolves to the stored instant when the form is editing a session whose stored end shows that wall clock, otherwise to the earlier of its two instants. On edit, saving without changing the displayed end sends the stored `end_time` unchanged, so its seconds are kept. Hydration waits for the profile so the zone is never
  guessed. When the profile zone is missing or invalid the browser zone is used.
- **Date formats.** The compact format (`08 gru, 12:44`, `formatDateShort` and `formatTimeShort`) is only for
  list rows: history, the dashboard recent list and the trash rows. Everywhere else dates are numeric with the
  year in the app locale (`pl-PL` gives `08.12.2026, 12:44`, `en-GB` gives `08/12/2026, 12:44`): the picker label,
  the overlap notice, the delete dialog, the first played tile (`formatDateFull`). Trend chart axes show day and
  month (`08.12`) or month and year (`12.2026`), and the tooltip shows the full date and the duration.
- Durations formatted as `Xh Ym` (or `Ym`); helper shared across pages. Minutes are rounded to the **nearest**
  minute (30 s and above rounds up), in `formatDuration` and `durationParts` alike, so ranking rows, library
  cards, session rows and totals use one rule. The sum of rounded rows can still differ from the rounded total
  by a minute, because each value is rounded on its own. Live timers and the voice recording clock keep counting
  elapsed seconds and are not rounded.
- **Last played** (`Ostatnio grane`) is counted from the session **end** on the library card and on the game page.
  The value comes from the backend (`last_played` of `GET /games` and `GET /games/{id}/stats`), which before
  counted the library from the session start. The matching backend change is on branch `fix/wkck6-usability` of
  gametrace-backend. A running session counts as now, and `ERROR` sessions are left out unless a game has only
  those. The web app needs no change for this.
- Live timer ticks client-side every second from `start_time` (ported `LiveTimer`).

## 13. Testing Strategy

- **Vitest + React Testing Library + MSW** (mock the whole `/api/v1` surface with fixtures).
- Priority coverage: api client (bearer + 401), auth/link flow, session create incl. 409
  conflict, dashboard polling + live timer, each analytics panel renders from a fixture,
  voice state machine (mocked `MediaRecorder`), trash restore/hard-delete, admin catalog
  ops (MSW handlers for `/admin/games/*`).
- Formatting/util helpers get plain unit tests.

## 14. Deployment

- **Multi-stage Dockerfile**: `node:22-alpine` build (`npm ci && npm run build`) →
  `nginx:alpine` serving `/dist` with SPA fallback + the `/api` & `/covers` proxy.
- **`docker-compose.yml`**: `gametrace-web` service, `8020:80`, `restart: unless-stopped`,
  `label app=gametrace-web`. Reaches the backend via the `gametrace-backend_default` Docker
  network (`gametrace_api:8010`).
- **NPM**: proxy host `gametrace.home → host :8020` with SSL. `.home` resolves via Pi-hole.
- Port **8020** (3050 = portfolio-site, 3060 unused).
- **CI**: GitHub Actions runs lint, test, build, and a Docker build smoke step.

## 15. Repo Structure

```
gametrace-web/
├── docs/
│   ├── product-spec.md            ← this file
│   └── IMPLEMENTATION_PLAN.md
├── public/
├── src/
│   ├── api/          # axios client + one module per endpoint group
│   ├── hooks/        # TanStack Query hooks (queries + mutations)
│   ├── components/   # reusable primitives + layout (Sidebar, TopBar, charts)
│   ├── pages/        # one folder/file per route
│   ├── store/        # Zustand: authStore, settingsStore
│   ├── theme/        # colors/tokens (.ts + CSS vars), global.css
│   ├── lib/          # formatters, timezone, query client, constants
│   └── types/        # api.ts
├── test/             # setup, MSW handlers, fixtures
├── Dockerfile
├── nginx.conf
├── docker-compose.yml
├── vite.config.ts
├── tsconfig*.json
├── package.json
└── README.md
```
