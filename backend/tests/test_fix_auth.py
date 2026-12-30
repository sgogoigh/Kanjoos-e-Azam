"""FIX C1 / M2 / M7 / H2-ws: demo sign-in restriction, production secret guard, OAuth redirect, WS tickets."""

from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient

from app.config import DEFAULT_JWT_SECRET, Settings, get_settings
from app.models import User


def _demo(client: TestClient, email: str, name: str = "Demo"):
    return client.post("/api/auth/demo", json={"name": name, "email": email, "seed_demo_data": False})


# ── C1: demo sign-in ─────────────────────────────────────────────────────────

def test_demo_login_allows_demo_domain_new_and_existing(client: TestClient):
    first = _demo(client, "Aarav@Kanjoos.app")
    second = _demo(client, "aarav@kanjoos.app")
    assert first.status_code == 200 and second.status_code == 200
    assert first.json()["user"]["id"] == second.json()["user"]["id"]


def test_demo_login_refuses_non_demo_domain_email(client: TestClient, db_session):
    db_session.add(User(email="victim@gmail.com", name="Victim"))
    db_session.commit()
    for email in ("victim@gmail.com", "new.person@example.com", "x@kanjoos.app.evil.com", "kanjoos.app"):
        resp = _demo(client, email)
        assert resp.status_code == 403, email
        assert "access_token" not in resp.json()


def test_demo_login_refuses_google_linked_account(client: TestClient, db_session):
    db_session.add(User(email="real@kanjoos.app", name="Real", google_sub="google-123"))
    db_session.commit()
    resp = _demo(client, "real@kanjoos.app")
    assert resp.status_code == 403


def test_demo_login_disabled_flag_returns_403(client: TestClient, monkeypatch):
    monkeypatch.setattr(get_settings(), "demo_login_enabled", False)
    assert _demo(client, "aarav@kanjoos.app").status_code == 403


def test_demo_user_cannot_create_voice_clone(client: TestClient, auth_headers: dict):
    resp = client.post(
        "/api/voice-clone/create",
        headers=auth_headers,
        data={"name": "My Voice", "consent_confirmed": "true"},
        files={"file": ("s.wav", io.BytesIO(b"0" * 4000), "audio/wav")},
    )
    assert resp.status_code == 403


# ── M2: production refuses development secrets ───────────────────────────────

def test_production_refuses_default_jwt_secret():
    with pytest.raises(ValueError):
        Settings(app_env="production", jwt_secret=DEFAULT_JWT_SECRET, whatsapp_verify_token="custom-verify-token")
    with pytest.raises(ValueError):
        Settings(app_env="production", jwt_secret="short-secret", whatsapp_verify_token="custom-verify-token")
    with pytest.raises(ValueError):
        Settings(app_env="production", jwt_secret="x" * 48, whatsapp_verify_token="kanjoos_verify_token")


def test_production_accepts_strong_secret():
    s = Settings(app_env="production", jwt_secret="a" * 48, whatsapp_verify_token="custom-verify-token")
    assert s.is_production
    dev = Settings(app_env="development", jwt_secret=DEFAULT_JWT_SECRET)
    assert dev.is_development


# ── M7: Google redirect keeps the token out of the query string ──────────────

def _patch_google(monkeypatch, platform: str):
    from app.routers import auth as auth_router

    async def _fake_exchange(code: str) -> dict:
        return {"email": "g.user@gmail.com", "sub": "google-sub-1", "name": "G User"}

    monkeypatch.setattr(auth_router, "exchange_google_code", _fake_exchange)
    monkeypatch.setattr(auth_router, "verify_oauth_state", lambda state, expected_provider="google": {"platform": platform})


def test_google_web_redirect_uses_fragment(client: TestClient, monkeypatch):
    _patch_google(monkeypatch, "web")
    resp = client.get("/api/auth/google/callback?code=c&state=s", follow_redirects=False)
    assert resp.status_code == 302
    location = resp.headers["location"]
    assert "/auth/callback#token=" in location
    assert "?token=" not in location


def test_google_mobile_redirect_keeps_deep_link(client: TestClient, monkeypatch):
    _patch_google(monkeypatch, "mobile")
    resp = client.get("/api/auth/google/callback?code=c&state=s", follow_redirects=False)
    assert resp.headers["location"].startswith("kanjoos://auth/callback?token=")


def test_google_account_cannot_then_use_demo_login(client: TestClient, monkeypatch):
    _patch_google(monkeypatch, "web")
    client.get("/api/auth/google/callback?code=c&state=s", follow_redirects=False)
    assert _demo(client, "g.user@gmail.com").status_code == 403
