"""Food & Craving Optimizer (Zomato/Swiggy MCP + Toggleable Sandbox + Easy Recipes) routes."""

from __future__ import annotations

from urllib.parse import urlencode
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth.security import create_oauth_state, get_current_user, verify_oauth_state
from app.config import get_settings
from app.database import get_db
from app.engines.food_mcp import optimize_food_craving
from app.models import MCPConnection, User
from app.schemas import FoodCravingRequest, MCPModeUpdate

router = APIRouter(prefix="/api/food", tags=["food-mcp"])


def _configured_mcp_url(provider: str) -> str:
    """The only MCP server URL the backend will connect to for a provider (SSRF allowlist)."""
    settings = get_settings()
    return {
        "zomato": settings.zomato_mcp_url,
        "swiggy": settings.swiggy_mcp_url,
        "instamart": settings.swiggy_instamart_mcp_url,
    }.get(provider, "")


def _get_or_init_mcp_rows(db: Session, user: User) -> list[MCPConnection]:
    rows = db.query(MCPConnection).filter(MCPConnection.user_id == user.id).all()
    if not rows:
        settings = get_settings()
        rows = [
            MCPConnection(user_id=user.id, provider="zomato", mode="sandbox", server_url=settings.zomato_mcp_url, oauth_connected=False),
            MCPConnection(user_id=user.id, provider="swiggy", mode="sandbox", server_url=settings.swiggy_mcp_url, oauth_connected=False),
            MCPConnection(user_id=user.id, provider="instamart", mode="sandbox", server_url=settings.swiggy_instamart_mcp_url, oauth_connected=False),
        ]
        db.add_all(rows)
        db.commit()
    return rows


@router.get("/mcp/connections")
def list_mcp_connections(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = _get_or_init_mcp_rows(db, user)
    return {
        "connections": [
            {
                "provider": r.provider,
                "mode": r.mode,
                "server_url": r.server_url,
                "oauth_connected": r.oauth_connected,
                "has_token": bool(r.access_token),
            }
            for r in rows
        ]
    }


@router.patch("/mcp/{provider}")
def update_mcp_connection(
    provider: str,
    body: MCPModeUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if provider not in {"zomato", "swiggy", "instamart"}:
        raise HTTPException(status_code=400, detail="Provider must be zomato, swiggy, or instamart")
    _get_or_init_mcp_rows(db, user)
    conn = db.query(MCPConnection).filter(MCPConnection.user_id == user.id, MCPConnection.provider == provider).first()
    if not conn:
        raise HTTPException(status_code=404, detail="MCP connection not found")
    if body.server_url and body.server_url.strip() != _configured_mcp_url(provider):
        raise HTTPException(status_code=400, detail="server_url must match the server-configured MCP URL for this provider")
    conn.mode = body.mode
    if body.server_url:
        conn.server_url = body.server_url.strip()
    if body.access_token is not None:
        conn.access_token = body.access_token.strip() or None
        conn.oauth_connected = bool(conn.access_token)
    db.commit()
    return {
        "provider": conn.provider,
        "mode": conn.mode,
        "server_url": conn.server_url,
        "oauth_connected": conn.oauth_connected,
    }


@router.get("/mcp/oauth/{provider}/start")
def start_mcp_oauth(provider: str, user: User = Depends(get_current_user)):
    """Generate a live MCP OAuth authorization URL for Zomato or Swiggy Builders Club."""
    if provider not in {"zomato", "swiggy", "instamart"}:
        raise HTTPException(status_code=400, detail="Unsupported MCP provider")
    settings = get_settings()
    state = create_oauth_state(platform="web", provider=f"mcp_{provider}", user_id=user.id)
    callback_uri = f"{settings.backend_url.rstrip('/')}/api/food/mcp/oauth/{provider}/callback"
    base_auth = settings.zomato_oauth_authorize_url if provider == "zomato" else f"{settings.swiggy_mcp_url.rstrip('/')}/oauth/authorize"
    authorize_url = f"{base_auth}?{urlencode({'response_type': 'code', 'redirect_uri': callback_uri, 'state': state, 'scope': 'menu:read cart:read'})}"
    return {
        "provider": provider,
        "authorize_url": authorize_url,
        "callback_uri": callback_uri,
        "sandbox_available": True,
        "note": "Complete provider OAuth to enable live MCP menu lookups, or toggle Sandbox mode for instant local comparisons.",
    }


@router.get("/mcp/oauth/{provider}/callback")
def mcp_oauth_callback(
    provider: str,
    code: str = Query(...),
    state: str = Query(...),
    db: Session = Depends(get_db),
):
    verify_oauth_state(state, expected_provider=f"mcp_{provider}")
    # An authorization code is not an access token. Token exchange is not implemented, so nothing
    # is stored and the connection stays in sandbox mode.
    return {
        "connected": False,
        "provider": provider,
        "mode": "sandbox",
        "detail": "token exchange not implemented; use sandbox",
    }


@router.post("/optimize")
async def optimize_craving(
    body: FoodCravingRequest,
    use_sarvam: bool = Query(default=True),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = _get_or_init_mcp_rows(db, user)
    conn_map = {
        r.provider: {"mode": r.mode, "server_url": _configured_mcp_url(r.provider) or r.server_url, "access_token": r.access_token}
        for r in rows
    }
    return await optimize_food_craving(
        craving=body.craving,
        city=body.city or user.city,
        area=body.area,
        min_rating=body.min_rating,
        dietary=body.dietary or user.dietary_preference,
        max_budget_inr=body.max_budget_inr,
        include_recipe=body.include_recipe,
        language_code=user.preferred_language,
        speech_style=user.speech_style,
        mcp_connections=conn_map,
        force_mode=body.force_mode,
        use_sarvam=use_sarvam,
    )
