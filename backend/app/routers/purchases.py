"""Purchases router.

Endpoints:
    Suppliers:
        GET    /api/purchases/suppliers   List all suppliers
        POST   /api/purchases/suppliers   Admin: create supplier
    Purchases:
        GET    /api/purchases             List purchase invoices (newest first)
        POST   /api/purchases             Admin: create purchase (atomic stock IN)
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from .. import models, schemas
from ..auth import get_current_user, require_role
from ..database import get_db

router = APIRouter(prefix="/api/purchases", tags=["purchases"])


# ---------------------------------------------------------------------------
# Suppliers
# ---------------------------------------------------------------------------
@router.get("/suppliers", response_model=list[schemas.SupplierOut])
def list_suppliers(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return db.query(models.Supplier).order_by(models.Supplier.name).all()


@router.post("/suppliers", response_model=schemas.SupplierOut, status_code=status.HTTP_201_CREATED)
def create_supplier(
    supplier_in: schemas.SupplierCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    supplier = models.Supplier(**supplier_in.model_dump())
    db.add(supplier)
    db.commit()
    db.refresh(supplier)
    return supplier


# ---------------------------------------------------------------------------
# Purchases
# ---------------------------------------------------------------------------
@router.get("", response_model=list[schemas.PurchaseOut])
def list_purchases(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    purchases = (
        db.query(models.Purchase)
        .options(
            joinedload(models.Purchase.supplier),
            joinedload(models.Purchase.items).joinedload(models.PurchaseItem.part),
        )
        .order_by(models.Purchase.created_at.desc())
        .all()
    )
    return [
        schemas.PurchaseOut(
            id=p.id,
            supplier_id=p.supplier_id,
            invoice_no=p.invoice_no,
            total_amount=p.total_amount,
            warranty_days=p.warranty_days,
            created_at=p.created_at,
            supplier_name=p.supplier.name if p.supplier else None,
            items=[
                schemas.PurchaseItemOut(
                    id=item.id,
                    part_id=item.part_id,
                    qty=item.qty,
                    unit_cost_price=item.unit_cost_price,
                    part_name=item.part.name if item.part else None,
                    part_sku=item.part.sku if item.part else None,
                )
                for item in p.items
            ],
        )
        for p in purchases
    ]


@router.post("", response_model=schemas.PurchaseOut, status_code=status.HTTP_201_CREATED)
def create_purchase(
    purchase_in: schemas.PurchaseCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    """Create a purchase invoice with atomic stock increment.

    For each item:
      - parts.stock_qty += qty
      - parts.cost_price = unit_cost_price (latest cost)
      - stock_logs entry: log_type='IN', change_qty=+qty
    """
    # Verify supplier exists
    supplier = (
        db.query(models.Supplier)
        .filter(models.Supplier.id == purchase_in.supplier_id)
        .first()
    )
    if not supplier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Supplier id {purchase_in.supplier_id} not found",
        )

    # Verify all parts exist
    total_amount = 0
    for item in purchase_in.items:
        part = db.query(models.Part).filter(models.Part.id == item.part_id).first()
        if not part:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Part id {item.part_id} not found",
            )
        total_amount += item.unit_cost_price * item.qty

    db_purchase = models.Purchase(
        supplier_id=purchase_in.supplier_id,
        invoice_no=purchase_in.invoice_no,
        total_amount=total_amount,
        warranty_days=purchase_in.warranty_days,
    )
    db.add(db_purchase)
    db.flush()  # assign id

    for item in purchase_in.items:
        part = db.query(models.Part).filter(models.Part.id == item.part_id).first()
        part.stock_qty += item.qty
        part.cost_price = item.unit_cost_price

        purchase_item = models.PurchaseItem(
            purchase_id=db_purchase.id,
            part_id=item.part_id,
            qty=item.qty,
            unit_cost_price=item.unit_cost_price,
        )
        db.add(purchase_item)

        log_entry = models.StockLog(
            part_id=item.part_id,
            change_qty=item.qty,
            log_type="IN",
            reference_id=None,
            note=f"Purchase invoice {purchase_in.invoice_no}",
            user_id=current_user.id,
        )
        db.add(log_entry)

    db.commit()
    db.refresh(db_purchase)

    return _build_purchase_out(db_purchase, db)


def _build_purchase_out(purchase: models.Purchase, db: Session) -> schemas.PurchaseOut:
    return schemas.PurchaseOut(
        id=purchase.id,
        supplier_id=purchase.supplier_id,
        invoice_no=purchase.invoice_no,
        total_amount=purchase.total_amount,
        warranty_days=purchase.warranty_days,
        created_at=purchase.created_at,
        supplier_name=purchase.supplier.name if purchase.supplier else None,
        items=[
            schemas.PurchaseItemOut(
                id=item.id,
                part_id=item.part_id,
                qty=item.qty,
                unit_cost_price=item.unit_cost_price,
                part_name=item.part.name if item.part else None,
                part_sku=item.part.sku if item.part else None,
            )
            for item in purchase.items
        ],
    )


# ---------------------------------------------------------------------------
# RMA
# ---------------------------------------------------------------------------
@router.get("/rma", response_model=list[schemas.RMAOut])
def list_rma(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.RMAReturn).options(
        joinedload(models.RMAReturn.part),
        joinedload(models.RMAReturn.supplier),
    )

    if status:
        query = query.filter(models.RMAReturn.status == status)

    rmas = query.order_by(models.RMAReturn.created_at.desc()).all()
    return [
        schemas.RMAOut(
            id=r.id,
            part_id=r.part_id,
            supplier_id=r.supplier_id,
            qty=r.qty,
            reason=r.reason,
            status=r.status,
            deduct_from_stock=False,  # stored implicitly via stock_logs
            created_at=r.created_at,
            part_name=r.part.name if r.part else None,
            part_sku=r.part.sku if r.part else None,
            supplier_name=r.supplier.name if r.supplier else None,
        )
        for r in rmas
    ]


@router.post("/rma", response_model=schemas.RMAOut, status_code=status.HTTP_201_CREATED)
def create_rma(
    rma_in: schemas.RMACreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Log a defective part. Optionally decrement stock (RMA_OUT)."""
    part = db.query(models.Part).filter(models.Part.id == rma_in.part_id).first()
    if not part:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Part id {rma_in.part_id} not found",
        )
    supplier = (
        db.query(models.Supplier)
        .filter(models.Supplier.id == rma_in.supplier_id)
        .first()
    )
    if not supplier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Supplier id {rma_in.supplier_id} not found",
        )

    db_rma = models.RMAReturn(
        part_id=rma_in.part_id,
        supplier_id=rma_in.supplier_id,
        qty=rma_in.qty,
        reason=rma_in.reason,
        status="pending",
    )
    db.add(db_rma)
    db.flush()

    if rma_in.deduct_from_stock:
        if part.stock_qty < rma_in.qty:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Insufficient stock for {part.name} (SKU: {part.sku}). "
                    f"Required {rma_in.qty}, available {part.stock_qty}"
                ),
            )
        part.stock_qty -= rma_in.qty
        log_entry = models.StockLog(
            part_id=part.id,
            change_qty=-rma_in.qty,
            log_type="RMA_OUT",
            reference_id=None,
            note=f"RMA defective: {rma_in.reason}",
            user_id=current_user.id,
        )
        db.add(log_entry)

    db.commit()
    db.refresh(db_rma)

    return schemas.RMAOut(
        id=db_rma.id,
        part_id=db_rma.part_id,
        supplier_id=db_rma.supplier_id,
        qty=db_rma.qty,
        reason=db_rma.reason,
        status=db_rma.status,
        deduct_from_stock=rma_in.deduct_from_stock,
        created_at=db_rma.created_at,
        part_name=part.name,
        part_sku=part.sku,
        supplier_name=supplier.name,
    )


@router.patch("/rma/{rma_id}/status", response_model=schemas.RMAOut)
def update_rma_status(
    rma_id: int,
    status_in: schemas.RMAStatusUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    valid_statuses = ["pending", "sent", "replaced", "refunded"]
    if status_in.status not in valid_statuses:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status. Must be one of: {', '.join(valid_statuses)}",
        )

    rma = (
        db.query(models.RMAReturn)
        .options(
            joinedload(models.RMAReturn.part),
            joinedload(models.RMAReturn.supplier),
        )
        .filter(models.RMAReturn.id == rma_id)
        .first()
    )
    if not rma:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"RMA id {rma_id} not found",
        )

    old_status = rma.status
    new_status = status_in.status

    # Enforce forward-only progression: pending -> sent -> replaced/refunded
    order = ["pending", "sent", "replaced", "refunded"]
    if order.index(new_status) <= order.index(old_status):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot transition from '{old_status}' to '{new_status}'",
        )

    # If moving to 'replaced', increment stock (RMA_IN)
    if new_status == "replaced" and old_status != "replaced":
        part = rma.part
        part.stock_qty += rma.qty
        log_entry = models.StockLog(
            part_id=part.id,
            change_qty=rma.qty,
            log_type="RMA_IN",
            reference_id=None,
            note=f"RMA replaced: {rma.reason}",
            user_id=current_user.id,
        )
        db.add(log_entry)

    rma.status = new_status
    db.commit()
    db.refresh(rma)

    return schemas.RMAOut(
        id=rma.id,
        part_id=rma.part_id,
        supplier_id=rma.supplier_id,
        qty=rma.qty,
        reason=rma.reason,
        status=rma.status,
        deduct_from_stock=False,
        created_at=rma.created_at,
        part_name=rma.part.name if rma.part else None,
        part_sku=rma.part.sku if rma.part else None,
        supplier_name=rma.supplier.name if rma.supplier else None,
    )
