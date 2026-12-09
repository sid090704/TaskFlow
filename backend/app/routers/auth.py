
import secrets
from datetime import datetime, timezone

from fastapi import Cookie, Header
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session
from app.core.config import COOKIE_SECURE
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    get_refresh_token_expiry,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from app.dependencies.database import get_db
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.schemas.auth import (
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
)
import logging
from functools import wraps

from sqlalchemy.exc import SQLAlchemyError

router = APIRouter()
logger = logging.getLogger(__name__)


def handle_auth_database_errors(error_message: str):
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            db = kwargs.get("db")

            try:
                return func(*args, **kwargs)
            except SQLAlchemyError:
                if db is not None:
                    db.rollback()

                logger.exception(
                    "Database error in authentication endpoint: %s",
                    func.__name__,
                )

                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=error_message,
                )

        return wrapper

    return decorator

REFRESH_COOKIE_NAME = "refresh_token"
CSRF_COOKIE_NAME = "csrf_token"
AUTH_COOKIE_PATH = "/api/v1/auth"



def set_auth_cookies(
    response: Response,
    refresh_token: str,
    csrf_token: str,
) -> None:
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path=AUTH_COOKIE_PATH,
        max_age=7 * 24 * 60 * 60,
    )

    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
        max_age=7 * 24 * 60 * 60,
    )



def validate_csrf_token(
    csrf_cookie: str | None,
    csrf_header: str | None,
) -> None:
    if (
        not csrf_cookie
        or not csrf_header
        or not secrets.compare_digest(csrf_cookie, csrf_header)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or missing CSRF token",
        )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
@handle_auth_database_errors("Could not register user.")
def register_user(
    user_data: RegisterRequest,
    db: Session = Depends(get_db),
):
    existing_user = (
        db.query(User)
        .filter(User.email == user_data.email)
        .first()
    )

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists",
        )

    user = User(
        email=user_data.email,
        password_hash=hash_password(user_data.password),
        first_name=user_data.first_name,
        last_name=user_data.last_name,
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return user


@router.post(
    "/login",
    response_model=TokenResponse,
)
@handle_auth_database_errors("Could not log in.")
def login_user(
    login_data: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
):
    user = (
        db.query(User)
        .filter(User.email == login_data.email)
        .first()
    )

    if not user or not verify_password(
        login_data.password,
        user.password_hash,
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive",
        )

    access_token = create_access_token(user.id)

    refresh_token = generate_refresh_token()

    refresh_token_record = RefreshToken(
        user_id=user.id,
        token_hash=hash_refresh_token(refresh_token),
        expires_at=get_refresh_token_expiry(),
    )

    db.add(refresh_token_record)
    db.commit()

    
    csrf_token = secrets.token_urlsafe(32)

    set_auth_cookies(
        response,
        refresh_token,
        csrf_token,
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
    }


@router.post(
    "/refresh",
    response_model=TokenResponse,
)
@handle_auth_database_errors("Could not refresh session.")
def refresh_access_token(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: str | None = Cookie(
        default=None,
        alias="refresh_token",
    ),
    csrf_cookie: str | None = Cookie(
        default=None,
        alias="csrf_token",
    ),
    csrf_header: str | None = Header(
        default=None,
        alias="X-CSRF-Token",
    ),
):
    validate_csrf_token(csrf_cookie, csrf_header)

    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token is missing",
        )

    now = datetime.now(timezone.utc)
    token_hash = hash_refresh_token(refresh_token)

    # Lock this token row to prevent concurrent rotations.
    stored_token = (
        db.query(RefreshToken)
        .filter(RefreshToken.token_hash == token_hash)
        .with_for_update()
        .first()
    )

    if not stored_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    # A previously rotated token has been reused.
    # Revoke every active token in the same session family.
    if stored_token.revoked_at is not None:
        if stored_token.replaced_by_token_id is not None:
            (
                db.query(RefreshToken)
                .filter(
                    RefreshToken.family_id == stored_token.family_id,
                    RefreshToken.revoked_at.is_(None),
                )
                .update(
                    {"revoked_at": now},
                    synchronize_session=False,
                )
            )
            db.commit()

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has already been used or revoked",
        )

    # Handle timezone-naive values defensively for SQLite tests.
    expires_at = stored_token.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= now:
        stored_token.revoked_at = now
        db.commit()

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has expired",
        )

    user = db.get(User, stored_token.user_id)

    if not user or not user.is_active:
        stored_token.revoked_at = now
        db.commit()

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is unavailable",
        )

    # Generate the replacement refresh token.
    new_refresh_token = generate_refresh_token()

    new_token_record = RefreshToken(
        user_id=user.id,
        family_id=stored_token.family_id,
        token_hash=hash_refresh_token(new_refresh_token),
        expires_at=get_refresh_token_expiry(),
    )

    db.add(new_token_record)
    db.flush()

    # Invalidate the old token and link it to its replacement.
    stored_token.revoked_at = now
    stored_token.replaced_by_token_id = new_token_record.id

    db.commit()

    new_access_token = create_access_token(user.id)
    new_csrf_token = secrets.token_urlsafe(32)

    set_auth_cookies(
        response,
        new_refresh_token,
        new_csrf_token,
    )

    return {
        "access_token": new_access_token,
        "token_type": "bearer",
    }


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
)
@handle_auth_database_errors("Could not log out.")
def logout_user(
    response: Response,
    db: Session = Depends(get_db),
    refresh_token: str | None = Cookie(
        default=None,
        alias="refresh_token",
    ),
    csrf_cookie: str | None = Cookie(
        default=None,
        alias="csrf_token",
    ),
    csrf_header: str | None = Header(
        default=None,
        alias="X-CSRF-Token",
    ),
):
    validate_csrf_token(csrf_cookie, csrf_header)

    if refresh_token:
        token_hash = hash_refresh_token(refresh_token)

        stored_token = (
            db.query(RefreshToken)
            .filter(RefreshToken.token_hash == token_hash)
            .first()
        )

        if stored_token:
            now = datetime.now(timezone.utc)

            # Revoke every active token belonging to this login session.
            (
                db.query(RefreshToken)
                .filter(
                    RefreshToken.family_id == stored_token.family_id,
                    RefreshToken.revoked_at.is_(None),
                )
                .update(
                    {"revoked_at": now},
                    synchronize_session=False,
                )
            )

            db.commit()

    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=AUTH_COOKIE_PATH,
        secure=COOKIE_SECURE,
        httponly=True,
        samesite="lax",
    )

    response.delete_cookie(
        key=CSRF_COOKIE_NAME,
        path="/",
        secure=COOKIE_SECURE,
        httponly=False,
        samesite="lax",
    )

    return None
