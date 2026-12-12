"""ClaimDesk backend API (port 8000).

M0 scaffold: health endpoint + dataset load check only.
Claim logic and database come in M1+.
"""
import json
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="ClaimDesk API", version="0.1.0")

# Both frontends may talk to the API directly as well as through the vite proxy.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001"],
    allow_methods=["*"],
    allow_headers=["*"],
)

DATA_DIR = Path(__file__).parent / "data"


@app.get("/api/health")
def health():
    """Liveness + dataset presence check."""
    datasets = {}
    for name, key in (("policies", "policies"), ("garages", "garages"),
                      ("seed_claims", "claims"), ("practice_claims", "claims")):
        path = DATA_DIR / f"{name}.json"
        datasets[name] = len(json.loads(path.read_text(encoding="utf-8")).get(key, [])) if path.exists() else None
    return {"ok": True, "service": "claimdesk-api", "datasets": datasets}
