"""Auth, password policy, token revocation and login rate-limit tests."""

from conftest import ADMIN_PASSWORD, ADMIN_USERNAME


def test_health_reports_backend_and_version(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"
    assert data["backend"] == "sqlite"
    assert data["version"] == "1.1.0"


def test_login_and_me(client, login_as):
    headers = login_as(ADMIN_USERNAME, ADMIN_PASSWORD)
    response = client.get("/api/auth/me", headers=headers)
    assert response.status_code == 200
    assert response.json()["username"] == "admin"
    assert response.json()["role"] == "admin"


def test_login_rejects_wrong_password(client):
    response = client.post(
        "/api/auth/login",
        json={"username": ADMIN_USERNAME, "password": "WrongPass123"},
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect username or password"


def test_login_rate_limit_after_five_failures(client):
    for attempt in range(5):
        response = client.post(
            "/api/auth/login",
            json={"username": ADMIN_USERNAME, "password": f"WrongPass{attempt}1"},
        )
        assert response.status_code == 401

    blocked = client.post(
        "/api/auth/login",
        json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD},
    )
    assert blocked.status_code == 429
    assert "Too many failed login attempts" in blocked.json()["detail"]
    assert int(blocked.headers["Retry-After"]) > 0


def test_successful_login_resets_failure_counter(client):
    for attempt in range(4):
        assert (
            client.post(
                "/api/auth/login",
                json={"username": ADMIN_USERNAME, "password": f"BadPass{attempt}1"},
            ).status_code
            == 401
        )
    assert (
        client.post(
            "/api/auth/login",
            json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD},
        ).status_code
        == 200
    )
    # Counter was reset, so four more failures are still allowed.
    for attempt in range(4):
        assert (
            client.post(
                "/api/auth/login",
                json={"username": ADMIN_USERNAME, "password": f"BadPass{attempt}1"},
            ).status_code
            == 401
        )
    assert (
        client.post(
            "/api/auth/login",
            json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD},
        ).status_code
        == 200
    )


def test_change_password_revokes_existing_tokens(client, login_as):
    old_headers = login_as(ADMIN_USERNAME, ADMIN_PASSWORD)

    wrong_current = client.post(
        "/api/auth/change-password",
        headers=old_headers,
        json={"current_password": "NotMyPassword1", "new_password": "NewAdminPass123"},
    )
    assert wrong_current.status_code == 400

    weak_new = client.post(
        "/api/auth/change-password",
        headers=old_headers,
        json={"current_password": ADMIN_PASSWORD, "new_password": "weakpassword"},
    )
    assert weak_new.status_code == 422

    changed = client.post(
        "/api/auth/change-password",
        headers=old_headers,
        json={"current_password": ADMIN_PASSWORD, "new_password": "NewAdminPass123"},
    )
    assert changed.status_code == 200
    assert changed.json()["status"] == "ok"

    # Old token and old password must no longer work.
    assert client.get("/api/auth/me", headers=old_headers).status_code == 401
    assert (
        client.post(
            "/api/auth/login",
            json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD},
        ).status_code
        == 401
    )

    new_headers = login_as(ADMIN_USERNAME, "NewAdminPass123")
    me = client.get("/api/auth/me", headers=new_headers)
    assert me.status_code == 200
    assert me.json()["username"] == "admin"


def test_register_is_admin_only_and_enforces_password_policy(client, admin_headers):
    payload = {"username": "tech1", "password": "TechPass123", "role": "technician"}

    assert client.post("/api/auth/register", json=payload).status_code == 403

    weak = client.post(
        "/api/auth/register",
        headers=admin_headers,
        json={"username": "tech2", "password": "password", "role": "technician"},
    )
    assert weak.status_code == 422

    good = client.post("/api/auth/register", headers=admin_headers, json=payload)
    assert good.status_code == 200
    assert good.json()["username"] == "tech1"
    assert good.json()["role"] == "technician"

    duplicate = client.post("/api/auth/register", headers=admin_headers, json=payload)
    assert duplicate.status_code == 400

    bad_role = client.post(
        "/api/auth/register",
        headers=admin_headers,
        json={"username": "tech3", "password": "TechPass123", "role": "owner"},
    )
    assert bad_role.status_code == 422


def test_cors_only_allows_configured_origins(client):
    blocked = client.options(
        "/api/health",
        headers={
            "Origin": "https://evil.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert blocked.headers.get("access-control-allow-origin") != "https://evil.example"

    allowed = client.options(
        "/api/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert allowed.headers.get("access-control-allow-credentials") is None
