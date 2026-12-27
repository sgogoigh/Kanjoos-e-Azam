"""Feature 5: 'Chillar Auto-Sweep' Round-Up Micro-Savings & Festival / Sale Shield Engine."""

from __future__ import annotations

import math
from typing import Any

from app.models import User


def compute_chillar_roundup(amount: float, round_to: int = 10) -> float:
    """Calculate spare-change ('chillar') round-up savings for an expense.

    Examples:
    - ₹182 rounded to ₹10 -> ₹8 chillar
    - ₹182 rounded to ₹50 -> ₹18 chillar
    - ₹200 rounded to ₹10 or ₹50 -> ₹0 chillar (exact multiple)
    """
    if amount <= 0 or round_to not in {10, 50, 100}:
        return 0.0
    rem = amount % round_to
    if rem == 0 or rem < 0.01:
        return 0.0
    return round(math.ceil(amount / round_to) * round_to - amount, 2)


def evaluate_sale_shield(user: User, additional_spend: float = 0.0) -> dict[str, Any]:
    """Track spending against the user's pre-locked Festival / Sale Shield Cap."""
    cap = max(1.0, float(user.sale_shield_cap or 5000.0))
    projected = round(float(user.sale_shield_spent or 0.0) + max(0.0, additional_spend), 2)
    remaining = round(cap - projected, 2)
    pct_used = round((projected / cap) * 100, 1)

    if not user.sale_shield_active:
        status = "inactive"
        message = "Activate Sale Shield before Big Billion Days / Great Indian Festival / Diwali sales to lock a hard cap!"
    elif remaining < 0:
        status = "breached"
        message = f"🚨 {user.sale_shield_name} breached by ₹{int(abs(remaining))}! Freeze impulse carts now."
    elif pct_used >= 75:
        status = "warning"
        message = f"⚠️ {pct_used}% of your {user.sale_shield_name} (₹{int(cap)}) used — only ₹{int(remaining)} left!"
    else:
        status = "protected"
        message = f"🛡️ Protected under {user.sale_shield_name}: ₹{int(remaining)} remaining of ₹{int(cap)} cap."

    return {
        "active": bool(user.sale_shield_active),
        "name": user.sale_shield_name,
        "cap_inr": cap,
        "spent_inr": projected,
        "remaining_inr": remaining,
        "pct_used": min(100.0, pct_used),
        "status": status,
        "message": message,
    }
