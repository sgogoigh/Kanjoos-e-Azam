# Kanjoos-e-Azam

> **Your witty, multilingual Indian money-buddy** that tracks every UPI rupee effortlessly, stops quick-commerce impulse spends gently (*"Was that really necessary?"*), beats auto fares with live Metro trade-off math, and finds cheaper Zomato/Swiggy dishes & 15-minute recipes — powered **100% by Sarvam AI**.

---

## Documentation Hub

Start at **[docs/INDEX.md](docs/INDEX.md)** for the full reading guide:
- [docs/PLAN.md](docs/PLAN.md) — Master product vision & locked architecture decisions
- [docs/FEATURES.md](docs/FEATURES.md) — Complete feature catalog (`F-01` – `F-24`) & Web/Mobile parity matrix
- [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) — Technical architecture, DB schema, OAuth, MCP, 4-Metro Dijkstra math & Capacitor mobile guide
- [docs/DESIGN.md](docs/DESIGN.md) — Warm Indian fintech UI/UX design system & Indic typography
- [docs/SARVAM_MODELS.md](docs/SARVAM_MODELS.md) — Empirically verified Sarvam AI endpoints, speaker maps & dynamic prompts
- [docs/USE_CASES.md](docs/USE_CASES.md) — Real-life Indian user journeys & edge cases
- [docs/TESTING.md](docs/TESTING.md) — Comprehensive test matrices & live results log
- [CHANGELOG.md](CHANGELOG.md) — Full sprint changelog

---

## Quick Start (Local Website + PWA + FastAPI Backend)

### 1. Environment Setup
Copy `.env.example` to `.env` at the repo root and set `SARVAM_API_KEY` (plus optional `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` for live Google Sign-In — Instant Demo Sign-In works out of the box without Google keys).

### 2. Run the FastAPI Backend (`http://localhost:8000`)
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 3. Run the Next.js Website & Installable PWA (`http://localhost:3000`)
```bash
cd web
pnpm install   # or npm install
pnpm run dev
```

### 4. Run the Native Mobile App (`mobile/` — Expo React Native)
See [docs/MOBILE_APP.md](docs/MOBILE_APP.md) for full architecture, permissions & APK/IPA build instructions:
```bash
cd mobile
pnpm install
npx expo start
```
Scan the QR code in **Expo Go** on Android or iOS, and set your Backend LAN URL (e.g., `http://<your-lan-ip>:8000` with `uvicorn app.main:app --host 0.0.0.0 --port 8000`).

### 5. Capacitor static export (optional)
`web/capacitor.config.ts` packages `web/out/`, which only a static export writes:
```powershell
cd web
$env:NEXT_OUTPUT_EXPORT="1"; $env:NEXT_PUBLIC_API_URL="https://<api-host>"; pnpm build; npx cap sync
```
Without `NEXT_OUTPUT_EXPORT=1`, `pnpm build` / `next start` behave as before.

---

## Data Sources & Demo Accounts

- **Food MCP (Zomato/Swiggy)** shows **sandbox data** unless a provider connection is live (`DEFAULT_MCP_MODE=sandbox`;
  MCP OAuth token exchange is not implemented, so connections stay in sandbox).
- **Splitwise** shows **sandbox data** unless the user saves their own Splitwise API key and switches to live mode.
- **Instant Demo Sign-In** only accepts `@kanjoos.app` emails (configurable). These accounts are **public, shared
  sandboxes**: do not enter real data. Voice cloning is disabled and statements are preview-only for them.

## Security & Configuration

All variables are read from the root `.env` (see `backend/app/config.py`). Development defaults keep the local demo
working; `APP_ENV=production` turns on the strict checks.

| Variable | Dev default | Effect |
| :--- | :--- | :--- |
| `APP_ENV` | `development` | `production` refuses to start with the default `JWT_SECRET` (or one shorter than 32 chars) or the default `WHATSAPP_VERIFY_TOKEN`; the server `SPLITWISE_API_KEY` is used as a fallback only in `development` |
| `DEMO_LOGIN_ENABLED` | `true` | `false` makes `POST /api/auth/demo` return 403 |
| `DEMO_EMAIL_DOMAIN` | `kanjoos.app` | Demo sign-in accepts only this domain and never an account linked to Google |
| `TELEGRAM_WEBHOOK_SECRET` | empty | Empty: Telegram webhook answers 503. Set it and pass it as `secret_token` to `setWebhook` |
| `WHATSAPP_APP_SECRET` | empty | Empty: WhatsApp webhook answers 503. Otherwise `X-Hub-Signature-256` must match |
| `SARVAM_USER_RPM` | `20` | Per-user requests/minute on paid Sarvam routes and WebSocket opens (429) |
| `SARVAM_DAILY_CALL_CAP` | `2000` | Server-wide Sarvam calls per IST day, retries included (429 once reached; `0` disables) |

- Paid Sarvam routes require sign-in; WebSockets take a 60-second ticket from `POST /api/auth/ws-ticket`
  (`?ticket=`), not the session token.
- The rate limit and daily cap are in-process: run the API with **one worker**.
- Uploads: 10 MiB audio, 8 MiB receipts; a dictate/call socket closes after 10 MiB of audio or 300 s.
- Bots link only to users whose `telegram_chat_id` / `whatsapp_phone` is set; unknown senders log nothing.
- Statements are emailed only to the signed-in user's own address. `GET /ready` checks the database.

---

## Running the Test Suites

```bash
cd backend
# Offline unit, edge-case & FastAPI HTTP integration tests (144 tests, no network)
.venv\Scripts\pytest -m "not live_sarvam" -v

# Live Sarvam AI integration + 23-language Pan-India suite (70 live tests; needs SARVAM_API_KEY + network)
.venv\Scripts\pytest -m live_sarvam -v
```
Offline tests are hermetic: `tests/conftest.py` blanks the Sarvam, Splitwise, SMTP and webhook secrets loaded from
`.env` for every test not marked `live_sarvam`, so no external service is called.
