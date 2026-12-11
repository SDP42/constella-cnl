# Phase 2a: shared foundation

*Completed 11 Dec 2026. This builds on [PHASE1_ARCHITECTURE_AUDIT.md](PHASE1_ARCHITECTURE_AUDIT.md).*

Phase 2a adds no new product feature. It sets up the base that StockSense and the other twelve features need: schema migrations, automated tests, configurable business rules, an entity-level change history and provenance columns. It also fixes two governance problems found in the audit.

## A. What was completed

1. **Alembic migrations**, with a baseline of the existing schema. Start-up runs them automatically.
2. **A pytest suite** of 49 tests, run on a throwaway database. Before this phase there were none.
3. **Configurable business rules** (`business_rule`) with dated versions. The deal-desk thresholds and the finance assumptions now come from this table. Their values are unchanged.
4. **An entity event history** (`entity_event`) with before and after values. Deal-desk requests, deal-desk decisions and rule changes write to it.
5. **A provenance mixin** with `source`, `is_synthetic`, `created_at`, `updated_at` and `created_by`, for every new table.
6. **Partner data scoping.** Partner tokens are now denied by default outside the partner workspace. Several single-record and copilot paths now also check scope.
7. **Ops Hub labelling.** Every illustrative feed has its own badge, and the stock explanation no longer claims to be measured.

## B. Why

- **Migrations.** `create_all` never changes an existing table. Without migrations, the first new column (for example a warranty date on `InstalledAsset`) would silently fail on a deployed database.
- **Tests.** The Definition of Done requires tests for business rules. The finance rules are now pinned, so moving them into the database provably changed no result.
- **Rules.** The brief asks for configurable rules, not hard-coded ones. Versions are dated and never overwritten, so the question "what was the margin floor when this deal was approved?" always has an answer.
- **Entity events.** `AuditLog` only records an HTTP path and a status. Commercial approvals need *what* changed.
- **Partner scoping.** A partner could read other partners' RFM scores, the internal outbox, rep emails, team performance and deal requests. This breaks the brief's rule against unauthorised access across partners.
- **Labels.** The brief requires synthetic and simulated data to be clearly identified.

## C. How it works

**Migrations.** `init_db()` in `app/core/db.py` decides what to do:

| Database found | What happens |
|---|---|
| No tables | `alembic upgrade head` |
| Tables but no `alembic_version` (built before this phase) | Stamp it at baseline `0001`, then upgrade. Existing rows are kept |
| Rebuild (`pipeline.build`) | Drop everything, then `upgrade head` |

**Rules.** `rules.get("dealdesk.margin_floor")` returns the version in force on the demo-clock date. A version is in force when `effective_from <= day < effective_to`. A change made with `POST /api/rules/{key}` must give a reason. It closes the open version, adds a new one, and writes an `entity_event`, all in one transaction. Changes can be future-dated but never backdated. Values are range-checked, so a typo such as `6` for `0.06` is rejected.

**Partner allowlist.** `current_principal` checks partner tokens against `PARTNER_PATHS` in `core/security.py`. The allowed paths are: me, meta, copilot, own account, own opportunities and their shape, pitch and feedback, own outbox messages, scheme progress, and the solution catalogue. Every other `/api` path returns 403. Separately, `visible_opportunity()` applies the list's scope rule to single-record reads, for reps as well as partners.

## D. Files

| File | Change | Purpose |
|---|---|---|
| `backend/pyproject.toml`, `uv.lock` | modified | Adds the `alembic` dependency |
| `backend/alembic.ini`, `backend/migrations/env.py`, `script.py.mako` | new | Alembic configuration. The database URL comes from the app settings |
| `backend/migrations/versions/0001_baseline.py` | new | The schema as it was before this phase (20 tables) |
| `backend/migrations/versions/0002_business_rules_and_entity_events.py` | new | Adds the `business_rule` and `entity_event` tables |
| `backend/app/core/db.py` | modified | `init_db` runs migrations and stamps old databases |
| `backend/app/models_ext/platform.py` | new | `Provenance` mixin, `BusinessRule`, `EntityEvent` |
| `backend/app/models.py` | modified | Registers the new tables |
| `backend/app/services/rules.py`, `events.py` | new | Rule versions and their defaults; event recording and history |
| `backend/app/services/finance.py` | modified | Reads rules instead of constants |
| `backend/app/api/governance.py` | new | `/api/rules` and `/api/events` endpoints |
| `backend/app/api/finance.py` | modified | Deal-desk requests and decisions write entity events |
| `backend/app/core/security.py` | modified | New permissions `rules:write` and `events:read`; partner allowlist |
| `backend/app/core/respcache.py` | modified | `/api/events` is never cached |
| `backend/app/main.py`, `pipeline.py` | modified | Mount the governance router; seed default rules |
| `backend/app/api/opportunities.py`, `labs.py`, `automation.py`, `agent/tools.py` | modified | Scope checks |
| `backend/app/api/labs.py` | modified | Provenance for each Ops Hub feed |
| `backend/tests/*` | new | 49 tests |
| `frontend/src/app/kit.tsx` | modified | `DataBadge` component |
| `frontend/src/app/pages/OpsHub.tsx` | modified | Badges, a warning banner and a truthful stock explanation |

## E. Database

`business_rule`

| Column(s) | Notes |
|---|---|
| `id` | Primary key |
| `key` | Indexed |
| `value` | JSON |
| `unit`, `description` | — |
| `effective_from`, `effective_to` | `effective_to` is exclusive |
| `approved_by`, `note` | — |
| Provenance columns | `source` and `is_synthetic` are indexed |

Constraint: `uq_business_rule_key_from` makes (`key`, `effective_from`) unique.

`entity_event`

| Column(s) | Notes |
|---|---|
| `id` | Primary key |
| `entity` | Indexed |
| `entity_id` | Indexed |
| `ts` | Indexed |
| `actor`, `role`, `action` | — |
| `before`, `after` | JSON |
| `note` | — |

The five rules seeded at start-up use the old constant values. Their `source` is `default` and their approver is recorded as "Prototype assumption (not a CNL policy)".

| Key | Default |
|---|---|
| `finance.cost_of_capital` | 0.12 |
| `finance.freight_pct` | 0.012 |
| `dealdesk.margin_floor` | 0.025 |
| `dealdesk.rep_auto_max_discount` | 0.03 |
| `dealdesk.head_max_discount` | 0.06 |

Both migrations were checked:

- upgrade on an empty database;
- upgrade on a copy of the pre-migration database (600 accounts kept);
- `alembic check` reports no drift;
- `0002` downgrades cleanly.

## F. API

| Method | Path | Who | Request | Response |
|---|---|---|---|---|
| GET | `/api/rules` | head, architect, steward | — | List of `{key, description, unit, min, max, default, value, current, versions[]}` |
| POST | `/api/rules/{key}` | head | `{value, effective_from?, note}` | The new version. Errors: 404 unknown key; 422 out of range, backdated or empty note; 409 a later version already exists |
| GET | `/api/events?entity=&entity_id=&limit=&offset=` | head, steward | — | `{items, total, limit, offset}`, newest first |

Changed behaviour:

- Partner tokens get 403 on every path outside the allowlist.
- Reps and partners get 403 on `/opportunities/{id}/shape`, `/pitch` and `/feedback` for opportunities outside their scope.
- The partner outbox returns only messages addressed to the partner.

## G. Frontend

- A `DataBadge` component in `kit.tsx` with three kinds: illustrative, synthetic or measured. Hovering shows the source. Every future feature screen should use it.
- The Ops Hub has an amber banner, a badge on each of its five feeds, and a stock explanation that says which parts are placeholders.
- No rules editor screen yet; the API is ready for one (see I).

## H. Testing

Command: `cd backend && uv run pytest -q`. Result: **49 passed** (about 30 s).

| File | What it covers |
|---|---|
| `test_finance_rules.py` (9 tests) | Waterfall arithmetic, all six approval-matrix cases, scheme slab gap, window and threshold |
| `test_api_smoke.py` (4 tests) | Health, database at the latest migration, auth required, role homes |
| `test_governance.py` (6 tests) | Seeded defaults, who may change rules, validation, future-dated versioning, event history and pagination, deal request recording the rules in force |
| `test_access_scope.py` (30 tests) | Partner denied on 20 internal endpoints; partner sees only its own account, opportunities and outbox; partner and rep get 403 on foreign opportunity reads, shape, pitch and feedback; copilot search is scoped |

Also checked:

- `tsc -b` on the frontend passes.
- A full `python -m app.pipeline` rebuild through migrations takes 15 s.
- In the browser: the Ops Hub shows 5 badges and no console errors. The partner workspace loads with no 403s in the API log.

## I. Remaining work and limits

- **There is no rules screen yet.** Rules are changed through the API (`/docs`). A small editor on the Security page could come with Phase 2b, or later.
- **The deal desk still lets the head stand in for the CFO,** as before. This is a demo shortcut and was not changed.
- **Render still rebuilds the database on every deploy,** so rule changes and events written there are lost at the next deploy. Migrations make a persistent Postgres possible, but none is set up.
- **The live-signal WebSocket (`/api/ws/live`) needs no authentication.** It feeds the public landing page and was left unchanged.
- **Older endpoints still return bare lists.** Only new list endpoints use the `{items, total, limit, offset}` format.
- **Ruff reports 591 style findings in the existing code.** The new files pass on their own.

## J. Git

```bash
git log --oneline 681b71e..HEAD
git diff --stat 681b71e..HEAD
cd backend && uv run pytest -q
```
