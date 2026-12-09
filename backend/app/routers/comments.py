
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.dependencies.auth import get_current_user
from app.dependencies.database import get_db
from app.dependencies.tasks import get_project_task

from app.models.comment import Comment
from app.models.task import Task
from app.models.user import User

from app.schemas.comments import (
    CommentCreate,
    CommentResponse,
    CommentUpdate,
)

from app.services.activity_service import create_activity_log
from app.services.notification_service import create_notification
import logging
from functools import wraps

from sqlalchemy.exc import SQLAlchemyError


router = APIRouter()
logger = logging.getLogger(__name__)


def handle_database_errors(error_message: str):
    def decorator(endpoint):
        @wraps(endpoint)
        def wrapper(*args, **kwargs):
            db = kwargs.get("db")

            try:
                return endpoint(*args, **kwargs)

            except SQLAlchemyError:
                if db is not None:
                    db.rollback()

                logger.exception(
                    "Database error in %s",
                    endpoint.__name__,
                )

                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=error_message,
                )

        return wrapper

    return decorator

@router.post(
    "/",
    response_model=CommentResponse,
    status_code=status.HTTP_201_CREATED,
)
@handle_database_errors("Could not create comment")
def create_comment(
    project_id: int,
    task_id: int,
    comment_data: CommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    task: Task = Depends(get_project_task),
):
    # Create the comment.
    comment = Comment(
        task_id=task.id,
        user_id=current_user.id,
        content=comment_data.content,
    )

    db.add(comment)

    # Generate the comment ID before committing.
    db.flush()

    # Record the comment creation in the project activity log.
    create_activity_log(
        db=db,
        project_id=project_id,
        user_id=current_user.id,
        task_id=task.id,
        action="COMMENT_CREATED",
        description=f'Added a comment to task "{task.title}"',
        details={
            "comment_id": comment.id,
        },
    )

    # Identify the task participants who should receive notifications.
    recipients = {
        task.creator_id,
        task.assignee_id,
    }

    # Remove empty values and the person who wrote the comment.
    recipients.discard(None)
    recipients.discard(current_user.id)

    # Notify the remaining participants.
    for recipient_id in recipients:
        create_notification(
            db=db,
            user_id=recipient_id,
            actor_id=current_user.id,
            project_id=project_id,
            task_id=task.id,
            notification_type="COMMENT_CREATED",
            message=f'New comment on task "{task.title}"',
        )

    # Save the comment, activity log and notifications together.
    db.commit()
    db.refresh(comment)

    return comment


@router.get("/", response_model=list[CommentResponse])
def get_task_comments(
    project_id: int,
    task_id: int,
    db: Session = Depends(get_db),
    task: Task = Depends(get_project_task),
):
    comments = (
        db.query(Comment)
        .filter(Comment.task_id == task.id)
        .order_by(Comment.created_at.asc())
        .all()
    )

    return comments



@router.patch("/{comment_id}", response_model=CommentResponse)
@handle_database_errors("Could not update comment")
def update_comment(
    project_id: int,
    comment_id: int,
    comment_data: CommentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    task: Task = Depends(get_project_task),
):
    comment = (
        db.query(Comment)
        .filter(
            Comment.id == comment_id,
            Comment.task_id == task.id,
        )
        .first()
    )

    if comment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found",
        )

    # Only the comment author can edit it.
    if comment.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only edit your own comments",
        )

    # Capture the original content before updating.
    old_content = comment.content
    new_content = comment_data.content

    # Only record an activity if the content actually changes.
    if old_content != new_content:
        comment.content = new_content

        create_activity_log(
            db=db,
            project_id=project_id,
            user_id=current_user.id,
            task_id=task.id,
            action="COMMENT_UPDATED",
            description=f'Updated a comment on task "{task.title}"',
            details={
                "comment_id": comment.id,
                "old_content": old_content,
                "new_content": new_content,
            },
        )

    db.commit()
    db.refresh(comment)

    return comment




@router.delete(
    "/{comment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
@handle_database_errors("Could not delete comment")
def delete_comment(
    project_id: int,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    task: Task = Depends(get_project_task),
):
    comment = (
        db.query(Comment)
        .filter(
            Comment.id == comment_id,
            Comment.task_id == task.id,
        )
        .first()
    )

    if comment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found",
        )

    # Only the comment author can delete it.
    if comment.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own comments",
        )

    # Capture comment information before deleting it.
    comment_id_to_log = comment.id
    deleted_content = comment.content

    # Record the deletion in the project activity log.
    create_activity_log(
        db=db,
        project_id=project_id,
        user_id=current_user.id,
        task_id=task.id,
        action="COMMENT_DELETED",
        description=f'Deleted a comment from task "{task.title}"',
        details={
            "comment_id": comment_id_to_log,
            "deleted_content": deleted_content,
        },
    )

    # Delete the comment.
    db.delete(comment)

    # Save both changes in the same transaction.
    db.commit()

    return None
