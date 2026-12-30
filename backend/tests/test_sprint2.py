"""Comprehensive Unit, Edge-Case, API & Live Sarvam Tests for Sprint 2 Features (F2–F9 & 22-Lang UI)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.engines.chillar import compute_chillar_roundup, evaluate_sale_shield
from app.engines.cooloff import compute_unlock_time, evaluate_impulse_regret_risk
from app.engines.i18n_ui import BASE_UI_STRINGS, get_localized_ui_strings
from app.engines.splitwise import compute_minimal_settlements
from app.engines.statement_audit import audit_bank_csv_with_purposes
from app.engines.subscriptions import analyze_subscriptions
from app.models import CoolOffItem, Expense, RecurringBill, User


# ── Feature 2: Splitwise Minimal-Transfer Settlement Tests ───────────────────

def test_minimal_settlement_algorithm_collapses_group_debts_with_upi_links():
    members = [
        {"name": "You", "upi_id": "you@okaxis"},
        {"name": "Rohan", "upi_id": "rohan@okhdfc"},
        {"name": "Ananya", "upi_id": "ananya@ybl"},
        {"name": "Karthik", "upi_id": "karthik@oksbi"},
    ]
    expenses = [
        {"amount": 2800, "paid_by": "Rohan", "split_between": ["You", "Rohan", "Ananya", "Karthik"]},
        {"amount": 6000, "paid_by": "You", "split_between": ["You", "Rohan", "Ananya", "Karthik"]},
        {"amount": 1600, "paid_by": "Ananya", "split_between": ["You", "Rohan", "Ananya", "Karthik"]},
        {"amount": 2400, "paid_by": "Karthik", "split_between": ["You", "Rohan", "Ananya", "Karthik"]},
    ]
    res = compute_minimal_settlements(members, expenses)
    assert res["total_group_spend"] == 12800.0
    # Net balances sum to 0 (conservation of money!)
    assert abs(sum(res["net_balances"].values())) < 0.01
    # 4 members -> at most 3 minimal transfers
    assert res["transfer_count"] <= 3
    assert all(t["upi_link"].startswith("upi://pay?") and "cu=INR" in t["upi_link"] for t in res["minimal_transfers"])

    # Already balanced group -> 0 transfers
    bal = compute_minimal_settlements(
        [{"name": "A"}, {"name": "B"}],
        [{"amount": 500, "paid_by": "A", "split_between": ["A", "B"]}, {"amount": 500, "paid_by": "B", "split_between": ["A", "B"]}],
    )
    assert bal["transfer_count"] == 0


def test_splitwise_sync_connects_personal_share_to_budget_without_duplicates(client: TestClient, auth_headers: dict):
    first = client.post("/api/splitwise/sync?force_mode=sandbox", headers=auth_headers)
    assert first.status_code == 200
    d1 = first.json()
    assert d1["imported_count"] == 5
    assert d1["total_personal_share_synced_inr"] == 4000.0  # 16,000 / 4

    second = client.post("/api/splitwise/sync?force_mode=sandbox", headers=auth_headers)
    assert second.status_code == 200
    assert second.json()["imported_count"] == 0
    assert second.json()["skipped_duplicates"] == 5

    # Creating a custom group & adding an expense reflects in minimal settlements
    grp = client.post(
        "/api/splitwise/groups",
        headers=auth_headers,
        json={
            "name": "Goa Trip Squad",
            "members": [
                {"name": "You", "upi_id": "me@upi", "is_self": True},
                {"name": "Vikram", "upi_id": "vikram@upi"},
            ],
        },
    ).json()
    added = client.post(
        f"/api/splitwise/groups/{grp['id']}/expenses",
        headers=auth_headers,
        json={"description": "Scooter Rental", "amount": 1200, "paid_by_member": "You", "split_between": ["You", "Vikram"]},
    ).json()
    assert added["settlement"]["transfer_count"] == 1
    assert added["settlement"]["minimal_transfers"][0]["from"] == "Vikram"
    assert added["settlement"]["minimal_transfers"][0]["amount_inr"] == 600.0


# ── Feature 3: Subscription Assassin Tests ───────────────────────────────────

def test_subscription_assassin_verdicts_and_roi():
    bills = [
        RecurringBill(id="1", user_id="u1", name="PG Rent", amount=15000, category="bills", billing_day=1, logged_uses_this_month=30, status="active", active=True),
        RecurringBill(id="2", user_id="u1", name="Zomato Gold", amount=299, category="food_delivery", billing_day=10, logged_uses_this_month=8, fee_savings_this_month=480, status="active", active=True),
        RecurringBill(id="3", user_id="u1", name="Netflix Standard", amount=649, category="entertainment", billing_day=14, logged_uses_this_month=0, fee_savings_this_month=0, status="active", active=True),
        RecurringBill(id="4", user_id="u1", name="Cult.fit", amount=1499, category="health", billing_day=18, logged_uses_this_month=2, fee_savings_this_month=0, status="active", active=True),
    ]
    res = analyze_subscriptions(bills)
    by_name = {s["name"]: s for s in res["subscriptions"]}
    assert by_name["PG Rent"]["verdict"] == "essential"
    assert by_name["Zomato Gold"]["verdict"] == "keep"
    assert by_name["Netflix Standard"]["verdict"] == "kill"
    assert by_name["Cult.fit"]["verdict"] == "review"
    assert res["kill_candidates_count"] == 1
    assert res["potential_annual_savings_inr"] == (649 + 1499) * 12


def test_subscription_api_lifecycle(client: TestClient, auth_headers: dict):
    add = client.post(
        "/api/subscriptions",
        headers=auth_headers,
        json={"name": "Unused OTT", "amount": 499, "category": "entertainment", "billing_day": 15, "logged_uses_this_month": 0},
    )
    assert add.status_code == 200
    sub_id = add.json()["subscriptions"][0]["id"]
    assert add.json()["subscriptions"][0]["verdict"] == "kill"

    paused = client.patch(f"/api/subscriptions/{sub_id}/status?status=paused", headers=auth_headers)
    assert paused.status_code == 200
    assert paused.json()["subscriptions"][0]["status"] == "paused"


# ── Feature 4: Purpose-Annotated Statement Email & Bank CSV Forensic Audit ───

def test_purpose_annotated_statement_email_and_bank_csv_audit(client: TestClient, auth_headers: dict):
    client.post(
        "/api/expenses?use_sarvam=false",
        headers=auth_headers,
        json={"merchant": "Zomato", "description": "Late night biryani craving after hackathon", "amount": 420, "convenience_fee_total": 75},
    )
    rep = client.post(
        "/api/statements/email-report",
        headers=auth_headers,
        json={"recipient_email": "tester@kanjoos.app", "include_audio_roast": False, "use_sarvam": False},
    )
    assert rep.status_code == 200
    body = rep.json()
    assert "Late night biryani craving after hackathon" in body["html_preview"]
    assert "Purpose / Description" in body["csv_content"]
    assert body["delivery_mode"] in {"smtp_sent", "preview_ready"}

    # Bank CSV audit cross-references cryptic bank row with Kanjoos description
    bank_csv = "Date,Narration,Debit\n2026-12-27,UPI/DR/892193/ZOMATO/HDFC,420\n2026-12-27,UPI/DR/112233/UNKNOWNSHOP,950\n"
    audit = client.post("/api/statements/audit-csv", headers=auth_headers, json={"csv_text": bank_csv})
    assert audit.status_code == 200
    ad = audit.json()
    assert ad["matched_with_purpose_count"] == 1
    assert ad["unannotated_bank_rows_count"] == 1
    assert "Late night biryani" in ad["matched_rows"][0]["annotated_purpose"]


# ── Feature 5: Chillar Round-Up Auto-Sweep & Festival Sale Shield ────────────

def test_chillar_roundup_edge_cases_and_sale_shield(client: TestClient, auth_headers: dict):
    assert compute_chillar_roundup(182, 10) == 8.0
    assert compute_chillar_roundup(182, 50) == 18.0
    assert compute_chillar_roundup(182, 100) == 18.0
    assert compute_chillar_roundup(200, 10) == 0.0
    assert compute_chillar_roundup(200, 50) == 0.0
    assert compute_chillar_roundup(0, 10) == 0.0

    # Enable Sale Shield cap ₹2,000 + Chillar round to ₹50
    client.patch(
        "/api/chillar/settings",
        headers=auth_headers,
        json={"chillar_enabled": True, "chillar_round_to": 50, "sale_shield_active": True, "sale_shield_name": "Big Billion Shield", "sale_shield_cap": 2000},
    )
    s1 = client.post("/api/chillar/sale-spend", headers=auth_headers, json={"merchant": "Flipkart", "amount": 1620}).json()
    assert s1["chillar_swept_inr"] == 30.0
    assert s1["sale_shield"]["status"] == "warning"  # 81% of 2000

    s2 = client.post("/api/chillar/sale-spend", headers=auth_headers, json={"merchant": "Myntra", "amount": 500}).json()
    assert s2["sale_shield"]["status"] == "breached"


# ── Feature 6: Consent Voice Cloning Guard ───────────────────────────────────

def test_voice_cloning_enforces_explicit_consent(client: TestClient, auth_headers: dict):
    resp = client.post(
        "/api/voice-clone/create",
        headers=auth_headers,
        data={"name": "Mom Voice", "consent_confirmed": "false"},
        files={"file": ("sample.wav", b"0" * 4000, "audio/wav")},
    )
    assert resp.status_code == 400
    assert "consent" in resp.json()["detail"].lower()


# ── Feature 7 & 8: Bilingual Warranty Vault + WhatsApp/Telegram Bot Webhooks ─

def test_vault_document_and_bot_webhooks(client: TestClient, auth_headers: dict):
    doc = client.post(
        "/api/vault",
        headers=auth_headers,
        json={
            "title": "Laptop Warranty",
            "doc_type": "warranty",
            "merchant": "Croma",
            "amount": 65000,
            "warranty_expiry_date": "2027-12-27",
            "source_language": "hi-IN",
            "extracted_text": "क्रॉमा बिल ₹65,000 वारंटी 27 दिसंबर 2027 तक",
        },
    ).json()
    assert doc["warranty_days_remaining"] >= 360

    tr = client.post(
        f"/api/vault/{doc['id']}/translate",
        headers=auth_headers,
        json={"target_language_code": "en-IN", "use_sarvam": False},
    )
    assert tr.status_code == 200
    assert tr.json()["document"]["translated_language"] == "en-IN"

    # WhatsApp verification guard
    bad_wa = client.get("/api/bot/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345")
    assert bad_wa.status_code == 403
    ok_wa = client.get("/api/bot/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=kanjoos_verify_token&hub.challenge=12345")
    assert ok_wa.status_code == 200
    assert ok_wa.json() == 12345

    # Interactive WhatsApp & Telegram bot simulator
    sim = client.post(
        "/api/bot/simulate",
        headers=auth_headers,
        json={"channel": "whatsapp", "message": "Auto 140, Chai 25", "use_sarvam": False},
    )
    assert sim.status_code == 200
    assert sim.json()["logged_count"] == 2
    assert "WhatsApp" in sim.json()["bot_reply"]


# ── Feature 1: 24-Hour "Pause & Cool-Off" Vault Tests ────────────────────────

def test_cooloff_unlock_math_and_regret_heuristic_edge_cases():
    from datetime import datetime, timezone

    # 11:30 PM IST (18:00 UTC) -> tomorrow 10:00 AM IST is 10.5 hours away (04:30 UTC next day)
    late_utc = datetime(2026, 12, 26, 18, 0, tzinfo=timezone.utc)
    unlock_10am = compute_unlock_time(late_utc, next_10am_ist=True)
    assert unlock_10am == datetime(2026, 12, 27, 4, 30, tzinfo=timezone.utc)

    # Clamps unreasonable cooloff hours to [1, 168]
    unlock_24 = compute_unlock_time(late_utc, cooloff_hours=24, next_10am_ist=False)
    assert int((unlock_24 - late_utc).total_seconds()) == 24 * 3600


def test_cooloff_vault_lifecycle_resist_drops_to_jar_and_bought_logs_expense(client: TestClient, auth_headers: dict, db_session):
    # 1. Park ₹2,499 Myntra Sneakers
    park = client.post(
        "/api/cooloff",
        headers=auth_headers,
        json={
            "item_name": "Puma RS-X Sneakers",
            "merchant": "Myntra",
            "amount": 2499,
            "reason": "Midnight Instagram ad",
            "cooloff_hours": 24,
            "use_sarvam": False,
        },
    )
    assert park.status_code == 200
    d1 = park.json()
    assert d1["risk_analysis"]["risk_label"] == "high"
    item1_id = d1["item"]["id"]
    assert d1["summary"]["active_parked_inr"] == 2499.0

    # Check-in voice script (offline template fallback)
    chk = client.post(f"/api/cooloff/{item1_id}/checkin-voice?include_audio=false&use_sarvam=false", headers=auth_headers)
    assert chk.status_code == 200
    assert "2,499" in chk.json()["message"]

    # 2. Resist temptation -> drops ₹2,499 straight into Goal Jar + awards +50 Kanjoos XP
    db_session.get(CoolOffItem, item1_id).unlock_at = datetime.now(timezone.utc) - timedelta(seconds=1)  # FIX M1
    db_session.commit()
    resisted = client.post(
        f"/api/cooloff/{item1_id}/resolve",
        headers=auth_headers,
        json={"decision": "resisted"},
    )
    assert resisted.status_code == 200
    rbody = resisted.json()
    assert rbody["goal_jar"]["current_saved"] == 2499.0
    assert rbody["total_claimed_savings"] == 2499.0
    assert rbody["kanjoos_xp"] >= 50
    assert rbody["summary"]["total_resisted_inr"] == 2499.0

    # Double-resolve guard must fail cleanly with 400
    dup = client.post(f"/api/cooloff/{item1_id}/resolve", headers=auth_headers, json={"decision": "resisted"})
    assert dup.status_code == 400

    # 3. Park another item & decide "bought" -> cleanly logs an Expense without guilt
    park2 = client.post(
        "/api/cooloff",
        headers=auth_headers,
        json={"item_name": "Ergonomic Laptop Stand", "merchant": "Amazon", "amount": 1200, "use_sarvam": False},
    ).json()
    item2_id = park2["item"]["id"]
    bought = client.post(
        f"/api/cooloff/{item2_id}/resolve",
        headers=auth_headers,
        json={"decision": "bought"},
    )
    assert bought.status_code == 200
    assert bought.json()["logged_expense_id"] is not None
    exps = client.get("/api/expenses", headers=auth_headers).json()
    assert any(e["merchant"] == "Amazon" and e["amount"] == 1200.0 for e in exps)


def test_account_reset_preferences_expenses_and_full_scope(client: TestClient, auth_headers: dict):
    # Customize preferences & log an expense
    client.patch(
        "/api/auth/onboarding",
        headers=auth_headers,
        json={"preferred_language": "ta-IN", "city": "Mumbai", "transit_preference": "metro_only"},
    )
    client.post(
        "/api/expenses?use_sarvam=false",
        headers=auth_headers,
        json={"merchant": "Cafe", "amount": 150},
    )

    # 1. Reset ONLY preferences -> expenses remain intact!
    r1 = client.post("/api/auth/reset", headers=auth_headers, json={"scope": "preferences"})
    assert r1.status_code == 200
    assert r1.json()["user"]["preferred_language"] == "en-IN"
    assert r1.json()["user"]["city"] == "Bengaluru"
    assert len(client.get("/api/expenses", headers=auth_headers).json()) == 1

    # 2. Reset ONLY expenses -> onboarding stays completed, expenses cleared!
    r2 = client.post("/api/auth/reset", headers=auth_headers, json={"scope": "expenses"})
    assert r2.status_code == 200
    assert len(client.get("/api/expenses", headers=auth_headers).json()) == 0

    # 3. Full reset -> onboarding_completed returns to False cleanly
    r3 = client.post("/api/auth/reset", headers=auth_headers, json={"scope": "full"})
    assert r3.status_code == 200
    assert r3.json()["user"]["onboarding_completed"] is False


# ── Live Sarvam Sprint 2 Tests (22-Lang UI Localization & Vault Translation) ─

@pytest.mark.live_sarvam
@pytest.mark.asyncio
@pytest.mark.parametrize("lang_code", ["ta-IN", "bn-IN", "kn-IN", "mr-IN", "as-IN"])
async def test_live_full_ui_strings_localization_and_caching(lang_code: str):
    res = await get_localized_ui_strings(lang_code, use_sarvam=True)
    assert res["language_code"] == lang_code
    assert set(BASE_UI_STRINGS.keys()).issubset(res["strings"].keys())
    # Verify actual non-ASCII native Indic script characters appear across translated UI buttons
    sample_val = res["strings"]["daily_safe_to_spend"] + res["strings"]["goal_jars"] + res["strings"]["nav_toolkit"]
    assert any(ord(ch) > 127 for ch in sample_val), f"Expected {lang_code} Indic script, got: {sample_val}"

    # Second fetch must hit instant cache
    res2 = await get_localized_ui_strings(lang_code, use_sarvam=True)
    assert res2["cached"] is True


@pytest.mark.live_sarvam
def test_live_vault_bilingual_translation_via_sarvam(client: TestClient, auth_headers: dict):
    doc = client.post(
        "/api/vault",
        headers=auth_headers,
        json={
            "title": "Apollo 80D Health Checkup Receipt",
            "doc_type": "medical_80d",
            "merchant": "Apollo Diagnostics",
            "amount": 3200,
            "source_language": "ta-IN",
            "extracted_text": "அப்போலோ மருத்துவமனை பரிசோதனை ரசீது ₹3,200 - வருமான வரி 80D சலுகைக்கு செல்லுபடியாகும்",
        },
    ).json()
    tr = client.post(
        f"/api/vault/{doc['id']}/translate",
        headers=auth_headers,
        json={"target_language_code": "en-IN", "use_sarvam": True},
    )
    assert tr.status_code == 200
    translated = tr.json()["document"]["translated_text"].lower()
    assert "apollo" in translated or "80d" in translated or "receipt" in translated or "hospital" in translated


@pytest.mark.live_sarvam
@pytest.mark.asyncio
async def test_live_cooloff_prism_regret_scoring_and_bulbul_checkin(client: TestClient, auth_headers: dict):
    sneakers = await evaluate_impulse_regret_risk(
        item_name="Limited Edition Sneakers",
        merchant="Myntra",
        amount=2499,
        reason="Saw an Instagram reel at midnight",
        use_sarvam=True,
    )
    medicine = await evaluate_impulse_regret_risk(
        item_name="Apollo Pharmacy Fever Tablets & ORS",
        merchant="Apollo Pharmacy",
        amount=180,
        category="health",
        reason="Doctor prescribed fever medicine",
        use_sarvam=True,
    )
    assert sneakers["model"] == "sarvam-prism"
    assert sneakers["regret_score"] > medicine["regret_score"], (
        f"Expected midnight Myntra sneakers ({sneakers['regret_score']}) > medicine ({medicine['regret_score']})"
    )

    # Full live check-in voice synthesis via sarvam-105b-conversations + bulbul
    parked = client.post(
        "/api/cooloff",
        headers=auth_headers,
        json={"item_name": "Puma Sneakers", "merchant": "Myntra", "amount": 2499, "use_sarvam": True},
    ).json()
    voice = client.post(
        f"/api/cooloff/{parked['item']['id']}/checkin-voice?include_audio=true&use_sarvam=true",
        headers=auth_headers,
    )
    assert voice.status_code == 200
    vb = voice.json()
    assert vb["message"]
    assert vb["audio"] and len(vb["audio"]["audio_base64"]) > 1000
