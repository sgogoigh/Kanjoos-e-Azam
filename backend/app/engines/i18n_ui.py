"""Full 22-Language Dynamic UI Localization Engine powered by Sarvam Translate / Mayura.

Translates every static UI navigation label, heading, button, badge, and modal copy
into any of the 22 scheduled Indian languages + English, caching translated JSON
bundles persistently on disk + memory so repeat requests return in < 2ms.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

from app.sarvam.client import sarvam_gateway
from app.sarvam.languages import CORE_TTS_LANGUAGES, LANGUAGE_MAP

# v2: English copy changed in the anti-slop redesign, so v1 translations are stale.
CACHE_DIR = Path(__file__).resolve().parents[1] / "data" / "i18n_cache" / "v2"

# Canonical English UI strings shared across both Website (`web/`) and Mobile App (`mobile/`)
BASE_UI_STRINGS: dict[str, str] = {
    "app_name": "Kanjoos-e-Azam",
    "tagline": "Say what you spent. See where to save.",
    "nav_home": "Ledger",
    "nav_buckets": "Buckets",
    "nav_goals": "Goals and cool-off",
    "nav_splits": "Splits with friends",
    "nav_statements": "Statements",
    "nav_subscriptions": "Subscriptions",
    "nav_food": "Dining",
    "nav_commute": "Commute",
    "nav_coach": "Ask Munim-ji",
    "nav_toolkit": "Money tools",
    "nav_preferences": "Preferences",
    "nav_settings": "Settings",
    "theme_dark": "Dark",
    "theme_light": "Light",
    "greeting_namaste": "Namaste",
    "daily_safe_to_spend": "Left to spend today",
    "left_today": "Left to spend today",
    "days_left": "days left this month",
    "spent_today": "Spent today",
    "tomorrow_limit": "Tomorrow's limit",
    "convenience_tax": "Delivery and platform fees",
    "convenience_tax_sub": "Delivery, platform, packaging and surge fees",
    "impulse_spend": "Impulse",
    "real_saved": "Saved",
    "udhaar_owed": "Friends owe you",
    "capture_title": "Log a spend",
    "capture_voice_hint": "Speak or type a spend in your language",
    "btn_log": "Log",
    "btn_scan_bill": "Scan bill",
    "btn_sms_paste": "Paste bank SMS",
    "btn_speak": "Speak",
    "btn_claim_savings": "Save this",
    "btn_worth_it": "Worth it",
    "btn_impulse_regret": "Impulse",
    "btn_split_bill": "Split bill",
    "active_nudges": "Ways to save today",
    "goal_jars": "Savings goals",
    "spend_breakdown": "Month by bucket",
    "nightly_triage": "Sort today's entries",
    "segregated_buckets": "Buckets",
    "filter_all": "All",
    "filter_need": "Need",
    "filter_want": "Want",
    "filter_impulse": "Impulse",
    "dost_udhaar": "Udhaar",
    "bulk_list": "Weekly grocery list",
    "food_title": "What are you craving right now?",
    "food_find_swap": "Find a cheaper swap",
    "food_cook_instead": "Cook it instead",
    "food_cook_voice": "Cook with me",
    "transit_title": "Metro or auto",
    "transit_detect_gps": "Detect my city",
    "transit_compare": "Compare",
    "transit_pref_label": "Travel preference",
    "coach_title": "Ask Munim-ji",
    "coach_briefing": "Morning briefing",
    "coach_live_call": "Call Munim-ji",
    "tool_cooloff": "24-hour cool-off",
    "tool_splitwise": "Splitwise and flatmates",
    "tool_subscriptions": "Subscriptions",
    "tool_email_statement": "Email a statement",
    "tool_chillar_shield": "Chillar sweep and sale shield",
    "tool_voice_clone": "Voice clone with consent",
    "tool_vault": "Warranties and tax papers",
    "tool_bots": "WhatsApp and Telegram bot",
    "btn_preferences": "Language, city and travel",
    "btn_sign_out": "Sign out",
    "offline_queue_banner": "Offline. Entries will sync later.",
    "nav_ledger": "Ledger",
    "nav_buckets_short": "Buckets",
    "nav_tools": "Tools",
    "btn_hold_speak": "Hold to speak",
    "btn_release_log": "Release to log",
    "btn_tap_log": "Tap to log",
    "btn_undo": "Undo",
    "heard_label": "Heard",
    "empty_ledger": "Nothing logged today. Hold the button and say what you spent.",
    "offline_entries": "Offline. {n} will sync later.",
    "mic_denied": "Microphone is off. Type instead, or allow it in browser settings.",
    "tool_reminders": "Daily alerts",
    "call_calling": "Calling",
    "call_on": "On call",
    "call_ended": "Call ended",
    "call_failed": "Couldn't connect. Try again.",
    "coach_play_reply": "Play reply",
}

_MEM_CACHE: dict[str, dict[str, str]] = {"en-IN": dict(BASE_UI_STRINGS)}
_LANG_LOCKS: dict[str, asyncio.Lock] = {}


def _cache_path(lang_code: str) -> Path:
    safe = "".join(ch for ch in lang_code if ch.isalnum() or ch in {"-", "_"})
    return CACHE_DIR / f"{safe}.json"


def _load_disk_cache(lang_code: str) -> dict[str, str] | None:
    p = _cache_path(lang_code)
    if not p.exists():
        return None
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        if isinstance(data, dict) and len(data) >= int(len(BASE_UI_STRINGS) * 0.85):
            return {k: str(data.get(k) or BASE_UI_STRINGS[k]) for k in BASE_UI_STRINGS}
    except Exception:
        return None
    return None


def _save_disk_cache(lang_code: str, strings: dict[str, str]) -> None:
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        _cache_path(lang_code).write_text(json.dumps(strings, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception:
        pass


async def get_localized_ui_strings(language_code: str, *, use_sarvam: bool = True) -> dict:
    """Return full translated UI dictionary for any of the 22 Indian languages + English."""
    lang = language_code if language_code in LANGUAGE_MAP else "en-IN"
    if lang == "en-IN":
        return {"language_code": "en-IN", "strings": dict(BASE_UI_STRINGS), "cached": True, "model": "base-en"}

    if lang in _MEM_CACHE:
        return {"language_code": lang, "strings": _MEM_CACHE[lang], "cached": True, "model": "memory-cache"}

    disk = _load_disk_cache(lang)
    if disk:
        _MEM_CACHE[lang] = disk
        return {"language_code": lang, "strings": disk, "cached": True, "model": "disk-cache"}

    if not use_sarvam or not sarvam_gateway.is_configured:
        return {"language_code": lang, "strings": dict(BASE_UI_STRINGS), "cached": False, "model": "fallback-en"}

    lock = _LANG_LOCKS.setdefault(lang, asyncio.Lock())
    async with lock:
        if lang in _MEM_CACHE:
            return {"language_code": lang, "strings": _MEM_CACHE[lang], "cached": True, "model": "memory-cache"}

        lang_meta = LANGUAGE_MAP[lang]
        translated = dict(BASE_UI_STRINGS)
        model_used = "sarvam-translate:v1"

        # Fast path (1 API call, ~1.5s, 100% key-aligned JSON) via sarvam-105b for core Indian languages
        if lang in CORE_TTS_LANGUAGES:
            try:
                system_prompt = (
                    f"You are an expert UI localizer for an Indian personal finance app. "
                    f"Translate EVERY JSON value from English into natural, idiomatic {lang_meta['name']} ({lang}) "
                    f"using native {lang_meta['native']} script. Keep UI labels short and crisp for buttons/tabs. "
                    f"Keep brand/proper names ('Kanjoos-e-Azam', 'Splitwise', 'WhatsApp', 'Telegram', 'MCP') natural or transliterated. "
                    f"Return ONLY a JSON object with the exact same keys."
                )
                parsed, mod = await sarvam_gateway.chat_json(
                    [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": json.dumps(BASE_UI_STRINGS, ensure_ascii=False)},
                    ],
                    model="sarvam-105b",
                    reasoning_effort="none",
                    max_tokens=2400,
                )
                if isinstance(parsed, dict):
                    non_ascii_hits = 0
                    for k in BASE_UI_STRINGS:
                        val = parsed.get(k)
                        if isinstance(val, str) and val.strip():
                            translated[k] = val.strip()
                            if any(ord(ch) > 127 for ch in val):
                                non_ascii_hits += 1
                    if non_ascii_hits >= 15:
                        model_used = mod
                        _MEM_CACHE[lang] = translated
                        _save_disk_cache(lang, translated)
                        return {"language_code": lang, "strings": translated, "cached": False, "model": model_used}
            except Exception:
                pass

        # Universal 22-Scheduled-Language path via Sarvam Translate (`sarvam-translate:v1` / `mayura:v1`)
        # Bounded concurrency (8 parallel calls) keeps full 59-key localization under ~3-4s!
        sem = asyncio.Semaphore(8)

        async def _translate_one(key: str) -> tuple[str, str, str]:
            async with sem:
                try:
                    res = await sarvam_gateway.translate(
                        BASE_UI_STRINGS[key],
                        target_language_code=lang,
                        source_language_code="en-IN",
                        codemix=False,
                    )
                    return key, res["translated_text"].strip() or BASE_UI_STRINGS[key], res.get("model", "sarvam-translate:v1")
                except Exception:
                    return key, BASE_UI_STRINGS[key], "fallback-en"

        results = await asyncio.gather(*[_translate_one(k) for k in BASE_UI_STRINGS])
        non_ascii_hits = 0
        for k, val, mod in results:
            translated[k] = val
            if mod != "fallback-en":
                model_used = mod
            if any(ord(ch) > 127 for ch in val):
                non_ascii_hits += 1

        if non_ascii_hits >= 10:
            _MEM_CACHE[lang] = translated
            _save_disk_cache(lang, translated)
            return {"language_code": lang, "strings": translated, "cached": False, "model": model_used}

        return {"language_code": lang, "strings": dict(BASE_UI_STRINGS), "cached": False, "model": "fallback-en"}
