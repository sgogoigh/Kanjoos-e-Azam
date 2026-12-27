"""1-Click Realistic Indian Demo Persona Seeder for instant evaluation and testing."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import (
    BulkGroceryItem,
    CommuteLog,
    CoolOffItem,
    Expense,
    ExpenseLineItem,
    GoalJar,
    GroupExpense,
    GroupMember,
    MCPConnection,
    Nudge,
    RecurringBill,
    SharedGroup,
    UdhaarSplit,
    User,
    VaultDocument,
)


def seed_realistic_indian_data(db: Session, user: User) -> None:
    """Populate realistic multi-day Indian UPI/Zomato/Blinkit/Metro/Udhaar data for a user."""
    if db.query(Expense).filter(Expense.user_id == user.id).count() > 0:
        return

    now = datetime.now(timezone.utc)
    settings = get_settings()

    # 1. MCP connections (default Sandbox, ready to switch to Live OAuth anytime)
    if db.query(MCPConnection).filter(MCPConnection.user_id == user.id).count() == 0:
        db.add_all(
            [
                MCPConnection(user_id=user.id, provider="zomato", mode="sandbox", server_url=settings.zomato_mcp_url, oauth_connected=False),
                MCPConnection(user_id=user.id, provider="swiggy", mode="sandbox", server_url=settings.swiggy_mcp_url, oauth_connected=False),
                MCPConnection(user_id=user.id, provider="instamart", mode="sandbox", server_url=settings.swiggy_instamart_mcp_url, oauth_connected=False),
            ]
        )

    # 2. Goal Jars
    db.add_all(
        [
            GoalJar(user_id=user.id, title="Goa Friends Trip", icon="palmtree", target_amount=15000.0, current_saved=4250.0, target_date="2027-03-15"),
            GoalJar(user_id=user.id, title="Noise-Canceling Headphones", icon="headphones", target_amount=6500.0, current_saved=2100.0, target_date="2027-02-20"),
            GoalJar(user_id=user.id, title="Emergency Cushion", icon="shield", target_amount=50000.0, current_saved=18500.0),
        ]
    )

    # 3. Recurring Fixed Bills & Subscriptions (for Subscription Assassin ROI audit!)
    db.add_all(
        [
            RecurringBill(user_id=user.id, name="PG / Flat Rent", amount=14500.0, category="bills", billing_day=1, logged_uses_this_month=30),
            RecurringBill(user_id=user.id, name="ACT Fibernet Wi-Fi", amount=999.0, category="bills", billing_day=5, logged_uses_this_month=30),
            RecurringBill(user_id=user.id, name="Zomato Gold Membership", amount=299.0, category="food_delivery", billing_day=10, logged_uses_this_month=7, fee_savings_this_month=465.0),
            RecurringBill(user_id=user.id, name="Netflix Standard Plan", amount=649.0, category="entertainment", billing_day=14, logged_uses_this_month=0, fee_savings_this_month=0.0),
            RecurringBill(user_id=user.id, name="Cult.fit Elite Pass", amount=1499.0, category="health", billing_day=18, logged_uses_this_month=2, fee_savings_this_month=0.0),
            RecurringBill(user_id=user.id, name="Spotify Duo", amount=149.0, category="entertainment", billing_day=22, logged_uses_this_month=24, fee_savings_this_month=0.0),
        ]
    )

    # 3b. Sample Bilingual Warranty & Tax Vault Document
    db.add_all(
        [
            VaultDocument(
                user_id=user.id,
                title="Sony WH-1000XM5 Headphones Warranty",
                doc_type="warranty",
                merchant="Croma Indiranagar",
                amount=26990.0,
                purchase_date="2026-06-15",
                warranty_expiry_date="2027-06-15",
                source_language="hi-IN",
                extracted_text="Croma बिल: Sony WH-1000XM5 हेडफ़ोन, राशि ₹26,990, 1 वर्ष की अधिकृत वारंटी 15 जून 2027 तक मान्य है।",
            ),
            VaultDocument(
                user_id=user.id,
                title="Apollo Diagnostics 80D Health Checkup Receipt",
                doc_type="medical_80d",
                merchant="Apollo Diagnostics",
                amount=3200.0,
                purchase_date="2026-11-20",
                source_language="ta-IN",
                extracted_text="அப்போலோ டயக்னாஸ்டிக்ஸ் மருத்துவ பரிசோதனை ரசீது: ₹3,200 (பிரிவு 80D வரி விலக்குக்கு தகுதியானது).",
            ),
        ]
    )

    # 3c. Sample Shared Flatmates Group (Feature 2 Splitwise-style settlement)
    import json as _json

    flat_grp = SharedGroup(user_id=user.id, name="Flat 402 Indiranagar Flatmates", external_splitwise_group_id="sw_grp_flat402")
    db.add(flat_grp)
    db.flush()
    db.add_all(
        [
            GroupMember(group_id=flat_grp.id, name="You", upi_id="aarav@okaxis", is_self=True),
            GroupMember(group_id=flat_grp.id, name="Rohan", upi_id="rohan.k@okhdfcbank", is_self=False),
            GroupMember(group_id=flat_grp.id, name="Ananya", upi_id="ananya@ybl", is_self=False),
            GroupMember(group_id=flat_grp.id, name="Karthik", upi_id="karthik@oksbi", is_self=False),
        ]
    )
    all4 = _json.dumps(["You", "Rohan", "Ananya", "Karthik"])
    db.add_all(
        [
            GroupExpense(group_id=flat_grp.id, description="Electricity BESCOM Bill", amount=2800.0, paid_by_member="Rohan", split_between_json=all4, external_splitwise_id="sw_exp_101"),
            GroupExpense(group_id=flat_grp.id, description="Maid + Cook Salary", amount=6000.0, paid_by_member="You", split_between_json=all4, external_splitwise_id="sw_exp_102"),
            GroupExpense(group_id=flat_grp.id, description="Wi-Fi + Water Cans", amount=1600.0, paid_by_member="Ananya", split_between_json=all4, external_splitwise_id="sw_exp_103"),
            GroupExpense(group_id=flat_grp.id, description="Sunday Biryani Night", amount=2400.0, paid_by_member="Karthik", split_between_json=all4, external_splitwise_id="sw_exp_104"),
        ]
    )

    # 4. Realistic Expenses across last few days + today
    e_blinkit = Expense(
        user_id=user.id,
        merchant="Blinkit",
        description="Mixed milk, eggs + midnight Lay's & Coke + handling fee",
        amount=384.0,
        user_share_amount=384.0,
        category="quick_commerce",
        intent_tier="impulse",
        impulse_score=0.84,
        prism_confidence=0.92,
        source_modality="receipt",
        convenience_fee_total=45.0,
        triage_status="pending",
        occurred_at=now - timedelta(hours=3),
    )
    e_blinkit.line_items = [
        ExpenseLineItem(item_name="Amul Taaza Milk 1L", quantity=1, price=68.0, item_tier="need"),
        ExpenseLineItem(item_name="Farm Fresh Eggs (6 pc)", quantity=1, price=62.0, item_tier="need"),
        ExpenseLineItem(item_name="Lay's Magic Masala Party Pack", quantity=1, price=50.0, item_tier="impulse"),
        ExpenseLineItem(item_name="Ben & Jerry's Mini Cup", quantity=1, price=119.0, item_tier="impulse"),
        ExpenseLineItem(item_name="Coke Zero Can", quantity=1, price=40.0, item_tier="impulse"),
        ExpenseLineItem(item_name="Handling + Late-Night Surge Fee", quantity=1, price=45.0, item_tier="fee"),
    ]

    e_auto = Expense(
        user_id=user.id,
        merchant="Uber Auto",
        description="Indiranagar to Majestic morning commute",
        amount=210.0,
        user_share_amount=210.0,
        category="commute",
        intent_tier="want",
        impulse_score=0.45,
        source_modality="voice",
        triage_status="pending",
        occurred_at=now - timedelta(hours=5),
    )

    e_chai = Expense(
        user_id=user.id,
        merchant="Chai Point Tapri",
        description="Morning ginger chai + bun maska",
        amount=55.0,
        user_share_amount=55.0,
        category="dining",
        intent_tier="want",
        impulse_score=0.18,
        source_modality="voice",
        triage_status="worth_it",
        occurred_at=now - timedelta(hours=6),
    )

    e_zomato = Expense(
        user_id=user.id,
        merchant="Zomato — Meghana Foods",
        description="Boneless Chicken Biryani + ₹85 delivery & packaging",
        amount=420.0,
        user_share_amount=420.0,
        category="food_delivery",
        intent_tier="want",
        impulse_score=0.68,
        source_modality="receipt",
        convenience_fee_total=85.0,
        triage_status="pending",
        occurred_at=now - timedelta(days=1, hours=2),
    )

    e_dinner_split = Expense(
        user_id=user.id,
        merchant="Toit Brewpub Dinner (Split 4 Ways)",
        description="Paid full UPI bill ₹2400 — my share ₹600",
        amount=2400.0,
        user_share_amount=600.0,
        category="dining",
        intent_tier="want",
        impulse_score=0.25,
        source_modality="voice",
        is_split=True,
        triage_status="worth_it",
        occurred_at=now - timedelta(days=2),
    )

    e_zepto = Expense(
        user_id=user.id,
        merchant="Zepto",
        description="11:45 PM Doritos + Thums Up + Rain Surge ₹48",
        amount=228.0,
        user_share_amount=228.0,
        category="quick_commerce",
        intent_tier="impulse",
        impulse_score=0.95,
        prism_confidence=0.96,
        source_modality="sms",
        convenience_fee_total=48.0,
        triage_status="regret",
        occurred_at=now - timedelta(days=2, hours=5),
    )

    e_metro = Expense(
        user_id=user.id,
        merchant="Namma Metro Purple Line",
        description="Indiranagar to MG Road smart card tap",
        amount=30.0,
        user_share_amount=30.0,
        category="commute",
        intent_tier="need",
        impulse_score=0.02,
        source_modality="manual",
        triage_status="worth_it",
        occurred_at=now - timedelta(days=3),
    )

    e_groceries = Expense(
        user_id=user.id,
        merchant="Local Kirana & Sabzi Mandi",
        description="Weekly veggies, atta, dal, curd",
        amount=640.0,
        user_share_amount=640.0,
        category="groceries",
        intent_tier="need",
        impulse_score=0.05,
        source_modality="manual",
        triage_status="worth_it",
        occurred_at=now - timedelta(days=4),
    )

    db.add_all([e_blinkit, e_auto, e_chai, e_zomato, e_dinner_split, e_zepto, e_metro, e_groceries])
    db.flush()

    # 5. Friend Udhaar splits linked to group dinner
    db.add_all(
        [
            UdhaarSplit(user_id=user.id, expense_id=e_dinner_split.id, friend_name="Rahul", amount_owed=600.0, status="pending"),
            UdhaarSplit(user_id=user.id, expense_id=e_dinner_split.id, friend_name="Priya", amount_owed=600.0, status="pending"),
            UdhaarSplit(user_id=user.id, expense_id=e_dinner_split.id, friend_name="Amit", amount_owed=600.0, status="settled"),
        ]
    )

    # 6. Commute log & active smart nudges
    db.add(
        CommuteLog(
            expense_id=e_auto.id,
            user_id=user.id,
            city=user.city or "Bengaluru",
            origin="Indiranagar",
            destination="Majestic",
            mode_taken="auto",
            actual_fare=210.0,
            actual_duration_mins=30,
            recommended_mode="Namma Metro (Purple Line)",
            recommended_fare=30.0,
            recommended_duration_mins=24,
            potential_savings_inr=180.0,
            verdict="transit_wins",
        )
    )

    db.add_all(
        [
            Nudge(
                user_id=user.id,
                expense_id=e_blinkit.id,
                nudge_type="quick_comm_impulse",
                title="Blinkit Mixed Cart — Was that really necessary?",
                message="₹209 of snacks + ₹45 surge fee slipped in alongside ₹130 of milk & eggs! Split essentials from junk or move staples to your Weekly Bulk List.",
                message_localized="Bhai, doodh-anda ₹130 ka tha, par saath mein ₹209 snacks aur ₹45 surge fee! Was that really necessary?",
                potential_savings_inr=254.0,
                status="pending",
            ),
            Nudge(
                user_id=user.id,
                expense_id=e_auto.id,
                nudge_type="commute_metro",
                title="Purple Line Metro saves ₹180 AND 6 mins!",
                message="Indiranagar to Majestic via Namma Metro Purple Line costs just ₹30 vs your ₹210 Uber Auto — switch 3x/week to save ₹2,160/month!",
                message_localized="Indiranagar se Majestic Purple Line Metro sirf ₹30 mein aur 6 minute tez! Agli baar metro pakdo, ₹180 seedha Goa Jar mein!",
                potential_savings_inr=180.0,
                status="pending",
            ),
            Nudge(
                user_id=user.id,
                expense_id=e_zomato.id,
                nudge_type="food_mcp_alt",
                title="Cheaper 4.3★ Biryani Swap Found (Save ₹190)",
                message="Next time you crave Biryani, Nagarjuna Chimney Express (4.3★) delivers for ₹229 landed vs ₹420 — or cook a 15-min one-pot version for ₹85!",
                message_localized="Agli baar Biryani crave ho toh Nagarjuna Express (4.3★) ₹229 landed mein mil rahi hai — ya 15-min recipe try karo ₹85 mein!",
                potential_savings_inr=190.0,
                status="pending",
            ),
        ]
    )

    db.add_all(
        [
            BulkGroceryItem(user_id=user.id, item_name="Amul Milk 1L Pack (Weekly)", estimated_price=340.0, added_from_merchant="Blinkit"),
            BulkGroceryItem(user_id=user.id, item_name="Eggs 12-pc Tray", estimated_price=96.0, added_from_merchant="Blinkit"),
            # Feature 1: 24-Hour Cool-Off Vault (1 ready for 10 AM check-in, 1 actively cooling)
            CoolOffItem(
                user_id=user.id,
                item_name="Puma RS-X Sneakers",
                merchant="Myntra",
                amount=2499.0,
                category="shopping",
                reason="11:45 PM Instagram sneaker drop ad",
                impulse_regret_score=0.89,
                regret_risk_label="high",
                prism_model="sarvam-prism",
                cooloff_hours=24,
                status="cooling",
                parked_at=now - timedelta(hours=25),
                unlock_at=now - timedelta(hours=1),
            ),
            CoolOffItem(
                user_id=user.id,
                item_name="Keychron Wireless Mechanical Keyboard",
                merchant="Amazon",
                amount=3499.0,
                category="shopping",
                reason="Flash deal browsing after work",
                impulse_regret_score=0.76,
                regret_risk_label="high",
                prism_model="sarvam-prism",
                cooloff_hours=24,
                status="cooling",
                parked_at=now - timedelta(hours=5),
                unlock_at=now + timedelta(hours=19),
            ),
        ]
    )
    user.total_claimed_savings = 1140.0
    user.kanjoos_xp = 365
    user.streak_days = 5
    db.commit()
