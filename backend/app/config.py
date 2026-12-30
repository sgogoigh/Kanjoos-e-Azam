"""Application settings loaded safely from root .env without exposing secrets."""

from functools import lru_cache
from pathlib import Path
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = ROOT_DIR / ".env"

# Development defaults that must never be used when APP_ENV=production (see Settings._production_guard).
DEFAULT_JWT_SECRET = "kanjoos-dev-jwt-secret-change-in-prod-32chars"
DEFAULT_WHATSAPP_VERIFY_TOKEN = "kanjoos_verify_token"
MIN_PRODUCTION_JWT_SECRET_LEN = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE) if ENV_FILE.exists() else None,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Sarvam AI
    sarvam_api_key: str = ""
    sarvam_base_url: str = "https://api.sarvam.ai"

    # App & DB
    app_env: str = "development"
    database_url: str = f"sqlite:///{(ROOT_DIR / 'backend' / 'kanjoos.db').as_posix()}"
    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"

    # Auth & Google OAuth 2.0 / OIDC
    jwt_secret: str = DEFAULT_JWT_SECRET
    jwt_algorithm: str = "HS256"
    jwt_expire_hours: int = 24 * 7
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/auth/google/callback"

    # Instant Demo sign-in: only emails in the demo domain are accepted; those accounts are
    # public, shared sandboxes (no voice cloning, no SMTP delivery).
    demo_login_enabled: bool = True
    demo_email_domain: str = "kanjoos.app"

    # Paid Sarvam usage guards (in-process; run the API with a single worker)
    sarvam_user_rpm: int = 20
    sarvam_daily_call_cap: int = 2000

    # MCP Endpoints (Zomato & Swiggy Builders Club)
    zomato_mcp_url: str = "https://mcp-server.zomato.com/mcp"
    zomato_oauth_authorize_url: str = "https://mcp-server.zomato.com/oauth/authorize"
    swiggy_mcp_url: str = "http://localhost:3100/mcp"
    swiggy_instamart_mcp_url: str = "http://localhost:3101/mcp"
    default_mcp_mode: str = "sandbox"

    # Splitwise Live API v3.0
    splitwise_api_base: str = "https://secure.splitwise.com/api/v3.0"
    splitwise_api_key: str = ""

    # SMTP Email Delivery for Purpose-Annotated Statements
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""

    # WhatsApp & Telegram Bot Webhooks
    telegram_bot_token: str = ""
    whatsapp_verify_token: str = DEFAULT_WHATSAPP_VERIFY_TOKEN
    # Webhooks fail closed (503) while these are empty.
    telegram_webhook_secret: str = ""
    whatsapp_app_secret: str = ""

    @field_validator(
        "sarvam_api_key",
        "google_client_id",
        "google_client_secret",
        "jwt_secret",
        "splitwise_api_key",
        "smtp_password",
        "telegram_bot_token",
        "telegram_webhook_secret",
        "whatsapp_app_secret",
        mode="before",
    )
    @classmethod
    def strip_quotes(cls, v: object) -> str:
        if v is None:
            return ""
        return str(v).strip().strip('"').strip("'")

    @model_validator(mode="after")
    def _production_guard(self) -> "Settings":
        """Refuse to start in production with development secrets."""
        if self.is_production:
            if self.jwt_secret == DEFAULT_JWT_SECRET or len(self.jwt_secret) < MIN_PRODUCTION_JWT_SECRET_LEN:
                raise ValueError(
                    f"APP_ENV=production requires JWT_SECRET to be set to a random value of at least "
                    f"{MIN_PRODUCTION_JWT_SECRET_LEN} characters (the development default is refused)."
                )
            if self.whatsapp_verify_token == DEFAULT_WHATSAPP_VERIFY_TOKEN:
                raise ValueError("APP_ENV=production requires WHATSAPP_VERIFY_TOKEN to be changed from its default.")
        return self

    @property
    def is_production(self) -> bool:
        return self.app_env.strip().lower() == "production"

    @property
    def is_development(self) -> bool:
        return self.app_env.strip().lower() == "development"

    def is_demo_email(self, email: str | None) -> bool:
        domain = self.demo_email_domain.strip().lower().lstrip("@")
        return bool(email and domain and email.strip().lower().endswith(f"@{domain}"))

    @property
    def smtp_configured(self) -> bool:
        return bool(self.smtp_host and self.smtp_user and self.smtp_password)

    @property
    def google_oauth_configured(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    @property
    def sarvam_configured(self) -> bool:
        return bool(self.sarvam_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
