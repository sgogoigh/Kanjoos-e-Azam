"""Authentication (Live Google Sign-In OAuth 2.0 + Instant Demo) & Onboarding routes."""

from __future__ import annotations

from urllib.parse import urlencode
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth.security import (
    WS_TICKET_TTL_SECONDS,
    build_google_authorize_url,
    create_access_token,
    create_ws_ticket,
    exchange_google_code,
    get_current_user,
    verify_oauth_state,
)
from app.config import get_settings
from app.data.demo_seed import seed_realistic_indian_data
from app.database import get_db
from app.engines.budget import get_kanjoos_rank
from app.models import (
    BulkGroceryItem,
    CommuteLog,
    CoolOffItem,
    Expense,
    GoalJar,
    MCPConnection,
    Nudge,
    RecurringBill,
    SharedGroup,
    UdhaarSplit,
    User,
    VaultDocument,
)
from app.schemas import AuthResponse, DemoAuthRequest, OnboardingUpdate, UserProfileOut

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _serialize_user(user: User) -> UserProfileOut:
    out = UserProfileOut.model_validate(user)
    out.kanjoos_rank = get_kanjoos_rank(user.kanjoos_xp)
    return out


def _ensure_default_mcp_rows(db: Session, user: User) -> None:
    if db.query(MCPConnection).filter(MCPConnection.user_id == user.id).count() == 0:
        settings = get_settings()
        db.add_all(
            [
                MCPConnection(user_id=user.id, provider="zomato", mode="sandbox", server_url=settings.zomato_mcp_url, oauth_connected=False),
                MCPConnection(user_id=user.id, provider="swiggy", mode="sandbox", server_url=settings.swiggy_mcp_url, oauth_connected=False),
                MCPConnection(user_id=user.id, provider="instamart", mode="sandbox", server_url=settings.swiggy_instamart_mcp_url, oauth_connected=False),
            ]
        )
        db.commit()


@router.get("/status")
def auth_status() -> dict:
    settings = get_settings()
    return {
        "google_oauth_configured": settings.google_oauth_configured,
        "google_login_url": f"{settings.backend_url}/api/auth/google/login",
        "sarvam_configured": settings.sarvam_configured,
        "default_mcp_mode": settings.default_mcp_mode,
    }


@router.get("/google/login")
def google_login(platform: str = Query(default="web", pattern="^(web|mobile)$")):
    url = build_google_authorize_url(platform=platform)
    return RedirectResponse(url=url, status_code=302)


@router.get("/google/callback")
async def google_callback(
    code: str = Query(...),
    state: str = Query(...),
    db: Session = Depends(get_db),
):
    state_data = verify_oauth_state(state, expected_provider="google")
    profile = await exchange_google_code(code)

    email = profile.get("email")
    sub = profile.get("sub")
    if not email:
        raise HTTPException(status_code=400, detail="Google account did not return an email address")

    user = db.query(User).filter((User.google_sub == sub) | (User.email == email)).first()
    if not user:
        user = User(
            email=email,
            google_sub=sub,
            name=profile.get("name") or email.split("@")[0],
            avatar_url=profile.get("picture"),
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        _ensure_default_mcp_rows(db, user)
    else:
        user.google_sub = sub or user.google_sub
        user.avatar_url = profile.get("picture") or user.avatar_url
        db.commit()
        db.refresh(user)

    token = create_access_token(user.id, user.email)
    settings = get_settings()
    if state_data.get("platform") == "mobile":
        redirect_url = f"kanjoos://auth/callback?{urlencode({'token': token})}"
    else:
        # Fragment, not query: a fragment is never sent to the web host's logs or in Referer headers.
        redirect_url = f"{settings.frontend_url.rstrip('/')}/auth/callback#{urlencode({'token': token})}"

    resp = RedirectResponse(url=redirect_url, status_code=302)
    resp.set_cookie("kanjoos_token", token, httponly=True, samesite="lax", max_age=60 * 60 * 24 * 7)
    return resp


@router.post("/demo", response_model=AuthResponse)
def demo_sign_in(body: DemoAuthRequest, response: Response, db: Session = Depends(get_db)):
    settings = get_settings()
    if not settings.demo_login_enabled:
        raise HTTPException(status_code=403, detail="Instant Demo sign-in is disabled on this server. Please sign in with Google.")
    email = body.email.strip().lower()
    # Demo sign-in has no password, so it may only ever reach public demo-domain sandbox accounts.
    if not settings.is_demo_email(email):
        raise HTTPException(
            status_code=403,
            detail=f"Instant Demo sign-in only accepts @{settings.demo_email_domain} sandbox emails. Please sign in with Google.",
        )
    user = db.query(User).filter(User.email == email).first()
    if user and user.google_sub:
        raise HTTPException(status_code=403, detail="This account is linked to Google. Please sign in with Google.")
    if not user:
        user = User(email=email, name=body.name.strip() or "Kanjoos User")
        db.add(user)
        db.commit()
        db.refresh(user)
    _ensure_default_mcp_rows(db, user)
    if body.seed_demo_data:
        seed_realistic_indian_data(db, user)
        db.refresh(user)

    token = create_access_token(user.id, user.email)
    response.set_cookie("kanjoos_token", token, httponly=True, samesite="lax", max_age=60 * 60 * 24 * 7)
    return AuthResponse(
        access_token=token,
        user=_serialize_user(user),
        google_oauth_configured=get_settings().google_oauth_configured,
    )


@router.post("/ws-ticket")
def issue_ws_ticket(user: User = Depends(get_current_user)) -> dict:
    """Exchange the session token for a 60-second WebSocket ticket (`?ticket=` on /api/sarvam/ws/*)."""
    return {"ticket": create_ws_ticket(user.id), "expires_in": WS_TICKET_TTL_SECONDS}


@router.get("/me", response_model=UserProfileOut)
def get_me(user: User = Depends(get_current_user)):
    return _serialize_user(user)


@router.patch("/onboarding", response_model=UserProfileOut)
def update_onboarding(
    body: OnboardingUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = body.model_dump(exclude_unset=True)
    first_goal_title = data.pop("first_goal_title", None)
    first_goal_target = data.pop("first_goal_target", None)

    for key, val in data.items():
        if hasattr(user, key):
            setattr(user, key, val)

    # Auto-derive sensible hourly time value from monthly income if not explicitly provided
    if "monthly_income" in data and "time_value_per_hour" not in data and user.monthly_income > 0:
        user.time_value_per_hour = round(max(100.0, user.monthly_income / 176.0), 0)

    if first_goal_title and first_goal_target:
        existing = db.query(GoalJar).filter(GoalJar.user_id == user.id, GoalJar.title == first_goal_title).first()
        if not existing:
            db.add(GoalJar(user_id=user.id, title=first_goal_title, target_amount=first_goal_target, icon="target"))

    db.commit()
    db.refresh(user)
    return _serialize_user(user)


@router.post("/seed-demo")
def seed_demo(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    seed_realistic_indian_data(db, user)
    return {"seeded": True, "user": _serialize_user(user)}


class ProfileUpdateIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)


class AccountResetIn(BaseModel):
    scope: str = Field(..., pattern="^(preferences|expenses|full)$")


@router.patch("/profile", response_model=UserProfileOut)
def update_profile(body: ProfileUpdateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.name = body.name.strip()
    db.commit()
    db.refresh(user)
    return _serialize_user(user)


@router.post("/reset")
def reset_account_or_preferences(
    body: AccountResetIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Segregated reset handler:
    - `preferences`: resets UI language, persona, city, transit, chillar & sale shield rules; preserves expenses/goals.
    - `expenses`: clears expenses, nudges, commute logs, udhaar & cool-off items; preserves preferences & goals.
    - `full`: resets all user data & preferences and re-opens clean onboarding.
    """
    if body.scope in {"preferences", "full"}:
        user.preferred_language = "en-IN"
        user.speech_style = "codemix"
        user.persona = "witty_friend"
        user.city = "Bengaluru"
        user.prefer_public_transit = True
        user.transit_preference = "smart_tradeoff"
        user.chillar_enabled = False
        user.chillar_round_to = 10
        user.sale_shield_active = False
        user.sale_shield_name = "Diwali / Big Billion Shield"
        user.sale_shield_cap = 5000.0
        user.sale_shield_spent = 0.0

    if body.scope in {"expenses", "full"}:
        db.query(Nudge).filter(Nudge.user_id == user.id).delete()
        db.query(CommuteLog).filter(CommuteLog.user_id == user.id).delete()
        db.query(UdhaarSplit).filter(UdhaarSplit.user_id == user.id).delete()
        db.query(CoolOffItem).filter(CoolOffItem.user_id == user.id).delete()
        for exp in db.query(Expense).filter(Expense.user_id == user.id).all():
            db.delete(exp)
        user.total_claimed_savings = 0.0
        user.chillar_total_swept = 0.0
        user.sale_shield_spent = 0.0

    if body.scope == "full":
        db.query(GoalJar).filter(GoalJar.user_id == user.id).delete()
        db.query(RecurringBill).filter(RecurringBill.user_id == user.id).delete()
        db.query(BulkGroceryItem).filter(BulkGroceryItem.user_id == user.id).delete()
        db.query(VaultDocument).filter(VaultDocument.user_id == user.id).delete()
        for grp in db.query(SharedGroup).filter(SharedGroup.user_id == user.id).all():
            db.delete(grp)
        user.kanjoos_xp = 0
        user.streak_days = 1
        user.monthly_income = 50000.0
        user.fixed_bills_total = 18000.0
        user.monthly_savings_target = 10000.0
        user.onboarding_completed = False

    db.commit()
    db.refresh(user)
    return {"reset": True, "scope": body.scope, "user": _serialize_user(user)}
