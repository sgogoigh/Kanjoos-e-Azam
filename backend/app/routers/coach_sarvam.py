"""Multilingual Voice Coach ('Munim-ji'), Real-Time Dictate/TTS Streaming WebSockets,
Pronunciation Dictionary, and Direct Sarvam AI Utility routes.
"""

from __future__ import annotations

import asyncio
import base64
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse
from sarvamai.types import DictateAudioInput, DictateConfigUpdate, DictateEnd, DictateFlush, DictateStreamingVocabularyEntry
from sqlalchemy.orm import Session

from app.auth.security import decode_ws_ticket, get_current_user
from app.database import get_db
from app.engines.coach import run_voice_coach_turn
from app.models import Expense, GoalJar, UdhaarSplit, User
from app.ratelimit import (
    MAX_AUDIO_UPLOAD_BYTES,
    WS_CLOSE_RATE_LIMITED,
    WS_CLOSE_TOO_BIG,
    WS_CLOSE_UNAUTHORIZED,
    WSAudioBudget,
    check_sarvam_quota,
    read_upload_capped,
    sarvam_user_quota,
)
from app.sarvam.client import SarvamBudgetExceeded, daily_budget_exhausted, sarvam_gateway
from app.sarvam.languages import PERSONA_SPEAKER_CONFIG, SUPPORTED_LANGUAGES
from app.schemas import CoachChatRequest, TranslateRequest, TTSRequest

router = APIRouter(prefix="/api", tags=["coach-sarvam"])


async def accept_ws_with_ticket(websocket: WebSocket, ticket: str | None) -> str | None:
    """Accept, then authenticate a WebSocket via a 60 s ticket (POST /api/auth/ws-ticket).

    Closes with 4401 (missing/invalid ticket) or 4429 (per-user rate limit) and returns None.
    """
    await websocket.accept()
    user_id = decode_ws_ticket(ticket)
    if not user_id:
        await websocket.close(code=WS_CLOSE_UNAUTHORIZED, reason="Missing or invalid WebSocket ticket")
        return None
    if check_sarvam_quota(user_id) is not None:
        await websocket.close(code=WS_CLOSE_RATE_LIMITED, reason="Rate limit exceeded")
        return None
    return user_id


@router.get("/sarvam/languages")
def get_supported_languages():
    return {"languages": SUPPORTED_LANGUAGES, "total": len(SUPPORTED_LANGUAGES)}


@router.get("/sarvam/personas")
def get_personas():
    return {
        "personas": [
            {
                "id": pid,
                "label": cfg["label"],
                "tagline": cfg["tagline"],
                "sample_en": cfg["sample_en"],
                "sample_hi": cfg["sample_hi"],
                "samples": cfg.get("samples", {}),
            }
            for pid, cfg in PERSONA_SPEAKER_CONFIG.items()
        ]
    }


@router.get("/sarvam/pronunciation-dictionary")
async def get_pronunciation_dictionary(user: User = Depends(sarvam_user_quota)):
    return await sarvam_gateway.get_pronunciation_dictionary_info()


@router.post("/sarvam/pronunciation-dictionary/sync")
async def sync_pronunciation_dictionary(user: User = Depends(sarvam_user_quota)):
    return await sarvam_gateway.ensure_pronunciation_dictionary(force_sync=True)


@router.post("/sarvam/tts")
async def synthesize_speech(body: TTSRequest, user: User = Depends(sarvam_user_quota)):
    if not sarvam_gateway.is_configured:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY not configured")
    try:
        return await sarvam_gateway.text_to_speech(
            body.text, language_code=body.language_code, persona=body.persona
        )
    except SarvamBudgetExceeded as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam Bulbul TTS failed: {exc}") from exc


@router.post("/sarvam/tts/stream")
async def synthesize_speech_stream(body: TTSRequest, user: User = Depends(sarvam_user_quota)):
    """Stream low-latency MP3 audio chunks via Sarvam `bulbul:v4-flash` / `bulbul:v3` + Pronunciation Dictionary."""
    if not sarvam_gateway.is_configured:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY not configured")
    if daily_budget_exhausted():
        raise HTTPException(status_code=429, detail="Daily Sarvam call cap reached; try again tomorrow (IST).")

    async def _gen():
        async for chunk in sarvam_gateway.text_to_speech_stream_chunks(
            body.text, language_code=body.language_code, persona=body.persona
        ):
            yield chunk

    return StreamingResponse(_gen(), media_type="audio/mpeg")


@router.websocket("/sarvam/ws/tts")
async def websocket_tts_stream(websocket: WebSocket, ticket: str | None = Query(default=None)):
    """Real-time WebSocket TTS proxy backed by Sarvam `text_to_speech_streaming` + Pronunciation Dictionary."""
    if not await accept_ws_with_ticket(websocket, ticket):
        return
    if not sarvam_gateway.is_configured:
        await websocket.send_json({"type": "error", "detail": "SARVAM_API_KEY not configured"})
        await websocket.close()
        return

    try:
        while True:
            payload = await websocket.receive_json()
            text = str(payload.get("text") or "").strip()
            if not text:
                continue
            lang = str(payload.get("language_code") or "hi-IN")
            persona = str(payload.get("persona") or "witty_friend")
            async for event in sarvam_gateway.text_to_speech_ws_chunks(
                text, language_code=lang, persona=persona
            ):
                await websocket.send_json(event)
    except WebSocketDisconnect:
        return
    except Exception as exc:
        try:
            await websocket.send_json({"type": "error", "detail": str(exc)})
            await websocket.close()
        except Exception:
            pass


@router.websocket("/sarvam/ws/dictate")
async def websocket_dictate_stream(
    websocket: WebSocket,
    language_code: str = Query(default="auto"),
    mode: str = Query(default="codemix"),
    ticket: str | None = Query(default=None),
):
    """Real-time WebSocket dictation proxy backed by Sarvam `dictate_streaming`.

    Client protocol:
    - Send raw binary PCM16 (16 kHz mono) audio frames, OR JSON:
      `{"type": "audio", "audio": "<base64 pcm16>"}` | `{"type": "flush"}` | `{"type": "end"}`
    Server emits JSON events:
    - `{"event": "ready"}`
    - `{"event": "transcript.partial", "text": "..."}`
    - `{"event": "transcript.final", "text": "..."}`
    - `{"event": "dictation.final", "text": "..."}`
    - `{"event": "output.final", "text": "..."}`

    Auth: `?ticket=` from POST /api/auth/ws-ticket (close 4401 otherwise). A session is closed with
    1009 after 10 MiB of audio or 300 s.
    """
    if not await accept_ws_with_ticket(websocket, ticket):
        return
    audio_budget = WSAudioBudget()
    if not sarvam_gateway.is_configured:
        await websocket.send_json({"event": "error", "detail": "SARVAM_API_KEY not configured"})
        await websocket.close()
        return

    try:
        async with sarvam_gateway.open_dictate_stream(language_code=language_code, mode=mode) as sarvam_ws:
            # Wait for session.begin and push domain vocabulary for Indian delivery/transit names
            try:
                begin_msg = await asyncio.wait_for(sarvam_ws.recv(), timeout=5.0)
                if getattr(begin_msg, "event", "") == "session.begin":
                    await sarvam_ws.update_config(
                        DictateConfigUpdate(
                            vocabulary=[
                                DictateStreamingVocabularyEntry(word="Blinkit", sounds_like=["blink it", "blinket"]),
                                DictateStreamingVocabularyEntry(word="Zepto", sounds_like=["zep to", "zepto"]),
                                DictateStreamingVocabularyEntry(word="Zomato", sounds_like=["zomato"]),
                                DictateStreamingVocabularyEntry(word="Swiggy", sounds_like=["swiggy"]),
                                DictateStreamingVocabularyEntry(word="Instamart", sounds_like=["insta mart"]),
                                DictateStreamingVocabularyEntry(word="Rapido", sounds_like=["rapido"]),
                                DictateStreamingVocabularyEntry(word="Indiranagar", sounds_like=["indira nagar"]),
                                DictateStreamingVocabularyEntry(word="Koramangala", sounds_like=["kora mangala"]),
                                DictateStreamingVocabularyEntry(word="Majestic", sounds_like=["majestic"]),
                                DictateStreamingVocabularyEntry(word="Hauz Khas", sounds_like=["hauz khas"]),
                                DictateStreamingVocabularyEntry(word="Ameerpet", sounds_like=["ameer pet"]),
                                DictateStreamingVocabularyEntry(word="Udhaar", sounds_like=["udhar"]),
                                DictateStreamingVocabularyEntry(word="Kanjoos-e-Azam", sounds_like=["kanjoos e azam"]),
                            ],
                            context="Indian personal expense logging with rupee amounts, delivery apps, and metro stations.",
                        )
                    )
            except Exception:
                pass
            await websocket.send_json({"event": "ready", "language_code": language_code, "mode": mode})

            async def _recv_from_sarvam():
                while True:
                    msg = await sarvam_ws.recv()
                    ev = getattr(msg, "event", "unknown")
                    text = getattr(msg, "text", None)
                    payload = {"event": ev}
                    if text is not None:
                        payload["text"] = text
                    if hasattr(msg, "language_code") and getattr(msg, "language_code"):
                        payload["language_code"] = getattr(msg, "language_code")
                    await websocket.send_json(payload)
                    if ev in {"output.final", "session.end", "error"}:
                        break

            async def _send_to_sarvam():
                while True:
                    msg = await websocket.receive()
                    if msg.get("type") == "websocket.disconnect":
                        await sarvam_ws.end(DictateEnd())
                        break
                    if msg.get("bytes") is not None:
                        if not audio_budget.add(len(msg["bytes"])):
                            await sarvam_ws.end(DictateEnd())
                            await websocket.close(code=WS_CLOSE_TOO_BIG, reason="Audio session limit reached")
                            break
                        b64 = base64.b64encode(msg["bytes"]).decode("ascii")
                        await sarvam_ws.send_audio(DictateAudioInput(audio=b64))
                    elif msg.get("text") is not None:
                        import json

                        data = json.loads(msg["text"])
                        t = data.get("type")
                        if t == "audio" and data.get("audio"):
                            if not audio_budget.add(len(data["audio"]) * 3 // 4):
                                await sarvam_ws.end(DictateEnd())
                                await websocket.close(code=WS_CLOSE_TOO_BIG, reason="Audio session limit reached")
                                break
                            await sarvam_ws.send_audio(DictateAudioInput(audio=data["audio"]))
                        elif t == "flush":
                            await sarvam_ws.flush(DictateFlush())
                        elif t == "end":
                            await sarvam_ws.end(DictateEnd())
                            break

            recv_task = asyncio.create_task(_recv_from_sarvam())
            send_task = asyncio.create_task(_send_to_sarvam())
            done, pending = await asyncio.wait({recv_task, send_task}, return_when=asyncio.FIRST_COMPLETED)
            # If client ended cleanly, give Sarvam up to 4s to deliver final output.final
            if send_task in done and recv_task in pending:
                try:
                    await asyncio.wait_for(recv_task, timeout=4.0)
                except asyncio.TimeoutError:
                    recv_task.cancel()
            else:
                for p in pending:
                    p.cancel()
    except WebSocketDisconnect:
        return
    except Exception as exc:
        try:
            await websocket.send_json({"event": "error", "detail": str(exc)})
        except Exception:
            pass
    finally:
        try:
            await websocket.close()
        except Exception:
            pass


@router.post("/sarvam/translate")
async def translate_text(body: TranslateRequest, user: User = Depends(sarvam_user_quota)):
    if not sarvam_gateway.is_configured:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY not configured")
    try:
        return await sarvam_gateway.translate(
            body.text,
            target_language_code=body.target_language_code,
            source_language_code=body.source_language_code,
            codemix=body.codemix,
        )
    except SarvamBudgetExceeded as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam translation failed: {exc}") from exc


@router.post("/coach/chat")
async def coach_chat(
    body: CoachChatRequest,
    user: User = Depends(sarvam_user_quota),
    db: Session = Depends(get_db),
):
    expenses = db.query(Expense).filter(Expense.user_id == user.id).all()
    jars = db.query(GoalJar).filter(GoalJar.user_id == user.id).all()
    udhaar = db.query(UdhaarSplit).filter(UdhaarSplit.user_id == user.id).all()
    return await run_voice_coach_turn(
        user=user,
        message=body.message,
        expenses=expenses,
        goal_jars=jars,
        udhaar_splits=udhaar,
        language_code=body.language_code,
        include_audio=body.include_audio,
    )


@router.post("/coach/voice")
async def coach_voice(
    file: UploadFile = File(...),
    language_code: str | None = Form(default=None),
    user: User = Depends(sarvam_user_quota),
    db: Session = Depends(get_db),
):
    audio_bytes = await read_upload_capped(file, MAX_AUDIO_UPLOAD_BYTES, "Audio upload")
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio upload")
    lang = language_code or user.preferred_language or "hi-IN"
    mode = "codemix" if user.speech_style == "codemix" else "transcribe"
    try:
        stt = await sarvam_gateway.speech_to_text(
            audio_bytes,
            filename=file.filename or "coach.webm",
            language_code=lang,
            mode=mode,
            content_type=file.content_type or "audio/webm",
        )
    except SarvamBudgetExceeded as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam Saaras STT failed: {exc}") from exc

    expenses = db.query(Expense).filter(Expense.user_id == user.id).all()
    jars = db.query(GoalJar).filter(GoalJar.user_id == user.id).all()
    udhaar = db.query(UdhaarSplit).filter(UdhaarSplit.user_id == user.id).all()
    turn = await run_voice_coach_turn(
        user=user,
        message=stt["transcript"],
        expenses=expenses,
        goal_jars=jars,
        udhaar_splits=udhaar,
        language_code=stt["language_code"] or lang,
        include_audio=True,
    )
    return {"transcript": stt["transcript"], "stt_model": stt["model"], **turn}


@router.get("/coach/briefing")
async def morning_briefing(
    include_audio: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    expenses = db.query(Expense).filter(Expense.user_id == user.id).all()
    jars = db.query(GoalJar).filter(GoalJar.user_id == user.id).all()
    udhaar = db.query(UdhaarSplit).filter(UdhaarSplit.user_id == user.id).all()
    return await run_voice_coach_turn(
        user=user,
        message="Give me my crisp 15-second morning money briefing with today's Safe-to-Spend limit and one smart money-saving tip.",
        expenses=expenses,
        goal_jars=jars,
        udhaar_splits=udhaar,
        include_audio=include_audio,
    )
