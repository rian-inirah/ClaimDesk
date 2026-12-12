---
name: Testing and Validation
description: API tests, data-integrity checks, edge cases and buildathon acceptance checks for ClaimDesk — load for QA, milestone verification or pre-submission checks
---

## Level separation (agreed boundary — see DECISION_LOG.md)

- **Level 1 pass criteria:** endpoints, shapes, statuses, docs check, persistence, reset, UI flows. `estimated_payable_inr` = raw sum − 1000.
- **Not Level 1 failures:** practice-checker payout mismatches (depreciation is Level 2). `python check_practice.py http://localhost:8000` is a *contract smoke test* at Level 1: no connection/shape errors, and the final score line prints.

## API contract checks (run after every backend change)

```powershell
$h = Invoke-RestMethod http://localhost:8000/api/health           # ok=true, counts present
$r = Invoke-RestMethod -Method Post http://localhost:8000/api/admin/reset -Body '{}' -ContentType 'application/json'  # ok, 12/11/13
# repeat reset twice more — identical result every time (idempotent)
```

`POST /api/claims` response must always contain exactly: `claim_id, status, flags, estimated_payable_inr, missing_documents, notifications` — arrays present even when empty, payout an int.

## Journey test (Level 1 end-to-end, browser + curl)

1. Reset → `GET /api/health` shows 12/11/13.
2. Customer: verify MP-1001 + KA-01-AB-1234 → "Arjun · Hyundai i20" card.
3. Customer: file accident claim (all 4 docs, 2 estimate lines, 1 photo) → success shows new claim ID.
4. Claim exists: `GET /api/claims/{id}` returns joined policy/garage/estimate/events; photo bytes retrievable.
5. Ops queue shows the claim; search and status filter find it.
6. Ops detail shows documents (required vs submitted), photo, estimate totals.
7. Ops sets status APPROVED + adds internal note → audit trail shows both, timestamped.
8. Customer tracking shows APPROVED; **internal note must NOT appear**.
9. Restart backend + both frontends → claim, status, note, photo all intact (13+1 claims, no reseeding).
10. Reset again → exactly 13 claims, the new claim gone.

## Edge cases to probe

- Unknown policy_no or reg-no mismatch → 404/422 with useful message, no 500.
- Unknown garage, missing required fields, bad claim_type → 422.
- Upload: wrong extension (.txt/.pdf), >5 MB, zero-byte file → 413/415, nothing stored.
- Ops actions on a nonexistent claim ID → 404.
- Reset while services are running → no errors, all apps keep working.

## Pre-submission (M8) gates

- README: run in ≤3 commands, architecture diagram, API docs with examples.
- Incognito check of the public repo; apps left running after freeze; no force-push.
- 5–8 timestamped decision-log lines exist; product note untouched after its freeze.
