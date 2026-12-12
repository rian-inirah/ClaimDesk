# ClaimDesk — Setup Guide (new Windows laptop)

Everything a new machine needs. Versions listed are the ones the project is **verified with**; anything reasonably close should work, but these are the tested versions.

## Required software

| Software | Verified version | Download | Why |
|---|---|---|---|
| **Python** | 3.12.0 | https://www.python.org/downloads/ (tick *"Add python.exe to PATH"*) | Backend (FastAPI, SQLAlchemy) |
| **Node.js** (includes npm) | Node 24.13.0 / npm 11.6.2 — any Node ≥ 20 works with Vite 8 | https://nodejs.org/ (LTS) | Both frontends (React, Vite) |
| **Git** | any recent | https://git-scm.com/download/win | Clone the repository |

No database server, no Docker, no environment variables, no API keys — the database is SQLite and is created automatically.

## Step-by-step

### 1. Clone the repository

```powershell
git clone https://github.com/rian-inirah/ClaimDesk.git
cd ClaimDesk
```

*Use PowerShell (any terminal works, but commands below are PowerShell).*

### 2. Backend — create virtual environment + install Python packages

```powershell
python -m venv backend\venv
backend\venv\Scripts\pip install -r backend\requirements.txt
```

`backend/requirements.txt` installs exactly what the code needs: `fastapi`, `uvicorn[standard]`, `sqlalchemy`, `pydantic`, `python-multipart`.

### 3. Initialise the database — automatic

There is **nothing to run**. On first backend start, `main.py` creates all 7 tables (`Base.metadata.create_all`) and, if the DB is empty, seeds it from the official kit JSON files in `backend/data/` (12 policies / 11 garages / 13 claims). The file appears at `backend/claimdesk.db`.

To re-initialise at any time later: `POST http://localhost:8000/api/admin/reset` restores the exact official snapshot.

### 4. Start the backend — **Terminal 1**

```powershell
backend\venv\Scripts\python -m uvicorn main:app --port 8000 --app-dir backend
```

(The `--app-dir backend` flag is required — the app lives in the `backend` folder.)

**Verify:** open http://localhost:8000/api/health → should show `{"ok": true, ...}` with `db_claims: 13, db_policies: 12, db_garages: 11`. Open **http://localhost:8000/docs** for the interactive Swagger UI — this is the fastest way to confirm the backend is fully functional (try `POST /api/admin/reset` from there).

### 5. Start the customer app — **Terminal 2**

```powershell
npm install --prefix customer-app
npm run dev --prefix customer-app
```

(`npm install` is needed once; afterwards just `npm run dev`.)

**Verify:** open **http://localhost:3000** — the claim-filing wizard appears. The Vite header confirms port 3000.

### 6. Start the operations app — **Terminal 3**

```powershell
npm install --prefix ops-app
npm run dev --prefix ops-app
```

**Verify:** open **http://localhost:3001** — the ops dashboard/queue appears.

### 7. Confirm the full integration (2-minute smoke test)

1. In the **customer app** (http://localhost:3000), file a claim: verify policy `MP-1001` + registration `KA-01-AB-1234`, fill the wizard, submit → note the returned claim ID.
2. In the **ops app** (http://localhost:3001), find that claim in the queue → open it → change its status.
3. Back in the customer app, open **Track Claim**, enter the claim ID → the new status appears (the tracking page refreshes when you switch back to its tab).
4. In Swagger (http://localhost:8000/docs), run `POST /api/admin/reset` → both apps return to the official 13-claim seed state.

### The three terminals at a glance

| Terminal | Command | URL | Confirmed by |
|---|---|---|---|
| 1 — backend | `backend\venv\Scripts\python -m uvicorn main:app --port 8000 --app-dir backend` | http://localhost:8000/docs | `/api/health` returns `"ok": true` |
| 2 — customer | `npm run dev --prefix customer-app` | http://localhost:3000 | Vite banner `Local: http://localhost:3000/` |
| 3 — ops | `npm run dev --prefix ops-app` | http://localhost:3001 | Vite banner `Local: http://localhost:3001/` |

Stop any service with `Ctrl+C` in its terminal. Data persists across restarts (SQLite file) — reset only when you want the official seed state back.

## Optional: production build check

```powershell
npm run build --prefix customer-app
npm run build --prefix ops-app
```

Outputs to `dist/` in each app (see [TESTING.md](TESTING.md) for what a clean build looks like).
