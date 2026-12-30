"""FIX C2: Telegram/WhatsApp webhooks authenticate the caller and never fall back to another user."""

from __future__ import annotations

import hashlib
import hmac
import json

from fastapi.testclient import TestClient

from app.config import get_settings
from app.models import Expense, User

TG_SECRET = "tg-test-secret"
WA_SECRET = "wa-test-app-secret"


def _tg_payload(chat_id: int | str, text: str = "Auto 140, Chai 25") -> dict:
    return {"message": {"chat": {"id": chat_id}, "text": text}}


def _wa_body(phone: str, text: str = "Auto 140, Chai 25") -> bytes:
    payload = {"entry": [{"changes": [{"value": {"messages": [{"from": phone, "text": {"body": text}}]}}]}]}
    return json.dumps(payload).encode("utf-8")


def _wa_sig(body: bytes, secret: str = WA_SECRET) -> str:
    return "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


def _fixture_user(db_session) -> User:
    return db_session.query(User).filter(User.email == "tester@kanjoos.app").one()


def _expense_count(db_session, user: User) -> int:
    return db_session.query(Expense).filter(Expense.user_id == user.id).count()


def test_webhooks_disabled_when_secret_unset_503(client: TestClient):
    tg = client.post("/api/bot/telegram/webhook", json=_tg_payload(1))
    body = _wa_body("919999999999")
    wa = client.post("/api/bot/whatsapp/webhook", content=body, headers={"X-Hub-Signature-256": _wa_sig(body)})
    assert tg.status_code == 503
    assert wa.status_code == 503


def test_telegram_webhook_rejects_missing_or_wrong_secret(client: TestClient, monkeypatch):
    monkeypatch.setattr(get_settings(), "telegram_webhook_secret", TG_SECRET)
    missing = client.post("/api/bot/telegram/webhook", json=_tg_payload(1))
    wrong = client.post(
        "/api/bot/telegram/webhook", json=_tg_payload(1), headers={"X-Telegram-Bot-Api-Secret-Token": "nope"}
    )
    assert missing.status_code == 403
    assert wrong.status_code == 403


def test_whatsapp_webhook_rejects_bad_signature(client: TestClient, monkeypatch):
    monkeypatch.setattr(get_settings(), "whatsapp_app_secret", WA_SECRET)
    body = _wa_body("919999999999")
    missing = client.post("/api/bot/whatsapp/webhook", content=body)
    wrong = client.post(
        "/api/bot/whatsapp/webhook", content=body, headers={"X-Hub-Signature-256": _wa_sig(body, "other-secret")}
    )
    tampered = client.post(
        "/api/bot/whatsapp/webhook", content=body + b" ", headers={"X-Hub-Signature-256": _wa_sig(body)}
    )
    assert missing.status_code == 403
    assert wrong.status_code == 403
    assert tampered.status_code == 403


def test_telegram_unknown_chat_writes_no_expense(client: TestClient, auth_headers: dict, db_session, monkeypatch):
    monkeypatch.setattr(get_settings(), "telegram_webhook_secret", TG_SECRET)
    user = _fixture_user(db_session)
    before = _expense_count(db_session, user)
    resp = client.post(
        "/api/bot/telegram/webhook", json=_tg_payload(424242), headers={"X-Telegram-Bot-Api-Secret-Token": TG_SECRET}
    )
    assert resp.status_code == 200
    assert resp.json() == {"ok": True, "linked": False}
    assert _expense_count(db_session, user) == before
    assert db_session.query(Expense).count() == 0


def test_whatsapp_unknown_phone_writes_no_expense(client: TestClient, auth_headers: dict, db_session, monkeypatch):
    monkeypatch.setattr(get_settings(), "whatsapp_app_secret", WA_SECRET)
    body = _wa_body("910000000000")
    resp = client.post("/api/bot/whatsapp/webhook", content=body, headers={"X-Hub-Signature-256": _wa_sig(body)})
    assert resp.status_code == 200
    assert resp.json() == {"ok": True, "linked": False}
    assert db_session.query(Expense).count() == 0


def test_telegram_webhook_linked_chat_logs_expense(client: TestClient, auth_headers: dict, db_session, monkeypatch):
    monkeypatch.setattr(get_settings(), "telegram_webhook_secret", TG_SECRET)
    user = _fixture_user(db_session)
    user.telegram_chat_id = "777"
    db_session.commit()
    resp = client.post(
        "/api/bot/telegram/webhook", json=_tg_payload(777), headers={"X-Telegram-Bot-Api-Secret-Token": TG_SECRET}
    )
    assert resp.status_code == 200
    assert resp.json()["logged_count"] == 2
    assert _expense_count(db_session, user) == 2


def test_whatsapp_webhook_valid_signature_linked_phone_logs_expense(
    client: TestClient, auth_headers: dict, db_session, monkeypatch
):
    monkeypatch.setattr(get_settings(), "whatsapp_app_secret", WA_SECRET)
    user = _fixture_user(db_session)
    user.whatsapp_phone = "919876543210"
    db_session.commit()
    body = _wa_body("919876543210")
    resp = client.post("/api/bot/whatsapp/webhook", content=body, headers={"X-Hub-Signature-256": _wa_sig(body)})
    assert resp.status_code == 200
    assert resp.json()["logged_count"] == 2
    assert _expense_count(db_session, user) == 2
