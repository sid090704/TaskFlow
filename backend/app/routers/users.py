
from pathlib import Path
from urllib.parse import urlparse

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

import logging
from sqlalchemy.exc import SQLAlchemyError

from app.dependencies.auth import get_current_user
from app.dependencies.database import get_db
from app.models.user import User
from app.schemas.auth import UserResponse
from app.schemas.users import UserProfileUpdate
from app.services.avatar_storage import (
    delete_avatar,
    get_avatar_url,
    save_avatar,
    AVATAR_DIR,
)

router = APIRouter()
logger = logging.getLogger(__name__)

def get_avatar_filename(avatar_url: str | None) -> str | None:
    if not avatar_url:
        return None

    return Path(urlparse(avatar_url).path).name


@router.get("/me", response_model=UserResponse)
def get_my_profile(
    current_user: User = Depends(get_current_user),
):
    return current_user


@router.patch("/me", response_model=UserResponse)
def update_my_profile(
    profile_data: UserProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    update_data = profile_data.model_dump()

    for field, value in update_data.items():
        setattr(current_user, field, value)

    try:
        db.commit()
        db.refresh(current_user)

    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while updating user profile")

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update profile.",
        )

    return current_user


@router.post("/me/avatar", response_model=UserResponse)
async def upload_my_avatar(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        stored_filename = await save_avatar(file)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    previous_filename = get_avatar_filename(current_user.avatar_url)

    current_user.avatar_url = get_avatar_url(stored_filename)

    try:
        db.commit()
        db.refresh(current_user)
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while updating profile avatar")

        try:
            delete_avatar(stored_filename)
        except OSError:
            logger.exception(
                "Could not clean up newly uploaded avatar after database failure"
            )

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update profile avatar.",
        )
    # Delete the previous image only after the new one is saved
    # and the database update succeeds.
    if previous_filename and previous_filename != stored_filename:
        try:
            delete_avatar(previous_filename)
        except OSError:
            logger.exception(
                "Could not delete previous avatar file: %s", 
                previous_filename,
            )

    return current_user


@router.delete("/me/avatar", response_model=UserResponse)
def remove_my_avatar(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    previous_filename = get_avatar_filename(current_user.avatar_url)

    if not previous_filename:
        return current_user

    current_user.avatar_url = None

    try:
        db.commit()
        db.refresh(current_user)
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database error while removing profile avatar")

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not remove profile avatar.",
        )

    try:
        delete_avatar(previous_filename)
    except OSError:
        logger.exception(
            "Could not delete removed avatar file: %s", 
            previous_filename,
        )

    return current_user


@router.get("/{user_id}/avatar")
def get_user_avatar(
    user_id: int,
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)

    if not user or not user.avatar_url:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Avatar not found.",
        )

    filename = get_avatar_filename(user.avatar_url)

    if not filename:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Avatar not found.",
        )

    file_path = AVATAR_DIR / filename

    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Avatar file not found.",
        )

    return FileResponse(file_path)
