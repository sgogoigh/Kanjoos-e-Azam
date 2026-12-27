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

---

## Running the Test Suites

```bash
cd backend
# Offline unit, edge-case & FastAPI HTTP integration tests (34 tests)
.venv\Scripts\pytest -m "not live_sarvam" -v

# Live Sarvam AI integration + 23-language Pan-India suite (63 live tests!)
.venv\Scripts\pytest -m live_sarvam -v
```
