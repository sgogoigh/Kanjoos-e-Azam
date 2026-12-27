"""Language catalog (22 Indian languages + English), Bulbul v4-flash/v3 personas,
and custom Indian Fintech Pronunciation Dictionary for Sarvam TTS.
"""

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

# Custom Indian Fintech, Quick-Commerce & Transit Pronunciation Dictionary
# Uploaded once to Sarvam Pronunciation Dictionary API and reused across Bulbul v4-flash/v3 calls.
KANJOOS_PRONUNCIATION_DICTIONARY: dict[str, dict[str, dict[str, str]]] = {
    "pronunciations": {
        "en-IN": {
            "Kanjoos-e-Azam": "Kan-joos eh Aa-zam",
            "Udhaar": "Oo-dhaar",
            "Munim-ji": "Moo-neem jee",
            "UPI": "U P I",
            "DMRC": "D M R C",
            "HMRL": "H M R L",
            "BKC": "B K C",
            "HITEC": "High-tech",
            "Blinkit": "Blink-it",
            "Zepto": "Zep-toh",
            "Instamart": "In-sta-mart",
            "Indiranagar": "In-di-raa-na-gar",
            "Koramangala": "Ko-ra-man-ga-la",
            "Hauz Khas": "Hauz Khaas",
            "Ameerpet": "A-meer-pet",
        },
        "hi-IN": {
            "Kanjoos-e-Azam": "कंजूस ए आज़म",
            "Udhaar": "उधार",
            "Munim-ji": "मुनीम जी",
            "UPI": "यू पी आई",
            "DMRC": "डी एम आर सी",
            "HMRL": "एच एम आर एल",
            "BKC": "बी के सी",
            "HITEC": "हाई टेक",
            "Blinkit": "ब्लिंकइट",
            "Zepto": "ज़ेप्टो",
            "Instamart": "इंस्टामार्ट",
            "Zomato": "ज़ोमैटो",
            "Swiggy": "स्विगी",
            "Indiranagar": "इंदिरानगर",
            "Koramangala": "कोरमंगला",
            "Hauz Khas": "हौज़ खास",
            "Ameerpet": "अमीरपेट",
        },
    }
}

# Verified Bulbul v4-flash persona speakers (sub-250ms TTFA) + universal Bulbul v3 fallback
PERSONA_SPEAKER_CONFIG = {
    "strict_parent": {
        "label": "Strict Desi Parent / Munim-ji",
        "tagline": "Dramatic loving guilt-trips that save real money",
        "sample_en": "Beta, 380 rupees for one burger when dal-chawal is waiting at home? Was that really necessary?",
        "sample_hi": "Beta, 380 rupaye ka burger jab ghar par dal-chawal rakha hai? Kya yeh sach mein zaroori tha?",
        "bulbul_v3_speaker": "roopa",
        "v4_speakers": {
            "hi-IN": "roopa_hi_conversational",
            "en-IN": "roopa_en_conversational",
            "bn-IN": "roopa_bn_conversational",
            "kn-IN": "chaitra_kn_conversation",
            "mr-IN": "ishita_mr_conversational",
            "gu-IN": "pooja_gu_conversational",
            "pa-IN": "anand_pa_conversation",
            "ta-IN": "gokul_ta_narration",
            "te-IN": "kavitha_te_conversation",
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
        "v4_speakers": {
            "hi-IN": "aayan_hi_conversational",
            "en-IN": "shubh_enhi_companion",
            "bn-IN": "arnab_bn_conversation",
            "kn-IN": "chetan_kn_conversation",
            "mr-IN": "nilesh_mr_conversation",
            "gu-IN": "bhavik_gu_conversation",
            "pa-IN": "anand_pa_conversation",
            "ta-IN": "vijay_ta_narration",
            "te-IN": "tarun_te_narration",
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
        "v4_speakers": {
            "hi-IN": "kabir_hi_conversational",
            "en-IN": "simran_enhi_banking_expressive",
            "bn-IN": "roopa_bn_conversational",
            "kn-IN": "chaitra_kn_conversation",
            "mr-IN": "ishita_mr_conversational",
            "gu-IN": "pooja_gu_customer",
            "pa-IN": "jaspal_pa_banking",
            "ta-IN": "gokul_ta_narration",
            "te-IN": "pooja_te_conversation",
            "as-IN": "kangkana_as_conversational",
        },
        "system_tone": (
            "You are a calm, empathetic Indian Chartered Accountant & personal finance mentor. "
            "Give crisp, actionable, zero-guilt advice grounded in exact rupee trade-offs."
        ),
    },
}


def resolve_tts_config(
    language_code: str,
    persona: str,
    *,
    prefer_v4_flash: bool = True,
) -> tuple[str, str, str, bool]:
    """Return (model, speaker, effective_lang, fallback_used) for Bulbul TTS."""
    cfg = PERSONA_SPEAKER_CONFIG.get(persona, PERSONA_SPEAKER_CONFIG["witty_friend"])
    v4_map = cfg.get("v4_speakers", {})

    if prefer_v4_flash and language_code in v4_map:
        return ("bulbul:v4-flash", v4_map[language_code], language_code, False)
    if language_code in CORE_TTS_LANGUAGES:
        return ("bulbul:v3", cfg["bulbul_v3_speaker"], language_code, False)
    # Extended Indic languages gracefully fall back to hi-IN voice while preserving native text in UI
    if prefer_v4_flash and "hi-IN" in v4_map:
        return ("bulbul:v4-flash", v4_map["hi-IN"], "hi-IN", True)
    return ("bulbul:v3", cfg["bulbul_v3_speaker"], "hi-IN", True)


def normalize_dictate_language(language_code: str | None) -> str:
    """Map user language code to valid `dictate_streaming` language code."""
    if not language_code or language_code == "unknown":
        return "auto"
    if language_code == "od-IN":
        return "or-IN"
    return language_code
