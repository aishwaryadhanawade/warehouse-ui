# Warehouse Management System – UI

React + TypeScript single-page app for a 5×5 warehouse (A1 is the transfer point, 24 storage locations,
one pallet each). It talks to a Django REST Framework API (separate repository).

| | |
|---|---|
| UI repository | https://github.com/aishwaryadhanawade/warehouse-ui (this repo) |
| API repository | https://github.com/aishwaryadhanawade/warehouse-api – setup in its [README.md](https://github.com/aishwaryadhanawade/warehouse-api#readme) |
| Hosted UI / API | https://warehouse-ui-nu.vercel.app / https://warehouse-api-n3py.onrender.com (browser login URL: https://warehouse-ui-nu.vercel.app/login; API health: https://warehouse-api-n3py.onrender.com/health/) |
| Design | [DESIGN.md](DESIGN.md) |
| AI usage | [AI_USAGE.md](AI_USAGE.md) |

**Demo usernames:** `demo_admin`, `demo_auditor`, `demo_technician`. Passwords are not stored in this repository;
they are supplied through environment variables (below).

Free hosting tiers sleep when idle, so the first request after a pause can take 30–60 seconds. Status of
hosting is listed under *Known limitations*.

## Roles
| Role | Can do |
|---|---|
| Admin | Everything: load/unload, auditor dashboard, create users, change roles, reset passwords, remove/restore access |
| Auditor | Read-only: map, pallet details, shuttle, dashboard (counts, 7-day chart, pallet inspection) |
| Technician | Map, pallet details, shuttle, **load and unload** |

Every role can view the map, pallet details and shuttle. Restrictions are enforced by the API (403) and mirrored
in the UI (links/buttons hidden, routes redirected).

## Runtimes
- Node.js **20+** (developed on 24.15.0), npm 10+
- Python **3.12+** for the API (developed on 3.14.4)

## Run locally
1. Start the API (see the API README), e.g. on `http://127.0.0.1:8000`, with
   `CORS_ALLOWED_ORIGINS=http://127.0.0.1:3000` and its demo accounts seeded.
2. In this repo:
```bash
npm install
npm start            # Vite dev server, honours HOST and PORT (default 127.0.0.1:3000)
```
3. Open `http://127.0.0.1:3000` and sign in with a demo account.

`npm run build` type-checks and produces `dist/` for static hosting.

### Environment variables
| Variable | Used by | Default |
|---|---|---|
| `HOST`, `PORT` | dev server | `127.0.0.1`, `3000` (fails rather than picking another port) |
| `VITE_API_BASE_URL`, `REACT_APP_API_BASE_URL`, `API_BASE_URL` | UI → API address; first one set wins, read when the dev server/build starts | `http://127.0.0.1:8000` |
| `UI_BASE_URL` / `BASE_URL` | Playwright target | `http://127.0.0.1:3000` |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_PASSWORD` | Playwright logins (same values the API's `seed_demo` used) | required for tests |
| `EVAL_{…}_USERNAME` | Playwright logins | `demo_admin` / `demo_auditor` / `demo_technician` |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | JSON report path | `test-results/results.json` |

See `.env.example` (placeholders only).

## Tests (Playwright, Chromium)
The suite drives the real UI against a running UI and API; it does **not** start servers itself.
```bash
# once
npx playwright install chromium

# API running with seeded demo data, UI running (npm start), then:
export UI_BASE_URL=http://127.0.0.1:3000 API_BASE_URL=http://127.0.0.1:8000
export EVAL_ADMIN_PASSWORD=... EVAL_AUDITOR_PASSWORD=... EVAL_TECHNICIAN_PASSWORD=...
npm test
```
Windows PowerShell: use `$env:NAME = "value"` instead of `export`.

**What is covered (23 tests, `tests/`):** login form (bad and good credentials); two logins of one user get separate
sessions and signing out of one leaves the other working; auditor read-only in UI and API
(403); technician blocked from dashboard/users in UI and API; unauthenticated 401; load → occupied with details →
confirmed unload; client-side validation; duplicate pallet number; load into a cell another session just filled
(409, nothing overwritten); API rules (transfer point, unknown cell, bad quantity, empty unload); admin creates a
user who can log in, then removing access invalidates the existing session and blocks login; weak password and
admin-account protection; 5×5 grid and legend; a change from another session appearing within 5 s; dashboard
numbers vs the API, chart and 7-day table; shuttle values; mobile (375 px) layout.

**Repeatability:** tests use run-scoped pallet numbers, pick free cells dynamically, and unload what they loaded
after each test. They run serially (one worker) because they share one database. Each run leaves behind one
disabled `pw_user_<runid>` account (users can be deactivated, not deleted).

**Recorded results** (local, SQLite, Chromium, demo data freshly seeded): **23 passed, 0 failed, 0 skipped** (about
1–2 minutes, depending on machine load), run after the per-session-token change. Before that change the earlier 18
tests passed on two consecutive runs on the same database. I also confirmed a test fails when it should (login test
with a wrong password). Not yet run against the hosted deployment – see below.

## Known limitations
- **Hosting:** UI on Vercel (static build), API on Render (free web service) with a Render free Postgres database. Deployed and manually checked on 2026-12-01: API `/health/` returns ok, CORS allows the UI origin, and a technician sign-in, map, shuttle page and role redirect worked. The Playwright suite has not been recorded against the hosted site in this document. Free tiers sleep when idle (first request can take up to a minute), and the free Render database expires after about 30 days.
- **Sessions:** each login has its own token (7-day lifetime), so logging out affects only that device. Removing a
  user's access or resetting their password ends all of their sessions. There is no "sign out everywhere" button.
- **Polling, not push:** the map refreshes every 3 s; the dashboard every 5 s (history 15 s).
- **Dashboard history is sample data** for the six days before "today"; only today's value is live. See DESIGN.md.
- Admin accounts exist only through `seed_demo`; the API can create auditors and technicians but not admins, and
  admin accounts cannot be demoted/deactivated through the API.
- Users cannot change their own password; an admin resets it.
- Pallet list is capped at 500 rows (no pagination). Login throttle is per server process (in-memory).
- Tests cover Chromium only; there is no true parallel-request concurrency test (the race is handled by a row lock
  plus a database constraint, and the "cell just taken" case is tested sequentially).
- The production bundle is ~1 MB (303 kB gzip); no code splitting.
