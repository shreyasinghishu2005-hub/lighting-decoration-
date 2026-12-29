"""Pytest fixtures providing an isolated temporary database for each test."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from backend.database import connection
from backend.database.connection import Base, build_engine, get_db
from backend.database.seed import seed_database
from backend import main as main_module
from backend.services import scheduler_service


@pytest.fixture()
def client(tmp_path, monkeypatch):
    """Create a fresh seeded SQLite DB per test and bind FastAPI dependencies to it."""
    db_file = tmp_path / "test_smartglow.db"
    test_engine = build_engine(f"sqlite:///{db_file.as_posix()}")
    TestSessionLocal = sessionmaker(
        bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )

    monkeypatch.setattr(connection, "engine", test_engine)
    monkeypatch.setattr(connection, "SessionLocal", TestSessionLocal)
    monkeypatch.setattr(main_module, "SessionLocal", TestSessionLocal)
    monkeypatch.setattr(scheduler_service, "SessionLocal", TestSessionLocal)

    Base.metadata.create_all(bind=test_engine)
    with TestSessionLocal() as db:
        seed_database(db, installed_capacity=200)

    def override_get_db():
        db = TestSessionLocal()
        try:
            yield db
        finally:
            db.close()

    main_module.app.dependency_overrides[get_db] = override_get_db
    with TestClient(main_module.app) as test_client:
        yield test_client
    main_module.app.dependency_overrides.clear()
    test_engine.dispose()
