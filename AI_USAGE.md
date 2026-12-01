# AI usage

## Tools
- **Claude Code** (Anthropic's coding agent, desktop app, model Claude Sonnet 5.5) was used for planning, writing
  most of the code in both repositories, the Playwright tests, and a first draft of the documentation.
- A built-in browser pane in the same app was used by the agent for manual checks of the running UI.
- No other AI tools. Paid/free status of the tool is not relevant to the work and is not described here.

## What the AI did
| Area | AI contribution |
|---|---|
| Planning | Turned the brief into a requirements list, data model, API surface, build order and a list of likely interview questions |
| API (Django/DRF) | Models and constraints, role permission classes, serializers/validation, load/unload service with transactions, user admin, `seed_demo`, `snapshot_occupancy`, `/health/`, 27 Django tests |
| UI (React/TS) | Pages, polling map, load/unload dialogs, dashboard chart, user admin, responsive layout, API client |
| Playwright | Config, helpers and 23 tests |
| Later change | Replaced one-token-per-user with per-login session tokens (model, authentication class, migration, tests, doc updates) |
| Docs | Drafts of the READMEs, DESIGN.md and this file |

## How the output was checked
Things that were actually run during development:
- **API:** `python manage.py test` – 32 tests passing (role matrix, load/unload rules, duplicates, constraint,
  seed idempotency, user admin, session tokens: separate logins, single-session logout, revocation on reset or
  deactivation, expiry). A fresh-database run of `migrate --noinput`, `seed_demo` twice (counts unchanged:
  3 users, 25 locations, 8 pallets, 6 history days), `runserver --noreload`, then `curl` against `/health/`, a
  technician hitting the dashboard (403), loading an occupied cell (409) and a CORS preflight.
- **UI:** `tsc --noEmit` and `npm run build` pass. The running app was driven in a browser: login, load a pallet,
  see it occupied with details, confirmed unload, dashboard, users page, and a 375 px mobile view.
- **Playwright:** the first 18 tests passed on two consecutive runs against live servers; after the session-token
  change the suite (now 19 tests) passed once more against restarted servers with the existing local database
  migrated. A deliberate negative check (wrong
  password via environment) made the login test fail, to confirm the assertions are not vacuous.

## Concrete problems found and corrected
- `npm install` pulled **MUI 9**, which no longer accepts props the generated code used (`inputProps`, `SelectProps`,
  system props such as `gap`/`flexWrap` on `Stack`); type-check failed with 16 errors. Fixed by pinning MUI to v7.
- The first API test run was very slow because Django's password hasher is deliberately expensive; a fast hasher is
  now used **only** when running `manage.py test`.
- On a 375 px screen the header wrapped "Sign out" onto two lines; the user chip is now hidden on small screens and
  the user is shown in the nav drawer.
- After a successful load, MUI logged an out-of-range select value warning (the just-filled cell was no longer in the
  free list); the select now only keeps a value that is still offered.
- An early view of the dashboard looked unchanged right after navigation; this was render timing, confirmed by
  re-checking, not a bug. A login attempt interrupted by a full page reload was likewise my test sequence, not an app fault.
- Messy inline imports and a leftover conditional in `LocationDetailView` from the first draft were cleaned up.

## Remaining uncertainty
- Hosted deployment: Deployed on 2026-12-01 (Vercel for the UI, Render plus Render Postgres for the API). I checked it by hand that day: `/health/`, CORS, and a technician sign-in with the map, shuttle page and a blocked `/dashboard`. The auditor and admin accounts were not covered in that manual pass.
- The Playwright suite has been run locally only; no result against the hosted deployment is recorded here.
- Concurrency safety relies on a row lock (Postgres) and unique constraints; only the sequential "cell just taken"
  case is tested, not truly simultaneous requests.
- Some design choices (admin-only-from-seed, UTC day boundaries, 7-day session lifetime) are my reading of an open
  brief; they are documented in DESIGN.md and I can change them.

## Candidate declaration – to be completed by the submitter
`TODO: In your own words, write what you personally reviewed, ran and changed, and confirm you can explain the
authentication flow, the load/unload transaction and the Playwright setup without AI assistance. Do not submit this
section unedited.`

## Later change: tester review
After the hosted demo was up, a manual tester-style pass found three usability issues, fixed afterwards: dates were
shown as an ambiguous `01/12/2026` with no timezone (now `1 Dec 2026, 09:37 GMT+5:30` in the viewer's own timezone); a sleeping free-tier server made login
look frozen (a "server is waking up" notice appears after 4 s); and the map did not show which pallet is where (each
occupied cell now shows its pallet number). The user forms now use inline validation a show/hide password toggle and a confirmation before removing access, and load-form validation was tightened to match the API's identifier
rule. Two tests were added (23 total, all passing locally).
