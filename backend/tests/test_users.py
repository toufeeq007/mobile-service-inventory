"""Admin user-management endpoint tests."""


def _create_user(client, headers, username="tech1", password="TechPass123", role="technician"):
    response = client.post(
        "/api/users",
        headers=headers,
        json={"username": username, "password": password, "role": role},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_only_admin_can_manage_users(client, admin_headers, login_as):
    tech = _create_user(client, admin_headers)
    tech_headers = login_as(tech["username"], "TechPass123")

    assert client.get("/api/users", headers=tech_headers).status_code == 403
    assert (
        client.post(
            "/api/users",
            headers=tech_headers,
            json={"username": "tech2", "password": "TechPass123", "role": "technician"},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/users/{tech['id']}",
            headers=tech_headers,
            json={"role": "admin"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/users/{tech['id']}/reset-password",
            headers=tech_headers,
            json={"new_password": "OtherPass123"},
        ).status_code
        == 403
    )
    assert (
        client.delete(f"/api/users/{tech['id']}", headers=tech_headers).status_code == 403
    )


def test_admin_user_lifecycle(client, admin_headers, login_as):
    listing = client.get("/api/users", headers=admin_headers)
    assert listing.status_code == 200
    assert [u["username"] for u in listing.json()] == ["admin"]
    admin_id = listing.json()[0]["id"]

    tech = _create_user(client, admin_headers)
    duplicate = client.post(
        "/api/users",
        headers=admin_headers,
        json={"username": "tech1", "password": "TechPass123", "role": "technician"},
    )
    assert duplicate.status_code == 400

    weak = client.post(
        "/api/users",
        headers=admin_headers,
        json={"username": "tech2", "password": "password", "role": "technician"},
    )
    assert weak.status_code == 422

    tech_headers = login_as("tech1", "TechPass123")

    # Promote then demote the technician.
    promoted = client.patch(
        f"/api/users/{tech['id']}",
        headers=admin_headers,
        json={"role": "admin"},
    )
    assert promoted.status_code == 200
    assert promoted.json()["role"] == "admin"

    demoted = client.patch(
        f"/api/users/{tech['id']}",
        headers=admin_headers,
        json={"role": "technician"},
    )
    assert demoted.status_code == 200
    assert demoted.json()["role"] == "technician"

    # Last admin cannot be demoted or deleted; self-delete is blocked.
    last_admin = client.patch(
        f"/api/users/{admin_id}",
        headers=admin_headers,
        json={"role": "technician"},
    )
    assert last_admin.status_code == 400
    assert "last admin" in last_admin.json()["detail"].lower()
    self_delete = client.delete(f"/api/users/{admin_id}", headers=admin_headers)
    assert self_delete.status_code == 400

    # Password reset revokes the technician's existing token.
    weak_reset = client.post(
        f"/api/users/{tech['id']}/reset-password",
        headers=admin_headers,
        json={"new_password": "weak"},
    )
    assert weak_reset.status_code == 422

    reset = client.post(
        f"/api/users/{tech['id']}/reset-password",
        headers=admin_headers,
        json={"new_password": "ResetTechPass123"},
    )
    assert reset.status_code == 200
    assert client.get("/api/auth/me", headers=tech_headers).status_code == 401
    login_as("tech1", "ResetTechPass123")

    # A second admin can be created and deleted when they have no history.
    admin2 = _create_user(
        client, admin_headers, username="admin2", password="AdminTwo123", role="admin"
    )
    login_as("admin2", "AdminTwo123")
    deleted = client.delete(f"/api/users/{admin2['id']}", headers=admin_headers)
    assert deleted.status_code == 204
    assert (
        client.post(
            "/api/auth/login",
            json={"username": "admin2", "password": "AdminTwo123"},
        ).status_code
        == 401
    )


def test_delete_user_with_assigned_job_is_blocked(client, admin_headers, login_as):
    tech = _create_user(client, admin_headers)
    tech_headers = login_as("tech1", "TechPass123")

    job = client.post(
        "/api/jobs",
        headers=tech_headers,
        json={
            "customer_name": "Test Customer",
            "customer_phone": "9999999999",
            "device_brand": "TestBrand",
            "device_model": "TestModel",
            "imei_serial": "123456789012345",
            "lock_code": "4321",
            "issue_description": "Screen replacement",
            "device_condition": [],
            "labor_charge": "100.00",
            "total_bill": "100.00",
            "advance_paid": "0.00",
            "payment_mode": "cash",
            "assigned_tech_id": tech["id"],
        },
    )
    assert job.status_code == 201, job.text

    blocked = client.delete(f"/api/users/{tech['id']}", headers=admin_headers)
    assert blocked.status_code == 409
    assert "recorded shop activity" in blocked.json()["detail"]
