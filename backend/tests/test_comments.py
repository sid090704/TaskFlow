from app.models.activity_log import ActivityLog
from app.models.notification import Notification
from sqlalchemy.exc import SQLAlchemyError
from app.models.comment import Comment

def register_and_login(client, email):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "TestPassword123!",
            "first_name": "Test",
            "last_name": "User",
        },
    )
    assert response.status_code == 201

    response = client.post(
        "/api/v1/auth/login",
        json={
            "email": email,
            "password": "TestPassword123!",
        },
    )
    assert response.status_code == 200

    return response.json()["access_token"]


def create_project(client, token):
    response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {token}"},
        json={"name": "Comment Test Project"},
    )
    assert response.status_code == 201
    return response.json()["id"]


def create_task(client, token, project_id):
    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": "Comment Test Task"},
    )
    assert response.status_code == 201
    return response.json()["id"]


def create_comment(client, token, project_id, task_id):
    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/",
        headers={"Authorization": f"Bearer {token}"},
        json={"content": "This is a test comment"},
    )
    assert response.status_code == 201
    return response.json()


def test_user_can_create_comment(client):
    token = register_and_login(client, "commentcreate@example.com")
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    comment = create_comment(client, token, project_id, task_id)

    assert comment["content"] == "This is a test comment"
    assert comment["task_id"] == task_id


def test_user_can_list_comments(client):
    token = register_and_login(client, "commentlist@example.com")
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    create_comment(client, token, project_id, task_id)

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert len(response.json()) == 1


def test_user_can_update_own_comment(client):
    token = register_and_login(client, "commentupdate@example.com")
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    comment = create_comment(client, token, project_id, task_id)

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/{comment['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"content": "Updated comment"},
    )

    assert response.status_code == 200
    assert response.json()["content"] == "Updated comment"


def test_user_can_delete_own_comment(client):
    token = register_and_login(client, "commentdelete@example.com")
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    comment = create_comment(client, token, project_id, task_id)

    response = client.delete(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/{comment['id']}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 204


def test_user_cannot_edit_another_users_comment(client, db_session):
    owner_token = register_and_login(
        client, "commentowner@example.com"
    )
    member_token = register_and_login(
        client, "commentmember@example.com"
    )

    project_id = create_project(client, owner_token)
    task_id = create_task(client, owner_token, project_id)

    # Add the second user to the project.
    member_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {member_token}"},
    ).json()["id"]

    from app.models.project_member import ProjectMember, ProjectRole

    db_session.add(
        ProjectMember(
            project_id=project_id,
            user_id=member_id,
            role=ProjectRole.MEMBER,
        )
    )
    db_session.commit()

    comment = create_comment(
        client, owner_token, project_id, task_id
    )

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/{comment['id']}",
        headers={"Authorization": f"Bearer {member_token}"},
        json={"content": "Trying to edit someone else's comment"},
    )

    assert response.status_code == 403

def test_comment_creation_creates_activity_log(client, db_session):
    token = register_and_login(
        client, "commentactivity@example.com"
    )
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    comment = create_comment(
        client, token, project_id, task_id
    )

    activity = (
        db_session.query(ActivityLog)
        .filter(
            ActivityLog.project_id == project_id,
            ActivityLog.task_id == task_id,
            ActivityLog.action == "COMMENT_CREATED",
        )
        .first()
    )

    assert activity is not None
    assert activity.details["comment_id"] == comment["id"]
    
def test_comment_creation_notifies_task_creator(
    client, db_session
):
    owner_token = register_and_login(
        client, "commentnotifyowner@example.com"
    )
    member_token = register_and_login(
        client, "commentnotifymember@example.com"
    )

    project_id = create_project(client, owner_token)
    task_id = create_task(client, owner_token, project_id)

    # Get the member's database ID.
    member_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {member_token}"},
    ).json()["id"]

    # Add the member to the project.
    from app.models.project_member import ProjectMember, ProjectRole

    db_session.add(
        ProjectMember(
            project_id=project_id,
            user_id=member_id,
            role=ProjectRole.MEMBER,
        )
    )
    db_session.commit()

    # The member writes a comment on the owner's task.
    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/",
        headers={"Authorization": f"Bearer {member_token}"},
        json={"content": "Here is my update"},
    )

    assert response.status_code == 201

    # The task creator should receive a notification.
    owner_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {owner_token}"},
    ).json()["id"]

    notification = (
        db_session.query(Notification)
        .filter(
            Notification.user_id == owner_id,
            Notification.task_id == task_id,
            Notification.notification_type == "COMMENT_CREATED",
        )
        .first()
    )

    assert notification is not None
    assert notification.actor_id == member_id

def test_comment_author_does_not_receive_own_notification(
    client, db_session
):
    token = register_and_login(
        client, "commentselfnotify@example.com"
    )
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    user_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {token}"},
    ).json()["id"]

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/",
        headers={"Authorization": f"Bearer {token}"},
        json={"content": "My own comment"},
    )

    assert response.status_code == 201

    notification_count = (
        db_session.query(Notification)
        .filter(
            Notification.user_id == user_id,
            Notification.task_id == task_id,
            Notification.notification_type == "COMMENT_CREATED",
        )
        .count()
    )

    assert notification_count == 0 
    
def test_comment_update_creates_activity_log(client, db_session):
    from app.models.activity_log import ActivityLog

    token = register_and_login(
        client, "commentupdateactivity@example.com"
    )
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    comment = create_comment(
        client, token, project_id, task_id
    )

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/{comment['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"content": "My updated comment"},
    )

    assert response.status_code == 200

    activity = (
        db_session.query(ActivityLog)
        .filter(
            ActivityLog.task_id == task_id,
            ActivityLog.action == "COMMENT_UPDATED",
        )
        .first()
    )

    assert activity is not None
    assert activity.details["comment_id"] == comment["id"]
    assert activity.details["old_content"] == "This is a test comment"
    assert activity.details["new_content"] == "My updated comment"
    
def test_comment_deletion_creates_activity_log(client, db_session):
    from app.models.activity_log import ActivityLog

    token = register_and_login(
        client, "commentdeleteactivity@example.com"
    )
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    comment = create_comment(
        client, token, project_id, task_id
    )

    response = client.delete(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/{comment['id']}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 204

    activity = (
        db_session.query(ActivityLog)
        .filter(
            ActivityLog.task_id == task_id,
            ActivityLog.action == "COMMENT_DELETED",
        )
        .first()
    )

    assert activity is not None
    assert activity.details["comment_id"] == comment["id"]
    assert activity.details["deleted_content"] == "This is a test comment"

def test_unchanged_comment_does_not_create_activity_log(
    client, db_session
):
    from app.models.activity_log import ActivityLog

    token = register_and_login(
        client, "commentunchanged@example.com"
    )
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    comment = create_comment(
        client, token, project_id, task_id
    )

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/{comment['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"content": "This is a test comment"},
    )

    assert response.status_code == 200

    activity_count = (
        db_session.query(ActivityLog)
        .filter(
            ActivityLog.task_id == task_id,
            ActivityLog.action == "COMMENT_UPDATED",
        )
        .count()
    )

    assert activity_count == 0
    
def test_comment_response_includes_author_details(client):
    token = register_and_login(
        client, "commentauthor@example.com"
    )
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    comment = create_comment(
        client, token, project_id, task_id
    )

    assert comment["user_id"] == comment["author"]["id"]
    assert comment["author"]["first_name"] == "Test"
    assert comment["author"]["last_name"] == "User"

    # Verify the comment-list response too.
    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200

    listed_comment = response.json()[0]

    assert listed_comment["author"]["id"] == comment["user_id"]
    assert listed_comment["author"]["first_name"] == "Test"

def test_comment_creation_rejects_whitespace_content(client):
    token = register_and_login(
        client, "whitespacecomment@example.com"
    )
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/",
        headers={"Authorization": f"Bearer {token}"},
        json={"content": "     \n   "},
    )

    assert response.status_code == 422


def test_comment_creation_trims_content(client):
    token = register_and_login(
        client, "trimcomment@example.com"
    )
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/",
        headers={"Authorization": f"Bearer {token}"},
        json={"content": "  This is a comment  "},
    )

    assert response.status_code == 201
    assert response.json()["content"] == "This is a comment"

def test_comment_creation_rolls_back_on_database_error(
    client, db_session, monkeypatch
):
    token = register_and_login(
        client, "commentrollback@example.com"
    )
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    def raise_database_error(**kwargs):
        raise SQLAlchemyError("Simulated database failure")

    monkeypatch.setattr(
        "app.routers.comments.create_activity_log",
        raise_database_error,
    )

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/",
        headers={"Authorization": f"Bearer {token}"},
        json={"content": "This comment should roll back"},
    )

    assert response.status_code == 500
    assert response.json()["detail"] == "Could not create comment"

    comment = (
        db_session.query(Comment)
        .filter_by(content="This comment should roll back")
        .first()
    )

    assert comment is None