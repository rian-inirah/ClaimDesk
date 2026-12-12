# ClaimDesk

**An insurance claims workbench — built for the ACKO Buildathon (12 Dec 2026).**

ClaimDesk implements the full motor-insurance claim journey end-to-end: a customer files an accident/theft/flood/glass claim in one web app, an operations team triages, reviews and decides it in a second web app, and a shared rules engine computes the payout, raises risk flags, routes the claim through an official triage decision tree and drives SLA reminders — all persisted in one shared SQLite database.

| | Customer app | Operations app | Backend API |
|---|---|---|---|
| **URL** | http://localhost:3000 | http://localhost:3001 | http://localhost:8000 |
| **API docs (Swagger)** | — | — | http://localhost:8000/docs |
| **Stack** | React 19 + Vite 8 | React 19 + Vite 8 | FastAPI + SQLAlchemy 2 + SQLite |

---

## The problem it solves

Manual claims processing is slow, inconsistent and opaque: payouts are calculated differently by different people, risky claims don't get senior attention, documents go missing, customers can't see where their claim stands, and nothing is auditable. ClaimDesk replaces that with one deterministic pipeline:

- **Customers** verify their policy, file a claim in a guided 7-step wizard, upload damage photos and track progress in plain language.
- **The rules engine** instantly computes the payout (depreciation, deductible, IDV cap, zero-dep add-on), raises the 7 official risk flags, routes the claim through triage rules R1–R8 and writes a human-readable *why* for every decision.
- **Operations** works a live queue with documents, photos, estimates, flags and a full audit trail; every status change is validated, logged and instantly visible to the customer.
- **SLA jobs** remind customers who owe documents, auto-close silent claims and escalate claims stuck in review.

## Features

### Customer app (:3000)
- **Policy verification** — policy number + registration number against official seed data
- **Guided claim filing** — 7 steps (Verify → Incident → Garage → Documents → Estimate → Photos → Review) with a draft that survives page refreshes (sessionStorage)
- **Photo upload** — PNG/JPEG/WebP up to 5 MB, stored as real bytes in SQLite
- **Claim tracking** — customer-language status ("Under review", never internal jargon), a journey timeline, missing-documents checklist and estimate breakdown
- **Network garage finder** — cashless vs pay-&-reimburse badges

### Operations app (:3001)
- **Live claims queue** — free-text search, status/type filters, shareable filtered URLs
- **Dashboard** — workload grouped by pipeline stage
- **Claim workspace** — declarations with risk highlighting, document checklist, photo lightbox, estimate table with payable amount
- **Status control** — the official 10-status vocabulary with confirm dialog, optional approved amount and audit-logged notes
- **Internal notes** — visible to ops, provably never leaked to customers (enforced server-side)
- **Triage transparency** — flags and the triage reason (e.g. *"R7: payout ₹6,750 ≤ ₹25,000, network garage → fast track"*)

### Backend (:8000)
- **Level 2 rules engine** — deterministic, pure, fully tested (`backend/rules.py`)
- **SLA engine** — `POST /api/admin/run-sla` with supplied-time semantics (reminders, auto-close, breach escalation)
- **Customer/ops view separation** — one endpoint, two serializations; internal data is stripped for customers by construction
- **Photo storage** — multipart upload with magic-byte validation (a `.txt` renamed to `.png` is rejected), BLOB persistence, byte-exact retrieval
- **Audit trail** — every claim event (`CREATED`, `STATUS_CHANGED`, `NOTE_ADDED`, `PHOTO_UPLOADED`) with actor and timestamp
- **Transactional reset** — `POST /api/admin/reset` restores the exact official seed data (12 policies / 11 garages / 13 claims)

## Buildathon levels implemented

### Level 1 — Working product ✅
All three services on their own ports sharing one backend and one SQLite database; a claim filed in :3000 appears in :3001; ops actions are visible to the customer; data survives restarts; reset restores the exact official seed data. Verified with 167 automated checks plus a live end-to-end journey.

### Level 2 — Automate the boring stuff ✅
Depreciation by part type and car age, zero-dep add-on budget, IDV cap and theft payout, the 7 B2 flags, triage rules R1–R8 (first match wins), NCB advisory, the four notification templates, and SLA rules S1–S3. **Verified by the official practice checker: 7/7 claims match** — plus 145 dedicated boundary tests (leap-year car-age edges, every metal-band boundary, strict/inclusive flag windows, SLA hour/day boundaries, first-match-wins ordering).

> Level 3 (LLM agent) is *not* part of this repository.

## Architecture at a glance

```mermaid
flowchart LR
    subgraph Browsers
        C[Customer app<br/>React :3000]
        O[Ops app<br/>React :3001]
    end
    subgraph Server
        B[FastAPI backend :8000<br/>routers + rules engine + serializers]
        D[(SQLite<br/>claimdesk.db<br/>7 tables)]
    end
    C -- "/api/* (Vite proxy)" --> B
    O -- "/api/* (Vite proxy)" --> B
    B <--> D
```

Both frontends are **separate Vite apps** (never one app with a toggle) and never talk to the database directly — every request goes through the Vite dev proxy to the same FastAPI backend, so both apps always agree on the persisted truth.

## Repository layout

```
ClaimDesk/
├── backend/                  # FastAPI service (:8000)
│   ├── main.py               # app setup, /api/health, /api/admin/reset, /api/admin/run-sla
│   ├── routers_claims.py     # all claim/policy/garage/photo endpoints
│   ├── rules.py              # Level 2 rules engine (pure functions, no I/O)
│   ├── serializers.py        # DB rows → customer-safe / ops API dicts
│   ├── schemas.py            # Pydantic request/response models
│   ├── models.py             # 7 SQLAlchemy tables
│   ├── database.py           # engine + session (SQLite, absolute path)
│   ├── seed.py               # transactional seeder from official kit JSONs
│   ├── data/                 # OFFICIAL buildathon datasets — never modified
│   ├── test_m2.py … test_l2.py  # 308 automated checks (stdlib-only harnesses)
│   └── claimdesk.db          # SQLite database (created on first run)
├── customer-app/             # React 19 + Vite (:3000)
│   └── src/screens/          # FileClaim wizard, TrackClaim, SuccessScreen
├── ops-app/                  # React 19 + Vite (:3001)
│   └── src/screens/          # QueueScreen, ClaimDetailScreen, DashboardScreen
├── docs/                     # Detailed documentation (see below)
├── PRODUCT_NOTE.md           # Product thinking
└── DECISION_LOG.md           # Timed engineering decisions
```

## Documentation

| Doc | Contents |
|---|---|
| [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) | **Start here** — run everything on a brand-new Windows laptop |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design, request flows, every workflow end-to-end |
| [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | All 7 tables, columns, constraints, seeding |
| [docs/ER_DIAGRAM.md](docs/ER_DIAGRAM.md) | Mermaid ER diagram of the real schema |
| [docs/INSURANCE_RULES.md](docs/INSURANCE_RULES.md) | Payout maths, flags, R1–R8, SLA — with worked examples |
| [docs/API_REFERENCE.md](docs/API_REFERENCE.md) | Every endpoint: request, response, errors |
| [docs/TESTING.md](docs/TESTING.md) | How to run the 308 checks + official checker + builds |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Port conflicts, deps, DB, CORS, photos |

## Quick start (3 commands)

Prerequisites: **Python 3.12** and **Node.js ≥ 20** — exact steps in the [Setup Guide](docs/SETUP_GUIDE.md).

```powershell
# Terminal 1 — backend (creates + seeds the DB on first start)
backend\venv\Scripts\python -m uvicorn main:app --port 8000 --app-dir backend

# Terminal 2 — customer app → http://localhost:3000
npm run dev --prefix customer-app

# Terminal 3 — operations app → http://localhost:3001
npm run dev --prefix ops-app
```

Verify the backend: `GET http://localhost:8000/api/health` → `{"ok": true, ...}` · Swagger UI: **http://localhost:8000/docs**

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/policies/verify` | Validate policy no + reg no → policy card |
| GET | `/api/garages` | Network garage list |
| POST | `/api/claims` | File a claim (rules engine runs here) |
| GET | `/api/claims` | Queue with `q` / `status` / `claim_type` filters |
| GET | `/api/claims/{id}?view=customer\|ops` | Claim detail — two views, one truth |
| PATCH | `/api/claims/{id}/status` | Ops status change + audit event |
| POST | `/api/claims/{id}/notes` | Internal ops note (never customer-visible) |
| POST | `/api/claims/{id}/photos` | Multipart photo upload (≤5 MB, magic-byte checked) |
| GET | `/api/photos/{id}` | Photo bytes (persists across restarts) |
| GET | `/api/health` | Liveness + dataset counts |
| POST | `/api/admin/reset` | Restore exact official seed (12/11/13) |
| POST | `/api/admin/run-sla` | S1–S3 SLA pass with supplied `now` |

Full request/response shapes and error codes: [docs/API_REFERENCE.md](docs/API_REFERENCE.md).

## Database overview

7 tables in one SQLite file (`backend/claimdesk.db`): **policies**, **garages**, **claims**, **estimate_items**, **claim_events**, **photos**, **notifications**. Claims reference policies and garages; the other four tables cascade from claims. Level 2 engine outputs live on `claims`: `flags` (JSON text), `triage_reason` and `estimated_payable_inr`. Full column reference + ER diagram: [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md).

## Testing

```powershell
backend\venv\Scripts\python backend\test_l2.py     # 145 checks — L2 rules boundaries
backend\venv\Scripts\python backend\test_m2.py     #  42 checks — read APIs
backend\venv\Scripts\python backend\test_m3.py     #  43 checks — claim creation
backend\venv\Scripts\python backend\test_m4.py     #  51 checks — status/notes/isolation
backend\venv\Scripts\python backend\test_m5.py     #  31 checks — photos
python check_practice.py http://localhost:8000      # official buildathon checker → 7/7
npm run lint --prefix customer-app                  # frontend lint (oxlint)
npm run build --prefix customer-app                 # production build
```

Latest verified run: **308 backend checks + 7/7 official checker, all green.** Details: [docs/TESTING.md](docs/TESTING.md).

## Key guarantees

- **Privacy by construction** — internal notes, flags and triage reasoning never appear in customer-facing responses; enforced in the serializers, regression-tested.
- **One truth** — both apps read the same DB through the same API; POST and GET payouts always agree.
- **Official data untouched** — `backend/data/*.json` is the canonical kit source; reset restores it exactly.
- **Deterministic decisions** — every claim carries a machine-computed status, flags and a human-readable reason.
