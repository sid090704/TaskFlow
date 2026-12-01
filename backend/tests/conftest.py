
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import TEST_DATABASE_URL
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
