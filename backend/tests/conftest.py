"""Pytest fixtures for the FastAPI backend.

The test database, backup directory, JWT secret and admin credentials are set
before importing any application module so the real ``.env`` is never touched.
"""

import os
import sys
import tempfile
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

_TEST_DIR = Path(tempfile.mkdtemp(prefix="service_centre_tests_"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_TEST_DIR / 'test.db').as_posix()}"
os.environ["BACKUP_DIR"] = str(_TEST_DIR / "backups")
os.environ["JWT_SECRET_KEY"] = "test-secret-key-not-for-production"
os.environ["ACCESS_TOKEN_EXPIRE_MINUTES"] = "60"
os.environ["ADMIN_USERNAME"] = "admin"
os.environ["ADMIN_PASSWORD"] = "AdminPass123"

ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "AdminPass123"


@pytest.fixture(autouse=True)
def fresh_database():
    """Recreate all tables, seed the 21 boxes and one admin before each test."""
    from app import models
    from app.auth import get_password_hash
    from app.database import Base, SessionLocal, engine
    from app.rate_limit import reset_login_rate_limiter
    from app.seed_tempered_glass import seed_tempered_glass

    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    seed_tempered_glass()

    db = SessionLocal()
    try:
        db.add(
            models.User(
                username=ADMIN_USERNAME,
                password_hash=get_password_hash(ADMIN_PASSWORD),
                role="admin",
            )
        )
        db.commit()
    finally:
        db.close()

    reset_login_rate_limiter()
    yield


@pytest.fixture
def client():
    from fastapi.testclient import TestClient
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def login_as(client):
    def _login(username: str, password: str) -> dict:
        response = client.post(
            "/api/auth/login", json={"username": username, "password": password}
        )
        assert response.status_code == 200, response.text
        token = response.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    return _login


@pytest.fixture
def admin_headers(login_as):
    return login_as(ADMIN_USERNAME, ADMIN_PASSWORD)
