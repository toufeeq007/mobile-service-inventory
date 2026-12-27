"""Authentication helpers: bcrypt password hashing, JWT issue/verify, role checks."""

import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone

import bcrypt
from jose import JWTError, jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

try:
    from .database import SessionLocal, get_db
    from .models import User
except ImportError:  # Allow direct execution (e.g. python seed.py)
    from database import SessionLocal, get_db
    from models import User

# JWT_SECRET_KEY is the documented variable; SECRET_KEY is accepted as a
# backwards-compatible fallback for older shop-PC installations.
SECRET_KEY = (
    os.getenv("JWT_SECRET_KEY")
    or os.getenv("SECRET_KEY")
    or "dev-secret-change-me-in-production"
)
if SECRET_KEY == "dev-secret-change-me-in-production":
    print(
        "[auth] WARNING: JWT_SECRET_KEY is not set; using the insecure "
        "development default. Set JWT_SECRET_KEY in production."
    )


def _int_env(name: str, default: int) -> int:
    raw = (os.getenv(name) or "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
        return value if value > 0 else default
    except ValueError:
        return default


ALGORITHM = "HS256"
# 12 hours by default; override with ACCESS_TOKEN_EXPIRE_MINUTES if needed.
ACCESS_TOKEN_EXPIRE_MINUTES = _int_env("ACCESS_TOKEN_EXPIRE_MINUTES", 60 * 12)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")
oauth2_scheme_optional = OAuth2PasswordBearer(
    tokenUrl="/api/auth/login", auto_error=False
)


def get_password_hash(password: str) -> str:
    """Hash a plain-text password with bcrypt."""
    pwd_bytes = password.encode("utf-8")
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(pwd_bytes, salt)
    return hashed.decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain-text password against a bcrypt hash."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except ValueError:
        return False


def authenticate_user(db: Session, username: str, password: str):
    user = db.query(User).filter(User.username == username).first()
    if not user or not verify_password(password, user.password_hash):
        return None
    return user


def _password_fingerprint(password_hash: str) -> str:
    """Short fingerprint bound into JWTs so password changes revoke old tokens.

    When a password is changed or reset, the bcrypt hash changes, so tokens
    carrying the old fingerprint fail verification immediately. No database
    schema change is needed.
    """
    return hashlib.sha256(password_hash.encode("utf-8")).hexdigest()[:16]


def create_access_token(
    data: dict,
    expires_delta: timedelta | None = None,
    password_hash: str | None = None,
) -> str:
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire, "iat": now})
    if password_hash is not None:
        to_encode["pwv"] = _password_fingerprint(password_hash)
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def _user_from_token(token: str, db: Session) -> User | None:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        return None
    username = payload.get("sub")
    token_fingerprint = payload.get("pwv")
    if not username or not token_fingerprint:
        return None
    user = db.query(User).filter(User.username == username).first()
    if user is None:
        return None
    expected = _password_fingerprint(user.password_hash)
    if not hmac.compare_digest(str(token_fingerprint), expected):
        return None
    return user


def get_current_user(
    token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)
) -> User:
    user = _user_from_token(token, db)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def get_current_user_optional(
    token: str | None = Depends(oauth2_scheme_optional),
    db: Session = Depends(get_db),
) -> User | None:
    if not token:
        return None
    return _user_from_token(token, db)


def require_role(allowed_roles: list[str]):
    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return current_user

    return role_checker
