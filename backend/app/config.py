"""Application settings loaded safely from root .env without exposing secrets."""

from functools import lru_cache
from pathlib import Path
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = ROOT_DIR / ".env"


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
    jwt_secret: str = "kanjoos-dev-jwt-secret-change-in-prod-32chars"
    jwt_algorithm: str = "HS256"
    jwt_expire_hours: int = 24 * 7
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/auth/google/callback"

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
    whatsapp_verify_token: str = "kanjoos_verify_token"

    @field_validator(
        "sarvam_api_key",
        "google_client_id",
        "google_client_secret",
        "jwt_secret",
        "splitwise_api_key",
        "smtp_password",
        "telegram_bot_token",
        mode="before",
    )
    @classmethod
    def strip_quotes(cls, v: object) -> str:
        if v is None:
            return ""
        return str(v).strip().strip('"').strip("'")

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
