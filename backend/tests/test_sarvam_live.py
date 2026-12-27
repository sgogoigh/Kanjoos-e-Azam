"""Live Sarvam AI API integration tests hitting api.sarvam.ai using SARVAM_API_KEY from .env.

Run with: pytest -m live_sarvam -v
"""

from __future__ import annotations

import base64
import pytest

from app.engines.food_mcp import generate_easy_recipe
from app.engines.parser import parse_expenses_with_sarvam
from app.sarvam.client import sarvam_gateway

pytestmark = pytest.mark.live_sarvam


@pytest.mark.asyncio
async def test_live_sarvam_105b_hinglish_multi_expense_extraction():
    assert sarvam_gateway.is_configured, "SARVAM_API_KEY must be present in .env"
    text = "Subah chai 20 rupees, Indiranagar se Majestic auto dedh sau laga, aur Blinkit se 240 ka doodh aur chips"
    candidates, _, model_used = await parse_expenses_with_sarvam(text, city="Bengaluru", use_sarvam=True)
    assert "sarvam" in model_used.lower()
    assert len(candidates) >= 3
    amounts = [c.amount for c in candidates]
    assert 20.0 in amounts
    assert 150.0 in amounts
    assert 240.0 in amounts


@pytest.mark.asyncio
async def test_live_sarvam_prism_impulse_vs_medicine_calibration():
    junk = await sarvam_gateway.prism_classify_expense(
        "Merchant: Zepto. Amount: Rs 245. Description: 11:45 PM Doritos, Coke Zero, Dairy Milk. Fees: Rs 48."
    )
    assert junk["category"] == "quick_commerce"
    assert junk["intent_tier"] == "impulse"
    assert junk["impulse_score"] > 0.6

    meds = await sarvam_gateway.prism_classify_expense(
        "Merchant: Apollo Pharmacy. Amount: Rs 190. Description: Crocin fever tablets and ORS packets."
    )
    assert meds["category"] == "health"
    assert meds["intent_tier"] == "need"
    assert meds["impulse_score"] < 0.3


@pytest.mark.asyncio
async def test_live_bulbul_tts_to_saaras_v4_stt_roundtrip():
    tts = await sarvam_gateway.text_to_speech(
        "Aaj Blinkit se do sau chalis rupaye ka chips aur doodh mangwaya.",
        language_code="hi-IN",
        persona="witty_friend",
    )
    assert tts["audio_base64"]
    wav_bytes = base64.b64decode(tts["audio_base64"])
    assert len(wav_bytes) > 5000

    stt = await sarvam_gateway.speech_to_text(
        wav_bytes, filename="roundtrip.wav", language_code="hi-IN", mode="codemix", content_type="audio/wav"
    )
    assert stt["model"] == "saaras:v4"
    assert "240" in stt["transcript"] or "Blinkit" in stt["transcript"]


@pytest.mark.asyncio
async def test_live_mayura_and_sarvam_translate_and_lid():
    mayura = await sarvam_gateway.translate(
        "Was that really necessary?", target_language_code="hi-IN", source_language_code="en-IN", codemix=True
    )
    assert mayura["model"] == "mayura:v1"
    assert mayura["translated_text"]

    ta = await sarvam_gateway.translate(
        "Take the Purple Line metro to save 170 rupees.", target_language_code="ta-IN", source_language_code="en-IN", codemix=False
    )
    assert ta["translated_text"]

    lid = await sarvam_gateway.identify_language("Aaj metro se 180 rupaye bachaye bhai")
    assert lid.get("language_code") == "hi-IN"


@pytest.mark.asyncio
async def test_live_sarvam_105b_easy_recipe_generation():
    recipe, model_used = await generate_easy_recipe(
        craving="Paneer Tikka Roll",
        baseline_delivery_inr=330.0,
        language_code="hi-IN",
        speech_style="codemix",
        dietary="veg",
        use_sarvam=True,
    )
    assert "sarvam" in model_used.lower()
    assert recipe["title"]
    assert len(recipe["steps"]) >= 2
    assert recipe["savings_vs_delivery_inr"] > 0
