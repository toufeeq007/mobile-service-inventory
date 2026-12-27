"""Tempered Glass Box Finder router.

Endpoints:
    GET    /api/tempered-glass              List/search boxes (q = phone model)
    POST   /api/tempered-glass              Create a new box entry
    PUT    /api/tempered-glass/{box_id}     Update box details / stock / price
    PATCH  /api/tempered-glass/{box_id}/stock  Atomic +/- stock adjustment
    DELETE /api/tempered-glass/{box_id}     Admin only: remove a box entry
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, update
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_current_user, require_role
from ..database import get_db

router = APIRouter(prefix="/api/tempered-glass", tags=["tempered-glass"])

# Every model in ``compatible_models`` is stored with its full brand name
# (e.g. "Redmi 12 5G", "Realme 12 5G") so a search is a strict token match
# against each individual comma-separated model string. This prevents
# cross-brand / cross-model false positives such as "Redmi 12 5G" matching
# "Realme 12 5G" or "Infinix Hot 12 5G".


def _split_models(raw: Optional[str]) -> list[str]:
    """Split a comma-separated model list into trimmed, non-empty entries."""
    return [part.strip() for part in (raw or "").split(",") if part.strip()]


def _matched_models(compatible_models: Optional[str], tokens: list[str]) -> list[str]:
    """Return the exact model strings containing EVERY query token.

    A model entry matches only when every case-insensitive token appears inside
    that single model string. A box matches if at least one model entry does.
    """
    return [
        model
        for model in _split_models(compatible_models)
        if all(token in model.lower() for token in tokens)
    ]


def _normalise_box_no(value: str) -> str:
    return value.strip().upper()


def _clean_text(value: str, field_name: str, max_len: int) -> str:
    cleaned = " ".join(value.split())
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{field_name} cannot be empty",
        )
    if len(cleaned) > max_len:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{field_name} must be at most {max_len} characters",
        )
    return cleaned


def _clean_models(value: str) -> str:
    """Normalise a comma-separated model list: split, trim, drop blanks, rejoin."""
    models_list = [part.strip() for part in value.split(",")]
    cleaned = ", ".join(part for part in models_list if part)
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="compatible_models cannot be empty",
        )
    return cleaned


def _get_box_or_404(db: Session, box_id: int) -> models.TemperedGlass:
    box = db.get(models.TemperedGlass, box_id)
    if not box:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tempered glass box id {box_id} not found",
        )
    return box


def _ensure_unique_box_no(
    db: Session, box_no: str, exclude_id: Optional[int] = None
) -> None:
    query = db.query(models.TemperedGlass).filter(
        models.TemperedGlass.box_no == box_no
    )
    if exclude_id is not None:
        query = query.filter(models.TemperedGlass.id != exclude_id)
    if query.first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Box number {box_no} already exists",
        )


@router.get("", response_model=list[schemas.TemperedGlassOut])
def list_tempered_glasses(
    q: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """List all boxes, or search phone models with strict all-token matching.

    When ``q`` is supplied it is split into whitespace-separated tokens. Each
    box's ``compatible_models`` is split on commas and a box is returned only
    when at least one individual model string contains ALL query tokens
    (case-insensitive). Each returned box carries ``matched_models`` listing the
    exact model string(s) that matched so the UI highlights only true matches.
    """
    boxes = (
        db.query(models.TemperedGlass)
        .order_by(models.TemperedGlass.box_no.asc())
        .all()
    )
    tokens = [token for token in (q or "").strip().lower().split() if token]

    results: list[schemas.TemperedGlassOut] = []
    for box in boxes:
        matched = _matched_models(box.compatible_models, tokens) if tokens else []
        if tokens and not matched:
            continue
        results.append(
            schemas.TemperedGlassOut.model_validate(box).model_copy(
                update={"matched_models": matched}
            )
        )
    return results


@router.post(
    "",
    response_model=schemas.TemperedGlassOut,
    status_code=status.HTTP_201_CREATED,
)
def create_tempered_glass(
    payload: schemas.TemperedGlassCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Create a new tempered glass box entry."""
    box_no = _normalise_box_no(payload.box_no)
    if not box_no:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="box_no cannot be empty",
        )
    if len(box_no) > 20:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="box_no must be at most 20 characters",
        )
    _ensure_unique_box_no(db, box_no)

    if payload.stock_qty < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="stock_qty cannot be negative",
        )
    if payload.min_stock < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="min_stock cannot be negative",
        )
    if payload.sell_price < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="sell_price cannot be negative",
        )

    box = models.TemperedGlass(
        box_no=box_no,
        brand=_clean_text(payload.brand, "brand", 100),
        glass_type=_clean_text(payload.glass_type, "glass_type", 150),
        compatible_models=_clean_models(payload.compatible_models),
        stock_qty=payload.stock_qty,
        min_stock=payload.min_stock,
        sell_price=float(payload.sell_price),
    )
    db.add(box)
    db.commit()
    db.refresh(box)
    return box


@router.put("/{box_id}", response_model=schemas.TemperedGlassOut)
def update_tempered_glass(
    box_id: int,
    payload: schemas.TemperedGlassUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Update box details, stock, price or compatible models (partial update)."""
    box = _get_box_or_404(db, box_id)
    updates = payload.model_dump(exclude_unset=True)

    if "box_no" in updates and updates["box_no"] is not None:
        box_no = _normalise_box_no(updates["box_no"])
        if not box_no:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="box_no cannot be empty",
            )
        if len(box_no) > 20:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="box_no must be at most 20 characters",
            )
        _ensure_unique_box_no(db, box_no, exclude_id=box.id)
        box.box_no = box_no

    if updates.get("brand") is not None:
        box.brand = _clean_text(updates["brand"], "brand", 100)
    if updates.get("glass_type") is not None:
        box.glass_type = _clean_text(updates["glass_type"], "glass_type", 150)
    if updates.get("compatible_models") is not None:
        box.compatible_models = _clean_models(updates["compatible_models"])
    if updates.get("stock_qty") is not None:
        if updates["stock_qty"] < 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="stock_qty cannot be negative",
            )
        box.stock_qty = int(updates["stock_qty"])
    if updates.get("min_stock") is not None:
        if updates["min_stock"] < 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="min_stock cannot be negative",
            )
        box.min_stock = int(updates["min_stock"])
    if updates.get("sell_price") is not None:
        if updates["sell_price"] < 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="sell_price cannot be negative",
            )
        box.sell_price = float(updates["sell_price"])

    db.commit()
    db.refresh(box)
    return box


@router.patch("/{box_id}/stock", response_model=schemas.TemperedGlassOut)
def adjust_tempered_glass_stock(
    box_id: int,
    payload: schemas.TemperedGlassStockAdjust,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Atomically add/remove stock. Rejects adjustments that would go below 0."""
    box = _get_box_or_404(db, box_id)

    # Single conditional UPDATE so two simultaneous taps cannot both succeed
    # when only one piece is left.
    result = db.execute(
        update(models.TemperedGlass)
        .where(
            models.TemperedGlass.id == box_id,
            models.TemperedGlass.stock_qty + payload.delta >= 0,
        )
        .values(
            stock_qty=models.TemperedGlass.stock_qty + payload.delta,
            updated_at=func.now(),
        )
        .execution_options(synchronize_session=False)
    )
    if result.rowcount == 0:
        db.rollback()
        db.refresh(box)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Insufficient stock: cannot apply {payload.delta:+d} to "
                f"{box.box_no} (current stock {box.stock_qty})"
            ),
        )
    db.commit()
    db.expire_all()
    return _get_box_or_404(db, box_id)


@router.delete("/{box_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tempered_glass(
    box_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    """Delete a box entry (admin only)."""
    box = _get_box_or_404(db, box_id)
    db.delete(box)
    db.commit()
    return None
