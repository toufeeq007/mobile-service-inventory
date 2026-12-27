"""FastAPI application for the Mobile Service Centre Inventory & Repair Job app.

Phases 1-5 endpoints:
    Auth:       POST /api/auth/register, POST /api/auth/login, GET /api/auth/me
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
    Admin:      POST /api/admin/backup, GET /api/admin/backups

SPA Fallback:   All non-/api/* routes return frontend/dist/index.html
Static:         /assets serves frontend/dist/assets
"""

from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path

from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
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
    version="1.0.0",
    lifespan=lifespan,
)

# CORS: allow local network access from any device on the LAN
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount the routers (API routes take precedence over SPA fallback)
app.include_router(parts_router.router)
app.include_router(jobs_router.router)
app.include_router(purchases_router.router)
app.include_router(rma_router.router)
app.include_router(reports_router.router)
app.include_router(receipts_router.router)
app.include_router(tempered_glass_router.router)

# Mount static assets for the built React frontend
if ASSETS_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")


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


@app.get("/api/admin/backups")
def admin_list_backups(
    current_user: models.User = Depends(auth.require_role(["admin"])),
):
    """List all available backups (admin only)."""
    return {"backups": list_backups()}


@app.get("/api/admin/backups/latest")
def admin_download_latest_backup(
    current_user: models.User = Depends(auth.require_role(["admin"])),
):
    """Download the most recent backup .db file (admin only)."""
    latest = get_latest_backup()
    if not latest:
        raise HTTPException(status_code=404, detail="No backups found")
    return FileResponse(
        path=str(latest),
        filename=latest.name,
        media_type="application/x-sqlite3",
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

    if user_in.role not in ("admin", "technician"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role must be 'admin' or 'technician'",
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
    db: Session = Depends(get_db),
):
    user = auth.authenticate_user(db, login_in.username, login_in.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )
    access_token = auth.create_access_token(
        data={"sub": user.username, "role": user.role}
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": user.role,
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
