"""Quick-Commerce Impulse Shield & Subtle 'Was that really necessary?' Nudge Engine."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from app.engines.parser import HEALTH_KEYWORDS, JUNK_ITEM_KEYWORDS, QUICK_COMM_MERCHANTS, STAPLE_ITEM_KEYWORDS
from app.models import Expense, User
from app.sarvam.client import sarvam_gateway
from app.sarvam.languages import LANGUAGE_MAP, PERSONA_SPEAKER_CONFIG

IST = timezone(timedelta(hours=5, minutes=30))


def is_late_night_ist(dt: datetime | None) -> bool:
    if dt is None:
        return False
    aware = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    ist_hour = aware.astimezone(IST).hour
    return ist_hour >= 22 or ist_hour < 4


def analyze_impulse_and_fees(
    expense: Expense,
    *,
    prism_result: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Deterministically evaluate impulse signals, mixed-bill junk split, and convenience tax."""
    blob = f"{expense.merchant} {expense.description}".lower()
    is_quick_comm = any(m in blob for m in QUICK_COMM_MERCHANTS) or expense.category == "quick_commerce"
    is_health = expense.category == "health" or any(k in blob for k in HEALTH_KEYWORDS)

    # Check line items if present
    junk_items: list[dict[str, Any]] = []
    staple_items: list[dict[str, Any]] = []
    fee_items: list[dict[str, Any]] = []

    for li in expense.line_items:
        low = li.item_name.lower()
        if any(k in low for k in HEALTH_KEYWORDS):
            is_health = True
        if li.item_tier == "fee":
            fee_items.append({"item_name": li.item_name, "price": li.price})
        elif li.item_tier == "impulse" or any(k in low for k in JUNK_ITEM_KEYWORDS):
            junk_items.append({"item_name": li.item_name, "price": li.price})
        elif li.item_tier == "need" or any(k in low for k in STAPLE_ITEM_KEYWORDS):
            staple_items.append({"item_name": li.item_name, "price": li.price})

    # Pharmacy/medicine orders NEVER get shamed with "Was that really necessary?"
    if is_health and not junk_items:
        return {
            "is_quick_commerce": is_quick_comm,
            "is_late_night": is_late_night_ist(expense.occurred_at),
            "health_exempt": True,
            "should_nudge": False,
            "impulse_score": 0.0,
            "junk_subtotal": 0.0,
            "staple_subtotal": round(sum(i["price"] for i in staple_items), 2),
            "convenience_fee_total": round(float(expense.convenience_fee_total or 0), 2),
            "fee_ratio_pct": 0.0,
            "suggest_bill_split": False,
            "suggest_weekly_bulk": False,
            "reasons": ["Medical/health spend exempted from impulse nudging"],
        }

    late_night = is_late_night_ist(expense.occurred_at)
    fee_total = max(float(expense.convenience_fee_total or 0), sum(f["price"] for f in fee_items))
    fee_ratio = (fee_total / expense.amount) if expense.amount > 0 else 0.0
    junk_subtotal = round(sum(i["price"] for i in junk_items), 2)
    staple_subtotal = round(sum(i["price"] for i in staple_items), 2)

    reasons: list[str] = []
    score = 0.0

    if prism_result:
        score = max(score, float(prism_result.get("impulse_score", 0.0)))
        if float(prism_result.get("should_nudge_prob", 0.0)) >= 0.50:
            reasons.append("Flagged by Sarvam Prism calibrated impulse classifier")

    if is_quick_comm:
        score += 0.25
        reasons.append(f"Quick-commerce spend ({expense.merchant})")
    if late_night and (is_quick_comm or expense.category == "food_delivery"):
        score += 0.28
        reasons.append("Late-night craving window (10 PM – 4 AM IST)")
    if junk_items or any(k in blob for k in JUNK_ITEM_KEYWORDS):
        score += 0.30
        reasons.append("Contains impulse snack / junk items")
    if fee_ratio >= 0.12 and fee_total >= 20:
        score += 0.20
        reasons.append(f"High convenience tax: ₹{int(fee_total)} ({round(fee_ratio * 100, 1)}% of bill)")

    # Mixed bill with mostly essentials softens whole-order impulse score and suggests splitting!
    suggest_bill_split = bool(junk_items and staple_items)
    if suggest_bill_split and staple_subtotal > junk_subtotal:
        score = min(score, 0.72)
        reasons.append("Mixed essential + snack cart — split recommended")

    suggest_weekly_bulk = bool(is_quick_comm and (fee_total >= 25 or (expense.amount <= 250 and staple_items)))
    impulse_score = round(min(0.99, score), 3)
    should_nudge = (
        impulse_score >= 0.55
        or (is_quick_comm and late_night)
        or (fee_ratio >= 0.14 and fee_total >= 25)
        or bool(junk_items)
    )

    potential_savings = round(
        (junk_subtotal if junk_subtotal > 0 else (expense.user_share_amount * 0.5 if should_nudge else 0.0))
        + (fee_total if suggest_weekly_bulk else 0.0),
        2,
    )

    return {
        "is_quick_commerce": is_quick_comm,
        "is_late_night": late_night,
        "health_exempt": False,
        "should_nudge": should_nudge,
        "impulse_score": impulse_score,
        "junk_items": junk_items,
        "staple_items": staple_items,
        "junk_subtotal": junk_subtotal,
        "staple_subtotal": staple_subtotal,
        "convenience_fee_total": round(fee_total, 2),
        "fee_ratio_pct": round(fee_ratio * 100, 1),
        "suggest_bill_split": suggest_bill_split,
        "suggest_weekly_bulk": suggest_weekly_bulk,
        "potential_savings_inr": min(expense.user_share_amount, potential_savings),
        "reasons": reasons,
    }


async def generate_persona_nudge_message(
    user: User,
    expense: Expense,
    impulse_info: dict[str, Any],
    daily_left_inr: float,
    *,
    use_sarvam: bool = True,
) -> tuple[str, str]:
    """Generate a subtle, witty 'Was that really necessary?' message in the user's persona & language."""
    lang_info = LANGUAGE_MAP.get(user.preferred_language, LANGUAGE_MAP["hi-IN"])
    persona_cfg = PERSONA_SPEAKER_CONFIG.get(user.persona, PERSONA_SPEAKER_CONFIG["witty_friend"])

    fee_note = f" (including ₹{int(impulse_info['convenience_fee_total'])} in handling/delivery fees)" if impulse_info.get("convenience_fee_total", 0) > 0 else ""
    fallback_en = (
        f"₹{int(expense.user_share_amount)} on {expense.merchant}{fee_note} — "
        f"was that really necessary? You can split essentials vs. snacks or batch into your weekly list."
    )

    if not use_sarvam or not sarvam_gateway.is_configured:
        return fallback_en, fallback_en

    style_desc = f"{lang_info['codemix_label']} (natural conversational code-mix)" if user.speech_style == "codemix" else f"natural {lang_info['name']}"
    system_prompt = (
        f"{persona_cfg['system_tone']} "
        f"Respond in {style_desc} in 1-2 short punchy sentences (under 200 characters). "
        "Subtly include the spirit of 'Was that really necessary?' without harsh shaming."
    )
    user_prompt = (
        f"User spent ₹{int(expense.user_share_amount)} at {expense.merchant} ({expense.description or expense.category}){fee_note}. "
        f"Reasons flagged: {', '.join(impulse_info.get('reasons', []))}. "
        f"Daily safe-to-spend remaining: ₹{int(daily_left_inr)}."
    )
    try:
        res = await sarvam_gateway.chat_conversational(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            max_tokens=160,
        )
        text = res["content"].strip().strip('"')
        if text:
            return fallback_en, text
    except Exception:
        pass
    return fallback_en, fallback_en
