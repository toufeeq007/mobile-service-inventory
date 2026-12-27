"""Repair jobs router.

Endpoints:
    GET     /api/jobs              List jobs with status/q filters, newest first
    POST    /api/jobs              Create a new repair job (auto job_code)
    GET     /api/jobs/{job_id}     Full ticket details + attached parts
    PUT     /api/jobs/{job_id}     Update job metadata
    POST    /api/jobs/{job_id}/parts Attach spare parts to a job
    DELETE  /api/jobs/{job_id}/parts/{job_part_id} Remove an attached part
    DELETE  /api/jobs/{job_id}     Admin: delete a repair job
    PATCH   /api/jobs/{job_id}/status Atomic status change + stock deduction
"""

from typing import Optional

from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, func
from sqlalchemy.orm import Session, joinedload

from .. import models, schemas
from ..auth import get_current_user, require_role
from ..database import get_db

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


def _generate_job_code(db: Session) -> str:
    """Generate a sequential job code: JOB-YYYY-XXXX."""
    from datetime import datetime

    year = datetime.utcnow().year
    prefix = f"JOB-{year}-"
    last = (
        db.query(models.RepairJob)
        .filter(models.RepairJob.job_code.like(f"{prefix}%"))
        .order_by(models.RepairJob.job_code.desc())
        .first()
    )
    if last and last.job_code:
        try:
            last_num = int(last.job_code.split("-")[-1])
        except (ValueError, AttributeError):
            last_num = 0
    else:
        last_num = 0
    return f"{prefix}{last_num + 1:04d}"


def _compute_balance(total_bill, advance_paid) -> float:
    return float((total_bill or 0) - (advance_paid or 0))


def _build_job_out(job: models.RepairJob, db: Session, current_user: models.User):
    job_parts_out = []
    for jp in job.job_parts:
        part = jp.part
        jp_out = schemas.JobPartOut(
            id=jp.id,
            job_id=jp.job_id,
            part_id=jp.part_id,
            qty=jp.qty,
            unit_cost_price=(
                None if current_user.role == "technician" else jp.unit_cost_price
            ),
            unit_sell_price=jp.unit_sell_price,
            part_name=part.name if part else None,
            part_sku=part.sku if part else None,
            part_category=part.category if part else None,
            part_brand=part.brand if part else None,
            part_compatible_models=part.compatible_models if part else None,
            part_quality_grade=part.quality_grade if part else None,
            part_bin_location=part.bin_location if part else None,
        )
        job_parts_out.append(jp_out)

    assigned_tech_username = (
        job.assigned_tech.username if job.assigned_tech else None
    )

    return schemas.JobOut(
        id=job.id,
        job_code=job.job_code,
        customer_name=job.customer_name,
        customer_phone=job.customer_phone,
        device_brand=job.device_brand,
        device_model=job.device_model,
        imei_serial=job.imei_serial,
        lock_code=job.lock_code,
        issue_description=job.issue_description,
        device_condition=job.device_condition or [],
        labor_charge=job.labor_charge,
        total_bill=job.total_bill,
        advance_paid=job.advance_paid,
        payment_mode=job.payment_mode,
        assigned_tech_id=job.assigned_tech_id,
        status=job.status,
        stock_deducted=job.stock_deducted,
        created_at=job.created_at,
        completed_at=job.completed_at,
        assigned_tech_username=assigned_tech_username,
        balance_due=_compute_balance(job.total_bill, job.advance_paid),
        job_parts=job_parts_out,
    )


# ---------------------------------------------------------------------------
# List jobs
# ---------------------------------------------------------------------------
@router.get("", response_model=list[schemas.JobOut])
def list_jobs(
    status: Optional[str] = None,
    q: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.RepairJob).options(
        joinedload(models.RepairJob.job_parts).joinedload(models.JobPart.part),
        joinedload(models.RepairJob.assigned_tech),
    )

    if status:
        query = query.filter(models.RepairJob.status == status)

    if q:
        search = f"%{q}%"
        query = query.filter(
            or_(
                models.RepairJob.job_code.ilike(search),
                models.RepairJob.customer_name.ilike(search),
                models.RepairJob.customer_phone.ilike(search),
                models.RepairJob.device_model.ilike(search),
                models.RepairJob.imei_serial.ilike(search),
            )
        )

    jobs = query.order_by(models.RepairJob.created_at.desc()).all()

    return [_build_job_out(job, db, current_user) for job in jobs]


# ---------------------------------------------------------------------------
# Create job
# ---------------------------------------------------------------------------
@router.post("", response_model=schemas.JobOut, status_code=status.HTTP_201_CREATED)
def create_job(
    job_in: schemas.JobCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    job_code = _generate_job_code(db)

    if job_in.assigned_tech_id:
        tech = (
            db.query(models.User)
            .filter(
                models.User.id == job_in.assigned_tech_id,
                models.User.role == "technician",
            )
            .first()
        )
        if not tech:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Assigned tech must be a technician user",
            )

    parts_total = Decimal("0.00")
    total_bill = job_in.labor_charge + parts_total

    db_job = models.RepairJob(
        job_code=job_code,
        customer_name=job_in.customer_name,
        customer_phone=job_in.customer_phone,
        device_brand=job_in.device_brand,
        device_model=job_in.device_model,
        imei_serial=job_in.imei_serial,
        lock_code=job_in.lock_code,
        issue_description=job_in.issue_description,
        device_condition=job_in.device_condition,
        labor_charge=job_in.labor_charge,
        total_bill=total_bill,
        advance_paid=job_in.advance_paid,
        payment_mode=job_in.payment_mode,
        assigned_tech_id=job_in.assigned_tech_id,
        status="received",
        stock_deducted=False,
    )
    db.add(db_job)
    db.commit()
    db.refresh(db_job)

    return _build_job_out(db_job, db, current_user)


# ---------------------------------------------------------------------------
# Get single job
# ---------------------------------------------------------------------------
@router.get("/{job_id}", response_model=schemas.JobOut)
def get_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    job = (
        db.query(models.RepairJob)
        .options(
            joinedload(models.RepairJob.job_parts).joinedload(models.JobPart.part),
            joinedload(models.RepairJob.assigned_tech),
        )
        .filter(models.RepairJob.id == job_id)
        .first()
    )
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job id {job_id} not found",
        )
    return _build_job_out(job, db, current_user)


# ---------------------------------------------------------------------------
# Update job metadata
# ---------------------------------------------------------------------------
@router.put("/{job_id}", response_model=schemas.JobOut)
def update_job(
    job_id: int,
    job_in: schemas.JobCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    job = (
        db.query(models.RepairJob)
        .options(
            joinedload(models.RepairJob.job_parts).joinedload(models.JobPart.part),
            joinedload(models.RepairJob.assigned_tech),
        )
        .filter(models.RepairJob.id == job_id)
        .first()
    )
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job id {job_id} not found",
        )

    if job_in.assigned_tech_id:
        tech = (
            db.query(models.User)
            .filter(
                models.User.id == job_in.assigned_tech_id,
                models.User.role == "technician",
            )
            .first()
        )
        if not tech:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Assigned tech must be a technician user",
            )

    job.customer_name = job_in.customer_name
    job.customer_phone = job_in.customer_phone
    job.device_brand = job_in.device_brand
    job.device_model = job_in.device_model
    job.imei_serial = job_in.imei_serial
    # Never re-store a device lock code once the job has been delivered.
    job.lock_code = None if job.status == "delivered" else job_in.lock_code
    job.issue_description = job_in.issue_description
    job.device_condition = job_in.device_condition
    job.labor_charge = job_in.labor_charge
    job.advance_paid = job_in.advance_paid
    job.payment_mode = job_in.payment_mode
    job.assigned_tech_id = job_in.assigned_tech_id

    parts_total = sum(
        (jp.unit_sell_price or 0) * jp.qty for jp in job.job_parts
    )
    job.total_bill = job_in.labor_charge + parts_total

    db.commit()
    db.refresh(job)

    return _build_job_out(job, db, current_user)


# ---------------------------------------------------------------------------
# Delete job (admin only)
# ---------------------------------------------------------------------------
@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    job = db.query(models.RepairJob).filter(models.RepairJob.id == job_id).first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job id {job_id} not found",
        )
    db.delete(job)
    db.commit()
    return None


# ---------------------------------------------------------------------------
# Attach parts to job
# ---------------------------------------------------------------------------
@router.post("/{job_id}/parts", response_model=schemas.JobOut)
def attach_parts(
    job_id: int,
    parts_in: list[schemas.JobPartAttach],
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    job = (
        db.query(models.RepairJob)
        .options(
            joinedload(models.RepairJob.job_parts).joinedload(models.JobPart.part),
            joinedload(models.RepairJob.assigned_tech),
        )
        .filter(models.RepairJob.id == job_id)
        .first()
    )
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job id {job_id} not found",
        )

    if not parts_in:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one part must be provided",
        )

    total_bill = job.labor_charge

    for attach in parts_in:
        part = db.query(models.Part).filter(models.Part.id == attach.part_id).first()
        if not part:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Part id {attach.part_id} not found",
            )

        existing = (
            db.query(models.JobPart)
            .filter(
                models.JobPart.job_id == job_id,
                models.JobPart.part_id == attach.part_id,
            )
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Part {part.sku} already attached to this job",
            )

        job_part = models.JobPart(
            job_id=job_id,
            part_id=part.id,
            qty=attach.qty,
            unit_cost_price=part.cost_price,
            unit_sell_price=part.sell_price,
        )
        db.add(job_part)
        total_bill += part.sell_price * attach.qty

    job.total_bill = total_bill
    db.commit()
    db.refresh(job)

    return _build_job_out(job, db, current_user)


# ---------------------------------------------------------------------------
# Detach part from job
# ---------------------------------------------------------------------------
@router.delete("/{job_id}/parts/{job_part_id}", response_model=schemas.JobOut)
def detach_part(
    job_id: int,
    job_part_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    job = (
        db.query(models.RepairJob)
        .options(
            joinedload(models.RepairJob.job_parts).joinedload(models.JobPart.part),
            joinedload(models.RepairJob.assigned_tech),
        )
        .filter(models.RepairJob.id == job_id)
        .first()
    )
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job id {job_id} not found",
        )

    if job.stock_deducted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove parts after stock has been deducted",
        )

    job_part = (
        db.query(models.JobPart)
        .filter(
            models.JobPart.id == job_part_id,
            models.JobPart.job_id == job_id,
        )
        .first()
    )
    if not job_part:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job part id {job_part_id} not found on this job",
        )

    db.delete(job_part)

    total_bill = job.labor_charge
    for jp in job.job_parts:
        if jp.id != job_part_id:
            total_bill += jp.unit_sell_price * jp.qty
    job.total_bill = total_bill

    db.commit()
    db.refresh(job)

    return _build_job_out(job, db, current_user)


# ---------------------------------------------------------------------------
# Update status (atomic stock deduction)
# ---------------------------------------------------------------------------
@router.patch("/{job_id}/status", response_model=schemas.JobOut)
def update_job_status(
    job_id: int,
    status_in: schemas.JobStatusUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    valid_statuses = [
        "received",
        "diagnosing",
        "waiting_for_part",
        "ready",
        "delivered",
    ]
    if status_in.status not in valid_statuses:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status. Must be one of: {', '.join(valid_statuses)}",
        )

    job = (
        db.query(models.RepairJob)
        .options(
            joinedload(models.RepairJob.job_parts).joinedload(models.JobPart.part),
            joinedload(models.RepairJob.assigned_tech),
        )
        .filter(models.RepairJob.id == job_id)
        .with_for_update()
        .first()
    )
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job id {job_id} not found",
        )

    old_status = job.status
    new_status = status_in.status
    job.status = new_status

    # Atomic stock deduction when moving to ready or delivered for the first time
    if (
        new_status in ("ready", "delivered")
        and old_status not in ("ready", "delivered")
        and not job.stock_deducted
    ):
        insufficient = []
        for jp in job.job_parts:
            part = jp.part
            if not part or part.stock_qty < jp.qty:
                insufficient.append(
                    {
                        "part_name": part.name if part else "Unknown",
                        "part_sku": part.sku if part else "Unknown",
                        "required": jp.qty,
                        "available": part.stock_qty if part else 0,
                    }
                )

        if insufficient:
            db.rollback()
            detail = "Insufficient stock for the following parts: "
            detail += "; ".join(
                f"{i['part_name']} (SKU: {i['part_sku']}) needs {i['required']}, "
                f"only {i['available']} in stock"
                for i in insufficient
            )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=detail,
            )

        for jp in job.job_parts:
            part = jp.part
            part.stock_qty -= jp.qty

            log_entry = models.StockLog(
                part_id=part.id,
                change_qty=-jp.qty,
                log_type="JOB_OUT",
                reference_id=None,
                note=f"Used for {job.device_model}",
                user_id=current_user.id,
            )
            db.add(log_entry)

        job.stock_deducted = True

    if new_status == "delivered":
        job.completed_at = func.now()
        # Device unlock codes are only needed during repair; clear them on
        # delivery so they are not retained indefinitely.
        job.lock_code = None

    db.commit()
    db.refresh(job)

    return _build_job_out(job, db, current_user)
