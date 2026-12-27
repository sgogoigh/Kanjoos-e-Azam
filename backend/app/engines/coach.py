"""Multilingual Conversational Voice Coach ('Munim-ji / Kanjoos Buddy') powered by Sarvam AI."""

from __future__ import annotations

from typing import Any

from app.engines.budget import compute_daily_budget
from app.models import Expense, GoalJar, UdhaarSplit, User
from app.sarvam.client import sarvam_gateway
from app.sarvam.languages import LANGUAGE_MAP, PERSONA_SPEAKER_CONFIG


def build_user_financial_context(
    user: User,
    expenses: list[Expense],
    goal_jars: list[GoalJar],
    udhaar_splits: list[UdhaarSplit],
) -> tuple[str, dict[str, Any]]:
    budget = compute_daily_budget(user, expenses)
    pending_udhaar = round(sum(u.amount_owed for u in udhaar_splits if u.status == "pending"), 2)
    recent_lines = [
        f"- {e.merchant}: ₹{int(e.user_share_amount)} ({e.category}, {e.intent_tier})"
        for e in sorted(expenses, key=lambda x: x.occurred_at, reverse=True)[:8]
    ]
    jars_lines = [
        f"- {j.title}: ₹{int(j.current_saved)} / ₹{int(j.target_amount)}"
        for j in goal_jars[:4]
    ]
    ctx = (
        f"User: {user.name} in {user.city}. Prefer public transit: {user.prefer_public_transit} ({user.transit_preference}).\n"
        f"Daily Safe-to-Spend limit: ₹{budget['daily_limit']} | Spent today: ₹{budget['spent_today']} | Left today: ₹{budget['left_today']}.\n"
        f"Month total spent: ₹{budget['spent_month_total']} / ₹{budget['monthly_discretionary']} discretionary.\n"
        f"Convenience Tax (delivery/handling fees) this month: ₹{budget['convenience_tax_month']}.\n"
        f"Impulse spend this month: ₹{budget['impulse_spend_month']}.\n"
        f"Pending Udhaar friends owe user: ₹{pending_udhaar}.\n"
        f"Streak: {user.streak_days} days | Rank: {budget['rank']['current_rank']}.\n"
        f"Goal Jars:\n" + ("\n".join(jars_lines) or "- None yet") + "\n"
        f"Recent Expenses:\n" + ("\n".join(recent_lines) or "- None yet")
    )
    return ctx, budget


async def run_voice_coach_turn(
    *,
    user: User,
    message: str,
    expenses: list[Expense],
    goal_jars: list[GoalJar],
    udhaar_splits: list[UdhaarSplit],
    language_code: str | None = None,
    include_audio: bool = False,
) -> dict[str, Any]:
    lang = language_code or user.preferred_language or "hi-IN"
    lang_info = LANGUAGE_MAP.get(lang, LANGUAGE_MAP["hi-IN"])
    persona_cfg = PERSONA_SPEAKER_CONFIG.get(user.persona, PERSONA_SPEAKER_CONFIG["witty_friend"])
    ctx_text, budget = build_user_financial_context(user, expenses, goal_jars, udhaar_splits)

    style_desc = f"{lang_info['codemix_label']} (natural code-mixed Indian speech)" if user.speech_style == "codemix" else f"natural {lang_info['name']}"
    system_prompt = (
        f"{persona_cfg['system_tone']} "
        f"You are 'Kanjoos-e-Azam', the user's personal daily finance buddy. "
        f"Reply in {style_desc}. Keep replies crisp (2-4 short sentences, easy to listen to as voice), "
        "always cite exact ₹ numbers from the user's live snapshot below, and give one concrete action they can take today.\n\n"
        f"LIVE USER FINANCIAL SNAPSHOT:\n{ctx_text}"
    )

    reply_text = (
        f"You have ₹{int(budget['left_today'])} left of your ₹{int(budget['daily_limit'])} daily Safe-to-Spend limit today, "
        f"and you've spent ₹{int(budget['convenience_tax_month'])} on delivery & handling fees this month. "
        "Want to check a cheaper food swap or a metro route to save more today?"
    )
    model_used = "fallback"

    if sarvam_gateway.is_configured:
        try:
            res = await sarvam_gateway.chat_conversational(
                [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": message},
                ],
                max_tokens=260,
            )
            if res["content"]:
                reply_text = res["content"]
                model_used = res["model"]
        except Exception:
            pass

    audio_payload = None
    if include_audio and sarvam_gateway.is_configured:
        try:
            audio_payload = await sarvam_gateway.text_to_speech(
                reply_text,
                language_code=lang,
                persona=user.persona,
            )
        except Exception:
            audio_payload = None

    return {
        "reply": reply_text,
        "language_code": lang,
        "persona": user.persona,
        "model_used": model_used,
        "audio": audio_payload,
        "daily_budget": budget,
    }
