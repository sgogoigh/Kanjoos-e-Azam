"""FIX H8 (server side): a retried parse-text request with the same client_request_id saves once."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.models import Expense


def _parse(client: TestClient, headers: dict, text: str, request_id: str | None = None):
    body = {"text": text, "source_modality": "manual", "auto_save": True, "use_sarvam": False}
    if request_id is not None:
        body["client_request_id"] = request_id
    return client.post("/api/expenses/parse-text", headers=headers, json=body)


def test_parse_text_same_client_request_id_saves_once(client: TestClient, auth_headers: dict, db_session):
    first = _parse(client, auth_headers, "Auto 150, Chai 25", "q-1a2b3c")
    assert first.status_code == 200
    assert len(first.json()["saved_expenses"]) == 2
    retry = _parse(client, auth_headers, "Auto 150, Chai 25", "q-1a2b3c")
    assert retry.status_code == 200
    assert retry.json()["saved_expenses"] == []
    assert retry.json()["duplicates_skipped"] == 2
    assert db_session.query(Expense).count() == 2


def test_parse_text_without_request_id_unchanged(client: TestClient, auth_headers: dict, db_session):
    _parse(client, auth_headers, "Auto 150, Chai 25")
    again = _parse(client, auth_headers, "Auto 150, Chai 25")
    assert len(again.json()["saved_expenses"]) == 2
    assert again.json()["duplicates_skipped"] == 0
    assert db_session.query(Expense).count() == 4


def test_different_request_ids_both_save(client: TestClient, auth_headers: dict, db_session):
    _parse(client, auth_headers, "Chai 25", "q-1")
    _parse(client, auth_headers, "Chai 25", "q-2")
    assert db_session.query(Expense).count() == 2


def test_request_id_is_scoped_per_user(client: TestClient, auth_headers: dict, db_session):
    _parse(client, auth_headers, "Chai 25", "shared-id")
    other = client.post("/api/auth/demo", json={"name": "B", "email": "b@kanjoos.app", "seed_demo_data": False})
    other_headers = {"Authorization": f"Bearer {other.json()['access_token']}"}
    resp = _parse(client, other_headers, "Chai 25", "shared-id")
    assert len(resp.json()["saved_expenses"]) == 1


def test_invalid_client_request_id_rejected(client: TestClient, auth_headers: dict):
    assert _parse(client, auth_headers, "Chai 25", "bad id with spaces").status_code == 422
    assert _parse(client, auth_headers, "Chai 25", "x" * 65).status_code == 422
