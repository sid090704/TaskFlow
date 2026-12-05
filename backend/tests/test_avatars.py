
from pathlib import Path
from urllib.parse import urlparse

import pytest

from app.routers import users as users_router
from app.services import avatar_storage


def register_and_login(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "avataruser@example.com",
            "password": "TestPassword123",
            "first_name": "Avatar",
            "last_name": "User",
        },
    )

    login_response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "avataruser@example.com",
            "password": "TestPassword123",
        },
    )

    assert login_response.status_code == 200

    token = login_response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def avatar_directory(tmp_path, monkeypatch):
    test_directory = tmp_path / "avatars"
    test_directory.mkdir()

    # The storage service uses this directory to save and delete files.
    monkeypatch.setattr(
        avatar_storage,
        "AVATAR_DIR",
        test_directory,
    )

    # The users router uses this directory when serving avatar files.
    monkeypatch.setattr(
        users_router,
        "AVATAR_DIR",
        test_directory,
    )

    return test_directory


def valid_png():
    # PNG signature followed by sample bytes.
    return b"\x89PNG\r\n\x1a\n" + b"test-image-content"


def test_upload_avatar_success(client, avatar_directory):
    headers = register_and_login(client)

    response = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={
            "file": (
                "profile.png",
                valid_png(),
                "image/png",
            )
        },
    )

    assert response.status_code == 200

    data = response.json()
    assert data["avatar_url"].startswith("/media/avatars/")

    filename = Path(urlparse(data["avatar_url"]).path).name
    assert (avatar_directory / filename).exists()


def test_upload_avatar_rejects_unsupported_extension(
    client,
    avatar_directory,
):
    headers = register_and_login(client)

    response = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={
            "file": (
                "profile.gif",
                b"GIF89a-test-content",
                "image/gif",
            )
        },
    )

    assert response.status_code == 400
    assert list(avatar_directory.iterdir()) == []


def test_upload_avatar_rejects_invalid_image_signature(
    client,
    avatar_directory,
):
    headers = register_and_login(client)

    response = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={
            "file": (
                "profile.png",
                b"this-is-not-a-png-image",
                "image/png",
            )
        },
    )

    assert response.status_code == 400
    assert list(avatar_directory.iterdir()) == []


def test_upload_avatar_rejects_file_over_5mb(
    client,
    avatar_directory,
):
    headers = register_and_login(client)

    oversized_content = (
        b"\x89PNG\r\n\x1a\n"
        + b"x" * (5 * 1024 * 1024)
    )

    response = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={
            "file": (
                "large.png",
                oversized_content,
                "image/png",
            )
        },
    )

    assert response.status_code == 400
    assert list(avatar_directory.iterdir()) == []


def test_uploading_new_avatar_replaces_old_avatar(
    client,
    avatar_directory,
):
    headers = register_and_login(client)

    first_response = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={
            "file": (
                "first.png",
                valid_png(),
                "image/png",
            )
        },
    )

    assert first_response.status_code == 200

    first_url = first_response.json()["avatar_url"]
    first_filename = Path(urlparse(first_url).path).name
    first_file = avatar_directory / first_filename

    assert first_file.exists()

    second_response = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={
            "file": (
                "second.png",
                valid_png(),
                "image/png",
            )
        },
    )

    assert second_response.status_code == 200

    second_url = second_response.json()["avatar_url"]
    second_filename = Path(urlparse(second_url).path).name

    assert second_url != first_url
    assert not first_file.exists()
    assert (avatar_directory / second_filename).exists()


def test_remove_avatar(client, avatar_directory):
    headers = register_and_login(client)

    upload_response = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={
            "file": (
                "profile.png",
                valid_png(),
                "image/png",
            )
        },
    )

    assert upload_response.status_code == 200

    avatar_url = upload_response.json()["avatar_url"]
    filename = Path(urlparse(avatar_url).path).name
    avatar_file = avatar_directory / filename

    assert avatar_file.exists()

    remove_response = client.delete(
        "/api/v1/users/me/avatar",
        headers=headers,
    )

    assert remove_response.status_code == 200
    assert remove_response.json()["avatar_url"] is None
    assert not avatar_file.exists()


def test_remove_avatar_when_none_exists(client, avatar_directory):
    headers = register_and_login(client)

    response = client.delete(
        "/api/v1/users/me/avatar",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json()["avatar_url"] is None
    assert list(avatar_directory.iterdir()) == []


def test_avatar_upload_requires_authentication(
    client,
    avatar_directory,
):
    response = client.post(
        "/api/v1/users/me/avatar",
        files={
            "file": (
                "profile.png",
                valid_png(),
                "image/png",
            )
        },
    )

    assert response.status_code == 401
    assert list(avatar_directory.iterdir()) == []
