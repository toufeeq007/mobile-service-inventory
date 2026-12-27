# Mobile Service Centre Inventory & Tempered Glass Box Finder

A complete single-shop management app for mobile repair businesses: spare-parts
inventory, repair jobs with printable receipts, supplier purchases and RMA
claims, daily reports, QR/barcode stock workflows, and a **Tempered Glass Box
Finder** that maps any phone model to the physical glass box to pull.

**Version:** `v1.1.0`

---

## Features

- **Inventory** - parts with SKU, category, bin location, stock, low-stock
  alerts, stock history, printable/QR labels and QR/barcode scanning.
- **Tempered Glass Box Finder** - 21 seeded physical boxes with brand-normalized
  compatible models, strict token search, `matched_models` highlighting,
  one-tap `-1`/`+1` stock control and add/edit/delete box modal.
- **Repair Jobs** - intake, technician assignment, parts attachment, status
  workflow, stock deduction, billing and printable 58mm/80mm receipts. Device
  unlock codes are cleared automatically when a job is marked delivered, are
  never printed on customer receipts, and are excluded from data exports.
- **Purchases & RMA** - supplier management, purchase entry, and a forward-only
  RMA workflow (pending -> sent -> replaced / refunded) with stock updates.
- **Reports, Settings & Team** - dashboard metrics, daily report, dead-stock
  view, admin team management (create users, change roles, reset passwords,
  delete unused accounts), self-service password change, portable JSON data
  export and PostgreSQL-aware backup guidance.
- **Auth & security** - JWT login with `admin` and `technician` roles, bcrypt
  hashing, password policy for new/reset/changed passwords, login rate limiting,
  12-hour tokens revoked on password change/reset, and restricted CORS.
- **Production-ready hosting** - FastAPI serves the built React SPA, `/api/health`
  health check, Docker multi-stage build, Render Blueprint (Oregon, auto-deploy
  `main`), hosted Supabase PostgreSQL schema with RLS and revoked public
  privileges, plus SQLite persistence for local shop PCs.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Backend | Python 3.12, FastAPI 0.115, SQLAlchemy 2.0, Pydantic v2 |
| Database | SQLite (local shop PC) or PostgreSQL (Supabase / Neon / Render), psycopg2 |
| Auth | JWT (`python-jose`), bcrypt, login rate limiting, token revocation on password change |
| Reporting / Labels | ReportLab (receipts & QR labels) |
| Frontend | React 18, Vite 8, React Router 7, Tailwind CSS, Axios, `html5-qrcode`, Lucide icons |
| Hosting | Docker, Render Blueprint (`render.yaml`, Oregon), Supabase PostgreSQL |
| Testing / CI | pytest, httpx, GitHub Actions (`backend` tests + `frontend` build) |
| Tooling | Git, GitHub, npm, Python venv, Supabase CLI |

---

## Project Structure

```text
.
├── .github/workflows/ci.yml     # CI: backend pytest + frontend production build
├── backend/
│   ├── app/
│   │   ├── database.py          # DATABASE_URL switch, SQLite fallback, engine
│   │   ├── init_db.py           # idempotent tables + box seed + admin bootstrap
│   │   ├── main.py              # FastAPI app, auth, export, /api/health, SPA hosting
│   │   ├── models.py            # SQLAlchemy ORM models
│   │   ├── schemas.py           # Pydantic schemas + username/password policy
│   │   ├── auth.py              # JWT + bcrypt + password-change token revocation
│   │   ├── rate_limit.py        # in-memory login rate limiter
│   │   ├── seed.py              # LOCAL DEMO RESET ONLY (destructive)
│   │   ├── seed_tempered_glass.py # idempotent 21-box seed
│   │   ├── requirements.txt
│   │   ├── routers/             # parts, jobs, purchases, rma, reports, receipts, tempered_glass, users
│   │   └── utils/backup.py      # daily SQLite backups (30-file retention)
│   ├── tests/                   # pytest smoke/regression suite
│   ├── requirements-dev.txt     # test-only dependencies
│   ├── data/                    # SQLite data dir (gitignored; service_centre.db)
│   └── backups/                 # SQLite backups (gitignored)
├── frontend/
│   ├── src/                     # React SPA (Login, Settings, team & password UI)
│   ├── package.json
│   └── dist/                    # built SPA (gitignored; built in Docker / npm run build)
├── supabase/
│   ├── config.jsonc             # Supabase CLI project config
│   ├── README.md                # Supabase workflow notes
│   └── migrations/              # hosted schema + RLS + privilege revokes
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
- Node.js 22+ and npm (Vite 8 requires Node 20.19+ or 22.12+)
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
| `ADMIN_PASSWORD` | No | Optional first-boot admin password (only used when the users table is empty). Use a strong password on new installs; additional team members are created in **Settings -> Team & Access**. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | Login token lifetime in minutes (default `720` = 12 hours). Changing a password or resetting one revokes existing tokens immediately. |
| `CORS_ORIGINS` | No | Comma-separated browser origins allowed to call the API cross-origin. Defaults to local dev origins (`localhost`/`127.0.0.1` ports `5173` and `8000`). Production is same-origin and needs no entry. |
| `SHOP_NAME` | No | Shop name printed on receipts and labels (default `Mobile Service Centre`). |
| `SHOP_ADDRESS` | No | Shop address printed on receipts (default empty). |
| `SHOP_PHONE` | No | Shop phone printed on receipts (default empty). |
| `CURRENCY_SYMBOL` | No | Currency symbol on receipts, QR labels and currency inputs (default `₹`). |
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

### Running tests and CI

Backend tests use an isolated temporary SQLite database, backup directory and
test JWT secret; they never read the real `.env` or touch shop data.

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest -q
```

Frontend verification (from `frontend/`):

```bash
npm ci
npm run build
```

GitHub Actions runs the same backend tests and frontend production build on
every push to `main` and on pull requests (`.github/workflows/ci.yml`).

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

### Hosted Supabase (current production database)

- Project `mobile-service-inventory` (`oodxbhavaqqzffxlbxei`, `eu-west-1`).
- Schema is versioned in this repo:
  `supabase/migrations/20261227105610_init_service_centre_schema.sql` creates
  the 10 app tables with indexes, foreign keys and check constraints, enables
  RLS with **no public policies**, and revokes table/sequence privileges from
  the `anon` and `authenticated` roles. Requests using the publishable key
  against the public REST API therefore return `401`.
- FastAPI connects as the owner role through the Supabase **session pooler**
  (`aws-1-eu-west-1.pooler.supabase.com:5432`, `?sslmode=require`). Keep that
  connection string only in `.env` / Render environment variables.
- Configuration lives in `supabase/config.jsonc`; see `supabase/README.md` for
  the linked-project workflow. Preview any hosted schema change before applying
  it, and only apply after explicit approval:

```bash
supabase link --project-ref oodxbhavaqqzffxlbxei   # once per machine
supabase db push --dry-run --remote --yes           # preview only
supabase db push --remote --yes                     # apply after review
```

- Current production data: `users = 1` (admin), `tempered_glass = 21`
  (`TG-01`..`TG-21`, stock `0`, min stock `2`), `parts = 0`. Local demo data is
  never migrated to production.

### Idempotent seeding

| Command (run from `backend/`) | Behaviour |
| --- | --- |
| `python -m app.seed_tempered_glass` | Safe anytime. Upserts the 21 boxes keyed on `box_no`; **never changes `stock_qty`**, preserves existing `min_stock`, and never touches custom (non-seed) boxes. |
| `python -m app.init_db` | Safe anytime. Creates tables, runs `seed_tempered_glass`, and creates the first admin from `ADMIN_USERNAME`/`ADMIN_PASSWORD` only if no users exist. `start.sh` calls this on every boot. |
| `python app/seed.py` | **LOCAL DEMO RESET ONLY - DESTRUCTIVE.** Deletes all rows (jobs, parts, purchases, users, etc.) and inserts sample data. Never run against production. |

### Backups and recovery

- **SQLite local:** a dated backup is created once per day automatically when
  the app starts (`backend/backups/service_centre_YYYY-MM-DD.db`), and
  `start_shop.bat` also checks before launch. The newest 30 files are kept.
  RPO is up to 24 hours; RTO is a few minutes by stopping the app and copying
  the latest backup file into place.
- **Admin API:** `POST /api/admin/backup`, `GET /api/admin/backups` and
  `GET /api/admin/backups/latest` are admin-only SQLite file endpoints. On
  PostgreSQL all three return `501`; the Settings screen detects the backend
  via `GET /api/admin/system-info` and hides SQLite-only actions.
- **Portable data export:** `GET /api/admin/export` (admin only) downloads a
  JSON export of all 10 tables on both SQLite and PostgreSQL. Password hashes
  and device lock codes are deliberately excluded. Use it for ad-hoc snapshots
  or migration; restore from an export is a manual process.
- **PostgreSQL cloud:** automatic backups / point-in-time recovery are provided
  by the database provider's plan (Supabase, Neon or Render Postgres). Verify in
  the provider dashboard that backups are enabled and note the plan's retention.
  Without PITR, RPO is typically up to 24 hours; with PITR it can be minutes.
  Restore runs through the provider dashboard or CLI, so recovery time depends
  on database size and provider tooling. For an ad-hoc logical dump:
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

### Data handling and retention

- Repair jobs store customer name, phone, device details, IMEI/serial and issue
  notes so the shop can fulfil repairs and warranty/audit obligations. These
  records stay until an admin deletes the job or purges old records manually
  (`DELETE /api/jobs/{job_id}` is admin-only).
- Device lock codes are only kept while a job is in progress. They are cleared
  automatically when the job reaches `delivered`, are not re-stored on later
  edits, are never printed on customer receipts, and are excluded from the JSON
  export.
- The JSON export also excludes user password hashes. Password hashes use
  bcrypt; plaintext passwords are never stored.
- Login tokens expire after 12 hours by default and are invalidated immediately
  when a password is changed or reset.
- No third-party analytics or tracking scripts are included. The only external
  service storing shop data is the configured database host (Supabase in
  production).
- Retention periods, privacy notice text and customer consent wording are
  business/legal decisions that the shop owner must define and publish before
  commercial use.

---

## Deployment (Render + Supabase/Neon PostgreSQL)

`render.yaml` and `Dockerfile` are ready for one-click Render deployment. The
Docker build compiles the React app, installs the backend, then `start.sh` runs
`python -m app.init_db` (tables + 21 boxes + first admin) and starts Uvicorn.

### Current live deployment

- App URL: <https://mobile-service-inventory.onrender.com>
- Render service `mobile-service-inventory`: Docker, **Oregon** region,
  auto-deploy from `main`, health check `/api/health`, currently on the free
  plan (spins down after inactivity; upgrade to Starter for an always-on shop).
- Database: Supabase PostgreSQL project `oodxbhavaqqzffxlbxei` (`eu-west-1`)
  reached through the session pooler. Schema is managed in
  `supabase/migrations/` and has already been applied.
- The production admin exists from first-boot bootstrap; additional technicians
  and admins are managed from **Settings -> Team & Access**. Do not load local
  demo data into production.
- Render environment variables: `DATABASE_URL`, `JWT_SECRET_KEY`,
  `ADMIN_USERNAME`, `ADMIN_PASSWORD` (bootstrap only), `VITE_API_URL` (empty),
  plus optional `SHOP_NAME`, `SHOP_ADDRESS`, `SHOP_PHONE`, `CURRENCY_SYMBOL`
  and `CORS_ORIGINS`. Secrets live only in Render/.env, never in Git.

The steps below describe a fresh deployment of the same stack.

### 1. Create the PostgreSQL database (Supabase or Neon)

1. Create a project. For Supabase, keep the schema in `supabase/migrations/` and
   apply it with `supabase db push --dry-run --remote --yes` (preview) then
   `supabase db push --remote --yes` (apply).
2. Copy the PostgreSQL connection string from the database dashboard. For
   Supabase use the IPv4-friendly **session pooler** URL; keep
   `?sslmode=require`.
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
3. Render reads `render.yaml` (region `oregon`). When prompted:
   - **DATABASE_URL**: paste the Supabase/Neon PostgreSQL connection string.
   - **ADMIN_PASSWORD**: enter a strong password (8+ characters with letters
     and numbers) for the first `admin` login.
   - **SHOP_ADDRESS** / **SHOP_PHONE**: optional real shop details for receipts
     (leave blank to hide them).
   - `JWT_SECRET_KEY` is generated automatically by Render.
   - `ADMIN_USERNAME` is `admin`; `VITE_API_URL` is empty; `SHOP_NAME` and
     `CURRENCY_SYMBOL` have defaults.
4. Click **Apply**. Render builds the Dockerfile and deploys at
   `https://mobile-service-inventory.onrender.com` (use the exact URL shown in
   your Render dashboard if it differs).
5. Confirm health:

```bash
curl -fsS https://mobile-service-inventory.onrender.com/api/health
```

Expected response:

```json
{"status":"ok","database":"connected","backend":"postgresql","version":"1.1.0"}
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

### Post-deploy checklist

1. Confirm `/api/health` returns `"backend":"postgresql"` and the expected
   `version`.
2. Sign in as admin and open **Settings**. Verify System Information reports
   PostgreSQL and the expected version.
3. Change the bootstrap admin password from **Settings -> Change Your Password**
   if it was a temporary one. All older tokens are revoked automatically.
4. Create technician accounts from **Settings -> Team & Access** and share
   temporary passwords privately.
5. Download a **JSON Export** to confirm admin export works and keep it in a
   safe location.
6. Confirm backups/PITR are enabled in the database provider dashboard and note
   the restore procedure. Admin file-backup endpoints intentionally return `501`
   on PostgreSQL.
7. Set real `SHOP_NAME`, `SHOP_ADDRESS`, `SHOP_PHONE` and `CURRENCY_SYMBOL`
   environment variables so receipts and labels show the correct details.
8. If `JWT_SECRET_KEY` was ever exposed, rotate it in Render (all users must
   sign in again).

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

**Notes on production tiers:** free Render web services sleep after inactivity,
so the first request can take ~30-60 seconds. PostgreSQL storage is independent
of the web container and remains intact across sleeps and redeploys. For a
production shop, move Render to Starter (always on) and use a Supabase plan
with backups/PITR and enough storage/egress; verify current provider limits
before launch. Before public commercial use, publish your own legal pages
(Privacy Policy, Terms of Service), confirm customer-data retention rules, and
set up the customer notification channels you plan to offer.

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
   `frontend/package.json` (and `package-lock.json`, e.g. via
   `npm version X.Y.Z --no-git-tag-version`), and `README.md` (Changelog +
   Version).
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

### [1.1.0] - 2026-12-27

#### Added

- Hosted Supabase schema migration with RLS enabled on all 10 app tables, no
  public policies, and table/sequence privileges revoked from `anon` and
  `authenticated`; Supabase CLI config and workflow documentation.
- Admin team management API and Settings UI: list/create team members, change
  roles, reset passwords and delete unused accounts, with last-admin protection
  and an audit-history guard (users with jobs or stock logs cannot be deleted).
- Self-service password change (`POST /api/auth/change-password`) and Settings
  form; password policy enforced for new, reset and changed passwords.
- Portable JSON data export (`GET /api/admin/export`) excluding password hashes
  and device lock codes, plus `GET /api/admin/system-info` for runtime/backend
  detection.
- PostgreSQL-aware Settings UI with automatic backend detection, data export,
  and SQLite backup controls shown only on SQLite deployments.
- Automated backend test suite (`backend/tests/`, 16 tests) and GitHub Actions
  CI running backend tests plus the frontend production build.
- Configurable shop details and currency for receipts and QR labels via
  `SHOP_NAME`, `SHOP_ADDRESS`, `SHOP_PHONE` and `CURRENCY_SYMBOL`.

#### Changed

- Removed the demo credentials block from the login page.
- Default login token lifetime reduced to 12 hours
  (`ACCESS_TOKEN_EXPIRE_MINUTES`).
- Upgraded frontend dependencies to Vite 8, `@vitejs/plugin-react` 6 and
  React Router 7 (`npm audit` reports 0 vulnerabilities); Docker build and CI
  use Node 22.
- `GET /api/admin/backups` and `GET /api/admin/backups/latest` now return `501`
  on PostgreSQL, consistent with `POST /api/admin/backup`.
- `render.yaml` aligned with the live Oregon deployment and updated with shop
  environment variables.
- README and `.env.example` updated for Supabase, v1.1.0 operations, backups,
  alerts/limitations and CI.

#### Security

- Login rate limiting per IP+account (5 failures / 15 min) and per IP (20
  failures / 15 min) to slow password guessing; in-memory for single-process
  deployments and documented for future shared-store scaling.
- Access tokens now carry a password-hash fingerprint, so changing a password
  or resetting one revokes all existing sessions immediately.
- CORS restricted from wildcard to explicit local-dev defaults (configurable
  via `CORS_ORIGINS`) with credentials disabled; production is same-origin.
- Device lock codes are cleared when a job is marked delivered, are not
  re-stored when a delivered job is edited, are never printed on receipts, and
  are excluded from exports.
- Stored frontend sessions are validated against `/api/auth/me` on app load so
  revoked or expired tokens are cleared immediately.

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
