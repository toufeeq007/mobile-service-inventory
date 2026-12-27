"""Reports & Dashboard router.

Endpoints:
    GET /api/reports/dashboard        Live KPIs
    GET /api/reports/daily?date=      Admin: cash register + profit breakdown
    GET /api/reports/dead-stock?days= Admin: parts with no JOB_OUT in N days
"""

from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from .. import models, schemas
from ..auth import get_current_user, require_role
from ..database import get_db

router = APIRouter(prefix="/api/reports", tags=["reports"])


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------
@router.get("/dashboard", response_model=schemas.DashboardOut)
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    today = date.today()

    active_jobs_count = (
        db.query(models.RepairJob)
        .filter(models.RepairJob.status != "delivered")
        .count()
    )
    ready_jobs_count = (
        db.query(models.RepairJob)
        .filter(models.RepairJob.status == "ready")
        .count()
    )
    low_stock_count = (
        db.query(models.Part)
        .filter(models.Part.stock_qty <= models.Part.min_stock)
        .count()
    )
    pending_rma_count = (
        db.query(models.RMAReturn)
        .filter(models.RMAReturn.status == "pending")
        .count()
    )

    # Today's revenue from delivered jobs
    today_jobs = (
        db.query(models.RepairJob)
        .filter(
            models.RepairJob.status == "delivered",
            func.date(models.RepairJob.completed_at) == today,
        )
        .all()
    )
    service_revenue = sum((j.labor_charge or 0) for j in today_jobs)
    parts_revenue = sum(
        sum((jp.unit_sell_price or 0) * jp.qty for jp in j.job_parts)
        for j in today_jobs
    )
    today_revenue = service_revenue + parts_revenue

    # Urgent jobs: top 6 non-delivered ordered oldest first
    urgent_jobs_query = (
        db.query(models.RepairJob)
        .filter(models.RepairJob.status != "delivered")
        .order_by(models.RepairJob.created_at.asc())
        .limit(6)
        .all()
    )
    urgent_jobs = [
        schemas.JobOut(
            id=j.id,
            job_code=j.job_code,
            customer_name=j.customer_name,
            customer_phone=j.customer_phone,
            device_brand=j.device_brand,
            device_model=j.device_model,
            imei_serial=j.imei_serial,
            lock_code=j.lock_code,
            issue_description=j.issue_description,
            device_condition=j.device_condition or [],
            labor_charge=j.labor_charge,
            total_bill=j.total_bill,
            advance_paid=j.advance_paid,
            payment_mode=j.payment_mode,
            assigned_tech_id=j.assigned_tech_id,
            status=j.status,
            stock_deducted=j.stock_deducted,
            created_at=j.created_at,
            completed_at=j.completed_at,
            assigned_tech_username=(
                j.assigned_tech.username if j.assigned_tech else None
            ),
            balance_due=float((j.total_bill or 0) - (j.advance_paid or 0)),
            job_parts=[],
        )
        for j in urgent_jobs_query
    ]

    # Low stock items: top 6 where stock_qty <= min_stock
    low_stock_query = (
        db.query(models.Part)
        .filter(models.Part.stock_qty <= models.Part.min_stock)
        .order_by(models.Part.stock_qty.asc())
        .limit(6)
        .all()
    )
    low_stock_items = [
        schemas.PartOut.model_validate(p) for p in low_stock_query
    ]

    # Recent stock logs: last 10
    recent_logs_query = (
        db.query(models.StockLog)
        .order_by(models.StockLog.created_at.desc())
        .limit(10)
        .all()
    )
    recent_stock_logs = [
        schemas.StockLogOut.model_validate(log) for log in recent_logs_query
    ]

    return schemas.DashboardOut(
        active_jobs_count=active_jobs_count,
        ready_jobs_count=ready_jobs_count,
        low_stock_count=low_stock_count,
        pending_rma_count=pending_rma_count,
        service_revenue=service_revenue,
        parts_revenue=parts_revenue,
        today_revenue=today_revenue,
        urgent_jobs=urgent_jobs,
        low_stock_items=low_stock_items,
        recent_stock_logs=recent_stock_logs,
    )


# ---------------------------------------------------------------------------
# Daily Report
# ---------------------------------------------------------------------------
@router.get("/daily", response_model=schemas.DailyReportOut)
def get_daily_report(
    date_str: Optional[str] = Query(None, alias="date"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    target_date = date.today()
    if date_str:
        try:
            target_date = datetime.strptime(date_str, "%Y-%m-%d").date()
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid date format. Use YYYY-MM-DD",
            )

    # Jobs completed/delivered on this date
    jobs = (
        db.query(models.RepairJob)
        .options(
            joinedload(models.RepairJob.job_parts).joinedload(models.JobPart.part),
        )
        .filter(
            models.RepairJob.status == "delivered",
            func.date(models.RepairJob.completed_at) == target_date,
        )
        .all()
    )

    total_billed = sum((j.total_bill or 0) for j in jobs)
    advances_collected = sum((j.advance_paid or 0) for j in jobs)
    balance_collected = total_billed - advances_collected

    # Payment mode breakdown
    payment_breakdown: dict = {}
    for j in jobs:
        mode = j.payment_mode or "cash"
        if mode not in payment_breakdown:
            payment_breakdown[mode] = {"count": 0, "total": 0}
        payment_breakdown[mode]["count"] += 1
        payment_breakdown[mode]["total"] += float(j.total_bill or 0)

    # Profit breakdown per job
    job_profits = []
    for j in jobs:
        parts_cost = sum(
            (jp.unit_cost_price or 0) * jp.qty for jp in j.job_parts
        )
        gross_profit = float((j.total_bill or 0) - parts_cost)
        job_profits.append(
            schemas.DailyReportJob(
                job_code=j.job_code,
                device_model=j.device_model,
                total_bill=j.total_bill,
                parts_cost=parts_cost,
                gross_profit=gross_profit,
            )
        )

    return schemas.DailyReportOut(
        date=target_date.isoformat(),
        total_billed=total_billed,
        advances_collected=advances_collected,
        balance_collected=balance_collected,
        payment_breakdown=payment_breakdown,
        jobs=job_profits,
    )


# ---------------------------------------------------------------------------
# Dead Stock
# ---------------------------------------------------------------------------
@router.get("/dead-stock", response_model=list[schemas.DeadStockItem])
def get_dead_stock(
    days: int = 90,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    cutoff = datetime.utcnow() - timedelta(days=days)

    # Parts with stock_qty > 0 and no JOB_OUT logs in the last N days
    parts = (
        db.query(models.Part)
        .filter(models.Part.stock_qty > 0)
        .all()
    )

    dead_stock = []
    for part in parts:
        recent_job_out = (
            db.query(models.StockLog)
            .filter(
                models.StockLog.part_id == part.id,
                models.StockLog.log_type == "JOB_OUT",
                models.StockLog.created_at >= cutoff,
            )
            .first()
        )
        if recent_job_out:
            continue  # Has recent movement, not dead stock

        last_job_out = (
            db.query(models.StockLog)
            .filter(
                models.StockLog.part_id == part.id,
                models.StockLog.log_type == "JOB_OUT",
            )
            .order_by(models.StockLog.created_at.desc())
            .first()
        )

        tied_up = float((part.stock_qty or 0) * (part.cost_price or 0))
        dead_stock.append(
            schemas.DeadStockItem(
                id=part.id,
                sku=part.sku,
                name=part.name,
                category=part.category,
                brand=part.brand,
                stock_qty=part.stock_qty,
                cost_price=part.cost_price,
                tied_up_capital=tied_up,
                bin_location=part.bin_location,
                last_job_out=(
                    last_job_out.created_at.isoformat() if last_job_out else None
                ),
            )
        )

    # Sort by tied-up capital descending
    dead_stock.sort(key=lambda x: x.tied_up_capital, reverse=True)
    return dead_stock
