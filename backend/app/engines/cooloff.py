"""Feature 1: 24-Hour 'Pause & Cool-Off' Vault (Anti-Impulse Cart Blocker).

Evaluates impulse regret likelihood via Sarvam Prism (`sarvam-prism`), parks
tempting Amazon/Myntra/Flipkart/Instamart buys for 24 hours (or until 10:00 AM
IST next morning), and delivers playful Bulbul voice check-ins so users can
drop skipped impulse spends straight into their top Savings Goal Jar!
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from app.engines.impulse import is_late_night_ist
from app.models import CoolOffItem, User
from app.sarvam.client import sarvam_gateway
from app.sarvam.languages import LANGUAGE_MAP, PERSONA_SPEAKER_CONFIG

IST = timezone(timedelta(hours=5, minutes=30))

IMPULSE_MERCHANTS = {
    "myntra",
    "amazon",
    "flipkart",
    "nykaa",
    "ajio",
    "meesho",
    "zara",
    "h&m",
    "snitch",
    "bewakoof",
    "swiggy instamart",
    "instamart",
    "blinkit",
    "zepto",
    "zomato",
    "swiggy",
}

ESSENTIAL_KEYWORDS = {
    "medicine",
    "pharmacy",
    "apollo",
    "1mg",
    "dolo",
    "crocin",
    "doctor",
    "hospital",
    "milk",
    "atta",
    "dal",
    "rice",
    "rent",
    "electricity",
    "wifi",
    "gas cylinder",
    "school fee",
    "textbook",
}


def compute_unlock_time(
    now_utc: datetime | None = None,
    *,
    cooloff_hours: int = 24,
    next_10am_ist: bool = False,
) -> datetime:
    """Compute unlock UTC timestamp: either `now + cooloff_hours` or tomorrow 10:00 AM IST."""
    now = now_utc or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    if next_10am_ist:
        now_ist = now.astimezone(IST)
        target_ist = (now_ist + timedelta(days=1)).replace(hour=10, minute=0, second=0, microsecond=0)
        return target_ist.astimezone(timezone.utc)
    clamped_hours = max(1, min(168, int(cooloff_hours or 24)))
    return now + timedelta(hours=clamped_hours)


def _heuristic_regret_score(
    item_name: str,
    merchant: str,
    amount: float,
    reason: str = "",
    now_utc: datetime | None = None,
) -> tuple[float, str, str]:
    """Deterministic fallback impulse regret likelihood scorer (0.0 to 1.0)."""
    combined = f"{item_name} {merchant} {reason}".lower()
    if any(k in combined for k in ESSENTIAL_KEYWORDS):
        return 0.12, "low", "Looks like an essential need — no guilt if you need it now."

    score = 0.45
    reasons: list[str] = []
    if any(m in combined for m in IMPULSE_MERCHANTS):
        score += 0.22
        reasons.append(f"{merchant} impulse cart")
    if amount >= 2000:
        score += 0.16
        reasons.append(f"big-ticket ₹{int(amount):,} spend")
    elif amount >= 800:
        score += 0.08
    if is_late_night_ist(now_utc):
        score += 0.15
        reasons.append("late-night IST browsing window")
    if any(w in combined for w in ("sale", "ad", "instagram", "reel", "sneaker", "shoes", "watch", "gadget", "dessert", "craving")):
        score += 0.12
        reasons.append("marketing/craving trigger")

    score = round(min(0.98, max(0.05, score)), 4)
    if score >= 0.7:
        label = "high"
        why = f"High impulse regret risk ({', '.join(reasons) or 'discretionary buy'}) — park for 24h!"
    elif score >= 0.4:
        label = "medium"
        why = "Moderate impulse likelihood — sleeping on it until 10 AM helps clarify true need."
    else:
        label = "low"
        why = "Low regret risk — seems reasonably planned."
    return score, label, why


async def evaluate_impulse_regret_risk(
    *,
    item_name: str,
    merchant: str,
    amount: float,
    reason: str = "",
    category: str = "shopping",
    now_utc: datetime | None = None,
    use_sarvam: bool = True,
) -> dict[str, Any]:
    """Score impulse regret likelihood via Sarvam Prism (`sarvam-prism`) with heuristic fallback."""
    heur_score, heur_label, heur_why = _heuristic_regret_score(item_name, merchant, amount, reason, now_utc)
    recommended_hours = 48 if amount >= 4000 and heur_score >= 0.65 else 24

    if use_sarvam and sarvam_gateway.is_configured:
        try:
            now_ist = (now_utc or datetime.now(timezone.utc)).astimezone(IST)
            state_text = (
                f"User wants to buy '{item_name}' from '{merchant}' for ₹{int(amount)} "
                f"(category: {category}, local time IST: {now_ist.strftime('%H:%M')}). "
                f"Note: {reason or 'Considering impulse online purchase'}. "
                f"Is this likely an impulse buy they may regret tomorrow?"
            )
            prism = await sarvam_gateway.prism_classify_expense(state_text)
            impulse_p = float(prism.get("impulse_score", 0.0))
            nudge_p = float(prism.get("should_nudge_prob", 0.0))
            combined_score = round(min(0.99, max(0.05, 0.55 * impulse_p + 0.45 * nudge_p)), 4)

            if combined_score >= 0.65:
                risk_label = "high"
            elif combined_score >= 0.35:
                risk_label = "medium"
            else:
                risk_label = "low"

            return {
                "regret_score": combined_score,
                "risk_label": risk_label,
                "recommended_hours": 48 if amount >= 4000 and combined_score >= 0.65 else 24,
                "model": prism.get("model", "sarvam-prism"),
                "prism_intent_tier": prism.get("intent_tier", "impulse"),
                "prism_should_nudge_prob": nudge_p,
                "explanation": (
                    f"Sarvam Prism rated impulse regret likelihood at {int(round(combined_score * 100))}% "
                    f"({prism.get('intent_tier', 'impulse')}) — "
                    + (
                        "sleeping on it until tomorrow 10 AM can save this straight into your Goal Jar!"
                        if risk_label != "low"
                        else "looks like a practical need rather than an impulse."
                    )
                ),
            }
        except Exception:
            pass

    return {
        "regret_score": heur_score,
        "risk_label": heur_label,
        "recommended_hours": recommended_hours,
        "model": "heuristic",
        "prism_intent_tier": "need" if heur_label == "low" else "impulse",
        "prism_should_nudge_prob": heur_score,
        "explanation": heur_why,
    }


def serialize_cooloff_item(item: CoolOffItem, now_utc: datetime | None = None) -> dict[str, Any]:
    now = now_utc or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    unlock = item.unlock_at
    if unlock.tzinfo is None:
        unlock = unlock.replace(tzinfo=timezone.utc)

    remaining_secs = max(0, int((unlock - now).total_seconds()))
    hours_left = remaining_secs // 3600
    mins_left = (remaining_secs % 3600) // 60

    is_ready = item.status == "cooling" and remaining_secs == 0
    display_status = "ready_check_in" if is_ready else item.status
    if item.status == "resisted":
        countdown_label = "Resisted & Saved to Jar!"
    elif item.status == "bought":
        countdown_label = "Bought Consciously"
    elif is_ready:
        countdown_label = "Ready for 10 AM Check-In!"
    else:
        countdown_label = f"{hours_left}h {mins_left}m left"

    return {
        "id": item.id,
        "item_name": item.item_name,
        "merchant": item.merchant,
        "amount": round(float(item.amount), 2),
        "category": item.category,
        "reason": item.reason,
        "impulse_regret_score": round(float(item.impulse_regret_score or 0.0), 4),
        "regret_risk_label": item.regret_risk_label,
        "prism_model": item.prism_model,
        "cooloff_hours": item.cooloff_hours,
        "status": item.status,
        "display_status": display_status,
        "is_ready_for_checkin": is_ready,
        "hours_remaining": hours_left,
        "minutes_remaining": mins_left,
        "countdown_label": countdown_label,
        "parked_at": item.parked_at.isoformat() if item.parked_at else None,
        "unlock_at": unlock.isoformat(),
        "resolved_at": item.resolved_at.isoformat() if item.resolved_at else None,
        "saved_to_jar_id": item.saved_to_jar_id,
    }


async def generate_checkin_voice_nudge(
    item: CoolOffItem,
    user: User,
    top_jar_title: str = "Goal Jar",
    *,
    include_audio: bool = True,
    use_sarvam: bool = True,
) -> dict[str, Any]:
    """Generate a playful morning check-in script + optional Bulbul TTS in the user's language."""
    lang = user.preferred_language or "en-IN"
    lang_info = LANGUAGE_MAP.get(lang, LANGUAGE_MAP["en-IN"])
    persona_cfg = PERSONA_SPEAKER_CONFIG.get(user.persona, PERSONA_SPEAKER_CONFIG["witty_friend"])

    fallback_msg = (
        f"Good morning {user.name.split()[0]}! Still want {item.item_name} (₹{int(item.amount):,}) on {item.merchant}? "
        f"If the midnight craving faded, tap to drop ₹{int(item.amount):,} straight into your {top_jar_title}!"
    )
    script = fallback_msg
    llm_model = "template"

    if use_sarvam and sarvam_gateway.is_configured:
        try:
            style_desc = lang_info["codemix_label"] if user.speech_style == "codemix" else lang_info["name"]
            res = await sarvam_gateway.chat_conversational(
                [
                    {
                        "role": "system",
                        "content": (
                            f"{persona_cfg['system_tone']} Write a playful, warm 2-sentence 10 AM morning check-in "
                            f"in {style_desc} asking if the user still wants an item they parked in their 24-Hour Cool-Off Vault, "
                            f"reminding them they can drop the exact rupee amount straight into their Goal Jar instead."
                        ),
                    },
                    {
                        "role": "user",
                        "content": (
                            f"User: {user.name}. Item: {item.item_name} on {item.merchant} costing ₹{int(item.amount)}. "
                            f"Top Goal Jar: {top_jar_title}. Regret risk: {int(round(item.impulse_regret_score * 100))}%."
                        ),
                    },
                ],
                max_tokens=160,
            )
            if res.get("content"):
                script = res["content"]
                llm_model = res.get("model", "sarvam-105b-conversations")
        except Exception:
            pass

    audio = None
    if include_audio and use_sarvam and sarvam_gateway.is_configured:
        try:
            audio = await sarvam_gateway.text_to_speech(script, language_code=lang, persona=user.persona)
        except Exception:
            audio = None

    return {
        "item_id": item.id,
        "message": script,
        "llm_model": llm_model,
        "language_code": lang,
        "audio": audio,
    }
