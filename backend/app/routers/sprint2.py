"""Sprint 2 Feature Routers:
- Full 22-Language UI Localization (`GET /api/sarvam/ui-strings/{lang_code}`)
- Feature 2: Splitwise REST API v3.0 + Flatmates Minimal-Transfer Settlement (`upi://pay`)
- Feature 3: Subscription & Silent Auto-Pay Assassin
- Feature 4: Purpose-Annotated Spending Statement Emailer & Bank CSV Forensic Audit
- Feature 5: Chillar Round-Up Auto-Sweep & Festival Sale Shield
- Feature 6: Consent-Based Voice Cloning (`sarvamai` `voice_cloning`)
- Feature 7: Bilingual Receipt Warranty & Tax Vault (`sarvam-vision` + `sarvam-translate:v1`)
- Feature 8: WhatsApp & Telegram Quick-Log Bot Webhooks + Interactive Simulator
- Feature 9: Full-Duplex 'Call Munim-ji' Live Voice Call (`WS /api/sarvam/ws/call-munimji`)
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
from datetime import date, datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sarvamai.types import DictateAudioInput, DictateConfigUpdate, DictateEnd, DictateStreamingVocabularyEntry
from sqlalchemy.orm import Session

from app.auth.security import decode_access_token, decode_ws_ticket, get_current_user
from app.config import get_settings
from app.database import SessionLocal, get_db
from app.engines.budget import compute_daily_budget
from app.engines.chillar import compute_chillar_roundup, evaluate_sale_shield
from app.engines.coach import build_user_financial_context
from app.engines.cooloff import (
    compute_unlock_time,
    evaluate_impulse_regret_risk,
    generate_checkin_voice_nudge,
    serialize_cooloff_item,
)
from app.engines.i18n_ui import get_localized_ui_strings
from app.engines.parser import parse_expenses_with_sarvam
from app.engines.splitwise import compute_minimal_settlements, resolve_splitwise_api_key, sync_splitwise_to_user_budget
from app.engines.statement_audit import audit_bank_csv_with_purposes, generate_and_email_statement
from app.engines.subscriptions import analyze_subscriptions
from app.models import (
    CoolOffItem,
    Expense,
    GoalJar,
    GroupExpense,
    GroupMember,
    RecurringBill,
    SharedGroup,
    UdhaarSplit,
    User,
    VaultDocument,
)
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
from app.sarvam.client import SarvamBudgetExceeded, sarvam_gateway
from app.sarvam.languages import LANGUAGE_MAP, PERSONA_SPEAKER_CONFIG

router = APIRouter(prefix="/api", tags=["sprint2"])

# Stale mobile builds still send the 7-day access token as `?token=` to call-munimji. It is accepted
# until this date (owner: Sunny.Gogoi); new clients send a 60 s `?ticket=` (POST /api/auth/ws-ticket).
LEGACY_WS_TOKEN_SUNSET = date(2027, 1, 31)


# ── Full 22-Language Dynamic UI Localization ─────────────────────────────────

@router.get("/sarvam/ui-strings/{language_code}")
async def ui_strings(language_code: str, use_sarvam: bool = Query(default=True)):
    return await get_localized_ui_strings(language_code, use_sarvam=use_sarvam)


# ── Feature 1: 24-Hour "Pause & Cool-Off" Vault (Anti-Impulse Cart Blocker) ──

class CoolOffCreateIn(BaseModel):
    item_name: str = Field(..., min_length=1, max_length=180)
    merchant: str = Field(default="Online Store", max_length=120)
    amount: float = Field(..., gt=0)
    category: str = Field(default="shopping", max_length=48)
    reason: str = Field(default="", max_length=300)
    cooloff_hours: int = Field(default=24, ge=1, le=168)
    next_10am_ist: bool = False
    use_sarvam: bool = True


class CoolOffResolveIn(BaseModel):
    decision: str = Field(..., pattern="^(resisted|bought)$")
    goal_jar_id: str | None = None


def _cooloff_dashboard_payload(db: Session, user: User) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    rows = (
        db.query(CoolOffItem)
        .filter(CoolOffItem.user_id == user.id)
        .order_by(CoolOffItem.parked_at.desc())
        .all()
    )
    serialized = [serialize_cooloff_item(r, now) for r in rows]
    # Order: Ready for 10 AM check-in first, then actively cooling, then history
    order_rank = {"ready_check_in": 0, "cooling": 1, "resisted": 2, "bought": 3}
    serialized.sort(key=lambda x: order_rank.get(x["display_status"], 9))

    active_parked_inr = round(sum(x["amount"] for x in serialized if x["status"] == "cooling"), 2)
    total_resisted_inr = round(sum(x["amount"] for x in serialized if x["status"] == "resisted"), 2)
    ready_count = sum(1 for x in serialized if x["is_ready_for_checkin"])
    resisted_count = sum(1 for x in serialized if x["status"] == "resisted")
    return {
        "items": serialized,
        "active_parked_inr": active_parked_inr,
        "total_resisted_inr": total_resisted_inr,
        "ready_count": ready_count,
        "resisted_count": resisted_count,
    }


@router.get("/cooloff")
def list_cooloff_items(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _cooloff_dashboard_payload(db, user)


@router.post("/cooloff")
async def park_cooloff_item(
    body: CoolOffCreateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    risk = await evaluate_impulse_regret_risk(
        item_name=body.item_name,
        merchant=body.merchant,
        amount=body.amount,
        reason=body.reason,
        category=body.category,
        now_utc=now,
        use_sarvam=body.use_sarvam,
    )
    unlock_at = compute_unlock_time(now, cooloff_hours=body.cooloff_hours, next_10am_ist=body.next_10am_ist)
    item = CoolOffItem(
        user_id=user.id,
        item_name=body.item_name.strip(),
        merchant=body.merchant.strip() or "Online Store",
        amount=round(body.amount, 2),
        category=body.category,
        reason=body.reason.strip(),
        impulse_regret_score=risk["regret_score"],
        regret_risk_label=risk["risk_label"],
        prism_model=risk["model"],
        cooloff_hours=body.cooloff_hours,
        status="cooling",
        parked_at=now,
        unlock_at=unlock_at,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return {
        "item": serialize_cooloff_item(item, now),
        "risk_analysis": risk,
        "summary": _cooloff_dashboard_payload(db, user),
    }


@router.post("/cooloff/{item_id}/checkin-voice")
async def cooloff_checkin_voice(
    item_id: str,
    include_audio: bool = Query(default=True),
    use_sarvam: bool = Query(default=True),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.query(CoolOffItem).filter(CoolOffItem.id == item_id, CoolOffItem.user_id == user.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Cool-Off item not found")
    jar = db.query(GoalJar).filter(GoalJar.user_id == user.id).first()
    jar_title = jar.title if jar else "Goal Jar"
    return await generate_checkin_voice_nudge(
        item, user, top_jar_title=jar_title, include_audio=include_audio, use_sarvam=use_sarvam
    )


@router.post("/cooloff/{item_id}/resolve")
def resolve_cooloff_item(
    item_id: str,
    body: CoolOffResolveIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.query(CoolOffItem).filter(CoolOffItem.id == item_id, CoolOffItem.user_id == user.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Cool-Off item not found")
    if item.status != "cooling":
        raise HTTPException(status_code=400, detail=f"Cool-Off item already resolved as '{item.status}'")

    now = datetime.now(timezone.utc)
    if body.decision == "resisted":
        # The reward (+50 XP, claimed savings) is only earned once the cool-off has actually elapsed.
        unlock = item.unlock_at if item.unlock_at.tzinfo else item.unlock_at.replace(tzinfo=timezone.utc)
        remaining = int((unlock - now).total_seconds())
        if remaining > 0:
            raise HTTPException(
                status_code=409,
                detail=f"Cool-off still running: {remaining} seconds remaining before you can claim 'resisted'.",
            )
    item.status = body.decision
    item.resolved_at = now
    jar_payload = None
    logged_expense_id = None

    if body.decision == "resisted":
        jar = (
            db.query(GoalJar).filter(GoalJar.id == body.goal_jar_id, GoalJar.user_id == user.id).first()
            if body.goal_jar_id
            else db.query(GoalJar).filter(GoalJar.user_id == user.id).first()
        )
        if not jar:
            jar = GoalJar(user_id=user.id, title="Impulse Savings Jar", target_amount=max(5000.0, item.amount * 2))
            db.add(jar)
            db.flush()
        jar.current_saved = round(float(jar.current_saved or 0) + item.amount, 2)
        item.saved_to_jar_id = jar.id
        user.total_claimed_savings = round(float(user.total_claimed_savings or 0) + item.amount, 2)
        user.kanjoos_xp = int(user.kanjoos_xp or 0) + 50
        jar_payload = {
            "id": jar.id,
            "title": jar.title,
            "current_saved": jar.current_saved,
            "target_amount": jar.target_amount,
            "progress_pct": round(min(100.0, (jar.current_saved / max(1.0, jar.target_amount)) * 100.0), 1),
        }
        message = f"🎉 Willpower win! Dropped ₹{int(item.amount):,} straight into {jar.title} (+50 Kanjoos XP)!"
    else:
        exp = Expense(
            user_id=user.id,
            merchant=item.merchant,
            description=f"{item.item_name} (Consciously bought after {item.cooloff_hours}h Cool-Off Vault)",
            amount=item.amount,
            user_share_amount=item.amount,
            category=item.category or "shopping",
            intent_tier="want",
            impulse_score=round(item.impulse_regret_score * 0.5, 4),
            source_modality="manual",
            triage_status="worth_it",
        )
        db.add(exp)
        db.flush()
        logged_expense_id = exp.id
        message = f"🛒 Logged ₹{int(item.amount):,} for {item.item_name} cleanly — no guilt since you thought it over!"

    db.commit()
    db.refresh(item)
    return {
        "item": serialize_cooloff_item(item, now),
        "decision": body.decision,
        "goal_jar": jar_payload,
        "logged_expense_id": logged_expense_id,
        "kanjoos_xp": user.kanjoos_xp,
        "total_claimed_savings": user.total_claimed_savings,
        "message": message,
        "summary": _cooloff_dashboard_payload(db, user),
    }


@router.delete("/cooloff/{item_id}")
def delete_cooloff_item(item_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.query(CoolOffItem).filter(CoolOffItem.id == item_id, CoolOffItem.user_id == user.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Cool-Off item not found")
    db.delete(item)
    db.commit()
    return {"deleted": True}


# ── Feature 2: Splitwise + Flatmates Shared Ledger ───────────────────────────

class GroupMemberIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    upi_id: str | None = None
    is_self: bool = False


class GroupCreateIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    members: list[GroupMemberIn] = Field(..., min_length=2)


class GroupExpenseIn(BaseModel):
    description: str = Field(..., min_length=1, max_length=200)
    amount: float = Field(..., gt=0)
    paid_by_member: str = Field(..., min_length=1)
    split_between: list[str] = Field(..., min_length=1)
    sync_my_share_to_budget: bool = True


class SplitwiseConfigIn(BaseModel):
    mode: str = Field(default="sandbox", pattern="^(live|sandbox)$")
    api_key: str | None = None


def _serialize_group(g: SharedGroup) -> dict[str, Any]:
    members = [{"id": m.id, "name": m.name, "upi_id": m.upi_id, "is_self": m.is_self} for m in g.members]
    exps = []
    for e in g.group_expenses:
        try:
            split_list = json.loads(e.split_between_json)
        except Exception:
            split_list = [m["name"] for m in members]
        exps.append(
            {
                "id": e.id,
                "description": e.description,
                "amount": e.amount,
                "paid_by": e.paid_by_member,
                "split_between": split_list,
                "synced_to_budget": e.synced_to_budget,
            }
        )
    settlement = compute_minimal_settlements(members, exps)
    return {
        "id": g.id,
        "name": g.name,
        "external_splitwise_group_id": g.external_splitwise_group_id,
        "members": members,
        "expenses": exps,
        "settlement": settlement,
    }


@router.get("/splitwise/groups")
def list_shared_groups(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    groups = db.query(SharedGroup).filter(SharedGroup.user_id == user.id).all()
    return {
        "splitwise_mode": user.splitwise_mode,
        "splitwise_key_configured": bool(resolve_splitwise_api_key(user)),
        "groups": [_serialize_group(g) for g in groups],
    }


@router.post("/splitwise/groups")
def create_shared_group(body: GroupCreateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    grp = SharedGroup(user_id=user.id, name=body.name)
    db.add(grp)
    db.flush()
    for m in body.members:
        db.add(GroupMember(group_id=grp.id, name=m.name.strip(), upi_id=m.upi_id, is_self=m.is_self))
    db.commit()
    db.refresh(grp)
    return _serialize_group(grp)


@router.post("/splitwise/groups/{group_id}/expenses")
def add_group_expense(
    group_id: str,
    body: GroupExpenseIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    grp = db.query(SharedGroup).filter(SharedGroup.id == group_id, SharedGroup.user_id == user.id).first()
    if not grp:
        raise HTTPException(status_code=404, detail="Shared group not found")

    # Payer and every split name must be group members (case-insensitive); "you" means the self member.
    canonical = {m.name.strip().lower(): m.name for m in grp.members}
    self_member = next((m.name for m in grp.members if m.is_self), None)
    if self_member:
        canonical.setdefault("you", self_member)

    def _member(name: str) -> str:
        found = canonical.get(name.strip().lower())
        if not found:
            raise HTTPException(status_code=400, detail=f"'{name}' is not a member of {grp.name}")
        return found

    paid_by = _member(body.paid_by_member)
    split_between = [_member(n) for n in body.split_between]

    ge = GroupExpense(
        group_id=grp.id,
        description=body.description,
        amount=round(body.amount, 2),
        paid_by_member=paid_by,
        split_between_json=json.dumps(split_between),
        synced_to_budget=body.sync_my_share_to_budget,
    )
    db.add(ge)
    db.flush()

    if body.sync_my_share_to_budget:
        self_names = {m.name.lower() for m in grp.members if m.is_self} | {"you", user.name.lower()}
        self_idx = next((i for i, n in enumerate(split_between) if n.lower() in self_names), None)
        if self_idx is not None:
            # Integer paise: the first `rem` names carry one extra paisa, so shares sum to the total exactly.
            base, rem = divmod(round(body.amount * 100), len(split_between))
            my_share = (base + (1 if self_idx < rem else 0)) / 100
            db.add(
                Expense(
                    user_id=user.id,
                    merchant=f"[{grp.name}] {body.description}"[:150],
                    description=f"Shared flat/group share ₹{int(my_share)} of ₹{int(body.amount)} (paid by {paid_by})",
                    amount=round(body.amount, 2),
                    user_share_amount=my_share,
                    category="bills",
                    intent_tier="need",
                    source_modality="manual",
                    is_split=True,
                    external_source="splitwise",
                    external_id=f"local_grp_{ge.id}",
                    triage_status="reviewed",
                )
            )
    db.commit()
    db.refresh(grp)
    return _serialize_group(grp)


@router.patch("/splitwise/config")
def update_splitwise_config(body: SplitwiseConfigIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.splitwise_mode = body.mode
    if body.api_key is not None:
        user.splitwise_api_key = body.api_key.strip() or None
    db.commit()
    return {"splitwise_mode": user.splitwise_mode, "splitwise_key_configured": bool(user.splitwise_api_key)}


@router.post("/splitwise/sync")
async def sync_splitwise(
    force_mode: str = Query(default="auto", pattern="^(auto|live|sandbox)$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await sync_splitwise_to_user_budget(db, user, force_mode=force_mode)


# ── Feature 3: Subscription & Silent Auto-Pay Assassin ───────────────────────

class SubscriptionCreateIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    amount: float = Field(..., gt=0)
    category: str = "entertainment"
    billing_day: int = Field(default=1, ge=1, le=31)
    billing_cycle: str = Field(default="monthly", pattern="^(monthly|quarterly|yearly)$")
    logged_uses_this_month: int = Field(default=0, ge=0)
    fee_savings_this_month: float = Field(default=0.0, ge=0)
    autopay_upi: bool = True


@router.get("/subscriptions/audit")
def subscription_audit(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    bills = db.query(RecurringBill).filter(RecurringBill.user_id == user.id).all()
    return analyze_subscriptions(bills)


@router.post("/subscriptions")
def add_subscription(body: SubscriptionCreateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = RecurringBill(
        user_id=user.id,
        name=body.name,
        amount=body.amount,
        category=body.category,
        billing_day=body.billing_day,
        billing_cycle=body.billing_cycle,
        logged_uses_this_month=body.logged_uses_this_month,
        fee_savings_this_month=body.fee_savings_this_month,
        autopay_upi=body.autopay_upi,
        status="active",
        active=True,
    )
    db.add(row)
    db.commit()
    return analyze_subscriptions(db.query(RecurringBill).filter(RecurringBill.user_id == user.id).all())


@router.patch("/subscriptions/{sub_id}/status")
def update_subscription_status(
    sub_id: str,
    status: str = Query(..., pattern="^(active|paused|cancelled)$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.query(RecurringBill).filter(RecurringBill.id == sub_id, RecurringBill.user_id == user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Subscription not found")
    row.status = status
    row.active = status == "active"
    if status in {"paused", "cancelled"}:
        user.kanjoos_xp += 25
    db.commit()
    return analyze_subscriptions(db.query(RecurringBill).filter(RecurringBill.user_id == user.id).all())


@router.post("/subscriptions/{sub_id}/log-use")
def log_subscription_use(
    sub_id: str,
    fee_saved_inr: float = Query(default=0.0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.query(RecurringBill).filter(RecurringBill.id == sub_id, RecurringBill.user_id == user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Subscription not found")
    row.logged_uses_this_month = int(row.logged_uses_this_month or 0) + 1
    row.fee_savings_this_month = round(float(row.fee_savings_this_month or 0) + fee_saved_inr, 2)
    db.commit()
    return analyze_subscriptions(db.query(RecurringBill).filter(RecurringBill.user_id == user.id).all())


# ── Feature 4: Purpose-Annotated Statement Emailer & Bank CSV Audit ──────────

class StatementEmailRequest(BaseModel):
    recipient_email: str | None = None
    include_audio_roast: bool = True
    use_sarvam: bool = True


class BankCSVAuditRequest(BaseModel):
    csv_text: str = Field(..., min_length=10)


@router.post("/statements/email-report")
async def email_annotated_statement(
    body: StatementEmailRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    expenses = db.query(Expense).filter(Expense.user_id == user.id).all()
    target = (body.recipient_email or user.email).strip()
    if target.lower() != (user.email or "").strip().lower():
        # The app's SMTP account only mails a statement to the signed-in user's own address.
        raise HTTPException(status_code=403, detail="Statements can only be emailed to your own account address.")
    return await generate_and_email_statement(
        user=user,
        expenses=expenses,
        recipient_email=target,
        include_audio_roast=body.include_audio_roast,
        use_sarvam=body.use_sarvam,
    )


@router.post("/statements/audit-csv")
def audit_csv_statement(
    body: BankCSVAuditRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    expenses = db.query(Expense).filter(Expense.user_id == user.id).all()
    return audit_bank_csv_with_purposes(body.csv_text, expenses)


# ── Feature 5: Chillar Round-Up Auto-Sweep & Festival / Sale Shield ──────────

class ChillarSettingsIn(BaseModel):
    chillar_enabled: bool | None = None
    chillar_round_to: int | None = None
    sale_shield_active: bool | None = None
    sale_shield_name: str | None = None
    sale_shield_cap: float | None = Field(default=None, gt=0)
    reset_sale_spent: bool = False


class SaleSpendIn(BaseModel):
    merchant: str = Field(..., min_length=1)
    amount: float = Field(..., gt=0)
    description: str = ""


@router.get("/chillar/status")
def chillar_status(user: User = Depends(get_current_user)):
    return {
        "chillar_enabled": bool(user.chillar_enabled),
        "chillar_round_to": int(user.chillar_round_to or 10),
        "chillar_total_swept": round(float(user.chillar_total_swept or 0), 2),
        "sale_shield": evaluate_sale_shield(user),
    }


@router.patch("/chillar/settings")
def update_chillar_settings(body: ChillarSettingsIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.chillar_enabled is not None:
        user.chillar_enabled = body.chillar_enabled
    if body.chillar_round_to in {10, 50, 100}:
        user.chillar_round_to = body.chillar_round_to
    if body.sale_shield_active is not None:
        user.sale_shield_active = body.sale_shield_active
    if body.sale_shield_name:
        user.sale_shield_name = body.sale_shield_name[:120]
    if body.sale_shield_cap is not None:
        user.sale_shield_cap = round(body.sale_shield_cap, 2)
    if body.reset_sale_spent:
        user.sale_shield_spent = 0.0
    db.commit()
    return chillar_status(user)


@router.post("/chillar/sale-spend")
def log_sale_spend(body: SaleSpendIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.sale_shield_spent = round(float(user.sale_shield_spent or 0) + body.amount, 2)
    chillar_amt = compute_chillar_roundup(body.amount, int(user.chillar_round_to or 10)) if user.chillar_enabled else 0.0
    if chillar_amt > 0:
        user.chillar_total_swept = round(float(user.chillar_total_swept or 0) + chillar_amt, 2)
        jar = db.query(GoalJar).filter(GoalJar.user_id == user.id).first()
        if jar:
            jar.current_saved = round(jar.current_saved + chillar_amt, 2)
    db.add(
        Expense(
            user_id=user.id,
            merchant=body.merchant,
            description=body.description or f"{user.sale_shield_name} purchase",
            amount=round(body.amount, 2),
            user_share_amount=round(body.amount, 2),
            category="shopping",
            intent_tier="impulse",
            source_modality="manual",
            is_sale_spend=True,
        )
    )
    db.commit()
    return {
        "chillar_swept_inr": chillar_amt,
        "chillar_total_swept": user.chillar_total_swept,
        "sale_shield": evaluate_sale_shield(user),
    }


# ── Feature 6: Consent-Based Voice Cloning (`sarvamai` `voice_cloning`) ──────

class VoiceCloneSpeakIn(BaseModel):
    text: str = Field(..., min_length=2, max_length=1000)
    language_code: str | None = None


@router.get("/voice-clone/status")
async def voice_clone_status(user: User = Depends(get_current_user)):
    voices = []
    if sarvam_gateway.is_configured:
        try:
            voices = await sarvam_gateway.list_cloned_voices()
        except Exception:
            voices = []
    return {
        "has_cloned_voice": bool(user.cloned_voice_id),
        "cloned_voice_id": user.cloned_voice_id,
        "cloned_voice_name": user.cloned_voice_name,
        "consent_confirmed": bool(user.voice_clone_consent),
        "account_voices": voices,
    }


@router.post("/voice-clone/create")
async def create_voice_clone(
    file: UploadFile = File(...),
    name: str = Form(...),
    consent_confirmed: bool = Form(...),
    gender: str = Form(default="male"),
    language_code: str | None = Form(default=None),
    user: User = Depends(sarvam_user_quota),
    db: Session = Depends(get_db),
):
    if not consent_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Explicit speaker consent is strictly required before cloning any voice.",
        )
    if get_settings().is_demo_email(user.email):
        raise HTTPException(
            status_code=403,
            detail="Voice cloning is disabled on shared demo accounts (consent cannot be attributed). Sign in with Google to clone your own voice.",
        )
    audio_bytes = await read_upload_capped(file, MAX_AUDIO_UPLOAD_BYTES, "Voice sample")
    if len(audio_bytes) < 1000:
        raise HTTPException(status_code=400, detail="Please provide a clear 5–20 second voice sample.")

    lang = language_code or user.preferred_language or "hi-IN"
    try:
        created = await sarvam_gateway.create_cloned_voice(
            audio_bytes,
            filename=file.filename or "sample.wav",
            name=name,
            language_code=lang,
            gender=gender,
            content_type=file.content_type or "audio/wav",
        )
    except SarvamBudgetExceeded as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam Voice Cloning failed: {exc}") from exc

    user.cloned_voice_id = created["voice_id"]
    user.cloned_voice_name = name
    user.voice_clone_consent = True
    db.commit()
    return created


@router.post("/voice-clone/speak")
async def speak_cloned(body: VoiceCloneSpeakIn, user: User = Depends(sarvam_user_quota)):
    if not user.cloned_voice_id:
        raise HTTPException(status_code=404, detail="No cloned voice configured yet.")
    lang = body.language_code or user.preferred_language or "hi-IN"
    try:
        return await sarvam_gateway.speak_with_cloned_voice(body.text, voice_id=user.cloned_voice_id, language_code=lang)
    except SarvamBudgetExceeded as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Cloned voice TTS failed: {exc}") from exc


@router.delete("/voice-clone")
def remove_voice_clone(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.cloned_voice_id = None
    user.cloned_voice_name = None
    user.voice_clone_consent = False
    db.commit()
    return {"cleared": True}


# ── Feature 7: Bilingual Receipt Warranty & Tax Vault ────────────────────────

class VaultDocCreateIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    doc_type: str = Field(default="warranty", pattern="^(warranty|medical_80d|rent_hra|invoice)$")
    merchant: str = ""
    amount: float = Field(default=0.0, ge=0)
    purchase_date: str | None = None
    warranty_expiry_date: str | None = None
    source_language: str = "hi-IN"
    extracted_text: str = ""


class VaultTranslateIn(BaseModel):
    target_language_code: str = "en-IN"
    use_sarvam: bool = True


def _serialize_vault(v: VaultDocument) -> dict[str, Any]:
    days_left = None
    if v.warranty_expiry_date:
        try:
            exp_dt = date.fromisoformat(v.warranty_expiry_date[:10])
            days_left = (exp_dt - date.today()).days
        except ValueError:
            days_left = None
    return {
        "id": v.id,
        "title": v.title,
        "doc_type": v.doc_type,
        "merchant": v.merchant,
        "amount": v.amount,
        "purchase_date": v.purchase_date,
        "warranty_expiry_date": v.warranty_expiry_date,
        "warranty_days_remaining": days_left,
        "source_language": v.source_language,
        "extracted_text": v.extracted_text,
        "translated_text": v.translated_text,
        "translated_language": v.translated_language,
    }


@router.get("/vault")
def list_vault_docs(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(VaultDocument).filter(VaultDocument.user_id == user.id).order_by(VaultDocument.created_at.desc()).all()
    return {"documents": [_serialize_vault(r) for r in rows]}


@router.post("/vault")
def create_vault_doc(body: VaultDocCreateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc = VaultDocument(
        user_id=user.id,
        title=body.title,
        doc_type=body.doc_type,
        merchant=body.merchant,
        amount=round(body.amount, 2),
        purchase_date=body.purchase_date or date.today().isoformat(),
        warranty_expiry_date=body.warranty_expiry_date,
        source_language=body.source_language,
        extracted_text=body.extracted_text,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return _serialize_vault(doc)


@router.post("/vault/{doc_id}/translate")
async def translate_vault_doc(
    doc_id: str,
    body: VaultTranslateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(VaultDocument).filter(VaultDocument.id == doc_id, VaultDocument.user_id == user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Vault document not found")
    source_text = doc.extracted_text or f"{doc.title} — {doc.merchant} — ₹{int(doc.amount)}"
    if body.use_sarvam and sarvam_gateway.is_configured:
        res = await sarvam_gateway.translate(
            source_text,
            source_language_code=doc.source_language or "hi-IN",
            target_language_code=body.target_language_code,
            codemix=False,
        )
        doc.translated_text = res["translated_text"]
        model_used = res["model"]
    else:
        doc.translated_text = f"[{body.target_language_code}] {source_text}"
        model_used = "offline-preview"
    doc.translated_language = body.target_language_code
    db.commit()
    db.refresh(doc)
    return {"document": _serialize_vault(doc), "model_used": model_used}


# ── Feature 8: WhatsApp & Telegram Quick-Log Bot Webhook Bridge ──────────────

class BotSimulateIn(BaseModel):
    channel: str = Field(default="whatsapp", pattern="^(whatsapp|telegram)$")
    message: str = Field(..., min_length=2, max_length=1000)
    use_sarvam: bool = True


async def _handle_bot_message(db: Session, user: User, channel: str, text: str, *, use_sarvam: bool = True) -> dict[str, Any]:
    channel_label = "WhatsApp" if channel == "whatsapp" else "Telegram"
    candidates, redacted, model_used = await parse_expenses_with_sarvam(
        text, city=user.city, source_modality="manual", use_sarvam=use_sarvam
    )
    saved_total = 0.0
    saved_items = []
    for c in candidates:
        exp = Expense(
            user_id=user.id,
            merchant=c.merchant,
            description=c.description or f"Logged via {channel_label} Bot",
            amount=c.amount,
            user_share_amount=c.user_share_amount,
            category=c.category,
            intent_tier=c.intent_tier,
            source_modality="manual",
            external_source=channel,
            raw_input=redacted,
            convenience_fee_total=c.convenience_fee_total,
        )
        db.add(exp)
        saved_total += c.user_share_amount
        saved_items.append({"merchant": c.merchant, "amount": c.user_share_amount, "category": c.category})
    db.commit()

    all_exps = db.query(Expense).filter(Expense.user_id == user.id).all()
    budget = compute_daily_budget(user, all_exps)
    if saved_items:
        reply = (
            f"✅ Logged {len(saved_items)} spend(s) totaling ₹{int(saved_total)} via {channel_label} Bot! "
            f"Daily Safe-to-Spend left today: ₹{int(budget['left_today'])} of ₹{int(budget['daily_limit'])}."
        )
    else:
        reply = f"💬 Heard you on {channel_label}! Today's Safe-to-Spend left: ₹{int(budget['left_today'])}. Send e.g. 'Auto 150, Chai 25' to log!"

    return {
        "channel": channel,
        "logged_count": len(saved_items),
        "logged_items": saved_items,
        "bot_reply": reply,
        "daily_left_inr": budget["left_today"],
        "model_used": model_used,
    }


@router.post("/bot/simulate")
async def simulate_bot_webhook(
    body: BotSimulateIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await _handle_bot_message(db, user, body.channel, body.message, use_sarvam=body.use_sarvam)


@router.post("/bot/telegram/webhook")
async def telegram_webhook(request: Request, db: Session = Depends(get_db)):
    """Real Telegram Bot API Webhook endpoint.

    Fails closed: 503 until TELEGRAM_WEBHOOK_SECRET is set, 403 unless Telegram echoes it in
    `X-Telegram-Bot-Api-Secret-Token` (set via `setWebhook?secret_token=`). Only a linked chat logs.
    """
    secret = get_settings().telegram_webhook_secret
    if not secret:
        raise HTTPException(status_code=503, detail="Telegram webhook disabled (TELEGRAM_WEBHOOK_SECRET not set)")
    supplied = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
    if not hmac.compare_digest(supplied.encode("utf-8"), secret.encode("utf-8")):
        raise HTTPException(status_code=403, detail="Invalid Telegram webhook secret token")
    payload = await request.json()
    msg = payload.get("message") or {}
    chat_id = str((msg.get("chat") or {}).get("id") or "")
    text = str(msg.get("text") or "").strip()
    if not text:
        return {"ok": True, "ignored": True}
    user = db.query(User).filter(User.telegram_chat_id == chat_id).first() if chat_id else None
    if not user:
        return {"ok": True, "linked": False}
    return await _handle_bot_message(db, user, "telegram", text, use_sarvam=True)


@router.get("/bot/whatsapp/webhook")
def whatsapp_verify(
    hub_mode: str = Query(default="", alias="hub.mode"),
    hub_verify_token: str = Query(default="", alias="hub.verify_token"),
    hub_challenge: str = Query(default="", alias="hub.challenge"),
):
    if hub_mode == "subscribe" and hub_verify_token == get_settings().whatsapp_verify_token:
        return int(hub_challenge) if hub_challenge.isdigit() else hub_challenge
    raise HTTPException(status_code=403, detail="Invalid WhatsApp webhook verification token")


@router.post("/bot/whatsapp/webhook")
async def whatsapp_webhook(request: Request, db: Session = Depends(get_db)):
    """Real Meta WhatsApp Cloud API Webhook endpoint.

    Fails closed: 503 until WHATSAPP_APP_SECRET is set, 403 unless `X-Hub-Signature-256` equals
    `sha256=HMAC-SHA256(app_secret, raw body)`. Only a linked phone logs.
    """
    app_secret = get_settings().whatsapp_app_secret
    if not app_secret:
        raise HTTPException(status_code=503, detail="WhatsApp webhook disabled (WHATSAPP_APP_SECRET not set)")
    raw_body = await request.body()
    expected = "sha256=" + hmac.new(app_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    supplied = request.headers.get("X-Hub-Signature-256", "")
    if not hmac.compare_digest(supplied.encode("utf-8"), expected.encode("utf-8")):
        raise HTTPException(status_code=403, detail="Invalid WhatsApp webhook signature")
    try:
        payload = json.loads(raw_body or b"{}")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Webhook body is not valid JSON") from exc
    entries = payload.get("entry") or []
    text = ""
    phone = ""
    for ent in entries:
        for ch in ent.get("changes") or []:
            msgs = (ch.get("value") or {}).get("messages") or []
            if msgs:
                phone = str(msgs[0].get("from") or "")
                text = str((msgs[0].get("text") or {}).get("body") or "").strip()
                break
    if not text:
        return {"ok": True, "ignored": True}
    user = db.query(User).filter(User.whatsapp_phone == phone).first() if phone else None
    if not user:
        return {"ok": True, "linked": False}
    return await _handle_bot_message(db, user, "whatsapp", text, use_sarvam=True)


# ── Feature 9: Full-Duplex "Call Munim-ji" Live Voice Call WebSocket ─────────

@router.websocket("/sarvam/ws/call-munimji")
async def call_munimji_live_ws(
    websocket: WebSocket,
    ticket: str | None = Query(default=None),
    token: str | None = Query(default=None),
    language_code: str | None = Query(default=None),
):
    """Full-duplex hands-free voice call chaining:
    16kHz PCM16 mic -> `dictate_streaming` (VAD turn-end) -> `sarvam-105b-conversations`
    (grounded in live budget) -> `text_to_speech_streaming` (`bulbul:v4-flash` + dict_id).
    """
    await websocket.accept()
    user_id = decode_ws_ticket(ticket)
    if not user_id and token and datetime.now(timezone.utc).date() <= LEGACY_WS_TOKEN_SUNSET:
        try:
            user_id = decode_access_token(token)["sub"]
        except HTTPException:
            user_id = None
    if not user_id:
        await websocket.close(code=WS_CLOSE_UNAUTHORIZED, reason="Missing or invalid WebSocket ticket")
        return
    if check_sarvam_quota(user_id) is not None:
        await websocket.close(code=WS_CLOSE_RATE_LIMITED, reason="Rate limit exceeded")
        return
    if not sarvam_gateway.is_configured:
        await websocket.send_json({"event": "error", "detail": "SARVAM_API_KEY not configured"})
        await websocket.close()
        return

    audio_budget = WSAudioBudget()
    db = SessionLocal()
    try:
        user = db.get(User, user_id)
        if not user:
            await websocket.send_json({"event": "error", "detail": "Unauthorized"})
            await websocket.close()
            return

        lang = language_code or user.preferred_language or "hi-IN"
        mode = "codemix" if user.speech_style == "codemix" else "transcribe"
        lang_info = LANGUAGE_MAP.get(lang, LANGUAGE_MAP["hi-IN"])
        persona_cfg = PERSONA_SPEAKER_CONFIG.get(user.persona, PERSONA_SPEAKER_CONFIG["witty_friend"])

        expenses = db.query(Expense).filter(Expense.user_id == user.id).all()
        jars = db.query(GoalJar).filter(GoalJar.user_id == user.id).all()
        udhaar = db.query(UdhaarSplit).filter(UdhaarSplit.user_id == user.id).all()
        ctx_text, _ = build_user_financial_context(user, expenses, jars, udhaar)

        style_desc = lang_info["codemix_label"] if user.speech_style == "codemix" else lang_info["name"]
        history: list[dict[str, str]] = [
            {
                "role": "system",
                "content": (
                    f"{persona_cfg['system_tone']} You are on a LIVE voice phone call with {user.name}. "
                    f"Speak naturally in {style_desc} in 1-2 crisp sentences so audio plays fast.\n\n{ctx_text}"
                ),
            }
        ]

        async with sarvam_gateway.open_dictate_stream(language_code=lang, mode=mode) as sarvam_ws:
            try:
                begin_msg = await asyncio.wait_for(sarvam_ws.recv(), timeout=5.0)
                if getattr(begin_msg, "event", "") == "session.begin":
                    await sarvam_ws.update_config(
                        DictateConfigUpdate(
                            vocabulary=[
                                DictateStreamingVocabularyEntry(word="Blinkit"),
                                DictateStreamingVocabularyEntry(word="Zepto"),
                                DictateStreamingVocabularyEntry(word="Zomato"),
                                DictateStreamingVocabularyEntry(word="Swiggy"),
                                DictateStreamingVocabularyEntry(word="Metro"),
                                DictateStreamingVocabularyEntry(word="Udhaar"),
                            ]
                        )
                    )
            except Exception:
                pass

            await websocket.send_json({"event": "call.connected", "language_code": lang, "persona": user.persona})

            async def _reply_turn(user_text: str):
                if not user_text.strip():
                    return
                history.append({"role": "user", "content": user_text})
                await websocket.send_json({"event": "coach.thinking", "user_text": user_text})
                llm_res = await sarvam_gateway.chat_conversational(history[-9:], max_tokens=180)
                reply = llm_res["content"] or "Got it! Let's save smart today."
                history.append({"role": "assistant", "content": reply})
                await websocket.send_json({"event": "coach.text", "text": reply, "model": llm_res["model"]})
                async for ev in sarvam_gateway.text_to_speech_ws_chunks(
                    reply, language_code=lang, persona=user.persona
                ):
                    await websocket.send_json({"event": f"coach.{ev['type']}", **ev})

            async def _recv_sarvam():
                while True:
                    msg = await sarvam_ws.recv()
                    ev = getattr(msg, "event", "")
                    txt = getattr(msg, "text", None)
                    if ev == "transcript.partial" and txt:
                        await websocket.send_json({"event": "user.partial", "text": txt})
                    elif ev in {"dictation.final", "output.final"} and txt:
                        await websocket.send_json({"event": "user.final", "text": txt})
                        await _reply_turn(txt)
                    if ev in {"session.end", "error"}:
                        break

            async def _recv_client():
                while True:
                    msg = await websocket.receive()
                    if msg.get("type") == "websocket.disconnect":
                        await sarvam_ws.end(DictateEnd())
                        break
                    if msg.get("bytes") is not None:
                        if not audio_budget.add(len(msg["bytes"])):
                            await sarvam_ws.end(DictateEnd())
                            await websocket.close(code=WS_CLOSE_TOO_BIG, reason="Call session limit reached")
                            break
                        await sarvam_ws.send_audio(
                            DictateAudioInput(audio=base64.b64encode(msg["bytes"]).decode("ascii"))
                        )
                    elif msg.get("text") is not None:
                        data = json.loads(msg["text"])
                        if data.get("type") == "text_turn" and data.get("text"):
                            if not audio_budget.add(0):  # session time limit also bounds typed turns
                                await sarvam_ws.end(DictateEnd())
                                await websocket.close(code=WS_CLOSE_TOO_BIG, reason="Call session limit reached")
                                break
                            await _reply_turn(str(data["text"]))
                        elif data.get("type") == "end":
                            await sarvam_ws.end(DictateEnd())
                            break

            t1 = asyncio.create_task(_recv_sarvam())
            t2 = asyncio.create_task(_recv_client())
            _, pending = await asyncio.wait({t1, t2}, return_when=asyncio.FIRST_COMPLETED)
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
        db.close()
        try:
            await websocket.close()
        except Exception:
            pass
