
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from datetime import datetime, timezone

from app.dependencies.auth import get_current_user
from app.dependencies.database import get_db
from app.dependencies.projects import get_project_membership,require_project_roles
from app.dependencies.tasks import get_project_task

from app.models.project_member import ProjectMember,ProjectRole
from app.models.task import Task,TaskPriority, TaskStatus
from app.models.user import User

from app.schemas.tasks import TaskCreate, TaskResponse, TaskUpdate, TaskListResponse

from app.services.activity_service import create_activity_log
from app.services.notification_service import create_notification

import logging

from math import ceil
from typing import Literal

from app.models.attachment import Attachment
from app.services.file_storage import delete_stored_file

from functools import wraps

from sqlalchemy.exc import SQLAlchemyError



router = APIRouter()
logger = logging.getLogger(__name__)
def handle_database_errors(error_message: str):
    """
    Catch database errors in a route, roll back its transaction,
    log the exception, and return a safe HTTP 500 response.
    """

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
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED,
)
@handle_database_errors("Could not create task")
def create_task(
    project_id: int,
    task_data: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMember = Depends(get_project_membership),
):
    # If an assignee is provided, verify project membership.
    if task_data.assignee_id is not None:
        assignee_membership = (
            db.query(ProjectMember)
            .filter(
                ProjectMember.project_id == project_id,
                ProjectMember.user_id == task_data.assignee_id,
            )
            .first()
        )

        if assignee_membership is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Assignee must be a member of this project",
            )

    task = Task(
        project_id=project_id,
        title=task_data.title,
        description=task_data.description,
        priority=task_data.priority,
        assignee_id=task_data.assignee_id,
        due_date=task_data.due_date,
        creator_id=current_user.id,
    )

    db.add(task)
    db.flush()
    
    create_activity_log(
        db=db,
        project_id=project_id,
        user_id=current_user.id,
        task_id=task.id,
        action="TASK_CREATED",
        description=f'Created task "{task.title}"',
        details={
            "title": task.title,
            "priority": task.priority.value,
            "assignee_id": task.assignee_id,
        },
    )
    # Notify the assignee, but don't notify the creator
    # if they assigned the task to themselves.
    if task.assignee_id is not None and task.assignee_id != current_user.id:
        create_notification(
            db=db,
            user_id=task.assignee_id,
            actor_id=current_user.id,
            project_id=project_id,
            task_id=task.id,
            notification_type="TASK_ASSIGNED",
            message=f'You have been assigned a task: {task.title}',
        )
    db.commit()
    db.refresh(task)
    return task  

 



@router.get("/", response_model=TaskListResponse)
def get_project_tasks(
    project_id: int,
    status_filter: TaskStatus | None = None,
    priority_filter: TaskPriority | None = None,
    assignee_id: int | None = Query(default=None, gt=0),
    search: str | None = Query(default=None, min_length=1, max_length=100),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    sort_by: Literal[
        "created_at", "due_date", "priority", "title"
    ] = "created_at",
    sort_order: Literal["asc", "desc"] = "desc",
    db: Session = Depends(get_db),
    membership: ProjectMember = Depends(get_project_membership),
):
    query = db.query(Task).filter(
        Task.project_id == project_id
    )

    # Apply status filter.
    if status_filter is not None:
        query = query.filter(Task.status == status_filter)

    # Apply priority filter.
    if priority_filter is not None:
        query = query.filter(Task.priority == priority_filter)

    # Apply assignee filter.
    if assignee_id is not None:
        query = query.filter(Task.assignee_id == assignee_id)

    # Search task titles and descriptions.
    if search is not None:
        search_term = f"%{search.strip()}%"
        query = query.filter(
            Task.title.ilike(search_term)
            | Task.description.ilike(search_term)
        )

    # Count matching records before pagination.
    total = query.count()

    # Only allow sorting by explicitly approved model columns.
    sort_column = getattr(Task, sort_by)

    if sort_order == "asc":
        query = query.order_by(sort_column.asc(), Task.id.asc())
    else:
        query = query.order_by(sort_column.desc(), Task.id.desc())

    # Calculate the number of records to skip.
    offset = (page - 1) * limit

    tasks = query.offset(offset).limit(limit).all()

    total_pages = ceil(total / limit) if total > 0 else 0

    return {
        "items": tasks,
        "total": total,
        "page": page,
        "limit": limit,
        "total_pages": total_pages,
    }



@router.get("/{task_id}", response_model=TaskResponse)
def get_task_details(
    task: Task = Depends(get_project_task),
):
    return task





@router.patch("/{task_id}", response_model=TaskResponse)
@handle_database_errors("Could not update task")
def update_task(
    project_id: int,
    task_data: TaskUpdate,
    task: Task = Depends(get_project_task),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    update_data = task_data.model_dump(exclude_unset=True)

    # Validate the assignee if the field was provided.
    if "assignee_id" in update_data:
        assignee_id = update_data["assignee_id"]

        if assignee_id is not None:
            membership = (
                db.query(ProjectMember)
                .filter(
                    ProjectMember.project_id == project_id,
                    ProjectMember.user_id == assignee_id,
                )
                .first()
            )

            if membership is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Assignee must be a member of this project",
                )

    # Capture the original values before modifying the task.
    old_status = task.status
    old_priority = task.priority
    old_assignee_id = task.assignee_id

    # Identify fields whose values actually change.
    changed_fields = {
        field: value
        for field, value in update_data.items()
        if getattr(task, field) != value
    }

    # Update completion timestamp only when status actually changes.
    if "status" in changed_fields:
        new_status = changed_fields["status"]

        if new_status == TaskStatus.DONE:
            task.completed_at = datetime.now(timezone.utc)
        else:
            task.completed_at = None

    # Apply the actual changes.
    for field, value in changed_fields.items():
        setattr(task, field, value)

    # Record status change.
    if "status" in changed_fields:
        create_activity_log(
            db=db,
            project_id=project_id,
            user_id=current_user.id,
            task_id=task.id,
            action="TASK_STATUS_CHANGED",
            description=(
                f"Changed task status from "
                f"{old_status.value} to {task.status.value}"
            ),
            details={
                "old_status": old_status.value,
                "new_status": task.status.value,
            },
        )

    # Record priority change.
    if "priority" in changed_fields:
        create_activity_log(
            db=db,
            project_id=project_id,
            user_id=current_user.id,
            task_id=task.id,
            action="TASK_PRIORITY_CHANGED",
            description=(
                f"Changed task priority from "
                f"{old_priority.value} to {task.priority.value}"
            ),
            details={
                "old_priority": old_priority.value,
                "new_priority": task.priority.value,
            },
        )

    # Record reassignment.
    if "assignee_id" in changed_fields:
        create_activity_log(
            db=db,
            project_id=project_id,
            user_id=current_user.id,
            task_id=task.id,
            action="TASK_ASSIGNED",
            description=(
                f"Changed task assignee from "
                f"{old_assignee_id} to {task.assignee_id}"
            ),
            details={
                "old_assignee_id": old_assignee_id,
                "new_assignee_id": task.assignee_id,
            },
        )

        # Notify the new assignee, unless they performed the update.
        if (
            task.assignee_id is not None
            and task.assignee_id != current_user.id
        ):
            create_notification(
                db=db,
                user_id=task.assignee_id,
                actor_id=current_user.id,
                project_id=project_id,
                task_id=task.id,
                notification_type="TASK_ASSIGNED",
                message=f"You have been assigned a task: {task.title}",
            )

    # Record other changes, such as title, description or due date.
    other_changed_fields = (
        set(changed_fields.keys())
        - {"status", "priority", "assignee_id"}
    )

    if other_changed_fields:
        create_activity_log(
            db=db,
            project_id=project_id,
            user_id=current_user.id,
            task_id=task.id,
            action="TASK_UPDATED",
            description=(
                "Updated task fields: "
                + ", ".join(sorted(other_changed_fields))
            ),
            details={
                "changed_fields": sorted(other_changed_fields),
            },
        )

    # Notify relevant task participants about status changes.
    if "status" in changed_fields:
        recipients = {
            task.creator_id,
            task.assignee_id,
        }

        recipients.discard(None)
        recipients.discard(current_user.id)

        for recipient_id in recipients:
            create_notification(
                db=db,
                user_id=recipient_id,
                actor_id=current_user.id,
                project_id=project_id,
                task_id=task.id,
                notification_type="TASK_STATUS_CHANGED",
                message=(
                    f'The status of "{task.title}" changed '
                    f"to {task.status.value}."
                ),
            )

    # Notify relevant task participants about priority changes.
    if "priority" in changed_fields:
        recipients = {
            task.creator_id,
            task.assignee_id,
        }

        recipients.discard(None)
        recipients.discard(current_user.id)

        for recipient_id in recipients:
            create_notification(
                db=db,
                user_id=recipient_id,
                actor_id=current_user.id,
                project_id=project_id,
                task_id=task.id,
                notification_type="TASK_PRIORITY_CHANGED",
                message=(
                    f'The priority of "{task.title}" changed '
                    f"to {task.priority.value}."
                ),
            )

    db.commit()
    db.refresh(task)

    return task


@router.delete(
    "/{task_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
@handle_database_errors("Could not delete task")
def delete_task(
    task: Task = Depends(get_project_task),
    db: Session = Depends(get_db),
    membership: ProjectMember = Depends(
        require_project_roles(ProjectRole.OWNER, ProjectRole.MANAGER)
    ),
):
    # Retrieve attachment filenames before deleting the task.
    attachments = (
        db.query(Attachment)
        .filter(Attachment.task_id == task.id)
        .all()
    )

    stored_filenames = [
        attachment.stored_filename
        for attachment in attachments
    ]

    # Delete the task and its related database records.
    db.delete(task)
    db.commit()

    # Delete physical files after the database transaction succeeds.
    for stored_filename in stored_filenames:
        try:
            delete_stored_file(stored_filename)
        except OSError:
            # Log failed cleanup so it can be investigated later.
            logger.exception(
                "Failed to delete attachment file: %s",
                stored_filename,
            )

    return None
