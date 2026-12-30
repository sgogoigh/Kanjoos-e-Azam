"""FIX M8 + H2(4): bounded retries for idempotent Sarvam calls and the global daily call cap.

Every test uses httpx.MockTransport or a fake SDK: no request leaves the machine, no real sleeps.
"""

from __future__ import annotations

import httpx
import pytest

from app.config import get_settings
from app.sarvam import client as client_mod
from app.sarvam.client import SarvamBudgetExceeded, SarvamGateway, charge_daily_budget

CHAT_OK = {"choices": [{"message": {"content": "ok"}}], "model": "sarvam-105b"}


@pytest.fixture()
def gateway(monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_api_key", "test-key-not-real")
    monkeypatch.setattr(get_settings(), "sarvam_daily_call_cap", 2000)
    sleeps: list[float] = []

    async def _no_sleep(seconds: float) -> None:
        sleeps.append(seconds)

    monkeypatch.setattr(client_mod, "_retry_sleep", _no_sleep)
    gw = SarvamGateway()
    gw.sleeps = sleeps  # type: ignore[attr-defined]
    return gw


def _mock_transport(monkeypatch, responses: list):
    """Serve `responses` in order (an int is a status code, an Exception is raised); return the call log."""
    calls: list[str] = []
    real_client = httpx.AsyncClient

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(str(request.url))
        item = responses[min(len(calls) - 1, len(responses) - 1)]
        if isinstance(item, Exception):
            raise item
        if isinstance(item, tuple):
            status, headers = item
            return httpx.Response(status, headers=headers, json=CHAT_OK)
        return httpx.Response(item, json=CHAT_OK if item == 200 else {"error": "x"})

    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(client_mod.httpx, "AsyncClient", lambda **kw: real_client(transport=transport, **kw))
    return calls


async def test_retries_503_then_succeeds(gateway, monkeypatch):
    calls = _mock_transport(monkeypatch, [503, 200])
    res = await gateway.chat_complete([{"role": "user", "content": "hi"}])
    assert res["content"] == "ok"
    assert len(calls) == 2
    assert len(gateway.sleeps) == 1 and 0.5 <= gateway.sleeps[0] <= 0.75


async def test_retries_connect_error_then_succeeds(gateway, monkeypatch):
    calls = _mock_transport(monkeypatch, [httpx.ConnectError("boom"), 200])
    res = await gateway.translate("hello", target_language_code="hi-IN", source_language_code="en-IN")
    assert len(calls) == 2
    assert res["model"]


async def test_gives_up_after_three_attempts(gateway, monkeypatch):
    calls = _mock_transport(monkeypatch, [502, 503, 504, 200])
    with pytest.raises(httpx.HTTPStatusError):
        await gateway.chat_complete([{"role": "user", "content": "hi"}])
    assert len(calls) == 3
    assert len(gateway.sleeps) == 2


async def test_retry_after_header_honoured_and_capped(gateway, monkeypatch):
    _mock_transport(monkeypatch, [(429, {"Retry-After": "30"}), 200])
    await gateway.chat_complete([{"role": "user", "content": "hi"}])
    assert gateway.sleeps == [5.0]


async def test_does_not_retry_400(gateway, monkeypatch):
    calls = _mock_transport(monkeypatch, [400, 200])
    with pytest.raises(httpx.HTTPStatusError):
        await gateway.chat_complete([{"role": "user", "content": "hi"}])
    assert len(calls) == 1


async def test_voice_clone_create_not_retried(gateway, monkeypatch):
    attempts: list[int] = []

    class _VoiceCloning:
        async def create_voice(self, **kwargs):
            attempts.append(1)
            raise httpx.ConnectError("transient")

    class _FakeSDK:
        voice_cloning = _VoiceCloning()

    monkeypatch.setattr(gateway, "_sdk", lambda: _FakeSDK())
    with pytest.raises(httpx.ConnectError):
        await gateway.create_cloned_voice(b"0" * 2000, "s.wav", name="Me")
    assert attempts == [1]


# ── H2(4): daily cap ─────────────────────────────────────────────────────────

def test_daily_cap_raises_budget_exceeded(monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_daily_call_cap", 3)
    for _ in range(3):
        charge_daily_budget()
    assert client_mod.daily_budget_exhausted()
    with pytest.raises(SarvamBudgetExceeded):
        charge_daily_budget()


def test_daily_cap_resets_on_new_ist_day(monkeypatch):
    from datetime import date

    monkeypatch.setattr(get_settings(), "sarvam_daily_call_cap", 1)
    monkeypatch.setattr(client_mod, "_ist_today", lambda: date(2026, 12, 30))
    charge_daily_budget()
    with pytest.raises(SarvamBudgetExceeded):
        charge_daily_budget()
    monkeypatch.setattr(client_mod, "_ist_today", lambda: date(2026, 12, 31))
    charge_daily_budget()  # new IST day, fresh budget


async def test_daily_cap_blocks_http_call_before_network(gateway, monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_daily_call_cap", 1)
    calls = _mock_transport(monkeypatch, [200])
    await gateway.chat_complete([{"role": "user", "content": "one"}])
    with pytest.raises(SarvamBudgetExceeded):
        await gateway.chat_complete([{"role": "user", "content": "two"}])
    assert len(calls) == 1


async def test_each_retry_is_charged(gateway, monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_daily_call_cap", 2)
    calls = _mock_transport(monkeypatch, [503, 503, 200])
    with pytest.raises(SarvamBudgetExceeded):
        await gateway.chat_complete([{"role": "user", "content": "hi"}])
    assert len(calls) == 2


async def test_unconfigured_gateway_is_not_charged(monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_daily_call_cap", 1)
    gw = SarvamGateway()
    with pytest.raises(RuntimeError):
        await gw.chat_complete([{"role": "user", "content": "hi"}])
    charge_daily_budget()  # the single budgeted call is still available
