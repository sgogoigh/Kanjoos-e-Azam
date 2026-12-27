"""Extensive Pan-India Multilingual Live Sarvam AI Test Suite.

Tests Sarvam AI models across ALL 22 scheduled Indian languages + English —
explicitly moving beyond Hinglish to empirically verify Dravidian, Eastern,
Western, Northern, and Extended scheduled Indian languages across:
1. Bulbul (v4-flash / v3) TTS -> Saaras V4 STT audio round-trip across ALL 12 TTS languages
2. Sarvam-105B multi-expense structured extraction across 11 non-Hindi Indian languages + code-mix
3. Sarvam-Prism calibrated impulse vs. health classification across native Indic scripts
4. Sarvam-Translate v1 across all 11 extended scheduled languages (Urdu, Nepali, Konkani, Maithili,
   Kashmiri, Sindhi, Sanskrit, Santali, Manipuri, Bodo, Dogri)
5. Sarvam-105B-Conversations persona nudges across Tamil, Telugu, Kannada, Bengali, Marathi, Malayalam, Gujarati
6. Text-LID script & language identification across 10 major Indian scripts

Run with: pytest tests/test_sarvam_multilingual_live.py -m live_sarvam -v
"""

from __future__ import annotations

import base64
import pytest

from app.engines.parser import parse_expenses_with_sarvam
from app.sarvam.client import sarvam_gateway
from app.sarvam.languages import PERSONA_SPEAKER_CONFIG

pytestmark = pytest.mark.live_sarvam


# 1. ALL 12 TTS Languages -> Bulbul (v4-flash / v3) Audio Synthesis + Saaras V4 Round-Trip STT
ALL_12_TTS_ROUNDTRIP_CASES = [
    ("ta-IN", "இன்று Blinkit-இல் 240 ரூபாய்க்கு பால் மற்றும் சிப்ஸ் வாங்கினேன்.", "240"),
    ("te-IN", "ఈరోజు Blinkit లో 240 రూపాయలకు పాలు మరియు చిప్స్ కొన్నాను.", "240"),
    ("kn-IN", "ಇಂದು Blinkit ನಲ್ಲಿ 240 ರೂಪಾಯಿಗೆ ಹಾಲು ಮತ್ತು ಚಿಪ್ಸ್ ತರಿಸಿದೆ.", "240"),
    ("bn-IN", "আজ Blinkit থেকে 240 টাকায় দুধ আর চিপস আনিয়েছি।", "240"),
    ("mr-IN", "आज Blinkit वरून 240 रुपयांचे दूध आणि चिप्स मागवले.", "240"),
    ("gu-IN", "આજે Blinkit પરથી 240 રૂપિયાનું દૂધ અને ચિપ્સ મંગાવ્યા.", "240"),
    ("ml-IN", "ഇന്ന് Blinkit-ൽ നിന്ന് 240 രൂപയ്ക്ക് പാലും ചിപ്സും വാങ്ങി.", "240"),
    ("pa-IN", "ਅੱਜ Blinkit ਤੋਂ 240 ਰੁਪਏ ਦਾ ਦੁੱਧ ਅਤੇ ਚਿਪਸ ਮੰਗਵਾਏ।", "240"),
    ("od-IN", "ଆଜି Blinkit ରୁ 240 ଟଙ୍କାର କ୍ଷୀର ଏବଂ ଚିପ୍ସ ମଗାଇଲି।", "240"),
    ("as-IN", "আজি Blinkit ৰ পৰা 240 টকাৰ গাখীৰ আৰু চিপছ আনিলোঁ।", "240"),
    ("en-IN", "Ordered milk and chips from Blinkit for 240 rupees today.", "240"),
    ("hi-IN", "आज Blinkit से 240 रुपये का दूध और चिप्स मंगवाया।", "240"),
]


@pytest.mark.asyncio
@pytest.mark.parametrize("lang_code,utterance,expected_num", ALL_12_TTS_ROUNDTRIP_CASES)
async def test_all_12_tts_languages_bulbul_to_saaras_v4_roundtrip(lang_code: str, utterance: str, expected_num: str):
    tts = await sarvam_gateway.text_to_speech(
        utterance,
        language_code=lang_code,
        persona="calm_ca",
        use_pronunciation_dict=True,
    )
    assert tts["audio_base64"], f"Empty audio for {lang_code}"
    wav_bytes = base64.b64decode(tts["audio_base64"])
    assert len(wav_bytes) > 4000, f"Unexpectedly small WAV for {lang_code}: {len(wav_bytes)} bytes"

    stt = await sarvam_gateway.speech_to_text(
        wav_bytes,
        filename=f"roundtrip_{lang_code}.wav",
        language_code=lang_code,
        mode="codemix",
        content_type="audio/wav",
    )
    assert stt["model"] == "saaras:v4"
    assert len(stt["transcript"].strip()) >= 5, f"Empty transcript for {lang_code}"
    assert (expected_num in stt["transcript"]) or ("blinkit" in stt["transcript"].lower()), (
        f"Round-trip {lang_code} transcript mismatch: {stt['transcript']}"
    )


# 2. Multi-Expense Structured Extraction (`sarvam-105b`) across 11 Non-Hindi Indian Languages & Code-Mix
MULTILINGUAL_EXPENSE_EXTRACTION_CASES = [
    ("ta-IN", "Bengaluru", "காலை காபி 30 ரூபாய், ஆட்டோ 180 ரூபாய், Zomato பிரியாணி 320 ரூபாய்", [30.0, 180.0, 320.0]),
    ("ta-IN-mix", "Bengaluru", "Bro Indiranagar to Majestic auto 180 roobai, filter coffee 35, Blinkit 240 milk and chips", [180.0, 35.0, 240.0]),
    ("te-IN", "Hyderabad", "ఉదయం టీ 25 రూపాయలు, HITEC City నుండి Ameerpet ఆటో 220 రూపాయలు, Swiggy భోజనం 290 రూపాయలు", [25.0, 220.0, 290.0]),
    ("kn-IN", "Bengaluru", "ಬೆಳಗ್ಗೆ ಕಾಫಿ 30 ರೂಪಾಯಿ, ಇಂದಿರಾನಗರದಿಂದ ಮೆಜೆಸ್ಟಿಕ್ ಆಟೋ 190 ರೂಪಾಯಿ, Blinkit 260 ರೂಪಾಯಿ", [30.0, 190.0, 260.0]),
    ("bn-IN", "Kolkata", "সকালে চা 20 টাকা, অটো ভাড়া 140 টাকা, Zomato বিরিয়ানি 310 টাকা", [20.0, 140.0, 310.0]),
    ("mr-IN", "Mumbai", "सकाळी चहा 25 रुपये, अंधेरी ते BKC ऑटो 230 रुपये, Zepto वरून 275 रुपये", [25.0, 230.0, 275.0]),
    ("gu-IN", "Mumbai", "સવારે ચા 20 રૂપિયા, રિક્ષા 150 રૂપિયા, Zomato પનીર 340 રૂપિયા", [20.0, 150.0, 340.0]),
    ("ml-IN", "Bengaluru", "രാവിലെ ചായ 20 രൂപ, ഓട്ടോ 160 രൂപ, Swiggy ബിരിയാണി 280 രൂപ", [20.0, 160.0, 280.0]),
    ("pa-IN", "Delhi NCR", "ਸਵੇਰੇ ਚਾਹ 25 ਰੁਪਏ, ਆਟੋ 150 ਰੁਪਏ, Zomato ਖਾਣਾ 330 ਰੁਪਏ", [25.0, 150.0, 330.0]),
    ("od-IN", "Bengaluru", "ସକାଳେ ଚା 20 ଟଙ୍କା, ଅଟୋ 120 ଟଙ୍କା, Blinkit 240 ଟଙ୍କା", [20.0, 120.0, 240.0]),
    ("ur-IN", "Hyderabad", "صبح چائے 30 روپے، آٹو 170 روپے، اور Zomato بریانی 320 روپے", [30.0, 170.0, 320.0]),
]


@pytest.mark.asyncio
@pytest.mark.parametrize("lang_label,city,text,expected_amounts", MULTILINGUAL_EXPENSE_EXTRACTION_CASES)
async def test_sarvam_105b_multilingual_expense_extraction(
    lang_label: str, city: str, text: str, expected_amounts: list[float]
):
    candidates, _, model_used = await parse_expenses_with_sarvam(text, city=city, use_sarvam=True)
    assert "sarvam" in model_used.lower(), f"{lang_label} fell back to {model_used}"
    found_amounts = [c.amount for c in candidates]
    for amt in expected_amounts:
        assert amt in found_amounts, f"{lang_label}: expected {amt} in {found_amounts} (candidates={candidates})"


# 3. Sarvam-Prism Native Indic Script Impulse vs. Health Calibration (Non-Hindi!)
PRISM_INDIC_CASES = [
    ("ta-IN-junk", "ராத்திரி 11:50 Zepto ஆர்டர் ₹245: Lay's சிப்ஸ், கோக், ஐஸ்கிரீம், 48 ரூபாய் ஹேண்ட்லிங் சார்ஜ்", "quick_commerce", "impulse"),
    ("ta-IN-health", "அப்போலோ பார்மசி ₹195: காய்ச்சல் மாத்திரை Crocin மற்றும் ORS பாக்கெட்", "health", "need"),
    ("bn-IN-junk", "রাত ১১:৪৫ Blinkit অর্ডার ₹260: ডোরিটোস, চকোলেট, কোল্ড ড্রিংক, ৪৫ টাকা সার্জ ফি", "quick_commerce", "impulse"),
    ("kn-IN-health", "ಅಪೋಲೋ ಫಾರ್ಮಸಿ ₹180: ಜ್ವರದ ಮಾತ್ರೆ ಡೋಲೋ 650 ಮತ್ತು ORS", "health", "need"),
    ("te-IN-commute", "HITEC City నుండి Ameerpet ఉబర్ ఆటో ₹240", "commute", None),
]


@pytest.mark.asyncio
@pytest.mark.parametrize("case_id,state_text,expected_cat,expected_tier", PRISM_INDIC_CASES)
async def test_sarvam_prism_native_indic_scripts(
    case_id: str, state_text: str, expected_cat: str, expected_tier: str | None
):
    res = await sarvam_gateway.prism_classify_expense(state_text)
    assert res["category"] == expected_cat, f"{case_id}: got {res['category']}, expected {expected_cat}"
    if expected_tier:
        assert res["intent_tier"] == expected_tier, f"{case_id}: got tier={res['intent_tier']}, expected {expected_tier}"


# 4. ALL 11 Extended Scheduled Indian Languages via `sarvam-translate:v1`
EXTENDED_11_SCHEDULED_LANGUAGES = [
    "ur-IN", "ne-IN", "kok-IN", "mai-IN", "ks-IN", "sd-IN", "sa-IN", "sat-IN", "mni-IN", "brx-IN", "doi-IN"
]


@pytest.mark.asyncio
@pytest.mark.parametrize("target_lang", EXTENDED_11_SCHEDULED_LANGUAGES)
async def test_all_11_extended_scheduled_languages_translation(target_lang: str):
    res = await sarvam_gateway.translate(
        "Take the metro today to save 170 rupees for your savings goal.",
        target_language_code=target_lang,
        source_language_code="en-IN",
        codemix=False,
    )
    assert res["model"] == "sarvam-translate:v1"
    assert res["translated_text"] and res["translated_text"].strip() != ""


# 5. Native Regional Persona Nudges (`sarvam-105b-conversations`) across 7 Non-Hindi Languages
PERSONA_NUDGE_LANGUAGES = [
    ("ta-IN", "Tamil"),
    ("te-IN", "Telugu"),
    ("kn-IN", "Kannada"),
    ("bn-IN", "Bengali"),
    ("mr-IN", "Marathi"),
    ("gu-IN", "Gujarati"),
    ("ml-IN", "Malayalam"),
]


@pytest.mark.asyncio
@pytest.mark.parametrize("lang_code,lang_name", PERSONA_NUDGE_LANGUAGES)
async def test_sarvam_105b_conversations_regional_nudge(lang_code: str, lang_name: str):
    persona_cfg = PERSONA_SPEAKER_CONFIG["witty_friend"]
    res = await sarvam_gateway.chat_conversational(
        [
            {
                "role": "system",
                "content": f"{persona_cfg['system_tone']} Reply strictly in natural {lang_name} in 1 short sentence under 160 chars.",
            },
            {
                "role": "user",
                "content": "User ordered ₹248 chips and soda on Zepto at 11:45 PM with ₹48 rain surge fee.",
            },
        ],
        max_tokens=160,
    )
    assert len(res["content"]) >= 10, f"Empty {lang_name} nudge"
    # Verify non-ASCII Indic script characters are actually emitted
    assert any(ord(ch) > 127 for ch in res["content"]), f"Expected {lang_name} script, got ASCII only: {res['content']}"


# 6. Text-LID across 10 distinct Indian scripts
LID_SCRIPT_CASES = [
    ("ta-IN", "இன்று மெட்ரோவில் 170 ரூபாய் மிச்சப்படுத்தினேன்"),
    ("te-IN", "ఈరోజు మెట్రోలో 170 రూపాయలు ఆదా చేశాను"),
    ("kn-IN", "ಇಂದು ಮೆಟ್ರೋದಲ್ಲಿ 170 ರೂಪಾಯಿ ಉಳಿಸಿದೆ"),
    ("bn-IN", "আজ মেট্রোতে 170 টাকা বাঁচিয়েছি"),
    ("mr-IN", "आज मेट्रोमुळे 170 रुपये वाचले"),
    ("gu-IN", "આજે મેટ્રોથી 170 રૂપિયા બચાવ્યા"),
    ("ml-IN", "ഇന്ന് മെട്രോയിൽ 170 രൂപ ലാഭിച്ചു"),
    ("pa-IN", "ਅੱਜ ਮੈਟਰੋ ਨਾਲ 170 ਰੁਪਏ ਬਚਾਏ"),
    ("od-IN", "ଆଜି ମେଟ୍ରୋରେ 170 ଟଙ୍କା ସଞ୍ଚୟ କଲି"),
    ("as-IN", "আজি মেট্ৰ'ত 170 টকা ৰাহি কৰিলোঁ"),
]


@pytest.mark.asyncio
@pytest.mark.parametrize("expected_lang,sample", LID_SCRIPT_CASES)
async def test_text_lid_across_10_indian_scripts(expected_lang: str, sample: str):
    res = await sarvam_gateway.identify_language(sample)
    got = res.get("language_code")
    # Note: Assamese and Bengali share Eastern Nagari script; accept bn-IN/as-IN for as-IN if needed
    if expected_lang == "as-IN":
        assert got in {"as-IN", "bn-IN"}, f"Expected as-IN/bn-IN, got {got}"
    else:
        assert got == expected_lang, f"Expected {expected_lang}, got {got} for '{sample}'"
