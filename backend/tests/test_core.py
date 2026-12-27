"""Core shop workflow tests: tempered glass, parts, jobs, stock, receipts."""

PART_PAYLOAD = {
    "sku": "SCR-TEST-001",
    "name": "Test Screen",
    "category": "Display",
    "brand": "TestBrand",
    "compatible_models": "TestModel A",
    "quality_grade": "OEM",
    "cost_price": "100.00",
    "sell_price": "250.00",
    "stock_qty": 5,
    "min_stock": 1,
    "bin_location": "A1",
}


def _create_tech(client, admin_headers, username="tech1"):
    response = client.post(
        "/api/users",
        headers=admin_headers,
        json={"username": username, "password": "TechPass123", "role": "technician"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_tempered_glass_seed_search_and_stock(client, admin_headers):
    listing = client.get("/api/tempered-glass", headers=admin_headers)
    assert listing.status_code == 200
    boxes = listing.json()
    assert len(boxes) == 21
    assert {b["box_no"] for b in boxes} == {f"TG-{i:02d}" for i in range(1, 22)}
    assert all(b["stock_qty"] == 0 and b["min_stock"] == 2 for b in boxes)

    search = client.get("/api/tempered-glass", params={"q": "redmi 12 5g"}, headers=admin_headers)
    assert search.status_code == 200
    matches = search.json()
    assert {b["box_no"] for b in matches} == {"TG-12", "TG-20"}
    for box in matches:
        assert box["matched_models"] == ["Redmi 12 5G"]

    tg12 = next(b for b in boxes if b["box_no"] == "TG-12")
    plus_one = client.patch(
        f"/api/tempered-glass/{tg12['id']}/stock",
        headers=admin_headers,
        json={"delta": 1},
    )
    assert plus_one.status_code == 200
    assert plus_one.json()["stock_qty"] == 1

    below_zero = client.patch(
        f"/api/tempered-glass/{tg12['id']}/stock",
        headers=admin_headers,
        json={"delta": -2},
    )
    assert below_zero.status_code == 400


def test_job_workflow_stock_deduction_and_lock_code_cleanup(
    client, admin_headers, login_as
):
    tech = _create_tech(client, admin_headers)
    tech_headers = login_as("tech1", "TechPass123")

    part_response = client.post("/api/parts", headers=admin_headers, json=PART_PAYLOAD)
    assert part_response.status_code == 201, part_response.text
    part = part_response.json()

    job_response = client.post(
        "/api/jobs",
        headers=tech_headers,
        json={
            "customer_name": "Asha Customer",
            "customer_phone": "9876543210",
            "device_brand": "TestBrand",
            "device_model": "TestModel A",
            "imei_serial": "351234567890123",
            "lock_code": "8642",
            "issue_description": "Cracked display",
            "device_condition": ["Screen cracked"],
            "labor_charge": "150.00",
            "total_bill": "150.00",
            "advance_paid": "50.00",
            "payment_mode": "cash",
            "assigned_tech_id": tech["id"],
        },
    )
    assert job_response.status_code == 201, job_response.text
    job = job_response.json()
    assert job["lock_code"] == "8642"

    attach = client.post(
        f"/api/jobs/{job['id']}/parts",
        headers=tech_headers,
        json=[{"part_id": part["id"], "qty": 2}],
    )
    assert attach.status_code == 200, attach.text
    attached = attach.json()
    assert float(attached["total_bill"]) == 650.0
    assert attached["job_parts"][0]["unit_cost_price"] is None

    admin_view = client.get(f"/api/jobs/{job['id']}", headers=admin_headers)
    assert admin_view.status_code == 200
    assert float(admin_view.json()["job_parts"][0]["unit_cost_price"]) == 100.0

    receipt = client.get(
        f"/api/jobs/{job['id']}/receipt", params={"width": 58}, headers=tech_headers
    )
    assert receipt.status_code == 200
    assert "8642" not in receipt.text
    assert "Lock Code" not in receipt.text
    assert "650.00" in receipt.text
    assert "₹" in receipt.text

    ready = client.patch(
        f"/api/jobs/{job['id']}/status",
        headers=tech_headers,
        json={"status": "ready"},
    )
    assert ready.status_code == 200
    assert ready.json()["stock_deducted"] is True
    assert ready.json()["lock_code"] == "8642"

    part_after = client.get(f"/api/parts/{part['id']}", headers=admin_headers)
    assert part_after.status_code == 200
    assert part_after.json()["stock_qty"] == 3

    delivered = client.patch(
        f"/api/jobs/{job['id']}/status",
        headers=tech_headers,
        json={"status": "delivered"},
    )
    assert delivered.status_code == 200
    assert delivered.json()["lock_code"] is None
    assert delivered.json()["completed_at"] is not None

    # Editing a delivered job must not re-store a lock code either.
    resubmitted = client.put(
        f"/api/jobs/{job['id']}",
        headers=tech_headers,
        json={
            "customer_name": "Asha Customer",
            "customer_phone": "9876543210",
            "device_brand": "TestBrand",
            "device_model": "TestModel A",
            "imei_serial": "351234567890123",
            "lock_code": "9999",
            "issue_description": "Cracked display",
            "device_condition": ["Screen cracked"],
            "labor_charge": "150.00",
            "total_bill": "650.00",
            "advance_paid": "50.00",
            "payment_mode": "cash",
            "assigned_tech_id": tech["id"],
        },
    )
    assert resubmitted.status_code == 200
    assert resubmitted.json()["lock_code"] is None

    # Technicians cannot see part cost prices.
    tech_parts = client.get("/api/parts", headers=tech_headers)
    assert tech_parts.status_code == 200
    assert tech_parts.json()[0]["cost_price"] is None
