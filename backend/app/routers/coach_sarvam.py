"""Multilingual Voice Coach ('Munim-ji') & Direct Sarvam AI Utility routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.auth.security import get_current_user
from app.database import get_db
from app.engines.coach import run_voice_coach_turn
from app.models import Expense, GoalJar, UdhaarSplit, User
from app.sarvam.client import sarvam_gateway
from app.sarvam.languages import PERSONA_SPEAKER_CONFIG, SUPPORTED_LANGUAGES
from app.schemas import CoachChatRequest, TranslateRequest, TTSRequest

router = APIRouter(prefix="/api", tags=["coach-sarvam"])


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
            }
            for pid, cfg in PERSONA_SPEAKER_CONFIG.items()
        ]
    }


@router.post("/sarvam/tts")
async def synthesize_speech(body: TTSRequest):
    if not sarvam_gateway.is_configured:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY not configured")
    try:
        return await sarvam_gateway.text_to_speech(
            body.text, language_code=body.language_code, persona=body.persona
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam Bulbul TTS failed: {exc}") from exc


@router.post("/sarvam/translate")
async def translate_text(body: TranslateRequest):
    if not sarvam_gateway.is_configured:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY not configured")
    try:
        return await sarvam_gateway.translate(
            body.text,
            target_language_code=body.target_language_code,
            source_language_code=body.source_language_code,
            codemix=body.codemix,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam translation failed: {exc}") from exc


@router.post("/coach/chat")
async def coach_chat(
    body: CoachChatRequest,
    user: User = Depends(get_current_user),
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
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    audio_bytes = await file.read()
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
