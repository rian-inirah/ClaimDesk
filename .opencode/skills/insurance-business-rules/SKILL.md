---
name: Insurance Business Rules
description: SureDrive claim types, required documents, status vocabulary, payout/deductible logic and Level boundary — load for any claim-logic work
---

## Official reference

Read `references/02-rules.docx` (official rules: Part A policy, Part B ops playbook, Part C API contract) for the authoritative text. This file is the operational summary.

## Claim types and required documents (B1)

| Type | Required |
|---|---|
| accident | RC, DRIVING_LICENCE, REPAIR_ESTIMATE, PHOTOS |
| theft | RC, DRIVING_LICENCE, FIR, BOTH_KEYS |
| flood | RC, PHOTOS, REPAIR_ESTIMATE |
| glass | RC, PHOTOS, REPAIR_ESTIMATE |

## Status vocabulary

`DOCS_PENDING, MANUAL_REVIEW, SENIOR_REVIEW, CUSTOMER_CONFIRMATION_PENDING, FAST_TRACK_APPROVED, APPROVED, SETTLED, REJECTED, REJECT_RECOMMENDED, AUTO_CLOSED`

## Payout maths (Part A — Level 2 territory)

- Compulsory deductible ₹1,000 on every claim; payout clamped to [₹0, IDV]; theft = IDV − 1000.
- Depreciation unless zero-dep applies: plastic/rubber 50%, fibreglass 30%, glass 0%, paint 25%, labour 0%, metal by car age in full months (≤6:0%, 7–12:5%, 13–24:10%, 25–36:15%, 37–48:25%, 49–60:35%, >60:40%). Age counted from `first_registration_date` to incident date; a month counts only when its day is reached.
- Zero-dep: no depreciation, but only for the first 2 approved claims (FAST_TRACK_APPROVED/APPROVED/SETTLED) in the policy year.
- NCB at stake = `ncb_percent × base_od_premium_inr` rounded; a paid claim drops NCB to 0% at renewal.

## Level boundary (already decided — see DECISION_LOG.md)

- **Level 1 implements only:** B1 document check (status `DOCS_PENDING` + exact missing list, else `MANUAL_REVIEW`), `flags: []`, `notifications: ["ACK"]` (+`DOCS_MISSING` when docs missing), `estimated_payable_inr` = raw estimate total − ₹1,000, floored at 0, labelled "before depreciation".
- **Worked example (PC-1, MP-1006, no zero-dep):** 7000 plastic→3500, 3000 paint→2250, 2000 labour→2000, −1000 = ₹6,750. This number is only reachable with depreciation — do NOT try to match it at Level 1; practice-checker payout mismatches are expected until Level 2.
- **Level 2 replaces one function body each:** `estimate_payable()` (depreciation, zero-dep, IDV clamp, theft) and `decide_status()` (flags B2, triage R1–R8 first-match-wins, NCB advisory). Never hardcode claim IDs or expected outputs.
- Exclusions (M-6) and policy-active check (M-7) are also Level 2 (triage R1/R2); Level 1 does not reject on them.
