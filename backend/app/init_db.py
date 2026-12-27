"""Idempotent database bootstrap for local and production deployments.

Run from the ``backend/`` directory (or via Docker ``start.sh``)::

    python -m app.init_db

What it does:
1. Creates all SQLAlchemy tables (``create_all`` is idempotent).
2. Ensures the 21 tempered glass boxes exist via ``seed_tempered_glass`` —
   existing stock quantities, min stock and custom box numbers are preserved.
3. Creates the first admin user from ``ADMIN_USERNAME`` / ``ADMIN_PASSWORD``
   only when the users table is completely empty (never resets passwords on
   restart).
"""

import os
import sys

try:
    from app.database import Base, SessionLocal, engine
    from app import models
    from app.auth import get_password_hash
    from app.seed_tempered_glass import seed_tempered_glass
except ImportError:  # Allow `python app/init_db.py` from backend/
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from database import Base, SessionLocal, engine  # type: ignore
    import models  # type: ignore
    from auth import get_password_hash  # type: ignore
    from seed_tempered_glass import seed_tempered_glass  # type: ignore


def bootstrap_admin() -> None:
    """Create the initial admin on an empty users table if env vars are set."""
    username = (os.getenv("ADMIN_USERNAME") or "").strip()
    password = os.getenv("ADMIN_PASSWORD") or ""

    db = SessionLocal()
    try:
        if db.query(models.User).count() > 0:
            return
        if not username or not password:
            print(
                "[init_db] No users found. Set ADMIN_USERNAME and "
                "ADMIN_PASSWORD to create the first admin automatically."
            )
            return
        db.add(
            models.User(
                username=username,
                password_hash=get_password_hash(password),
                role="admin",
            )
        )
        db.commit()
        print(f"[init_db] Created initial admin user '{username}'.")
    finally:
        db.close()


def init_db() -> None:
    """Create tables, ensure default boxes and bootstrap the first admin."""
    Base.metadata.create_all(bind=engine)
    seed_tempered_glass()
    bootstrap_admin()


if __name__ == "__main__":
    init_db()
