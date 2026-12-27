"""Inventory router for parts management.

Endpoints:
    GET    /api/parts              List parts with search/filter + summary counts (X-Parts-* headers)
    GET    /api/parts/{part_id}    Single part detail + last 15 stock_logs
    POST   /api/parts              Admin: create part + opening stock log
    PUT    /api/parts/{part_id}    Admin: update metadata (no stock_qty overwrite)
    POST   /api/parts/{part_id}/adjust Admin+Tech: atomic stock adjustment + stock_log
    GET    /api/parts/sku/{sku}    Exact SKU lookup (barcode/QR)
"""

import os
from html import escape
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.responses import HTMLResponse
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_current_user, require_role
from ..database import get_db

router = APIRouter(prefix="/api/parts", tags=["parts"])
CURRENCY_SYMBOL = os.getenv("CURRENCY_SYMBOL") or "₹"


def _build_qr_svg(data: str) -> str:
    """Encode *data* as a real scannable QR code and return inline SVG markup."""
    from reportlab.graphics import renderSVG
    from reportlab.graphics.barcode import qr as qr_barcode
    from reportlab.graphics.shapes import Drawing

    widget = qr_barcode.QrCodeWidget(data)
    bounds = widget.getBounds()
    width = bounds[2] - bounds[0]
    height = bounds[3] - bounds[1]
    drawing = Drawing(
        width,
        height,
        transform=[1, 0, 0, 1, -bounds[0], -bounds[1]],
    )
    drawing.add(widget)
    svg = renderSVG.drawToString(drawing)
    start = svg.find("<svg")
    return svg[start:] if start != -1 else svg


def _apply_filters(query, db: Session, q: Optional[str], category: Optional[str],
                   low_stock: Optional[bool], out_of_stock: Optional[bool]):
    if q:
        search = f"%{q}%"
        query = query.filter(
            or_(
                models.Part.sku.ilike(search),
                models.Part.name.ilike(search),
                models.Part.brand.ilike(search),
                models.Part.compatible_models.ilike(search),
                models.Part.bin_location.ilike(search),
            )
        )
    if category:
        query = query.filter(models.Part.category == category)
    if low_stock:
        query = query.filter(models.Part.stock_qty <= models.Part.min_stock)
    if out_of_stock:
        query = query.filter(models.Part.stock_qty == 0)
    return query


@router.get("", response_model=list[schemas.PartOut])
def list_parts(
    response: Response,
    q: Optional[str] = None,
    category: Optional[str] = None,
    low_stock: Optional[bool] = None,
    out_of_stock: Optional[bool] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """List parts with instant search and filters.

    Response headers:
        X-Parts-Total            total matching rows
        X-Parts-Low-Stock-Count  rows where stock_qty <= min_stock
        X-Parts-Out-Of-Stock-Count rows where stock_qty == 0
    """
    base = db.query(models.Part)
    filtered = _apply_filters(base, db, q, category, low_stock, out_of_stock)

    total = filtered.count()
    low_stock_count = (
        filtered.filter(models.Part.stock_qty <= models.Part.min_stock).count()
    )
    out_of_stock_count = (
        filtered.filter(models.Part.stock_qty == 0).count()
    )

    response.headers["X-Parts-Total"] = str(total)
    response.headers["X-Parts-Low-Stock-Count"] = str(low_stock_count)
    response.headers["X-Parts-Out-Of-Stock-Count"] = str(out_of_stock_count)

    rows = filtered.all()

    if current_user.role == "technician":
        return [
            schemas.PartOut.model_validate(
                {**part.__dict__, "cost_price": None}
            )
            for part in rows
        ]

    return [schemas.PartOut.model_validate(part) for part in rows]


@router.get("/sku/{sku}", response_model=schemas.PartOut)
def get_part_by_sku(
    sku: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Exact SKU lookup for barcode/QR scanner input."""
    part = db.query(models.Part).filter(models.Part.sku == sku).first()
    if not part:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Part with SKU {sku} not found",
        )
    if current_user.role == "technician":
        return schemas.PartOut.model_validate(
            {**part.__dict__, "cost_price": None}
        )
    return schemas.PartOut.model_validate(part)


@router.get("/{part_id}", response_model=schemas.PartDetailOut)
def get_part_detail(
    part_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Single part details plus the last 15 stock_log entries."""
    part = db.query(models.Part).filter(models.Part.id == part_id).first()
    if not part:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Part id {part_id} not found",
        )

    logs = (
        db.query(models.StockLog)
        .filter(models.StockLog.part_id == part_id)
        .order_by(models.StockLog.created_at.desc())
        .limit(15)
        .all()
    )

    part_out = schemas.PartOut.model_validate(part)
    if current_user.role == "technician":
        part_out.cost_price = None

    return schemas.PartDetailOut(
        **part_out.model_dump(),
        stock_logs=[schemas.StockLogOut.model_validate(log) for log in logs],
    )


@router.post("", response_model=schemas.PartOut, status_code=status.HTTP_201_CREATED)
def create_part(
    part_in: schemas.PartCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    """Admin: create a new spare part.

    If stock_qty > 0, an opening stock_log entry (log_type='IN') is created.
    """
    existing = (
        db.query(models.Part).filter(models.Part.sku == part_in.sku).first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Part with this SKU already exists",
        )

    db_part = models.Part(**part_in.model_dump())
    db.add(db_part)
    db.flush()  # assign id before committing

    if part_in.stock_qty > 0:
        opening_log = models.StockLog(
            part_id=db_part.id,
            change_qty=part_in.stock_qty,
            log_type="IN",
            reference_id=None,
            note="Opening stock",
            user_id=current_user.id,
        )
        db.add(opening_log)

    db.commit()
    db.refresh(db_part)
    return db_part


@router.put("/{part_id}", response_model=schemas.PartOut)
def update_part(
    part_id: int,
    part_in: schemas.PartUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    """Admin: update part metadata. stock_qty cannot be overwritten here."""
    part = db.query(models.Part).filter(models.Part.id == part_id).first()
    if not part:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Part id {part_id} not found",
        )

    update_data = part_in.model_dump(exclude_unset=True)
    # Never allow stock_qty to be overwritten via this endpoint
    update_data.pop("stock_qty", None)

    for field, value in update_data.items():
        setattr(part, field, value)

    db.commit()
    db.refresh(part)
    return part


@router.post("/{part_id}/adjust", response_model=schemas.PartOut)
def adjust_stock(
    part_id: int,
    adjust_in: schemas.StockAdjustCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(
        require_role(["admin", "technician"])
    ),
):
    """Admin & Technician: atomic stock adjustment.

    Updates parts.stock_qty and inserts an immutable stock_log record.
    Prevents stock from going below 0 unless explicitly allowed.
    """
    part = (
        db.query(models.Part)
        .filter(models.Part.id == part_id)
        .with_for_update()
        .first()
    )
    if not part:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Part id {part_id} not found",
        )

    new_qty = part.stock_qty + adjust_in.change_qty
    if new_qty < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Adjustment would drive stock below 0 "
                f"(current={part.stock_qty}, change={adjust_in.change_qty})"
            ),
        )

    part.stock_qty = new_qty

    log_entry = models.StockLog(
        part_id=part.id,
        change_qty=adjust_in.change_qty,
        log_type=adjust_in.log_type,
        reference_id=None,
        note=adjust_in.note,
        user_id=current_user.id,
    )
    db.add(log_entry)

    db.commit()
    db.refresh(part)
    return part


@router.get("/{part_id}/logs", response_model=list[schemas.StockLogOut])
def get_part_stock_logs(
    part_id: int,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Stock log audit trail for a part (most recent first)."""
    part = db.query(models.Part).filter(models.Part.id == part_id).first()
    if not part:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Part id {part_id} not found",
        )

    logs = (
        db.query(models.StockLog)
        .filter(models.StockLog.part_id == part_id)
        .order_by(models.StockLog.created_at.desc())
        .limit(limit)
        .all()
    )
    return logs


@router.get("/{part_id}/label", response_class=HTMLResponse)
def get_part_label(
    part_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Printable QR sticker label (50mm x 25mm) for a spare part pouch.

    The QR code encodes the exact SKU string so scanning the sticker with the
    in-app scanner resolves GET /api/parts/sku/{sku} to this part.
    """
    part = db.query(models.Part).filter(models.Part.id == part_id).first()
    if not part:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Part id {part_id} not found",
        )

    qr_svg = _build_qr_svg(part.sku)

    sku = escape(part.sku or "")
    name = escape(part.name or "")
    grade = escape(part.quality_grade or "")
    bin_location = escape(part.bin_location or "")
    model_raw = part.compatible_models or ""
    model_snippet = escape(
        model_raw[:34] + ("…" if len(model_raw) > 34 else "")
    )
    sell_price = f"{float(part.sell_price):.2f}"

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Label {sku}</title>
<style>
  @page {{
    size: 50mm 25mm;
    margin: 0;
  }}
  * {{ box-sizing: border-box; }}
  html, body {{
    margin: 0;
    padding: 0;
  }}
  body {{
    width: 50mm;
    height: 25mm;
    font-family: 'Courier New', Courier, monospace;
    color: #000;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}
  .label {{
    width: 50mm;
    height: 25mm;
    padding: 1.2mm;
    border: 1px solid #000;
    display: flex;
    gap: 1.2mm;
    overflow: hidden;
    background: #fff;
  }}
  .left {{
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }}
  .name {{
    font-size: 7px;
    font-weight: bold;
    line-height: 1.15;
    max-height: 2.3em;
    overflow: hidden;
  }}
  .sku {{
    font-size: 8px;
    font-weight: bold;
    margin-top: 0.3mm;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }}
  .meta {{
    font-size: 6.5px;
    line-height: 1.2;
    margin-top: 0.3mm;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }}
  .price {{
    font-size: 10.5px;
    font-weight: bold;
    line-height: 1.1;
  }}
  .bin {{
    font-size: 7.5px;
    font-weight: bold;
    letter-spacing: 0.4px;
    background: #000;
    color: #fff;
    padding: 0.3mm 0.6mm;
    margin-top: 0.5mm;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }}
  .qr {{
    flex: 0 0 16.5mm;
    width: 16.5mm;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: #fff;
    padding: 0.3mm;
  }}
  .qr svg {{
    width: 15.5mm;
    height: 15.5mm;
    display: block;
  }}
  .qr-caption {{
    font-size: 5.5px;
    line-height: 1;
    margin-top: 0.2mm;
    letter-spacing: 0.2px;
    white-space: nowrap;
  }}
  @media print {{
    body {{ -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
  }}
</style>
</head>
<body>
<div class="label">
  <div class="left">
    <div>
      <div class="name">{name}</div>
      <div class="sku">{sku}</div>
      <div class="meta">{grade} · {model_snippet}</div>
    </div>
    <div>
      <div class="price">{escape(CURRENCY_SYMBOL)}{sell_price}</div>
      <div class="bin">{bin_location}</div>
    </div>
  </div>
  <div class="qr">
    {qr_svg}
    <div class="qr-caption">{sku}</div>
  </div>
</div>
<script>
  window.onload = function () {{ window.print(); }};
</script>
</body>
</html>"""

    return HTMLResponse(content=html)


@router.delete("/{part_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_part(
    part_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    """Admin: delete a part and all its stock logs."""
    part = db.query(models.Part).filter(models.Part.id == part_id).first()
    if not part:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Part id {part_id} not found",
        )
    # Delete dependent stock_logs first (part_id is NOT NULL)
    db.query(models.StockLog).filter(
        models.StockLog.part_id == part_id
    ).delete(synchronize_session=False)
    db.delete(part)
    db.commit()
    return None
