"""ClaimDesk backend API (port 8000).

M1: SQLite + SQLAlchemy models, official seed data, POST /api/admin/reset.
M2-M5: read APIs, claim creation, status/notes, photos.
L2: claim creation runs the rules engine (rules.py); SLA sweep endpoint.
"""
import json
from datetime import datetime, timedelta
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session

import models
import seed as seeder
from database import engine, get_db
from routers_claims import router as claims_router

app = FastAPI(title="ClaimDesk API", version="0.4.0")

# Both frontends may talk to the API directly as well as through the vite proxy.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001"],
    allow_methods=["*"],
    allow_headers=["*"],
)

DATA_DIR = Path(__file__).parent / "data"

app.include_router(claims_router)


@app.on_event("startup")
def startup() -> None:
    """Create tables and seed on first boot; never wipe existing data on restart."""
    models.Base.metadata.create_all(engine)
    with engine.connect() as conn:
        has_rows = conn.exec_driver_sql("SELECT COUNT(*) FROM claims").scalar()
    if not has_rows:
        seeder.reset_db()


@app.get("/api/health")
def health():
    """Liveness + dataset presence + current row counts."""
    datasets = {}
    for name, key in (("policies", "policies"), ("garages", "garages"),
                      ("seed_claims", "claims"), ("practice_claims", "claims")):
        path = DATA_DIR / f"{name}.json"
        datasets[name] = len(json.loads(path.read_text(encoding="utf-8")).get(key, [])) if path.exists() else None
    with engine.connect() as conn:
        datasets["db_claims"] = conn.exec_driver_sql("SELECT COUNT(*) FROM claims").scalar()
        datasets["db_policies"] = conn.exec_driver_sql("SELECT COUNT(*) FROM policies").scalar()
        datasets["db_garages"] = conn.exec_driver_sql("SELECT COUNT(*) FROM garages").scalar()
    return {"ok": True, "service": "claimdesk-api", "datasets": datasets}


@app.post("/api/admin/reset")
def admin_reset():
    """Restore the database to exactly the official seed data (12/11/13)."""
    seeder.reset_db()
    return {"ok": True, "policies": 12, "garages": 11, "claims": 13}


class RunSlaIn(BaseModel):
    """Body of POST /api/admin/run-sla. `now` is a naive IST timestamp; the
    sweep is fully deterministic — datetime.now() is never used."""
    now: str


def _parse_ts(s: str) -> datetime:
    return datetime.strptime(s[:19], "%Y-%m-%dT%H:%M:%S")


@app.post("/api/admin/run-sla")
def run_sla(body: RunSlaIn, db: Session = Depends(get_db)):
    """SLA sweep (Part B S1/S2/S3), deterministic on the supplied `now`.

    DOCS_PENDING claims, by claim_id:
      S2 first: reminders_sent >= 3 AND now - status_updated_at >= 15 days
                -> AUTO_CLOSED (+ AUTO_CLOSED notification).
      else S1:  reminders_sent < 3 AND now - (last_reminder_at or
                status_updated_at) >= 72h -> REMINDER notification,
                reminders_sent += 1, last_reminder_at = now.
    Then MANUAL_REVIEW / SENIOR_REVIEW, by claim_id:
      S3:       now - status_updated_at > 48h -> SLA_BREACH notification.
    Returns {"actions": [{"claim_id", "action"}]}.
    """
    try:
        now = _parse_ts(body.now)
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="`now` must be a valid timestamp in YYYY-MM-DDTHH:MM:SS format.",
        )

    actions = []

    docs_pending = (
        db.query(models.Claim)
        .filter(models.Claim.status == "DOCS_PENDING")
        .order_by(models.Claim.claim_id)
        .all()
    )
    for claim in docs_pending:
        updated = _parse_ts(claim.status_updated_at)
        if claim.reminders_sent >= 3 and now - updated >= timedelta(days=15):
            claim.status = "AUTO_CLOSED"
            claim.status_updated_at = body.now
            db.add(models.Notification(claim_id=claim.claim_id, template="AUTO_CLOSED", created_at=body.now))
            actions.append({"claim_id": claim.claim_id, "action": "AUTO_CLOSED"})
        elif claim.reminders_sent < 3:
            ref = _parse_ts(claim.last_reminder_at or claim.status_updated_at)
            if now - ref >= timedelta(hours=72):
                claim.reminders_sent += 1
                claim.last_reminder_at = body.now
                db.add(models.Notification(claim_id=claim.claim_id, template="REMINDER", created_at=body.now))
                actions.append({"claim_id": claim.claim_id, "action": "REMINDER_SENT"})

    in_review = (
        db.query(models.Claim)
        .filter(models.Claim.status.in_(["MANUAL_REVIEW", "SENIOR_REVIEW"]))
        .order_by(models.Claim.claim_id)
        .all()
    )
    for claim in in_review:
        if now - _parse_ts(claim.status_updated_at) > timedelta(hours=48):
            db.add(models.Notification(claim_id=claim.claim_id, template="SLA_BREACH", created_at=body.now))
            actions.append({"claim_id": claim.claim_id, "action": "SLA_BREACH"})

    db.commit()
    return {"actions": actions}
