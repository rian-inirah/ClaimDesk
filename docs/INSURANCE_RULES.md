# ClaimDesk — Insurance Business Logic (Level 2)

This documents the **actual implementation** in `backend/rules.py` — a pure-function rules engine shared by claim intake and detail reads. Every constant below is defined once in that file.

## Constants (single source of truth)

```python
DEDUCTIBLE_INR        = 1000     # M-3 compulsory deductible
FAST_TRACK_LIMIT_INR  = 25000    # R7 threshold
HIGH_VALUE_INR        = 100000   # B2 HIGH_VALUE threshold
TOTAL_LOSS_RATIO      = 0.75     # B2 TOTAL_LOSS_CANDIDATE ratio
EARLY_CLAIM_DAYS      = 15       # B2 EARLY_CLAIM window
LATE_INTIMATION_DAYS  = 7        # B2 LATE_INTIMATION window
DUPLICATE_WINDOW_DAYS = 3        # B2 DUPLICATE_SUSPECTED window
ZERO_DEP_MAX_APPROVED = 2        # M-5 zero-dep claim budget
```

---

## 1. Payout calculation

Payout = **sum of estimate lines after depreciation − ₹1,000 deductible, clamped to [₹0, IDV]**, rounded half-up to whole rupees per line. Theft is special-cased: **IDV − ₹1,000** (estimate ignored, per the official rule M-2).

```mermaid
flowchart TD
    A[Estimate lines] --> B{claim_type == theft?}
    B -- yes --> C["payout = IDV - 1000"]
    B -- no --> D{zero-dep active?}
    D -- yes --> E[sum lines as-is]
    D -- no --> F[apply per-line depreciation]
    F --> G[sum depreciated lines]
    E --> H[minus 1000 deductible]
    G --> H
    C --> I["clamp to [0, IDV]"]
    H --> I
    I --> J[estimated_payable_inr int]
```

**Worked example (official practice claim PC-1):** car registered 2019-07-01, incident 2026-12-01 → 89 full months → metal band >60 → 40%. Lines: plastic 7,000 → 3,500 (50% dep) · paint 3,000 → 2,250 (25% dep) · labour 2,000 → 2,000 (0% dep) · metal line → 40% off. Sum − 1,000 deductible = **₹6,750** → R7 fast-track (≤ 25,000, network garage). This exact number is asserted by the official checker.

## 2. Depreciation (M-4)

| Part type | Rate |
|---|---|
| plastic, rubber | 50% |
| fibreglass | 30% |
| paint | 25% |
| glass | 0% |
| labour | 0% |
| metal | by **car age in full completed months** |

**Metal age bands:** ≤6 months 0% · 7–12 → 5% · 13–24 → 10% · 25–36 → 15% · 37–48 → 25% · 49–60 → 35% · >60 → 40%.

**Car-age rule (exact):** months from `first_registration_date` to `incident_date`; **a month counts only when its day-of-month has been reached** — registered 2024-08-10, incident 2026-08-09 → 23 months; incident 2026-08-10 → 24 months. Leap-year Februaries are handled by calendar arithmetic and boundary-tested.

Unknown part types depreciate at 0% — the engine never crashes on bad input.

## 3. Zero-depreciation add-on (M-5)

If the policy has `zero_dep_addon`, depreciation is **skipped** — but only for the **first 2 approved claims in the current policy year**. "Approved" = status `FAST_TRACK_APPROVED`, `APPROVED` or `SETTLED`, with an incident date inside `[start_date, end_date]`. The claim being evaluated never counts itself (it isn't in the DB yet at intake; the read path excludes it explicitly).

- 1st and 2nd approved claims: no depreciation → `zero_dep_active = true`.
- 3rd approved claim: depreciation applies again + flag `ZERO_DEP_EXHAUSTED`.
- Claims from a previous policy year don't consume this year's budget.

**Example:** MP-1011 has zero-dep. Claim A approved in March, claim B approved in June → claim C in September gets full depreciation and `ZERO_DEP_EXHAUSTED`.

## 4. IDV cap & deductible (M-2/M-3)

- **₹1,000 compulsory deductible** on every claim — even a ₹600 windshield repair pays **₹0** (floored).
- **Payout never exceeds the IDV** — huge estimates are capped.
- **Theft:** flat `IDV − 1,000` regardless of the estimate (IDV 380,000 → payout 379,000 — verified on seed claim CL-0116).

## 5. The seven B2 flags

Computed independently of routing (fixed deterministic order); `NCB_ADVISORY` is added only by triage rule R6.

| Flag | Trigger (exact comparator) | Example |
|---|---|---|
| `EARLY_CLAIM` | incident **< 15 days** after policy start (strict) | day 14 → flagged; day 15 → not |
| `LATE_INTIMATION` | reported **> 7 days** after incident (strict) | filed 107 days late (CL-0117) → flagged; day 7 → not |
| `DUPLICATE_SUSPECTED` | another claim on the same policy (not `REJECTED`/`AUTO_CLOSED`) with incident date **within ±3 days** (inclusive) | +3 days → flagged; +4 → not |
| `TOTAL_LOSS_CANDIDATE` | **not theft** and gross estimate **> 75%** of IDV (strict) | gross 160,000 vs 75% of 180,000 IDV = 135,000 → flagged |
| `HIGH_VALUE` | computed payout **> ₹1,00,000** (strict) | exactly 100,000 → not flagged |
| `ZERO_DEP_EXHAUSTED` | zero-dep policy but 2 approved claims already this policy year | 3rd claim → flagged |
| `NCB_ADVISORY` | set **only** by R6 (see below) | payout ₹3,300 < NCB ₹3,825 |

## 6. Triage rules R1–R8 — first match wins

`rules.triage()` evaluates in official order with **early returns** — the first matching rule decides. Verified order-sensitivity: a theft claim with a missing FIR lands in R3 (`DOCS_PENDING`), not R4 (`SENIOR_REVIEW`), because R3 precedes R4.

```mermaid
flowchart TD
    S[Intake] --> R1{"R1: policy active on incident date?<br/>(inclusive bounds)"}
    R1 -- no --> X1["REJECT_RECOMMENDED · POLICY_INACTIVE · payout 0 · ACK only"]
    R1 -- yes --> R2{"R2: any exclusion?<br/>no licence · alcohol · commercial ·<br/>mechanical/electrical/wear cause"}
    R2 -- yes --> X2["REJECT_RECOMMENDED · EXCLUSION · payout 0 · ACK only"]
    R2 -- no --> R3{"R3: required documents missing?"}
    R3 -- yes --> X3["DOCS_PENDING · + DOCS_MISSING notification"]
    R3 -- no --> R4{"R4: theft OR TOTAL_LOSS_CANDIDATE OR HIGH_VALUE?"}
    R4 -- yes --> X4["SENIOR_REVIEW"]
    R4 -- no --> R5{"R5: EARLY_CLAIM or LATE_INTIMATION or DUPLICATE_SUSPECTED?"}
    R5 -- yes --> X5["MANUAL_REVIEW"]
    R5 -- no --> R6{"R6: NCB at stake > 0 AND payout < NCB at stake?"}
    R6 -- yes --> X6["CUSTOMER_CONFIRMATION_PENDING · + NCB_ADVISORY flag & notification"]
    R6 -- no --> R7{"R7: payout ≤ 25,000 AND network garage?"}
    R7 -- yes --> X7["FAST_TRACK_APPROVED · + APPROVED notification"]
    R7 -- no --> X8["R8: MANUAL_REVIEW"]
```

**R6 explained simply:** the no-claim bonus is a discount the customer *loses* if they claim. `NCB at stake = ncb_percent × base_od_premium_inr` (M-9, rounded). If the payout is *less* than the NCB they'd forfeit, claiming costs more than it pays — so the engine pauses for the customer's decision. Equality falls through (strict `<`).

**Real reason strings produced by the engine:**

```
R7: payout ₹6,750 <= ₹25,000, network garage -> fast track
R3: missing documents (REPAIR_ESTIMATE) -> DOCS_PENDING
R5: LATE_INTIMATION -> MANUAL_REVIEW
R2: exclusion (excluded cause 'mechanical_breakdown') -> REJECT_RECOMMENDED
R6: payout ₹3,300 < NCB at stake ₹3,825 -> customer confirmation
R4: theft claim -> SENIOR_REVIEW (payout ₹399,000)
```

**Rejections are never auto-messaged:** R1/R2 return notifications `["ACK"]` only — a human must confirm before the customer hears anything (official B4).

## 7. SLA rules (S1–S3)

Run via `POST /api/admin/run-sla` with a supplied `now` timestamp (never the wall clock → deterministic, testable). S2 is checked **before** S1.

| Rule | Applies to | Condition (exact) | Action |
|---|---|---|---|
| **S1** | `DOCS_PENDING` | <3 reminders sent **and** ≥72 h since last reminder (or since `status_updated_at` if none) | `REMINDER` notification; `reminders_sent += 1`; `last_reminder_at = now`; action `REMINDER_SENT` |
| **S2** | `DOCS_PENDING` | ≥3 reminders already sent **and** ≥15 days since `status_updated_at` | status → `AUTO_CLOSED`; `AUTO_CLOSED` notification; action `AUTO_CLOSED` |
| **S3** | `MANUAL_REVIEW` or `SENIOR_REVIEW` | >48 h since `status_updated_at` | `SLA_BREACH` notification to ops lead; **no status change**; action `SLA_BREACH` |

Boundary semantics (all regression-tested): 71 h 59 m → silent, 72 h → reminder · exactly 15 days → auto-close · exactly 48 h → silent, 48 h + 1 s → breach · a claim with 3 reminders but only 5 days elapsed → neither S2 nor S1 fires. Response actions are ordered by claim ID.

## 8. Notifications (B4)

Templates persisted in the `notifications` table per claim:

| Template | When | Recipient |
|---|---|---|
| `ACK` | every new claim | customer |
| `DOCS_MISSING` | R3 — lists exactly the missing documents | customer |
| `APPROVED` | R7 fast-track, with the amount | customer |
| `NCB_ADVISORY` | R6, with payout and NCB at stake | customer |
| `REMINDER` / `AUTO_CLOSED` / `SLA_BREACH` | S1 / S2 / S3 | customer / customer / ops lead |
| *(none)* | `REJECT_RECOMMENDED` — **no automatic message**; a human must confirm | — |

## 9. Explainability

Every intake decision is persisted on the claim row:

- `status` — the routing outcome
- `flags` — JSON array of official flag codes
- `triage_reason` — one human-readable line naming the rule and the numbers behind it
- `estimated_payable_inr` — the computed payout

The ops app displays flags and the triage reason on the claim workspace, so an operator can always answer *"why is this claim here?"* without reverse-engineering the engine. Seed and pre-engine rows with a NULL payout are computed on read by the same engine functions, so POST and GET responses always agree.

## 10. Where the rules live (code map)

| Concern | Function in `backend/rules.py` |
|---|---|
| Car age in full months | `car_age_months()` |
| Depreciation rate lookup | `depreciation_rate()` |
| Zero-dep eligibility | `zero_dep_active()` |
| Payout (theft/depreciation/clamp/rounding) | `estimate_payable_l2()` |
| NCB at stake | `ncb_at_stake()` |
| B2 flags | `compute_flags()` |
| R1–R8 routing + notifications + reason | `triage()` |
| Required documents (B1) | `REQUIRED_DOCS_ORDER()` (single shared table in `serializers.py`) |

Everything is a pure function — no HTTP, no database imports — which is why `test_l2.py` can verify every boundary directly, and why the same engine powers both write (intake) and read (detail fallback) paths.
