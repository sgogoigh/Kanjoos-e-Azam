"""Comprehensive unit & edge-case tests for Daily Safe-to-Spend & Kanjoos Ranks."""

from __future__ import annotations

from datetime import date, datetime, timezone
from app.engines.budget import compute_daily_budget, get_kanjoos_rank, next_rank_progress
from app.models import Expense, ExpenseLineItem, User


def _user(**kwargs) -> User:
    defaults = dict(
        id="u1",
        email="u1@test.com",
        name="Aarav",
        monthly_income=50000.0,
        fixed_bills_total=20000.0,
        monthly_savings_target=15000.0,
        kanjoos_xp=50,
    )
    defaults.update(kwargs)
    return User(**defaults)


def test_normal_mid_month_daily_safe_to_spend():
    user = _user()  # discretionary = 15,000
    # April has 30 days; on April 16 -> 15 days remaining inclusive
    # Spent 3,000 earlier in April -> 12,000 left / 15 days = 800/day
    expenses = [
        Expense(
            user_id="u1", merchant="Kirana", amount=3000.0, user_share_amount=3000.0,
            category="groceries", intent_tier="need", occurred_at=datetime(2026, 4, 5, 10, 0, tzinfo=timezone.utc),
        ),
        Expense(
            user_id="u1", merchant="Zomato", amount=350.0, user_share_amount=350.0,
            category="food_delivery", intent_tier="want", convenience_fee_total=65.0,
            occurred_at=datetime(2026, 4, 16, 12, 0, tzinfo=timezone.utc),
        ),
    ]
    res = compute_daily_budget(user, expenses, as_of_date=date(2026, 4, 16))
    assert res["days_in_month"] == 30
    assert res["days_remaining_inclusive"] == 15
    assert res["daily_limit"] == 800.0
    assert res["spent_today"] == 350.0
    assert res["left_today"] == 450.0
    assert res["status"] == "safe"
    assert res["convenience_tax_month"] == 65.0


def test_last_day_of_month_and_leap_year_feb_29():
    user = _user(monthly_income=30000.0, fixed_bills_total=15000.0, monthly_savings_target=5000.0)  # 10,000 discretionary
    res = compute_daily_budget(user, [], as_of_date=date(2028, 2, 29))  # 2028 is leap year!
    assert res["days_in_month"] == 29
    assert res["days_remaining_inclusive"] == 1
    assert res["daily_limit"] == 10000.0
    assert res["projected_tomorrow_limit"] == 10000.0


def test_bills_exceed_income_clamps_to_zero_without_crash():
    user = _user(monthly_income=20000.0, fixed_bills_total=18000.0, monthly_savings_target=10000.0)
    res = compute_daily_budget(user, [], as_of_date=date(2026, 5, 10))
    assert res["monthly_discretionary"] == 0.0
    assert res["daily_limit"] == 0.0
    assert res["status"] == "tight"


def test_overspend_today_recalibrates_tomorrow_limit():
    user = _user(monthly_income=40000.0, fixed_bills_total=20000.0, monthly_savings_target=10000.0)  # 10,000 pool
    # June 21 -> 10 days left -> daily_limit = 1000. Spend 1900 today -> 8100 left / 9 days = 900 tomorrow!
    expenses = [
        Expense(
            user_id="u1", merchant="Shopping", amount=1900.0, user_share_amount=1900.0,
            category="shopping", intent_tier="impulse", occurred_at=datetime(2026, 6, 21, 9, 0, tzinfo=timezone.utc),
        )
    ]
    res = compute_daily_budget(user, expenses, as_of_date=date(2026, 6, 21))
    assert res["daily_limit"] == 1000.0
    assert res["left_today"] == -900.0
    assert res["status"] == "over"
    assert res["projected_tomorrow_limit"] == 900.0


def test_group_dinner_split_only_deducts_personal_share():
    user = _user(monthly_income=45000.0, fixed_bills_total=15000.0, monthly_savings_target=15000.0)  # 15,000 pool
    exp = Expense(
        user_id="u1", merchant="Meghana Foods", amount=2400.0, user_share_amount=600.0,
        category="dining", intent_tier="want", is_split=True,
        occurred_at=datetime(2026, 4, 1, 14, 0, tzinfo=timezone.utc),
    )
    res = compute_daily_budget(user, [exp], as_of_date=date(2026, 4, 1))
    assert res["spent_today"] == 600.0  # NOT 2400!
    assert res["spent_month_total"] == 600.0


def test_mixed_bill_line_items_roll_up_to_distinct_tiers():
    user = _user()
    exp = Expense(
        user_id="u1", merchant="Blinkit", amount=300.0, user_share_amount=300.0,
        category="quick_commerce", intent_tier="impulse", convenience_fee_total=40.0,
        occurred_at=datetime(2026, 4, 10, 12, 0, tzinfo=timezone.utc),
    )
    exp.line_items = [
        ExpenseLineItem(item_name="Milk", quantity=1, price=100.0, item_tier="need"),
        ExpenseLineItem(item_name="Chips", quantity=1, price=160.0, item_tier="impulse"),
        ExpenseLineItem(item_name="Handling", quantity=1, price=40.0, item_tier="fee"),
    ]
    res = compute_daily_budget(user, [exp], as_of_date=date(2026, 4, 10))
    assert res["tier_breakdown"]["need"] == 100.0
    assert res["tier_breakdown"]["impulse"] == 160.0
    assert res["convenience_tax_month"] == 40.0


def test_kanjoos_rank_boundaries():
    assert get_kanjoos_rank(0) == "Fuzool Kharch"
    assert get_kanjoos_rank(99) == "Fuzool Kharch"
    assert get_kanjoos_rank(100) == "Thoda Sambhal"
    assert get_kanjoos_rank(300) == "Hoshiyar"
    assert get_kanjoos_rank(700) == "Chatur Baniya"
    assert get_kanjoos_rank(1500) == "Kanjoos-e-Azam"
    prog = next_rank_progress(1500)
    assert prog["next_rank"] is None
    assert prog["progress_pct"] == 100.0
