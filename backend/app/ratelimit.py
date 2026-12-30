"""In-process per-user sliding-window rate limit for paid Sarvam routes.

State lives in this process only, so the API must run with a single worker for the limit to hold
(see docs/DEPLOYMENT_PLAN.md). No external dependency (Redis) is used by design.
"""

from __future__ import annotations

import math
import threading
import time
from collections import deque

from fastapi import Depends, HTTPException

from app.auth.security import get_current_user
from app.config import get_settings
from app.models import User

WINDOW_SECONDS = 60.0


class SlidingWindowLimiter:
    def __init__(self, window_seconds: float = WINDOW_SECONDS) -> None:
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, now: float | None = None) -> float | None:
        """Record one hit for `key`. Return None if allowed, else seconds until the next slot frees."""
        if limit <= 0:
            return None
        now = time.monotonic() if now is None else now
        with self._lock:
            window = self._hits.setdefault(key, deque())
            cutoff = now - self.window_seconds
            while window and window[0] <= cutoff:
                window.popleft()
            if len(window) >= limit:
                return max(0.0, window[0] + self.window_seconds - now)
            window.append(now)
            # keep memory bounded: drop idle keys opportunistically
            if len(self._hits) > 10_000:
                for k in [k for k, v in self._hits.items() if not v or v[-1] <= cutoff]:
                    self._hits.pop(k, None)
            return None

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


sarvam_limiter = SlidingWindowLimiter()


def reset_all_limits() -> None:
    sarvam_limiter.reset()


def check_sarvam_quota(user_id: str) -> float | None:
    """Charge one paid-route request for `user_id`; return Retry-After seconds when over SARVAM_USER_RPM."""
    return sarvam_limiter.hit(user_id, get_settings().sarvam_user_rpm)


def sarvam_user_quota(user: User = Depends(get_current_user)) -> User:
    """FastAPI dependency: authenticated user + per-user requests-per-minute limit on paid Sarvam routes."""
    retry_after = check_sarvam_quota(user.id)
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail=f"Too many voice/AI requests. Limit is {get_settings().sarvam_user_rpm} per minute; retry shortly.",
            headers={"Retry-After": str(max(1, math.ceil(retry_after)))},
        )
    return user


# ── Upload size caps (read at most cap + 1 bytes, never the whole stream) ────

MAX_AUDIO_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_RECEIPT_UPLOAD_BYTES = 8 * 1024 * 1024


async def read_upload_capped(file, max_bytes: int, label: str = "Upload") -> bytes:
    """Read an UploadFile up to `max_bytes`; raise 413 when it is larger."""
    data = await file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(status_code=413, detail=f"{label} exceeds the {max_bytes // (1024 * 1024)}MB limit")
    return data


# ── WebSocket session limits ──────────────────────────────────────────────────

MAX_WS_AUDIO_BYTES = 10 * 1024 * 1024
MAX_WS_SESSION_SECONDS = 300.0
WS_CLOSE_UNAUTHORIZED = 4401
WS_CLOSE_RATE_LIMITED = 4429
WS_CLOSE_TOO_BIG = 1009


class WSAudioBudget:
    """Per-session cap on streamed audio (10 MiB) and duration (300 s) for dictate / call sockets."""

    def __init__(self, max_bytes: int = MAX_WS_AUDIO_BYTES, max_seconds: float = MAX_WS_SESSION_SECONDS) -> None:
        self.max_bytes = max_bytes
        self.max_seconds = max_seconds
        self.started = time.monotonic()
        self.bytes_seen = 0

    def add(self, n_bytes: int) -> bool:
        """Count audio bytes; return False once the session is over its byte or time budget."""
        self.bytes_seen += max(0, n_bytes)
        return self.bytes_seen <= self.max_bytes and (time.monotonic() - self.started) <= self.max_seconds
