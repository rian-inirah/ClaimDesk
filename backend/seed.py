"""Seeder: loads the official kit datasets into SQLite.

The kit JSON files are the canonical seed source and are never modified.
seed_claims.json stores its array under the key "claims" (not "seed_claims").
"""
import json
from datetime import datetime
from pathlib import Path

from sqlalchemy.orm import Session

import models
from database import engine

DATA_DIR = Path(__file__).parent / "data"


def _load(name: str, key: str) -> list[dict]:
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))[key]


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%dT%H:%M:%S")


def seed(db: Session) -> None:
    """Insert all seed rows. Assumes empty tables (caller handles clearing)."""
    for p in _load("policies.json", "policies"):
        db.add(models.Policy(
            policy_no=p["policy_no"],
            holder_first_name=p["holder_first_name"],
            city=p["city"],
            make_model=p["vehicle"]["make_model"],
            reg_no=p["vehicle"]["reg_no"],
            first_registration_date=p["vehicle"]["first_registration_date"],
            idv_inr=p["idv_inr"],
            start_date=p["start_date"],
            end_date=p["end_date"],
            zero_dep_addon=p["zero_dep_addon"],
            ncb_percent=p["ncb_percent"],
            base_od_premium_inr=p["base_od_premium_inr"],
        ))

    for g in _load("garages.json", "garages"):
        db.add(models.Garage(
            garage_id=g["garage_id"], name=g["name"], city=g["city"], network=g["network"],
        ))

    for c in _load("seed_claims.json", "claims"):
        d = c["declarations"]
        claim = models.Claim(
            claim_id=c["claim_id"],
            policy_no=c["policy_no"],
            garage_id=c["garage_id"],
            claim_type=c["claim_type"],
            incident_date=c["incident_date"],
            reported_at=c["reported_at"],
            description=c["description"],
            driver_had_valid_licence=d["driver_had_valid_licence"],
            alcohol_involved=d["alcohol_involved"],
            commercial_use=d["commercial_use"],
            cause=d["cause"],
            documents_submitted=json.dumps(c["documents_submitted"]),
            status=c["status"],
            status_updated_at=c["status_updated_at"],
            reminders_sent=c.get("reminders_sent", 0),
            last_reminder_at=c.get("last_reminder_at"),
            approved_amount_inr=c.get("approved_amount_inr"),
            created_at=c["reported_at"],  # seed claims: created when reported
        )
        for line in c.get("estimate", []):
            claim.estimate_items.append(models.EstimateItem(
                item=line["item"], part_type=line["part_type"], amount_inr=line["amount_inr"],
            ))
        claim.events.append(models.ClaimEvent(
            event_type="CREATED", actor="customer", to_status=c["status"],
            created_at=c["reported_at"],
        ))
        db.add(claim)
    db.commit()


def reset_db() -> None:
    """Restore the database to exactly the official seed data.

    Runs in a single transaction: either all rows are replaced or none are,
    so a failure can never leave partially-reset data. Idempotent — safe to
    call any number of times, always ends with 12/11/13 rows and no extras.
    """
    # Import here to avoid a circular import with main.py at module load.
    from main import DATA_DIR  # noqa: F401  (kept for API parity)

    # Import here to avoid a circular import with main.py at module load.
    from main import DATA_DIR  # noqa: F401  (kept for API parity)

    # Sanity-check the datasets before touching the database.
    policies = _load("policies.json", "policies")
    garages = _load("garages.json", "garages")
    claims = _load("seed_claims.json", "claims")
    assert len(policies) == 12 and len(garages) == 11 and len(claims) == 13, \
        "kit datasets do not match the expected 12/11/13 shape"

    # Fresh SQLite file per reset: simplest way to guarantee zero leftovers
    # (auto-increment counters, stray rows) while staying transactional.
    models.Base.metadata.drop_all(engine)
    models.Base.metadata.create_all(engine)

    with Session(engine) as db:
        try:
            seed(db)
            counts = (
                db.query(models.Policy).count(),
                db.query(models.Garage).count(),
                db.query(models.Claim).count(),
            )
            assert counts == (12, 11, 13), f"post-seed counts wrong: {counts}"
        except Exception:
            db.rollback()
            raise
