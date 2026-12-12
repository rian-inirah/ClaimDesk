"""Serializers: DB rows → API dicts.

`estimate_payable` (Level 1 raw−deductible) is kept for backwards
compatibility but detail responses no longer use it: `_payout` returns the
persisted L2 triage value when present and otherwise computes the real L2
payout on read via rules.estimate_payable_l2.
"""
import json

from sqlalchemy.orm import object_session

import rules
from models import Claim, ClaimEvent

DEDUCTIBLE_INR = 1000

# B1: documents required by claim type (official rules, Part B).
REQUIRED_DOCS: dict[str, list[str]] = {
    "accident": ["RC", "DRIVING_LICENCE", "REPAIR_ESTIMATE", "PHOTOS"],
    "theft": ["RC", "DRIVING_LICENCE", "FIR", "BOTH_KEYS"],
    "flood": ["RC", "PHOTOS", "REPAIR_ESTIMATE"],
    "glass": ["RC", "PHOTOS", "REPAIR_ESTIMATE"],
}


def docs_of(claim: Claim) -> list[str]:
    return json.loads(claim.documents_submitted)


def missing_docs(claim: Claim) -> list[str]:
    required = REQUIRED_DOCS.get(claim.claim_type, [])
    submitted = set(docs_of(claim))
    return [d for d in required if d not in submitted]


def estimate_of(claim: Claim) -> list[dict]:
    return [
        {"item": e.item, "part_type": e.part_type, "amount_inr": e.amount_inr}
        for e in claim.estimate_items
    ]


def estimate_payable(claim: Claim) -> int:
    """Level 1: raw total − deductible, floored at 0. Swap point for Level 2."""
    total = sum(e.amount_inr for e in claim.estimate_items)
    return max(0, total - DEDUCTIBLE_INR)


def _payout(claim: Claim) -> int:
    """Payout shown in detail views.

    The persisted L2 triage value always wins when present (set by
    POST /api/claims). Seed claims / pre-L2 rows have NULL, so the payout is
    computed ON READ with the real rules engine — the same maths the intake
    would have produced. The read path never writes: the computed value is
    not stored back and no commit/flush happens here.
    """
    if claim.estimated_payable_inr is not None:
        return claim.estimated_payable_inr

    db = object_session(claim)
    prior_claims: list[Claim] = []
    if db is not None:
        # Same-policy priors, excluding the claim under evaluation itself,
        # deterministic order — identical to the POST /api/claims query.
        prior_claims = (
            db.query(Claim)
            .filter(Claim.policy_no == claim.policy_no,
                    Claim.claim_id != claim.claim_id)
            .order_by(Claim.claim_id)
            .all()
        )
    # Detached instance (no session): compute with no priors rather than fail.
    return rules.estimate_payable_l2(
        estimate_of(claim),
        claim.policy,
        claim.claim_type,
        claim.incident_date,
        prior_claims,
    )


def flags_of(claim: Claim) -> list[str]:
    """Parsed B2 flag list (empty for NULL/blank rows)."""
    if not claim.flags:
        return []
    try:
        return json.loads(claim.flags)
    except (TypeError, ValueError):
        return []


def _event_out(e: ClaimEvent) -> dict:
    return {
        "id": e.id,
        "event_type": e.event_type,
        "actor": e.actor,
        "from_status": e.from_status,
        "to_status": e.to_status,
        "note": e.note,
        "created_at": e.created_at,
    }


def customer_safe_events(claim: Claim) -> list[dict]:
    """Events the customer may see. Internal ops notes are excluded here —
    enforced by construction, not by the frontend."""
    # NOTE_ADDED (ops internal notes) are excluded entirely. For every other
    # event type, the note field is stripped unless the event was authored by
    # the customer — ops remarks on STATUS_CHANGED etc. must never leak.
    out = []
    for e in claim.events:
        if e.event_type == "NOTE_ADDED":
            continue
        d = _event_out(e)
        if e.actor != "customer":
            d["note"] = None
        out.append(d)
    return out


def claim_row(claim: Claim) -> dict:
    """One row of the ops claims queue."""
    missing = missing_docs(claim)
    return {
        "claim_id": claim.claim_id,
        "policy_no": claim.policy_no,
        "holder_first_name": claim.policy.holder_first_name,
        "reg_no": claim.policy.reg_no,
        "claim_type": claim.claim_type,
        "incident_date": claim.incident_date,
        "reported_at": claim.reported_at,
        "status": claim.status,
        "documents_submitted": docs_of(claim),
        "documents_required": REQUIRED_DOCS.get(claim.claim_type, []),
        "missing_documents": missing,
        "garage_name": claim.garage.name,
        "garage_network": claim.garage.network,
        "approved_amount_inr": claim.approved_amount_inr,
    }


def claim_detail_customer(claim: Claim) -> dict:
    estimate = estimate_of(claim)
    return {
        "claim_id": claim.claim_id,
        "policy_no": claim.policy_no,
        "holder_first_name": claim.policy.holder_first_name,
        "make_model": claim.policy.make_model,
        "reg_no": claim.policy.reg_no,
        "claim_type": claim.claim_type,
        "incident_date": claim.incident_date,
        "reported_at": claim.reported_at,
        "status": claim.status,
        "status_updated_at": claim.status_updated_at,
        "documents_submitted": docs_of(claim),
        "documents_required": REQUIRED_DOCS.get(claim.claim_type, []),
        "missing_documents": missing_docs(claim),
        "garage_name": claim.garage.name,
        "garage_city": claim.garage.city,
        "garage_network": claim.garage.network,
        "estimate": estimate,
        "estimate_total_inr": sum(e.amount_inr for e in claim.estimate_items),
        "estimated_payable_inr": _payout(claim),
        "approved_amount_inr": claim.approved_amount_inr,
        "photos": [
            {
                "id": p.id,
                "filename": p.filename,
                "content_type": p.content_type,
                "size_bytes": p.size_bytes,
                "uploaded_at": p.uploaded_at,
            }
            for p in claim.photos
        ],
        "timeline": customer_safe_events(claim),
    }


def claim_detail_ops(claim: Claim) -> dict:
    """Ops view = customer view + policy detail + declarations + full audit
    trail including internal ops notes."""
    base = claim_detail_customer(claim)
    base.update({
        "vehicle_first_registration_date": claim.policy.first_registration_date,
        "policy_start_date": claim.policy.start_date,
        "policy_end_date": claim.policy.end_date,
        "idv_inr": claim.policy.idv_inr,
        "zero_dep_addon": claim.policy.zero_dep_addon,
        "ncb_percent": claim.policy.ncb_percent,
        "declarations": {
            "driver_had_valid_licence": claim.driver_had_valid_licence,
            "alcohol_involved": claim.alcohol_involved,
            "commercial_use": claim.commercial_use,
            "cause": claim.cause,
        },
        "audit_trail": [_event_out(e) for e in claim.events],
        "flags": flags_of(claim),
        "triage_reason": claim.triage_reason,
    })
    return base
