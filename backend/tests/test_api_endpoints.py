"""End-to-end FastAPI API & Authentication integration tests (offline deterministic)."""

from __future__ import annotations

from fastapi.testclient import TestClient
from app.auth.security import create_oauth_state, verify_oauth_state


def test_health_and_auth_guards(client: TestClient):
    h = client.get("/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    # Protected route rejects missing token
    me_unauth = client.get("/api/auth/me")
    assert me_unauth.status_code == 401

    # OAuth state CSRF validation accepts valid and rejects tampered state
    valid_state = create_oauth_state(platform="mobile", provider="google")
    decoded = verify_oauth_state(valid_state, expected_provider="google")
    assert decoded["platform"] == "mobile"

    bad_cb = client.get("/api/auth/google/callback?code=fake&state=tampered.jwt.token")
    assert bad_cb.status_code == 400


def test_onboarding_multilingual_city_and_transit_preferences(client: TestClient, auth_headers: dict):
    langs = client.get("/api/sarvam/languages")
    assert langs.status_code == 200
    assert langs.json()["total"] == 23  # 22 scheduled Indian languages + English

    upd = client.patch(
        "/api/auth/onboarding",
        headers=auth_headers,
        json={
            "preferred_language": "ta-IN",
            "speech_style": "codemix",
            "persona": "strict_parent",
            "city": "Hyderabad",
            "prefer_public_transit": True,
            "transit_preference": "always_suggest",
            "max_extra_transit_mins": 20,
            "min_transit_savings_inr": 50,
            "monthly_income": 60000,
            "fixed_bills_total": 20000,
            "monthly_savings_target": 15000,
            "onboarding_completed": True,
            "first_goal_title": "Ladakh Bike Trip",
            "first_goal_target": 25000,
        },
    )
    assert upd.status_code == 200
    u = upd.json()
    assert u["preferred_language"] == "ta-IN"
    assert u["persona"] == "strict_parent"
    assert u["city"] == "Hyderabad"
    assert u["transit_preference"] == "always_suggest"
    assert u["onboarding_completed"] is True

    goals = client.get("/api/goals", headers=auth_headers).json()
    assert any(g["title"] == "Ladakh Bike Trip" for g in goals)


def test_expense_lifecycle_split_shift_udhaar_and_goal_claim(client: TestClient, auth_headers: dict):
    # 1. Create mixed Blinkit expense (offline deterministic with use_sarvam=false)
    res = client.post(
        "/api/expenses?use_sarvam=false",
        headers=auth_headers,
        json={
            "merchant": "Blinkit",
            "description": "Milk and chips late order",
            "amount": 320,
            "convenience_fee_total": 45,
            "line_items": [
                {"item_name": "Amul Milk", "quantity": 1, "price": 75, "item_tier": "need"},
                {"item_name": "Doritos", "quantity": 1, "price": 200, "item_tier": "impulse"},
                {"item_name": "Handling Fee", "quantity": 1, "price": 45, "item_tier": "fee"},
            ],
        },
    )
    assert res.status_code == 200
    payload = res.json()
    exp_id = payload["expense"]["id"]
    assert payload["nudge"] is not None
    assert "Was that really necessary" in payload["nudge"]["title"]

    # 2. Shift expense tier & triage status
    shifted = client.patch(
        f"/api/expenses/{exp_id}/shift",
        headers=auth_headers,
        json={"intent_tier": "want", "triage_status": "worth_it"},
    )
    assert shifted.status_code == 200
    assert shifted.json()["intent_tier"] == "want"
    assert shifted.json()["triage_status"] == "worth_it"

    # 3. Re-split line items
    resplit = client.put(
        f"/api/expenses/{exp_id}/split-items",
        headers=auth_headers,
        json={
            "line_items": [
                {"item_name": "Amul Milk", "quantity": 1, "price": 200, "item_tier": "need"},
                {"item_name": "Doritos", "quantity": 1, "price": 75, "item_tier": "impulse"},
                {"item_name": "Handling Fee", "quantity": 1, "price": 45, "item_tier": "fee"},
            ]
        },
    )
    assert resplit.status_code == 200
    assert resplit.json()["intent_tier"] == "need"

    # 4. Group dinner Udhaar split & settle
    split_res = client.post(
        "/api/expenses?use_sarvam=false",
        headers=auth_headers,
        json={
            "merchant": "Meghana Foods",
            "amount": 2000,
            "user_share_amount": 500,
            "is_split": True,
            "udhaar_friends": [
                {"friend_name": "Rahul", "amount_owed": 500},
                {"friend_name": "Priya", "amount_owed": 500},
                {"friend_name": "Amit", "amount_owed": 500},
            ],
        },
    )
    assert split_res.status_code == 200
    udhaar_list = client.get("/api/udhaar", headers=auth_headers).json()
    assert len(udhaar_list) == 3
    settled = client.patch(f"/api/udhaar/{udhaar_list[0]['id']}/settle", headers=auth_headers)
    assert settled.status_code == 200
    assert settled.json()["status"] == "settled"

    # 5. Claim savings into Goal Jar
    claim = client.post(
        "/api/goals/claim-savings",
        headers=auth_headers,
        json={"amount": 180, "reason": "Took Purple Line Metro instead of Auto"},
    )
    assert claim.status_code == 200
    assert claim.json()["total_claimed_savings"] == 180.0


def test_sms_batch_import_prevents_duplicates(client: TestClient, auth_headers: dict):
    sms = "HDFC Bank: Rs.245.00 debited from A/c XX9981 to VPA zomato@hdfcbank via UPI."
    first = client.post(
        "/api/expenses/parse-text",
        headers=auth_headers,
        json={"text": sms, "source_modality": "sms", "auto_save": True, "use_sarvam": False},
    )
    assert first.status_code == 200
    assert len(first.json()["saved_expenses"]) == 1
    assert "9981" not in first.json()["redacted_input"]

    second = client.post(
        "/api/expenses/parse-text",
        headers=auth_headers,
        json={"text": sms, "source_modality": "sms", "auto_save": True, "use_sarvam": False},
    )
    assert second.status_code == 200
    assert len(second.json()["saved_expenses"]) == 0
    assert second.json()["duplicates_skipped"] == 1


def test_transit_detect_city_and_food_mcp_toggle(client: TestClient, auth_headers: dict):
    det = client.post("/api/transit/detect-city", headers=auth_headers, json={"lat": 28.6139, "lng": 77.2090})
    assert det.status_code == 200
    assert det.json()["city"] == "Delhi NCR"

    route = client.post(
        "/api/transit/analyze",
        headers=auth_headers,
        json={"origin": "Hauz Khas", "destination": "Rajiv Chowk", "actual_auto_fare": 190},
    )
    assert route.status_code == 200
    assert route.json()["verdict"] == "transit_wins"

    # MCP toggle sandbox <-> live_mcp + OAuth starter
    conns = client.get("/api/food/mcp/connections", headers=auth_headers).json()["connections"]
    assert len(conns) == 3

    oauth = client.get("/api/food/mcp/oauth/zomato/start", headers=auth_headers)
    assert oauth.status_code == 200
    assert "authorize_url" in oauth.json()

    food = client.post(
        "/api/food/optimize?use_sarvam=false",
        headers=auth_headers,
        json={"craving": "Biryani", "city": "Bengaluru", "include_recipe": True},
    )
    assert food.status_code == 200
    assert food.json()["best_value_deal"] is not None
    assert food.json()["easy_recipe"] is not None
