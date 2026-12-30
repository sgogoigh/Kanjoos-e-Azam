"""FIX H2 / M7-ws: auth on paid Sarvam routes, per-user rate limit, upload caps, WebSocket tickets.

The Sarvam key is blank in every test here (conftest), so nothing reaches api.sarvam.ai.
"""

from __future__ import annotations

import io
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app import ratelimit
from app.auth.security import create_access_token, create_ws_ticket
from app.config import get_settings
from app.ratelimit import MAX_AUDIO_UPLOAD_BYTES, SlidingWindowLimiter

PAID_HTTP_ROUTES = [
    ("post", "/api/sarvam/tts", {"text": "namaste", "language_code": "hi-IN", "persona": "witty_friend"}),
    ("post", "/api/sarvam/tts/stream", {"text": "namaste", "language_code": "hi-IN", "persona": "witty_friend"}),
    ("post", "/api/sarvam/translate", {"text": "hello", "target_language_code": "hi-IN"}),
    ("get", "/api/sarvam/pronunciation-dictionary", None),
    ("post", "/api/sarvam/pronunciation-dictionary/sync", None),
]


# ── HTTP auth ────────────────────────────────────────────────────────────────

def test_paid_sarvam_http_routes_require_auth(client: TestClient):
    checked = 0
    for method, path, body in PAID_HTTP_ROUTES:
        resp = client.request(method.upper(), path, json=body)
        assert resp.status_code == 401, path
        checked += 1
    assert checked >= 5


def test_authenticated_tts_passes_auth_and_reports_unconfigured(client: TestClient, auth_headers: dict):
    for method, path, body in PAID_HTTP_ROUTES[:3]:
        resp = client.request(method.upper(), path, json=body, headers=auth_headers)
        assert resp.status_code == 503, path  # auth passed; the "key not configured" guard answered


def test_public_language_and_persona_lists_stay_open(client: TestClient):
    assert client.get("/api/sarvam/languages").status_code == 200
    assert client.get("/api/sarvam/personas").status_code == 200


# ── Rate limit ───────────────────────────────────────────────────────────────

def test_user_rate_limit_returns_429_after_rpm(client: TestClient, auth_headers: dict, monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_user_rpm", 20)
    body = {"text": "hi", "target_language_code": "hi-IN"}
    statuses = [client.post("/api/sarvam/translate", json=body, headers=auth_headers).status_code for _ in range(20)]
    assert statuses == [503] * 20  # the 20th call is still allowed
    over = client.post("/api/sarvam/translate", json=body, headers=auth_headers)
    assert over.status_code == 429
    assert int(over.headers["Retry-After"]) >= 1


def test_rate_limit_is_per_user(client: TestClient, auth_headers: dict, monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_user_rpm", 1)
    body = {"text": "hi", "target_language_code": "hi-IN"}
    assert client.post("/api/sarvam/translate", json=body, headers=auth_headers).status_code == 503
    assert client.post("/api/sarvam/translate", json=body, headers=auth_headers).status_code == 429
    other = client.post("/api/auth/demo", json={"name": "B", "email": "b@kanjoos.app", "seed_demo_data": False})
    other_headers = {"Authorization": f"Bearer {other.json()['access_token']}"}
    assert client.post("/api/sarvam/translate", json=body, headers=other_headers).status_code == 503


def test_sliding_window_frees_slot_after_window():
    lim = SlidingWindowLimiter(window_seconds=60)
    assert lim.hit("u", 2, now=0.0) is None
    assert lim.hit("u", 2, now=1.0) is None
    retry = lim.hit("u", 2, now=2.0)
    assert retry == pytest.approx(58.0)
    assert lim.hit("u", 2, now=60.5) is None  # first hit expired


# ── Upload caps ──────────────────────────────────────────────────────────────

def test_voice_upload_over_cap_returns_413(client: TestClient, auth_headers: dict):
    big = io.BytesIO(b"\0" * (MAX_AUDIO_UPLOAD_BYTES + 1))
    resp = client.post("/api/expenses/parse-voice", headers=auth_headers, files={"file": ("a.webm", big, "audio/webm")})
    assert resp.status_code == 413
    big.seek(0)
    coach = client.post("/api/coach/voice", headers=auth_headers, files={"file": ("a.webm", big, "audio/webm")})
    assert coach.status_code == 413


def test_small_voice_upload_not_refused_for_size(client: TestClient, auth_headers: dict):
    small = io.BytesIO(b"\0" * 1024)
    resp = client.post("/api/expenses/parse-voice", headers=auth_headers, files={"file": ("a.webm", small, "audio/webm")})
    assert resp.status_code not in (401, 413, 429)  # 502: STT unavailable without a key


def test_receipt_over_8mb_returns_413(client: TestClient, auth_headers: dict):
    big = io.BytesIO(b"\0" * (ratelimit.MAX_RECEIPT_UPLOAD_BYTES + 1))
    resp = client.post("/api/expenses/scan-receipt", headers=auth_headers, files={"file": ("r.jpg", big, "image/jpeg")})
    assert resp.status_code == 413


# ── WebSocket tickets (H2(2) / M7) ───────────────────────────────────────────

WS_PATHS = ["/api/sarvam/ws/dictate", "/api/sarvam/ws/tts", "/api/sarvam/ws/call-munimji"]


def _ws_close_code(client: TestClient, url: str) -> int:
    with client.websocket_connect(url) as ws:
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
    return exc.value.code


def _ticket(client: TestClient, headers: dict) -> str:
    resp = client.post("/api/auth/ws-ticket", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["expires_in"] == 60
    return resp.json()["ticket"]


def test_ws_dictate_rejects_missing_ticket(client: TestClient):
    for path in WS_PATHS:
        assert _ws_close_code(client, path) == 4401, path
        assert _ws_close_code(client, f"{path}?ticket=garbage") == 4401, path


def test_ws_ticket_requires_auth(client: TestClient):
    assert client.post("/api/auth/ws-ticket").status_code == 401


def test_ws_ticket_expires_and_wrong_type_rejected(client: TestClient, auth_headers: dict):
    access_token = auth_headers["Authorization"].split(" ", 1)[1]
    assert _ws_close_code(client, f"/api/sarvam/ws/dictate?ticket={access_token}") == 4401
    settings = get_settings()
    expired = jwt.encode(
        {"sub": "u1", "type": "ws", "exp": int((datetime.now(timezone.utc) - timedelta(seconds=5)).timestamp())},
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    assert _ws_close_code(client, f"/api/sarvam/ws/dictate?ticket={expired}") == 4401
    forged = jwt.encode({"sub": "u1", "type": "ws"}, "not-the-server-secret-xxxxxxxxxxxxxxxx", algorithm="HS256")
    assert _ws_close_code(client, f"/api/sarvam/ws/dictate?ticket={forged}") == 4401


def test_valid_ticket_gets_past_auth(client: TestClient, auth_headers: dict):
    for path in WS_PATHS:
        ticket = _ticket(client, auth_headers)
        with client.websocket_connect(f"{path}?ticket={ticket}") as ws:
            msg = ws.receive_json()  # auth passed: the "key not configured" guard answers instead of 4401
        assert "SARVAM_API_KEY" in msg.get("detail", ""), path


def test_ws_open_counts_against_rate_limit(client: TestClient, auth_headers: dict, monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_user_rpm", 1)
    first = _ticket(client, auth_headers)
    with client.websocket_connect(f"/api/sarvam/ws/dictate?ticket={first}") as ws:
        ws.receive_json()
    second = _ticket(client, auth_headers)
    assert _ws_close_code(client, f"/api/sarvam/ws/dictate?ticket={second}") == 4429


def test_call_munimji_legacy_token_accepted_until_sunset(client: TestClient, auth_headers: dict, monkeypatch):
    from app.routers import sprint2

    access_token = auth_headers["Authorization"].split(" ", 1)[1]
    monkeypatch.setattr(sprint2, "LEGACY_WS_TOKEN_SUNSET", datetime.now(timezone.utc).date() + timedelta(days=1))
    with client.websocket_connect(f"/api/sarvam/ws/call-munimji?token={access_token}") as ws:
        assert "SARVAM_API_KEY" in ws.receive_json().get("detail", "")
    monkeypatch.setattr(sprint2, "LEGACY_WS_TOKEN_SUNSET", datetime.now(timezone.utc).date() - timedelta(days=1))
    assert _ws_close_code(client, f"/api/sarvam/ws/call-munimji?token={access_token}") == 4401
    # a legacy token is never accepted on the other sockets
    assert _ws_close_code(client, f"/api/sarvam/ws/dictate?token={access_token}") == 4401


def test_ws_audio_budget_limits_bytes_and_time(monkeypatch):
    budget = ratelimit.WSAudioBudget(max_bytes=10, max_seconds=300)
    assert budget.add(10) is True
    assert budget.add(1) is False
    timed = ratelimit.WSAudioBudget(max_bytes=10**9, max_seconds=300)
    monkeypatch.setattr(ratelimit.time, "monotonic", lambda: timed.started + 301)
    assert timed.add(0) is False


def test_create_ws_ticket_round_trip():
    from app.auth.security import decode_ws_ticket

    assert decode_ws_ticket(create_ws_ticket("user-42")) == "user-42"
    assert decode_ws_ticket(create_access_token("user-42", "a@kanjoos.app")) is None
    assert decode_ws_ticket(None) is None
