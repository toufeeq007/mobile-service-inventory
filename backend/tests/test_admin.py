"""Admin system-info, data export and backup endpoint tests."""

from conftest import ADMIN_PASSWORD, ADMIN_USERNAME

from test_core import PART_PAYLOAD


def test_system_info_and_data_export(client, admin_headers, login_as):
    tech = client.post(
        "/api/users",
        headers=admin_headers,
        json={"username": "tech1", "password": "TechPass123", "role": "technician"},
    ).json()
    tech_headers = login_as("tech1", "TechPass123")

    info = client.get("/api/admin/system-info", headers=admin_headers)
    assert info.status_code == 200
    assert info.json() == {
        "version": "1.1.0",
        "backend": "sqlite",
        "sqlite_backup_available": True,
        "postgres_backup_managed_by_provider": False,
        "data_export_available": True,
    }
    assert client.get("/api/admin/system-info", headers=tech_headers).status_code == 403

    part = client.post("/api/parts", headers=admin_headers, json=PART_PAYLOAD)
    assert part.status_code == 201

    job = client.post(
        "/api/jobs",
        headers=tech_headers,
        json={
            "customer_name": "Export Customer",
            "customer_phone": "9000000000",
            "device_brand": "TestBrand",
            "device_model": "TestModel A",
            "imei_serial": "111222333444555",
            "lock_code": "7777",
            "issue_description": "Battery replacement",
            "device_condition": [],
            "labor_charge": "200.00",
            "total_bill": "200.00",
            "advance_paid": "0.00",
            "payment_mode": "cash",
            "assigned_tech_id": tech["id"],
        },
    )
    assert job.status_code == 201, job.text

    assert client.get("/api/admin/export", headers=tech_headers).status_code == 403

    export = client.get("/api/admin/export", headers=admin_headers)
    assert export.status_code == 200
    assert "attachment; filename=\"service_centre_export_" in export.headers["content-disposition"]
    payload = export.json()
    assert payload["schema_version"] == 1
    assert payload["app_version"] == "1.1.0"
    assert payload["backend"] == "sqlite"
    assert len(payload["tables"]) == 10

    tables = payload["tables"]
    assert tables["tempered_glasses"]["count"] == 21
    assert tables["parts"]["count"] == 1
    assert tables["repair_jobs"]["count"] == 1
    assert tables["users"]["count"] == 2

    for user_row in tables["users"]["rows"]:
        assert "password_hash" not in user_row
    for job_row in tables["repair_jobs"]["rows"]:
        assert "lock_code" not in job_row
        assert job_row["customer_name"] == "Export Customer"


def test_sqlite_backup_endpoints_admin_only(client, admin_headers, login_as):
    tech = client.post(
        "/api/users",
        headers=admin_headers,
        json={"username": "tech1", "password": "TechPass123", "role": "technician"},
    )
    assert tech.status_code == 201
    tech_headers = login_as("tech1", "TechPass123")

    assert client.get("/api/admin/backups", headers=tech_headers).status_code == 403
    assert client.post("/api/admin/backup", headers=tech_headers).status_code == 403

    backup = client.post("/api/admin/backup", headers=admin_headers)
    assert backup.status_code == 200, backup.text
    assert backup.json()["status"] == "ok"
    assert backup.json()["backup_file"].endswith(".db")

    listed = client.get("/api/admin/backups", headers=admin_headers)
    assert listed.status_code == 200
    assert any(
        b["filename"] == backup.json()["backup_file"]
        for b in listed.json()["backups"]
    )


def test_file_backup_endpoints_return_501_on_postgres(
    client, admin_headers, monkeypatch
):
    import app.main as main_module

    monkeypatch.setattr(main_module, "IS_SQLITE", False)

    for method, path in (
        ("post", "/api/admin/backup"),
        ("get", "/api/admin/backups"),
        ("get", "/api/admin/backups/latest"),
    ):
        response = getattr(client, method)(path, headers=admin_headers)
        assert response.status_code == 501, (method, path, response.text)
        assert "SQLite" in response.json()["detail"]

    info = client.get("/api/admin/system-info", headers=admin_headers)
    assert info.status_code == 200
    assert info.json()["sqlite_backup_available"] is False
    assert info.json()["postgres_backup_managed_by_provider"] is True

    # The portable JSON export still works on PostgreSQL.
    export = client.get("/api/admin/export", headers=admin_headers)
    assert export.status_code == 200
    assert export.json()["tables"]["tempered_glasses"]["count"] == 21
