# Jalna First Sports Event

Standalone participant registration and organizer application for Jalna Sports Fest. Extracted from [Project-JalnaFirstWeb](https://github.com/gupta1123/Project-JalnaFirstWeb) at commit `e5d0d32`, with the same cards, colors, dark/light mode and accent controls. This repository runs independently of the municipal administration frontend.

## Run locally

Requires Node.js 24 and npm. Node 24 is used by the TypeScript-based unit tests.

```sh
npm ci
cp env.example .env.local
npm run dev
```

Open [localhost:3000](http://localhost:3000). The development and production start scripts both use port **3000**.

```sh
npm run build
npm start
```

## Pages

| Route | Purpose |
| --- | --- |
| `/` | Opens login for signed-out users, or the sports portal for an existing session |
| `/sports-fest` | Sports, categories, fees, rules and prizes |
| `/sports-fest/register` | Athlete and team registration, documents and consent |
| `/sports-fest/my-registrations` | Own entries, corrections, payment status and Razorpay checkout |
| `/sports-fest/draws` | Published fixtures and results |
| `/events` | Organizer home: what to do now, by stage of the event |
| `/events/registrations` | Entries: check them one after another, approve or reject, roster corrections |
| `/events/athletes` | Athlete directory and document review |
| `/events/categories` | Sports, categories, fees, capacity and eligibility rules |
| `/events/draws` | Matches: make and publish draws, set match times, enter scores |
| `/events/policy` | Registration policy documents |
| `/events/audit` | Activity history |
| `/events/settings` | Event settings |

## Accounts and backend

The app opens on `/login` when signed out. Use the same email and password as your existing **My Jalna account**; login sends the same `POST /api/auth/login` request to the shared backend. Admin, superadmin and owner accounts go to `/events` after login; participants go to `/sports-fest`. A requested registration or organizer page is preserved through login, and signing out returns to the login screen. The standalone frontend does not create a new database or account system. The Carnival `/me` response controls organizer access, and the backend authorizes all protected operations. Public visitors can still browse sports and published fixtures through their direct links.

`NEXT_PUBLIC_API_BASE_URL` configures the My Jalna authentication API. `CARNIVAL_API_URL` optionally configures a separate server-side Carnival backend origin. Both default to the existing Jalna backend; use origins without `/api/carnival/v1`.

Sports API calls go through this application's `/api/carnival/v1` proxy. No municipal complaints, staff, teams or reporting pages are included. See [integration notes](docs/CARNIVAL_WEB.md) for endpoint behavior, backend contract limitations and isolated fixture testing.

## Try the screens without a backend

```sh
npm run dev:mock
```

Open [localhost:3001/events/draws](http://localhost:3001/events/draws). Every Sports Fest call is answered inside the browser with pretend data, so no real server, sign-in or data is involved. Changes live in that tab's session storage and vanish when you reset. Pick a case with the panel at the bottom-left, or add `?mock=` to the address:

| Case (`?mock=`) | What it shows |
| --- | --- |
| `not-started` | Registration has not opened, no players |
| `no-players` | Registration open, nobody registered yet |
| `open` (default) | Registration open, entries coming in, some waiting for a check |
| `closed` | Registration closed: categories ready to draw, drawn, timed and published |
| `live` | Event running: matches today to score, some already scored |
| `over` | Event over: every score entered, winners listed |
| `participant` | A participant's own entries and published fixtures |
| `old-rule` | The old server rule: unpaid or pending entries block a draw |
| `slow` / `server-error` | Two seconds per call / every call fails |

Registration, payment and file uploads are not simulated. The mock code is in `src/lib/carnival/mock/` and is only loaded when `NEXT_PUBLIC_CARNIVAL_MOCK=1`.

## Verify

```sh
npm test
npm run typecheck
NEXT_DIST_DIR=.next-verify npm run build -- --no-lint
```

Synthetic fixture accounts are local test data only. Live payment completion and authenticated backend contract verification require a staging account and Razorpay test mode.
