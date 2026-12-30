"""FIX M1 / M5: cool-off 'resisted' only after unlock; group splits restricted to members, paise-exact."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.models import CoolOffItem, Expense


def _park(client: TestClient, headers: dict, amount: float = 1999) -> str:
    resp = client.post(
        "/api/cooloff",
        headers=headers,
        json={"item_name": "Headphones", "merchant": "Amazon", "amount": amount, "cooloff_hours": 24, "use_sarvam": False},
    )
    assert resp.status_code == 200
    return resp.json()["item"]["id"]


def _backdate_unlock(db_session, item_id: str, *, naive: bool = False) -> None:
    item = db_session.get(CoolOffItem, item_id)
    past = datetime.now(timezone.utc) - timedelta(minutes=1)
    item.unlock_at = past.replace(tzinfo=None) if naive else past
    db_session.commit()


# ── M1 ───────────────────────────────────────────────────────────────────────

def test_resist_before_unlock_returns_409(client: TestClient, auth_headers: dict):
    item_id = _park(client, auth_headers)
    before = client.get("/api/auth/me", headers=auth_headers).json()
    resp = client.post(f"/api/cooloff/{item_id}/resolve", headers=auth_headers, json={"decision": "resisted"})
    assert resp.status_code == 409
    assert "remaining" in resp.json()["detail"].lower()
    me = client.get("/api/auth/me", headers=auth_headers).json()
    assert me["kanjoos_xp"] == before["kanjoos_xp"]
    assert me["total_claimed_savings"] == before["total_claimed_savings"]
    # still cooling, so it can be resolved later
    listing = client.get("/api/cooloff", headers=auth_headers).json()
    assert listing["items"][0]["status"] == "cooling"


def test_resist_after_unlock_succeeds(client: TestClient, auth_headers: dict, db_session):
    item_id = _park(client, auth_headers)
    _backdate_unlock(db_session, item_id, naive=True)  # SQLite returns naive datetimes: treated as UTC
    xp_before = client.get("/api/auth/me", headers=auth_headers).json()["kanjoos_xp"]
    resp = client.post(f"/api/cooloff/{item_id}/resolve", headers=auth_headers, json={"decision": "resisted"})
    assert resp.status_code == 200
    assert resp.json()["kanjoos_xp"] == xp_before + 50
    assert resp.json()["total_claimed_savings"] == 1999.0


def test_bought_allowed_before_unlock(client: TestClient, auth_headers: dict):
    item_id = _park(client, auth_headers)
    resp = client.post(f"/api/cooloff/{item_id}/resolve", headers=auth_headers, json={"decision": "bought"})
    assert resp.status_code == 200
    assert resp.json()["logged_expense_id"]


# ── M5 ───────────────────────────────────────────────────────────────────────

def _group(client: TestClient, headers: dict) -> str:
    resp = client.post(
        "/api/splitwise/groups",
        headers=headers,
        json={
            "name": "Flat 302",
            "members": [
                {"name": "Me", "is_self": True},
                {"name": "Rohan"},
                {"name": "Ananya"},
            ],
        },
    )
    assert resp.status_code == 200
    return resp.json()["id"]


def test_group_expense_rejects_non_member(client: TestClient, auth_headers: dict):
    gid = _group(client, auth_headers)
    bad_split = client.post(
        f"/api/splitwise/groups/{gid}/expenses",
        headers=auth_headers,
        json={"description": "Pizza", "amount": 600, "paid_by_member": "Rohan", "split_between": ["Rohan", "Mallory"]},
    )
    bad_payer = client.post(
        f"/api/splitwise/groups/{gid}/expenses",
        headers=auth_headers,
        json={"description": "Pizza", "amount": 600, "paid_by_member": "Mallory", "split_between": ["Rohan", "Ananya"]},
    )
    assert bad_split.status_code == 400
    assert bad_payer.status_code == 400


def test_three_way_split_shares_sum_to_total(client: TestClient, auth_headers: dict, db_session):
    gid = _group(client, auth_headers)
    resp = client.post(
        f"/api/splitwise/groups/{gid}/expenses",
        headers=auth_headers,
        json={"description": "Groceries", "amount": 100, "paid_by_member": "rohan", "split_between": ["Me", "Rohan", "Ananya"]},
    )
    assert resp.status_code == 200
    exp = db_session.query(Expense).filter(Expense.external_id.like("local_grp_%")).one()
    # Me is first in split order, so Me carries the extra paisa: 33.34 + 33.33 + 33.33 = 100.00
    assert exp.user_share_amount == 33.34


def test_split_share_when_self_is_not_first(client: TestClient, auth_headers: dict, db_session):
    gid = _group(client, auth_headers)
    resp = client.post(
        f"/api/splitwise/groups/{gid}/expenses",
        headers=auth_headers,
        json={"description": "Cab", "amount": 100, "paid_by_member": "Me", "split_between": ["Rohan", "Ananya", "Me"]},
    )
    assert resp.status_code == 200
    exp = db_session.query(Expense).filter(Expense.external_id.like("local_grp_%")).one()
    assert exp.user_share_amount == 33.33


def test_group_expense_accepts_you_alias_for_self(client: TestClient, auth_headers: dict, db_session):
    gid = _group(client, auth_headers)
    resp = client.post(
        f"/api/splitwise/groups/{gid}/expenses",
        headers=auth_headers,
        json={"description": "Wifi", "amount": 999, "paid_by_member": "You", "split_between": ["You", "Rohan"]},
    )
    assert resp.status_code == 200
    exp = db_session.query(Expense).filter(Expense.external_id.like("local_grp_%")).one()
    assert exp.user_share_amount == 499.5
