"""Pydantic v2 request/response schemas for the service centre API."""

import re
from decimal import Decimal
from typing import List, Literal, Optional
from datetime import datetime

from pydantic import BaseModel, ConfigDict, field_validator

_USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,50}$")
_WEAK_PASSWORDS = {
    "12345678",
    "123456789",
    "admin123",
    "admin1234",
    "admin@123",
    "changeme",
    "changeme1",
    "password",
    "password1",
    "password123",
    "qwerty123",
    "tech123",
    "technician",
    "technician1",
    "welcome1",
}


def validate_username(value: str) -> str:
    cleaned = (value or "").strip()
    if not _USERNAME_RE.fullmatch(cleaned):
        raise ValueError(
            "Username must be 3-50 characters and contain only letters, "
            "numbers, '.', '_' or '-'"
        )
    return cleaned


def validate_new_password(value: str) -> str:
    if not isinstance(value, str) or not (8 <= len(value) <= 128):
        raise ValueError("Password must be between 8 and 128 characters")
    if not any(ch.isalpha() for ch in value) or not any(ch.isdigit() for ch in value):
        raise ValueError("Password must include at least one letter and one number")
    if value.lower() in _WEAK_PASSWORDS:
        raise ValueError("Password is too common; choose a stronger password")
    return value


class UserCreate(BaseModel):
    username: str
    password: str
    role: Literal["admin", "technician"] = "technician"

    @field_validator("username")
    @classmethod
    def _username_valid(cls, value: str) -> str:
        return validate_username(value)

    @field_validator("password")
    @classmethod
    def _password_valid(cls, value: str, info) -> str:
        value = validate_new_password(value)
        username = info.data.get("username")
        if username and value.lower() == str(username).lower():
            raise ValueError("Password must not match the username")
        return value


class UserOut(BaseModel):
    id: int
    username: str
    role: str

    model_config = ConfigDict(from_attributes=True)


class UserRoleUpdate(BaseModel):
    role: Literal["admin", "technician"]


class AdminPasswordReset(BaseModel):
    new_password: str

    @field_validator("new_password")
    @classmethod
    def _password_valid(cls, value: str) -> str:
        return validate_new_password(value)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def _password_valid(cls, value: str) -> str:
        return validate_new_password(value)


class LoginRequest(BaseModel):
    username: str
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str
    role: str


class PartBase(BaseModel):
    sku: str
    name: str
    category: str
    brand: str
    compatible_models: str
    quality_grade: str
    cost_price: Decimal
    sell_price: Decimal
    stock_qty: int
    min_stock: int
    bin_location: str


class PartCreate(PartBase):
    pass


class PartOut(PartBase):
    id: int
    updated_at: Optional[datetime] = None
    cost_price: Optional[Decimal] = None

    model_config = ConfigDict(from_attributes=True)


class RepairJobBase(BaseModel):
    job_code: str
    customer_name: str
    customer_phone: str
    device_brand: str
    device_model: str
    imei_serial: str
    lock_code: Optional[str] = None
    issue_description: str
    device_condition: str
    status: str = "received"
    labor_charge: Decimal = Decimal("0.00")
    total_bill: Decimal = Decimal("0.00")
    advance_paid: Decimal = Decimal("0.00")
    payment_mode: str = "cash"
    assigned_tech_id: Optional[int] = None


class RepairJobCreate(RepairJobBase):
    pass


class RepairJobOut(RepairJobBase):
    id: int
    created_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class JobPartBase(BaseModel):
    part_id: int
    qty: int
    unit_cost_price: Decimal
    unit_sell_price: Decimal


class JobPartCreate(JobPartBase):
    pass


class JobPartOut(JobPartBase):
    id: int
    job_id: int

    model_config = ConfigDict(from_attributes=True)


class PurchaseBase(BaseModel):
    supplier_id: int
    invoice_no: str
    total_amount: Decimal
    warranty_days: int


class PurchaseCreate(PurchaseBase):
    pass


class PurchaseOut(PurchaseBase):
    id: int
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class RMAReturnBase(BaseModel):
    part_id: int
    supplier_id: int
    qty: int
    reason: str
    status: str = "pending"


class RMAReturnCreate(RMAReturnBase):
    pass


class RMAReturnOut(RMAReturnBase):
    id: int
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class StockLogBase(BaseModel):
    part_id: int
    change_qty: int
    log_type: str
    reference_id: Optional[int] = None
    note: Optional[str] = None
    user_id: int


class StockLogCreate(StockLogBase):
    pass


class StockLogOut(StockLogBase):
    id: int
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


# ============================================================================
# Repair Job Schemas
# ============================================================================
class JobPartBase(BaseModel):
    part_id: int
    qty: int


class JobPartAttach(JobPartBase):
    pass


class JobPartOut(JobPartBase):
    id: int
    job_id: int
    unit_cost_price: Optional[Decimal] = None
    unit_sell_price: Decimal
    part_name: Optional[str] = None
    part_sku: Optional[str] = None
    part_category: Optional[str] = None
    part_brand: Optional[str] = None
    part_compatible_models: Optional[str] = None
    part_quality_grade: Optional[str] = None
    part_bin_location: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class JobBase(BaseModel):
    customer_name: str
    customer_phone: str
    device_brand: str
    device_model: str
    imei_serial: str
    lock_code: Optional[str] = None
    issue_description: str
    device_condition: list[str] = []
    labor_charge: Decimal = Decimal("0.00")
    total_bill: Decimal = Decimal("0.00")
    advance_paid: Decimal = Decimal("0.00")
    payment_mode: str = "cash"
    assigned_tech_id: Optional[int] = None


class JobCreate(JobBase):
    pass


class JobOut(JobBase):
    id: int
    job_code: str
    status: str
    stock_deducted: bool
    created_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    assigned_tech_username: Optional[str] = None
    balance_due: Decimal = Decimal("0.00")
    job_parts: list[JobPartOut] = []

    model_config = ConfigDict(from_attributes=True)


class JobStatusUpdate(BaseModel):
    status: str


class PartDetailOut(PartOut):
    """Part output extended with recent stock_logs for the detail view."""
    stock_logs: list[StockLogOut] = []

    model_config = ConfigDict(from_attributes=True)


class PartUpdate(BaseModel):
    """Partial update for part metadata. stock_qty is intentionally excluded."""
    name: Optional[str] = None
    category: Optional[str] = None
    brand: Optional[str] = None
    compatible_models: Optional[str] = None
    quality_grade: Optional[str] = None
    cost_price: Optional[Decimal] = None
    sell_price: Optional[Decimal] = None
    min_stock: Optional[int] = None
    bin_location: Optional[str] = None


class StockAdjustCreate(BaseModel):
    """Body for POST /api/parts/{part_id}/adjust."""
    change_qty: int
    log_type: str
    note: str


# ============================================================================
# Supplier Schemas
# ============================================================================
class SupplierBase(BaseModel):
    name: str
    phone: str
    warranty_policy: str


class SupplierCreate(SupplierBase):
    pass


class SupplierOut(SupplierBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


# ============================================================================
# Purchase Schemas
# ============================================================================
class PurchaseItemCreate(BaseModel):
    part_id: int
    qty: int
    unit_cost_price: Decimal


class PurchaseCreate(BaseModel):
    supplier_id: int
    invoice_no: str
    warranty_days: int
    items: list[PurchaseItemCreate]


class PurchaseItemOut(BaseModel):
    id: int
    part_id: int
    qty: int
    unit_cost_price: Decimal
    part_name: Optional[str] = None
    part_sku: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class PurchaseOut(BaseModel):
    id: int
    supplier_id: int
    invoice_no: str
    total_amount: Decimal
    warranty_days: int
    created_at: Optional[datetime] = None
    supplier_name: Optional[str] = None
    items: list[PurchaseItemOut] = []

    model_config = ConfigDict(from_attributes=True)


# ============================================================================
# RMA Schemas
# ============================================================================
class RMACreate(BaseModel):
    part_id: int
    supplier_id: int
    qty: int
    reason: str
    deduct_from_stock: bool = False


class RMAOut(BaseModel):
    id: int
    part_id: int
    supplier_id: int
    qty: int
    reason: str
    status: str
    deduct_from_stock: bool = False
    created_at: Optional[datetime] = None
    part_name: Optional[str] = None
    part_sku: Optional[str] = None
    supplier_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class RMAStatusUpdate(BaseModel):
    status: str


# ============================================================================
# Reports Schemas
# ============================================================================
class DashboardOut(BaseModel):
    active_jobs_count: int
    ready_jobs_count: int
    low_stock_count: int
    pending_rma_count: int
    service_revenue: Decimal
    parts_revenue: Decimal
    today_revenue: Decimal
    urgent_jobs: list[JobOut] = []
    low_stock_items: list[PartOut] = []
    recent_stock_logs: list[StockLogOut] = []

    model_config = ConfigDict(from_attributes=True)


class DailyReportJob(BaseModel):
    job_code: str
    device_model: str
    total_bill: Decimal
    parts_cost: Decimal
    gross_profit: Decimal

    model_config = ConfigDict(from_attributes=True)


class DailyReportOut(BaseModel):
    date: str
    total_billed: Decimal
    advances_collected: Decimal
    balance_collected: Decimal
    payment_breakdown: dict  # {mode: {count, total}}
    jobs: list[DailyReportJob] = []

    model_config = ConfigDict(from_attributes=True)


class DeadStockItem(BaseModel):
    id: int
    sku: str
    name: str
    category: str
    brand: str
    stock_qty: int
    cost_price: Decimal
    tied_up_capital: Decimal
    bin_location: str
    last_job_out: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# ============================================================================
# Tempered Glass Box Finder Schemas
# ============================================================================
class TemperedGlassBase(BaseModel):
    box_no: str
    brand: str
    glass_type: str
    compatible_models: str
    sell_price: float = 100.0
    min_stock: int = 2


class TemperedGlassCreate(TemperedGlassBase):
    stock_qty: int = 0


class TemperedGlassOut(TemperedGlassBase):
    id: int
    stock_qty: int
    updated_at: Optional[datetime] = None
    # Search results only: exact model strings that matched every query token.
    matched_models: List[str] = []

    model_config = ConfigDict(from_attributes=True)


class TemperedGlassUpdate(BaseModel):
    box_no: Optional[str] = None
    brand: Optional[str] = None
    glass_type: Optional[str] = None
    compatible_models: Optional[str] = None
    stock_qty: Optional[int] = None
    min_stock: Optional[int] = None
    sell_price: Optional[float] = None


class TemperedGlassStockAdjust(BaseModel):
    delta: int
