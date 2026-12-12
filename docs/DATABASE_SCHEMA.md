# ClaimDesk — Database Schema

One SQLite file: **`backend/claimdesk.db`**. Seven tables, defined in `backend/models.py` (SQLAlchemy 2.x typed mappings). All timestamps are naive IST strings (`YYYY-MM-DD` for dates, `YYYY-MM-DDTHH:MM:SS` for datetimes) — matching the official kit data, with no timezone suffixes.

## Table map

| Table | Purpose | Rows at seed |
|---|---|---|
| `policies` | Motor policies (holder, vehicle, IDV, cover period, add-ons) | 12 |
| `garages` | Repair garages and network membership | 11 |
| `claims` | The central entity — incident, declarations, status, L2 engine outputs | 13 |
| `estimate_items` | Repair estimate lines per claim | varies |
| `claim_events` | Unified audit trail + internal notes | varies |
| `photos` | Uploaded damage photos — actual bytes as BLOB | varies |
| `notifications` | Notification outbox (templates only; nothing is really sent) | varies |

---

## `policies`

**PK:** `policy_no` — referenced by `claims.policy_no`.

| Column | Type | Null | Notes |
|---|---|---|---|
| `policy_no` | String(20) | no | Primary key (e.g. `MP-1001`) |
| `holder_first_name` | String(80) | no | |
| `city` | String(80) | no | |
| `make_model` | String(120) | no | e.g. `Hyundai i20` |
| `reg_no` | String(20) | no | **indexed** (verification lookup) |
| `first_registration_date` | String(10) | no | Drives car-age depreciation (M-4) |
| `idv_inr` | Integer | no | Insured declared value — payout cap |
| `start_date` | String(10) | no | Cover start (M-7 activity window; M-5 policy year) |
| `end_date` | String(10) | no | Cover end (inclusive) |
| `zero_dep_addon` | Boolean | no | Zero-depreciation add-on flag (M-5) |
| `ncb_percent` | Integer | no | No-claim-bonus % (M-9) |
| `base_od_premium_inr` | Integer | no | Base own-damage premium (M-9 NCB maths) |

Relationship: `claims` (one-to-many, `back_populates="policy"`).

## `garages`

**PK:** `garage_id` — referenced by `claims.garage_id`.

| Column | Type | Null | Notes |
|---|---|---|---|
| `garage_id` | String(10) | no | Primary key (e.g. `G-01`) |
| `name` | String(120) | no | |
| `city` | String(80) | no | **indexed** |
| `network` | Boolean | no | Cashless (network) vs pay-&-reimburse — feeds triage R7 |

Relationship: `claims` (one-to-many).

## `claims` (central table)

**PK:** `claim_id` (e.g. `CL-0101`) · **FKs:** `policy_no` → policies, `garage_id` → garages (both indexed).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `claim_id` | String(20) | no | — | Primary key |
| `policy_no` | String(20) | no | — | FK → `policies.policy_no`, **indexed** |
| `garage_id` | String(10) | no | — | FK → `garages.garage_id` |
| `claim_type` | String(20) | no | — | `accident` \| `theft` \| `flood` \| `glass` |
| `incident_date` | String(10) | no | — | |
| `reported_at` | String(19) | no | — | Late-intimation window input (B2) |
| `description` | Text | no | — | Customer narrative |
| `driver_had_valid_licence` | Boolean | no | — | M-6 exclusion input |
| `alcohol_involved` | Boolean | no | — | M-6 exclusion input |
| `commercial_use` | Boolean | no | — | M-6 exclusion input |
| `cause` | String(40) | no | — | e.g. `collision`; mechanical/electrical/wear ⇒ excluded (M-6) |
| `documents_submitted` | Text | no | — | **JSON array** of doc codes (`RC`, `FIR`, …) |
| `status` | String(40) | no | — | Official 10-status vocabulary, **indexed** (queue filters) |
| `status_updated_at` | String(19) | no | — | SLA S1/S2/S3 reference clock |
| `reminders_sent` | Integer | no | `0` | SLA S1/S2 counter |
| `last_reminder_at` | String(19) | **yes** | — | S1 reference clock |
| `approved_amount_inr` | Integer | **yes** | — | Set by ops when approving |
| `flags` | Text | no | `"[]"` | **Level 2** — JSON array of B2 flag codes |
| `triage_reason` | String(255) | **yes** | — | **Level 2** — human-readable R-rule line |
| `estimated_payable_inr` | Integer | **yes** | — | **Level 2** — engine payout (persists; NULL ⇒ computed on read) |
| `created_at` | String(19) | no | — | |

Relationships (all one-to-many, `cascade="all, delete-orphan"`): `estimate_items`, `events`, `photos`, `notifications`. Parent relationships: `policy`, `garage`.

## `estimate_items`

**PK:** `id` (autoincrement) · **FK:** `claim_id` → claims (**indexed**).

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | Integer | no | Autoincrement PK |
| `claim_id` | String(20) | no | FK → `claims.claim_id`, **indexed** |
| `item` | String(120) | no | Line label (e.g. `Bonnet`) |
| `part_type` | String(20) | no | `plastic` \| `rubber` \| `fibreglass` \| `glass` \| `paint` \| `labour` \| `metal` \| `total` |
| `amount_inr` | Integer | no | Line amount before depreciation |

## `claim_events` — audit trail + internal notes in one table

**PK:** `id` (autoincrement) · **FK:** `claim_id` → claims (**indexed**).

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | Integer | no | Autoincrement PK |
| `claim_id` | String(20) | no | FK, **indexed** |
| `event_type` | String(30) | no | `CREATED` \| `STATUS_CHANGED` \| `NOTE_ADDED` \| `PHOTO_UPLOADED` |
| `actor` | String(20) | no | `customer` \| `ops` \| `system` |
| `from_status` | String(40) | **yes** | Status transitions only |
| `to_status` | String(40) | **yes** | |
| `note` | Text | **yes** | The internal-note payload (privacy-filtered on serialization) |
| `created_at` | String(19) | no | |

One table serves both the audit trail (ops view shows everything) and internal notes (customer view shows neither `NOTE_ADDED` events nor note text on other events).

## `photos`

**PK:** `id` (autoincrement) · **FK:** `claim_id` → claims (**indexed**).

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | Integer | no | Autoincrement PK — used in `/api/photos/{id}` |
| `claim_id` | String(20) | no | FK, **indexed** |
| `filename` | String(255) | no | Original filename (not validated — bytes win) |
| `content_type` | String(80) | no | Sniffed PNG/JPEG/WebP |
| `size_bytes` | Integer | no | ≤ 5 MB enforced |
| `data` | LargeBinary | no | **Raw image bytes (BLOB)** — survives restarts |
| `uploaded_at` | String(19) | no | |

## `notifications` — outbox

**PK:** `id` (autoincrement) · **FK:** `claim_id` → claims (**indexed**).

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | Integer | no | Autoincrement PK |
| `claim_id` | String(20) | no | FK, **indexed** |
| `template` | String(40) | no | `ACK` \| `DOCS_MISSING` \| `APPROVED` \| `NCB_ADVISORY` \| `REMINDER` \| `AUTO_CLOSED` \| `SLA_BREACH` |
| `created_at` | String(19) | no | |

Rejections (`REJECT_RECOMMENDED`) deliberately produce **no** notification — a human must confirm first (official B4 rule).

---

## ER diagram

```mermaid
erDiagram
    POLICIES ||--o{ CLAIMS : "policy_no"
    GARAGES  ||--o{ CLAIMS : "garage_id"
    CLAIMS   ||--o{ ESTIMATE_ITEMS : "claim_id"
    CLAIMS   ||--o{ CLAIM_EVENTS  : "claim_id"
    CLAIMS   ||--o{ PHOTOS        : "claim_id"
    CLAIMS   ||--o{ NOTIFICATIONS : "claim_id"

    POLICIES {
        string policy_no PK
        string holder_first_name
        string city
        string make_model
        string reg_no "indexed"
        string first_registration_date
        int idv_inr
        string start_date
        string end_date
        bool zero_dep_addon
        int ncb_percent
        int base_od_premium_inr
    }
    GARAGES {
        string garage_id PK
        string name
        string city "indexed"
        bool network
    }
    CLAIMS {
        string claim_id PK
        string policy_no FK "indexed"
        string garage_id FK
        string claim_type
        string incident_date
        string reported_at
        text description
        bool driver_had_valid_licence
        bool alcohol_involved
        bool commercial_use
        string cause
        text documents_submitted "JSON array"
        string status "indexed, 10-value vocabulary"
        string status_updated_at
        int reminders_sent "default 0"
        string last_reminder_at "nullable"
        int approved_amount_inr "nullable"
        text flags "L2 - JSON array, default []"
        string triage_reason "L2 - nullable"
        int estimated_payable_inr "L2 - nullable"
        string created_at
    }
    ESTIMATE_ITEMS {
        int id PK "autoincrement"
        string claim_id FK "indexed"
        string item
        string part_type
        int amount_inr
    }
    CLAIM_EVENTS {
        int id PK "autoincrement"
        string claim_id FK "indexed"
        string event_type "CREATED|STATUS_CHANGED|NOTE_ADDED|PHOTO_UPLOADED"
        string actor "customer|ops|system"
        string from_status "nullable"
        string to_status "nullable"
        text note "nullable - internal"
        string created_at
    }
    PHOTOS {
        int id PK "autoincrement"
        string claim_id FK "indexed"
        string filename
        string content_type
        int size_bytes
        blob data "image bytes"
        string uploaded_at
    }
    NOTIFICATIONS {
        int id PK "autoincrement"
        string claim_id FK "indexed"
        string template
        string created_at
    }
```

## How the database is created and seeded

- **File location:** `database.py` pins the path absolutely — `backend/claimdesk.db`, next to the code, so the server can start from any directory.
- **Schema creation:** SQLAlchemy `Base.metadata.create_all(engine)` runs at backend startup (`main.py`) — a fresh checkout gets all 7 tables automatically on first boot.
- **Seeding:** `seed.py` loads the official kit datasets from `backend/data/` (`policies.json`, `garages.json`, `seed_claims.json` — **read-only, never modified**) inside a single transaction:
  - `policies.json` → `policies` (12 rows, nested `vehicle` flattened)
  - `garages.json` → `garages` (11 rows)
  - `seed_claims.json` (array key `claims`) → `claims` + their `estimate_items` (13 claims)
- **When:** on startup the backend seeds only if the DB is empty; `POST /api/admin/reset` (drop all rows → reseed → assert exact counts 12/11/13) restores the official state at any time — the same endpoint the official checker uses.
- **New developer path:** nothing manual. Clone → create venv → install → start the backend; the DB file and seed data appear on first start. `POST /api/admin/reset` re-initialises to the official snapshot whenever needed.
