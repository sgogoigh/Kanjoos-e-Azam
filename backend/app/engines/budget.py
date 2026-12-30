"""Daily Safe-to-Spend budget engine, Kanjoos XP ranks, and analytics rollups."""

from __future__ import annotations

import calendar
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Iterable

from app.models import Expense, User

IST_OFFSET_HOURS = 5.5
IST = timezone(timedelta(hours=5, minutes=30))


def _ist_today() -> date:
    return datetime.now(IST).date()


def _ist_date(value: datetime | date) -> date:
    """Calendar date in IST; naive datetimes (SQLite) are treated as UTC."""
    if not isinstance(value, datetime):
        return value
    aware = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    return aware.astimezone(IST).date()

KANJOOS_RANKS: list[tuple[int, str]] = [
    (1500, "Kanjoos-e-Azam"),
    (700, "Chatur Baniya"),
    (300, "Hoshiyar"),
    (100, "Thoda Sambhal"),
    (0, "Fuzool Kharch"),
]


def get_kanjoos_rank(xp: int) -> str:
    for threshold, title in KANJOOS_RANKS:
        if xp >= threshold:
            return title
    return "Fuzool Kharch"


def next_rank_progress(xp: int) -> dict:
    current = get_kanjoos_rank(xp)
    ordered = list(reversed(KANJOOS_RANKS))  # ascending
    for idx, (threshold, title) in enumerate(ordered):
        if title == current:
            if idx + 1 < len(ordered):
                next_threshold, next_title = ordered[idx + 1]
                span = max(1, next_threshold - threshold)
                pct = min(100.0, round(((xp - threshold) / span) * 100, 1))
                return {"current_rank": current, "next_rank": next_title, "xp": xp, "xp_to_next": max(0, next_threshold - xp), "progress_pct": pct}
            return {"current_rank": current, "next_rank": None, "xp": xp, "xp_to_next": 0, "progress_pct": 100.0}
    return {"current_rank": current, "next_rank": None, "xp": xp, "xp_to_next": 0, "progress_pct": 100.0}


def compute_daily_budget(
    user: User,
    expenses: Iterable[Expense],
    *,
    as_of_date: date | None = None,
) -> dict:
    """Compute Dynamic Daily Safe-to-Spend using personal share amounts (excluding friend Udhaar)."""
    today = as_of_date or _ist_today()
    days_in_month = calendar.monthrange(today.year, today.month)[1]
    days_remaining_inclusive = max(1, days_in_month - today.day + 1)

    monthly_discretionary = max(
        0.0,
        float(user.monthly_income) - float(user.fixed_bills_total) - float(user.monthly_savings_target),
    )

    spent_before_today = 0.0
    spent_today = 0.0
    spent_month_total = 0.0
    convenience_tax_month = 0.0
    impulse_spend_month = 0.0
    tier_totals: dict[str, float] = {"need": 0.0, "want": 0.0, "impulse": 0.0}
    category_totals: dict[str, float] = defaultdict(float)

    for exp in expenses:
        exp_dt = exp.occurred_at
        if exp_dt is None:
            continue
        exp_date = _ist_date(exp_dt)
        if exp_date.year != today.year or exp_date.month != today.month:
            continue

        share = max(0.0, float(exp.user_share_amount))
        spent_month_total += share
        convenience_tax_month += max(0.0, float(exp.convenience_fee_total or 0.0))

        # If line items exist, roll up accurately by individual line item tier!
        if exp.line_items:
            li_sum = sum(max(0.0, float(li.price)) for li in exp.line_items)
            scale = (share / li_sum) if li_sum > 0 else 1.0
            for li in exp.line_items:
                if li.item_tier == "fee":
                    continue
                bucket = li.item_tier if li.item_tier in tier_totals else "want"
                tier_totals[bucket] += float(li.price) * scale
                if bucket == "impulse":
                    impulse_spend_month += float(li.price) * scale
        else:
            bucket = exp.intent_tier if exp.intent_tier in tier_totals else "want"
            tier_totals[bucket] += share
            if bucket == "impulse":
                impulse_spend_month += share

        category_totals[exp.category or "other"] += share

        if exp_date == today:
            spent_today += share
        elif exp_date < today:
            spent_before_today += share

    remaining_pool_start_of_today = max(0.0, monthly_discretionary - spent_before_today)
    daily_limit = round(remaining_pool_start_of_today / days_remaining_inclusive, 2)
    left_today = round(daily_limit - spent_today, 2)
    remaining_after_today = max(0.0, monthly_discretionary - spent_month_total)
    tomorrow_days = max(1, days_remaining_inclusive - 1)
    projected_tomorrow_limit = (
        round(remaining_after_today / tomorrow_days, 2)
        if days_remaining_inclusive > 1
        else round(max(0.0, left_today), 2)
    )

    if daily_limit <= 0:
        status = "tight"
        pct_used = 100.0 if spent_today > 0 else 0.0
    else:
        pct_used = round((spent_today / daily_limit) * 100, 1)
        if left_today < 0:
            status = "over"
        elif pct_used >= 75:
            status = "caution"
        else:
            status = "safe"

    return {
        "as_of_date": today.isoformat(),
        "days_in_month": days_in_month,
        "days_remaining_inclusive": days_remaining_inclusive,
        "monthly_discretionary": round(monthly_discretionary, 2),
        "spent_month_total": round(spent_month_total, 2),
        "remaining_month_budget": round(remaining_after_today, 2),
        "daily_limit": daily_limit,
        "spent_today": round(spent_today, 2),
        "left_today": left_today,
        "pct_used_today": pct_used,
        "status": status,
        "projected_tomorrow_limit": projected_tomorrow_limit,
        "convenience_tax_month": round(convenience_tax_month, 2),
        "impulse_spend_month": round(impulse_spend_month, 2),
        "tier_breakdown": {k: round(v, 2) for k, v in tier_totals.items()},
        "category_breakdown": {k: round(v, 2) for k, v in sorted(category_totals.items(), key=lambda kv: -kv[1])},
        "rank": next_rank_progress(user.kanjoos_xp),
    }
