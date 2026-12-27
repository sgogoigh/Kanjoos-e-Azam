"""Dynamic City Detection & 4-Metro / Public Transit Trade-Off routes."""

from __future__ import annotations

from collections import Counter
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.security import get_current_user
from app.data.metro_networks import CITY_CENTERS, METRO_NETWORKS
from app.database import get_db
from app.engines.transit import analyze_commute_tradeoff, detect_city_dynamic
from app.models import CommuteLog, User
from app.sarvam.client import sarvam_gateway
from app.sarvam.languages import LANGUAGE_MAP, PERSONA_SPEAKER_CONFIG
from app.schemas import CityDetectRequest, CommuteQueryRequest

router = APIRouter(prefix="/api/transit", tags=["transit"])


@router.get("/cities")
def list_supported_cities():
    out = []
    for name, info in CITY_CENTERS.items():
        net = METRO_NETWORKS.get(name)
        sample_places = []
        if net:
            sample_places = [s["name"] for s in list(net["stations"].values())[:10]] + [lm.title() for lm in net.get("landmarks", {})]
        out.append(
            {
                "name": name,
                "has_metro": info["has_metro"],
                "metro_name": info["metro_name"],
                "bus_name": info["bus_name"],
                "lines": list(net["lines"].keys()) if net else [],
                "sample_places": sample_places,
            }
        )
    return {"cities": out}


@router.post("/detect-city")
def detect_city(body: CityDetectRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    detected = detect_city_dynamic(
        lat=body.lat,
        lng=body.lng,
        query_hint=body.query_hint,
        fallback_city=user.city,
    )
    if body.lat is not None and body.lng is not None:
        user.detected_lat = body.lat
        user.detected_lng = body.lng
        if detected["city"] != "Other Indian City":
            user.city = detected["city"]
        db.commit()
    return detected


@router.post("/analyze")
async def analyze_route(
    body: CommuteQueryRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    analysis = analyze_commute_tradeoff(
        origin=body.origin,
        destination=body.destination,
        city=body.city,
        lat=body.lat if body.lat is not None else user.detected_lat,
        lng=body.lng if body.lng is not None else user.detected_lng,
        actual_auto_fare=body.actual_auto_fare,
        prefer_public_transit=user.prefer_public_transit,
        transit_preference=user.transit_preference,
        max_extra_transit_mins=user.max_extra_transit_mins,
        min_transit_savings_inr=user.min_transit_savings_inr,
        time_value_per_hour=user.time_value_per_hour,
        user_default_city=user.city,
    )

    # Check repeat route count for this user
    past_logs = db.query(CommuteLog).filter(CommuteLog.user_id == user.id).all()
    repeat_count = sum(
        1
        for log in past_logs
        if log.origin.lower() == str(analysis.get("origin", "")).lower()
        and log.destination.lower() == str(analysis.get("destination", "")).lower()
    )
    analysis["repeat_trips_logged"] = repeat_count

    if body.generate_voice_advice and sarvam_gateway.is_configured and analysis.get("public_transit_available"):
        lang_info = LANGUAGE_MAP.get(user.preferred_language, LANGUAGE_MAP["hi-IN"])
        persona_cfg = PERSONA_SPEAKER_CONFIG.get(user.persona, PERSONA_SPEAKER_CONFIG["witty_friend"])
        style_desc = lang_info["codemix_label"] if user.speech_style == "codemix" else lang_info["name"]
        try:
            res = await sarvam_gateway.chat_conversational(
                [
                    {
                        "role": "system",
                        "content": f"{persona_cfg['system_tone']} Summarize this commute trade-off in 1-2 short sentences in {style_desc}.",
                    },
                    {"role": "user", "content": analysis["headline"]},
                ],
                max_tokens=160,
            )
            advice_text = res["content"] or analysis["headline"]
            tts = await sarvam_gateway.text_to_speech(advice_text, language_code=user.preferred_language, persona=user.persona)
            analysis["localized_advice"] = advice_text
            analysis["audio"] = tts
        except Exception:
            pass

    return analysis


@router.get("/habit-leaks")
def commute_habit_leaks(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    logs = db.query(CommuteLog).filter(CommuteLog.user_id == user.id, CommuteLog.verdict == "transit_wins").all()
    pair_counts = Counter((l.origin, l.destination, l.recommended_mode) for l in logs)
    leaks = []
    for (orig, dest, rec_mode), cnt in pair_counts.most_common(5):
        matching = [l for l in logs if l.origin == orig and l.destination == dest]
        total_pot = round(sum(l.potential_savings_inr for l in matching), 2)
        leaks.append(
            {
                "origin": orig,
                "destination": dest,
                "recommended_mode": rec_mode,
                "trips_logged": cnt,
                "savings_missed_inr": total_pot,
                "projected_monthly_savings_3x_week": round((total_pot / max(1, cnt)) * 12, 0),
            }
        )
    return {"leaks": leaks}
