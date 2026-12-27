"""Standalone seed script.

Populates the SQLite database with realistic sample data:
  - 1 admin user  (admin  / admin123)
  - 1 technician  (tech1  / tech123)
  - 3 suppliers   with warranty policies
  - 15 spare parts across 5 categories with INR pricing and bin locations

Run from the `backend/` directory:

    python app/seed.py

(Also works from `backend/app/` with `python seed.py`.)
"""

import os
import sys
from decimal import Decimal

# Support both `python app/seed.py` (from backend/) and
# `python seed.py` (from backend/app/).
try:
    from app.database import engine, SessionLocal, Base  # noqa: E402
    from app import models  # noqa: E402
    from app.auth import get_password_hash  # noqa: E402
except ImportError:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from database import engine, SessionLocal, Base  # noqa: E402
    import models  # noqa: E402
    from auth import get_password_hash  # noqa: E402


def seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # Clear existing data in FK-safe order so the script is re-runnable
        db.query(models.StockLog).delete()
        db.query(models.JobPart).delete()
        db.query(models.RMAReturn).delete()
        db.query(models.Purchase).delete()
        db.query(models.RepairJob).delete()
        db.query(models.Part).delete()
        db.query(models.Supplier).delete()
        db.query(models.User).delete()
        db.commit()

        # ---- Users ----
        admin = models.User(
            username="admin",
            password_hash=get_password_hash("admin123"),
            role="admin",
        )
        tech1 = models.User(
            username="tech1",
            password_hash=get_password_hash("tech123"),
            role="technician",
        )
        db.add_all([admin, tech1])
        db.commit()

        # ---- Suppliers ----
        suppliers = [
            models.Supplier(
                name="Mobile Spares India",
                phone="+91-98765-43210",
                warranty_policy="30 days testing warranty on all parts",
            ),
            models.Supplier(
                name="TechWave Distributors",
                phone="+91-91234-56789",
                warranty_policy="6 months replacement warranty, no refunds",
            ),
            models.Supplier(
                name="Genuine Parts Co.",
                phone="+91-99887-76655",
                warranty_policy="1 year OEM warranty, direct manufacturer support",
            ),
        ]
        db.add_all(suppliers)
        db.commit()

        # ---- Parts (15 items across 5 categories) ----
        parts = [
            # Displays
            models.Part(
                sku="DSP-IP13-001",
                name="iPhone 13 Display Assembly",
                category="Displays",
                brand="Apple",
                compatible_models="iPhone 13, iPhone 13 mini",
                quality_grade="OLED",
                cost_price=Decimal("8500.00"),
                sell_price=Decimal("12000.00"),
                stock_qty=10,
                min_stock=2,
                bin_location="A-01",
            ),
            models.Part(
                sku="DSP-S23-002",
                name="Samsung Galaxy S23 Display",
                category="Displays",
                brand="Samsung",
                compatible_models="Galaxy S23, Galaxy S23+",
                quality_grade="Incell",
                cost_price=Decimal("6500.00"),
                sell_price=Decimal("9500.00"),
                stock_qty=8,
                min_stock=2,
                bin_location="A-02",
            ),
            models.Part(
                sku="DSP-P7-003",
                name="Google Pixel 7 Display",
                category="Displays",
                brand="Google",
                compatible_models="Pixel 7, Pixel 7 Pro",
                quality_grade="OLED",
                cost_price=Decimal("7000.00"),
                sell_price=Decimal("10500.00"),
                stock_qty=6,
                min_stock=2,
                bin_location="A-03",
            ),
            # Batteries
            models.Part(
                sku="BAT-U-004",
                name="Universal 4000mAh Battery",
                category="Batteries",
                brand="Generic",
                compatible_models="Multiple models",
                quality_grade="Service Pack",
                cost_price=Decimal("400.00"),
                sell_price=Decimal("700.00"),
                stock_qty=25,
                min_stock=5,
                bin_location="B-01",
            ),
            models.Part(
                sku="BAT-IP14-005",
                name="iPhone 14 Battery",
                category="Batteries",
                brand="Apple",
                compatible_models="iPhone 14",
                quality_grade="OG",
                cost_price=Decimal("1200.00"),
                sell_price=Decimal("1800.00"),
                stock_qty=12,
                min_stock=3,
                bin_location="B-02",
            ),
            models.Part(
                sku="BAT-S22-006",
                name="Galaxy S22 Battery",
                category="Batteries",
                brand="Samsung",
                compatible_models="Galaxy S22",
                quality_grade="Service Pack",
                cost_price=Decimal("900.00"),
                sell_price=Decimal("1400.00"),
                stock_qty=10,
                min_stock=3,
                bin_location="B-03",
            ),
            # Sub-boards
            models.Part(
                sku="SB-IP12-007",
                name="iPhone 12 Logic Board",
                category="Sub-boards",
                brand="Apple",
                compatible_models="iPhone 12",
                quality_grade="Service Pack",
                cost_price=Decimal("15000.00"),
                sell_price=Decimal("22000.00"),
                stock_qty=4,
                min_stock=1,
                bin_location="C-01",
            ),
            models.Part(
                sku="SB-S21-008",
                name="Galaxy S21 Motherboard",
                category="Sub-boards",
                brand="Samsung",
                compatible_models="Galaxy S21",
                quality_grade="OG",
                cost_price=Decimal("13000.00"),
                sell_price=Decimal("19000.00"),
                stock_qty=3,
                min_stock=1,
                bin_location="C-02",
            ),
            # Flex Cables
            models.Part(
                sku="FX-IP-009",
                name="iPhone Charging Flex Cable",
                category="Flex Cables",
                brand="Apple",
                compatible_models="iPhone 11, iPhone 12, iPhone 13",
                quality_grade="Service Pack",
                cost_price=Decimal("300.00"),
                sell_price=Decimal("550.00"),
                stock_qty=30,
                min_stock=10,
                bin_location="D-01",
            ),
            models.Part(
                sku="FX-USB-010",
                name="USB-C Flex Cable",
                category="Flex Cables",
                brand="Generic",
                compatible_models="Multiple Android models",
                quality_grade="Service Pack",
                cost_price=Decimal("250.00"),
                sell_price=Decimal("450.00"),
                stock_qty=40,
                min_stock=10,
                bin_location="D-02",
            ),
            # Accessories
            models.Part(
                sku="ACC-CASE-011",
                name="iPhone 14 Back Cover",
                category="Accessories",
                brand="Apple",
                compatible_models="iPhone 14",
                quality_grade="Service Pack",
                cost_price=Decimal("150.00"),
                sell_price=Decimal("350.00"),
                stock_qty=50,
                min_stock=15,
                bin_location="E-01",
            ),
            models.Part(
                sku="ACC-SCR-012",
                name="Tempered Glass Screen Protector",
                category="Accessories",
                brand="Generic",
                compatible_models="Universal",
                quality_grade="Service Pack",
                cost_price=Decimal("80.00"),
                sell_price=Decimal("200.00"),
                stock_qty=100,
                min_stock=20,
                bin_location="E-02",
            ),
            models.Part(
                sku="ACC-CHRG-013",
                name="20W USB-C Charger",
                category="Accessories",
                brand="Generic",
                compatible_models="Universal",
                quality_grade="Service Pack",
                cost_price=Decimal("350.00"),
                sell_price=Decimal("600.00"),
                stock_qty=20,
                min_stock=5,
                bin_location="E-03",
            ),
            models.Part(
                sku="ACC-EARP-014",
                name="Wired Earphones",
                category="Accessories",
                brand="Generic",
                compatible_models="Universal",
                quality_grade="Service Pack",
                cost_price=Decimal("200.00"),
                sell_price=Decimal("400.00"),
                stock_qty=15,
                min_stock=5,
                bin_location="E-04",
            ),
            models.Part(
                sku="ACC-PWR-015",
                name="Power Bank 10000mAh",
                category="Accessories",
                brand="Generic",
                compatible_models="Universal",
                quality_grade="OG",
                cost_price=Decimal("800.00"),
                sell_price=Decimal("1400.00"),
                stock_qty=8,
                min_stock=3,
                bin_location="E-05",
            ),
        ]
        db.add_all(parts)
        db.commit()

        print("Seed data created successfully.")
        print("Users:      admin/admin123 (admin), tech1/tech123 (technician)")
        print(f"Suppliers:  {len(suppliers)}")
        print(f"Parts:      {len(parts)}")
        print(
            "Database:   "
            + engine.url.render_as_string(hide_password=True)
        )

    finally:
        db.close()


if __name__ == "__main__":
    seed()
