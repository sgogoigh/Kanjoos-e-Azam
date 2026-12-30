"""FIX A1: /ready checks the database; /health stays a cheap liveness probe."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app import database


def test_ready_200_with_db(client: TestClient):
    resp = client.get("/ready")
    assert resp.status_code == 200
    assert resp.json()["database"] == "ok"


def test_ready_503_when_db_unavailable(client: TestClient, monkeypatch):
    class _BrokenSession:
        def __enter__(self):
            raise RuntimeError("disk gone")

        def __exit__(self, *exc):
            return False

    monkeypatch.setattr(database, "SessionLocal", lambda: _BrokenSession())
    resp = client.get("/ready")
    assert resp.status_code == 503
    assert client.get("/health").status_code == 200
