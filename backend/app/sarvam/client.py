"""Unified async Sarvam AI Gateway wrapping all verified Sarvam endpoints & official `sarvamai` SDK.

Capabilities:
- Chat & Agent Reasoning (`sarvam-105b`, `sarvam-105b-conversations`)
- Calibrated Zero-Output-Token Decisions (`sarvam-prism` on `/v2/systemone`)
- Batch STT (`saaras:v4`) + Real-Time WebSocket Dictation (`dictate_streaming`)
- REST TTS, HTTP Streaming TTS (`convert_stream`), and WebSocket Streaming TTS (`text_to_speech_streaming`)
  with `bulbul:v4-flash` / `bulbul:v3` + Custom Indian Fintech Pronunciation Dictionary (`dict_id`)
- Colloquial & 22-Language Translation (`mayura:v1`, `sarvam-translate:v1`), LID, Transliteration
- Receipt & UPI Screenshot Document AI (`sarvam-vision`)
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import random
import re
import threading
from collections import OrderedDict
from collections.abc import AsyncIterator
from datetime import date, datetime, timedelta, timezone
from typing import Any
import httpx
from sarvamai import AsyncSarvamAI

from app.config import get_settings
from app.sarvam.languages import (
    KANJOOS_PRONUNCIATION_DICTIONARY,
    MAYURA_LANGUAGES,
    normalize_dictate_language,
    resolve_tts_config,
)


class _LRUCache:
    def __init__(self, maxsize: int = 128) -> None:
        self._data: OrderedDict[str, Any] = OrderedDict()
        self._maxsize = maxsize

    def get(self, key: str) -> Any | None:
        if key not in self._data:
            return None
        self._data.move_to_end(key)
        return self._data[key]

    def set(self, key: str, value: Any) -> None:
        self._data[key] = value
        self._data.move_to_end(key)
        while len(self._data) > self._maxsize:
            self._data.popitem(last=False)


RECEIPT_EXTRACTION_SCHEMA = {
    "type": "object",
    "properties": {
        "merchant_name": {"type": "string"},
        "transaction_datetime": {"type": "string"},
        "payment_method": {"type": "string"},
        "line_items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "item_name": {"type": "string"},
                    "quantity": {"type": "number"},
                    "price": {"type": "number"},
                },
            },
        },
        "delivery_fee": {"type": "number"},
        "platform_or_handling_fee": {"type": "number"},
        "packaging_fee": {"type": "number"},
        "tax_amount": {"type": "number"},
        "discount_amount": {"type": "number"},
        "grand_total": {"type": "number"},
    },
    "required": ["merchant_name", "grand_total"],
}


def strip_json_fences(raw: str) -> str:
    text = (raw or "").strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fence:
        return fence.group(1).strip()
    return text


# ── Cost guard: global daily call cap (in-process; run a single API worker) ──

_IST = timezone(timedelta(hours=5, minutes=30))
_daily_budget_lock = threading.Lock()
_daily_budget: dict[str, Any] = {"date": None, "count": 0}


class SarvamBudgetExceeded(RuntimeError):
    """Raised when the server-wide SARVAM_DAILY_CALL_CAP is reached for the current IST day."""


def reset_daily_budget() -> None:
    with _daily_budget_lock:
        _daily_budget["date"] = None
        _daily_budget["count"] = 0


def _ist_today() -> date:
    return datetime.now(_IST).date()


def charge_daily_budget(calls: int = 1) -> None:
    """Count one paid Sarvam call against today's (IST) cap; raise once the cap is reached.

    A cap of 0 or less disables the guard.
    """
    cap = get_settings().sarvam_daily_call_cap
    today = _ist_today()
    with _daily_budget_lock:
        if _daily_budget["date"] != today:
            _daily_budget["date"] = today
            _daily_budget["count"] = 0
        if cap > 0 and _daily_budget["count"] + calls > cap:
            raise SarvamBudgetExceeded(f"Daily Sarvam call cap of {cap} reached; try again tomorrow (IST).")
        _daily_budget["count"] += calls


def daily_budget_exhausted() -> bool:
    cap = get_settings().sarvam_daily_call_cap
    with _daily_budget_lock:
        return cap > 0 and _daily_budget["date"] == _ist_today() and _daily_budget["count"] >= cap


# ── Bounded retries for idempotent HTTP calls ────────────────────────────────

RETRY_MAX_ATTEMPTS = 3
RETRY_STATUS_CODES = frozenset({429, 502, 503, 504})
RETRY_BACKOFF_SECONDS = (0.5, 1.0)
RETRY_AFTER_CAP_SECONDS = 5.0


async def _retry_sleep(seconds: float) -> None:
    await asyncio.sleep(seconds)


def _retry_delay(attempt: int, retry_after: str | None) -> float:
    if retry_after:
        try:
            return min(RETRY_AFTER_CAP_SECONDS, max(0.0, float(retry_after)))
        except ValueError:
            pass
    base = RETRY_BACKOFF_SECONDS[min(attempt - 1, len(RETRY_BACKOFF_SECONDS) - 1)]
    return base + random.uniform(0, base / 2)


class SarvamGateway:
    """Async client for all 100% Sarvam AI models used in Kanjoos-e-Azam."""

    def __init__(self) -> None:
        self._tts_cache = _LRUCache(maxsize=128)
        self._translate_cache = _LRUCache(maxsize=256)
        self._pronunciation_dict_id: str | None = None
        self._pron_lock = asyncio.Lock()

    @property
    def _api_key(self) -> str:
        return get_settings().sarvam_api_key

    @property
    def _base_url(self) -> str:
        return get_settings().sarvam_base_url.rstrip("/")

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    def _sdk(self) -> AsyncSarvamAI:
        if not self.is_configured:
            raise RuntimeError("SARVAM_API_KEY is not configured")
        return AsyncSarvamAI(api_subscription_key=self._api_key)

    def _bearer_headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
            "User-Agent": "KanjoosEAzam/1.0",
        }

    def _subkey_headers(self, json_body: bool = True) -> dict[str, str]:
        headers = {
            "api-subscription-key": self._api_key,
            "User-Agent": "KanjoosEAzam/1.0",
        }
        if json_body:
            headers["Content-Type"] = "application/json"
        return headers

    async def _request_with_retry(self, method: str, url: str, *, timeout: float, **kwargs: Any) -> httpx.Response:
        """Idempotent Sarvam HTTP call: at most 3 attempts on connect/read timeouts and 429/502/503/504,
        with 0.5 s and 1 s jittered backoff (Retry-After honoured up to 5 s). Every attempt is charged
        against the daily cap. Non-retryable errors raise immediately via `raise_for_status()`.
        """
        attempt = 0
        while True:
            attempt += 1
            charge_daily_budget()
            try:
                async with httpx.AsyncClient(timeout=timeout) as client:
                    resp = await client.request(method, url, **kwargs)
            except (httpx.ConnectError, httpx.ReadTimeout):
                if attempt >= RETRY_MAX_ATTEMPTS:
                    raise
                await _retry_sleep(_retry_delay(attempt, None))
                continue
            if resp.status_code in RETRY_STATUS_CODES and attempt < RETRY_MAX_ATTEMPTS:
                await _retry_sleep(_retry_delay(attempt, resp.headers.get("Retry-After")))
                continue
            resp.raise_for_status()
            return resp

    # ── 0. Pronunciation Dictionary (Custom Indian Fintech / Transit Words) ──

    async def ensure_pronunciation_dictionary(self, *, force_sync: bool = False) -> dict[str, Any]:
        """Idempotently ensure the Kanjoos-e-Azam pronunciation dictionary exists on Sarvam AI.

        Reuses an existing dictionary (respecting Sarvam's max 10 dictionaries per account)
        and updates it with our Indian fintech, quick-commerce, and metro terms.
        """
        if not self.is_configured:
            return {"dictionary_id": None, "synced": False, "error": "SARVAM_API_KEY not configured"}

        if self._pronunciation_dict_id and not force_sync:
            return {
                "dictionary_id": self._pronunciation_dict_id,
                "synced": True,
                "cached": True,
                "entries_count": sum(len(v) for v in KANJOOS_PRONUNCIATION_DICTIONARY["pronunciations"].values()),
            }

        async with self._pron_lock:
            if self._pronunciation_dict_id and not force_sync:
                return {"dictionary_id": self._pronunciation_dict_id, "synced": True, "cached": True}

            sdk = self._sdk()
            payload_bytes = json.dumps(KANJOOS_PRONUNCIATION_DICTIONARY, ensure_ascii=False).encode("utf-8")
            file_tuple = ("kanjoos_pronunciations.json", payload_bytes, "application/json")

            try:
                existing_list = await sdk.pronunciation_dictionary.list()
                existing_ids = list(getattr(existing_list, "dictionary_ids", None) or [])
                if not existing_ids and hasattr(existing_list, "dictionaries"):
                    existing_ids = [
                        getattr(d, "dictionary_id", d) if not isinstance(d, str) else d
                        for d in (existing_list.dictionaries or [])
                    ]
                if existing_ids:
                    dict_id = existing_ids[0]
                    await sdk.pronunciation_dictionary.update(dict_id=dict_id, file=file_tuple)
                    self._pronunciation_dict_id = dict_id
                    return {
                        "dictionary_id": dict_id,
                        "synced": True,
                        "action": "updated",
                        "entries_count": sum(len(v) for v in KANJOOS_PRONUNCIATION_DICTIONARY["pronunciations"].values()),
                    }

                created = await sdk.pronunciation_dictionary.create(file=file_tuple)
                self._pronunciation_dict_id = created.dictionary_id
                return {
                    "dictionary_id": created.dictionary_id,
                    "synced": True,
                    "action": "created",
                    "entries_count": sum(len(v) for v in KANJOOS_PRONUNCIATION_DICTIONARY["pronunciations"].values()),
                }
            except Exception as exc:
                return {"dictionary_id": self._pronunciation_dict_id, "synced": False, "error": str(exc)}

    async def get_pronunciation_dictionary_info(self) -> dict[str, Any]:
        ensured = await self.ensure_pronunciation_dictionary(force_sync=False)
        return {
            **ensured,
            "pronunciations": KANJOOS_PRONUNCIATION_DICTIONARY["pronunciations"],
        }

    # ── 1. Chat & Agent Reasoning (sarvam-105b / sarvam-105b-conversations) ──

    async def chat_complete(
        self,
        messages: list[dict[str, Any]],
        *,
        model: str = "sarvam-105b",
        reasoning_effort: str | None = "none",
        tools: list[dict[str, Any]] | None = None,
        response_format: dict[str, Any] | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1200,
        timeout: float = 30.0,
    ) -> dict[str, Any]:
        if not self.is_configured:
            raise RuntimeError("SARVAM_API_KEY is not configured")

        payload: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if model == "sarvam-105b" and reasoning_effort is not None:
            payload["reasoning_effort"] = reasoning_effort
        if tools:
            payload["tools"] = tools
        if response_format:
            payload["response_format"] = response_format

        resp = await self._request_with_retry(
            "POST",
            f"{self._base_url}/v2/chat/completions",
            timeout=timeout,
            headers=self._bearer_headers(),
            json=payload,
        )
        data = resp.json()

        choice = data["choices"][0]["message"]
        return {
            "content": (choice.get("content") or "").strip(),
            "reasoning_content": choice.get("reasoning_content"),
            "tool_calls": choice.get("tool_calls") or [],
            "model": data.get("model", model),
            "usage": data.get("usage", {}),
        }

    async def chat_json(
        self,
        messages: list[dict[str, Any]],
        *,
        model: str = "sarvam-105b",
        reasoning_effort: str = "none",
        max_tokens: int = 1400,
    ) -> tuple[dict[str, Any] | list[Any], str]:
        result = await self.chat_complete(
            messages,
            model=model,
            reasoning_effort=reasoning_effort,
            response_format={"type": "json_object"},
            temperature=0.1,
            max_tokens=max_tokens,
        )
        cleaned = strip_json_fences(result["content"])
        return json.loads(cleaned), result["model"]

    async def chat_conversational(
        self,
        messages: list[dict[str, Any]],
        *,
        temperature: float = 0.65,
        max_tokens: int = 280,
    ) -> dict[str, Any]:
        return await self.chat_complete(
            messages,
            model="sarvam-105b-conversations",
            reasoning_effort=None,
            temperature=temperature,
            max_tokens=max_tokens,
        )

    # ── 2. Calibrated Zero-Output-Token Decisions (sarvam-prism) ─────────────

    async def prism_classify_expense(
        self,
        state_text: str,
        *,
        timeout: float = 15.0,
    ) -> dict[str, Any]:
        if not self.is_configured:
            raise RuntimeError("SARVAM_API_KEY is not configured")

        payload = {
            "model": "sarvam-prism",
            "state": state_text,
            "questions": {
                "category": {
                    "type": "choice",
                    "criteria": {
                        "food_delivery": "Prepared restaurant meals ordered via Zomato, Swiggy, EatClub, Domino's",
                        "quick_commerce": "10-minute delivery apps like Blinkit, Zepto, Swiggy Instamart, BigBasket Now",
                        "groceries": "Essential household groceries, kirana store, fruits, vegetables, milk, staples",
                        "dining": "Cafes, tea/chai stalls, restaurants, street food, canteen dining in person",
                        "commute": "Auto rickshaw, cab, Uber, Ola, Rapido, Metro rail, bus, fuel, travel",
                        "bills": "Rent, PG fees, electricity, Wi-Fi, mobile recharge, OTT subscriptions, EMIs",
                        "shopping": "Clothes, shoes, electronics, Amazon, Flipkart, Myntra, accessories",
                        "entertainment": "Movies, concerts, outings, gaming, BookMyShow, bars",
                        "health": "Medical pharmacy, Apollo Pharmacy, MedPlus, 1mg, Crocin, Dolo, ORS, fever tablets, medicine, doctor, hospital, clinic, gym (including Indic scripts like பார்மசி/மாத்திரை, ಫಾರ್ಮಸಿ/ಮಾತ್ರೆ, फार्मेसी/दवाई, ওষুধ)",
                        "other": "Miscellaneous or uncategorized personal expense",
                    },
                },
                "intent_tier": {
                    "type": "choice",
                    "criteria": {
                        "need": "Essential daily necessity: groceries, medicine, rent, utilities, regular work transit",
                        "want": "Reasonable planned discretionary spend: social meal, chai, coffee, planned movie",
                        "impulse": "Unplanned junk snack, late-night craving, avoidable surge/handling fee, or guilt buy",
                    },
                },
                "should_nudge": {
                    "type": "noul",
                    "instructions": (
                        "Should a friendly personal finance buddy gently ask 'Was that really necessary?' "
                        "Answer yes for junk snacks, late-night quick-commerce, high avoidable delivery/handling fees, "
                        "or avoidable surge autos; answer no for medicines, rent, staples, or essential needs."
                    ),
                },
            },
        }

        resp = await self._request_with_retry(
            "POST",
            f"{self._base_url}/v2/systemone",
            timeout=timeout,
            headers=self._subkey_headers(json_body=True),
            json=payload,
        )
        data = resp.json()

        answers = data.get("answers", {})
        cat = answers.get("category", {})
        tier = answers.get("intent_tier", {})
        nudge = answers.get("should_nudge", {})
        impulse_prob = float(tier.get("probabilities", {}).get("impulse", 0.0))
        return {
            "category": cat.get("choice", "other"),
            "category_confidence": float(cat.get("confidence", 0.0)),
            "intent_tier": tier.get("choice", "want"),
            "tier_confidence": float(tier.get("confidence", 0.0)),
            "impulse_score": round(impulse_prob, 4),
            "should_nudge_prob": round(float(nudge.get("noul", 0.0)), 4),
            "model": data.get("model", "sarvam-prism"),
            "raw_answers": answers,
        }

    # ── 3. Speech-to-Text (saaras:v4) + Real-Time Dictate Streaming ──────────

    async def speech_to_text(
        self,
        audio_bytes: bytes,
        filename: str = "audio.wav",
        *,
        language_code: str = "unknown",
        mode: str = "codemix",
        content_type: str = "audio/wav",
        timeout: float = 30.0,
    ) -> dict[str, Any]:
        if not self.is_configured:
            raise RuntimeError("SARVAM_API_KEY is not configured")

        form_data = {
            "model": "saaras:v4",
            "mode": mode,
            "language_code": language_code,
        }
        files = {"file": (filename, audio_bytes, content_type)}
        resp = await self._request_with_retry(
            "POST",
            f"{self._base_url}/speech-to-text",
            timeout=timeout,
            headers=self._subkey_headers(json_body=False),
            data=form_data,
            files=files,
        )
        data = resp.json()

        return {
            "transcript": (data.get("transcript") or "").strip(),
            "language_code": data.get("language_code", language_code),
            "request_id": data.get("request_id"),
            "model": "saaras:v4",
        }

    def open_dictate_stream(
        self,
        *,
        language_code: str = "auto",
        mode: str = "codemix",
        sample_rate: str = "16000",
    ):
        """Return an async context manager for Sarvam `dictate_streaming` WebSocket."""
        sdk = self._sdk()
        charge_daily_budget()
        return sdk.dictate_streaming.connect(
            language_code=normalize_dictate_language(language_code),
            mode=mode if mode in {"transcribe", "verbatim", "translit", "codemix"} else "codemix",
            encoding="linear16",
            sample_rate=sample_rate,
            endpointing="vad",
            stream_type="fast",
        )

    # ── 4. Text-to-Speech (REST + HTTP Stream + WebSocket Stream + Dict ID) ──

    async def _resolve_dict_id(self, use_pronunciation_dict: bool) -> str | None:
        if not use_pronunciation_dict:
            return None
        info = await self.ensure_pronunciation_dictionary(force_sync=False)
        return info.get("dictionary_id")

    async def text_to_speech(
        self,
        text: str,
        *,
        language_code: str = "hi-IN",
        persona: str = "witty_friend",
        pace: float = 1.05,
        use_pronunciation_dict: bool = True,
        timeout: float = 25.0,
    ) -> dict[str, Any]:
        if not self.is_configured:
            raise RuntimeError("SARVAM_API_KEY is not configured")

        trimmed = text.strip()[:2400]
        model, speaker, effective_lang, fallback_used = resolve_tts_config(language_code, persona, prefer_v4_flash=True)
        dict_id = await self._resolve_dict_id(use_pronunciation_dict)

        cache_key = hashlib.sha256(f"{model}|{speaker}|{effective_lang}|{pace}|{dict_id}|{trimmed}".encode()).hexdigest()
        cached = self._tts_cache.get(cache_key)
        if cached:
            return {**cached, "cached": True}

        sdk = self._sdk()
        charge_daily_budget()
        kwargs: dict[str, Any] = {
            "text": trimmed,
            "language_code": effective_lang,
            "model": model,
            "speaker": speaker,
        }
        if dict_id:
            kwargs["dict_id"] = dict_id
        if model == "bulbul:v3":
            kwargs["pace"] = pace

        try:
            resp = await sdk.text_to_speech.convert(**kwargs)
            audio_b64 = resp.audios[0]
            req_id = getattr(resp, "request_id", None)
        except Exception:
            # Graceful fallback to universal bulbul:v3 if a specific v4 speaker/lang combo rejects
            fb_model, fb_speaker, fb_lang, fb_used = resolve_tts_config(language_code, persona, prefer_v4_flash=False)
            fb_kwargs: dict[str, Any] = {
                "text": trimmed,
                "language_code": fb_lang,
                "model": fb_model,
                "speaker": fb_speaker,
                "pace": pace,
            }
            if dict_id:
                fb_kwargs["dict_id"] = dict_id
            resp = await sdk.text_to_speech.convert(**fb_kwargs)
            audio_b64 = resp.audios[0]
            req_id = getattr(resp, "request_id", None)
            model, speaker, effective_lang, fallback_used = fb_model, fb_speaker, fb_lang, fb_used

        result = {
            "audio_base64": audio_b64,
            "mime_type": "audio/wav",
            "model": model,
            "speaker": speaker,
            "language_code": effective_lang,
            "dictionary_id": dict_id,
            "fallback_language_used": fallback_used,
            "request_id": req_id,
            "cached": False,
        }
        self._tts_cache.set(cache_key, result)
        return result

    async def text_to_speech_stream_chunks(
        self,
        text: str,
        *,
        language_code: str = "hi-IN",
        persona: str = "witty_friend",
        use_pronunciation_dict: bool = True,
    ) -> AsyncIterator[bytes]:
        """Yield low-latency MP3 audio chunks via Sarvam `text_to_speech.convert_stream`."""
        trimmed = text.strip()[:3400]
        model, speaker, effective_lang, _ = resolve_tts_config(language_code, persona, prefer_v4_flash=True)
        dict_id = await self._resolve_dict_id(use_pronunciation_dict)
        sdk = self._sdk()
        charge_daily_budget()

        kwargs: dict[str, Any] = {
            "text": trimmed,
            "language_code": effective_lang,
            "speaker": speaker,
            "model": model,
            "output_audio_codec": "mp3",
            "output_audio_bitrate": "128k",
        }
        if dict_id:
            kwargs["dict_id"] = dict_id

        try:
            async for chunk in sdk.text_to_speech.convert_stream(**kwargs):
                if chunk:
                    yield chunk
        except Exception:
            fb_model, fb_speaker, fb_lang, _ = resolve_tts_config(language_code, persona, prefer_v4_flash=False)
            fb_kwargs: dict[str, Any] = {
                "text": trimmed,
                "language_code": fb_lang,
                "speaker": fb_speaker,
                "model": fb_model,
                "output_audio_codec": "mp3",
                "output_audio_bitrate": "128k",
            }
            if dict_id:
                fb_kwargs["dict_id"] = dict_id
            async for chunk in sdk.text_to_speech.convert_stream(**fb_kwargs):
                if chunk:
                    yield chunk

    async def text_to_speech_ws_chunks(
        self,
        text: str,
        *,
        language_code: str = "hi-IN",
        persona: str = "witty_friend",
        use_pronunciation_dict: bool = True,
    ) -> AsyncIterator[dict[str, Any]]:
        """Stream real-time TTS audio chunks over Sarvam WebSocket (`text_to_speech_streaming`)."""
        trimmed = text.strip()[:3400]
        model, speaker, effective_lang, _ = resolve_tts_config(language_code, persona, prefer_v4_flash=True)
        dict_id = await self._resolve_dict_id(use_pronunciation_dict)
        sdk = self._sdk()
        charge_daily_budget()

        async with sdk.text_to_speech_streaming.connect(model=model, send_completion_event="true") as ws:
            await ws.configure(
                target_language_code=effective_lang,
                speaker=speaker,
                output_audio_codec="mp3",
                output_audio_bitrate="128k",
                dict_id=dict_id,
            )
            await ws.convert(trimmed)
            await ws.flush()
            while True:
                msg = await ws.recv()
                msg_type = getattr(msg, "type", "")
                if msg_type == "audio" and getattr(msg, "data", None):
                    yield {
                        "type": "audio",
                        "audio_base64": msg.data.audio,
                        "mime_type": "audio/mpeg",
                        "model": model,
                        "speaker": speaker,
                        "dictionary_id": dict_id,
                    }
                elif msg_type == "event":
                    yield {"type": "complete", "model": model, "speaker": speaker, "dictionary_id": dict_id}
                    break
                elif msg_type == "error":
                    yield {"type": "error", "detail": str(getattr(msg, "data", msg))}
                    break

    # ── 5. Translation (mayura:v1 & sarvam-translate:v1) ─────────────────────

    async def translate(
        self,
        text: str,
        *,
        target_language_code: str,
        source_language_code: str = "en-IN",
        codemix: bool = True,
        timeout: float = 20.0,
    ) -> dict[str, Any]:
        if not text.strip():
            return {"translated_text": text, "model": "passthrough", "cached": False}
        if target_language_code == source_language_code:
            return {"translated_text": text, "model": "passthrough", "cached": False}
        if not self.is_configured:
            raise RuntimeError("SARVAM_API_KEY is not configured")

        use_mayura = target_language_code in MAYURA_LANGUAGES and source_language_code in MAYURA_LANGUAGES
        model = "mayura:v1" if use_mayura else "sarvam-translate:v1"
        mode = "code-mixed" if (use_mayura and codemix) else "modern-colloquial"
        cache_key = hashlib.sha256(f"{model}|{mode}|{source_language_code}|{target_language_code}|{text}".encode()).hexdigest()
        cached = self._translate_cache.get(cache_key)
        if cached:
            return {**cached, "cached": True}

        payload: dict[str, Any] = {
            "input": text[:1900],
            "source_language_code": source_language_code,
            "target_language_code": target_language_code,
            "model": model,
        }
        if use_mayura:
            payload["mode"] = mode

        resp = await self._request_with_retry(
            "POST",
            f"{self._base_url}/translate",
            timeout=timeout,
            headers=self._subkey_headers(json_body=True),
            json=payload,
        )
        data = resp.json()

        result = {
            "translated_text": data.get("translated_text", text),
            "source_language_code": data.get("source_language_code", source_language_code),
            "target_language_code": target_language_code,
            "model": model,
            "cached": False,
        }
        self._translate_cache.set(cache_key, result)
        return result

    # ── 6. Language Identification & Transliteration ─────────────────────────

    async def identify_language(self, text: str, *, timeout: float = 15.0) -> dict[str, Any]:
        if not self.is_configured:
            raise RuntimeError("SARVAM_API_KEY is not configured")
        resp = await self._request_with_retry(
            "POST",
            f"{self._base_url}/text-lid",
            timeout=timeout,
            headers=self._subkey_headers(json_body=True),
            json={"input": text[:1000]},
        )
        data = resp.json()

        # Sarvam /text-lid covers the core 11 languages; gracefully identify extended Indic scripts when null
        if not data.get("language_code"):
            if "\u09f0" in text or "\u09f1" in text:  # Unique Assamese letters ৰ / ৱ
                data["language_code"] = "as-IN"
                data["script_code"] = data.get("script_code") or "Beng"
            elif any("\u0600" <= ch <= "\u06ff" for ch in text):
                data["language_code"] = "ur-IN"
                data["script_code"] = data.get("script_code") or "Arab"
            elif any("\u1c50" <= ch <= "\u1c7f" for ch in text):
                data["language_code"] = "sat-IN"
                data["script_code"] = data.get("script_code") or "Olck"
            elif any("\uabc0" <= ch <= "\uabff" for ch in text):
                data["language_code"] = "mni-IN"
                data["script_code"] = data.get("script_code") or "Mtei"
        return data

    async def transliterate(
        self,
        text: str,
        *,
        source_language_code: str = "en-IN",
        target_language_code: str = "hi-IN",
        timeout: float = 15.0,
    ) -> dict[str, Any]:
        if not self.is_configured:
            raise RuntimeError("SARVAM_API_KEY is not configured")
        resp = await self._request_with_retry(
            "POST",
            f"{self._base_url}/transliterate",
            timeout=timeout,
            headers=self._subkey_headers(json_body=True),
            json={
                "input": text[:1000],
                "source_language_code": source_language_code,
                "target_language_code": target_language_code,
            },
        )
        return resp.json()

    # ── 7. Receipt & UPI Screenshot OCR (Sarvam Vision Document AI) ──────────

    async def extract_receipt_document(
        self,
        file_bytes: bytes,
        filename: str,
        content_type: str = "image/jpeg",
        *,
        max_poll_seconds: float = 25.0,
    ) -> dict[str, Any]:
        """Submit an image/PDF bill to Sarvam Document AI Extract and poll for structured JSON."""
        if not self.is_configured:
            raise RuntimeError("SARVAM_API_KEY is not configured")
        charge_daily_budget()

        async with httpx.AsyncClient(timeout=30.0) as client:
            create_resp = await client.post(
                f"{self._base_url}/doc-ai/v1/job/extract",
                headers=self._subkey_headers(json_body=False),
                data={"schema": json.dumps(RECEIPT_EXTRACTION_SCHEMA)},
                files={"file": (filename, file_bytes, content_type)},
            )
            create_resp.raise_for_status()
            job = create_resp.json()
            job_id = job.get("job_id") or job.get("id")
            if not job_id:
                return {"extracted": job, "model": "sarvam-vision"}

            elapsed = 0.0
            interval = 1.5
            while elapsed < max_poll_seconds:
                status_resp = await client.get(
                    f"{self._base_url}/doc-ai/v1/job/{job_id}/status",
                    headers=self._subkey_headers(json_body=False),
                )
                status_resp.raise_for_status()
                st = status_resp.json()
                state = (st.get("status") or st.get("state") or "").lower()
                if state in {"completed", "partially_completed", "succeeded"}:
                    res_resp = await client.get(
                        f"{self._base_url}/doc-ai/v1/job/{job_id}/results",
                        headers=self._subkey_headers(json_body=False),
                    )
                    res_resp.raise_for_status()
                    return {"extracted": res_resp.json(), "job_id": job_id, "model": "sarvam-vision"}
                if state in {"failed", "rejected", "error"}:
                    raise RuntimeError(f"Sarvam Document AI job failed: {st}")
                await asyncio.sleep(interval)
                elapsed += interval

        raise TimeoutError("Sarvam Document AI extraction timed out")

    # ── 8. Consent-Based Voice Cloning (`sarvamai` `voice_cloning`) ──────────

    async def create_cloned_voice(
        self,
        audio_bytes: bytes,
        filename: str,
        *,
        name: str,
        language_code: str = "hi-IN",
        gender: str = "male",
        content_type: str = "audio/wav",
    ) -> dict[str, Any]:
        """Create a consent-verified custom voice via Sarvam Voice Cloning SDK (never retried: side effects)."""
        sdk = self._sdk()
        charge_daily_budget()
        lang_short = language_code if "-" in language_code else "hi-IN"
        resp = await sdk.voice_cloning.create_voice(
            file=(filename, audio_bytes, content_type),
            name=name[:60],
            language=lang_short,
            style="conversational",
            gender=gender if gender in {"male", "female"} else "male",
            remove_background_noise=True,
        )
        return {
            "voice_id": getattr(resp, "voice_id", None) or getattr(resp, "id", None),
            "name": name,
            "language": lang_short,
            "model": "sarvam-voice-cloning",
        }

    async def speak_with_cloned_voice(
        self,
        text: str,
        *,
        voice_id: str,
        language_code: str = "hi-IN",
    ) -> dict[str, Any]:
        sdk = self._sdk()
        charge_daily_budget()
        resp = await sdk.voice_cloning.convert(
            text=text.strip()[:1200],
            voice_id=voice_id,
            language_code=language_code,
            output_audio_codec="wav",
            enable_text_normalization=True,
        )
        audio_b64 = resp.audios[0] if getattr(resp, "audios", None) else getattr(resp, "audio", "")
        return {
            "audio_base64": audio_b64,
            "mime_type": "audio/wav",
            "voice_id": voice_id,
            "model": "sarvam-voice-cloning",
        }

    async def list_cloned_voices(self) -> list[dict[str, Any]]:
        if not self.is_configured:
            return []
        sdk = self._sdk()
        resp = await sdk.voice_cloning.list_voices(limit=20)
        raw = getattr(resp, "voices", None) or []
        return [
            {
                "voice_id": getattr(v, "voice_id", None) or getattr(v, "id", ""),
                "name": getattr(v, "name", "Cloned Voice"),
                "language": getattr(v, "language", "hi-IN"),
            }
            for v in raw
        ]

    # ── 9. Document Translation Job (`sarvamai` `document_translation`) ──────

    async def create_document_translation_job(
        self,
        *,
        filename: str,
        source_language_code: str,
        target_language_code: str,
    ) -> dict[str, Any]:
        sdk = self._sdk()
        charge_daily_budget()
        src = "or-IN" if source_language_code == "od-IN" else source_language_code
        tgt = "or-IN" if target_language_code == "od-IN" else target_language_code
        resp = await sdk.document_translation.create(
            source_language_code=src,
            original_filename=filename,
            target_language_codes=[tgt],
            genre="LEGAL",
        )
        return {
            "job_id": getattr(resp, "job_id", None) or getattr(resp, "id", None),
            "source_language_code": src,
            "target_language_code": tgt,
            "model": "sarvam-document-translation",
        }


sarvam_gateway = SarvamGateway()
