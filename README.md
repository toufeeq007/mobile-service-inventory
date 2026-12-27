# Mobile Service Centre Inventory & Tempered Glass Box Finder

A complete single-shop management app for mobile repair businesses: spare-parts
inventory, repair jobs with printable receipts, supplier purchases and RMA
claims, daily reports, QR/barcode stock workflows, and a **Tempered Glass Box
Finder** that maps any phone model to the physical glass box to pull.

**Version:** `v1.0.0`

---

## Features

- **Inventory** - parts with SKU, category, bin location, stock, low-stock
  alerts, stock history, printable/QR labels and QR/barcode scanning.
- **Tempered Glass Box Finder** - 21 seeded physical boxes with brand-normalized
  compatible models, strict token search, `matched_models` highlighting,
  one-tap `-1`/`+1` stock control and add/edit/delete box modal.
- **Repair Jobs** - intake, technician assignment, parts attachment, status
  workflow, stock deduction, billing and printable receipts.
- **Purchases & RMA** - supplier management, purchase entry, and a forward-only
  RMA workflow (pending -> sent -> replaced / refunded) with stock updates.
- **Reports & Settings** - dashboard metrics, daily report, dead-stock view,
  user management, admin backup endpoints.
- **Auth** - JWT login with `admin` and `technician` roles.
- **Production-ready hosting** - FastAPI serves the built React SPA, `/api/health`
  health check, Docker multi-stage build, Render Blueprint, and PostgreSQL or
  SQLite persistence via `DATABASE_URL`.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Backend | Python 3.12, FastAPI 0.115, SQLAlchemy 2.0, Pydantic v2 |
| Database | SQLite (local shop PC) or PostgreSQL (Neon / Supabase / Render) |
| Auth | JWT (`python-jose`), bcrypt |
| Reporting / Labels | ReportLab (receipts & QR labels) |
| Frontend | React 18, Vite 5, Tailwind CSS, Axios, `html5-qrcode`, Lucide icons |
| Hosting | Docker, Render Blueprint (`render.yaml`), Railway-compatible |
| Tooling | Git, GitHub, npm, Python venv |

---

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── database.py          # DATABASE_URL switch, SQLite fallback, engine
│   │   ├── init_db.py           # idempotent tables + box seed + admin bootstrap
│   │   ├── main.py              # FastAPI app, /api/health, SPA hosting
│   │   ├── models.py            # SQLAlchemy ORM models
│   │   ├── schemas.py           # Pydantic request/response schemas
│   │   ├── auth.py              # JWT + bcrypt (JWT_SECRET_KEY)
│   │   ├── seed.py              # LOCAL DEMO RESET ONLY (destructive)
│   │   ├── seed_tempered_glass.py # idempotent 21-box seed
│   │   ├── requirements.txt
│   │   ├── routers/             # parts, jobs, purchases, rma, reports, receipts, tempered_glass
│   │   └── utils/backup.py      # daily SQLite backups (30-day retention)
│   ├── data/                    # SQLite data dir (gitignored; service_centre.db)
│   └── backups/                 # SQLite backups (gitignored)
├── frontend/
│   ├── src/
│   ├── package.json
│   └── dist/                    # built SPA (gitignored; built in Docker / npm run build)
├── .env.example
├── .gitignore
├── .dockerignore
├── Dockerfile
├── render.yaml
├── start.sh                     # production/Linux launcher (init_db + uvicorn)
└── start_shop.bat               # Windows shop-PC launcher (daily backup + uvicorn)
```

---

## Prerequisites

- Python 3.12+
- Node.js 20+ and npm
- Git
- PostgreSQL server only if you want cloud/PostgreSQL mode (Neon, Supabase,
  Render Postgres, or a local install)

---

## Environment Variables

Copy `.env.example` to `.env` and adjust values. Real `.env` files are ignored
by Git.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | No | Empty/unset -> SQLite at `backend/data/service_centre.db`. Use `postgresql://...` for Neon, Supabase, Render or Railway Postgres. `postgres://` is auto-normalized to `postgresql://`. |
| `JWT_SECRET_KEY` | Yes (production) | Secret for signing login tokens. Generate: `python -c "import secrets; print(secrets.token_hex(32))"`. Falls back to `SECRET_KEY`, then an insecure dev default. |
| `VITE_API_URL` | No | Build-time frontend API base. Leave empty (or `/api`) for single-process hosting where FastAPI serves the React app. |
| `ADMIN_USERNAME` | No | Optional first-boot admin username (only used when the users table is empty). |
| `ADMIN_PASSWORD` | No | Optional first-boot admin password (only used when the users table is empty). |
| `BACKUP_DIR` | No | Override SQLite backup directory (default `backend/backups`). |

---

## Local Setup (Windows shop PC)

Run from the project root in PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r app\requirements.txt
python -m app.init_db
cd ..\frontend
npm ci
npm run build
cd ..
.\start_shop.bat
```

Open `http://localhost:8000` on the shop PC, or `http://<shop-pc-ip>:8000` from
technicians' phones on the same Wi-Fi (the batch file prints the LAN URL).

**Local demo credentials** (only exist if you ran `python app/seed.py`):

- `admin` / `admin123` (Admin)
- `tech1` / `tech123` (Technician)

### Local Setup (Linux / macOS / Docker host)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r app/requirements.txt
python -m app.init_db
cd ../frontend
npm ci
npm run build
cd ..
cp .env.example .env
./start.sh
```

### Frontend development with hot reload

Backend terminal (from `backend/`):

```bash
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Frontend terminal (from `frontend/`):

```bash
npm run dev
```

Vite serves `http://localhost:5173` and proxies `/api` to `http://localhost:8000`.

### Existing shop database upgrade

Older installations stored SQLite at `backend/service_centre.db`. On first
startup with the new code, `database.py` automatically copies that file to
`backend/data/service_centre.db` if the new file does not exist, so existing
stock, boxes and jobs are preserved. The old file is left untouched.

---

## Database & Persistence

All persistence is controlled by `backend/app/database.py`.

### SQLite (default, local shop PC)

- Default URL: `sqlite:///./data/service_centre.db`
- Actual file: `backend/data/service_centre.db` (relative SQLite URLs are
  resolved against `backend/`).
- `data/`, `backups/` and `*.db` are gitignored, so live shop data is never
  leaked to GitHub or overwritten by a `git pull`.
- Tables are created idempotently with `Base.metadata.create_all()`; existing
  data is never dropped.

### PostgreSQL (cloud / permanent persistence)

```bash
export DATABASE_URL="postgresql://user:password@host:5432/dbname?sslmode=require"
cd backend
python -m app.init_db
```

- Works with `postgresql://` URLs from Neon, Supabase, Render Postgres,
  Railway Postgres, or local Postgres. Legacy `postgres://` URLs are rewritten
  automatically.
- For Neon/Supabase keep `?sslmode=require` in the URL. URL-encode special
  characters in the password (for example `@` -> `%40`).
- `psycopg2-binary` is included in `backend/app/requirements.txt`.
- Data lives in PostgreSQL, so free-tier containers can sleep, redeploy or be
  replaced without losing stock, boxes, jobs or users.

### Idempotent seeding

| Command (run from `backend/`) | Behaviour |
| --- | --- |
| `python -m app.seed_tempered_glass` | Safe anytime. Upserts the 21 boxes keyed on `box_no`; **never changes `stock_qty`**, preserves existing `min_stock`, and never touches custom (non-seed) boxes. |
| `python -m app.init_db` | Safe anytime. Creates tables, runs `seed_tempered_glass`, and creates the first admin from `ADMIN_USERNAME`/`ADMIN_PASSWORD` only if no users exist. `start.sh` calls this on every boot. |
| `python app/seed.py` | **LOCAL DEMO RESET ONLY - DESTRUCTIVE.** Deletes all rows (jobs, parts, purchases, users, etc.) and inserts sample data. Never run against production. |

### Backups

- **SQLite local:** a dated backup is created once per day automatically when
  the app starts (`backend/backups/service_centre_YYYY-MM-DD.db`), and
  `start_shop.bat` also checks before launch. The newest 30 files are kept.
- **Admin API:** `POST /api/admin/backup`, `GET /api/admin/backups`,
  `GET /api/admin/backups/latest` (admin token required). These file endpoints
  are SQLite-only; on PostgreSQL they return `501` because file copies are not
  applicable.
- **PostgreSQL cloud:** automatic backups / point-in-time recovery are provided
  by Neon, Supabase or Render Postgres (enable plan backups in the provider
  dashboard). For an ad-hoc dump:
  `pg_dump "$DATABASE_URL" --format=custom --file=service_centre.dump`.

Restore the newest SQLite backup (stop the server first):

```powershell
# Windows PowerShell (from project root)
$latest = Get-ChildItem backend\backups\service_centre_*.db | Sort-Object Name -Descending | Select-Object -First 1
Copy-Item $latest.FullName backend\data\service_centre.db -Force
```

```bash
# Linux / macOS (from project root)
cp "$(ls -1 backend/backups/service_centre_*.db | sort | tail -n 1)" backend/data/service_centre.db
```

---

## Deployment (Render + Neon/Supabase PostgreSQL)

`render.yaml` and `Dockerfile` are ready for one-click Render deployment. The
Docker build compiles the React app, installs the backend, then `start.sh` runs
`python -m app.init_db` (tables + 21 boxes + first admin) and starts Uvicorn.

### 1. Create the PostgreSQL database (Neon or Supabase)

1. Create a free project at Neon (or Supabase).
2. Copy the PostgreSQL connection string from the dashboard. It looks like
   `postgresql://user:password@host/dbname?sslmode=require`.
3. Keep this connection string ready for step 3.

### 2. Push the code to GitHub

Run these commands from the project root (repo must exist on GitHub; see the
Git section below for creating it):

```bash
git push -u origin main --tags
```

### 3. Deploy with Render Blueprint

1. Open <https://dashboard.render.com/blueprints> and click **New Blueprint
   Instance**.
2. Connect GitHub and select `toufeeq007/mobile-service-inventory`.
3. Render reads `render.yaml`. When prompted:
   - **DATABASE_URL**: paste the Neon/Supabase PostgreSQL connection string.
   - **ADMIN_PASSWORD**: enter the password for the first `admin` login.
   - `JWT_SECRET_KEY` is generated automatically by Render.
   - `ADMIN_USERNAME` is `admin`; `VITE_API_URL` is empty.
4. Click **Apply**. Render builds the Dockerfile and deploys at
   `https://mobile-service-inventory.onrender.com` (use the exact URL shown in
   your Render dashboard if it differs).
5. Confirm health:

```bash
curl -fsS https://mobile-service-inventory.onrender.com/api/health
```

Expected response:

```json
{"status":"ok","database":"connected","backend":"postgresql"}
```

### 4. Seed once in production

`start.sh` already seeds idempotently on every boot. To run the seed explicitly
once, open your Render service -> **Shell** and run:

```bash
cd backend
python -m app.seed_tempered_glass
```

Expected output: `Inserted: 0`, `Updated: 21`, `Total: 21 boxes` (re-running is
always safe and preserves stock).

### 5. Log in and verify persistence across a full restart

1. Open `https://mobile-service-inventory.onrender.com` and log in as `admin`
   with the `ADMIN_PASSWORD` you entered during deployment.
2. Go to **Inventory -> Tempered Glass Finder**, click `+1` on box **TG-12**
   (stock becomes `1`), and add a test box **TG-99** if you want to test new
   boxes too.
3. In Render, open the service -> **Manual Deploy -> Restart service** (or
   **Deploy latest commit**).
4. After the service is healthy again, reload the app and log in. **TG-12 still
   shows stock `1`** (and any custom box still exists) because the data is in
   PostgreSQL, not the container. Click `-1` on TG-12 to return it to `0`.
5. Optional API check (from Git Bash / Render Shell; enter the admin password
   when prompted):

```bash
read -r -s -p "Admin password: " ADMIN_PASSWORD; echo
APP_URL="https://mobile-service-inventory.onrender.com"
TOKEN=$(curl -fsS -X POST "$APP_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin\",\"password\":\"$ADMIN_PASSWORD\"}" \
  | python -c "import json,sys; print(json.load(sys.stdin)['access_token'])")
curl -fsS "$APP_URL/api/health"
curl -fsS "$APP_URL/api/tempered-glass?q=redmi%2012%205g" \
  -H "Authorization: Bearer $TOKEN"
```

### Railway (Dockerfile alternative)

1. Push the repo to GitHub, then in Railway choose **New Project -> Deploy from
   GitHub repo**; Railway detects the `Dockerfile`.
2. Add a PostgreSQL database (Railway Postgres or external Neon/Supabase) and
   set these service variables: `DATABASE_URL`, `JWT_SECRET_KEY` (random
   64-hex string), `ADMIN_USERNAME=admin`, `ADMIN_PASSWORD`,
   `VITE_API_URL=` (empty).
3. Deploy. `start.sh` initializes tables, seeds boxes and bootstraps the admin.
4. Confirm `https://<railway-domain>/api/health` reports
   `"backend":"postgresql"`; run `python -m app.seed_tempered_glass` from the
   Railway shell (inside `backend/`) if you want to seed manually.

**Note on free tiers:** free web services sleep after inactivity, so the first
request can take ~30-60 seconds. PostgreSQL storage is independent of the web
container and remains intact across sleeps and redeploys.

---

## Git, GitHub & Version Tracking

### `.gitignore` policy

`node_modules/`, `frontend/dist/`, `venv/`, `.venv/`, `__pycache__/`, `*.pyc`,
`.env`, `.env.*` (except `.env.example`), `*.db`, `data/`, and `backups/` are
ignored. Live shop data and secrets never enter Git.

### First-time publish (exact commands)

Run from the project root:

```bash
git init -b main
git add .
git commit -m "feat: initial v1.0.0 tempered glass box finder and inventory app"
git tag -a v1.0.0 -m "Initial release with 21 tempered glass boxes"
gh auth login
gh repo create toufeeq007/mobile-service-inventory --public --description "Mobile Service Centre Inventory & Tempered Glass Box Finder"
git remote add origin https://github.com/toufeeq007/mobile-service-inventory.git
git push -u origin main --tags
```

If this workspace is already initialized and committed, start from
`gh auth login`; `git remote add origin` is also already done locally.

### Future update workflow (Semantic Versioning)

This project follows [SemVer](https://semver.org/): `MAJOR.MINOR.PATCH`.

| Change type | Example bump | When |
| --- | --- | --- |
| Bug fix / docs / security patch | `v1.0.1` | No new feature, backwards compatible |
| New backwards-compatible feature | `v1.1.0`, `v1.2.0` | New capability, existing API/data still works |
| Breaking change | `v2.0.0` | Incompatible API or data model change |

For each release:

1. Update the version in `backend/app/main.py` (`FastAPI(version=...)`),
   `frontend/package.json`, and `README.md` (Changelog + Version).
2. Commit, tag and push:

```bash
git checkout main
git pull --ff-only
git add .
git commit -m "feat: add customer SMS reminders"
git tag -a v1.1.0 -m "v1.1.0: customer SMS reminders"
git push origin main --tags
```

3. Render auto-deploys the new commit on `main`. To inspect or ship a tag:

```bash
git tag --list
git show v1.1.0 --stat
git push origin v1.1.0
```

4. Roll back if needed by deploying the previous tag/commit from the Render
   dashboard (`Manual Deploy -> Deploy a specific commit`).

---

## Changelog / Versioning

All notable changes are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

### [1.0.0] - 2026-12-27

#### Added

- Inventory management with stock logs, low-stock alerts, QR labels and
  barcode/QR scanning (camera and USB wedge).
- Tempered Glass Box Finder with 21 seeded boxes, full-brand model
  normalization, per-model token-AND search and `matched_models` highlights.
- Repair jobs, job parts, billing, receipts, purchases, RMA workflow, reports,
  settings and admin backup endpoints.
- `DATABASE_URL` switch: PostgreSQL (Neon/Supabase/Render) for cloud persistence
  with SQLite fallback at `backend/data/service_centre.db`.
- Legacy `backend/service_centre.db` auto-migration into `backend/data/`.
- Idempotent database bootstrap (`app/init_db.py`), daily SQLite backups with
  30-day retention, and optional first-admin bootstrap via env vars.
- Multi-stage `Dockerfile`, `render.yaml` Blueprint, `start.sh`, `.gitignore`,
  `.dockerignore`, `.env.example` and this README.

#### Security

- JWT secret now read from `JWT_SECRET_KEY` (with legacy `SECRET_KEY`
  fallback); container deploys generate a strong secret via Render.
