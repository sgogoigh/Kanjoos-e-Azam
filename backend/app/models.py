"""SQLAlchemy ORM models for Kanjoos-e-Azam."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    name: Mapped[str] = mapped_column(String(120), default="Kanjoos User")
    avatar_url: Mapped[str | None] = mapped_column(String(500), nullable=True)

    # Localization & Voice Persona
    preferred_language: Mapped[str] = mapped_column(String(16), default="hi-IN")
    speech_style: Mapped[str] = mapped_column(String(16), default="codemix")  # codemix | native
    persona: Mapped[str] = mapped_column(String(32), default="witty_friend")  # strict_parent | witty_friend | calm_ca

    # Dynamic Location & Public Transit Preference
    city: Mapped[str] = mapped_column(String(64), default="Bengaluru")
    detected_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    detected_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    prefer_public_transit: Mapped[bool] = mapped_column(Boolean, default=True)
    transit_preference: Mapped[str] = mapped_column(
        String(32), default="smart_tradeoff"
    )  # always_suggest | smart_tradeoff | metro_only | comfort_first
    max_extra_transit_mins: Mapped[int] = mapped_column(Integer, default=15)
    min_transit_savings_inr: Mapped[float] = mapped_column(Float, default=60.0)

    # Financial Profile & Daily Safe-to-Spend
    monthly_income: Mapped[float] = mapped_column(Float, default=45000.0)
    fixed_bills_total: Mapped[float] = mapped_column(Float, default=18000.0)
    monthly_savings_target: Mapped[float] = mapped_column(Float, default=12000.0)
    time_value_per_hour: Mapped[float] = mapped_column(Float, default=250.0)
    dietary_preference: Mapped[str] = mapped_column(String(16), default="any")  # veg | non_veg | egg | any

    # Gamification
    streak_days: Mapped[int] = mapped_column(Integer, default=1)
    kanjoos_xp: Mapped[int] = mapped_column(Integer, default=50)
    total_claimed_savings: Mapped[float] = mapped_column(Float, default=0.0)
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False)

    # Sprint 2: Chillar Auto-Sweep, Festival Sale Shield, Voice Clone, Splitwise & Bot Links
    chillar_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    chillar_round_to: Mapped[int] = mapped_column(Integer, default=10)  # 10 | 50 | 100
    chillar_total_swept: Mapped[float] = mapped_column(Float, default=0.0)
    sale_shield_active: Mapped[bool] = mapped_column(Boolean, default=False)
    sale_shield_name: Mapped[str] = mapped_column(String(120), default="Festival Sale Shield")
    sale_shield_cap: Mapped[float] = mapped_column(Float, default=5000.0)
    sale_shield_spent: Mapped[float] = mapped_column(Float, default=0.0)
    cloned_voice_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    cloned_voice_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    voice_clone_consent: Mapped[bool] = mapped_column(Boolean, default=False)
    splitwise_api_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    splitwise_mode: Mapped[str] = mapped_column(String(24), default="sandbox")  # live | sandbox
    telegram_chat_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    whatsapp_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    expenses: Mapped[list[Expense]] = relationship(back_populates="user", cascade="all, delete-orphan")
    goal_jars: Mapped[list[GoalJar]] = relationship(back_populates="user", cascade="all, delete-orphan")
    nudges: Mapped[list[Nudge]] = relationship(back_populates="user", cascade="all, delete-orphan")
    udhaar_splits: Mapped[list[UdhaarSplit]] = relationship(back_populates="user", cascade="all, delete-orphan")
    recurring_bills: Mapped[list[RecurringBill]] = relationship(back_populates="user", cascade="all, delete-orphan")
    bulk_items: Mapped[list[BulkGroceryItem]] = relationship(back_populates="user", cascade="all, delete-orphan")
    mcp_connections: Mapped[list[MCPConnection]] = relationship(back_populates="user", cascade="all, delete-orphan")
    shared_groups: Mapped[list[SharedGroup]] = relationship(back_populates="user", cascade="all, delete-orphan")
    vault_documents: Mapped[list[VaultDocument]] = relationship(back_populates="user", cascade="all, delete-orphan")
    cooloff_items: Mapped[list[CoolOffItem]] = relationship(back_populates="user", cascade="all, delete-orphan")


class Expense(Base):
    __tablename__ = "expenses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)

    merchant: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(String(300), default="")
    amount: Mapped[float] = mapped_column(Float)
    user_share_amount: Mapped[float] = mapped_column(Float)
    category: Mapped[str] = mapped_column(String(48), default="other", index=True)
    intent_tier: Mapped[str] = mapped_column(String(24), default="want", index=True)  # need | want | impulse
    impulse_score: Mapped[float] = mapped_column(Float, default=0.0)
    prism_confidence: Mapped[float] = mapped_column(Float, default=0.0)

    source_modality: Mapped[str] = mapped_column(String(24), default="manual")  # voice | receipt | sms | manual
    raw_input: Mapped[str | None] = mapped_column(Text, nullable=True)
    convenience_fee_total: Mapped[float] = mapped_column(Float, default=0.0)
    is_split: Mapped[bool] = mapped_column(Boolean, default=False)
    triage_status: Mapped[str] = mapped_column(String(24), default="pending")  # pending | worth_it | regret | reviewed
    sms_fingerprint: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    external_source: Mapped[str | None] = mapped_column(String(32), nullable=True)  # splitwise | telegram | whatsapp | statement
    external_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    is_sale_spend: Mapped[bool] = mapped_column(Boolean, default=False)

    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    user: Mapped[User] = relationship(back_populates="expenses")
    line_items: Mapped[list[ExpenseLineItem]] = relationship(back_populates="expense", cascade="all, delete-orphan")
    commute_log: Mapped[CommuteLog | None] = relationship(back_populates="expense", uselist=False, cascade="all, delete-orphan")
    udhaar_splits: Mapped[list[UdhaarSplit]] = relationship(back_populates="expense", cascade="all, delete-orphan")


class ExpenseLineItem(Base):
    __tablename__ = "expense_line_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    expense_id: Mapped[str] = mapped_column(String(36), ForeignKey("expenses.id"), index=True)
    item_name: Mapped[str] = mapped_column(String(160))
    quantity: Mapped[float] = mapped_column(Float, default=1.0)
    price: Mapped[float] = mapped_column(Float)
    item_tier: Mapped[str] = mapped_column(String(24), default="want")  # need | want | impulse | fee

    expense: Mapped[Expense] = relationship(back_populates="line_items")


class CommuteLog(Base):
    __tablename__ = "commute_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    expense_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("expenses.id"), nullable=True, index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    city: Mapped[str] = mapped_column(String(64))
    origin: Mapped[str] = mapped_column(String(160))
    destination: Mapped[str] = mapped_column(String(160))
    mode_taken: Mapped[str] = mapped_column(String(32), default="auto")
    actual_fare: Mapped[float] = mapped_column(Float)
    actual_duration_mins: Mapped[int] = mapped_column(Integer, default=25)
    recommended_mode: Mapped[str] = mapped_column(String(64), default="metro")
    recommended_fare: Mapped[float] = mapped_column(Float, default=40.0)
    recommended_duration_mins: Mapped[int] = mapped_column(Integer, default=30)
    potential_savings_inr: Mapped[float] = mapped_column(Float, default=0.0)
    verdict: Mapped[str] = mapped_column(String(32), default="metro_wins")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    expense: Mapped[Expense | None] = relationship(back_populates="commute_log")


class Nudge(Base):
    __tablename__ = "nudges"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    expense_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("expenses.id"), nullable=True)
    nudge_type: Mapped[str] = mapped_column(String(48))  # quick_comm_impulse | food_mcp_alt | recipe | commute_metro
    title: Mapped[str] = mapped_column(String(200))
    message: Mapped[str] = mapped_column(Text)
    message_localized: Mapped[str | None] = mapped_column(Text, nullable=True)
    potential_savings_inr: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(24), default="pending")  # pending | accepted | dismissed
    metadata_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    user: Mapped[User] = relationship(back_populates="nudges")


class GoalJar(Base):
    __tablename__ = "goal_jars"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    icon: Mapped[str] = mapped_column(String(32), default="piggy-bank")
    target_amount: Mapped[float] = mapped_column(Float)
    current_saved: Mapped[float] = mapped_column(Float, default=0.0)
    target_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    user: Mapped[User] = relationship(back_populates="goal_jars")


class UdhaarSplit(Base):
    __tablename__ = "udhaar_splits"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    expense_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("expenses.id"), nullable=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    friend_name: Mapped[str] = mapped_column(String(120))
    amount_owed: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(24), default="pending")  # pending | settled
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    user: Mapped[User] = relationship(back_populates="udhaar_splits")
    expense: Mapped[Expense | None] = relationship(back_populates="udhaar_splits")


class RecurringBill(Base):
    __tablename__ = "recurring_bills"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    amount: Mapped[float] = mapped_column(Float)
    category: Mapped[str] = mapped_column(String(48), default="bills")
    billing_day: Mapped[int] = mapped_column(Integer, default=1)
    billing_cycle: Mapped[str] = mapped_column(String(24), default="monthly")  # monthly | quarterly | yearly
    expected_monthly_uses: Mapped[int] = mapped_column(Integer, default=4)
    logged_uses_this_month: Mapped[int] = mapped_column(Integer, default=0)
    fee_savings_this_month: Mapped[float] = mapped_column(Float, default=0.0)
    autopay_upi: Mapped[bool] = mapped_column(Boolean, default=True)
    status: Mapped[str] = mapped_column(String(24), default="active")  # active | paused | cancelled
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    user: Mapped[User] = relationship(back_populates="recurring_bills")


class SharedGroup(Base):
    __tablename__ = "shared_groups"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    external_splitwise_group_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    user: Mapped[User] = relationship(back_populates="shared_groups")
    members: Mapped[list[GroupMember]] = relationship(back_populates="group", cascade="all, delete-orphan")
    group_expenses: Mapped[list[GroupExpense]] = relationship(back_populates="group", cascade="all, delete-orphan")


class GroupMember(Base):
    __tablename__ = "group_members"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    group_id: Mapped[str] = mapped_column(String(36), ForeignKey("shared_groups.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    upi_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_self: Mapped[bool] = mapped_column(Boolean, default=False)

    group: Mapped[SharedGroup] = relationship(back_populates="members")


class GroupExpense(Base):
    __tablename__ = "group_expenses"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    group_id: Mapped[str] = mapped_column(String(36), ForeignKey("shared_groups.id"), index=True)
    description: Mapped[str] = mapped_column(String(200))
    amount: Mapped[float] = mapped_column(Float)
    paid_by_member: Mapped[str] = mapped_column(String(120))
    split_between_json: Mapped[str] = mapped_column(Text)  # JSON list of member names
    external_splitwise_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    synced_to_budget: Mapped[bool] = mapped_column(Boolean, default=False)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    group: Mapped[SharedGroup] = relationship(back_populates="group_expenses")


class VaultDocument(Base):
    __tablename__ = "vault_documents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    doc_type: Mapped[str] = mapped_column(String(32), default="warranty")  # warranty | medical_80d | rent_hra | invoice
    merchant: Mapped[str] = mapped_column(String(120), default="")
    amount: Mapped[float] = mapped_column(Float, default=0.0)
    purchase_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    warranty_expiry_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    source_language: Mapped[str] = mapped_column(String(16), default="hi-IN")
    extracted_text: Mapped[str] = mapped_column(Text, default="")
    translated_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    translated_language: Mapped[str | None] = mapped_column(String(16), nullable=True)
    sarvam_job_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    user: Mapped[User] = relationship(back_populates="vault_documents")


class CoolOffItem(Base):
    """Feature 1: 24-Hour 'Pause & Cool-Off' Anti-Impulse Cart Blocker."""

    __tablename__ = "cooloff_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    item_name: Mapped[str] = mapped_column(String(180))
    merchant: Mapped[str] = mapped_column(String(120), default="Online Store")
    amount: Mapped[float] = mapped_column(Float)
    category: Mapped[str] = mapped_column(String(48), default="shopping")
    reason: Mapped[str] = mapped_column(String(300), default="")
    impulse_regret_score: Mapped[float] = mapped_column(Float, default=0.75)
    regret_risk_label: Mapped[str] = mapped_column(String(24), default="high")  # high | medium | low
    prism_model: Mapped[str] = mapped_column(String(48), default="heuristic")
    cooloff_hours: Mapped[int] = mapped_column(Integer, default=24)
    status: Mapped[str] = mapped_column(String(24), default="cooling", index=True)  # cooling | resisted | bought
    parked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    unlock_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    saved_to_jar_id: Mapped[str | None] = mapped_column(String(36), nullable=True)

    user: Mapped[User] = relationship(back_populates="cooloff_items")


class BulkGroceryItem(Base):
    __tablename__ = "bulk_grocery_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    item_name: Mapped[str] = mapped_column(String(160))
    estimated_price: Mapped[float] = mapped_column(Float, default=0.0)
    added_from_merchant: Mapped[str] = mapped_column(String(80), default="Quick-Commerce")
    purchased: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    user: Mapped[User] = relationship(back_populates="bulk_items")


class MCPConnection(Base):
    __tablename__ = "mcp_connections"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True)
    provider: Mapped[str] = mapped_column(String(32))  # zomato | swiggy | instamart
    mode: Mapped[str] = mapped_column(String(24), default="sandbox")  # live_mcp | sandbox
    server_url: Mapped[str] = mapped_column(String(300))
    oauth_connected: Mapped[bool] = mapped_column(Boolean, default=False)
    access_token: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    user: Mapped[User] = relationship(back_populates="mcp_connections")
