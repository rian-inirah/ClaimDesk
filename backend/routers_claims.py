"""M2 read APIs: policy verify, garages, claims queue + detail."""
import json

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

import models
import serializers
from database import get_db
from schemas import PolicyVerifyRequest

router = APIRouter(prefix="/api")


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
