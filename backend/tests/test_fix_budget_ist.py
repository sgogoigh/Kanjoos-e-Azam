"""FIX H7: budget day and month boundaries follow IST (UTC+05:30), not UTC."""

from __future__ import annotations

from datetime import date, datetime, timezone

from app.engines import budget as budget_mod
from app.engines.budget import compute_daily_budget
from app.models import Expense, User


def _user() -> User:
    return User(
        id="u1", email="u1@test.com", name="Aarav",
        monthly_income=50000.0, fixed_bills_total=20000.0, monthly_savings_target=15000.0, kanjoos_xp=0,
    )


def _exp(amount: float, occurred_at: datetime) -> Expense:
    return Expense(
        user_id="u1", merchant="Chai", amount=amount, user_share_amount=amount,
        category="dining", intent_tier="want", occurred_at=occurred_at,
    )


def test_expense_after_ist_midnight_counts_as_today():
    # 2026-12-31 19:00 UTC == 2027-01-01 00:30 IST
    exp = _exp(120.0, datetime(2026, 12, 31, 19, 0, tzinfo=timezone.utc))
    res = compute_daily_budget(_user(), [exp], as_of_date=date(2027, 1, 1))
    assert res["spent_today"] == 120.0
    assert res["spent_month_total"] == 120.0


def test_expense_before_ist_midnight_stays_in_previous_month():
    # 2026-12-31 18:00 UTC == 2026-12-31 23:30 IST -> December, not January
    exp = _exp(80.0, datetime(2026, 12, 31, 18, 0, tzinfo=timezone.utc))
    res = compute_daily_budget(_user(), [exp], as_of_date=date(2027, 1, 1))
    assert res["spent_today"] == 0.0
    assert res["spent_month_total"] == 0.0


def test_naive_datetime_treated_as_utc():
    # SQLite returns naive datetimes; 2026-04-15 20:00 (UTC) == 2026-04-16 01:30 IST
    exp = _exp(200.0, datetime(2026, 4, 15, 20, 0))
    res = compute_daily_budget(_user(), [exp], as_of_date=date(2026, 4, 16))
    assert res["spent_today"] == 200.0


def test_default_today_uses_ist(monkeypatch):
    # Wall clock: 2026-12-31 18:40 UTC == 2027-01-01 00:10 IST
    fake_now = datetime(2026, 12, 31, 18, 40, tzinfo=timezone.utc)
    monkeypatch.setattr(budget_mod, "_ist_today", lambda: fake_now.astimezone(budget_mod.IST).date())
    exp = _exp(50.0, datetime(2026, 12, 31, 18, 35, tzinfo=timezone.utc))  # 00:05 IST on Jan 1
    res = compute_daily_budget(_user(), [exp])
    assert res["spent_today"] == 50.0
    assert budget_mod._ist_date(fake_now) == date(2027, 1, 1)
