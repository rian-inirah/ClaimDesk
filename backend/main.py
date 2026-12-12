"""ClaimDesk backend API (port 8000).

M1: SQLite + SQLAlchemy models, official seed data, POST /api/admin/reset.
Claim submission / payout logic comes in M2+.
"""
import json
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import models
import seed as seeder
from database import engine, get_db  # noqa: F401 (get_db used by routers)
from routers_claims import router as claims_router

app = FastAPI(title="ClaimDesk API", version="0.3.0")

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
