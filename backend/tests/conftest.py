"""Shared pytest fixtures with isolated in-memory SQLite DB and FastAPI TestClient."""

from __future__ import annotations

import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture(autouse=True)
def _hermetic_external_services(request, monkeypatch):
    """Keep offline tests hermetic even when the root .env holds real keys.

    SMTP, Splitwise and webhook secrets are always blanked; the Sarvam key is blanked for every
    test that is not marked `live_sarvam`. In-process rate-limit and daily-cap counters are reset.
    """
    settings = get_settings()
    for field in ("smtp_host", "smtp_user", "smtp_password", "splitwise_api_key", "telegram_webhook_secret", "whatsapp_app_secret"):
        monkeypatch.setattr(settings, field, "")
    if request.node.get_closest_marker("live_sarvam") is None:
        monkeypatch.setattr(settings, "sarvam_api_key", "")
    from app import ratelimit
    from app.sarvam import client as sarvam_client

    ratelimit.reset_all_limits()
    sarvam_client.reset_daily_budget()
    yield


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client(db_session):
    app = create_app()

    def _override_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = _override_db
    with TestClient(app) as tc:
        yield tc


@pytest.fixture()
def auth_headers(client: TestClient) -> dict[str, str]:
    resp = client.post(
        "/api/auth/demo",
        json={"name": "Test User", "email": "tester@kanjoos.app", "seed_demo_data": False},
    )
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
