"""Expenses, Multi-Modal Capture (Voice/Receipt/SMS), Segregation, Splitting, Goals & Udhaar routes."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.auth.security import get_current_user
from app.database import get_db
from app.engines.budget import compute_daily_budget
from app.engines.chillar import compute_chillar_roundup
from app.engines.impulse import analyze_impulse_and_fees, generate_persona_nudge_message
from app.engines.parser import (
    classify_line_item_tier,
    infer_category_and_tier,
    parse_expenses_with_sarvam,
)
from app.engines.transit import analyze_commute_tradeoff
from app.ratelimit import MAX_AUDIO_UPLOAD_BYTES, MAX_RECEIPT_UPLOAD_BYTES, read_upload_capped, sarvam_user_quota
from app.models import (
    BulkGroceryItem,
    CommuteLog,
    Expense,
    ExpenseLineItem,
    GoalJar,
    Nudge,
    RecurringBill,
    UdhaarSplit,
    User,
)
from app.sarvam.client import SarvamBudgetExceeded, sarvam_gateway
from app.schemas import (
    BulkItemCreate,
    ClaimSavingsRequest,
    ExpenseCreate,
    ExpenseCreateResponse,
    ExpenseOut,
    ExpenseShiftUpdate,
    GoalJarCreate,
    GoalJarOut,
    LineItemIn,
    LineItemSplitUpdate,
    NudgeOut,
    RecurringBillCreate,
    TextParseRequest,
    TextParseResponse,
    UdhaarOut,
)

router = APIRouter(prefix="/api", tags=["expenses"])


def _serialize_nudge(n: Nudge) -> NudgeOut:
    meta = {}
    if n.metadata_json:
        try:
            meta = json.loads(n.metadata_json)
        except Exception:
            meta = {}
    return NudgeOut(
        id=n.id,
        expense_id=n.expense_id,
        nudge_type=n.nudge_type,
        title=n.title,
        message=n.message,
        message_localized=n.message_localized,
        potential_savings_inr=n.potential_savings_inr,
        status=n.status,
        metadata=meta,
        created_at=n.created_at,
    )


async def _create_expense_pipeline(
    *,
    db: Session,
    user: User,
    body: ExpenseCreate,
    sms_fp: str | None = None,
    use_sarvam: bool = True,
    external_id: str | None = None,
) -> ExpenseCreateResponse:
    occurred = body.occurred_at or datetime.now(timezone.utc)
    share = body.user_share_amount if body.user_share_amount is not None else body.amount
    if share > body.amount:
        share = body.amount

    # 1. Calibrated classification via Sarvam Prism (~200ms) when available
    prism_result = None
    inferred_cat, inferred_tier = infer_category_and_tier(body.merchant, body.description, body.line_items)
    if use_sarvam and sarvam_gateway.is_configured:
        state_desc = (
            f"Merchant: {body.merchant}. Amount: Rs {int(body.amount)}. "
            f"Description: {body.description}. Fees: Rs {int(body.convenience_fee_total)}. "
            f"Items: {', '.join(li.item_name for li in body.line_items[:8])}. "
            f"Time UTC: {occurred.strftime('%H:%M')}."
        )
        try:
            prism_result = await sarvam_gateway.prism_classify_expense(state_desc)
        except Exception:
            prism_result = None

    final_category = body.category or (prism_result["category"] if prism_result else inferred_cat)
    final_tier = body.intent_tier or (prism_result["intent_tier"] if prism_result else inferred_tier)
    prism_conf = prism_result["tier_confidence"] if prism_result else 0.0

    expense = Expense(
        user_id=user.id,
        merchant=body.merchant,
        description=body.description,
        amount=round(body.amount, 2),
        user_share_amount=round(share, 2),
        category=final_category,
        intent_tier=final_tier,
        prism_confidence=round(prism_conf, 3),
        source_modality=body.source_modality,
        raw_input=body.raw_input,
        convenience_fee_total=round(body.convenience_fee_total, 2),
        is_split=bool(body.is_split or body.udhaar_friends),
        triage_status="pending",
        sms_fingerprint=sms_fp,
        occurred_at=occurred,
        external_id=external_id,
    )
    for li in body.line_items:
        expense.line_items.append(
            ExpenseLineItem(
                item_name=li.item_name,
                quantity=li.quantity,
                price=round(li.price, 2),
                item_tier=li.item_tier,
            )
        )
    db.add(expense)
    db.flush()

    for uf in body.udhaar_friends:
        db.add(UdhaarSplit(user_id=user.id, expense_id=expense.id, friend_name=uf.friend_name, amount_owed=round(uf.amount_owed, 2)))

    # 2. Run Quick-Commerce Impulse Shield & Convenience Tax analysis
    impulse_info = analyze_impulse_and_fees(expense, prism_result=prism_result)
    expense.impulse_score = impulse_info["impulse_score"]
    if impulse_info["health_exempt"]:
        expense.category = "health"
        expense.intent_tier = "need"

    # 3. Award Kanjoos XP + Chillar Auto-Sweep round-up into first Goal Jar
    user.kanjoos_xp += 5
    if user.chillar_enabled:
        chillar = compute_chillar_roundup(expense.user_share_amount, int(user.chillar_round_to or 10))
        if chillar > 0:
            user.chillar_total_swept = round(float(user.chillar_total_swept or 0) + chillar, 2)
            jar = db.query(GoalJar).filter(GoalJar.user_id == user.id).first()
            if jar:
                jar.current_saved = round(jar.current_saved + chillar, 2)
    db.flush()

    all_expenses = db.query(Expense).filter(Expense.user_id == user.id).all()
    daily_budget = compute_daily_budget(user, all_expenses)

    # 4. Run Dynamic Commute Trade-Off if commute context was provided
    commute_analysis = None
    created_nudge: Nudge | None = None
    if body.commute and body.commute.mode_taken.lower() in {"auto", "cab", "uber", "ola", "rapido"}:
        commute_analysis = analyze_commute_tradeoff(
            origin=body.commute.origin,
            destination=body.commute.destination,
            city=body.commute.city,
            lat=user.detected_lat,
            lng=user.detected_lng,
            actual_auto_fare=expense.user_share_amount,
            prefer_public_transit=user.prefer_public_transit,
            transit_preference=user.transit_preference,
            max_extra_transit_mins=user.max_extra_transit_mins,
            min_transit_savings_inr=user.min_transit_savings_inr,
            time_value_per_hour=user.time_value_per_hour,
            user_default_city=user.city,
        )
        if commute_analysis.get("public_transit_available"):
            t_opt = commute_analysis["transit_option"]
            db.add(
                CommuteLog(
                    expense_id=expense.id,
                    user_id=user.id,
                    city=commute_analysis["city"],
                    origin=commute_analysis["origin"],
                    destination=commute_analysis["destination"],
                    mode_taken=body.commute.mode_taken,
                    actual_fare=expense.user_share_amount,
                    actual_duration_mins=commute_analysis["auto_option"]["duration_mins"],
                    recommended_mode=t_opt["mode"],
                    recommended_fare=t_opt["fare_inr"],
                    recommended_duration_mins=t_opt["duration_mins"],
                    potential_savings_inr=commute_analysis["money_saved_inr"],
                    verdict=commute_analysis["verdict"],
                )
            )
            if commute_analysis["verdict"] == "transit_wins" and commute_analysis["money_saved_inr"] >= 30:
                created_nudge = Nudge(
                    user_id=user.id,
                    expense_id=expense.id,
                    nudge_type="commute_metro",
                    title=f"Save ₹{int(commute_analysis['money_saved_inr'])} via {t_opt['mode']}",
                    message=commute_analysis["headline"],
                    message_localized=commute_analysis["headline"],
                    potential_savings_inr=commute_analysis["money_saved_inr"],
                    metadata_json=json.dumps(commute_analysis),
                )
                db.add(created_nudge)

    # 5. Otherwise fire subtle Quick-Commerce Impulse Nudge ("Was that really necessary?")
    if created_nudge is None and impulse_info["should_nudge"]:
        msg_en, msg_loc = await generate_persona_nudge_message(
            user, expense, impulse_info, daily_budget["left_today"], use_sarvam=use_sarvam
        )
        created_nudge = Nudge(
            user_id=user.id,
            expense_id=expense.id,
            nudge_type="quick_comm_impulse",
            title=f"{expense.merchant} — Was that really necessary?",
            message=msg_en,
            message_localized=msg_loc,
            potential_savings_inr=impulse_info.get("potential_savings_inr", 0.0),
            metadata_json=json.dumps(impulse_info),
        )
        db.add(created_nudge)

    db.commit()
    db.refresh(expense)
    if created_nudge:
        db.refresh(created_nudge)

    return ExpenseCreateResponse(
        expense=ExpenseOut.model_validate(expense),
        nudge=_serialize_nudge(created_nudge) if created_nudge else None,
        commute_analysis=commute_analysis,
        impulse_analysis=impulse_info,
        daily_budget=daily_budget,
    )


@router.get("/dashboard/summary")
def dashboard_summary(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    expenses = db.query(Expense).filter(Expense.user_id == user.id).order_by(Expense.occurred_at.desc()).all()
    budget = compute_daily_budget(user, expenses)
    jars = db.query(GoalJar).filter(GoalJar.user_id == user.id).all()
    nudges = db.query(Nudge).filter(Nudge.user_id == user.id, Nudge.status == "pending").order_by(Nudge.created_at.desc()).limit(10).all()
    udhaar = db.query(UdhaarSplit).filter(UdhaarSplit.user_id == user.id, UdhaarSplit.status == "pending").all()
    bulk = db.query(BulkGroceryItem).filter(BulkGroceryItem.user_id == user.id, BulkGroceryItem.purchased.is_(False)).all()
    pending_triage = [e for e in expenses if e.triage_status == "pending"][:12]

    jar_outs = []
    for j in jars:
        pct = min(100.0, round((j.current_saved / j.target_amount) * 100, 1)) if j.target_amount > 0 else 0.0
        jar_outs.append(GoalJarOut(id=j.id, title=j.title, icon=j.icon, target_amount=j.target_amount, current_saved=j.current_saved, progress_pct=pct, target_date=j.target_date))

    return {
        "budget": budget,
        "streak_days": user.streak_days,
        "total_claimed_savings": round(user.total_claimed_savings, 2),
        "pending_udhaar_total": round(sum(u.amount_owed for u in udhaar), 2),
        "pending_triage_count": len(pending_triage),
        "recent_expenses": [ExpenseOut.model_validate(e) for e in expenses[:15]],
        "pending_nudges": [_serialize_nudge(n) for n in nudges],
        "goal_jars": jar_outs,
        "bulk_grocery_count": len(bulk),
    }


@router.get("/expenses", response_model=list[ExpenseOut])
def list_expenses(
    category: str | None = Query(default=None),
    intent_tier: str | None = Query(default=None),
    triage_status: str | None = Query(default=None),
    limit: int = Query(default=60, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Expense).filter(Expense.user_id == user.id)
    if category:
        q = q.filter(Expense.category == category)
    if intent_tier:
        q = q.filter(Expense.intent_tier == intent_tier)
    if triage_status:
        q = q.filter(Expense.triage_status == triage_status)
    rows = q.order_by(Expense.occurred_at.desc()).limit(limit).all()
    return [ExpenseOut.model_validate(r) for r in rows]


@router.post("/expenses", response_model=ExpenseCreateResponse)
async def create_expense(
    body: ExpenseCreate,
    use_sarvam: bool = Query(default=True),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await _create_expense_pipeline(db=db, user=user, body=body, use_sarvam=use_sarvam)


@router.patch("/expenses/{expense_id}/shift", response_model=ExpenseOut)
def shift_expense_bucket(
    expense_id: str,
    body: ExpenseShiftUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    exp = db.query(Expense).filter(Expense.id == expense_id, Expense.user_id == user.id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    if body.category is not None:
        exp.category = body.category
    if body.intent_tier is not None:
        exp.intent_tier = body.intent_tier
    if body.triage_status is not None:
        exp.triage_status = body.triage_status
        if body.triage_status == "regret" and body.intent_tier is None:
            exp.intent_tier = "impulse"
        user.kanjoos_xp += 10
    db.commit()
    db.refresh(exp)
    return ExpenseOut.model_validate(exp)


@router.put("/expenses/{expense_id}/split-items", response_model=ExpenseOut)
def split_expense_line_items(
    expense_id: str,
    body: LineItemSplitUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Split a mixed bill (e.g. Zepto/Blinkit) across Need / Want / Impulse / Fee buckets."""
    exp = db.query(Expense).filter(Expense.id == expense_id, Expense.user_id == user.id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    exp.line_items.clear()
    fee_sum = 0.0
    for li in body.line_items:
        if li.item_tier == "fee":
            fee_sum += li.price
        exp.line_items.append(
            ExpenseLineItem(item_name=li.item_name, quantity=li.quantity, price=round(li.price, 2), item_tier=li.item_tier)
        )
    if fee_sum > 0:
        exp.convenience_fee_total = round(fee_sum, 2)
    # Recompute dominant intent tier
    impulse_sum = sum(li.price for li in body.line_items if li.item_tier == "impulse")
    need_sum = sum(li.price for li in body.line_items if li.item_tier == "need")
    want_sum = sum(li.price for li in body.line_items if li.item_tier == "want")
    if impulse_sum >= need_sum and impulse_sum >= want_sum and impulse_sum > 0:
        exp.intent_tier = "impulse"
    elif need_sum >= want_sum and need_sum > 0:
        exp.intent_tier = "need"
    else:
        exp.intent_tier = "want"
    exp.triage_status = "reviewed"
    user.kanjoos_xp += 10
    db.commit()
    db.refresh(exp)
    return ExpenseOut.model_validate(exp)


@router.delete("/expenses/{expense_id}")
def delete_expense(expense_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    exp = db.query(Expense).filter(Expense.id == expense_id, Expense.user_id == user.id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    db.delete(exp)
    db.commit()
    return {"deleted": True, "id": expense_id}


@router.post("/expenses/parse-text", response_model=TextParseResponse)
async def parse_text_expenses(
    body: TextParseRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    candidates, redacted, model_used = await parse_expenses_with_sarvam(
        body.text, city=user.city, source_modality=body.source_modality, use_sarvam=body.use_sarvam
    )
    detected_lang = user.preferred_language
    if body.use_sarvam and sarvam_gateway.is_configured and body.source_modality != "sms":
        try:
            lid = await sarvam_gateway.identify_language(redacted)
            detected_lang = lid.get("language_code") or detected_lang
        except Exception:
            pass

    saved: list[ExpenseCreateResponse] = []
    dups = 0
    if body.auto_save:
        for index, cand in enumerate(candidates):
            request_ext_id = f"cr:{body.client_request_id}:{index}" if body.client_request_id else None
            if request_ext_id:
                already = db.query(Expense).filter(Expense.user_id == user.id, Expense.external_id == request_ext_id).first()
                if already:
                    dups += 1
                    continue
            if cand.sms_fingerprint:
                exists = db.query(Expense).filter(Expense.user_id == user.id, Expense.sms_fingerprint == cand.sms_fingerprint).first()
                if exists:
                    dups += 1
                    continue
            created = await _create_expense_pipeline(
                db=db,
                user=user,
                body=ExpenseCreate(
                    merchant=cand.merchant,
                    description=cand.description,
                    amount=cand.amount,
                    user_share_amount=cand.user_share_amount,
                    category=cand.category,
                    intent_tier=cand.intent_tier,
                    source_modality=body.source_modality,
                    raw_input=redacted,
                    convenience_fee_total=cand.convenience_fee_total,
                    is_split=cand.is_split,
                    line_items=cand.line_items,
                    udhaar_friends=cand.udhaar_friends,
                    commute=cand.commute,
                ),
                sms_fp=cand.sms_fingerprint,
                use_sarvam=body.use_sarvam,
                external_id=request_ext_id,
            )
            saved.append(created)

    return TextParseResponse(
        raw_input=body.text,
        redacted_input=redacted,
        detected_language=detected_lang,
        candidates=candidates,
        saved_expenses=saved,
        duplicates_skipped=dups,
        sarvam_model_used=model_used,
    )


@router.post("/expenses/parse-voice")
async def parse_voice_expenses(
    file: UploadFile = File(...),
    language_code: str | None = Form(default=None),
    auto_save: bool = Form(default=False),
    user: User = Depends(sarvam_user_quota),
    db: Session = Depends(get_db),
):
    audio_bytes = await read_upload_capped(file, MAX_AUDIO_UPLOAD_BYTES, "Audio recording")
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio recording")
    lang = language_code or user.preferred_language or "unknown"
    mode = "codemix" if user.speech_style == "codemix" else "transcribe"
    try:
        stt = await sarvam_gateway.speech_to_text(
            audio_bytes,
            filename=file.filename or "recording.webm",
            language_code=lang,
            mode=mode,
            content_type=file.content_type or "audio/webm",
        )
    except SarvamBudgetExceeded as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam Saaras STT failed: {exc}") from exc

    transcript = stt["transcript"]
    if not transcript:
        raise HTTPException(status_code=422, detail="Could not hear any speech clearly. Please try again.")

    parsed_resp = await parse_text_expenses(
        TextParseRequest(text=transcript, source_modality="voice", auto_save=auto_save, use_sarvam=True),
        user=user,
        db=db,
    )
    return {
        "transcript": transcript,
        "stt_model": stt["model"],
        "detected_language": stt["language_code"],
        "parse_result": parsed_resp.model_dump(),
    }


@router.post("/expenses/scan-receipt")
async def scan_receipt(
    file: UploadFile = File(...),
    auto_save: bool = Form(default=False),
    user: User = Depends(sarvam_user_quota),
    db: Session = Depends(get_db),
):
    file_bytes = await read_upload_capped(file, MAX_RECEIPT_UPLOAD_BYTES, "Receipt file")
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Empty receipt file")

    try:
        doc_res = await sarvam_gateway.extract_receipt_document(
            file_bytes,
            filename=file.filename or "receipt.jpg",
            content_type=file.content_type or "image/jpeg",
        )
        extracted = doc_res.get("extracted") or {}
    except SarvamBudgetExceeded as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam Vision Document AI extraction error: {exc}") from exc

    # Normalize structured receipt response into candidate
    data = extracted.get("data", extracted) if isinstance(extracted, dict) else {}
    merchant = str(data.get("merchant_name") or "Scanned Receipt")
    grand_total = float(data.get("grand_total") or 0)
    fees = sum(float(data.get(k) or 0) for k in ("delivery_fee", "platform_or_handling_fee", "packaging_fee"))
    line_items: list[LineItemIn] = []
    for li in (data.get("line_items") or []):
        name = str(li.get("item_name") or "Item")
        price = max(0.0, float(li.get("price") or 0))
        qty = max(0.1, float(li.get("quantity") or 1))
        line_items.append(LineItemIn(item_name=name, quantity=qty, price=price, item_tier=classify_line_item_tier(name)))  # type: ignore[arg-type]
    if fees > 0:
        line_items.append(LineItemIn(item_name="Delivery / Handling / Packaging Fees", quantity=1, price=round(fees, 2), item_tier="fee"))

    if grand_total <= 0 and line_items:
        grand_total = sum(li.price for li in line_items)

    cat, tier = infer_category_and_tier(merchant, "", line_items)
    candidate = {
        "merchant": merchant,
        "description": f"Scanned receipt ({len(line_items)} items)",
        "amount": round(max(1.0, grand_total), 2),
        "user_share_amount": round(max(1.0, grand_total), 2),
        "category": cat,
        "intent_tier": tier,
        "convenience_fee_total": round(fees, 2),
        "line_items": [li.model_dump() for li in line_items],
    }

    saved = None
    if auto_save and grand_total > 0:
        saved = await _create_expense_pipeline(
            db=db,
            user=user,
            body=ExpenseCreate(
                merchant=merchant,
                description=candidate["description"],
                amount=candidate["amount"],
                category=cat,
                intent_tier=tier,  # type: ignore[arg-type]
                source_modality="receipt",
                convenience_fee_total=round(fees, 2),
                line_items=line_items,
            ),
        )

    return {"model": doc_res.get("model", "sarvam-vision"), "candidate": candidate, "saved": saved.model_dump() if saved else None}


# ── Nudges, Goal Jars, Claim Savings, Udhaar, Bulk List & Recurring ──────────

@router.get("/nudges", response_model=list[NudgeOut])
def list_nudges(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Nudge).filter(Nudge.user_id == user.id).order_by(Nudge.created_at.desc()).limit(25).all()
    return [_serialize_nudge(n) for n in rows]


@router.patch("/nudges/{nudge_id}/action")
def act_on_nudge(
    nudge_id: str,
    action: str = Query(..., pattern="^(accepted|dismissed)$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.query(Nudge).filter(Nudge.id == nudge_id, Nudge.user_id == user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Nudge not found")
    n.status = action
    if action == "accepted":
        user.kanjoos_xp += 15
    db.commit()
    return _serialize_nudge(n)


@router.get("/goals", response_model=list[GoalJarOut])
def list_goals(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    jars = db.query(GoalJar).filter(GoalJar.user_id == user.id).all()
    return [
        GoalJarOut(
            id=j.id,
            title=j.title,
            icon=j.icon,
            target_amount=j.target_amount,
            current_saved=j.current_saved,
            progress_pct=min(100.0, round((j.current_saved / j.target_amount) * 100, 1)) if j.target_amount > 0 else 0.0,
            target_date=j.target_date,
        )
        for j in jars
    ]


@router.post("/goals", response_model=GoalJarOut)
def create_goal(body: GoalJarCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    jar = GoalJar(user_id=user.id, title=body.title, target_amount=body.target_amount, icon=body.icon, target_date=body.target_date)
    db.add(jar)
    db.commit()
    db.refresh(jar)
    return GoalJarOut(id=jar.id, title=jar.title, icon=jar.icon, target_amount=jar.target_amount, current_saved=0.0, progress_pct=0.0, target_date=jar.target_date)


@router.post("/goals/claim-savings")
def claim_savings(body: ClaimSavingsRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    jar = None
    if body.goal_jar_id:
        jar = db.query(GoalJar).filter(GoalJar.id == body.goal_jar_id, GoalJar.user_id == user.id).first()
    if not jar:
        jar = db.query(GoalJar).filter(GoalJar.user_id == user.id).first()
    if not jar:
        jar = GoalJar(user_id=user.id, title="Smart Savings Jar", target_amount=10000.0, current_saved=0.0)
        db.add(jar)
        db.flush()

    jar.current_saved = round(jar.current_saved + body.amount, 2)
    user.total_claimed_savings = round(user.total_claimed_savings + body.amount, 2)
    user.kanjoos_xp += 30

    if body.nudge_id:
        nudge = db.query(Nudge).filter(Nudge.id == body.nudge_id, Nudge.user_id == user.id).first()
        if nudge:
            nudge.status = "accepted"

    db.commit()
    db.refresh(jar)
    return {
        "claimed_inr": body.amount,
        "reason": body.reason,
        "goal_jar": {
            "id": jar.id,
            "title": jar.title,
            "current_saved": jar.current_saved,
            "target_amount": jar.target_amount,
            "progress_pct": min(100.0, round((jar.current_saved / jar.target_amount) * 100, 1)),
        },
        "total_claimed_savings": user.total_claimed_savings,
        "kanjoos_xp": user.kanjoos_xp,
    }


@router.get("/udhaar", response_model=list[UdhaarOut])
def list_udhaar(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(UdhaarSplit).filter(UdhaarSplit.user_id == user.id).order_by(UdhaarSplit.created_at.desc()).all()
    return [UdhaarOut.model_validate(r) for r in rows]


@router.patch("/udhaar/{udhaar_id}/settle", response_model=UdhaarOut)
def settle_udhaar(udhaar_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.query(UdhaarSplit).filter(UdhaarSplit.id == udhaar_id, UdhaarSplit.user_id == user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Udhaar entry not found")
    row.status = "settled"
    db.commit()
    db.refresh(row)
    return UdhaarOut.model_validate(row)


@router.get("/bulk-list")
def list_bulk_items(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(BulkGroceryItem).filter(BulkGroceryItem.user_id == user.id).order_by(BulkGroceryItem.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "item_name": r.item_name,
            "estimated_price": r.estimated_price,
            "added_from_merchant": r.added_from_merchant,
            "purchased": r.purchased,
        }
        for r in rows
    ]


@router.post("/bulk-list")
def add_bulk_item(body: BulkItemCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = BulkGroceryItem(
        user_id=user.id,
        item_name=body.item_name,
        estimated_price=body.estimated_price,
        added_from_merchant=body.added_from_merchant,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "item_name": row.item_name, "estimated_price": row.estimated_price, "purchased": row.purchased}


@router.get("/recurring")
def list_recurring(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(RecurringBill).filter(RecurringBill.user_id == user.id, RecurringBill.active.is_(True)).all()
    return [{"id": r.id, "name": r.name, "amount": r.amount, "category": r.category, "billing_day": r.billing_day} for r in rows]


@router.post("/recurring")
def create_recurring(body: RecurringBillCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = RecurringBill(user_id=user.id, name=body.name, amount=body.amount, category=body.category, billing_day=body.billing_day)
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "name": row.name, "amount": row.amount, "category": row.category, "billing_day": row.billing_day}
