# Design

## 1. Interpretation of the brief
- The floor is a 5×5 grid, columns A–E, rows 1–5. **A1 is the transfer point** and never stores a pallet, so
  capacity is **24**. Operations are instantaneous; there is no shuttle simulation.
- **Load** = palletise at A1 + shuttle to a chosen free location, as one atomic step. **Unload** = shuttle returns the
  location's pallet to A1 and it **leaves stock**. A1 is transient, so there is no separate "clear tray" step.
- "Remove user access" means **deactivate** (reversible, keeps history intact), not delete.
- "Technician/Auditor/Admin" are exactly three roles. Admins can create only auditors and technicians through the API.

## 2. Architecture
```
Browser (React + TS + MUI + TanStack Query)  --HTTPS/JSON, Authorization: Token-->  Django REST Framework
                                                                                         |
                                                                       SQLite (local) / Postgres (hosted, DATABASE_URL)
```
- **UI** (`src/`): `api/client.ts` (fetch wrapper, error type, 401 handling), `auth/AuthContext.tsx`, `pages/`
  (Login, Map, Shuttle, Dashboard, Users), `components/` (WarehouseGrid, CellDialog, LoadDialog, Layout).
  Server state is held by TanStack Query; map polling is `refetchInterval: 3000`.
- **API** (`core/`): `models.py`, `permissions.py` (role classes), `serializers.py` (validation), `services.py`
  (all state changes, in transactions), `views.py` (thin), `exceptions.py` (uniform error body).
- **Auth:** DRF token auth. Two origins (UI and API) make cookie sessions need CORS-with-credentials, SameSite and CSRF
  handling; a header token avoids that and can be revoked server-side. Trade-off: the token sits in `localStorage`
  (readable by XSS; the UI renders no raw HTML). **Each login creates its own token** (`SessionToken` row, 160-bit
  random key, 7-day lifetime checked on every request), so logging out of one device leaves the user's other devices
  signed in. Deactivation and password reset delete all of the user's tokens.

## 3. Data model
| Table | Notes |
|---|---|
| `User` (custom) | Django `AbstractUser` + `role` (admin/auditor/technician); `is_active=False` removes access |
| `Location` | 25 rows seeded (`A1`…`E5`), `is_transfer_point` for A1 |
| `Pallet` | pallet_number, barcode, item_name, quantity, `location` FK, `status` (in_stock/removed), loaded_by/at, unloaded_by/at |
| `StockEvent` | load/unload audit trail (who, what, where, when); feeds "recent activity" |
| `Shuttle` | single row: identifier, status, battery_percent (read-only in the app) |
| `OccupancySnapshot` | one row per UTC date: occupied, free |

Pallets are **kept** after unload (`status=removed`) so the auditor can inspect history. Database constraints:
one *in-stock* pallet per location, unique *in-stock* pallet number and barcode (partial unique constraints, so
identifiers can be reused after a pallet leaves), quantity > 0, battery ≤ 100.

## 4. Permissions
| Capability | Admin | Auditor | Technician |
|---|:-:|:-:|:-:|
| View map, pallet details, shuttle | ✔ | ✔ | ✔ |
| Load / unload | ✔ | ✗ (403) | ✔ |
| Dashboard (counts, history, pallet inspection UI) | ✔ | ✔ | ✗ (403) |
| User administration | ✔ | ✗ | ✗ |

Enforced per view by permission classes; the default for every endpoint is "authenticated". The UI hides links and
redirects routes, but the API is the authority (and is what the tests check with direct calls).
Note: the pallet *list/detail* endpoints are readable by every role (the brief says everyone can view pallet
details), so the dashboard's pallet table could in principle be fetched by a technician through the API; the
dashboard *summary* and *history* endpoints are auditor/admin only.

## 5. Workflows, validation and failure handling
**Load** (`POST /api/pallets/load/`): validated server-side – all fields required and trimmed; pallet number and
barcode ≤ 50/64 chars, letters/digits/`.`/`_`/`-` only; item name ≤ 120; quantity integer 1–10 000; destination must
exist (case-insensitive) and not be A1. Then, in one transaction with a row lock on the location: location must be
free (**409** if not), pallet number and barcode must not be in stock (**400** with field errors). The UI repeats the
basic checks before sending, lists only free cells as destinations, shows field-level server errors, and refetches
the map on failure so a stale view corrects itself.

**Unload** (`POST /api/locations/<code>/unload/`): A1 → 400; unknown → 404; empty → **409**; otherwise the pallet is
marked removed (with who/when) and an event is logged. The UI asks for confirmation first.

**Concurrency:** `select_for_update` on the location serialises writers on Postgres (SQLite serialises writers by
itself). If two requests still race, the partial unique constraint raises `IntegrityError`, which is returned as 409
instead of a 500. Nothing is silently overwritten.

**Errors** share one shape, `{"detail": "...", "errors": {field: [messages]}}`, with 400 validation, 401
unauthenticated, 403 wrong role, 404, 409 state conflict. Network failure shows "cannot reach the server" and the
map keeps its last known state with a warning. A 401 on a protected call clears the session and returns to login.

**Users:** username unique (case-insensitive); password ≥ 10 chars plus Django's common/numeric checks; roles limited to
auditor/technician. Admin accounts cannot be demoted or deactivated via the API (prevents lock-out). Deactivating a
user or resetting their password deletes all of their session tokens, so access ends immediately.

**Login:** generic error for wrong password and for deactivated accounts; throttled at 60/min per client.

## 6. The history chart – what the numbers mean
Each bar is **one UTC calendar day**: *occupied* = storage locations holding a pallet **at the end of that day**;
*free* = 24 − occupied, so every bar sums to 24.
- **Today** is computed live from current stock, so it always matches the map.
- **Earlier days** come from stored `OccupancySnapshot` rows. In production `python manage.py snapshot_occupancy`
  would run at 23:59 UTC each day to write one.
- **Demo data:** `seed_demo` inserts six fixed past values (5, 7, 9, 8, 10, 9 occupied) so every fresh database gets
  the same chart. These are **synthetic**: they are not derived from `StockEvent` history, so they will not reconcile
  with the sample pallets' load times. A missing day would show as "—" with source "missing".

## 7. Local vs hosted
Same code. `DATABASE_URL` selects Postgres; otherwise SQLite at `SQLITE_PATH`. Hosted deployments must set
`SECRET_KEY`, `DJANGO_ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS`. Row locking is real on Postgres only; constraints
protect both. Free tiers may sleep (cold start).

## 8. Seeding and safety
`seed_demo` is idempotent: creates locations/shuttle if missing, creates/updates only the three demo accounts from
`EVAL_*` variables (passwords are never in the repo), inserts sample pallets only into a completely empty
warehouse, and adds history only for missing dates. It never deletes data and there is no destructive reset command.

## 9. Trade-offs
| Choice | Alternative | Why |
|---|---|---|
| Polling every 3 s | WebSocket/SSE | Meets the 5 s requirement with no extra infrastructure; costs more requests |
| Token auth | Cookie session / JWT | No CSRF/CORS-credentials complexity; revocable; XSS exposure accepted |
| Deactivate users | Hard delete | Keeps audit trail and foreign keys |
| Keep unloaded pallets | Delete rows | Auditor can inspect history; identifiers reusable via partial constraints |
| Seeded history | Derive from events | Needed to show a 7-day chart on a fresh database; documented as synthetic |
| MUI | Custom CSS | Accessible components, faster to build; larger bundle |
| Token per login, 7-day expiry | One token per user | Logout affects one device only; costs one extra table and an expiry check. Expired rows are pruned at the user's next login, not by a scheduled job |

## 10. Deferred work
httpOnly cookies instead of `localStorage`; a "sign out everywhere" action and a session list; SSE/WebSocket updates; pagination and richer pallet filters; users changing
their own password; scheduled snapshots wired to a real scheduler; an audit-log screen using `StockEvent`; code
splitting; a parallel-HTTP concurrency test; cross-browser and accessibility audits; CI running both test suites.
