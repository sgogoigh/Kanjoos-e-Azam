"""FIX H4 / M7-food / H5 / H6 / N2: MCP URL allowlist, OAuth code not stored, Splitwise key & sync safety."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.auth.security import create_oauth_state
from app.config import get_settings
from app.engines import splitwise as splitwise_mod
from app.models import Expense, MCPConnection, User


# ── H4: SSRF allowlist ───────────────────────────────────────────────────────

def test_mcp_server_url_outside_allowlist_rejected(client: TestClient, auth_headers: dict, db_session):
    for url in ("http://169.254.169.254/", "http://localhost:3100/mcp/../admin", "https://evil.example/mcp"):
        resp = client.patch(
            "/api/food/mcp/zomato", headers=auth_headers, json={"mode": "live_mcp", "server_url": url, "access_token": "t"}
        )
        assert resp.status_code == 400, url
    conn = db_session.query(MCPConnection).filter(MCPConnection.provider == "zomato").one()
    assert conn.server_url == get_settings().zomato_mcp_url


def test_mcp_server_url_matching_config_accepted(client: TestClient, auth_headers: dict):
    resp = client.patch(
        "/api/food/mcp/swiggy",
        headers=auth_headers,
        json={"mode": "sandbox", "server_url": get_settings().swiggy_mcp_url},
    )
    assert resp.status_code == 200
    # Clients that send no server_url keep working
    assert client.patch("/api/food/mcp/instamart", headers=auth_headers, json={"mode": "sandbox"}).status_code == 200


def test_optimize_ignores_previously_stored_foreign_url(client: TestClient, auth_headers: dict, db_session, monkeypatch):
    client.get("/api/food/mcp/connections", headers=auth_headers)
    conn = db_session.query(MCPConnection).filter(MCPConnection.provider == "zomato").one()
    conn.server_url = "http://169.254.169.254/"
    db_session.commit()
    seen: dict = {}

    async def _fake_optimize(**kwargs):
        seen.update(kwargs["mcp_connections"])
        return {"ok": True}

    from app.routers import food as food_router

    monkeypatch.setattr(food_router, "optimize_food_craving", _fake_optimize)
    resp = client.post("/api/food/optimize?use_sarvam=false", headers=auth_headers, json={"craving": "Biryani"})
    assert resp.status_code == 200
    assert seen["zomato"]["server_url"] == get_settings().zomato_mcp_url


# ── M7: MCP OAuth callback does not store the code as a token ────────────────

def test_mcp_callback_does_not_store_code_as_token(client: TestClient, auth_headers: dict, db_session):
    client.get("/api/food/mcp/connections", headers=auth_headers)
    user = db_session.query(User).filter(User.email == "tester@kanjoos.app").one()
    state = create_oauth_state(platform="web", provider="mcp_zomato", user_id=user.id)
    resp = client.get(f"/api/food/mcp/oauth/zomato/callback?code=AUTHCODE123&state={state}")
    assert resp.status_code == 200
    assert resp.json()["connected"] is False
    conn = db_session.query(MCPConnection).filter(MCPConnection.user_id == user.id, MCPConnection.provider == "zomato").one()
    db_session.refresh(conn)
    assert conn.access_token is None
    assert conn.oauth_connected is False
    assert conn.mode == "sandbox"


# ── H5 / H6 / N2: Splitwise ──────────────────────────────────────────────────

def _record_fetch(monkeypatch, records=None, diag=None):
    calls: list[str] = []

    async def _fake_fetch(api_key: str):
        calls.append(api_key)
        return list(records or []), dict(diag or {"mode": "live", "connected": True, "error": None})

    monkeypatch.setattr(splitwise_mod, "fetch_live_splitwise_expenses", _fake_fetch)
    return calls


def test_live_sync_never_uses_server_key_for_user(client: TestClient, auth_headers: dict, monkeypatch, db_session):
    settings = get_settings()
    monkeypatch.setattr(settings, "splitwise_api_key", "SERVER-OWNER-KEY")
    monkeypatch.setattr(settings, "app_env", "production")
    calls = _record_fetch(monkeypatch)
    resp = client.post("/api/splitwise/sync?force_mode=live", headers=auth_headers)
    assert resp.status_code == 200
    assert "SERVER-OWNER-KEY" not in calls
    assert resp.json()["imported_count"] == 0
    groups = client.get("/api/splitwise/groups", headers=auth_headers).json()
    assert groups["splitwise_key_configured"] is False


def test_live_sync_uses_users_own_key(client: TestClient, auth_headers: dict, monkeypatch):
    monkeypatch.setattr(get_settings(), "splitwise_api_key", "SERVER-OWNER-KEY")
    monkeypatch.setattr(get_settings(), "app_env", "production")
    client.patch("/api/splitwise/config", headers=auth_headers, json={"mode": "live", "api_key": "USER-KEY"})
    calls = _record_fetch(monkeypatch)
    client.post("/api/splitwise/sync?force_mode=live", headers=auth_headers)
    assert calls == ["USER-KEY"]


def test_development_may_use_server_key(client: TestClient, auth_headers: dict, monkeypatch):
    monkeypatch.setattr(get_settings(), "splitwise_api_key", "SERVER-DEV-KEY")
    monkeypatch.setattr(get_settings(), "app_env", "development")
    calls = _record_fetch(monkeypatch)
    client.post("/api/splitwise/sync?force_mode=live", headers=auth_headers)
    assert calls == ["SERVER-DEV-KEY"]


def test_live_sync_failure_imports_nothing(client: TestClient, auth_headers: dict, monkeypatch, db_session):
    client.patch("/api/splitwise/config", headers=auth_headers, json={"mode": "live", "api_key": "USER-KEY"})
    _record_fetch(monkeypatch, records=[], diag={"mode": "live", "connected": False, "error": "x"})
    resp = client.post("/api/splitwise/sync?force_mode=live", headers=auth_headers)
    assert resp.status_code == 200
    body = resp.json()
    assert body["imported_count"] == 0
    assert body["diagnostics"]["error"] == "x"
    assert db_session.query(Expense).count() == 0


def test_live_sync_without_any_key_imports_nothing(client: TestClient, auth_headers: dict, monkeypatch, db_session):
    monkeypatch.setattr(get_settings(), "app_env", "production")
    calls = _record_fetch(monkeypatch)
    resp = client.post("/api/splitwise/sync?force_mode=live", headers=auth_headers)
    assert resp.json()["imported_count"] == 0
    assert resp.json()["diagnostics"]["connected"] is False
    assert calls == []
    assert db_session.query(Expense).count() == 0


def test_live_splitwise_record_keeps_its_date(client: TestClient, auth_headers: dict, monkeypatch, db_session):
    client.patch("/api/splitwise/config", headers=auth_headers, json={"mode": "live", "api_key": "USER-KEY"})
    _record_fetch(
        monkeypatch,
        records=[
            {"external_id": "sw_1", "description": "Dinner", "amount": 900.0, "user_share_amount": 300.0, "occurred_at": "2026-11-02T10:00:00Z"},
            {"external_id": "sw_2", "description": "Cab", "amount": 300.0, "user_share_amount": 100.0, "occurred_at": "not-a-date"},
        ],
    )
    resp = client.post("/api/splitwise/sync?force_mode=live", headers=auth_headers)
    assert resp.json()["imported_count"] == 2
    dinner = db_session.query(Expense).filter(Expense.external_id == "sw_1").one()
    cab = db_session.query(Expense).filter(Expense.external_id == "sw_2").one()
    assert dinner.occurred_at.date().isoformat() == "2026-11-02"
    cab_dt = cab.occurred_at if cab.occurred_at.tzinfo else cab.occurred_at.replace(tzinfo=timezone.utc)
    assert abs((datetime.now(timezone.utc) - cab_dt).total_seconds()) < 120


def test_sandbox_record_without_date_gets_now(client: TestClient, auth_headers: dict, db_session):
    resp = client.post("/api/splitwise/sync?force_mode=sandbox", headers=auth_headers)
    assert resp.json()["imported_count"] == 5
    for exp in db_session.query(Expense).all():
        dt = exp.occurred_at if exp.occurred_at.tzinfo else exp.occurred_at.replace(tzinfo=timezone.utc)
        assert abs((datetime.now(timezone.utc) - dt).total_seconds()) < 120
