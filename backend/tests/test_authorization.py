
from app.models.project_member import ProjectMember, ProjectRole
from app.models.user import User
from app.services import file_storage
from app.models.attachment import Attachment

PASSWORD = "TestPassword123!"


def register_and_login(client, email):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": PASSWORD,
            "first_name": "Test",
            "last_name": "User",
        },
    )
    assert response.status_code == 201

    response = client.post(
        "/api/v1/auth/login",
        json={
            "email": email,
            "password": PASSWORD,
        },
    )
    assert response.status_code == 200

    return response.json()["access_token"]


def headers(token):
    return {"Authorization": f"Bearer {token}"}


def create_project(client, token):
    response = client.post(
        "/api/v1/projects/",
        headers=headers(token),
        json={"name": "Authorization Test Project"},
    )
    assert response.status_code == 201
    return response.json()["id"]


def get_user_id(client, token):
    response = client.get(
        "/api/v1/users/me",
        headers=headers(token),
    )
    assert response.status_code == 200
    return response.json()["id"]


def add_member(db_session, project_id, user_id, role):
    db_session.add(
        ProjectMember(
            project_id=project_id,
            user_id=user_id,
            role=role,
        )
    )
    db_session.commit()


def create_task(client, token, project_id):
    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers=headers(token),
        json={"title": "Authorization Test Task"},
    )
    assert response.status_code == 201
    return response.json()["id"]


def create_label(client, token, project_id):
    response = client.post(
        f"/api/v1/projects/{project_id}/labels/",
        headers=headers(token),
        json={
            "name": "Authorization",
            "color": "#6254E7",
        },
    )
    assert response.status_code == 201
    return response.json()["id"]


def test_member_cannot_update_or_delete_project_label(
    client,
    db_session,
):
    owner_token = register_and_login(
        client, "authlabelowner@example.com"
    )
    member_token = register_and_login(
        client, "authlabelmember@example.com"
    )

    project_id = create_project(client, owner_token)
    member_id = get_user_id(client, member_token)

    add_member(
        db_session,
        project_id,
        member_id,
        ProjectRole.MEMBER,
    )

    label_id = create_label(client, owner_token, project_id)

    update_response = client.patch(
        f"/api/v1/projects/{project_id}/labels/{label_id}",
        headers=headers(member_token),
        json={"name": "Changed Label"},
    )

    delete_response = client.delete(
        f"/api/v1/projects/{project_id}/labels/{label_id}",
        headers=headers(member_token),
    )

    assert update_response.status_code == 403
    assert delete_response.status_code == 403

    # Confirm the label still exists and was not changed.
    list_response = client.get(
        f"/api/v1/projects/{project_id}/labels/",
        headers=headers(owner_token),
    )

    assert list_response.status_code == 200
    assert len(list_response.json()) == 1
    assert list_response.json()[0]["name"] == "Authorization"


def test_manager_can_delete_task(
    client,
    db_session,
):
    owner_token = register_and_login(
        client, "authmanagerowner@example.com"
    )
    manager_token = register_and_login(
        client, "authmanager@example.com"
    )

    project_id = create_project(client, owner_token)
    manager_id = get_user_id(client, manager_token)

    add_member(
        db_session,
        project_id,
        manager_id,
        ProjectRole.MANAGER,
    )

    task_id = create_task(client, owner_token, project_id)

    response = client.delete(
        f"/api/v1/projects/{project_id}/tasks/{task_id}",
        headers=headers(manager_token),
    )

    assert response.status_code == 204



def test_manager_can_delete_attachment(
    client,
    db_session,
    monkeypatch,
    tmp_path,
):
    monkeypatch.setattr(
        file_storage,
        "UPLOAD_DIR",
        tmp_path,
    )

    owner_token = register_and_login(
        client, "authattachmentowner@example.com"
    )
    manager_token = register_and_login(
        client, "authattachmentmanager@example.com"
    )

    project_id = create_project(client, owner_token)
    manager_id = get_user_id(client, manager_token)

    add_member(
        db_session,
        project_id,
        manager_id,
        ProjectRole.MANAGER,
    )

    task_id = create_task(client, owner_token, project_id)

    upload_response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/",
        headers=headers(owner_token),
        files={
            "file": (
                "authorization.txt",
                b"Authorization test attachment",
                "text/plain",
            )
        },
    )

    assert upload_response.status_code == 201
    attachment_id = upload_response.json()["id"]

    # Retrieve the internal filename directly from the database.
    attachment = db_session.query(Attachment).filter(
        Attachment.id == attachment_id
    ).first()

    assert attachment is not None

    stored_file = tmp_path / attachment.stored_filename
    assert stored_file.exists()

    # A manager should be allowed to delete another member's attachment.
    delete_response = client.delete(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/{attachment_id}",
        headers=headers(manager_token),
    )

    assert delete_response.status_code == 204
    assert not stored_file.exists()

    # Confirm the attachment metadata was also deleted.
    assert (
        db_session.query(Attachment)
        .filter(Attachment.id == attachment_id)
        .first()
        is None
    )



def test_manager_cannot_remove_another_manager(
    client,
    db_session,
):
    owner_token = register_and_login(
        client, "authrolesowner@example.com"
    )
    manager_one_token = register_and_login(
        client, "authrolesmanager1@example.com"
    )
    manager_two_token = register_and_login(
        client, "authrolesmanager2@example.com"
    )

    project_id = create_project(client, owner_token)

    manager_one_id = get_user_id(client, manager_one_token)
    manager_two_id = get_user_id(client, manager_two_token)

    add_member(
        db_session,
        project_id,
        manager_one_id,
        ProjectRole.MANAGER,
    )
    add_member(
        db_session,
        project_id,
        manager_two_id,
        ProjectRole.MANAGER,
    )

    response = client.delete(
        f"/api/v1/projects/{project_id}/members/{manager_two_id}",
        headers=headers(manager_one_token),
    )

    assert response.status_code == 403

    # The second manager must remain a project member.
    members_response = client.get(
        f"/api/v1/projects/{project_id}/members",
        headers=headers(owner_token),
    )

    assert members_response.status_code == 200

    member_ids = [
        member["user_id"]
        for member in members_response.json()
    ]

    assert manager_two_id in member_ids


def test_member_cannot_delete_another_users_comment(
    client,
    db_session,
):
    owner_token = register_and_login(
        client, "authcommentowner@example.com"
    )
    member_token = register_and_login(
        client, "authcommentmember@example.com"
    )

    project_id = create_project(client, owner_token)
    member_id = get_user_id(client, member_token)

    add_member(
        db_session,
        project_id,
        member_id,
        ProjectRole.MEMBER,
    )

    task_id = create_task(client, owner_token, project_id)

    comment_response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/",
        headers=headers(owner_token),
        json={"content": "Owner's comment"},
    )

    assert comment_response.status_code == 201
    comment_id = comment_response.json()["id"]

    response = client.delete(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/comments/{comment_id}",
        headers=headers(member_token),
    )

    assert response.status_code == 403


def test_non_member_cannot_read_project_activity_logs(
    client,
):
    owner_token = register_and_login(
        client, "authactivityowner@example.com"
    )
    outsider_token = register_and_login(
        client, "authactivityoutsider@example.com"
    )

    project_id = create_project(client, owner_token)

    response = client.get(
        f"/api/v1/projects/{project_id}/activity-logs/",
        headers=headers(outsider_token),
    )

    assert response.status_code == 404


def test_non_member_cannot_download_project_attachment(
    client,
    monkeypatch,
    tmp_path,
):
    monkeypatch.setattr(
        file_storage,
        "UPLOAD_DIR",
        tmp_path,
    )

    owner_token = register_and_login(
        client, "authdownloadowner@example.com"
    )
    outsider_token = register_and_login(
        client, "authdownloadoutsider@example.com"
    )

    project_id = create_project(client, owner_token)
    task_id = create_task(client, owner_token, project_id)

    upload_response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/",
        headers=headers(owner_token),
        files={
            "file": (
                "private.txt",
                b"Private project attachment",
                "text/plain",
            )
        },
    )

    assert upload_response.status_code == 201
    attachment_id = upload_response.json()["id"]

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/{attachment_id}/download",
        headers=headers(outsider_token),
    )

    assert response.status_code == 404
