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

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    expenses: Mapped[list[Expense]] = relationship(back_populates="user", cascade="all, delete-orphan")
    goal_jars: Mapped[list[GoalJar]] = relationship(back_populates="user", cascade="all, delete-orphan")
    nudges: Mapped[list[Nudge]] = relationship(back_populates="user", cascade="all, delete-orphan")
    udhaar_splits: Mapped[list[UdhaarSplit]] = relationship(back_populates="user", cascade="all, delete-orphan")
    recurring_bills: Mapped[list[RecurringBill]] = relationship(back_populates="user", cascade="all, delete-orphan")
    bulk_items: Mapped[list[BulkGroceryItem]] = relationship(back_populates="user", cascade="all, delete-orphan")
    mcp_connections: Mapped[list[MCPConnection]] = relationship(back_populates="user", cascade="all, delete-orphan")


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
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    user: Mapped[User] = relationship(back_populates="recurring_bills")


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
