# ClaimDesk — System Architecture

Three components, one source of truth. This document describes the real implementation — ports, proxies, tables and code paths are taken directly from the source.

## 1. Components

```
┌─────────────────────┐     ┌─────────────────────┐     ┌──────────────────────────┐
│  Customer app       │     │  Operations app     │     │  Backend                 │
│  React 19 + Vite    │     │  React 19 + Vite    │     │  FastAPI + SQLAlchemy 2  │
│  http://localhost:  │     │  http://localhost:  │     │  http://localhost:8000   │
│  3000               │     │  3001               │     │                          │
│                     │     │                     │     │  routers_claims.py       │
│  FileClaim wizard   │     │  QueueScreen        │     │  rules.py (L2 engine)    │
│  TrackClaim         │     │  ClaimDetailScreen  │     │  serializers.py          │
│  SuccessScreen      │     │  DashboardScreen    │     │  models.py (7 tables)    │
└──────────┬──────────┘     └──────────┬──────────┘     │  seed.py                 │
           │  /api/* proxied           │  /api/* proxied│           │              │
           └────────────┬──────────────┘               └───────────▼──────────────┘
                        └────────────────────────────────►  SQLite: backend/claimdesk.db
```

### Why this shape

- **Two separate apps, never a toggle.** The customer and operations experiences have different vocabularies, permissions and layouts. They share nothing at runtime except the HTTP API.
- **One backend, one DB.** Both Vite dev servers proxy `/api/*` to `http://localhost:8000` (`customer-app/vite.config.js` → `http://localhost:8000`, `ops-app/vite.config.js` → `http://127.0.0.1:8000`). The frontends contain **zero** business logic — status labels are presentation only; every decision is computed and persisted server-side.
- **SQLite with a single file** (`backend/claimdesk.db`) — zero-setup persistence that survives restarts, addressed by an absolute path so the server can be started from any working directory. `PRAGMA foreign_keys=ON` is set on every connection.
- **Vite proxies also kill CORS problems**: the browser only ever sees same-origin `/api/...` requests.

## 2. Backend layering

| Layer | File | Responsibility |
|---|---|---|
| HTTP | `routers_claims.py`, `main.py` | Routing, validation (Pydantic), HTTP status codes |
| Business rules | `rules.py` | **Pure functions** — payout, flags, triage, NCB. No HTTP, no DB imports; unit-testable with stand-in objects |
| Serialization | `serializers.py` | DB rows → customer-safe or ops dicts. The **only** place the customer/privacy boundary is enforced |
| Persistence | `models.py`, `database.py`, `seed.py` | 7 SQLAlchemy 2.x tables, session-per-request, transactional seeding |

The rules engine being pure is deliberate: `test_l2.py` exercises every boundary by importing `rules` directly — no server needed.

## 3. End-to-end request flows

### 3.1 Claim filing (customer)

```mermaid
sequenceDiagram
    participant U as Customer browser
    participant V as Vite :3000 proxy
    participant A as FastAPI :8000
    participant R as rules.py (triage)
    participant D as SQLite

    U->>V: POST /api/policies/verify {policy_no, reg_no}
    V->>A: proxy
    A->>D: SELECT policy
    A-->>U: policy card (holder, vehicle, IDV, garage list next)

    U->>V: POST /api/claims (full wizard payload)
    V->>A: proxy
    A->>A: validate (Pydantic) · duplicate-ID check (409)
    A->>D: load same-policy prior claims
    A->>R: triage(policy, claim, garage_network, priors)
    R-->>A: status, flags, payout, missing docs, notifications, reason
    A->>D: INSERT claim + estimate_items + CREATED event + notifications<br/>(one transaction, one commit)
    A-->>U: {claim_id, status, flags, estimated_payable_inr, missing_documents, notifications}
    loop each photo
        U->>A: POST /api/claims/{id}/photos (multipart)
        A->>A: magic-byte sniff + size/type checks
        A->>D: INSERT photo BLOB + PHOTO_UPLOADED event
    end
```

Key properties:

- **Caller-supplied `claim_id`** is honoured (used by the official practice checker); if omitted, the backend generates the next `CL-01xx`. Duplicate IDs → `409`, including races that occur between the pre-check and the commit (retry loop with explicit rollback).
- **Atomic intake**: claim, estimate lines, the `CREATED` audit event and notification rows commit together or not at all.
- **Failure of a photo upload never blocks the claim** (frontend catches and continues).

### 3.2 Claim tracking (customer)

```mermaid
sequenceDiagram
    participant U as Customer browser
    participant A as FastAPI :8000
    participant S as serializers.py
    participant D as SQLite

    U->>A: GET /api/claims/CL-0115?view=customer
    A->>D: SELECT claim (+ policy, garage, estimate, events, photos)
    A->>S: claim_detail_customer(claim)
    S->>S: timeline = events EXCLUDING NOTE_ADDED;<br/>note stripped from non-customer events;<br/>no flags / triage_reason / audit_trail keys;<br/>payout = persisted L2 value (or computed on read)
    A-->>U: customer-safe detail
```

The customer app maps the persisted status to plain language (`customer-app/src/lib/status.js`): e.g. `MANUAL_REVIEW` → **"Under review — your claim is being reviewed"**. `REJECT_RECOMMENDED` is deliberately shown as "Specialist review", because a human has not yet confirmed the rejection (per the official playbook, rejections are never auto-messaged).

### 3.3 Operations review & status update

```mermaid
sequenceDiagram
    participant U as Ops browser :3001
    participant A as FastAPI :8000
    participant D as SQLite

    U->>A: GET /api/claims?status=MANUAL_REVIEW (queue)
    A-->>U: claim rows (ops summary)
    U->>A: GET /api/claims/CL-0115?view=ops
    A-->>U: + declarations, policy detail, flags, triage_reason, full audit_trail
    U->>U: pick new status (+ optional approved amount & note)
    U->>A: PATCH /api/claims/CL-0115/status {status, note?, approved_amount_inr?}
    A->>A: validate against official 10-status vocabulary (422 if invalid)
    A->>D: UPDATE claim.status, status_updated_at; INSERT STATUS_CHANGED event
    A-->>U: full ops detail (UI state refreshed from response)
    Note over U: Customer tab refetches on next focus<br/>(visibility/focus listener, one fetch — no polling)
```

Every status transition is persisted as a `STATUS_CHANGED` event with actor `ops`, from/to statuses and the optional note. Internal notes (`POST /notes` → `NOTE_ADDED`) and note text attached to status changes are **never** serialized into customer views — enforced in `customer_safe_events()` and regression-tested in `test_m4.py`.

### 3.4 Photo upload & retrieval

- `POST /api/claims/{id}/photos` — multipart field `file`. Validation ladder (nothing stored on any failure): unknown claim → 404 → missing file → 422 → zero-byte → 422 → >5 MB → **413** → declared type not PNG/JPEG/WebP → **415** (message names allowed types) → **magic-byte sniff** mismatch → 415 (spoof protection). Success → `201` with metadata; bytes stored in `photos.data` (BLOB).
- `GET /api/photos/{id}` — returns the stored bytes with the stored `content_type` and `Cache-Control: no-store` so re-uploads refresh immediately in the ops lightbox.
- Persistence is real: upload → kill server → restart → `GET /api/photos/{id}` returns byte-identical content (verified during QA).

### 3.5 Payout calculation & explainability

At intake (`POST /api/claims`) the rules engine computes everything and persists it on the claim row: `status`, `flags` (JSON), `triage_reason`, `estimated_payable_inr`. Detail views then serve the **persisted** value; if a row predates the engine (NULL column), `serializers._payout()` computes it on read with `rules.estimate_payable_l2` using the same policy/prior-claim context — **POST and GET always agree**, and the read path never writes.

The triage reason is a human-readable line, e.g.:

```
R7: payout ₹6,750 <= ₹25,000, network garage -> fast track
R5: LATE_INTIMATION -> MANUAL_REVIEW
R6: payout ₹3,300 < NCB at stake ₹3,825 -> customer confirmation
```

### 3.6 SLA pass (on demand)

`POST /api/admin/run-sla {"now": "YYYY-MM-DDTHH:MM:SS"}` — uses **only** the supplied timestamp (never the wall clock), making runs deterministic and testable:

1. **S2 first** (before S1): `DOCS_PENDING` with ≥3 reminders and ≥15 days since `status_updated_at` → `AUTO_CLOSED` + notification.
2. **S1**: `DOCS_PENDING` with <3 reminders and ≥72 h since the last reminder (or since entering the status) → `REMINDER` notification, counters updated.
3. **S3**: `MANUAL_REVIEW`/`SENIOR_REVIEW` stuck >48 h → `SLA_BREACH` notification to ops.

Response: `{"actions": [{"claim_id": "...", "action": "REMINDER_SENT" | "AUTO_CLOSED" | "SLA_BREACH"}]}` ordered by claim ID.

## 4. Data flow guarantees

| Guarantee | Mechanism |
|---|---|
| Both apps show the same status | Single DB, single API; no client-side caching; refetch on tab focus |
| POST response == later GET detail | Persisted engine outputs; on-read computation only for NULL rows |
| Ops text never reaches customers | `customer_safe_events()` strips `NOTE_ADDED` + non-customer notes; ops-only keys (`audit_trail`, `flags`, `triage_reason`, `declarations`) never added to the customer dict |
| Failed requests mutate nothing | Validation before writes; single-commit intake; explicit rollbacks; photo failures store nothing |
| Restart safety | Data (incl. photo bytes) lives in SQLite; reset is a transactional drop/recreate/seed with count assertions (12/11/13) |
| Official data integrity | `backend/data/*.json` is read-only input; no code path writes to it |
