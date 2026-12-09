import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from sqlalchemy.orm import Session

from app.dependencies.auth import get_current_user
from app.dependencies.database import get_db
from app.dependencies.projects import (
    get_project_membership,
    require_project_roles,
)
from app.models.attachment import Attachment
from app.models.project import Project
from app.models.project_member import ProjectMember, ProjectRole
from app.models.task import Task
from app.models.user import User
from app.services.activity_service import create_activity_log
from app.services.notification_service import create_notification
from app.services.file_storage import delete_stored_file

from app.schemas.projects import (
    ProjectCreate,
    ProjectResponse,
    ProjectUpdate,
    ProjectMemberAdd,
    ProjectMemberRoleUpdate,
    ProjectMemberResponse,
)

router = APIRouter()
logger = logging.getLogger(__name__)


@router.post(
    "/",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_project(
    project_data: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        project = Project(
            name=project_data.name,
            description=project_data.description,
            owner_id=current_user.id,
        )

        db.add(project)
        db.flush()

        membership = ProjectMember(
            project_id=project.id,
            user_id=current_user.id,
            role=ProjectRole.OWNER,
        )

        db.add(membership)

        create_activity_log(
            db=db,
            project_id=project.id,
            user_id=current_user.id,
            action="PROJECT_CREATED",
            description=f'Created project "{project.name}"',
            details={
                "project_name": project.name,
                "description": project.description,
            },
        )

        db.commit()
        db.refresh(project)

        return project

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not create project",
        )


@router.get("/", response_model=list[ProjectResponse])
def get_my_projects(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    projects = (
        db.query(Project)
        .join(
            ProjectMember,
            Project.id == ProjectMember.project_id,
        )
        .filter(ProjectMember.user_id == current_user.id)
        .order_by(Project.created_at.desc())
        .all()
    )

    return projects


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project_details(
    project_id: int,
    db: Session = Depends(get_db),
    membership: ProjectMember = Depends(get_project_membership),
):
    project = db.query(Project).filter(Project.id == project_id).first()

    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    return project


@router.patch("/{project_id}", response_model=ProjectResponse)
def update_project(
    project_id: int,
    project_data: ProjectUpdate,
    db: Session = Depends(get_db),
    membership: ProjectMember = Depends(
        require_project_roles(ProjectRole.OWNER, ProjectRole.MANAGER)
    ),
):
    project = db.query(Project).filter(Project.id == project_id).first()

    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    update_data = project_data.model_dump(exclude_unset=True)

    changes = {}

    for field, new_value in update_data.items():
        old_value = getattr(project, field)

        if old_value != new_value:
            changes[field] = {
                "old": old_value,
                "new": new_value,
            }
            setattr(project, field, new_value)

    try:
        if changes:
            create_activity_log(
                db=db,
                project_id=project_id,
                user_id=membership.user_id,
                action="PROJECT_UPDATED",
                description=f'Updated project "{project.name}"',
                details={
                    "changes": changes,
                },
            )
                        # Notify every other project member about project changes.
        if changes:
            project_members = (
                db.query(ProjectMember.user_id)
                .filter(
                    ProjectMember.project_id == project_id,
                    ProjectMember.user_id != membership.user_id,
                )
                .all()
                )

            changed_fields = ", ".join(sorted(changes.keys()))

            for (recipient_id,) in project_members:
                create_notification(
                    db=db,
                    user_id=recipient_id,
                    actor_id=membership.user_id,
                    project_id=project_id,
                    notification_type="PROJECT_UPDATED",
                    message=(
                        f'Project "{project.name}" was updated. '
                        f"Changed: {changed_fields}."
                    ),
                )

        db.commit()
        db.refresh(project)

        return project

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update project",
        )


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
    membership: ProjectMember = Depends(
        require_project_roles(ProjectRole.OWNER)
    ),
):
    project = db.query(Project).filter(Project.id == project_id).first()

    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    try:
        # Collect filenames before deleting the project because the
        # database cascade will remove the related attachment records.
        attachment_filenames = (
            db.query(Attachment.stored_filename)
            .join(Task, Attachment.task_id == Task.id)
            .filter(Task.project_id == project_id)
            .all()
        )

        stored_filenames = [
            filename for (filename,) in attachment_filenames
        ]

        # Delete the project and its related database records.
        db.delete(project)
        db.commit()

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not delete project",
        )

    # Only delete physical files after the database commit succeeds.
    for stored_filename in stored_filenames:
        try:
            delete_stored_file(stored_filename)
        except OSError:
            logger.exception(
                "Could not delete attachment file '%s' "
                "after deleting project %s",
                stored_filename,
                project_id,
            )

    return None


@router.get(
    "/{project_id}/members",
    response_model=list[ProjectMemberResponse],
)
def get_project_members(
    project_id: int,
    db: Session = Depends(get_db),
    membership: ProjectMember = Depends(get_project_membership),
):
    results = (
        db.query(ProjectMember, User)
        .join(User, User.id == ProjectMember.user_id)
        .filter(ProjectMember.project_id == project_id)
        .order_by(ProjectMember.joined_at.asc())
        .all()
    )

    return [
        {
            "id": project_member.id,
            "user_id": user.id,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "avatar_url": user.avatar_url,
            "role": project_member.role,
            "joined_at": project_member.joined_at,
        }
        for project_member, user in results
    ]
    
@router.post(
    "/{project_id}/members",
    response_model=ProjectMemberResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_project_member(
    project_id: int,
    member_data: ProjectMemberAdd,
    db: Session = Depends(get_db),
    membership: ProjectMember = Depends(
        require_project_roles(ProjectRole.OWNER, ProjectRole.MANAGER)
    ),
):
    user = (
        db.query(User)
        .filter(User.email == member_data.email)
        .first()
    )

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User with this email does not exist",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot add an inactive user",
        )

    if member_data.role == ProjectRole.OWNER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A project cannot have another OWNER through this operation",
        )

    if (
        membership.role == ProjectRole.MANAGER
        and member_data.role != ProjectRole.MEMBER
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Managers can only add members with the MEMBER role",
        )

    existing_membership = (
        db.query(ProjectMember)
        .filter(
            ProjectMember.project_id == project_id,
            ProjectMember.user_id == user.id,
        )
        .first()
    )

    if existing_membership is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member of this project",
        )

    new_membership = ProjectMember(
        project_id=project_id,
        user_id=user.id,
        role=member_data.role,
    )

    try:
        db.add(new_membership)
        db.flush()

        create_activity_log(
            db=db,
            project_id=project_id,
            user_id=membership.user_id,
            action="PROJECT_MEMBER_ADDED",
            description=f"Added {user.email} to the project",
            details={
                "member_user_id": user.id,
                "email": user.email,
                "role": member_data.role.value,
            },
        )
        project = db.query(Project).filter(
            Project.id == project_id
        ).first()

        create_notification(
            db=db,
            user_id=user.id,
            actor_id=membership.user_id,
            project_id=project_id,
            notification_type="PROJECT_MEMBER_ADDED",
            message=(
                f'You were added to project "{project.name}" '
                f"with the {member_data.role.value} role."
            ),
        )

        db.commit()
        db.refresh(new_membership)
        
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member of this project",
        )

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not add project member",
        )

    return {
        "id": new_membership.id,
        "user_id": user.id,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "avatar_url": user.avatar_url,
        "role": new_membership.role,
        "joined_at": new_membership.joined_at,
    }
    
    
@router.patch(
    "/{project_id}/members/{user_id}",
    response_model=ProjectMemberResponse,
)
def update_project_member_role(
    project_id: int,
    user_id: int,
    role_data: ProjectMemberRoleUpdate,
    db: Session = Depends(get_db),
    membership: ProjectMember = Depends(
        require_project_roles(ProjectRole.OWNER)
    ),
):
    target_membership = (
        db.query(ProjectMember)
        .filter(
            ProjectMember.project_id == project_id,
            ProjectMember.user_id == user_id,
        )
        .first()
    )

    if target_membership is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project member not found",
        )

    if target_membership.role == ProjectRole.OWNER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The project owner's role cannot be changed",
        )

    if role_data.role == ProjectRole.OWNER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot assign the OWNER role through this operation",
        )

    old_role = target_membership.role

    if old_role == role_data.role:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Member already has this role",
        )

    target_membership.role = role_data.role

    try:
        create_activity_log(
            db=db,
            project_id=project_id,
            user_id=membership.user_id,
            action="PROJECT_MEMBER_ROLE_CHANGED",
            description=(
                f"Changed member {user_id}'s role "
                f"from {old_role.value} to {role_data.role.value}"
            ),
            details={
                "member_user_id": user_id,
                "old_role": old_role.value,
                "new_role": role_data.role.value,
            },
        )
        project = db.query(Project).filter(
            Project.id == project_id
        ).first()

        create_notification(
            db=db,
            user_id=user_id,
            actor_id=membership.user_id,
            project_id=project_id,
            notification_type="PROJECT_MEMBER_ROLE_CHANGED",
            message=(
                f'Your role in project "{project.name}" '
                f"was changed from {old_role.value} "
                f"to {role_data.role.value}."
            ),
        )

        db.commit()
        db.refresh(target_membership)

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update project member role",
        )

    user = db.query(User).filter(User.id == user_id).first()

    return {
        "id": target_membership.id,
        "user_id": user.id,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "avatar_url": user.avatar_url,
        "role": target_membership.role,
        "joined_at": target_membership.joined_at,
    }


@router.delete(
    "/{project_id}/members/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_project_member(
    project_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    membership: ProjectMember = Depends(
        require_project_roles(ProjectRole.OWNER, ProjectRole.MANAGER)
    ),
):
    target_membership = (
        db.query(ProjectMember)
        .filter(
            ProjectMember.project_id == project_id,
            ProjectMember.user_id == user_id,
        )
        .first()
    )

    if target_membership is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project member not found",
        )

    if target_membership.role == ProjectRole.OWNER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The project owner cannot be removed",
        )

    if (
        membership.role == ProjectRole.MANAGER
        and target_membership.role != ProjectRole.MEMBER
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Managers can only remove members with the MEMBER role",
        )

    try:
        create_activity_log(
            db=db,
            project_id=project_id,
            user_id=membership.user_id,
            action="PROJECT_MEMBER_REMOVED",
            description=(
                f"Removed user {user_id} from the project"
            ),
            details={
                "member_user_id": user_id,
                "previous_role": target_membership.role.value,
            },
        )
        
        project = db.query(Project).filter(
            Project.id == project_id
        ).first()

        create_notification(
            db=db,
            user_id=user_id,
            actor_id=membership.user_id,
            project_id=project_id,
            notification_type="PROJECT_MEMBER_REMOVED",
            message=(
                f'You were removed from project "{project.name}".'
            ),
        )
        

        db.delete(target_membership)
        db.commit()

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not remove project member",
        )

    return None