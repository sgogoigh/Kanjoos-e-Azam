"""Pydantic v2 API request and response schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator


# ── Auth & User ──────────────────────────────────────────────────────────────

class DemoAuthRequest(BaseModel):
    name: str = Field(default="Aarav Sharma", min_length=1, max_length=120)
    email: str = Field(default="aarav@kanjoos.app", min_length=3, max_length=255)
    seed_demo_data: bool = True


class UserProfileOut(BaseModel):
    id: str
    email: str
    name: str
    avatar_url: str | None = None
    preferred_language: str
    speech_style: str
    persona: str
    city: str
    detected_lat: float | None = None
    detected_lng: float | None = None
    prefer_public_transit: bool
    transit_preference: str
    max_extra_transit_mins: int
    min_transit_savings_inr: float
    monthly_income: float
    fixed_bills_total: float
    monthly_savings_target: float
    time_value_per_hour: float
    dietary_preference: str
    streak_days: int
    kanjoos_xp: int
    kanjoos_rank: str = "Fuzool Kharch"
    total_claimed_savings: float
    onboarding_completed: bool

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfileOut
    google_oauth_configured: bool = False


class OnboardingUpdate(BaseModel):
    name: str | None = None
    preferred_language: str | None = None
    speech_style: Literal["codemix", "native"] | None = None
    persona: Literal["strict_parent", "witty_friend", "calm_ca"] | None = None
    city: str | None = None
    detected_lat: float | None = None
    detected_lng: float | None = None
    prefer_public_transit: bool | None = None
    transit_preference: Literal["always_suggest", "smart_tradeoff", "metro_only", "comfort_first"] | None = None
    max_extra_transit_mins: int | None = Field(default=None, ge=0, le=90)
    min_transit_savings_inr: float | None = Field(default=None, ge=0, le=1000)
    monthly_income: float | None = Field(default=None, ge=0)
    fixed_bills_total: float | None = Field(default=None, ge=0)
    monthly_savings_target: float | None = Field(default=None, ge=0)
    time_value_per_hour: float | None = Field(default=None, ge=0)
    dietary_preference: Literal["veg", "non_veg", "egg", "any"] | None = None
    onboarding_completed: bool | None = None
    first_goal_title: str | None = None
    first_goal_target: float | None = Field(default=None, gt=0)


# ── Expenses, Line Items & Segregation ───────────────────────────────────────

class LineItemIn(BaseModel):
    item_name: str = Field(..., min_length=1, max_length=160)
    quantity: float = Field(default=1.0, gt=0)
    price: float = Field(..., ge=0)
    item_tier: Literal["need", "want", "impulse", "fee"] = "want"


class LineItemOut(LineItemIn):
    id: str
    model_config = {"from_attributes": True}


class UdhaarIn(BaseModel):
    friend_name: str = Field(..., min_length=1, max_length=120)
    amount_owed: float = Field(..., gt=0)


class UdhaarOut(BaseModel):
    id: str
    expense_id: str | None = None
    friend_name: str
    amount_owed: float
    status: str
    created_at: datetime
    model_config = {"from_attributes": True}


class CommuteContextIn(BaseModel):
    origin: str
    destination: str
    mode_taken: str = "auto"
    city: str | None = None


class ExpenseCreate(BaseModel):
    merchant: str = Field(..., min_length=1, max_length=160)
    description: str = ""
    amount: float = Field(..., gt=0)
    user_share_amount: float | None = Field(default=None, gt=0)
    category: str | None = None
    intent_tier: Literal["need", "want", "impulse"] | None = None
    source_modality: Literal["voice", "receipt", "sms", "manual"] = "manual"
    raw_input: str | None = None
    convenience_fee_total: float = Field(default=0.0, ge=0)
    is_split: bool = False
    occurred_at: datetime | None = None
    line_items: list[LineItemIn] = Field(default_factory=list)
    udhaar_friends: list[UdhaarIn] = Field(default_factory=list)
    commute: CommuteContextIn | None = None

    @field_validator("merchant")
    @classmethod
    def clean_merchant(cls, v: str) -> str:
        return v.strip()


class ExpenseShiftUpdate(BaseModel):
    category: str | None = None
    intent_tier: Literal["need", "want", "impulse"] | None = None
    triage_status: Literal["pending", "worth_it", "regret", "reviewed"] | None = None


class LineItemSplitUpdate(BaseModel):
    line_items: list[LineItemIn]


class ExpenseOut(BaseModel):
    id: str
    merchant: str
    description: str
    amount: float
    user_share_amount: float
    category: str
    intent_tier: str
    impulse_score: float
    prism_confidence: float
    source_modality: str
    convenience_fee_total: float
    is_split: bool
    triage_status: str
    occurred_at: datetime
    line_items: list[LineItemOut] = Field(default_factory=list)
    model_config = {"from_attributes": True}


class NudgeOut(BaseModel):
    id: str
    expense_id: str | None = None
    nudge_type: str
    title: str
    message: str
    message_localized: str | None = None
    potential_savings_inr: float
    status: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class ExpenseCreateResponse(BaseModel):
    expense: ExpenseOut
    nudge: NudgeOut | None = None
    commute_analysis: dict[str, Any] | None = None
    impulse_analysis: dict[str, Any] | None = None
    daily_budget: dict[str, Any]


class TextParseRequest(BaseModel):
    text: str = Field(..., min_length=2, max_length=4000)
    source_modality: Literal["voice", "sms", "manual"] = "manual"
    auto_save: bool = False
    use_sarvam: bool = True
    # Optional client idempotency key (mobile offline queue): a retried request saves nothing twice.
    client_request_id: str | None = Field(default=None, min_length=1, max_length=64, pattern=r"^[A-Za-z0-9-]+$")


class ParsedExpenseCandidate(BaseModel):
    merchant: str
    description: str = ""
    amount: float
    user_share_amount: float
    category: str
    intent_tier: Literal["need", "want", "impulse"] = "want"
    convenience_fee_total: float = 0.0
    is_split: bool = False
    line_items: list[LineItemIn] = Field(default_factory=list)
    udhaar_friends: list[UdhaarIn] = Field(default_factory=list)
    commute: CommuteContextIn | None = None
    sms_fingerprint: str | None = None


class TextParseResponse(BaseModel):
    raw_input: str
    redacted_input: str
    detected_language: str = "en-IN"
    candidates: list[ParsedExpenseCandidate]
    saved_expenses: list[ExpenseCreateResponse] = Field(default_factory=list)
    duplicates_skipped: int = 0
    sarvam_model_used: str = "heuristic"


# ── Transit / Dynamic City & Metro ───────────────────────────────────────────

class CityDetectRequest(BaseModel):
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    query_hint: str | None = None


class CommuteQueryRequest(BaseModel):
    origin: str = Field(..., min_length=2, max_length=160)
    destination: str = Field(..., min_length=2, max_length=160)
    city: str | None = None
    lat: float | None = None
    lng: float | None = None
    actual_auto_fare: float | None = Field(default=None, gt=0)
    mode_taken: Literal["auto", "cab", "rapido", "planned"] = "planned"
    log_as_expense: bool = False
    generate_voice_advice: bool = False


# ── Food MCP & Recipe Advisor ────────────────────────────────────────────────

class FoodCravingRequest(BaseModel):
    craving: str = Field(..., min_length=2, max_length=160)
    city: str | None = None
    area: str | None = None
    max_budget_inr: float | None = Field(default=None, gt=0)
    min_rating: float = Field(default=4.1, ge=1.0, le=5.0)
    dietary: Literal["veg", "non_veg", "egg", "any"] | None = None
    include_recipe: bool = True
    force_mode: Literal["auto", "live_mcp", "sandbox"] = "auto"


class MCPModeUpdate(BaseModel):
    mode: Literal["live_mcp", "sandbox"]
    server_url: str | None = None
    access_token: str | None = None


# ── Goal Jars, Bulk List, Recurring, Voice Coach ─────────────────────────────

class GoalJarCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    target_amount: float = Field(..., gt=0)
    icon: str = "piggy-bank"
    target_date: str | None = None


class GoalJarOut(BaseModel):
    id: str
    title: str
    icon: str
    target_amount: float
    current_saved: float
    progress_pct: float = 0.0
    target_date: str | None = None
    model_config = {"from_attributes": True}


class ClaimSavingsRequest(BaseModel):
    amount: float = Field(..., gt=0)
    reason: str = Field(..., min_length=2, max_length=200)
    goal_jar_id: str | None = None
    nudge_id: str | None = None


class BulkItemCreate(BaseModel):
    item_name: str = Field(..., min_length=1, max_length=160)
    estimated_price: float = Field(default=0.0, ge=0)
    added_from_merchant: str = "Quick-Commerce"


class RecurringBillCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    amount: float = Field(..., gt=0)
    category: str = "bills"
    billing_day: int = Field(default=1, ge=1, le=31)


class CoachChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)
    include_audio: bool = False
    language_code: str | None = None


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1500)
    language_code: str = "hi-IN"
    persona: Literal["strict_parent", "witty_friend", "calm_ca"] = "witty_friend"


class TranslateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    target_language_code: str = "hi-IN"
    source_language_code: str = "en-IN"
    codemix: bool = True
