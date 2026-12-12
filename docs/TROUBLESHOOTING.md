# ClaimDesk — Troubleshooting

Real problems encountered (and solved) while building and demoing ClaimDesk, plus the standard ones for this stack.

## Port already in use

**Symptom:** `[Errno 10048] error while attempting to bind on address ...` or Vite falls back to a different port.

**Diagnose & fix (PowerShell) — find and stop the process owning the port:**

```powershell
# Who is listening on the backend port?
Get-NetTCPConnection -LocalPort 8000 -State Listen | Select-Object LocalAddress, OwningProcess
Get-Process -Id <PID>          # confirm what it is
Stop-Process -Id <PID> -Force  # stop it, then start your own server
```

Use `LocalPort 3000` / `3001` for the frontends. Both Vite configs pin their port (`strictPort: true`), so a busy port is a hard failure rather than a silent port-change — that's deliberate: the buildathon contract fixes 3000/3001/8000.

**⚠️ Double-binding gotcha (hit during development):** on Windows, two uvicorn processes can sometimes bind 8000 simultaneously via `SO_REUSEADDR`. Symptoms: test failures that "heal" on retry, rows/vanishing IDs, alternating response behaviour. **Always confirm exactly one listener** before demos or test runs:

```powershell
(Get-NetTCPConnection -LocalPort 8000 -State Listen | Measure-Object).Count   # must print 1
```

## Python dependency errors

- **`No module named fastapi` (or sqlalchemy/pydantic/multipart):** you're using the system Python instead of the venv. Always invoke `backend\venv\Scripts\python`. Re-create the venv if needed:
  ```powershell
  python -m venv backend\venv
  backend\venv\Scripts\pip install -r backend\requirements.txt
  ```
- **`python` opens the Microsoft Store:** Python wasn't added to PATH during installation — reinstall and tick *"Add python.exe to PATH"*.
- **`python-multipart` missing → 422 on photo upload:** it's in `requirements.txt`; if you installed packages manually, add it (`pip install python-multipart`).

## Node installation problems

- **`npm` not recognised:** install the Node LTS from nodejs.org and **open a new terminal** afterwards (PATH updates only apply to fresh shells).
- **Native-build or permission errors during `npm install`:** delete `node_modules` and `package-lock.json` in the app folder and reinstall; avoid running terminals as Administrator.
- **Wrong Node version:** Vite 8 needs Node ≥ 20 — check with `node --version`.

## Database issues

- **`claimdesk.db` locked / "database is locked":** another process holds the file (a test suite mid-run, a stuck server). Stop extra Python processes; the app uses one session per request, so a single server never self-deadlocks.
- **DB in a weird demo state:** `POST http://localhost:8000/api/admin/reset` — transactional, idempotent, always restores exactly 12 policies / 11 garages / 13 claims.
- **Reset returns different counts:** you have a second server/process writing to the same file (see the double-binding gotcha above).
- **Want to start completely fresh:** stop the backend, delete `backend\claimdesk.db`, start the backend — schema is recreated and seeded automatically on boot. (Note: this also deletes uploaded photos.)
- **Table missing / column errors after pulling new code:** same remedy — delete the DB file and let startup recreate it (seeding rebuilds everything from the official JSONs).

## CORS errors

You shouldn't see any — both frontends call `/api/...` **same-origin** through their Vite proxies, so the browser never makes a cross-origin request. If you see CORS errors, one of these is true:

1. A frontend was opened on the **backend port directly** (8000) instead of 3000/3001 — use the app URLs.
2. The Vite dev server was started without its proxy (custom config) — restore `vite.config.js`:

```js
server: { port: 3000, proxy: { '/api': { target: 'http://localhost:8000', changeOrigin: true } } }
```

## Backend connection failures

- **Frontends show "We couldn't reach the server" / health dot red:** the backend isn't running, or it's running without `--app-dir backend`. Verify `http://localhost:8000/api/health` in a browser first, then the frontend.
- **404 on `/health`:** the correct path is **`/api/health`** (the `/health` path deliberately doesn't exist).
- **Stale-status confusion across the two apps:** both apps read the same DB via the same API — if two tabs disagree, one is showing state from before an external change/reset; switch away and back to the tab (both apps refetch on window focus) or reload the page.

## Photo upload problems

| Symptom | Cause | Fix |
|---|---|---|
| `413` | File larger than **5 MB** | Compress or pick a smaller image |
| `415` naming allowed types | File is not PNG/JPEG/WebP | Convert the image |
| `415` on a "valid-looking" image | **Spoofed type** — declared type doesn't match magic bytes (e.g. a `.txt` renamed to `.png`) | Upload a real image; the backend inspects bytes, not filenames |
| `422` | Zero-byte file or missing `file` form field | Re-export/re-pick the file |
| Photo missing after restart | Photos live in `claimdesk.db` — the DB file was deleted/recreated | Re-upload; resets and DB deletion intentionally clear photos |
| Photo doesn't refresh in the ops lightbox | Cached copy | Won't happen — `GET /api/photos/{id}` sends `Cache-Control: no-store`; hard-refresh (Ctrl+F5) only if a proxy cached it |

## Test-session interference (for developers)

**Symptom:** test suites fail intermittently with rows vanishing, photo IDs restarting at 1, or a health check seeing wrong counts.

**Cause:** two sessions running tests against the same backend — each suite calls `POST /api/admin/reset`, wiping the other's fixtures mid-run (observed and diagnosed during QA).

**Rule:** one test session at a time; confirm a single listener on 8000 before starting; run suites sequentially, never in parallel terminals.
