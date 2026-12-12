# ClaimDesk — Testing Guide

All backend test harnesses are **stdlib-only Python scripts** (no pytest needed) — each prints `PASS/FAIL` per check and a final count, and exits non-zero on any failure. The backend must be **running on :8000** for the HTTP suites, and only **one test session at a time** may run (concurrent sessions reset the shared DB and corrupt each other's results — a lesson learned the hard way; see TROUBLESHOOTING).

## Verified test results (latest full run)

| Suite | Result | What it covers |
|---|---|---|
| `check_practice.py` (official) | **7/7 claims match** | The buildathon's own oracle: 7 practice claims + a run-sla scenario |
| `test_l2.py` | **145 passed, 0 failed** | Level 2 engine: car-age boundaries incl. leap Feb, all 12 metal-band edges, every part-type rate, rounding, zero-dep budget/policy-year, IDV clamp, theft, all 7 flags at strict/inclusive boundaries, R1–R8 ordering, SLA S1–S3 boundaries, S2-before-S1, response shapes, POST/GET payout consistency, privacy |
| `test_m2.py` | **42 passed, 0 failed** | Read APIs: policy verify (happy/404/422), garages, queue search/filter, claim detail shapes, reset idempotency |
| `test_m3.py` | **43 passed, 0 failed** | Claim creation: contract shape, caller/generated IDs, duplicate 409, validation, concurrent ID-generation race (6 parallel creates) |
| `test_m4.py` | **51 passed, 0 failed** | Status updates, notes, audit events, note isolation (notes never in customer view — the QA-found leak regression), approved amounts |
| `test_m5.py` | **31 passed, 0 failed** | Photos: upload/retrieval round-trips, magic-byte spoof rejection, 413/415/422/404 paths, claim association, failure stores nothing |
| **Total** | **308 checks + 7/7 official** | |

Restart persistence (photos byte-identical across a server restart) was additionally verified live twice (implementer + independent QA).

## How to run

Start the backend first (Terminal 1), then run suites **sequentially**:

```powershell
# 1. Backend (if not already running)
backend\venv\Scripts\python -m uvicorn main:app --port 8000 --app-dir backend

# 2. Official buildathon checker (from wherever the student kit lives)
backend\venv\Scripts\python check_practice.py http://localhost:8000
#    → "PRACTICE: 7/7 claims match"

# 3. Project suites
backend\venv\Scripts\python backend\test_l2.py
backend\venv\Scripts\python backend\test_m2.py
backend\venv\Scripts\python backend\test_m3.py
backend\venv\Scripts\python backend\test_m4.py
backend\venv\Scripts\python backend\test_m5.py
```

Each suite ends by resetting the DB to the official seed — confirm with `GET /api/health` (`db_claims: 13`).

## What the official checker does

`check_practice.py` (from the buildathon student kit — **not modified by this project**) resets the DB, files 7 practice claims via `POST /api/claims`, and compares the responses against the official expected outcomes in `backend/data/practice_expected.json` (status, flags, payout, missing docs, notifications). It then runs `POST /api/admin/run-sla` and expects a correct action set. Score line: `PRACTICE: 7/7 claims match`.

## Frontend checks

```powershell
# Lint (oxlint) — both apps; verified: passes with a handful of style warnings, zero errors
npm run lint --prefix customer-app
npm run lint --prefix ops-app

# Production builds — both apps; verified: succeed cleanly
#   customer-app → dist/assets/index-*.js  273.12 kB (gzip 83.40 kB), ~1.2 s
#   ops-app      → dist/assets/index-*.js  260.74 kB (gzip 79.50 kB), ~1.2 s
npm run build --prefix customer-app
npm run build --prefix ops-app

# Preview a production build
npm run preview --prefix customer-app
```

## Manual end-to-end journey (the Level 1 checklist)

1. `POST /api/admin/reset` → health shows 12/11/13.
2. Customer app: verify `MP-1001` + `KA-01-AB-1234` → Arjun · Hyundai i20.
3. File a claim through all 7 wizard steps; upload a PNG.
4. Success screen shows claim ID + status + notifications.
5. Ops app: the claim appears in the queue; open it; documents/photos/estimate all visible.
6. Ops changes status (with an internal note) → audit event appears in ops trail.
7. Customer Track Claim shows the new status and **never** the internal note.
8. Kill and restart the backend → the claim, status and photo are still there (persistence).
9. `POST /api/admin/reset` → everything back to exactly 13 claims.
10. `check_practice.py` → 7/7.

## Known-good numbers (for quick comparison)

- Reset responses: `{"ok":true,"policies":12,"garages":11,"claims":13}` every time.
- PC-1 payout: **6750** · CL-0115 detail payout: **21600** (both views) · CL-0112: **11500** · theft CL-0116: **379000**.
- Suite totals printed by each harness: `L2 RESULTS: 145`, `M2 RESULTS: 42`, `M3 RESULTS: 43`, `M4 RESULTS: 51`, `M5 RESULTS: 31` — all `0 failed`.
