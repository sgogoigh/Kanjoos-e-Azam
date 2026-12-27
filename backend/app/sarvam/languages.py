"""Language catalog (22 Indian languages + English) and verified Bulbul speaker mappings."""

from __future__ import annotations

CORE_TTS_LANGUAGES = {
    "en-IN",
    "hi-IN",
    "bn-IN",
    "gu-IN",
    "kn-IN",
    "ml-IN",
    "mr-IN",
    "od-IN",
    "pa-IN",
    "ta-IN",
    "te-IN",
}

MAYURA_LANGUAGES = CORE_TTS_LANGUAGES  # 10 major Indic + English

SUPPORTED_LANGUAGES: list[dict] = [
    {"code": "hi-IN", "name": "Hindi", "native": "हिन्दी", "tts": True, "mayura": True, "codemix_label": "Hinglish"},
    {"code": "en-IN", "name": "English (India)", "native": "English", "tts": True, "mayura": True, "codemix_label": "Indian English"},
    {"code": "ta-IN", "name": "Tamil", "native": "தமிழ்", "tts": True, "mayura": True, "codemix_label": "Tanglish"},
    {"code": "te-IN", "name": "Telugu", "native": "తెలుగు", "tts": True, "mayura": True, "codemix_label": "Tenglish"},
    {"code": "kn-IN", "name": "Kannada", "native": "ಕನ್ನಡ", "tts": True, "mayura": True, "codemix_label": "Kanglish"},
    {"code": "bn-IN", "name": "Bengali", "native": "বাংলা", "tts": True, "mayura": True, "codemix_label": "Benglish"},
    {"code": "mr-IN", "name": "Marathi", "native": "मराठी", "tts": True, "mayura": True, "codemix_label": "Marathish"},
    {"code": "gu-IN", "name": "Gujarati", "native": "ગુજરાતી", "tts": True, "mayura": True, "codemix_label": "Gujlish"},
    {"code": "ml-IN", "name": "Malayalam", "native": "മലയാളം", "tts": True, "mayura": True, "codemix_label": "Manglish"},
    {"code": "pa-IN", "name": "Punjabi", "native": "ਪੰਜਾਬੀ", "tts": True, "mayura": True, "codemix_label": "Punglish"},
    {"code": "od-IN", "name": "Odia", "native": "ଓଡ଼ିଆ", "tts": True, "mayura": True, "codemix_label": "Odia-Mix"},
    {"code": "as-IN", "name": "Assamese", "native": "অসমীয়া", "tts": True, "mayura": False, "codemix_label": "Assamese-Mix"},
    {"code": "ur-IN", "name": "Urdu", "native": "اردو", "tts": False, "mayura": False, "codemix_label": "Urdu-Mix"},
    {"code": "ne-IN", "name": "Nepali", "native": "नेपाली", "tts": False, "mayura": False, "codemix_label": "Nepali-Mix"},
    {"code": "kok-IN", "name": "Konkani", "native": "कोंकणी", "tts": False, "mayura": False, "codemix_label": "Konkani-Mix"},
    {"code": "mai-IN", "name": "Maithili", "native": "मैथिली", "tts": False, "mayura": False, "codemix_label": "Maithili-Mix"},
    {"code": "ks-IN", "name": "Kashmiri", "native": "کٲشُر", "tts": False, "mayura": False, "codemix_label": "Kashmiri-Mix"},
    {"code": "sd-IN", "name": "Sindhi", "native": "سنڌي", "tts": False, "mayura": False, "codemix_label": "Sindhi-Mix"},
    {"code": "sa-IN", "name": "Sanskrit", "native": "संस्कृतम्", "tts": False, "mayura": False, "codemix_label": "Sanskrit"},
    {"code": "sat-IN", "name": "Santali", "native": "ᱥᱟᱱᱛᱟᱲᱤ", "tts": False, "mayura": False, "codemix_label": "Santali"},
    {"code": "mni-IN", "name": "Manipuri", "native": "মৈতৈলোন্", "tts": False, "mayura": False, "codemix_label": "Manipuri"},
    {"code": "brx-IN", "name": "Bodo", "native": "बड़ो", "tts": False, "mayura": False, "codemix_label": "Bodo"},
    {"code": "doi-IN", "name": "Dogri", "native": "डोगरी", "tts": False, "mayura": False, "codemix_label": "Dogri"},
]

LANGUAGE_MAP = {lang["code"]: lang for lang in SUPPORTED_LANGUAGES}

# Verified Bulbul v3 universal speakers + Bulbul v4-flash persona overrides
PERSONA_SPEAKER_CONFIG = {
    "strict_parent": {
        "label": "Strict Desi Parent / Munim-ji",
        "tagline": "Dramatic loving guilt-trips that save real money",
        "sample_en": "Beta, 380 rupees for one burger when dal-chawal is waiting at home? Was that really necessary?",
        "sample_hi": "Beta, 380 rupaye ka burger jab ghar par dal-chawal rakha hai? Kya yeh sach mein zaroori tha?",
        "bulbul_v3_speaker": "roopa",
        "v4_overrides": {
            "hi-IN": "ashutosh_hi_conversational",
            "en-IN": "roopa_en_conversational",
            "bn-IN": "roopa_bn_conversational",
            "as-IN": "kangkana_as_conversational",
        },
        "system_tone": (
            "You are a loving, witty Indian parent / classic Munim-ji managing the user's daily budget. "
            "Be playfully dramatic about wasteful delivery fees and late-night snacks, but genuinely supportive "
            "when they save money. Never be mean or abusive."
        ),
    },
    "witty_friend": {
        "label": "Witty Best Friend",
        "tagline": "Friendly banter & subtle reality checks without lectures",
        "sample_en": "11:45 PM Blinkit order for chips and soda plus 45 rupees rain surge... bro, was that really necessary?",
        "sample_hi": "Raat ke gyarah baje Blinkit se chips, cold drink aur 45 rupaye handling fee... bhai, was that really necessary?",
        "bulbul_v3_speaker": "shubh",
        "v4_overrides": {
            "hi-IN": "aayan_hi_conversational",
            "en-IN": "aparna_en_companion",
            "bn-IN": "arnab_bn_conversation",
            "as-IN": "mouchumi_as_conversational",
        },
        "system_tone": (
            "You are the user's sharp, witty Indian best friend who helps them stay smart with money. "
            "Drop short, relatable, light-hearted nudges ('was that really necessary?') and hype them up when they save."
        ),
    },
    "calm_ca": {
        "label": "Calm CA / Financial Mentor",
        "tagline": "Warm, non-judgmental, numbers-first daily clarity",
        "sample_en": "You have 340 rupees safe to spend today. Taking the Purple Line metro saves 170 rupees in just six extra minutes.",
        "sample_hi": "Aaj aapka safe-to-spend budget 340 rupaye hai. Metro lene se sirf 6 minute extra mein 170 rupaye bach jayenge.",
        "bulbul_v3_speaker": "priya",
        "v4_overrides": {
            "hi-IN": "kabir_hi_conversational",
            "en-IN": "dev_en_conversational",
            "bn-IN": "roopa_bn_conversational",
            "as-IN": "kangkana_as_conversational",
        },
        "system_tone": (
            "You are a calm, empathetic Indian Chartered Accountant & personal finance mentor. "
            "Give crisp, actionable, zero-guilt advice grounded in exact rupee trade-offs."
        ),
    },
}


def resolve_tts_config(language_code: str, persona: str) -> tuple[str, str, str, bool]:
    """Return (model, speaker, effective_lang, fallback_used) for Bulbul TTS."""
    cfg = PERSONA_SPEAKER_CONFIG.get(persona, PERSONA_SPEAKER_CONFIG["witty_friend"])
    if language_code == "as-IN":
        return ("bulbul:v4-flash", cfg["v4_overrides"].get("as-IN", "kangkana_as_conversational"), "as-IN", False)
    if language_code in CORE_TTS_LANGUAGES:
        # bulbul:v3 handles all 11 core languages cleanly with consistent persona speakers
        return ("bulbul:v3", cfg["bulbul_v3_speaker"], language_code, False)
    # Extended Indic languages gracefully fall back to hi-IN voice while preserving native text in UI
    return ("bulbul:v3", cfg["bulbul_v3_speaker"], "hi-IN", True)
