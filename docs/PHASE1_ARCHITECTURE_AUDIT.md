# Constella expansion — Phase 1 architecture audit

*Audit date: 11 Dec 2026. Scope: the `main` branch at commit `681b71e`. Nothing was implemented in this phase.*

This report checks the existing code before thirteen new capabilities are added. It covers:

1. what the code really does, compared with what the docs say;
2. what each new feature can reuse;
3. how the new features depend on one another;
4. a database and API proposal;
5. a build order and the risks.

Every status below comes from reading the source, not the README.

**Status labels**

| Label | Meaning |
|---|---|
| **Implemented** | Real backend logic over database data, connected to a screen |
| **Partial** | Real logic exists, but part of it is missing, fixed in code, or only computed (nothing stored and no workflow) |
| **Illustrative** | A screen exists, but the numbers come from a seeded random generator, not from records |
| **Documented, not verified** | Mentioned in the docs, but no matching code was found |
| **Not implemented** | Nothing exists yet |
| **Proposed** | New in this expansion |

---

## 1. Architecture assessment

### 1.1 Stack (verified)

| Layer | What is really there | Notes |
|---|---|---|
| Backend | Python 3.12, FastAPI, SQLModel, pandas, scikit-learn (`HistGradientBoostingClassifier`), uv | About 7,700 lines in `backend/app` |
| Database | **SQLite** (`backend/data/constella.db`), created with `SQLModel.metadata.create_all` | The URL is configurable, so it is ready for Postgres in principle. **There are no migrations: no Alembic.** PostgreSQL and pgvector are **not** deployed |
| Data | **All synthetic.** `data/synth.py` builds the world from a fixed seed: 600 accounts, 120 SKUs, 15,574 transactions, 5,612 installed assets and 1,794 opportunities | Brand names come from CNL's public disclosures. SKUs, prices and margins are assumptions (see `catalog.py`) |
| ML | Calibrated gradient-boosting propensity model with a champion/challenger retrain step; logistic churn model; next-order ETA; collections-delay model; seasonal OLS forecast | Metrics come from synthetic data only |
| Embeddings / RAG | fastembed `bge-small-en-v1.5`, with a TF-IDF fallback in lite mode. The RAG searches 4–5 markdown playbooks (`agent/kb`) | Vectors stay in memory, with no vector database |
| Agent | LangGraph `retrieve → plan → act → guard`. It uses Claude **only if** `ANTHROPIC_API_KEY` is set; otherwise a deterministic offline planner answers | This already meets the "no paid LLM required" rule |
| Auth | HMAC-signed stateless tokens, persona login, 5 roles (`head`, `rep`, `architect`, `steward`, `partner`), `require(perm)` dependency, territory scoping, PII masking, token-bucket rate limit | Not real SSO: anyone can log in as a persona |
| Audit | Middleware writes an `AuditLog` row for every write and every sensitive read | It records path and status, not a before/after diff of the business object |
| Caching | `core/respcache.py` keeps a per-identity read cache, and any write clears it. `app/bake.py` precomputes heavy pages at build time | **New write endpoints automatically clear the cache.** New pure calculators must be added to `PURE_POST` |
| Scheduler | An in-process asyncio loop (`services/scheduler.py`) runs the SLA sweep, rescoring, renewals and the outbox | No queue, and only one worker |
| Frontend | React 19, Vite 8, TypeScript 7, Tailwind 4, shadcn/Radix, TanStack Query, Recharts, three.js, MapLibre | 27 app pages. `app/kit.tsx` provides `Page`, `Card`, `Stat`, `Reasoning`, `Empty`, `Loading` and `useApi` |
| Deploy | Render free plan for the API, where the build **rebuilds the synthetic DB from scratch**, and Vercel for the web app | **Every redeploy deletes all data written at run time**, such as deal requests and feedback |
| Tests | `pyproject.toml` points pytest at `tests/`, **but the `backend/tests/` folder does not exist**. There are no frontend tests | Zero automated tests. The "smoke test passed" earlier was a manual run |

### 1.2 How a request flows today

```
synth.py ─► pipeline.build() ─► SQLite tables ─► pipeline.warm() ─► state (model, live scores, frames cache)
                                                        │
FastAPI router ─ require(perm) ─ service fn (pandas over frames) ─ respcache ─► React page (useApi)
       │
       └─ write ─► SQLModel commit ─► AuditLog ─► respcache.clear() ─► automation.fire() ─► Outbox
```

Most analytics are **computed from DataFrames on each request** (cached), not stored as rows. That suits read-only intelligence. It does **not** suit the workflow-heavy new features (claims, registrations, RMAs, approvals), which need stored rows with a status history.

### 1.3 Structural gaps the expansion must fix first

1. **No migrations.** `create_all` adds new tables but never changes existing ones. Adding a column to `Product` or `InstalledAsset` would silently fail on an existing DB.
2. **No tests.** The Definition of Done says business rules need tests, and today there is nothing to build on.
3. **Run-time data does not persist on Render.** Workflow features would lose their state on every deploy. This is acceptable for a demo, but it must be disclosed.
4. **Rules are hard-coded** in Python constants: `MARGIN_FLOOR`, `FREIGHT_PCT`, `BRAND_SCHEMES`, the approval thresholds in `approval_for`. The brief asks for configurable rules.
5. **Products have no stock, no compatibility, no supplier and no lead time.** `Product` only stores sku, brand, category, price, margin and wc_days.
6. **The audit log is HTTP-level only.** Commercial approvals need an entity-level history (who changed what, from which value to which value). `OpportunityEvent` already does this for opportunities, so the pattern exists.

---

## 2. Verified existing-feature matrix

| Feature | Status | Evidence | Caveat |
|---|---|---|---|
| Account Twin | **Implemented** | `api/accounts.py`, `AccountTwin.tsx`, `models.Account` + related tables | — |
| Data Unifier (entity resolution) | **Implemented** | `data/unify.py` (rapidfuzz + GSTIN rules), `/data/unification`, scored against synthetic ground truth | The source records are synthetic |
| Data quality / Data Trust | **Implemented** | `/trust/overview`, `/trust/dedupe`, GSTIN check digit, PSI drift, DPDP erasure | — |
| Next-Best Opportunity | **Implemented** | `ml/model.py`, `ml/opportunities.py`, reason codes | Trained on synthetic data |
| Value-at-Stake | **Implemented** | `OpportunityBuilder._vas` (probability × margin × velocity × credit + annuity) | — |
| Solution Composer | **Partial** | `/solutions/compose` builds a BOM from `catalog.SOLUTIONS` | Works at **category** level and always takes the first brand. There are no SKU choices, no stock check and no compatibility check. Templates are code constants, although a `SolutionTemplate` table exists |
| 3D Site Twin | **Implemented** (visual) | `services/geo.site_twin`, `SiteTwin.tsx` | — |
| Product Universe | **Implemented** | `/graph/categories` (category co-occurrence graph) | Category graph only. No SKU-level compatibility |
| Annuity Ledger | **Implemented** | `finance.annuity_ledger`, ARR, NRR, renewals due | Renewals rely on `InstalledAsset.next_service_due`. There is no warranty field |
| Opportunity Routing + SLA Ladder | **Implemented** | `routing/engine.py`, `ops.sla_sweep`, escalation levels | — |
| Deal Desk | **Implemented** | `DealRequest` table, price waterfall, approval matrix, decision endpoint | The thresholds and freight % are hard-coded |
| Credit Grades / Collections Worklist | **Implemented** | `finance.credit_scores`, `fieldmoney.collections` (model of late payment) | There are no invoice or payment rows. Collections are modelled from transactions plus terms |
| Next-Order ETA | **Implemented** | `insights.next_orders` | — |
| NWC Simulator | **Implemented** | `finance.nwc_simulator` | — |
| Territory Twin / Beat Planner | **Implemented** | `services/geo.territory`, `fieldmoney.beat_plan` (nearest-neighbour + 2-opt) | — |
| Mission Inbox | **Implemented** | `/reps/{id}/inbox`, `Inbox.tsx` | — |
| Scheme Slab Alerts | **Partial** | `finance.scheme_progress` computes the gap to the next slab | Five schemes are **hard-coded** in `catalog.BRAND_SCHEMES`. Nothing is stored: no claims, payouts or accruals |
| Command Centre | **Implemented** | `/dashboard/head`, `Command.tsx` | — |
| Pilot Lab | **Implemented** (as a simulator) | `services/pilot.py`: Monte-Carlo with a holdout group | **The uplift values are assumptions** (`UPLIFT` constants), not measured results |
| Churn Radar | **Implemented** | `insights.churn_model` (logistic regression, time-split labels) | — |
| Revenue Forecast | **Implemented** | `insights.forecast` (OLS trend + seasonality) | — |
| AI Campaigns | **Partial** | `/campaigns/launch` queues messages to the Outbox | No campaign entity, no cost and no attribution |
| Brand Portal | **Implemented** | `insights.brands` | — |
| Playbooks + Voice Copilot | **Implemented** | `agent/graph.py`, `agent/kb/*.md`, Web Speech API in `Copilot.tsx` | Voice depends on the browser |
| Partner Workspace | **Partial** | `Partner.tsx`, share/accept proposal endpoints | Partners can only view and accept proposals. There is no registration, claim or order view |
| Model Lab / Learning loop | **Implemented** | `/model/metrics`, `services/learning.py` (feedback priors, order ingest, retrain) | — |
| Operations Hub: inventory | **Illustrative** | `analytics.inventory`: `days_cover` comes from `random.choice(...)` with a seed | **Not real stock.** It must not feed StockSense as-is |
| Operations Hub: RMA | **Illustrative** | `analytics.rma`: the return rate is random | It must not feed ReturnSense as-is |
| Operations Hub: MDF plan | **Illustrative** | `analytics.mdf_plan`: ROI = 2.2 + growth × 2 | It must not feed JointGrowth as-is |
| Operations Hub: tenders / SI projects | **Illustrative** | `analytics.tenders`, `si_projects` (seeded) | — |
| Feedback / attribution | **Implemented** | `Feedback` table, `/attribution/run` | — |
| Automation rules + Outbox | **Implemented** | `AutomationRule`, `Outbox`, `automation.fire` | The outbox is simulated. No real WhatsApp or email is sent |

**Governance finding (corrected in Phase 2a):** `OpsHub.tsx` did show a small grey note saying some feeds were illustrative, but the note left out the MDF planner, no card carried its own label, and the stock card's explanation said days of cover came from units on hand, which was not true. Phase 2a fixed all three.

**Access-control finding:** `/api/ops/overview` and the other `labs.py` reads only need `current_principal`. That means a `partner` token can read tender shortlists that name other partners. New partner-facing features must not copy this pattern.

---

## 3. Reusable modules

| Reusable piece | Location | Used by (new features) |
|---|---|---|
| `Account`, `Transaction`, `InstalledAsset`, `Product` tables | `models.py` | All of them |
| `pipeline.frames()` and the per-request DataFrame cache (`labs._c`) | `pipeline.py`, `api/labs.py` | DemandPulse, MarginLeak, ReturnSense, analytics in general |
| `require(perm)`, `can_see_account`, `mask()` | `core/security.py` | All. Add new permission strings rather than new mechanisms |
| `AuditLog` middleware + the `OpportunityEvent` pattern | `main.py`, `models.py` | Generalise into an entity event log for claims, registrations, contracts and matches |
| `finance.waterfall`, `approval_for` | `services/finance.py` | MarginLeak (expected vs realised waterfall), ContractIQ (discount limits), RebateIQ |
| `DealRequest` approval flow | `api/finance.py` | Template for RebateIQ claims, ChannelGuard disputes, MDF requests and contract activation |
| `finance.scheme_progress` | `services/finance.py` | Becomes the eligibility engine of RebateIQ, once schemes move to a table |
| `finance.annuity_ledger`, `ANNUITY_FOR` | `services/finance.py`, `catalog.py` | ServicePulse (AMC attach) |
| `/solutions/compose` | `api/platform.py` | StockSense hooks in here (SKU picking, stock check, substitution) |
| `insights.forecast`, `next_orders`, `anomalies` | `services/insights.py` | DemandPulse |
| `routing.engine.Router` | `routing/engine.py` | ChannelGuard (owner on approval) |
| `automation.fire` + `Outbox` | `services/automation.py` | Alerts for all features (warranty expiry, claim reminders, PO delay, contract expiry) |
| `ml/embed.py` (bge-small, TF-IDF fallback) + `rapidfuzz` | `ml/`, `data/unify.py` | ChannelGuard duplicate-project matching |
| `respcache` / `PURE_POST` / `bake.py` | `core/`, `app/bake.py` | Every new read endpoint gets caching for free. Heavy ones can be baked |
| Front-end kit: `Page`, `Card`, `Stat`, `Reasoning`, `Empty`, `Loading`, `StatusPill`, `useApi`; shadcn `table`, `tabs`, `dialog`, `sheet` | `frontend/src/app/kit.tsx`, `components/ui` | All new screens. `Reasoning` already answers "how is this calculated?" |
| Nav with role filter | `AppShell.tsx` `NAV` | New items go into existing groups, filtered by role |

---

## 4. Dependency map for the 13 features

### 4.1 Shared foundations (build once)

| Code | Foundation | Status |
|---|---|---|
| **F1** | Migrations (Alembic) + pytest harness | Not implemented |
| **F2** | Product extension: `SkuCompatibility` | Not implemented. Today there is only a category |
| **F3** | Inventory: `Warehouse`, `StockLevel` (on-hand, reserved, inbound) | Not implemented. Today it is illustrative only |
| **F4** | Commercial documents: `SalesOrder` / `OrderLine`, `Shipment`, `Invoice` / `InvoiceLine`, `CreditNote`, `Payment` | Not implemented. Today there is only `Transaction` |
| **F5** | Configurable business rules: `BusinessRule` (key, JSON value, effective dates, approved_by) | Not implemented. Today these are constants |
| **F6** | Entity event log: `EntityEvent` (entity type and id, actor, action, before, after) | Partial. `OpportunityEvent` only |
| **F7** | Provenance on every new table: `source`, `is_synthetic`, `ingested_at` | Not implemented |

### 4.2 Feature dependencies

```
                       ┌──────────── F1 migrations + tests (everything) ────────────┐
F2 compatibility ──► StockSense ◄── F3 inventory ◄── SupplySignal ◄── (PO table)
                         │   ▲                         │
                         │   └──── DemandPulse ◄───────┤ (sell-through feed)
                         ▼                             ▼
                 Solution Composer / Deal Desk     OrderFlow ◄── F4 orders/shipments
                                                        │
F4 invoices/payments ──► InvoiceMatch ◄─────────────────┘
                              │
F5 rules ──► RebateIQ ──► MarginLeak ◄── InvoiceMatch, ContractIQ
               ▲                ▲
          ContractIQ ───────────┘ (special prices, discount limits)

InstalledAsset (+warranty) ──► ServicePulse ──► Annuity Ledger
                                   ▲
                             ReturnSense (RMA)  ◄── F4 invoices (cost of returns)

Account + embeddings ──► ChannelGuard ──► Routing
PartnerAcademy (standalone) ──► Composer recommendations (phase 9)
JointGrowth (campaign + MDF) ──► AI Campaigns, Pilot Lab, RebateIQ
```

| Feature | Hard dependencies | Soft / phase 9 links | Source data today |
|---|---|---|---|
| StockSense | F1, F2, F3 | DemandPulse, SupplySignal | **None**: needs demo stock data with a clear label |
| ServicePulse | F1, `InstalledAsset` + warranty columns | ReturnSense, Annuity | Partial: installed assets exist (synthetic), but there are no warranty or ticket records |
| ChannelGuard | F1, F6, embeddings | Routing | None. Registrations are created by users, so this works with no external feed |
| DemandPulse | F1, a sell-through table | StockSense, Forecast | Sell-in = `Transaction`. **Sell-through does not exist**: it must be uploaded as CSV and clearly marked |
| SupplySignal | F1, F3, `Supplier`, `PurchaseOrder` | StockSense, OrderFlow | None |
| MarginLeak | F1, quote snapshot (DealRequest/opportunity), invoice lines (F4) | RebateIQ, InvoiceMatch | Partial: the waterfall exists. Realised data needs invoices |
| RebateIQ | F1, F5, scheme tables | MarginLeak, ContractIQ | Partial: the slab logic exists. Schemes need to move to a table |
| OrderFlow | F1, F4 orders + shipments | InvoiceMatch, SupplySignal | None. **No logistics connector**: statuses are entered by hand or uploaded |
| ReturnSense | F1, `ReturnCase` | ServicePulse, MarginLeak | None (today's RMA view is random) |
| PartnerAcademy | F1, course, enrolment and certification tables | Composer | None |
| JointGrowth | F1, plan, MDF and campaign tables | AI Campaigns, Pilot Lab | Partial: Outbox campaigns. No cost or attribution |
| ContractIQ | F1, F5, F6, contract tables | Deal Desk, RebateIQ | None. Extraction needs a human to confirm it |
| InvoiceMatch | F1, F4 (PO, delivery, invoice, credit note, payment) | Collections, MarginLeak | None |

---

## 5. Proposed database and API architecture

### 5.1 Conventions (taken from the existing code)

- SQLModel classes in `models.py`. The file is already 333 lines, so the proposal is to split new domains into `app/models_ext/<domain>.py`, imported by `init_db`.
- Integer `id` primary keys. Foreign keys to `account.id` and `product.sku`. `index=True` on account, sku, status and date. JSON columns only for loosely structured payloads.
- Naive timestamps taken from `state.now` (the demo clock), so the simulated time stays consistent.
- Each new table has: `created_at`, `updated_at`, `created_by`, `source` (`synthetic_demo | csv_upload | manual | erp`) and `is_synthetic: bool`.
- **Migrations:** add Alembic, start from a baseline of the current schema, and add one revision per feature. `pipeline.build` keeps working for the demo by running `alembic upgrade head` and then seeding.
- Unique constraints are listed per table below. Everything should be Postgres-compatible: avoid SQLite-only SQL.

### 5.2 Tables proposed, grouped by phase

| Phase | Table | Key columns | Constraints / indexes |
|---|---|---|---|
| 2 | `warehouse` | code, name, city, region | unique(code) |
| 2 | `stock_level` | warehouse_code, sku, on_hand, reserved, inbound, inbound_eta, as_of | unique(warehouse_code, sku); idx(sku) |
| 2 | `sku_compatibility` | sku, substitute_sku, relation (`equivalent`, `upgrade`, `downgrade`), validated_by, note | unique(sku, substitute_sku); FK both to product |
| 2 | `business_rule` | key, value JSON, effective_from, effective_to, approved_by | unique(key, effective_from) |
| 2 | `entity_event` | entity, entity_id, ts, actor, action, before JSON, after JSON | idx(entity, entity_id) |
| 3 | `installed_asset` +cols | warranty_end, serial_no (nullable), source | — |
| 3 | `service_ticket` | asset_id, account_id, opened_at, closed_at, category, status, summary | idx(account_id, status) |
| 3 | `project_registration` | partner_account_id, end_customer_name, end_customer_gstin, city, pincode, solution_id, est_value, expected_close, status, protected_until, embedding_key | idx(status), idx(pincode) |
| 3 | `registration_conflict` | reg_a, reg_b, similarity, reasons JSON, status, decided_by, decision_note | unique(reg_a, reg_b) |
| 4 | `sell_through` | account_id, sku, period_start, units_sold, units_on_hand, source | unique(account_id, sku, period_start) |
| 4 | `supplier`, `purchase_order`, `po_line` | supplier: name, brand list; PO: supplier_id, ordered_at, promised_at, received_at, status | idx(status, promised_at) |
| 5 | `scheme`, `scheme_slab` | brand, name, period, metric; slab: threshold, rate | moves `BRAND_SCHEMES` into the DB |
| 5 | `rebate_accrual`, `rebate_claim` | account, scheme, period, eligible_amount; claim: amount, status, submitted_at, paid_at | unique(account_id, scheme_id, period) for duplicate detection |
| 6 | `sales_order`, `order_line`, `shipment`, `shipment_line` | order: account, opportunity_id, value, promised_date; line: qty_ordered, qty_shipped | idx(account_id, status) |
| 6 | `return_case` | account, sku, order_line_id, reason_code, disposition, cost, status, root_cause | idx(sku), idx(reason_code) |
| 7 | `course`, `learning_path`, `enrolment`, `certification` | cert: account, track, issued_at, expires_at | idx(expires_at) |
| 7 | `business_plan`, `plan_target`, `mdf_request`, `campaign` | campaign: cost, start, end, attributed_opportunity_ids | — |
| 8 | `contract`, `contract_term` | term: kind (`special_price`, `discount_cap`, `payment_terms`, `volume_commit`), sku/brand, value, effective dates, status (`draft`, `confirmed`) | only `confirmed` terms are enforced |
| 8 | `invoice`, `invoice_line`, `credit_note`, `payment`, `match_exception` | exception: type (`qty`, `price`, `duplicate`, `missing_cn`, `unmatched_payment`), status, resolved_by | unique(invoice_no) |

### 5.3 API conventions

- One router per domain in `app/api/`, for example `api/stock.py` with the prefix `/api/stock`. This follows the existing `include_router` pattern.
- Pydantic `In` / `Out` schemas in `api/schemas.py` or in a matching `schemas_<domain>.py`.
- List endpoints return `{items, total, limit, offset}`. **This is new.** Existing list endpoints return bare lists, and they will be left unchanged.
- Permissions are new strings added to `ROLE_PERMISSIONS`, for example `stock:read`, `claims:approve`, `contracts:confirm`, `registration:review`. Partner endpoints always filter by `p.account_id`.
- Errors use `HTTPException` with `detail`, as today.
- New endpoints appear in `/docs` automatically. Each feature doc lists them.

**Example: Phase 2 endpoints**

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/stock/levels?sku=&warehouse=&state=` | Stock by warehouse, paginated |
| GET | `/api/stock/shortages` | Opportunities and BOMs blocked by stock |
| GET | `/api/stock/substitutes/{sku}` | **Validated** substitutes only, with price, margin and stock |
| POST | `/api/solutions/compose` (extended) | Returns per-line `availability`, `feasibility_score` and `substitutions[]`. **The response stays backward-compatible** |
| POST | `/api/stock/upload` | CSV stock snapshot (steward role) |

---

## 6. Prioritised roadmap

### 6.1 Impact versus effort

Scores are 1 (low) to 5 (high). "Data" means how available reliable source data is.

| Feature | Business value | Effort | Data | Reuse | Quadrant | Notes |
|---|---|---|---|---|---|---|
| StockSense | 5 | 3 | 1 | 4 | Quick win once F2–F3 exist | Directly improves the composer, which is the core of the demo |
| RebateIQ | 5 | 3 | 3 | 5 | **Quick win** | The slab engine already exists |
| MarginLeak | 5 | 3 | 2 | 4 | Strategic | Needs invoices (F4) for real realised margin |
| ServicePulse | 4 | 2 | 3 | 4 | **Quick win** | Assets and annuity exist |
| ChannelGuard | 4 | 3 | 4 (users create it) | 3 | Strategic | No external data needed |
| ContractIQ | 4 | 4 | 1 | 3 | Strategic | Human confirmation workflow |
| InvoiceMatch | 4 | 4 | 1 | 2 | Strategic | Needs the whole F4 document chain |
| OrderFlow | 4 | 3 | 1 | 2 | Strategic | No logistics feed: manual or CSV status only |
| DemandPulse | 4 | 3 | 1 | 4 | Defer partly | Real sell-through is not available. Build analytics over uploaded or demo data |
| SupplySignal | 3 | 3 | 1 | 2 | Defer | Supplier stats would all be demo data |
| ReturnSense | 3 | 3 | 1 | 3 | Later | Minimum-sample rules are needed |
| JointGrowth | 3 | 3 | 2 | 3 | Later | Attribution must be honest (see risks) |
| PartnerAcademy | 2 | 2 | 1 | 2 | Later | Weakest link to revenue |

### 6.2 Recommended order

This keeps the brief's phase structure, with two changes.

| Phase | Work | Reason |
|---|---|---|
| **2a. Foundation** | F1 (Alembic baseline + `backend/tests` with fixtures), F5 `business_rule`, F6 `entity_event`, F7 provenance mixin. Label the existing illustrative Ops Hub feeds | Every later phase needs these. Small and safe |
| **2b. StockSense** | F2, F3, demo stock seed (labelled), shortages, validated substitutes, composer integration, tests | As in the brief |
| 3 | ServicePulse, then ChannelGuard | As in the brief |
| 4 | **RebateIQ and MarginLeak** (moved up from phase 5) | They reuse the most existing code and have the clearest money impact. The MarginLeak v1 compares the deal-desk quote with the transaction and flags the gap |
| 5 | DemandPulse and SupplySignal | Both depend mostly on data CNL would need to supply |
| 6 | OrderFlow and ReturnSense, starting the F4 document chain | — |
| 7 | ContractIQ and InvoiceMatch | These complete the F4 chain |
| 8 | PartnerAcademy and JointGrowth | — |
| 9–10 | Cross-feature links, regression, docs | As in the brief |

---

## 7. Risks, missing data and limits

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| 1 | **No real CNL data** for stock, suppliers, sell-through, invoices, contracts, returns or training | Most new features can only run on demo data | Seed demo rows with `is_synthetic=true`. Show a "Demo data" badge on every such screen. Accept CSV upload so real data can replace the demo rows |
| 2 | No migrations, and the DB is rebuilt on every Render deploy | Run-time state is lost | Add Alembic in 2a and disclose it in DEPLOY.md. Real persistence needs a hosted Postgres, which is out of scope unless approved |
| 3 | Zero tests | Regressions, and no basis for "tests passed" claims | 2a adds pytest with an in-memory SQLite fixture and starts with tests for the existing finance rules |
| 4 | Illustrative feeds labelled only by a small, incomplete note (Ops Hub inventory, RMA, MDF) | They could be mistaken for real results | Label them in 2a and replace each one when its feature lands |
| 5 | Partner role can read some cross-partner lists (`labs.py`) | Data leak between partners | Add role checks in 2a, and give every new partner-facing endpoint a test for scoping |
| 6 | Hard-coded commercial thresholds | Business rules can change without a review | Move them to `business_rule` with an approver and effective dates. The defaults keep today's values, so behaviour does not change |
| 7 | Compatibility data does not exist | StockSense could suggest wrong substitutes | Only use substitutes from `sku_compatibility` rows marked `validated_by`. Never infer substitutes from the category alone |
| 8 | ML on synthetic data | Metrics would be overstated | Use time-split evaluation, report a baseline, and always label the result "synthetic". Prefer rules plus statistics until real data arrives |
| 9 | Campaign attribution | Revenue that merely happened during the campaign gets credited to it | Attribute only opportunities linked to the campaign, and compare with the holdout group from Pilot Lab |
| 10 | Free-tier hosting (0.1 CPU, 512 MB) | Heavy new pages will be slow | Put pure calculators in `PURE_POST`, add heavy reads to `bake.py`, and use paginated lists |
| 11 | Scope | 13 features × the full Definition of Done is far more than a hackathon timeline | Build in phases, with a gate after each one, as the brief already says |

---

## 8. Phase 1 summary report

**A. What was completed.** An audit of the backend (models, 9 routers, about 90 endpoints, services, ML, agent, security, caching, deploy), the frontend (27 pages, nav, kit) and the docs. The result is this report.

**B. Why.** The brief requires the existing features to be verified before anything is extended. Several Ops Hub features turned out to be illustrative, and the platform has no migrations and no tests. Both findings change the plan.

**C. How it works.** See sections 1.2 and 4.

**D. Files changed.** Created `docs/PHASE1_ARCHITECTURE_AUDIT.md`. No code was changed.

**E. Database changes.** None. The proposal is in section 5.2.

**F. API changes.** None. The proposal is in section 5.3.

**G. Frontend changes.** None.

**H. Testing.** No tests were run, and none exist yet (`backend/tests/` is missing). Facts in this audit were checked with direct database counts (`sqlite3`) and by reading the code.

**I. Remaining work.** Everything from phase 2a onward, which is waiting for approval.

**J. Git.**

```bash
git log --oneline -3
git show --stat HEAD
```
