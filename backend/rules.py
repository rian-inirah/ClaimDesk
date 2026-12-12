"""Level 2 insurance rules engine — pure functions, no HTTP/session imports.

Single source of truth for payout maths (M-4/M-5), B2 flags, triage (R1–R8)
and NCB advisory (M-9). Importable without FastAPI so tests can call the
functions directly with lightweight stand-in objects.

Official rules implemented:
- M-4  depreciation: plastic/rubber 50%, fibreglass 30%, glass 0%, paint 25%,
       labour 0%, metal by car age in FULL completed months
       (<=6:0, 7-12:5, 13-24:10, 25-36:15, 37-48:25, 49-60:35, >60:40).
       A month counts only when its day-of-month has been reached.
- M-5  zero-dep addon: no depreciation, but only for the first 2 approved
       claims (FAST_TRACK_APPROVED/APPROVED/SETTLED) in the policy year.
- M-6  exclusions, M-7 policy-active check (triage R1/R2).
- M-9  NCB at stake = ncb_percent * base_od_premium_inr (rounded).
- Part A payout: per-line depreciation, minus 1000 compulsory deductible,
  clamped to [0, IDV]; theft = IDV - 1000.
"""
from datetime import date, datetime

DEDUCTIBLE_INR = 1000
FAST_TRACK_LIMIT_INR = 25000
HIGH_VALUE_INR = 100000
TOTAL_LOSS_RATIO = 0.75
EARLY_CLAIM_DAYS = 15
LATE_INTIMATION_DAYS = 7
DUPLICATE_WINDOW_DAYS = 3
ZERO_DEP_MAX_APPROVED = 2

# Statuses that count as "approved" for zero-dep consumption (M-5).
APPROVED_STATUSES = {"FAST_TRACK_APPROVED", "APPROVED", "SETTLED"}
# Statuses ignored when looking for duplicate claims (Part B).
DUPLICATE_IGNORED_STATUSES = {"REJECTED", "AUTO_CLOSED"}

# B2 flag codes (exact official names) in deterministic output order.
FLAG_ORDER = [
    "EARLY_CLAIM", "LATE_INTIMATION", "DUPLICATE_SUSPECTED",
    "TOTAL_LOSS_CANDIDATE", "HIGH_VALUE", "ZERO_DEP_EXHAUSTED",
]

METAL_BANDS = [(6, 0), (12, 5), (24, 10), (36, 15), (48, 25), (60, 35)]  # (>60 -> 40)
FLAT_RATES = {"plastic": 50, "rubber": 50, "fibreglass": 30, "glass": 0, "paint": 25, "labour": 0}


def _d(s: str) -> date:
    """Parse YYYY-MM-DD (or full timestamp — date part is used)."""
    return date.fromisoformat(s[:10])


def _dt(s: str) -> datetime:
    return datetime.strptime(s[:19], "%Y-%m-%dT%H:%M:%S")


def car_age_months(first_registration_date: str, incident_date: str) -> int:
    """Full completed months between registration and incident (M-4).

    A month counts only when its day of the month has been reached, e.g.
    reg 2024-08-10 -> incident 2026-08-09 is 23 months; 2026-08-10 is 24.
    """
    reg, inc = _d(first_registration_date), _d(incident_date)
    months = (inc.year - reg.year) * 12 + (inc.month - reg.month)
    if inc.day < reg.day:
        months -= 1
    return max(0, months)


def depreciation_rate(part_type: str, age_months: int) -> int:
    """Depreciation percentage for a part type at a given vehicle age.

    Unknown part types get 0% (never crash)."""
    pt = (part_type or "").strip().lower()
    if pt == "metal":
        for cap, rate in METAL_BANDS:
            if age_months <= cap:
                return rate
        return 40
    return FLAT_RATES.get(pt, 0)


def zero_dep_active(policy, prior_claims) -> bool:
    """M-5: zero-dep applies only for the first 2 approved claims in the
    CURRENT policy year. `prior_claims` must already exclude the claim under
    evaluation (the caller never passes a claim to itself)."""
    if not getattr(policy, "zero_dep_addon", False):
        return False
    approved = [
        c for c in prior_claims
        if getattr(c, "status", None) in APPROVED_STATUSES
        and policy.start_date <= getattr(c, "incident_date", "") <= policy.end_date
    ]
    return len(approved) < ZERO_DEP_MAX_APPROVED


def _line_amount(line) -> int:
    return int(getattr(line, "amount_inr", None) if not isinstance(line, dict) else line.get("amount_inr", 0) or 0)


def _line_part_type(line) -> str:
    return getattr(line, "part_type", None) if not isinstance(line, dict) else line.get("part_type", "")


def estimate_payable_l2(claim_lines, policy, claim_type, incident_date, prior_claims) -> int:
    """Part A payout: per-line depreciation (skipped when zero-dep is active),
    minus the 1000 deductible, clamped to [0, IDV]. Theft pays IDV - 1000.
    Rounds half-up to whole rupees per line."""
    idv = int(policy.idv_inr)
    if (claim_type or "").strip().lower() == "theft":
        return max(0, min(idv - DEDUCTIBLE_INR, idv))
    if zero_dep_active(policy, prior_claims):
        total = sum(_line_amount(l) for l in claim_lines)
    else:
        age = car_age_months(policy.first_registration_date, incident_date)
        total = 0
        for line in claim_lines:
            amount = _line_amount(line)
            rate = depreciation_rate(_line_part_type(line), age)
            total += (amount * (100 - rate) + 50) // 100  # round half-up
    return max(0, min(total - DEDUCTIBLE_INR, idv))


def ncb_at_stake(policy) -> int:
    """M-9: NCB at stake = ncb_percent x base_od_premium_inr, rounded."""
    return round(int(policy.ncb_percent) * int(policy.base_od_premium_inr) / 100)


def _is_excluded(claim: dict) -> str | None:
    """M-6 exclusions; returns a short reason fragment or None."""
    if not claim.get("driver_had_valid_licence", True):
        return "no valid driving licence"
    if claim.get("alcohol_involved"):
        return "alcohol involved"
    if claim.get("commercial_use"):
        return "commercial use"
    cause = (claim.get("cause") or "").lower()
    if "mechanical" in cause or "electrical" in cause or "wear" in cause:
        return f"excluded cause '{claim.get('cause')}'"
    return None


def compute_flags(policy, claim: dict, prior_claims, payout: int) -> list[str]:
    """B2 flags, computed independently of triage order (NCB_ADVISORY is added
    only by R6 in triage, never here). Output order is fixed for determinism."""
    incident = _d(claim["incident_date"])
    reported = _d(claim["reported_at"][:10])
    gross = sum(_line_amount(l) for l in claim.get("estimate", []))
    claim_type = (claim.get("claim_type") or "").lower()
    flags = []

    if (incident - _d(policy.start_date)).days < EARLY_CLAIM_DAYS:
        flags.append("EARLY_CLAIM")
    if (reported - incident).days > LATE_INTIMATION_DAYS:
        flags.append("LATE_INTIMATION")
    for prior in prior_claims:
        if getattr(prior, "status", None) in DUPLICATE_IGNORED_STATUSES:
            continue
        prior_incident = _d(getattr(prior, "incident_date"))
        if abs((incident - prior_incident).days) <= DUPLICATE_WINDOW_DAYS:
            flags.append("DUPLICATE_SUSPECTED")
            break
    if claim_type != "theft" and gross > TOTAL_LOSS_RATIO * int(policy.idv_inr):
        flags.append("TOTAL_LOSS_CANDIDATE")
    if payout > HIGH_VALUE_INR:
        flags.append("HIGH_VALUE")
    if policy.zero_dep_addon and not zero_dep_active(policy, prior_claims):
        flags.append("ZERO_DEP_EXHAUSTED")

    return [f for f in FLAG_ORDER if f in flags]


def _inr(n: int) -> str:
    return f"\u20b9{n:,}"


def triage(policy, claim: dict, garage_network: bool, prior_claims) -> dict:
    """Full L2 intake decision: R1..R8, first match wins (early returns).

    Returns {"status", "flags", "missing_documents", "estimated_payable_inr",
    "notifications", "reason"}.
    """
    claim_type = (claim.get("claim_type") or "").lower()
    incident = claim["incident_date"]
    missing = [d for d in REQUIRED_DOCS_ORDER(claim_type) if d not in (claim.get("documents_submitted") or [])]
    payout = estimate_payable_l2(claim.get("estimate", []), policy, claim_type, incident, prior_claims)

    # R1: policy must be active on the incident date (M-7, inclusive bounds).
    if not (policy.start_date <= incident <= policy.end_date):
        return {
            "status": "REJECT_RECOMMENDED", "flags": ["POLICY_INACTIVE"],
            "missing_documents": missing, "estimated_payable_inr": 0,
            "notifications": ["ACK"],
            "reason": f"R1: policy inactive on {incident} (cover {policy.start_date} to {policy.end_date}) -> REJECT_RECOMMENDED",
        }

    # R2: exclusions (M-6).
    exclusion = _is_excluded(claim)
    if exclusion:
        return {
            "status": "REJECT_RECOMMENDED", "flags": ["EXCLUSION"],
            "missing_documents": missing, "estimated_payable_inr": 0,
            "notifications": ["ACK"],
            "reason": f"R2: exclusion ({exclusion}) -> REJECT_RECOMMENDED",
        }

    flags = compute_flags(policy, claim, prior_claims, payout)

    # R3: required documents missing (beats senior-review routing).
    if missing:
        return {
            "status": "DOCS_PENDING", "flags": flags, "missing_documents": missing,
            "estimated_payable_inr": payout, "notifications": ["ACK", "DOCS_MISSING"],
            "reason": f"R3: missing documents ({', '.join(missing)}) -> DOCS_PENDING",
        }

    # R4: theft / total loss / high value -> senior eyes.
    if claim_type == "theft":
        return {
            "status": "SENIOR_REVIEW", "flags": flags, "missing_documents": [],
            "estimated_payable_inr": payout, "notifications": ["ACK"],
            "reason": f"R4: theft claim -> SENIOR_REVIEW (payout {_inr(payout)})",
        }
    if "TOTAL_LOSS_CANDIDATE" in flags:
        return {
            "status": "SENIOR_REVIEW", "flags": flags, "missing_documents": [],
            "estimated_payable_inr": payout, "notifications": ["ACK"],
            "reason": f"R4: estimate {_inr(sum(_line_amount(l) for l in claim.get('estimate', [])))} > 75% of IDV {_inr(int(policy.idv_inr))} -> SENIOR_REVIEW",
        }
    if "HIGH_VALUE" in flags:
        return {
            "status": "SENIOR_REVIEW", "flags": flags, "missing_documents": [],
            "estimated_payable_inr": payout, "notifications": ["ACK"],
            "reason": f"R4: payout {_inr(payout)} > {_inr(HIGH_VALUE_INR)} -> SENIOR_REVIEW",
        }

    # R5: risk markers -> manual review.
    r5 = [f for f in ("EARLY_CLAIM", "LATE_INTIMATION", "DUPLICATE_SUSPECTED") if f in flags]
    if r5:
        return {
            "status": "MANUAL_REVIEW", "flags": flags, "missing_documents": [],
            "estimated_payable_inr": payout, "notifications": ["ACK"],
            "reason": f"R5: {', '.join(r5)} -> MANUAL_REVIEW",
        }

    # R6: payout would eat into the customer's NCB — confirm first (M-9).
    ncb = ncb_at_stake(policy)
    if ncb > 0 and payout < ncb:
        flags = flags + ["NCB_ADVISORY"]
        return {
            "status": "CUSTOMER_CONFIRMATION_PENDING", "flags": flags,
            "missing_documents": [], "estimated_payable_inr": payout,
            "notifications": ["ACK", "NCB_ADVISORY"],
            "reason": f"R6: payout {_inr(payout)} < NCB at stake {_inr(ncb)} -> customer confirmation",
        }

    # R7: small payout at a network garage -> fast track.
    if payout <= FAST_TRACK_LIMIT_INR and garage_network:
        return {
            "status": "FAST_TRACK_APPROVED", "flags": flags, "missing_documents": [],
            "estimated_payable_inr": payout, "notifications": ["ACK", "APPROVED"],
            "reason": f"R7: payout {_inr(payout)} <= {_inr(FAST_TRACK_LIMIT_INR)}, network garage -> fast track",
        }

    # R8: everything else.
    return {
        "status": "MANUAL_REVIEW", "flags": flags, "missing_documents": [],
        "estimated_payable_inr": payout, "notifications": ["ACK"],
        "reason": f"R8: payout {_inr(payout)} exceeds fast-track limit and no risk flags -> MANUAL_REVIEW",
    }


def REQUIRED_DOCS_ORDER(claim_type: str) -> list[str]:
    """B1 required documents, imported from the shared serializer table so
    there is exactly one definition."""
    from serializers import REQUIRED_DOCS
    return REQUIRED_DOCS.get((claim_type or "").lower(), [])
