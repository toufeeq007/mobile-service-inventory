"""SQLAlchemy ORM models for the Mobile Service Centre Inventory & Repair Job app.

Tables:
    users, parts, suppliers, repair_jobs, job_parts, purchases,
    rma_returns, stock_logs, tempered_glasses
"""

from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Numeric,
    Float,
    DateTime,
    ForeignKey,
    CheckConstraint,
    func,
    Boolean,
    JSON,
)
from sqlalchemy.orm import relationship

try:
    from .database import Base
except ImportError:  # Allow direct execution (e.g. python seed.py)
    from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="technician")

    __table_args__ = (
        CheckConstraint(role.in_(["admin", "technician"]), name="chk_user_role"),
    )

    repair_jobs = relationship(
        "RepairJob",
        back_populates="assigned_tech",
        foreign_keys="RepairJob.assigned_tech_id",
    )
    stock_logs = relationship("StockLog", back_populates="user")


class Part(Base):
    __tablename__ = "parts"

    id = Column(Integer, primary_key=True, index=True)
    sku = Column(String(50), unique=True, index=True, nullable=False)
    name = Column(String(100), nullable=False)
    category = Column(String(50), nullable=False)
    brand = Column(String(50), nullable=False)
    compatible_models = Column(String(200), nullable=False)
    quality_grade = Column(String(20), nullable=False)
    cost_price = Column(Numeric(10, 2), nullable=False)
    sell_price = Column(Numeric(10, 2), nullable=False)
    stock_qty = Column(Integer, nullable=False, default=0)
    min_stock = Column(Integer, nullable=False, default=0)
    bin_location = Column(String(20), nullable=False)
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    job_parts = relationship("JobPart", back_populates="part")
    stock_logs = relationship("StockLog", back_populates="part")
    rma_returns = relationship("RMAReturn", back_populates="part")
    purchase_items = relationship("PurchaseItem", back_populates="part")


class Supplier(Base):
    __tablename__ = "suppliers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    phone = Column(String(20), nullable=False)
    warranty_policy = Column(String(200), nullable=False)

    purchases = relationship("Purchase", back_populates="supplier")
    rma_returns = relationship("RMAReturn", back_populates="supplier")


class RepairJob(Base):
    __tablename__ = "repair_jobs"

    id = Column(Integer, primary_key=True, index=True)
    job_code = Column(String(30), unique=True, index=True, nullable=False)
    customer_name = Column(String(100), nullable=False)
    customer_phone = Column(String(20), nullable=False)
    device_brand = Column(String(50), nullable=False)
    device_model = Column(String(50), nullable=False)
    imei_serial = Column(String(50), nullable=False)
    lock_code = Column(String(50), nullable=True)
    issue_description = Column(Text, nullable=False)
    device_condition = Column(JSON, nullable=False, default=list)
    stock_deducted = Column(Boolean, nullable=False, default=False)
    status = Column(String(30), nullable=False, default="received")
    labor_charge = Column(Numeric(10, 2), nullable=False, default=0)
    total_bill = Column(Numeric(10, 2), nullable=False, default=0)
    advance_paid = Column(Numeric(10, 2), nullable=False, default=0)
    payment_mode = Column(String(20), nullable=False, default="cash")
    assigned_tech_id = Column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at = Column(DateTime, default=func.now())
    completed_at = Column(DateTime, nullable=True)

    __table_args__ = (
        CheckConstraint(
            status.in_(["received", "diagnosing", "waiting_for_part", "ready", "delivered"]),
            name="chk_repair_job_status",
        ),
    )

    assigned_tech = relationship(
        "User", back_populates="repair_jobs", foreign_keys=[assigned_tech_id]
    )
    job_parts = relationship(
        "JobPart", back_populates="job", cascade="all, delete-orphan"
    )


class JobPart(Base):
    __tablename__ = "job_parts"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(
        Integer, ForeignKey("repair_jobs.id", ondelete="CASCADE"), nullable=False
    )
    part_id = Column(
        Integer, ForeignKey("parts.id", ondelete="CASCADE"), nullable=False
    )
    qty = Column(Integer, nullable=False)
    unit_cost_price = Column(Numeric(10, 2), nullable=False)
    unit_sell_price = Column(Numeric(10, 2), nullable=False)

    job = relationship("RepairJob", back_populates="job_parts")
    part = relationship("Part", back_populates="job_parts")


class Purchase(Base):
    __tablename__ = "purchases"

    id = Column(Integer, primary_key=True, index=True)
    supplier_id = Column(
        Integer, ForeignKey("suppliers.id", ondelete="CASCADE"), nullable=False
    )
    invoice_no = Column(String(50), nullable=False)
    total_amount = Column(Numeric(10, 2), nullable=False)
    warranty_days = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=func.now())

    supplier = relationship("Supplier", back_populates="purchases")
    items = relationship("PurchaseItem", back_populates="purchase", cascade="all, delete-orphan")


class PurchaseItem(Base):
    __tablename__ = "purchase_items"

    id = Column(Integer, primary_key=True, index=True)
    purchase_id = Column(
        Integer, ForeignKey("purchases.id", ondelete="CASCADE"), nullable=False
    )
    part_id = Column(
        Integer, ForeignKey("parts.id", ondelete="CASCADE"), nullable=False
    )
    qty = Column(Integer, nullable=False)
    unit_cost_price = Column(Numeric(10, 2), nullable=False)

    purchase = relationship("Purchase", back_populates="items")
    part = relationship("Part", back_populates="purchase_items")


# Add purchase_items relationship to Part


class RMAReturn(Base):
    __tablename__ = "rma_returns"

    id = Column(Integer, primary_key=True, index=True)
    part_id = Column(
        Integer, ForeignKey("parts.id", ondelete="CASCADE"), nullable=False
    )
    supplier_id = Column(
        Integer, ForeignKey("suppliers.id", ondelete="CASCADE"), nullable=False
    )
    qty = Column(Integer, nullable=False)
    reason = Column(String(200), nullable=False)
    status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime, default=func.now())

    __table_args__ = (
        CheckConstraint(
            status.in_(["pending", "sent", "replaced", "refunded"]),
            name="chk_rma_status",
        ),
    )

    part = relationship("Part", back_populates="rma_returns")
    supplier = relationship("Supplier", back_populates="rma_returns")


class StockLog(Base):
    __tablename__ = "stock_logs"

    id = Column(Integer, primary_key=True, index=True)
    part_id = Column(
        Integer, ForeignKey("parts.id", ondelete="CASCADE"), nullable=False
    )
    change_qty = Column(Integer, nullable=False)
    log_type = Column(String(20), nullable=False)
    reference_id = Column(Integer, nullable=True)
    note = Column(String(200), nullable=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    created_at = Column(DateTime, default=func.now())

    __table_args__ = (
        CheckConstraint(
            log_type.in_(["IN", "JOB_OUT", "DAMAGED", "RMA_OUT", "RMA_IN", "ADJUST"]),
            name="chk_stock_log_type",
        ),
    )

    part = relationship("Part", back_populates="stock_logs")
    user = relationship("User", back_populates="stock_logs")


class TemperedGlass(Base):
    """A physical box of tempered glass screen guards.

    Each box holds one glass variant that fits many phone models, so staff can
    search by phone model and instantly see which physical box to pull.
    """

    __tablename__ = "tempered_glasses"

    id = Column(Integer, primary_key=True, index=True)
    box_no = Column(String(20), unique=True, index=True, nullable=False)
    brand = Column(String(100), nullable=False)
    glass_type = Column(String(150), nullable=False)
    compatible_models = Column(Text, nullable=False)
    stock_qty = Column(Integer, nullable=False, default=0)
    min_stock = Column(Integer, nullable=False, default=2)
    sell_price = Column(Float, nullable=False, default=100.0)
    updated_at = Column(
        DateTime,
        nullable=False,
        default=func.now(),
        onupdate=func.now(),
    )
