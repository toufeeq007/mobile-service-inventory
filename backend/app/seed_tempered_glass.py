"""Idempotent seed script for the Tempered Glass Box Finder.

Upserts the 21 physical tempered glass boxes (keyed on ``box_no``) into the
configured database: ``backend/data/service_centre.db`` by default, or the
PostgreSQL database from ``DATABASE_URL``. Re-running updates brand, glass
type, compatible models and sell price without touching existing stock
quantities, min stock, or custom (manually added) box numbers.

Run from the ``backend/`` directory:

    python -m app.seed_tempered_glass
    # or: python app/seed_tempered_glass.py

(Also works from ``backend/app/`` with ``python seed_tempered_glass.py``.)
"""

import os
import re
import sys

try:
    from app.database import engine, SessionLocal, Base  # noqa: E402
    from app import models  # noqa: E402
except ImportError:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from database import engine, SessionLocal, Base  # noqa: E402
    import models  # noqa: E402

MIN_STOCK_DEFAULT = 2
OPENING_STOCK_DEFAULT = 0

# (box_no, brand, glass_type, sell_price, compatible_models)
TEMPERED_GLASS_BOXES = [
    (
        "TG-01",
        "Bali Y+ PRO",
        "OG ESD Anti-Static (Notch)",
        100,
        """
        Realme 5, Realme 5i, Realme 5S, Realme 6i, Realme 10 5G, Realme 10S,
        Realme 10T 5G, Realme C3, Realme C11, Realme C12, Realme C15, Realme C20,
        Realme C20A, Realme C21, Realme C21Y, Realme C25, Realme C25S,
        Realme C25Y, Realme C30, Realme C30S, Realme C31, Realme C33,
        Realme C35, Realme C3i, Realme Narzo 10, Realme Narzo 10A,
        Realme Narzo 20, Realme Narzo 20A, Realme Narzo 30A, Realme Narzo 50 5G,
        Realme Narzo 50A, Realme Narzo 50i, Realme V11, Realme V20, Realme V23,
        Oppo A1X, Oppo A2X, Oppo A11, Oppo A11X, Oppo A15, Oppo A15S, Oppo A16,
        Oppo A16E, Oppo A16K, Oppo A16S, Oppo A17, Oppo A17K, Oppo A18,
        Oppo A31, Oppo A35, Oppo A38, Oppo A5 2020, Oppo A53S 5G, Oppo A54S,
        Oppo A55 5G, Oppo A56 5G, Oppo A57 4G, Oppo A57 5G, Oppo A57E,
        Oppo A58 5G, Oppo A77 4G, Oppo A77 5G, Oppo A77S, Oppo A78 5G, Oppo A8,
        Oppo A9 2020, Oppo A97,
        Infinix Hot 8, Infinix Hot 10i, Infinix Hot 11, Infinix Hot 12 Pro,
        Infinix Hot 20i, Infinix Hot 30i, Infinix Smart 7,
        Infinix Smart 7 (India), Infinix Smart 7+, Infinix Smart 7 HD,
        Infinix Smart 6 HD,
        Itel S18, Itel A60,
        OnePlus Nord N300,
        Tecno Spark 10, Tecno Spark 10C, Tecno Spark Go 2023,
        Tecno Spark 9 Pro, Tecno Pop 7, Tecno Pop 7 Pro, Tecno Note 11,
        Tecno Note 12, Tecno Note 12 Pro, Tecno Note 11E, Tecno Smart 5,
        Tecno Smart 6, Tecno Hot 12i, Tecno Spark 4, Tecno Spark 4 Lite,
        Tecno 6 OG, Tecno 7, Tecno 7T, Tecno 8, Tecno 8T, Tecno 9,
        Vivo G2, Vivo Y01, Vivo Y02, Vivo Y02A, Vivo Y02S, Vivo Y02T, Vivo Y03,
        Vivo Y11S, Vivo Y11 4G 2023, Vivo Y12A, Vivo Y12G, Vivo Y12S,
        Vivo Y15A, Vivo Y15S, Vivo Y16, Vivo Y17S, Vivo Y18, Vivo Y18E,
        Vivo Y20, Vivo Y20A, Vivo Y20G, Vivo Y20i, Vivo Y20S, Vivo Y20S G,
        Vivo Y21, Vivo Y21A, Vivo Y21E, Vivo Y21S, Vivo Y21T, Vivo Y22,
        Vivo Y22S, Vivo Y27 2023, Vivo Y28 5G, Vivo Y28S, Vivo Y31, Vivo Y32T,
        Vivo Y33, Vivo Y33S, Vivo Y33T, Vivo Y35, Vivo Y35 5G, Vivo Y35+,
        Vivo Y36 (India), Vivo Y37, Vivo Y51 2020, Vivo Y51A, Vivo Y52 5G,
        Vivo Y52S, Vivo Y52T, Vivo Y53S, Vivo Y54S, Vivo Y55 5G, Vivo Y56,
        Vivo Y72 5G, Vivo Y72T, Vivo Y74S, Vivo Y75 5G, Vivo Y76 5G,
        Vivo Y76S, Vivo Y77, Vivo Y77E, Vivo Y77E T1, Vivo T1 5G, Vivo T1X,
        Vivo T1X 4G, Vivo T2X 5G, Vivo T3 Lite,
        iQOO Z3, iQOO Z6,
        Samsung A02, Samsung A02S, Samsung A03, Samsung A03S,
        Samsung A03 Core, Samsung A04, Samsung A04S, Samsung A04E,
        Samsung A04 Core, Samsung M04, Samsung F04, Samsung A12, Samsung A13,
        Samsung A13 5G, Samsung A23, Samsung A23 5G, Samsung A32 5G,
        Samsung F02S, Samsung F12, Samsung F13, Samsung F23, Samsung M02,
        Samsung M02S, Samsung M12, Samsung M13, Samsung M13 5G, Samsung M23,
        Samsung M32 5G, Samsung M33,
        Redmi A1, Redmi A1+, Redmi A2, Redmi A2+, Redmi 10 5G,
        Redmi 11 Prime, Redmi 11 Prime 5G, Redmi Note 11R,
        Poco C3, Poco C31, Poco M4, Poco M5, Poco C50, Poco C51,
        Honor X5, Honor X5+, Honor X5B, Honor X5B+, Honor X6A, Honor X6B,
        Honor X8 5G,
        Itel Vision 1 Pro, Itel Vision 3, Itel P55 5G, Itel A50C,
        Motorola E13, Motorola E22, Motorola E22i
        """,
    ),
    (
        "TG-02",
        "Bali Y+ Pro",
        "OG ESD Anti-Static (Notch)",
        100,
        "Samsung A16 4G, Samsung A16 5G, Samsung F16, Samsung M16, "
        "Samsung A26, Samsung A17",
    ),
    (
        "TG-03",
        "MEIBO HD++",
        "ESD Anti-Static Big Curved Edge",
        120,
        """
        Samsung A05, Samsung F05, Redmi 13C 4G, Redmi 13C 5G, Poco C65,
        Redmi 13R, Poco M6 5G, Samsung M05, Samsung A06, Samsung F06,
        Samsung M06, Samsung A07, Samsung F07E, Samsung M17E, Samsung F07,
        Samsung M07, Samsung A07S, Samsung A08, Samsung F08, Samsung M08
        """,
    ),
    (
        "TG-04",
        "Bali Y+ Pro",
        "OG ESD Anti-Static (Notch)",
        100,
        """
        Samsung A20, Samsung A30, Samsung A50, Samsung A30S, Samsung A50S,
        Samsung A40S, Samsung F41, Samsung M10S, Samsung M21, Samsung M21S,
        Samsung M30, Samsung M30S, Samsung M31
        """,
    ),
    (
        "TG-05",
        "MEIBO 6D+ / PRO-FLEXI HD+",
        "ESD Anti-Static Big Shinning Curve",
        120,
        """
        OnePlus Nord CE 3 Lite, OnePlus Nord N30, Oppo F23 5G, Vivo Y39,
        Vivo Y59, OnePlus Nord N30 SE, Realme C55, iQOO Z9X, iQOO Z10X,
        Oppo A98 5G, Oppo A1, Oppo K11X, Oppo A58 4G, Oppo A79 5G, Oppo A2,
        Oppo A5, Realme C67 4G, Realme C67 5G, Oppo A60, Vivo Y200T,
        Realme Narzo 60X, Realme Narzo N55, Realme 11X 5G, Realme 11 5G,
        Realme 12 5G, Realme V50, Realme V50S, Realme 12X 5G,
        Realme C63 5G, Realme V60, Realme V60S, Realme 12 Lite,
        Realme C65 4G, Realme C65 5G, Realme 13 5G, Realme V60 Pro,
        Realme Narzo 70X, Realme Narzo N65, Vivo Y37 Pro, Vivo Y200i,
        Vivo Y58, Oppo A3 Pro (India), Oppo A3X, Oppo K12X, Vivo Y28 4G,
        Oppo A80, Oppo A3 4G, Oppo A3 5G, Vivo Y19S, Realme C75, Vivo Y29,
        Realme 14X, Vivo Y200+, Vivo Y300i, Vivo T4X, Vivo Y300T,
        Realme C75X, Realme P3X, Realme Narzo 80X, Oppo A5X, Oppo A5i,
        Oppo A5 Pro, Realme C71, Realme C73, Oppo K13X, Vivo T3X 5G,
        Vivo Y38, Vivo Y19S Pro, Realme Narzo 80 Lite 5G, Realme P3 Lite,
        Vivo Y21D, Vivo Y31 5G, Vivo Y31 Pro 5G, Realme P4X,
        Realme P3 Lite 4G, Realme P3 Lite 5G, OnePlus Nord CE6 Lite,
        Motorola G37, Motorola G37 Power
        """,
    ),
    (
        "TG-06",
        "Bali Y+ Pro",
        "OG ESD Anti-Static",
        100,
        """
        Redmi 10, Redmi 10 2022, Redmi 10 Prime, Redmi Note 10T 5G,
        Redmi Note 10 5G, Redmi Note 11 4G, Realme Narzo 20 Pro,
        Realme Narzo 30, Realme Narzo 30 5G, Realme Narzo 30 Pro, Oppo Reno 2,
        Oppo Reno 8 Lite, Oppo Reno 11F, Poco M3 Pro 5G, Poco M5S, Poco F5
        """,
    ),
    (
        "TG-07",
        "Bali Y+ Pro",
        "OG ESD Anti-Static (Notch)",
        100,
        """
        Samsung A22, Samsung A31, Samsung A32, Samsung A33 5G, Samsung F22,
        Samsung M22, Samsung M32, Vivo T1 44W, Vivo T1 Pro, iQOO Z7,
        Vivo V21, Vivo V21 5G, Vivo V23E, Vivo V23E 5G, Vivo V25, Vivo V25E,
        Vivo Y55, Vivo Y100, Vivo T2 5G, Vivo T2 (India)
        """,
    ),
    (
        "TG-08",
        "Bali Y+ Pro",
        "OG ESD Anti-Static",
        120,
        "Nothing Phone 3A, Nothing 3A Pro",
    ),
    (
        "TG-09",
        "MEIBO PRO-FLEXI HD+",
        "ESD Anti-Static Big Shinning Curve",
        120,
        """
        OnePlus Nord 2 5G, OnePlus Nord CE 5G, OnePlus Nord 2T, Realme X7 Max,
        Oppo Reno 6, Realme GT 5G, Realme GT Master, Oppo Reno 5,
        Realme GT Neo, OnePlus Nord, OnePlus Nord 3T
        """,
    ),
    (
        "TG-10",
        "Bali Y+ Pro",
        "OG ESD Anti-Static",
        120,
        "Nothing CMF Phone 1 5G",
    ),
    (
        "TG-11",
        "MEIBO AG MATTE",
        "Anti-Static Matte Gaming (Left Punch-Hole)",
        150,
        """
        Samsung A53, Samsung A32, Samsung A33, Samsung A54 4G, Realme Q3S,
        Oppo A55 4G, Oppo A36, Oppo A76, Oppo A96 4G, Oppo K10, Oppo A53S,
        Realme 7i, Realme 8i, Realme 9i, Realme 9 Pro, Realme Narzo 50,
        Realme V25, Realme C17, Realme Q5, OnePlus Nord CE 2 Lite
        """,
    ),
    (
        "TG-12",
        "Bali Y+ PRO",
        "OG ESD Anti-Static",
        100,
        """
        Redmi 12 4G, Redmi 12 5G, Redmi 12R, Redmi Note 12R, Redmi 13 4G,
        Redmi 13 5G, Redmi 13X, Redmi 13R, Infinix Zero 8, Infinix Hot 50 4G,
        Tecno Spark 30 4G, Tecno Camon 18, Tecno Camon 18P, Tecno Camon 18T,
        Tecno Camon 19 Neo, Poco M6 4G, Poco M6 Pro 5G, Poco M6 Plus 5G
        """,
    ),
    (
        "TG-13",
        "i-FLEXI PRIVACY",
        "ESD Anti-Static Privacy",
        180,
        """
        Samsung A73 5G, Samsung M52 5G, Samsung M62, Samsung M53 5G,
        Samsung A71, Redmi Note 14 5G, Redmi Note 10 Pro,
        Redmi Note 10 Pro Max, Redmi Mi 11X, Redmi Mi 11X Pro, Vivo Y36 5G,
        Poco X4 Pro, Redmi Note 11T, Redmi Mi 11T, Redmi Mi 11T Pro,
        Vivo Y36 4G, Vivo Y200E, Redmi Note 11 Pro, Redmi Note 9 Pro, Poco X3,
        Poco F3, Poco X3 Pro, Redmi Mi 10i, Samsung M51,
        Redmi Note 9 Pro Max, Redmi Note 11 Pro+, iQOO Z5, Poco M4 Pro 5G,
        Poco M2 Pro, Redmi Note 11S 5G, Redmi Note 11T 5G,
        Redmi Note 12 Pro 4G, Realme 12+, Vivo T3 5G, Realme Narzo 70 Pro,
        Vivo V40 SE, Vivo Y77T 5G, Vivo Y27S, Vivo Y100i, Realme P1,
        Realme Narzo 70, Vivo Y100 4G, Vivo V30 SE, iQOO Z9, Vivo V30 Lite 4G,
        Realme 12 4G, Oppo Reno 12F 4G, Oppo Reno 12F 5G, Realme 13 4G,
        Oppo F27 5G, Vivo Y300, Poco M7 Pro 5G, Oppo K13
        """,
    ),
    (
        "TG-14",
        "Bali Y+ Pro",
        "OG ESD Anti-Static (Notch)",
        100,
        "Redmi 9 (India), Redmi 9A, Redmi 9C, Redmi 10A",
    ),
    (
        "TG-15",
        "RINBO PREMIUM 6D",
        "Edge to Edge 200CC 9H Glass (330 Glue)",
        120,
        "Motorola G67 Power, Motorola G57 Power, Motorola G35, Motorola G05, "
        "Motorola G15, Motorola E15",
    ),
    (
        "TG-16",
        "RINBO PREMIUM 6D",
        "Edge to Edge 200CC 9H Glass",
        120,
        "Oppo A6X, Realme C85, Realme 15X",
    ),
    (
        "TG-17",
        "Bali Y+ Pro",
        "OG ESD Anti-Static",
        100,
        "Vivo V15 Pro, Oppo Reno, Redmi K20, Redmi K20 Pro, Samsung S21 FE",
    ),
    (
        "TG-18",
        "Bali Y+ Pro",
        "OG ESD Anti-Static (Notch)",
        100,
        """
        Oppo F11, Oppo A9, Oppo A9X, Vivo U3, Vivo U20, Vivo Y19, Vivo Y5S,
        Realme X2 Pro, Redmi Note 8 Pro, Redmi 9 Power, Redmi 9T,
        Redmi Note 9 4G, OnePlus 7T
        """,
    ),
    (
        "TG-19",
        "Bali Y+ Pro",
        "OG ESD Anti-Static (Notch)",
        100,
        "Samsung A20S, Poco M2, Poco M3, Redmi 9",
    ),
    (
        "TG-20",
        "MEIBO PRO-FLEXI HD+",
        "ESD Anti-Static Big Shinning Curve (Punch-Hole)",
        120,
        """
        Redmi 12 4G, Redmi 12 5G, Redmi Note 12R, Redmi 13 4G, Redmi 13 5G,
        Poco M6 Pro 5G, Redmi Note 13R, Poco M6 4G, Poco M6 Plus, Redmi 13X
        """,
    ),
    (
        "TG-21",
        "MEIBO PRO-FLEXI HD+",
        "ESD Anti-Static Big Shinning Curve (Notch)",
        120,
        "Samsung A14 4G, Samsung A14 5G, Samsung M14, Samsung F14",
    ),
]


def _normalise_models(raw: str) -> str:
    """Collapse whitespace/newlines and rejoin as a clean comma-separated list."""
    collapsed = re.sub(r"\s+", " ", raw).strip()
    return ", ".join(
        part.strip() for part in collapsed.split(",") if part.strip()
    )


def seed_tempered_glass() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    inserted = 0
    updated = 0
    try:
        for box_no, brand, glass_type, sell_price, raw_models in TEMPERED_GLASS_BOXES:
            models_str = _normalise_models(raw_models)
            existing = (
                db.query(models.TemperedGlass)
                .filter(models.TemperedGlass.box_no == box_no)
                .first()
            )
            if existing:
                existing.brand = brand
                existing.glass_type = glass_type
                existing.compatible_models = models_str
                existing.sell_price = float(sell_price)
                existing.min_stock = existing.min_stock or MIN_STOCK_DEFAULT
                updated += 1
            else:
                db.add(
                    models.TemperedGlass(
                        box_no=box_no,
                        brand=brand,
                        glass_type=glass_type,
                        compatible_models=models_str,
                        stock_qty=OPENING_STOCK_DEFAULT,
                        min_stock=MIN_STOCK_DEFAULT,
                        sell_price=float(sell_price),
                    )
                )
                inserted += 1
        db.commit()
        total = db.query(models.TemperedGlass).count()
        print("Tempered glass boxes seeded successfully.")
        print(f"Inserted:  {inserted}")
        print(f"Updated:   {updated}")
        print(f"Total:     {total} boxes")
        print(
            "Database:  "
            + engine.url.render_as_string(hide_password=True)
        )
    finally:
        db.close()


if __name__ == "__main__":
    seed_tempered_glass()
