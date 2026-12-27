"""Automated daily SQLite backup utility.

Uses Python's built-in sqlite3.Connection.backup() API for consistent,
crash-safe backups even while the application is actively running.
Retains the last 30 daily backups and prunes older ones automatically.

The source database path follows the configured SQLite database (normally
``backend/data/service_centre.db``). PostgreSQL deployments are backed up by
the managed provider (Neon / Supabase / Render Postgres), so file backups are
only attempted for SQLite databases.
"""

import os
import sqlite3
from datetime import date, datetime
from pathlib import Path

try:
    from ..database import BACKEND_DIR, IS_SQLITE, SQLITE_DB_PATH
except ImportError:  # pragma: no cover - direct script execution fallback
    from database import BACKEND_DIR, IS_SQLITE, SQLITE_DB_PATH

_raw_backup_dir = (os.getenv("BACKUP_DIR") or "").strip()
if _raw_backup_dir:
    BACKUPS_DIR = Path(_raw_backup_dir).expanduser()
    if not BACKUPS_DIR.is_absolute():
        BACKUPS_DIR = (BACKEND_DIR / BACKUPS_DIR).resolve()
else:
    BACKUPS_DIR = BACKEND_DIR / "backups"

# Kept for backwards compatibility with code that imported DB_PATH.
DB_PATH = SQLITE_DB_PATH or (BACKEND_DIR / "data" / "service_centre.db")
MAX_BACKUPS = 30


def ensure_backup_dir() -> Path:
    """Create the backups directory if it does not exist."""
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    return BACKUPS_DIR


def today_backup_path() -> Path:
    """Return the path for today's dated backup file."""
    return BACKUPS_DIR / f"service_centre_{date.today().isoformat()}.db"


def backup_exists_today() -> bool:
    """Return True if a backup for today already exists."""
    return today_backup_path().exists()


def perform_backup() -> Path:
    """Create a consistent SQLite backup using Connection.backup().

    Returns the path to the created backup file. Raises RuntimeError if the
    source database does not exist or the configured database is not SQLite.
    """
    if not IS_SQLITE or SQLITE_DB_PATH is None:
        raise RuntimeError(
            "File backups are only available for SQLite databases. "
            "PostgreSQL backups are handled by your provider (Neon, Supabase, "
            "Render Postgres) or with pg_dump."
        )

    source_path = SQLITE_DB_PATH
    if not source_path.exists():
        raise RuntimeError(f"Source database not found: {source_path}")

    ensure_backup_dir()
    dest = today_backup_path()

    source = sqlite3.connect(str(source_path))
    try:
        dest_conn = sqlite3.connect(str(dest))
        try:
            source.backup(dest_conn)
        finally:
            dest_conn.close()
    finally:
        source.close()

    prune_old_backups()
    return dest


def ensure_daily_backup() -> Path | None:
    """Create today's backup if missing (SQLite only). Returns its path."""
    if not IS_SQLITE:
        return None
    if backup_exists_today():
        return today_backup_path()
    return perform_backup()


def prune_old_backups() -> int:
    """Keep the newest MAX_BACKUPS daily backups. Returns count deleted."""
    ensure_backup_dir()
    files = sorted(BACKUPS_DIR.glob("service_centre_*.db"), reverse=True)
    deleted = 0
    for old_file in files[MAX_BACKUPS:]:
        try:
            old_file.unlink()
            deleted += 1
        except OSError:
            pass
    return deleted


def list_backups() -> list:
    """Return a list of available backup files sorted newest first."""
    ensure_backup_dir()
    files = sorted(BACKUPS_DIR.glob("service_centre_*.db"), reverse=True)
    return [
        {
            "filename": f.name,
            "path": str(f),
            "size": f.stat().st_size,
            "created_at": datetime.fromtimestamp(f.stat().st_ctime).isoformat(),
        }
        for f in files
    ]


def get_latest_backup() -> Path | None:
    """Return the path to the most recent backup, or None if none exist."""
    ensure_backup_dir()
    files = sorted(BACKUPS_DIR.glob("service_centre_*.db"), reverse=True)
    return files[0] if files else None


if __name__ == "__main__":  # pragma: no cover - CLI entry point
    try:
        created = ensure_daily_backup()
        print(f"Backup ready: {created}" if created else "Nothing to back up.")
    except Exception as exc:
        print(f"Backup failed: {exc}")
