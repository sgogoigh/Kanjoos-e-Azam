"""Authentication (Live Google Sign-In OAuth 2.0 + Instant Demo) & Onboarding routes."""

from __future__ import annotations

from urllib.parse import urlencode
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.auth.security import (
    build_google_authorize_url,
    create_access_token,
    exchange_google_code,
    get_current_user,
    verify_oauth_state,
)
from app.config import get_settings
from app.data.demo_seed import seed_realistic_indian_data
from app.database import get_db
from app.engines.budget import get_kanjoos_rank
from app.models import GoalJar, MCPConnection, User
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
        redirect_url = f"{settings.frontend_url.rstrip('/')}/auth/callback?{urlencode({'token': token})}"

    resp = RedirectResponse(url=redirect_url, status_code=302)
    resp.set_cookie("kanjoos_token", token, httponly=True, samesite="lax", max_age=60 * 60 * 24 * 7)
    return resp


@router.post("/demo", response_model=AuthResponse)
def demo_sign_in(body: DemoAuthRequest, response: Response, db: Session = Depends(get_db)):
    email = body.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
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
