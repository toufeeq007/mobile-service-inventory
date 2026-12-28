<!-- prettier-ignore -->
<div align="center">

<img src="./frontend/public/icon-512.png" alt="Mobile Service Centre app icon" width="96" />

# Mobile Service Centre Inventory

*Spare-parts inventory, repair jobs, and a tempered glass box finder for mobile repair shops*

[![Live demo](https://img.shields.io/badge/Render-live%20demo-46E3B7?style=flat-square&logo=render&logoColor=white)](https://mobile-service-inventory.onrender.com)
[![CI](https://img.shields.io/github/actions/workflow/status/toufeeq007/mobile-service-inventory/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/toufeeq007/mobile-service-inventory/actions/workflows/ci.yml)
![Version](https://img.shields.io/badge/version-1.1.0-10b981?style=flat-square)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=0f172a)
![Database](https://img.shields.io/badge/Database-PostgreSQL%20%7C%20SQLite-336791?style=flat-square&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?style=flat-square&logo=docker&logoColor=white)

[Features](#features) · [Quick start](#quick-start) · [Tech stack](#tech-stack) · [Configuration](#configuration) · [Deployment](#deployment) · [API](#api)

</div>

Mobile Service Centre Inventory is a single-shop management app for mobile repair businesses. It brings together spare-parts inventory with QR/barcode workflows, repair jobs with printable receipts, supplier purchases and RMA tracking, daily reports, team access, and a **Tempered Glass Box Finder** that maps any phone model to the physical glass box to pull.

> [!NOTE]
> The [live deployment](https://mobile-service-inventory.onrender.com) runs on Render's free tier and sleeps after inactivity, so the first request can take 30–60 seconds.

## Features

- **Tempered Glass Box Finder** — 21 seeded boxes (`TG-01` to `TG-21`) with brand-normalized compatible models, strict token-AND search, matched-model highlighting, one-tap `-1`/`+1` stock control, and add/edit/delete.
- **Inventory** — parts with SKU, category, bin location, stock levels, low-stock alerts, stock history, printable QR labels, and QR/barcode scanning via camera or USB wedge.
- **Repair Jobs** — intake, technician assignment, parts attachment, status workflow, automatic stock deduction, billing, and printable 58mm/80mm receipts. Device unlock codes are cleared when a job is marked delivered, never printed on customer receipts, and excluded from exports.
- **Purchases & RMA** — supplier management, stock-in purchase entries, and a forward-only RMA workflow (`pending → sent → replaced / refunded`) with stock updates.
- **Dashboard & Reports** — active jobs, today's revenue, low-stock alerts, urgent-job queue, daily report, and dead-stock view.
- **Team & Settings** — admin and technician roles, team management with last-admin protection, self-service password change, portable JSON export, and SQLite backup controls that are hidden automatically on PostgreSQL.
- **Security** — JWT login (12-hour tokens by default), bcrypt hashing, password policy, login rate limiting (5 failures per IP + account and 20 per IP per 15 minutes), token revocation on password change or reset, and restricted CORS.
- **Installable PWA** — web app manifest, icons, and a service worker that caches the app shell and successful GET API responses.

## Quick start

**Prerequisites:** Python 3.12+, Node.js 22.12+ (or 20.19+) with npm, and Git. PostgreSQL is optional for local use; SQLite is the default.

### Local shop PC (Windows)

```powershell
git clone https://github.com/toufeeq007/mobile-service-inventory.git
cd mobile-service-inventory
Copy-Item .env.example .env   # set ADMIN_PASSWORD and JWT_SECRET_KEY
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

Open `http://localhost:8000` on the shop PC, or `http://<shop-pc-ip>:8000` on technicians' phones connected to the same Wi-Fi. The launcher checks today's SQLite backup, prints the LAN URL, and starts Uvicorn.

### Local setup (Linux / macOS / Docker host)

```bash
git clone https://github.com/toufeeq007/mobile-service-inventory.git
cd mobile-service-inventory
cp .env.example .env   # set ADMIN_PASSWORD and JWT_SECRET_KEY
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r app/requirements.txt
python -m app.init_db
cd ../frontend
npm ci
npm run build
cd ..
./start.sh
```

To run with Docker instead:

```bash
docker build -t mobile-service-inventory .
docker run --rm -p 8000:8000 --env-file .env mobile-service-inventory
```

Add `-v service-data:/app/backend/data` to persist the default SQLite database across container runs, or set `DATABASE_URL` to a PostgreSQL connection string.

> [!IMPORTANT]
> The first admin is created only when the `users` table is empty and `ADMIN_USERNAME` and `ADMIN_PASSWORD` are set. Additional team members are managed under **Settings → Team & Access**. Keep `.env` out of Git.

### Development with hot reload

Start the API from `backend/`:

```bash
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Start the React dev server from `frontend/`:

```bash
npm run dev
```

Vite serves `http://localhost:5173` and proxies `/api` to `http://localhost:8000`. Interactive API docs are available at `http://localhost:8000/docs`.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite 8, React Router 7, Tailwind CSS 3, Axios, `html5-qrcode`, Lucide React |
| Backend | Python 3.12, FastAPI 0.115, SQLAlchemy 2.0, Pydantic v2, `python-jose`, bcrypt |
| Database | SQLite for local shop PCs or PostgreSQL (Supabase, Neon, Render), `psycopg2` |
| Reporting | ReportLab for receipts and QR labels |
| Hosting | Multi-stage Docker build, Render Blueprint, Supabase PostgreSQL migrations |
| Testing & CI | pytest (16 tests), httpx, GitHub Actions for backend tests and frontend build |

## Project structure

```text
.
├── .github/workflows/ci.yml       # Backend pytest + frontend production build
├── backend/
│   ├── app/
│   │   ├── main.py                # FastAPI app, auth, SPA hosting, health check
│   │   ├── database.py            # SQLite/PostgreSQL switch, legacy DB migration
│   │   ├── init_db.py             # Idempotent tables, box seed, first-admin bootstrap
│   │   ├── seed_tempered_glass.py # Idempotent 21-box seed (preserves stock)
│   │   ├── seed.py                # Local demo reset only (destructive)
│   │   ├── auth.py                # JWT, bcrypt, password-change token revocation
│   │   ├── rate_limit.py          # In-memory login rate limiter
│   │   ├── routers/               # parts, jobs, purchases, rma, reports, receipts, tempered_glass, users
│   │   └── utils/backup.py        # Daily SQLite backups, 30-file retention
│   └── tests/                     # Isolated pytest suite (16 tests)
├── frontend/
│   ├── public/                    # PWA manifest, service worker, icons
│   └── src/                       # React pages, components, auth context, API client
├── supabase/
│   ├── config.jsonc               # Supabase CLI configuration
│   └── migrations/                # PostgreSQL schema, RLS, privilege revokes
├── Dockerfile                     # Frontend build stage + FastAPI runtime
├── render.yaml                    # Render Blueprint (Docker, Oregon)
├── start.sh                       # Linux/Docker/Render launcher (init_db + Uvicorn)
└── start_shop.bat                 # Windows shop-PC launcher
```

## Configuration

Copy `.env.example` to `.env` and adjust the values. `backend/.env` takes precedence over a root-level `.env`.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | No | Empty or unset uses SQLite at `backend/data/service_centre.db`. Set a PostgreSQL URL for cloud persistence; `postgres://` is normalized to `postgresql://`. Keep `?sslmode=require` for managed providers. |
| `JWT_SECRET_KEY` | Yes (production) | Signs login tokens. Falls back to `SECRET_KEY`, then an insecure development default. Generate with `python -c "import secrets; print(secrets.token_hex(32))"`. |
| `VITE_API_URL` | No | Build-time API base URL. Leave empty for single-process hosting where FastAPI serves the SPA and the browser calls relative `/api` URLs. |
| `ADMIN_USERNAME` | No | First-boot admin username. Only used while the `users` table is empty. |
| `ADMIN_PASSWORD` | No | First-boot admin password (8+ characters, letters and numbers). Only used while the `users` table is empty. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | Login token lifetime in minutes (default `720`, or 12 hours). |
| `CORS_ORIGINS` | No | Comma-separated browser origins allowed to call the API cross-origin. Defaults to local dev origins on ports `5173` and `8000`. Production is same-origin. |
| `SHOP_NAME` | No | Shop name printed on receipts and labels (default `Mobile Service Centre`). |
| `SHOP_ADDRESS` | No | Shop address printed on receipts. |
| `SHOP_PHONE` | No | Shop phone printed on receipts. |
| `CURRENCY_SYMBOL` | No | Currency symbol for receipts, labels, and currency inputs (default `₹`). |
| `BACKUP_DIR` | No | Overrides the SQLite backup directory (default `backend/backups`). |

## Data, backups & security

- **SQLite (default):** stored at `backend/data/service_centre.db`. Databases, backups, and `.env` files are gitignored so live shop data never enters Git. Older installations at `backend/service_centre.db` are copied automatically on first startup.
- **PostgreSQL:** the Supabase schema is versioned in `supabase/migrations/`. It creates the 10 application tables with indexes, foreign keys, and check constraints; enables RLS with no public policies; and revokes table/sequence privileges from `anon` and `authenticated`. Preview schema changes with `supabase db push --dry-run --remote --yes` before applying them.
- **Seeding:** `python -m app.init_db` (also run by `start.sh` on every boot) creates tables, ensures the 21 tempered glass boxes exist without changing stock, and bootstraps the first admin. `python -m app.seed_tempered_glass` is safe to run anytime.
- **Backups:** a dated SQLite backup is created once per day on startup, with the newest 30 files kept. Admins can trigger and download backups from Settings or the `/api/admin/backup*` endpoints; these endpoints return `501` on PostgreSQL, where backups are managed by the database provider. `GET /api/admin/export` downloads a JSON export of all 10 tables on either backend, excluding password hashes and device lock codes.
- **Sensitive data:** device unlock codes are cleared when a job is marked delivered and excluded from receipts and exports. Login tokens expire after 12 hours by default and are revoked immediately when a password is changed or reset. No third-party analytics or tracking scripts are included; customer-data retention and privacy notices are the shop owner's responsibility.

> [!WARNING]
> `python app/seed.py` is a destructive local demo reset that deletes all rows before inserting sample data. Never run it against real shop or production data.

## Deployment

The live app is deployed at <https://mobile-service-inventory.onrender.com>:

- **Render:** Docker web service `mobile-service-inventory` in Oregon, auto-deploying `main` with health check `/api/health`, currently on the free plan.
- **Database:** Supabase PostgreSQL in `eu-west-1` through the session pooler. The schema in `supabase/migrations/` is already applied.
- **Expected health response:**

```json
{"status":"ok","database":"connected","backend":"postgresql","version":"1.1.0"}
```

To deploy a fresh instance:

1. Create a Supabase, Neon, or Render PostgreSQL database and apply the migration in `supabase/migrations/`.
2. Push the repository to GitHub.
3. In the Render dashboard, open **Blueprints → New Blueprint Instance**, connect this repository, and apply `render.yaml`. Provide `DATABASE_URL`, a strong `ADMIN_PASSWORD`, and optional `SHOP_ADDRESS`/`SHOP_PHONE` values. Render generates `JWT_SECRET_KEY` automatically.
4. `start.sh` creates tables, seeds the 21 boxes, bootstraps the admin on first boot, and starts Uvicorn. Confirm the deployment with:

```bash
curl -fsS https://<your-service>.onrender.com/api/health
```

The same `Dockerfile` works on any container host (for example Railway). Set `DATABASE_URL`, `JWT_SECRET_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `VITE_API_URL` (empty), then verify `/api/health` reports `"backend":"postgresql"`. For a production shop, use an always-on instance and enable database backups or point-in-time recovery with your provider.

## API

FastAPI serves the REST API under `/api` and exposes interactive documentation at `/docs`.

| Group | Endpoints |
| --- | --- |
| Auth | `POST /api/auth/login`, `POST /api/auth/change-password`, `GET /api/auth/me` |
| Users (admin) | `GET/POST /api/users`, `PATCH/DELETE /api/users/{id}`, `POST /api/users/{id}/reset-password` |
| Parts | `GET/POST /api/parts`, `GET/PUT/DELETE /api/parts/{id}`, `POST /api/parts/{id}/adjust`, `GET /api/parts/{id}/logs`, `GET /api/parts/{id}/label` |
| Jobs | `GET/POST /api/jobs`, `GET/PUT/DELETE /api/jobs/{id}`, `POST/DELETE /api/jobs/{id}/parts`, `PATCH /api/jobs/{id}/status`, `GET /api/jobs/{id}/receipt` |
| Tempered glass | `GET/POST /api/tempered-glass`, `PUT/DELETE /api/tempered-glass/{id}`, `PATCH /api/tempered-glass/{id}/stock` |
| Purchases & RMA | `GET/POST /api/purchases/suppliers`, `GET/POST /api/purchases`, `GET/POST /api/rma`, `PATCH /api/rma/{id}/status` |
| Reports | `GET /api/reports/dashboard`, `GET /api/reports/daily`, `GET /api/reports/dead-stock` |
| Admin | `GET /api/admin/system-info`, `GET /api/admin/export`, `POST /api/admin/backup`, `GET /api/admin/backups`, `GET /api/admin/backups/latest` |
| Health | `GET /api/health` |

## Testing

The backend tests use an isolated temporary SQLite database, backup directory, and test JWT secret; they never read the real `.env` or touch shop data.

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest -q
```

For the frontend, verify the production bundle from `frontend/`:

```bash
npm ci
npm run build
```

GitHub Actions runs both checks on every push to `main` and on pull requests.
