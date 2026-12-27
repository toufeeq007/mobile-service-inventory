"""Admin-only team/user management endpoints.

Endpoints:
    GET    /api/users                 List users
    POST   /api/users                 Create a user (admin or technician)
    PATCH  /api/users/{user_id}       Change a user's role
    POST   /api/users/{user_id}/reset-password  Set a new password (revokes sessions)
    DELETE /api/users/{user_id}       Delete a user who has no recorded shop activity
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import get_password_hash, require_role
from ..database import get_db

router = APIRouter(prefix="/api/users", tags=["users"])


def _get_user_or_404(db: Session, user_id: int) -> models.User:
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User id {user_id} not found",
        )
    return user


def _admin_count(db: Session) -> int:
    return db.query(models.User).filter(models.User.role == "admin").count()


@router.get("", response_model=list[schemas.UserOut])
def list_users(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    return db.query(models.User).order_by(models.User.username.asc()).all()


@router.post("", response_model=schemas.UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    user_in: schemas.UserCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    existing = (
        db.query(models.User)
        .filter(models.User.username == user_in.username)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered",
        )
    db_user = models.User(
        username=user_in.username,
        password_hash=get_password_hash(user_in.password),
        role=user_in.role,
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


@router.patch("/{user_id}", response_model=schemas.UserOut)
def update_user_role(
    user_id: int,
    payload: schemas.UserRoleUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    target = _get_user_or_404(db, user_id)
    if target.role == "admin" and payload.role != "admin":
        if _admin_count(db) <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot demote the last admin account",
            )
    target.role = payload.role
    db.commit()
    db.refresh(target)
    return target


@router.post("/{user_id}/reset-password")
def reset_user_password(
    user_id: int,
    payload: schemas.AdminPasswordReset,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    target = _get_user_or_404(db, user_id)
    target.password_hash = get_password_hash(payload.new_password)
    db.commit()
    return {
        "status": "ok",
        "message": (
            f"Password reset for '{target.username}'. "
            "Their existing sessions have been signed out."
        ),
    }


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"])),
):
    target = _get_user_or_404(db, user_id)
    if target.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own account",
        )
    if target.role == "admin" and _admin_count(db) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete the last admin account",
        )

    has_logs = (
        db.query(models.StockLog)
        .filter(models.StockLog.user_id == target.id)
        .first()
    )
    has_jobs = (
        db.query(models.RepairJob)
        .filter(models.RepairJob.assigned_tech_id == target.id)
        .first()
    )
    if has_logs or has_jobs:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "This user has recorded shop activity and cannot be deleted. "
                "Change their role or reset their password instead."
            ),
        )

    db.delete(target)
    db.commit()
    return None
