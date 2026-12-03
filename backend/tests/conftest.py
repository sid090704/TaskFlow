
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from sqlalchemy.engine import make_url

from app.core.config import TEST_DATABASE_URL,DATABASE_URL
from app.db.base import Base
from app.dependencies.database import get_db
from app.main import app
from app.models import (
    User,
    Project,
    ProjectMember,
    Task,
    Comment,
    Label,
    Attachment,
    Notification,
    ActivityLog,
)


if not TEST_DATABASE_URL:
    raise RuntimeError(
        "TEST_DATABASE_URL must be set before running tests"
    )


# Safety checks: tests must never run against the application database.
application_url = make_url(DATABASE_URL)
testing_url = make_url(TEST_DATABASE_URL)

if not testing_url.database:
    raise RuntimeError(
        "TEST_DATABASE_URL must specify a database name"
    )

if not testing_url.database.endswith("_test"):
    raise RuntimeError(
        "Test database name must end with '_test'. "
        "Refusing to run tests."
    )

same_database = (
    application_url.host == testing_url.host
    and application_url.port == testing_url.port
    and application_url.database == testing_url.database
)

if same_database:
    raise RuntimeError(
        "TEST_DATABASE_URL points to the application database. "
        "Refusing to run tests."
    )

test_engine = create_engine(TEST_DATABASE_URL)

TestingSessionLocal = sessionmaker(
    bind=test_engine,
    autoflush=False,
    autocommit=False,
)


@pytest.fixture()
def db_session():
    Base.metadata.create_all(bind=test_engine)

    db = TestingSessionLocal()

    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=test_engine)


@pytest.fixture()
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
