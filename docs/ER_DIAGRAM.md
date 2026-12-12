# ClaimDesk — ER Diagram

Mermaid ER diagram of the **actual** SQLAlchemy schema (`backend/models.py`). Column-by-column reference: [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

```mermaid
erDiagram
    POLICIES ||--o{ CLAIMS : "policy_no (FK)"
    GARAGES  ||--o{ CLAIMS : "garage_id (FK)"
    CLAIMS   ||--o{ ESTIMATE_ITEMS : "claim_id (FK, cascade)"
    CLAIMS   ||--o{ CLAIM_EVENTS  : "claim_id (FK, cascade)"
    CLAIMS   ||--o{ PHOTOS        : "claim_id (FK, cascade)"
    CLAIMS   ||--o{ NOTIFICATIONS : "claim_id (FK, cascade)"

    POLICIES {
        string policy_no PK "e.g. MP-1001"
        string holder_first_name
        string city
        string make_model
        string reg_no "indexed"
        string first_registration_date "drives car-age depreciation"
        int idv_inr "payout cap"
        string start_date
        string end_date
        bool zero_dep_addon "M-5 add-on"
        int ncb_percent "M-9"
        int base_od_premium_inr "M-9"
    }

    GARAGES {
        string garage_id PK "e.g. G-01"
        string name
        string city "indexed"
        bool network "cashless? feeds R7"
    }

    CLAIMS {
        string claim_id PK "e.g. CL-0101"
        string policy_no FK "indexed"
        string garage_id FK
        string claim_type "accident|theft|flood|glass"
        string incident_date
        string reported_at
        text description
        bool driver_had_valid_licence "M-6 input"
        bool alcohol_involved "M-6 input"
        bool commercial_use "M-6 input"
        string cause "M-6 input"
        text documents_submitted "JSON array of doc codes"
        string status "indexed - official 10-value vocabulary"
        string status_updated_at "SLA reference clock"
        int reminders_sent "default 0"
        string last_reminder_at "nullable"
        int approved_amount_inr "nullable - set by ops"
        text flags "L2 - JSON array, default []"
        string triage_reason "L2 - nullable, human-readable R-rule line"
        int estimated_payable_inr "L2 - nullable, engine payout"
        string created_at
    }

    ESTIMATE_ITEMS {
        int id PK "autoincrement"
        string claim_id FK "indexed"
        string item
        string part_type "plastic|rubber|fibreglass|glass|paint|labour|metal|total"
        int amount_inr "pre-depreciation line amount"
    }

    CLAIM_EVENTS {
        int id PK "autoincrement"
        string claim_id FK "indexed"
        string event_type "CREATED|STATUS_CHANGED|NOTE_ADDED|PHOTO_UPLOADED"
        string actor "customer|ops|system"
        string from_status "nullable"
        string to_status "nullable"
        text note "nullable - internal ops text"
        string created_at
    }

    PHOTOS {
        int id PK "autoincrement"
        string claim_id FK "indexed"
        string filename
        string content_type "sniffed PNG-JPEG-WEBP"
        int size_bytes "max 5 MB"
        blob data "raw image bytes (BLOB)"
        string uploaded_at
    }

    NOTIFICATIONS {
        int id PK "autoincrement"
        string claim_id FK "indexed"
        string template "ACK|DOCS_MISSING|APPROVED|NCB_ADVISORY|REMINDER|AUTO_CLOSED|SLA_BREACH"
        string created_at
    }
```

## How the tables connect

- **`claims` is the hub.** Everything else hangs off it: `policies` and `garages` are its parents (many-to-one); `estimate_items`, `claim_events`, `photos` and `notifications` are its children (one-to-many, all with `ON DELETE` cascade via SQLAlchemy's `cascade="all, delete-orphan"`).
- **`policies` ↔ `claims`** — a policy owns many claims; the claim copies nothing from the policy: IDV, cover dates, add-ons and NCB are read live through the `policy` relationship whenever the rules engine or serializers need them.
- **`garages` ↔ `claims`** — the garage's `network` flag feeds triage rule R7 (fast-track requires a network garage).
- **`estimate_items`** — one row per repair line; the payout engine depreciates each line by part type and car age.
- **`claim_events`** — one table, two uses: the ops audit trail (every event) and internal notes (`NOTE_ADDED`). The privacy filter lives in `serializers.py`: customer views exclude `NOTE_ADDED` entirely and strip note text from any non-customer event.
- **`photos`** — real bytes in the `data` BLOB column; served back byte-exact by `GET /api/photos/{id}`, surviving restarts.
- **`notifications`** — an outbox of template codes per claim; rejections intentionally produce no notification row.
- **Level 2 outputs live on `claims` itself** (`flags`, `triage_reason`, `estimated_payable_inr`) — written once by the intake engine, read by both apps; NULL on pre-engine rows and computed on read by the same engine functions.

## Cardinalities

| Relationship | Cardinality |
|---|---|
| policies → claims | 1 : many |
| garages → claims | 1 : many |
| claims → estimate_items / events / photos / notifications | 1 : many (cascade delete) |

## Indexes (declared in models)

`policies.reg_no` (verification lookup) · `garages.city` · `claims.policy_no`, `claims.status`, `claims.garage_id` (queue filters) · `claim_id` on all four child tables.
