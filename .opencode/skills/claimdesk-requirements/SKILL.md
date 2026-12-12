---
name: ClaimDesk Requirements
description: ClaimDesk project scope, architecture, screen plans and official buildathon requirements — load before any implementation work
---

## What ClaimDesk is

ACKO Buildathon (12 Dec 2026) insurance-claims product with three services: **customer app :3000**, **ops app :3001**, **shared FastAPI backend :8000** with SQLite. Two separate React+Vite apps — never one app with a customer/ops toggle, never per-app databases. Repo: `backend/`, `customer-app/`, `ops-app/`, `PRODUCT_NOTE.md`, `DECISION_LOG.md`.

## Level 1 "done when" (50% of score)

- [ ] All three services run on their own ports
- [ ] Claim filed in :3000 appears in :3001's queue (shared backend)
- [ ] Ops acts on a claim; customer sees the update
- [ ] Data survives a restart
- [ ] Reset restores exactly the official seed data (12 policies / 11 garages / 13 claims)
- [ ] README explains run in ≤3 commands
- Taste counts: copy, hierarchy, empty states, errors, mobile width

## Milestones

M0 scaffold ✓ → M1 schema+seed+reset ✓ → M2 read APIs → M3 claim creation (contract shape) → M4 status+notes+audit → M5 photos → M6 customer app → M7 ops app → M8 E2E+docs.

## Milestone-level context

- **M2 (read APIs):** `POST /api/policies/verify` (policy_no + reg_no → policy card or 404), `GET /api/garages`, `GET /api/claims` (q/status/type filters, sort), `GET /api/claims/{id}` (joined policy, garage, estimate, photos metadata, events).
- **M3 (create):** `POST /api/claims` in the official contract shape; caller-supplied `claim_id` used verbatim, else next `CL-01xx` derived from existing rows; B1 doc check → `DOCS_PENDING` + missing list else `MANUAL_REVIEW`; `flags: []`; `notifications: ["ACK"]` (+`DOCS_MISSING`); `estimated_payable_inr` = raw sum − 1000 (int, floor 0), labelled "before depreciation".
- **M4:** `PATCH /api/claims/{id}/status` (+note), `POST /api/claims/{id}/notes`; every change → `claim_events` row.
- **M5:** `POST /api/claims/{id}/photos` (multipart, png/jpeg/webp ≤5 MB → BLOB), `GET /api/photos/{id}` returns image bytes.

## Official sources of truth (in repo)

- `PRODUCT_NOTE.md` — personas, product bet, screen sketches, assumptions
- `DECISION_LOG.md` — every real decision with a timestamp
- `backend/data/*.json` — datasets, byte-identical to the official kit, never modify
- Product note deadline was 11:30 (committed); code freeze 16:00; public repo, no force-push, apps stay running after freeze.
