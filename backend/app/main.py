"""Kanjoos-e-Azam FastAPI Application Entrypoint."""

from __future__ import annotations

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.config import get_settings
from app import database
from app.database import init_db
from app.routers import auth, coach_sarvam, expenses, food, sprint2, transit


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Kanjoos-e-Azam API",
        description="Multilingual Indian expense tracker, daily Safe-to-Spend coach, and real-time savings advisor powered 100% by Sarvam AI.",
        version="0.1.0",
        lifespan=lifespan,
    )

    allowed_origins = [
        settings.frontend_url,
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "capacitor://localhost",
        "http://localhost",
        "https://localhost",
    ]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth.router)
    app.include_router(expenses.router)
    app.include_router(transit.router)
    app.include_router(food.router)
    app.include_router(coach_sarvam.router)
    app.include_router(sprint2.router)

    @app.get("/health")
    def health():
        return {
            "status": "ok",
            "app": "Kanjoos-e-Azam",
            "sarvam_configured": settings.sarvam_configured,
            "google_oauth_configured": settings.google_oauth_configured,
        }

    @app.get("/ready")
    def ready():
        """Readiness: 200 only when the database answers `SELECT 1` (unlike /health, which never touches it)."""
        try:
            with database.SessionLocal() as db:
                db.execute(text("SELECT 1"))
        except Exception:
            return JSONResponse(status_code=503, content={"status": "unavailable", "database": "unreachable"})
        return {"status": "ready", "database": "ok"}

    return app


app = create_app()
