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


@pytest.mark.asyncio
async def test_live_pronunciation_dictionary_and_tts_http_and_ws_streaming():
    # 1. Idempotently ensure Indian fintech Pronunciation Dictionary exists
    pron = await sarvam_gateway.ensure_pronunciation_dictionary(force_sync=False)
    assert pron["synced"] is True
    assert pron["dictionary_id"]

    # 2. HTTP Streaming TTS (bulbul:v4-flash + dict_id -> MP3 chunks)
    mp3_bytes = bytearray()
    async for chunk in sarvam_gateway.text_to_speech_stream_chunks(
        "Kanjoos-e-Azam tip: Blinkit aur Zepto ke Udhaar se bacho, Indiranagar se Majestic metro pakdo!",
        language_code="hi-IN",
        persona="witty_friend",
    ):
        mp3_bytes.extend(chunk)
    assert len(mp3_bytes) > 4000

    # 3. WebSocket Streaming TTS (`text_to_speech_streaming` + dict_id)
    ws_audio_chunks = 0
    completed = False
    async for ev in sarvam_gateway.text_to_speech_ws_chunks(
        "Bhai, UPI pe 240 rupaye Blinkit... was that really necessary?",
        language_code="hi-IN",
        persona="witty_friend",
    ):
        if ev["type"] == "audio" and ev.get("audio_base64"):
            ws_audio_chunks += 1
        elif ev["type"] == "complete":
            completed = True
    assert ws_audio_chunks >= 1
    assert completed is True


@pytest.mark.asyncio
async def test_live_dictate_streaming_websocket_session():
    """Verify real-time Sarvam `dictate_streaming` WebSocket streams 16kHz PCM16 audio and returns transcript."""
    import array
    import asyncio
    import io
    import wave
    from sarvamai.types import DictateAudioInput, DictateConfigUpdate, DictateEnd, DictateStreamingVocabularyEntry

    # Synthesize crisp WAV via Bulbul and resample to 16kHz mono PCM16 for dictate_streaming
    tts = await sarvam_gateway.text_to_speech(
        "Aaj Blinkit se 240 rupaye ka doodh aur chips liya.",
        language_code="hi-IN",
        persona="calm_ca",
    )
    wav_bytes = base64.b64decode(tts["audio_base64"])
    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())

    src_samples = array.array("h")
    src_samples.frombytes(raw)
    target_sr = 16000
    ratio = sr / target_sr
    out_len = max(1, int(len(src_samples) / ratio))
    pcm16_samples = array.array("h", (src_samples[min(len(src_samples) - 1, int(i * ratio))] for i in range(out_len)))
    raw_pcm = pcm16_samples.tobytes()

    events_seen: list[str] = []
    texts: list[str] = []
    async with sarvam_gateway.open_dictate_stream(language_code="hi-IN", mode="codemix", sample_rate="16000") as ws:
        first_msg = await ws.recv()
        events_seen.append(getattr(first_msg, "event", ""))
        await ws.update_config(
            DictateConfigUpdate(
                vocabulary=[
                    DictateStreamingVocabularyEntry(word="Blinkit", sounds_like=["blink it"]),
                    DictateStreamingVocabularyEntry(word="Zepto", sounds_like=["zepto"]),
                ]
            )
        )

        chunk_size = target_sr * 2 // 5  # 200ms PCM16 chunks
        for i in range(0, len(raw_pcm), chunk_size):
            piece = raw_pcm[i : i + chunk_size]
            await ws.send_audio(DictateAudioInput(audio=base64.b64encode(piece).decode("ascii")))
            await asyncio.sleep(0.05)
        # Add 600ms trailing silence in 200ms chunks so VAD closes cleanly
        for _ in range(3):
            await ws.send_audio(DictateAudioInput(audio=base64.b64encode(b"\x00" * chunk_size).decode("ascii")))
            await asyncio.sleep(0.05)
        await ws.end(DictateEnd())

        errors: list[str] = []
        for _ in range(50):
            try:
                msg = await asyncio.wait_for(ws.recv(), timeout=5.0)
            except Exception:
                break
            ev = getattr(msg, "event", "")
            events_seen.append(ev)
            if ev == "error":
                errors.append(str(msg))
            txt = getattr(msg, "text", None)
            if txt:
                texts.append(txt)
            if ev in {"output.final", "session.end", "error"}:
                break

    assert "session.begin" in events_seen
    assert not errors, f"Dictate errors: {errors}"
    assert any(ev in {"transcript.partial", "transcript.final", "dictation.final", "output.final"} for ev in events_seen), events_seen
    combined = " ".join(texts)
    assert len(combined.strip()) > 3
