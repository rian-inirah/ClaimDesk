"""M2 read APIs + M3 claim creation + M4 status updates & internal notes."""
import json
import re
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

import models
import serializers
from database import get_db
from schemas import ClaimCreateIn, ClaimStatusUpdateIn, NoteCreateIn, PolicyVerifyRequest

router = APIRouter(prefix="/api")

ALLOWED_CLAIM_TYPES = {"accident", "theft", "flood", "glass"}
# Official status vocabulary (Part B) — the ONLY valid claim statuses.
OFFICIAL_STATUSES = {
    "DOCS_PENDING", "MANUAL_REVIEW", "SENIOR_REVIEW", "CUSTOMER_CONFIRMATION_PENDING",
    "FAST_TRACK_APPROVED", "APPROVED", "SETTLED", "REJECTED", "REJECT_RECOMMENDED",
    "AUTO_CLOSED",
}


def _now() -> str:
    """Naive IST timestamp string (no timezone suffix), matching the kit data."""
    return datetime.now().strftime("%Y-%m-%dT%H:%M:%S")


def _get_claim_or_404(db: Session, claim_id: str) -> models.Claim:
    """Load a claim with everything the detail serializers need; 404 if absent."""
    claim = (
        db.query(models.Claim)
        .options(
            joinedload(models.Claim.policy),
            joinedload(models.Claim.garage),
            joinedload(models.Claim.estimate_items),
            joinedload(models.Claim.events),
            joinedload(models.Claim.photos),
        )
        .filter_by(claim_id=claim_id.strip().upper())
        .first()
    )
    if claim is None:
        raise HTTPException(status_code=404, detail=f"Claim '{claim_id}' not found.")
    return claim


def _next_claim_id(db: Session) -> str:
    """Next free CL-01xx derived from existing rows (no counter table — the
    checker may insert IDs like PC-1 alongside the seeds)."""
    rows = db.query(models.Claim.claim_id).all()
    nums = [int(m.group(1)) for (cid,) in rows if (m := re.fullmatch(r"CL-(\d+)", cid))]
    n = (max(nums) + 1) if nums else 101
    return f"CL-{n:04d}"


@router.post("/policies/verify")
def verify_policy(body: PolicyVerifyRequest, db: Session = Depends(get_db)):
    """Customer identifies their policy: policy number + vehicle registration.

    404 with a specific, useful message when either part does not match.
    """
    policy = db.query(models.Policy).filter_by(policy_no=body.policy_no.strip().upper()).first()
    if policy is None:
        raise HTTPException(status_code=404, detail="We couldn't find a policy with that number. Please check and try again.")
    if policy.reg_no != body.reg_no.strip().upper():
        raise HTTPException(
            status_code=404,
            detail="This registration number doesn't match the policy. Please check your vehicle registration.",
        )
    return {
        "policy_no": policy.policy_no,
        "holder_first_name": policy.holder_first_name,
        "city": policy.city,
        "make_model": policy.make_model,
        "reg_no": policy.reg_no,
        "idv_inr": policy.idv_inr,
        "start_date": policy.start_date,
        "end_date": policy.end_date,
        "zero_dep_addon": policy.zero_dep_addon,
    }


@router.get("/garages")
def list_garages(db: Session = Depends(get_db)):
    """All garages; the frontend groups/filters by city."""
    garages = db.query(models.Garage).order_by(models.Garage.city, models.Garage.name).all()
    return [
        {"garage_id": g.garage_id, "name": g.name, "city": g.city, "network": g.network}
        for g in garages
    ]


@router.post("/claims")
def create_claim(body: ClaimCreateIn, db: Session = Depends(get_db)):
    """File a claim — official API-contract shape.

    Caller-supplied claim_id is used verbatim (must not already exist);
    otherwise the next CL-01xx is generated. Level 1 outcome: B1 document
    check only — DOCS_PENDING with the exact missing list, else MANUAL_REVIEW.
    """
    claim_type = body.claim_type.strip().lower()
    if claim_type not in ALLOWED_CLAIM_TYPES:
        raise HTTPException(status_code=422, detail=f"Unknown claim type '{body.claim_type}'. Allowed: accident, theft, flood, glass.")

    policy = db.query(models.Policy).filter_by(policy_no=body.policy_no.strip().upper()).first()
    if policy is None:
        raise HTTPException(status_code=404, detail="We couldn't find a policy with that number. Please check and try again.")
    garage = db.query(models.Garage).filter_by(garage_id=body.garage_id.strip().upper()).first()
    if garage is None:
        raise HTTPException(status_code=422, detail=f"Unknown garage '{body.garage_id}'. Choose a garage from the list.")

    from datetime import datetime as _dt
    try:
        _dt.strptime(body.incident_date, "%Y-%m-%d")
        _dt.strptime(body.reported_at, "%Y-%m-%dT%H:%M:%S")
    except ValueError:
        raise HTTPException(status_code=422, detail="Incident date must be YYYY-MM-DD and reported_at YYYY-MM-DDTHH:MM:SS.")

    # Claim ID: caller-supplied verbatim, else generated.
    if body.claim_id:
        claim_id = body.claim_id.strip().upper()
        if db.get(models.Claim, claim_id) is not None:
            raise HTTPException(status_code=409, detail=f"Claim {claim_id} already exists.")
    else:
        claim_id = _next_claim_id(db)

    docs = sorted({d.strip().upper() for d in body.documents_submitted if d.strip()})
    missing = [d for d in serializers.REQUIRED_DOCS.get(claim_type, []) if d not in docs]
    status = "DOCS_PENDING" if missing else "MANUAL_REVIEW"

    notifications = ["ACK"] + (["DOCS_MISSING"] if missing else [])

    claim = models.Claim(
        claim_id=claim_id,
        policy_no=policy.policy_no,
        garage_id=garage.garage_id,
        claim_type=claim_type,
        incident_date=body.incident_date,
        reported_at=body.reported_at,
        description=body.description.strip(),
        driver_had_valid_licence=body.declarations.driver_had_valid_licence,
        alcohol_involved=body.declarations.alcohol_involved,
        commercial_use=body.declarations.commercial_use,
        cause=body.declarations.cause,
        documents_submitted=json.dumps(docs),
        status=status,
        status_updated_at=body.reported_at,
        reminders_sent=0,
        last_reminder_at=None,
        approved_amount_inr=None,
        created_at=body.reported_at,
    )
    for line in body.estimate:
        claim.estimate_items.append(models.EstimateItem(
            item=line.item, part_type=line.part_type, amount_inr=line.amount_inr,
        ))
    claim.events.append(models.ClaimEvent(
        event_type="CREATED", actor="customer", to_status=status, created_at=body.reported_at,
    ))
    for template in notifications:
        claim.notifications.append(models.Notification(template=template, created_at=body.reported_at))

    # Commit with collision handling: the generated-ID path is read-then-insert,
    # so a concurrent request could claim the same CL-01xx. SQLite makes the
    # second commit fail with IntegrityError — roll back and retry with a fresh
    # ID. A caller-supplied ID that loses the same race is a duplicate -> 409.
    # Nothing is written until commit succeeds, so a failure leaves no trace.
    from sqlalchemy.exc import IntegrityError
    for attempt in range(3):
        try:
            db.add(claim)
            db.commit()
            break
        except IntegrityError:
            db.rollback()
            if body.claim_id:
                raise HTTPException(status_code=409, detail=f"Claim {claim_id} already exists.")
            if attempt == 2:
                raise HTTPException(status_code=500, detail="Could not allocate a claim ID, please retry.")
            claim.claim_id = _next_claim_id(db)

    # Official contract response — exactly these fields.
    return {
        "claim_id": claim.claim_id,
        "status": claim.status,
        "flags": [],
        "estimated_payable_inr": serializers.estimate_payable(claim),
        "missing_documents": missing,
        "notifications": notifications,
    }


@router.get("/claims")
def list_claims(
    q: str | None = Query(None, description="search: claim id / policy no / reg no / holder name"),
    status: str | None = Query(None),
    claim_type: str | None = Query(None),
    db: Session = Depends(get_db),
):
    """Ops claims queue with search + filters, newest first."""
    query = (
        db.query(models.Claim)
        .options(joinedload(models.Claim.policy), joinedload(models.Claim.garage))
    )
    if q:
        like = f"%{q.strip()}%"
        query = query.join(models.Claim.policy).filter(or_(
            models.Claim.claim_id.ilike(like),
            models.Claim.policy_no.ilike(like),
            models.Policy.reg_no.ilike(like),
            models.Policy.holder_first_name.ilike(like),
        ))
    if status:
        query = query.filter(models.Claim.status == status.strip().upper())
    if claim_type:
        query = query.filter(models.Claim.claim_type == claim_type.strip().lower())

    claims = query.order_by(models.Claim.reported_at.desc(), models.Claim.claim_id.desc()).all()
    return [serializers.claim_row(c) for c in claims]


@router.get("/claims/{claim_id}")
def get_claim(claim_id: str, view: str = Query("ops", pattern="^(ops|customer)$"), db: Session = Depends(get_db)):
    """Full claim detail. `view=customer` returns the customer-safe shape
    (no internal notes, no ops audit trail); default is the ops view."""
    claim = (
        db.query(models.Claim)
        .options(
            joinedload(models.Claim.policy),
            joinedload(models.Claim.garage),
            joinedload(models.Claim.estimate_items),
            joinedload(models.Claim.events),
            joinedload(models.Claim.photos),
        )
        .filter_by(claim_id=claim_id.strip().upper())
        .first()
    )
    if claim is None:
        raise HTTPException(status_code=404, detail="Claim not found.")
    if view == "customer":
        return serializers.claim_detail_customer(claim)
    return serializers.claim_detail_ops(claim)


@router.patch("/claims/{claim_id}/status")
def update_claim_status(claim_id: str, body: ClaimStatusUpdateIn, db: Session = Depends(get_db)):
    """Ops moves a claim to a new status (M4).

    - status must be in the official vocabulary, else 422 with the allowed list.
    - unknown claim -> 404.
    - On success: claim.status + claim.status_updated_at = now, and a
      STATUS_CHANGED audit event (actor=ops, from->to, optional note).
    - approved_amount_inr, when supplied, is stored on the claim.
    - Returns the full ops-view claim detail (includes audit_trail).
    """
    new_status = body.status.strip().upper()
    if new_status not in OFFICIAL_STATUSES:
        raise HTTPException(
            status_code=422,
            detail=f"Unknown status '{body.status}'. Allowed statuses: {', '.join(sorted(OFFICIAL_STATUSES))}.",
        )

    claim = _get_claim_or_404(db, claim_id)
    old_status = claim.status
    now = _now()

    claim.status = new_status
    claim.status_updated_at = now
    if body.approved_amount_inr is not None:
        claim.approved_amount_inr = body.approved_amount_inr
    claim.events.append(models.ClaimEvent(
        event_type="STATUS_CHANGED",
        actor="ops",
        from_status=old_status,
        to_status=new_status,
        note=body.note.strip() if body.note and body.note.strip() else None,
        created_at=now,
    ))
    db.commit()
    db.refresh(claim)
    return serializers.claim_detail_ops(claim)


@router.post("/claims/{claim_id}/notes")
def add_claim_note(claim_id: str, body: NoteCreateIn, db: Session = Depends(get_db)):
    """Ops adds an internal note (M4).

    Blank/whitespace-only notes -> 422; unknown claim -> 404. Appends a
    NOTE_ADDED event (actor=ops). Returns the created event object
    (id, event_type, actor, from_status, to_status, note, created_at).
    The note is internal: it appears ONLY in ops audit_trail, never in the
    customer timeline (customer_safe_events excludes NOTE_ADDED by design).
    """
    note = body.note.strip()
    if not note:
        raise HTTPException(status_code=422, detail="Note must not be empty.")

    claim = _get_claim_or_404(db, claim_id)
    event = models.ClaimEvent(
        event_type="NOTE_ADDED",
        actor="ops",
        from_status=None,
        to_status=None,
        note=note,
        created_at=_now(),
    )
    claim.events.append(event)
    db.commit()
    db.refresh(event)
    return serializers._event_out(event)
