"""Unit & edge-case tests for Quick-Commerce Impulse Shield and Convenience Tax."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from app.engines.impulse import analyze_impulse_and_fees, is_late_night_ist
from app.models import Expense, ExpenseLineItem

IST = timezone(timedelta(hours=5, minutes=30))


def test_late_night_ist_window():
    assert is_late_night_ist(datetime(2026, 12, 27, 23, 30, tzinfo=IST)) is True
    assert is_late_night_ist(datetime(2026, 12, 27, 1, 15, tzinfo=IST)) is True
    assert is_late_night_ist(datetime(2026, 12, 27, 14, 0, tzinfo=IST)) is False


def test_late_night_zepto_snacks_trigger_impulse_nudge():
    exp = Expense(
        user_id="u1",
        merchant="Zepto",
        description="Doritos, Coke Zero, Dairy Milk",
        amount=248.0,
        user_share_amount=248.0,
        category="quick_commerce",
        intent_tier="impulse",
        convenience_fee_total=48.0,
        occurred_at=datetime(2026, 12, 27, 23, 45, tzinfo=IST),
    )
    res = analyze_impulse_and_fees(exp)
    assert res["is_quick_commerce"] is True
    assert res["is_late_night"] is True
    assert res["should_nudge"] is True
    assert res["impulse_score"] >= 0.75
    assert res["fee_ratio_pct"] > 15.0


def test_midnight_pharmacy_medicine_order_suppresses_impulse_nudge():
    exp = Expense(
        user_id="u1",
        merchant="Blinkit",
        description="Crocin Advance, ORS pack, Band-Aid",
        amount=185.0,
        user_share_amount=185.0,
        category="quick_commerce",
        intent_tier="need",
        convenience_fee_total=35.0,
        occurred_at=datetime(2026, 12, 27, 1, 20, tzinfo=IST),
    )
    res = analyze_impulse_and_fees(exp)
    assert res["health_exempt"] is True
    assert res["should_nudge"] is False
    assert res["impulse_score"] == 0.0


def test_mixed_blinkit_bill_recommends_split_and_bulk_list():
    exp = Expense(
        user_id="u1",
        merchant="Blinkit",
        description="Milk, eggs, chips, handling fee",
        amount=310.0,
        user_share_amount=310.0,
        category="quick_commerce",
        intent_tier="want",
        convenience_fee_total=39.0,
        occurred_at=datetime(2026, 12, 27, 18, 10, tzinfo=IST),
    )
    exp.line_items = [
        ExpenseLineItem(item_name="Amul Milk 1L", quantity=1, price=136.0, item_tier="need"),
        ExpenseLineItem(item_name="Eggs 12pc", quantity=1, price=85.0, item_tier="need"),
        ExpenseLineItem(item_name="Lay's Chips", quantity=1, price=50.0, item_tier="impulse"),
        ExpenseLineItem(item_name="Handling & Delivery Fee", quantity=1, price=39.0, item_tier="fee"),
    ]
    res = analyze_impulse_and_fees(exp)
    assert res["suggest_bill_split"] is True
    assert res["suggest_weekly_bulk"] is True
    assert res["staple_subtotal"] == 221.0
    assert res["junk_subtotal"] == 50.0
    assert res["should_nudge"] is True
