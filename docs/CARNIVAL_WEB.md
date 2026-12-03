# Sports Fest web integration

This standalone Next.js project contains participant registration and organizer review extracted from the municipal My Jalna frontend. It uses the supplied Carnival endpoint guide and existing My Jalna accounts. It runs independently of that frontend while retaining the shared backend and visual theme.

## Local use

```sh
npm ci
npm run dev
```

- Public event, category rules and fees: `/sports-fest`
- Registration form: `/sports-fest/register`
- Participant entries and payment: `/sports-fest/my-registrations`
- Public fixtures and results: `/sports-fest/draws`
- Organizer workspace: `/events`

The organizer workspace checks the Carnival `/me` response's `admin` flag before requesting `adminData`. The backend still owns authorization. The supported organizer roles are admin, superadmin and owner.

## Backend configuration

`CARNIVAL_API_URL` is a server-only origin, without `/api/carnival/v1`. It falls back to `NEXT_PUBLIC_API_BASE_URL`, then the existing Jalna Heroku API. No extra configuration is required for that backend.

Browser calls go to the same-origin `/api/carnival/v1` proxy. It forwards the existing `ss_token` as a bearer token, leaves JWT verification and business rules to the backend, rejects cross-origin mutations, disables caching of sensitive responses, and proxies protected file bytes. It never exposes the development login endpoint or payment webhook. Multipart boundaries and error statuses are preserved.

## Supported workflows

- Individual, pair and team entries using enabled, approved, open categories; live fees, roster size and age reference date.
- Athlete photo, age-proof and per-minor guardian consent uploads.
- Account-scoped session drafts, explicit current-policy acceptance, in-flight submission locking, and a recovery guard after ambiguous submission outcomes. The API must also enforce server-side idempotency, duplicate checks, capacity and registration windows.
- Razorpay Checkout using `createPaymentOrder` and `verifyPayment`; no client-side marking of payments as paid.
- Separate registration, review, payment and eligibility states; participant corrections and replacement of rejected documents.
- Organizer document decisions, registration approval/rejection, roster corrections, athlete removal, photo replacement and withdrawal, subject to backend restrictions.
- Category fee/capacity/closed settings and eligibility/roster/rules approval changes with reasons.
- Policy PDF activation, server-paginated athlete directory and audit log, filtered CSV exports with spreadsheet-formula protection.
- Draw generation, timetable creation, match results, publication and clearing through the documented actions. Public fixtures use only the public endpoint.

## Backend boundaries and contract verification

The supplied API guide does not include complete live registration/athlete, document-review, category-rule or bracket response examples. Normalizers support the documented fields and common nested document/detail structures; authenticated staging responses must be checked against them before release. Browser tests against the local fixture verify the UI and request wiring, not the live backend's undisclosed schema or business rules.

The registration form sends `event`, `name`, `contactRelationship`, `consent`, `consentVersion`, and `players`. Player data includes the documented first/last/mobile/DOB/gender/photo/document keys plus captain/substitute, school/team, and guardian/contact fields needed by the requirements. The backend team must confirm these field names and consent semantics. No live participant registration or financial mutation was used for development verification.

The API guide provides no operations for adding athletes to an existing roster, reopening a wholly rejected entry, cash payments, refunds, receipts/notifications, waitlist offers, retention/deletion policy management, general event copy/photos, or the overall event registration window. The UI does not invent those actions. The printable entry summary is not an official payment receipt. The current guide also states that schedule/result/publish/clear-draw actions are not audited.

The live public API was returning a 26 November 2026 opening date during implementation, while the supplied PRD specified 10 December. The UI follows the backend's date and category rules; organizers must reconcile the source configuration. The API's app-only copy also needs updating for the requested browser registration channel.

## Verification

```sh
npm run test:carnival
npx tsc --noEmit --incremental false
NEXT_DIST_DIR=.next-verify npm run build -- --no-lint
```

Build verification above skips lint; it still performs production compilation and TypeScript validation. The existing lint configuration is unchanged.

For isolated browser QA with synthetic, in-memory records, stop the normal dev server first and use the same port 3000:

```sh
node tests/fixtures/carnival-server.mjs
NEXT_DIST_DIR=.next-carnival-test CARNIVAL_API_URL=http://127.0.0.1:5010 NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:5010 npm run dev
```

Open `http://127.0.0.1:3000/login?next=/events` to keep test cookies separate from localhost. Fixture emails are `admin@carnival.test` and `participant@carnival.test`, with password `fixture-password`. These exist only in the fixture server; payments are disabled and nothing is stored in the real backend. Stop both fixture processes after testing and restore the normal server with `npm run dev`.

An actual staging account and Razorpay test mode are still required to verify protected production-shaped responses, the complete payment lifecycle, concurrency/capacity behavior, and backend duplicate/idempotency guarantees.
