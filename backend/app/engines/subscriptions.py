"""Feature 3: Subscription & Silent Auto-Pay Assassin Engine.

Evaluates every recurring OTT, gym, cloud, and delivery membership (Zomato Gold / Swiggy One)
against actual logged usage or delivery fee savings to give crisp KEEP / REVIEW / KILL verdicts.
"""

from __future__ import annotations

from datetime import date
from typing import Iterable

from app.models import RecurringBill


def _monthly_equivalent(amount: float, cycle: str) -> float:
    if cycle == "yearly":
        return round(amount / 12.0, 2)
    if cycle == "quarterly":
        return round(amount / 3.0, 2)
    return round(amount, 2)


def analyze_subscriptions(bills: Iterable[RecurringBill], *, today: date | None = None) -> dict:
    ref = today or date.today()
    items = []
    monthly_total_active = 0.0
    potential_annual_savings = 0.0
    upcoming_renewals = []

    for b in bills:
        monthly_cost = _monthly_equivalent(float(b.amount), b.billing_cycle or "monthly")
        uses = int(b.logged_uses_this_month or 0)
        fee_saved = float(b.fee_savings_this_month or 0.0)
        is_essential_fixed = b.category == "bills" and any(
            k in b.name.lower() for k in ("rent", "pg", "wifi", "fibernet", "electricity", "broadband", "emi")
        )

        # Days until next billing day
        delta_days = b.billing_day - ref.day
        if delta_days < 0:
            delta_days += 30

        if b.status != "active" or not b.active:
            verdict = "cancelled"
            reason = f"Already {b.status} — saving ₹{int(monthly_cost * 12)}/year."
        elif is_essential_fixed:
            verdict = "essential"
            reason = "Core fixed monthly utility / housing obligation."
        elif fee_saved >= monthly_cost and fee_saved > 0:
            verdict = "keep"
            reason = f"High ROI! Saved ₹{int(fee_saved)} in fees vs ₹{int(monthly_cost)} cost (+₹{int(fee_saved - monthly_cost)} net gain)."
        elif uses == 0 and fee_saved == 0:
            verdict = "kill"
            reason = f"Zombie subscription: 0 logged uses this month. Pausing saves ₹{int(monthly_cost * 12)}/year!"
        elif uses > 0 and (monthly_cost / uses) <= 85.0:
            verdict = "keep"
            reason = f"Good value: ₹{int(monthly_cost / uses)} per use ({uses} uses this month)."
        else:
            verdict = "review"
            cost_per_use = round(monthly_cost / max(1, uses), 0)
            reason = f"Underused: ~₹{int(cost_per_use)}/use ({uses} uses). Consider pausing next cycle to save ₹{int(monthly_cost)}/mo."

        if b.status == "active" and b.active:
            monthly_total_active += monthly_cost
            if verdict in {"kill", "review"}:
                potential_annual_savings += monthly_cost * 12
            if delta_days <= 5 and not is_essential_fixed:
                upcoming_renewals.append({"id": b.id, "name": b.name, "amount": b.amount, "days_until": delta_days})

        items.append(
            {
                "id": b.id,
                "name": b.name,
                "amount": round(float(b.amount), 2),
                "monthly_equivalent": monthly_cost,
                "billing_cycle": b.billing_cycle or "monthly",
                "billing_day": b.billing_day,
                "days_until_renewal": delta_days,
                "category": b.category,
                "autopay_upi": bool(b.autopay_upi),
                "logged_uses_this_month": uses,
                "fee_savings_this_month": round(fee_saved, 2),
                "status": b.status or ("active" if b.active else "cancelled"),
                "verdict": verdict,
                "reason": reason,
                "annual_cost_inr": round(monthly_cost * 12, 0),
            }
        )

    order = {"kill": 0, "review": 1, "keep": 2, "essential": 3, "cancelled": 4}
    items.sort(key=lambda x: (order.get(x["verdict"], 9), -x["monthly_equivalent"]))

    return {
        "subscriptions": items,
        "monthly_active_total_inr": round(monthly_total_active, 2),
        "potential_annual_savings_inr": round(potential_annual_savings, 0),
        "kill_candidates_count": sum(1 for i in items if i["verdict"] == "kill"),
        "upcoming_renewals": upcoming_renewals,
    }
