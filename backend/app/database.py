"""SQLAlchemy database configuration for the service centre app.

Switch databases with the ``DATABASE_URL`` environment variable:

* PostgreSQL (Supabase / Neon / Render Postgres)::

      DATABASE_URL=postgresql://user:password@host:5432/dbname?sslmode=require

* SQLite (default, local shop PC)::

      sqlite:///./data/service_centre.db

The default SQLite file is stored at ``backend/data/service_centre.db`` so
Docker / Render persistent disks can mount ``/app/data``. Relative SQLite
paths are resolved against the ``backend/`` directory, so the app behaves the
same whether it is launched from the project root or from ``backend/``.
"""

from __future__ import annotations

import os
import shutil
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import declarative_base, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_ROOT = BACKEND_DIR.parent
DATA_DIR = BACKEND_DIR / "data"

# Local .env files are optional. backend/.env wins over a root-level .env.
load_dotenv(BACKEND_DIR / ".env")
load_dotenv(PROJECT_ROOT / ".env")

DEFAULT_SQLITE_PATH = DATA_DIR / "service_centre.db"
LEGACY_SQLITE_PATH = BACKEND_DIR / "service_centre.db"
DEFAULT_SQLITE_URL = f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}"


def _migrate_legacy_sqlite() -> None:
    """Copy the old ``backend/service_centre.db`` into ``backend/data/`` once.

    This keeps live shop data intact for installations created before the
    database moved into the dedicated ``data/`` directory.
    """
    if DEFAULT_SQLITE_PATH.exists() or not LEGACY_SQLITE_PATH.exists():
        return
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    try:
        shutil.copy2(LEGACY_SQLITE_PATH, DEFAULT_SQLITE_PATH)
        for suffix in ("-wal", "-shm"):
            sidecar = LEGACY_SQLITE_PATH.with_name(LEGACY_SQLITE_PATH.name + suffix)
            if sidecar.exists():
                shutil.copy2(
                    sidecar,
                    DEFAULT_SQLITE_PATH.with_name(DEFAULT_SQLITE_PATH.name + suffix),
                )
        print(f"[database] Migrated legacy SQLite database to {DEFAULT_SQLITE_PATH}")
    except OSError as exc:  # pragma: no cover - filesystem edge case
        print(f"[database] Could not migrate legacy SQLite database: {exc}")


def _normalise_database_url(raw_url: str | None) -> str:
    """Normalise ``DATABASE_URL`` and make SQLite paths deterministic."""
    url = (raw_url or "").strip()

    if not url:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        _migrate_legacy_sqlite()
        return DEFAULT_SQLITE_URL

    # Render / Heroku sometimes provide the legacy postgres:// scheme.
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]

    parsed = make_url(url)
    if parsed.get_backend_name() == "sqlite":
        db_path = parsed.database
        if db_path and db_path != ":memory:" and not db_path.startswith("file:"):
            path = Path(db_path)
            if not path.is_absolute():
                # e.g. sqlite:///./data/service_centre.db -> backend/data/...
                path = (BACKEND_DIR / path).resolve()
            path.parent.mkdir(parents=True, exist_ok=True)
            parsed = parsed.set(database=path.as_posix())
            url = parsed.render_as_string(hide_password=False)

    return url


_raw_database_url = (os.getenv("DATABASE_URL") or "").strip()
if (
    not _raw_database_url
    and (os.getenv("RENDER") or "").strip().lower() in ("1", "true", "yes")
):
    print(
        "[database] WARNING: DATABASE_URL is not set on Render; falling back "
        "to ephemeral SQLite storage. Set DATABASE_URL to a PostgreSQL URL "
        "so shop data survives restarts and redeploys."
    )

DATABASE_URL = _normalise_database_url(_raw_database_url)
# Backwards-compatible alias for older imports/code.
SQLALCHEMY_DATABASE_URL = DATABASE_URL

_url = make_url(DATABASE_URL)
DATABASE_BACKEND = _url.get_backend_name()  # "sqlite" or "postgresql"
IS_SQLITE = DATABASE_BACKEND == "sqlite"

if IS_SQLITE and _url.database and _url.database != ":memory:":
    SQLITE_DB_PATH: Path | None = Path(_url.database)
else:
    SQLITE_DB_PATH = None

_engine_kwargs: dict = {"pool_pre_ping": True}
if IS_SQLITE:
    # SQLite connections are used across FastAPI's worker threads.
    _engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    # Managed Postgres (Neon/Supabase/Render) can drop idle connections.
    _engine_kwargs["pool_recycle"] = 300

engine = create_engine(DATABASE_URL, **_engine_kwargs)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """Yield a SQLAlchemy session and close it when the request ends."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
