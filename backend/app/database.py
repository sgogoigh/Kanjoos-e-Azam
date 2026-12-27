"""SQLAlchemy database engine and session lifecycle."""

from collections.abc import Generator
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def _build_engine(database_url: str):
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    return create_engine(database_url, connect_args=connect_args, future=True)


settings = get_settings()
engine = _build_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def _auto_migrate_sqlite_columns() -> None:
    """Safely add new Sprint 2 columns to an existing SQLite DB without data loss."""
    if not str(engine.url).startswith("sqlite"):
        return
    insp = inspect(engine)
    existing_tables = set(insp.get_table_names())
    migrations: list[tuple[str, str, str]] = [
        ("users", "chillar_enabled", "BOOLEAN DEFAULT 1"),
        ("users", "chillar_round_to", "INTEGER DEFAULT 10"),
        ("users", "chillar_total_swept", "FLOAT DEFAULT 0.0"),
        ("users", "sale_shield_active", "BOOLEAN DEFAULT 0"),
        ("users", "sale_shield_name", "VARCHAR(120) DEFAULT 'Festival Sale Shield'"),
        ("users", "sale_shield_cap", "FLOAT DEFAULT 5000.0"),
        ("users", "sale_shield_spent", "FLOAT DEFAULT 0.0"),
        ("users", "cloned_voice_id", "VARCHAR(160)"),
        ("users", "cloned_voice_name", "VARCHAR(120)"),
        ("users", "voice_clone_consent", "BOOLEAN DEFAULT 0"),
        ("users", "splitwise_api_key", "TEXT"),
        ("users", "splitwise_mode", "VARCHAR(24) DEFAULT 'sandbox'"),
        ("users", "telegram_chat_id", "VARCHAR(64)"),
        ("users", "whatsapp_phone", "VARCHAR(32)"),
        ("expenses", "external_source", "VARCHAR(32)"),
        ("expenses", "external_id", "VARCHAR(128)"),
        ("expenses", "is_sale_spend", "BOOLEAN DEFAULT 0"),
        ("recurring_bills", "billing_cycle", "VARCHAR(24) DEFAULT 'monthly'"),
        ("recurring_bills", "expected_monthly_uses", "INTEGER DEFAULT 4"),
        ("recurring_bills", "logged_uses_this_month", "INTEGER DEFAULT 0"),
        ("recurring_bills", "fee_savings_this_month", "FLOAT DEFAULT 0.0"),
        ("recurring_bills", "autopay_upi", "BOOLEAN DEFAULT 1"),
        ("recurring_bills", "status", "VARCHAR(24) DEFAULT 'active'"),
    ]
    with engine.begin() as conn:
        for table, col, ddl in migrations:
            if table not in existing_tables:
                continue
            cols = {c["name"] for c in insp.get_columns(table)}
            if col not in cols:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}"))


def init_db() -> None:
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _auto_migrate_sqlite_columns()


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
