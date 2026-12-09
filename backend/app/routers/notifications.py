
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.dependencies.auth import get_current_user
from app.dependencies.database import get_db
from app.models.notification import Notification
from app.models.user import User
from app.schemas.notifications import NotificationResponse

import logging

from sqlalchemy.exc import SQLAlchemyError

router = APIRouter(
    prefix="/notifications",
    tags=["Notifications"],
)
logger = logging.getLogger(__name__)


# Retrieve notifications belonging to the logged-in user.
@router.get("/", response_model=list[NotificationResponse])
def list_notifications(
    unread_only: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Notification).filter(
        Notification.user_id == current_user.id
    )

    if unread_only:
        query = query.filter(Notification.is_read.is_(False))

    return query.order_by(
        Notification.created_at.desc()
    ).all()


# Mark one notification as read.
@router.patch(
    "/{notification_id}/read",
    response_model=NotificationResponse,
)
def mark_notification_as_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id,
    ).first()

    if not notification:
        raise HTTPException(
            status_code=404,
            detail="Notification not found.",
        )

    if not notification.is_read:
        notification.is_read = True
        notification.read_at = datetime.now(timezone.utc)

        try:
            db.commit()
            db.refresh(notification)

        except SQLAlchemyError:
            db.rollback()
            logger.exception(
                "Database error while marking notification as read"
            )

            raise HTTPException(
                status_code=500,
                detail="Could not update notification.",
            )

    return notification


# Mark all unread notifications as read.
@router.patch("/read-all")
def mark_all_notifications_as_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    
    try:
        updated_count = db.query(Notification).filter(
            Notification.user_id == current_user.id,
            Notification.is_read.is_(False),
        ).update(
            {
                Notification.is_read: True,
                Notification.read_at: datetime.now(timezone.utc),
            },
            synchronize_session=False,
        )

        db.commit()

    except SQLAlchemyError:
        db.rollback()
        logger.exception(
            "Database error while marking all notifications as read"
        )

        raise HTTPException(
            status_code=500,
            detail="Could not update notifications.",
        )

    return {"updated_count": updated_count}
