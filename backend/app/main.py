"""FastAPI application for the Mobile Service Centre Inventory & Repair Job app.

Endpoints:
    Auth:       POST /api/auth/register, POST /api/auth/login,
                POST /api/auth/change-password, GET /api/auth/me
    Users:      GET/POST /api/users, PATCH/DELETE /api/users/{user_id},
                POST /api/users/{user_id}/reset-password (admin only)
    Health:     GET /api/health
    Parts:      GET/POST /api/parts, GET /api/parts/sku/{sku},
                GET/PUT /api/parts/{part_id},
                POST /api/parts/{part_id}/adjust,
                GET /api/parts/{part_id}/logs,
                GET /api/parts/{part_id}/label
    Jobs:       GET/POST /api/jobs, GET/PUT/DELETE /api/jobs/{job_id},
                POST/DELETE /api/jobs/{job_id}/parts,
                PATCH /api/jobs/{job_id}/status,
                GET /api/jobs/{job_id}/receipt
    Purchases:  GET/POST /api/purchases/suppliers, GET/POST /api/purchases
    RMA:        GET/POST /api/rma, PATCH /api/rma/{id}/status
    Reports:    GET /api/reports/dashboard, /api/reports/daily, /api/reports/dead-stock
    Admin:      POST /api/admin/backup, GET /api/admin/backups,
                GET /api/admin/backups/latest (SQLite only; 501 on PostgreSQL),
                GET /api/admin/system-info, GET /api/admin/export

SPA Fallback:   All non-/api/* routes return frontend/dist/index.html
Static:         /assets serves frontend/dist/assets
"""

import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

from fastapi import FastAPI, Depends, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session

from .database import (
    DATABASE_BACKEND,
    IS_SQLITE,
    engine,
    Base,
    get_db,
)
from . import models
from . import schemas
from . import auth
from .routers import parts as parts_router
from .routers import jobs as jobs_router
from .routers import purchases as purchases_router
from .routers import reports as reports_router
from .routers import receipts as receipts_router
from .routers import rma as rma_router
from .routers import tempered_glass as tempered_glass_router
from .routers import users as users_router
from . import rate_limit
from .utils.backup import (
    ensure_daily_backup,
    perform_backup,
    list_backups,
    get_latest_backup,
)

# Resolve paths relative to this file (backend/app/main.py)
PROJECT_ROOT = Path(__file__).resolve().parents[2]
DIST_DIR = PROJECT_ROOT / "frontend" / "dist"
ASSETS_DIR = DIST_DIR / "assets"
INDEX_HTML = DIST_DIR / "index.html"

# Create all tables on startup (idempotent; never drops existing data)
Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup tasks: automatic daily SQLite backup (no-op on PostgreSQL)."""
    if IS_SQLITE:
        try:
            created = ensure_daily_backup()
            if created is not None:
                print(f"[backup] SQLite backup ready: {created}")
        except Exception as exc:  # pragma: no cover - backup must not block boot
            print(f"[backup] Startup backup skipped: {exc}")
    yield


app = FastAPI(
    title="Mobile Service Centre Inventory & Repair Job Management",
    version="1.1.0",
    lifespan=lifespan,
)

# CORS: the production SPA is served same-origin, so cross-origin access is
# limited to local dev origins plus anything explicitly listed in CORS_ORIGINS.
# Auth uses Bearer tokens (not cookies), so credentials are intentionally off.
_DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173,http://127.0.0.1:5173,"
    "http://localhost:8000,http://127.0.0.1:8000"
)
_cors_origins = [
    origin.strip()
    for origin in (os.getenv("CORS_ORIGINS") or _DEFAULT_CORS_ORIGINS).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)

# Mount the routers (API routes take precedence over SPA fallback)
app.include_router(parts_router.router)
app.include_router(jobs_router.router)
app.include_router(purchases_router.router)
app.include_router(rma_router.router)
app.include_router(reports_router.router)
app.include_router(receipts_router.router)
app.include_router(tempered_glass_router.router)
app.include_router(users_router.router)

# Mount static assets for the built React frontend
if ASSETS_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")

# Serve PWA files (manifest.json, service-worker.js, icons, favicon.ico)
# directly from the dist root so they aren't caught by the SPA fallback.
# These routes are registered after the API routers so /api/* still works,
# and before the SPA fallback so PWA files take precedence.
if DIST_DIR.exists():
    from fastapi.responses import FileResponse

    _PWA_FILES = {
        "/manifest.json": "manifest.json",
        "/service-worker.js": "service-worker.js",
        "/icon-192.png": "icon-192.png",
        "/icon-512.png": "icon-512.png",
        "/icon-192.svg": "icon-192.svg",
        "/icon-512.svg": "icon-512.svg",
        "/favicon.ico": "favicon.ico",
    }

    for _path, _filename in _PWA_FILES.items():
        _file_path = DIST_DIR / _filename

        @app.get(_path)
        def _serve_pwa_file(_file_path: Path = _file_path):
            if _file_path.exists():
                return FileResponse(str(_file_path))
            raise HTTPException(status_code=404, detail="PWA file not found")


# ---------------------------------------------------------------------------
# Admin backup endpoints
# ---------------------------------------------------------------------------
@app.post("/api/admin/backup")
def admin_backup(
    current_user: models.User = Depends(auth.require_role(["admin"])),
):
    """Trigger a manual SQLite backup (admin only)."""
    if not IS_SQLITE:
        raise HTTPException(
            status_code=501,
            detail=(
                "File backups are only available for SQLite. PostgreSQL "
                "backups are handled by your provider (Neon, Supabase, "
                "Render Postgres) or with pg_dump."
            ),
        )
    try:
        backup_path = perform_backup()
        return {
            "status": "ok",
            "backup_file": backup_path.name,
            "path": str(backup_path),
            "size": backup_path.stat().st_size,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


def _raise_if_not_sqlite_backup() -> None:
    if not IS_SQLITE:
        raise HTTPException(
            status_code=501,
            detail=(
                "File backups are only available for SQLite. PostgreSQL "
                "backups are handled by your provider (Neon, Supabase, "
                "Render Postgres) or with pg_dump."
            ),
        )


@app.get("/api/admin/backups")
def admin_list_backups(
    current_user: models.User = Depends(auth.require_role(["admin"])),
):
    """List all available backups (admin only)."""
    _raise_if_not_sqlite_backup()
    return {"backups": list_backups()}


@app.get("/api/admin/backups/latest")
def admin_download_latest_backup(
    current_user: models.User = Depends(auth.require_role(["admin"])),
):
    """Download the most recent backup .db file (admin only)."""
    _raise_if_not_sqlite_backup()
    latest = get_latest_backup()
    if not latest:
        raise HTTPException(status_code=404, detail="No backups found")
    return FileResponse(
        path=str(latest),
        filename=latest.name,
        media_type="application/x-sqlite3",
    )


def _serialise_export_value(value):
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, datetime):
        return value.isoformat()
    return value


def _export_table(db: Session, model, exclude: tuple[str, ...] = ()):
    """Return all rows of a model as plain dicts, omitting sensitive columns."""
    rows = db.query(model).order_by(model.id.asc()).all()
    exported = []
    for row in rows:
        item = {}
        for column in row.__table__.columns:
            if column.name in exclude:
                continue
            item[column.name] = _serialise_export_value(getattr(row, column.name))
        exported.append(item)
    return exported


@app.get("/api/admin/system-info")
def admin_system_info(
    current_user: models.User = Depends(auth.require_role(["admin"])),
):
    """Runtime information for the admin Settings screen."""
    return {
        "version": app.version,
        "backend": DATABASE_BACKEND,
        "sqlite_backup_available": IS_SQLITE,
        "postgres_backup_managed_by_provider": not IS_SQLITE,
        "data_export_available": True,
    }


@app.get("/api/admin/export")
def admin_export_data(
    current_user: models.User = Depends(auth.require_role(["admin"])),
    db: Session = Depends(get_db),
):
    """Portable JSON export of all shop data (works on SQLite and PostgreSQL).

    Password hashes and device lock codes are deliberately excluded so the
    export is safe to archive and can be used for migration/audit purposes.
    """
    now = datetime.now(timezone.utc)
    table_models = {
        "users": (models.User, ("password_hash",)),
        "suppliers": (models.Supplier, ()),
        "parts": (models.Part, ()),
        "tempered_glasses": (models.TemperedGlass, ()),
        "repair_jobs": (models.RepairJob, ("lock_code",)),
        "job_parts": (models.JobPart, ()),
        "purchases": (models.Purchase, ()),
        "purchase_items": (models.PurchaseItem, ()),
        "rma_returns": (models.RMAReturn, ()),
        "stock_logs": (models.StockLog, ()),
    }
    tables = {}
    for name, (model, exclude) in table_models.items():
        rows = _export_table(db, model, exclude=exclude)
        tables[name] = {"count": len(rows), "rows": rows}
    payload = {
        "schema_version": 1,
        "app_version": app.version,
        "backend": DATABASE_BACKEND,
        "exported_at": now.isoformat(),
        "excluded_sensitive_fields": {
            "users": ["password_hash"],
            "repair_jobs": ["lock_code"],
        },
        "tables": tables,
    }
    filename = f"service_centre_export_{now.strftime('%Y%m%d_%H%M%S')}.json"
    return JSONResponse(
        content=payload,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------------------------------------------------------------------
# Auth endpoints
# ---------------------------------------------------------------------------
@app.post("/api/auth/register", response_model=schemas.UserOut)
def register(
    user_in: schemas.UserCreate,
    db: Session = Depends(get_db),
    current_user: models.User | None = Depends(auth.get_current_user_optional),
):
    user_count = db.query(models.User).count()

    if user_count > 0:
        if not current_user or current_user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only an admin can register new users",
            )

    existing = db.query(models.User).filter(
        models.User.username == user_in.username
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered",
        )

    db_user = models.User(
        username=user_in.username,
        password_hash=auth.get_password_hash(user_in.password),
        role=user_in.role,
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


@app.post("/api/auth/login", response_model=schemas.Token)
def login(
    login_in: schemas.LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    ip = rate_limit.client_ip(request)
    retry_after = rate_limit.check_login_allowed(ip, login_in.username)
    if retry_after > 0:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                "Too many failed login attempts. "
                f"Try again in {retry_after} seconds."
            ),
            headers={"Retry-After": str(retry_after)},
        )

    user = auth.authenticate_user(db, login_in.username, login_in.password)
    if not user:
        rate_limit.record_login_failure(ip, login_in.username)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )
    rate_limit.reset_login_failures(ip, login_in.username)
    access_token = auth.create_access_token(
        data={"sub": user.username, "role": user.role},
        password_hash=user.password_hash,
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": user.role,
    }


@app.post("/api/auth/change-password")
def change_password(
    payload: schemas.ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """Change the signed-in user's password; all existing sessions are revoked."""
    if not auth.verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )
    if auth.verify_password(payload.new_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from the current password",
        )
    current_user.password_hash = auth.get_password_hash(payload.new_password)
    db.commit()
    return {
        "status": "ok",
        "message": "Password changed. Please sign in again.",
    }


@app.get("/api/auth/me", response_model=schemas.UserOut)
def read_me(current_user: models.User = Depends(auth.get_current_user)):
    return current_user


# ---------------------------------------------------------------------------
# Health endpoint
# ---------------------------------------------------------------------------
@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {
            "status": "ok",
            "database": "connected",
            "backend": DATABASE_BACKEND,
            "version": app.version,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


# ---------------------------------------------------------------------------
# SPA fallback: serve index.html for all non-API routes
# ---------------------------------------------------------------------------
@app.get("/{full_path:path}")
async def spa_fallback(full_path: str):
    """Serve the React SPA for all non-API routes so React Router works on refresh."""
    # Let API routes be handled by their routers; this catch-all only catches
    # paths that did not match any /api/* route.
    if full_path.startswith("api"):
        raise HTTPException(status_code=404, detail="API endpoint not found")

    if not INDEX_HTML.exists():
        raise HTTPException(
            status_code=404,
            detail="Frontend not built. Run 'npm run build' in frontend/.",
        )
    return FileResponse(str(INDEX_HTML))
