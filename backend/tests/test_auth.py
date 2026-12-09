from datetime import datetime, timedelta, timezone

import jwt

from app.core.config import JWT_SECRET_KEY
from app.core.security import ALGORITHM

def test_register_user(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "newuser@example.com",
            "password": "TestPassword123",
            "first_name": "Test",
            "last_name": "User",
        },
    )

    assert response.status_code == 201

    data = response.json()

    assert data["email"] == "newuser@example.com"
    assert data["first_name"] == "Test"
    assert "password" not in data
    assert "password_hash" not in data


def test_register_duplicate_email(client):
    payload = {
        "email": "duplicate@example.com",
        "password": "TestPassword123",
        "first_name": "Test",
        "last_name": "User",
    }

    first_response = client.post(
        "/api/v1/auth/register",
        json=payload,
    )

    second_response = client.post(
        "/api/v1/auth/register",
        json=payload,
    )

    assert first_response.status_code == 201
    assert second_response.status_code == 409


def test_login_wrong_password(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "loginuser@example.com",
            "password": "CorrectPassword123",
            "first_name": "Login",
            "last_name": "User",
        },
    )

    response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "loginuser@example.com",
            "password": "WrongPassword123",
        },
    )

    assert response.status_code == 401
    
    
    
def test_login_success(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "validuser@example.com",
            "password": "CorrectPassword123",
            "first_name": "Valid",
            "last_name": "User",
        },
    )

    response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "validuser@example.com",
            "password": "CorrectPassword123",
        },
    )

    assert response.status_code == 200

    data = response.json()

    assert "access_token" in data
    assert data["token_type"] == "bearer"
    

def test_get_my_profile(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "profileuser@example.com",
            "password": "CorrectPassword123",
            "first_name": "Profile",
            "last_name": "User",
        },
    )

    login_response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "profileuser@example.com",
            "password": "CorrectPassword123",
        },
    )

    token = login_response.json()["access_token"]

    response = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.json()["email"] == "profileuser@example.com"
    assert response.json()["first_name"] == "Profile"
    assert "password_hash" not in response.json()


def test_malformed_jwt_user_id_returns_401(client):
    malformed_token = jwt.encode(
        {
            "sub": "not-a-valid-user-id",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
        },
        JWT_SECRET_KEY,
        algorithm=ALGORITHM,
    )

    response = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {malformed_token}"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Could not validate credentials"


def test_refresh_token_rotation(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "refreshuser@example.com",
            "password": "TestPassword123",
            "first_name": "Refresh",
            "last_name": "User",
        },
    )

    login_response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "refreshuser@example.com",
            "password": "TestPassword123",
        },
    )

    assert login_response.status_code == 200

    old_refresh_token = login_response.cookies.get("refresh_token")
    csrf_token = login_response.cookies.get("csrf_token")

    assert old_refresh_token is not None
    assert csrf_token is not None

    refresh_response = client.post(
        "/api/v1/auth/refresh",
        cookies={
            "refresh_token": old_refresh_token,
            "csrf_token": csrf_token,
        },
        headers={"X-CSRF-Token": csrf_token},
    )

    assert refresh_response.status_code == 200
    assert "access_token" in refresh_response.json()

    new_refresh_token = refresh_response.cookies.get("refresh_token")

    assert new_refresh_token is not None
    assert new_refresh_token != old_refresh_token


def test_reusing_rotated_refresh_token_revokes_session(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "reuseuser@example.com",
            "password": "TestPassword123",
            "first_name": "Reuse",
            "last_name": "User",
        },
    )

    login_response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "reuseuser@example.com",
            "password": "TestPassword123",
        },
    )

    old_refresh_token = login_response.cookies.get("refresh_token")
    csrf_token = login_response.cookies.get("csrf_token")

    first_refresh = client.post(
        "/api/v1/auth/refresh",
        cookies={
            "refresh_token": old_refresh_token,
            "csrf_token": csrf_token,
        },
        headers={"X-CSRF-Token": csrf_token},
    )

    assert first_refresh.status_code == 200

    new_refresh_token = first_refresh.cookies.get("refresh_token")
    new_csrf_token = first_refresh.cookies.get("csrf_token")

    # Attempt to reuse the old, already-rotated token.
    reuse_response = client.post(
        "/api/v1/auth/refresh",
        cookies={
            "refresh_token": old_refresh_token,
            "csrf_token": new_csrf_token,
        },
        headers={"X-CSRF-Token": new_csrf_token},
    )

    assert reuse_response.status_code == 401

    # Reuse detection should revoke the replacement token too.
    next_refresh = client.post(
        "/api/v1/auth/refresh",
        cookies={
            "refresh_token": new_refresh_token,
            "csrf_token": new_csrf_token,
        },
        headers={"X-CSRF-Token": new_csrf_token},
    )

    assert next_refresh.status_code == 401


def test_refresh_rejects_missing_csrf_header(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "csrfuser@example.com",
            "password": "TestPassword123",
            "first_name": "CSRF",
            "last_name": "User",
        },
    )

    login_response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "csrfuser@example.com",
            "password": "TestPassword123",
        },
    )

    refresh_token = login_response.cookies.get("refresh_token")
    csrf_token = login_response.cookies.get("csrf_token")

    response = client.post(
        "/api/v1/auth/refresh",
        cookies={
            "refresh_token": refresh_token,
            "csrf_token": csrf_token,
        },
    )

    assert response.status_code == 403
    assert response.json()["detail"] == "Invalid or missing CSRF token"


def test_logout_revokes_refresh_session(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "logoutuser@example.com",
            "password": "TestPassword123",
            "first_name": "Logout",
            "last_name": "User",
        },
    )

    login_response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "logoutuser@example.com",
            "password": "TestPassword123",
        },
    )

    refresh_token = login_response.cookies.get("refresh_token")
    csrf_token = login_response.cookies.get("csrf_token")

    logout_response = client.post(
        "/api/v1/auth/logout",
        cookies={
            "refresh_token": refresh_token,
            "csrf_token": csrf_token,
        },
        headers={"X-CSRF-Token": csrf_token},
    )

    assert logout_response.status_code == 204

    refresh_response = client.post(
        "/api/v1/auth/refresh",
        cookies={
            "refresh_token": refresh_token,
            "csrf_token": csrf_token,
        },
        headers={"X-CSRF-Token": csrf_token},
    )

    assert refresh_response.status_code == 401


def test_logout_rejects_missing_csrf_header(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "logoutcsrf@example.com",
            "password": "TestPassword123",
            "first_name": "Logout",
            "last_name": "CSRF",
        },
    )

    login_response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "logoutcsrf@example.com",
            "password": "TestPassword123",
        },
    )

    refresh_token = login_response.cookies.get("refresh_token")
    csrf_token = login_response.cookies.get("csrf_token")

    response = client.post(
        "/api/v1/auth/logout",
        cookies={
            "refresh_token": refresh_token,
            "csrf_token": csrf_token,
        },
    )

    assert response.status_code == 403


def test_refresh_type_jwt_cannot_access_protected_endpoint(client):
    invalid_access_token = jwt.encode(
        {
            "sub": "1",
            "type": "refresh",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
        },
        JWT_SECRET_KEY,
        algorithm=ALGORITHM,
    )

    response = client.get(
        "/api/v1/users/me",
        headers={
            "Authorization": f"Bearer {invalid_access_token}"
        },
    )

    assert response.status_code == 401

def test_registration_rejects_short_password(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "shortpassword@example.com",
            "password": "short",
            "first_name": "Test",
            "last_name": "User",
        },
    )

    assert response.status_code == 422


def test_registration_rejects_whitespace_only_name(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "invalidname@example.com",
            "password": "TestPassword123",
            "first_name": "   ",
            "last_name": "User",
        },
    )

    assert response.status_code == 422


def test_registration_trims_names(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "trimname@example.com",
            "password": "TestPassword123",
            "first_name": "  John  ",
            "last_name": "  Doe  ",
        },
    )

    assert response.status_code == 201
    assert response.json()["first_name"] == "John"
    assert response.json()["last_name"] == "Doe"

from sqlalchemy.exc import SQLAlchemyError
from app.models.user import User


def test_registration_rolls_back_on_database_error(
    client, db_session, monkeypatch
):
    def raise_database_error():
        raise SQLAlchemyError("Simulated database failure")

    monkeypatch.setattr(db_session, "commit", raise_database_error)

    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "rollback@example.com",
            "password": "TestPassword123",
            "first_name": "Test",
            "last_name": "User",
        },
    )

    assert response.status_code == 500
    assert response.json()["detail"] == "Could not register user."

    assert (
        db_session.query(User)
        .filter_by(email="rollback@example.com")
        .first()
        is None
    )

from app.models.refresh_token import RefreshToken
from app.core.security import hash_refresh_token


def test_refresh_rolls_back_on_database_error(
    client, db_session, monkeypatch
):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "refreshrollback@example.com",
            "password": "TestPassword123",
            "first_name": "Refresh",
            "last_name": "User",
        },
    )

    login_response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "refreshrollback@example.com",
            "password": "TestPassword123",
        },
    )

    refresh_token = login_response.cookies.get("refresh_token")
    csrf_token = login_response.cookies.get("csrf_token")

    def raise_database_error():
        raise SQLAlchemyError("Simulated database failure")

    monkeypatch.setattr(db_session, "commit", raise_database_error)

    response = client.post(
        "/api/v1/auth/refresh",
        cookies={
            "refresh_token": refresh_token,
            "csrf_token": csrf_token,
        },
        headers={"X-CSRF-Token": csrf_token},
    )

    assert response.status_code == 500
    assert response.json()["detail"] == "Could not refresh session."

    db_session.expire_all()

    original_token = (
        db_session.query(RefreshToken)
        .filter_by(token_hash=hash_refresh_token(refresh_token))
        .first()
    )

    assert original_token is not None
    assert original_token.revoked_at is None
    assert original_token.replaced_by_token_id is None

    assert db_session.query(RefreshToken).count() == 1