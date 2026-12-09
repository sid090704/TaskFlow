
from app.models.attachment import Attachment
from app.models.project_member import ProjectMember, ProjectRole
from app.services import file_storage
from app.models.project import Project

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
        json={"name": "Attachment Test Project"},
    )
    assert response.status_code == 201
    return response.json()["id"]


def create_task(client, token, project_id):
    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": "Attachment Test Task"},
    )
    assert response.status_code == 201
    return response.json()["id"]


def upload_file(client, token, project_id, task_id):
    return client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/",
        headers={"Authorization": f"Bearer {token}"},
        files={
            "file": (
                "test_document.txt",
                b"This is a test attachment.",
                "text/plain",
            )
        },
    )


def test_user_can_upload_attachment(client, monkeypatch, tmp_path):
    monkeypatch.setattr(file_storage, "UPLOAD_DIR", tmp_path)

    token = register_and_login(client, "attachmentupload@example.com")
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    response = upload_file(client, token, project_id, task_id)

    assert response.status_code == 201
    assert response.json()["original_filename"] == "test_document.txt"
    assert response.json()["file_size"] == len(
        b"This is a test attachment."
    )


def test_user_can_list_attachments(client, monkeypatch, tmp_path):
    monkeypatch.setattr(file_storage, "UPLOAD_DIR", tmp_path)

    token = register_and_login(client, "attachmentlist@example.com")
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    upload_response = upload_file(
        client, token, project_id, task_id
    )
    assert upload_response.status_code == 201

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["id"] == upload_response.json()["id"]


def test_user_can_download_attachment(client, monkeypatch, tmp_path):
    monkeypatch.setattr(file_storage, "UPLOAD_DIR", tmp_path)

    token = register_and_login(client, "attachmentdownload@example.com")
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    upload_response = upload_file(
        client, token, project_id, task_id
    )
    attachment_id = upload_response.json()["id"]

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/"
        f"{attachment_id}/download",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.content == b"This is a test attachment."


def test_uploader_can_delete_attachment(
    client, db_session, monkeypatch, tmp_path
):
    monkeypatch.setattr(file_storage, "UPLOAD_DIR", tmp_path)

    token = register_and_login(client, "attachmentdelete@example.com")
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    upload_response = upload_file(
        client, token, project_id, task_id
    )
    attachment_id = upload_response.json()["id"]

    attachment = (
        db_session.query(Attachment)
        .filter(Attachment.id == attachment_id)
        .first()
    )
    stored_path = tmp_path / attachment.stored_filename

    assert stored_path.is_file()

    response = client.delete(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/"
        f"{attachment_id}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 204
    assert not stored_path.exists()

    assert (
        db_session.query(Attachment)
        .filter(Attachment.id == attachment_id)
        .first()
        is None
    )


def test_non_uploader_member_cannot_delete_attachment(
    client, db_session, monkeypatch, tmp_path
):
    monkeypatch.setattr(file_storage, "UPLOAD_DIR", tmp_path)

    owner_token = register_and_login(
        client, "attachmentowner@example.com"
    )
    member_token = register_and_login(
        client, "attachmentmember@example.com"
    )

    project_id = create_project(client, owner_token)
    task_id = create_task(client, owner_token, project_id)

    member_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {member_token}"},
    ).json()["id"]

    db_session.add(
        ProjectMember(
            project_id=project_id,
            user_id=member_id,
            role=ProjectRole.MEMBER,
        )
    )
    db_session.commit()

    upload_response = upload_file(
        client, owner_token, project_id, task_id
    )
    attachment_id = upload_response.json()["id"]

    response = client.delete(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/"
        f"{attachment_id}",
        headers={"Authorization": f"Bearer {member_token}"},
    )

    assert response.status_code == 403

    # The attachment should still exist.
    assert (
        db_session.query(Attachment)
        .filter(Attachment.id == attachment_id)
        .first()
        is not None
    )


def test_deleting_task_also_deletes_attachment_files(
    client, db_session, monkeypatch, tmp_path
):
    monkeypatch.setattr(file_storage, "UPLOAD_DIR", tmp_path)

    token = register_and_login(
        client, "taskattachmentdelete@example.com"
    )
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    upload_response = upload_file(
        client, token, project_id, task_id
    )
    assert upload_response.status_code == 201

    attachment_id = upload_response.json()["id"]

    attachment = (
        db_session.query(Attachment)
        .filter(Attachment.id == attachment_id)
        .first()
    )
    stored_path = tmp_path / attachment.stored_filename

    assert stored_path.is_file()

    response = client.delete(
        f"/api/v1/projects/{project_id}/tasks/{task_id}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 204

    # Physical file must be deleted.
    assert not stored_path.exists()

    # Attachment metadata must also be deleted.
    assert (
        db_session.query(Attachment)
        .filter(Attachment.id == attachment_id)
        .first()
        is None
    )


def test_upload_rejects_fake_pdf_file(client, monkeypatch, tmp_path):
    monkeypatch.setattr(file_storage, "UPLOAD_DIR", tmp_path)

    token = register_and_login(client, "fakepdf@example.com")
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/",
        headers={"Authorization": f"Bearer {token}"},
        files={
            "file": (
                "fake.pdf",
                b"This is actually a text file, not a PDF.",
                "application/pdf",
            )
        },
    )

    assert response.status_code == 400
    assert "valid PDF" in response.json()["detail"]

    # Invalid file must not remain on disk.
    assert list(tmp_path.iterdir()) == []


def test_upload_rejects_binary_content_disguised_as_text(
    client, monkeypatch, tmp_path
):
    monkeypatch.setattr(file_storage, "UPLOAD_DIR", tmp_path)

    token = register_and_login(client, "binarytext@example.com")
    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/{task_id}/attachments/",
        headers={"Authorization": f"Bearer {token}"},
        files={
            "file": (
                "fake.txt",
                b"\x00\x01\x02\xff",
                "text/plain",
            )
        },
    )

    assert response.status_code == 400
    assert "UTF-8" in response.json()["detail"]

    # Invalid file must not remain on disk.
    assert list(tmp_path.iterdir()) == []


def test_deleting_project_also_deletes_attachment_files(
    client, db_session, monkeypatch, tmp_path
):
    monkeypatch.setattr(file_storage, "UPLOAD_DIR", tmp_path)

    token = register_and_login(
        client, "projectattachmentdelete@example.com"
    )
    headers = {"Authorization": f"Bearer {token}"}

    project_id = create_project(client, token)
    task_id = create_task(client, token, project_id)

    upload_response = upload_file(
        client, token, project_id, task_id
    )

    assert upload_response.status_code == 201

    attachment_id = upload_response.json()["id"]

    attachment = (
        db_session.query(Attachment)
        .filter(Attachment.id == attachment_id)
        .first()
    )

    stored_path = tmp_path / attachment.stored_filename

    assert stored_path.is_file()

    # Delete the project as its owner.
    response = client.delete(
        f"/api/v1/projects/{project_id}",
        headers=headers,
    )

    assert response.status_code == 204

    # The physical attachment file must be deleted.
    assert not stored_path.exists()

    # The attachment metadata must also be deleted.
    assert (
        db_session.query(Attachment)
        .filter(Attachment.id == attachment_id)
        .first()
        is None
    )

    # The project itself must be deleted.
    assert (
        db_session.query(Project)
        .filter(Project.id == project_id)
        .first()
        is None
    )