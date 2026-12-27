# Changelog — Kanjoos-e-Azam

All notable progress, documentation updates, features, architectural changes, and verified test runs are documented here.

---

## [Unreleased] — Sprint 1 (2026-12-27)

### Added — Native Mobile App (`mobile/` — Expo React Native) & Pan-India 23-Language Hardening
- **Native Mobile App Blueprint & Implementation ([docs/MOBILE_APP.md](docs/MOBILE_APP.md), `mobile/`):**
  - Scaffolded full Expo SDK 52 + React Native + TypeScript native mobile app (`mobile/App.tsx`, `app.json`, `src/lib/api.ts`, `src/lib/audio.ts`, `src/theme/colors.ts`) sharing the live FastAPI backend.
  - Built all 6 native mobile screens with real device hardware hooks:
    - `AuthOnboardingScreen.tsx` — Live Google OAuth (`expo-web-browser` + `kanjoos://auth/callback`), SecureStore JWT, Instant Demo Sign-In, configurable LAN backend URL, 22-Language picker with authentic regional voice previews (`expo-av`), native GPS city detection (`expo-location`), and Public Transit Preference.
    - `DashboardScreen.tsx` — Daily Safe-to-Spend hero, native Mic voice expense recording (`expo-av` → `saaras:v4`), native Camera & Gallery receipt scanning (`expo-image-picker` → `sarvam-vision`), haptic Claim Savings (`expo-haptics`), and spoken nudges.
    - `BucketsScreen.tsx`, `FoodMCPScreen.tsx`, `TransitScreen.tsx`, and `CoachScreen.tsx` — full feature parity with Web.
  - Verified `mobile/` with `tsc --noEmit` (**0 errors**).
- **Eliminated Hinglish Bias Across Backend & Web:**
  - Added authentic persona voice samples & localized quick-capture examples across 12 major Indian languages (`ta-IN`, `te-IN`, `kn-IN`, `bn-IN`, `mr-IN`, `gu-IN`, `ml-IN`, `pa-IN`, `od-IN`, `as-IN`, `hi-IN`, `en-IN`).
  - Expanded Pan-India Fintech Pronunciation Dictionary (`KANJOOS_PRONUNCIATION_DICTIONARY`) across 8 Indic scripts (`en`, `hi`, `ta`, `te`, `kn`, `bn`, `mr`, `gu`) and added regional number/currency slang & pharmacy keywords across South/East/West Indian languages.
- **Extensive 56-Case Live 23-Language Sarvam Test Suite (`backend/tests/test_sarvam_multilingual_live.py`):**
  - Caught & fixed 3 real multilingual edge cases (Tamil expense merging in `sarvam-105b`, Tamil/Kannada pharmacy classification in `sarvam-prism`, and Assamese `as-IN` script fallback for `/text-lid`).
  - **All 56 / 56** live multilingual tests passed in `41.36s` (**97 / 97 total backend tests passing!**).

### Added — Real-Time Sarvam Streaming (`dictate_streaming`, `text_to_speech_streaming`), `bulbul:v4-flash` & Pronunciation Dictionary
- Upgraded `SarvamGateway` (`backend/app/sarvam/client.py`, `languages.py`) to use `AsyncSarvamAI`:
  - **Custom Indian Fintech Pronunciation Dictionary (`pronunciation_dictionary`):** Idempotently syncs pronunciations for `Kanjoos-e-Azam`, `UPI`, `Udhaar`, `Munim-ji`, `Blinkit`, `Zepto`, `Instamart`, `Indiranagar`, `Koramangala`, `Hauz Khas`, `BKC`, `Ameerpet`, `HITEC City`, `DMRC`, `HMRL` and attaches `dict_id` across REST, HTTP Streaming, and WebSocket TTS.
  - **Expressive `bulbul:v4-flash` Regional Personas:** Upgraded voice presets across Hindi, Indian English/Hinglish banking & companion voices, Bengali, Kannada, Marathi, Gujarati, Punjabi, Tamil, Telugu, and Assamese with automatic `bulbul:v3` fallback.
  - **Real-Time Streaming Endpoints (`coach_sarvam.py`):** `POST /api/sarvam/tts/stream`, `WS /api/sarvam/ws/tts`, `WS /api/sarvam/ws/dictate` (with `DictateConfigUpdate` Indian app/metro vocabulary), and `GET/POST /api/sarvam/pronunciation-dictionary`.
  - **Strict JSON Mode:** Added `response_format={"type": "json_object"}` in `SarvamGateway.chat_json`.
- Upgraded Frontend (`CaptureBar.tsx`, `platform.ts`, `page.tsx`, `FoodMCPPanel.tsx`) with **Live Stream Dictation** (16kHz PCM16 WebSocket streaming words live into the input) and low-latency streaming MP3 TTS playback.
- Added [docs/NEXT_FEATURES.md](docs/NEXT_FEATURES.md) for interactive Sprint 2 feature prioritization.
- Verified **41 / 41** backend tests (**34** offline + **7** live Sarvam AI integration tests including live Pronunciation Dictionary, HTTP/WS TTS streaming, and real-time Dictate Streaming WebSocket) + clean `next build`.

### Added — Official `sarvamai` Python SDK & Quickstart Verification
- Installed official `sarvamai>=0.1.52` SDK in `backend/.venv` and added it to `backend/requirements.txt`.
- Added minimal `backend/scripts/sarvam_quickstart.py` using `SarvamAI` + `sarvam-105b-conversations` reading `SARVAM_API_KEY` safely from `.env` and verified live Hinglish output.
- Documented newly inspected SDK modules (`dictate_streaming`, `text_to_speech_streaming`, `pronunciation_dictionary`, `response_format`) in `docs/SARVAM_MODELS.md`.

### Added — Next.js 15 Website + Installable PWA + Capacitor Mobile Frontend
- **Dual-Platform Web + Mobile App Architecture (`web/`):**
  - Mobile-first Next.js 15 (TypeScript, Tailwind CSS v4) PWA with `public/manifest.json`, offline shell `public/sw.js`, and pre-configured `capacitor.config.ts` (`@capacitor/core`, `@capacitor/cli`) for Android/iOS native builds.
  - **Auth & 4-Step Multilingual Onboarding (`AuthOnboardingModal.tsx`, `app/auth/callback/page.tsx`):** Live Google Sign-In OAuth button + 1-click Instant Demo Sign-In, 22 Indian languages + English selector, Code-Mix toggle, 3 coach personas with live Sarvam `bulbul` voice previews, live Daily Safe-to-Spend calculator, dynamic GPS city detection, and **Prefer Metro / Public Transit** controls.
  - **Multi-Modal Capture (`CaptureBar.tsx`):** Live microphone recording (`saaras:v4` -> `sarvam-105b` -> `sarvam-prism`), Hinglish multi-expense text bar, Receipt/UPI bill upload (`sarvam-vision`), and privacy-redacted Bank SMS batch paste.
  - **Segregation, Mixed-Bill Splitting & Nightly Triage (`BucketsAndTriage.tsx`):** 1-tap `Need` / `Want` / `Impulse` shifting, interactive line-item bill splitter modal, nightly *Hisab-Kitab* triage deck, Dost Udhaar ledger with 1-tap settle, and Weekly Bulk Grocery list.
  - **Food & Craving Optimizer (`FoodMCPPanel.tsx`):** Live Zomato/Swiggy/Instamart MCP vs. Sandbox toggle + OAuth connect UI, true landed-cost breakdown, 15-min easy home recipe with **Cook With Me** Sarvam `bulbul` voice playback, and *Claim Savings* to Goal Jars.
  - **Dynamic Commute Trade-Off Analyzer (`TransitAnalyzerPanel.tsx`):** Dynamic GPS/manual city detection (Bengaluru, Delhi NCR, Mumbai, Hyderabad + non-metro Pune/Jaipur), live Public Transit Preference switcher, Dijkstra Metro line/interchange visualizer, Sarvam voice verdict, and repeat expensive route leaks.
  - **Multilingual Voice Coach (`VoiceCoachPanel.tsx`):** Push-to-talk + text Munim-ji coach with 15-second Morning Audio Briefing.
- **Verification:** `tsc --noEmit` (0 errors), `next build` (compiled cleanly in 14.7s), end-to-end FastAPI seeded demo smoke probe verified, and updated `README.md`, `docs/FEATURES.md`, and `docs/TESTING.md`.

### Added — FastAPI Backend, Sarvam AI Gateway & Comprehensive Test Suite
- **FastAPI Backend (`backend/app/`):**
  - SQLAlchemy 2.0 schema covering Users, Expenses, LineItems, CommuteLogs, Nudges, GoalJars, UdhaarSplits, RecurringBills, BulkGroceryItems, and MCPConnections.
  - **Authentication (`app/auth/security.py`, `app/routers/auth.py`):** Live Google Sign-In OAuth 2.0 / OIDC with signed CSRF `state` validation (supporting Web + Mobile deep-link `kanjoos://auth/callback`) plus 1-click Instant Demo JWT sign-in & realistic Indian data seeder.
  - **100% Sarvam AI Gateway (`app/sarvam/client.py`, `languages.py`):** Unified async client supporting all 22 scheduled Indian languages + English across `sarvam-105b`, `sarvam-105b-conversations`, `sarvam-prism`, `saaras:v4`, `bulbul:v3` / `bulbul:v4-flash` (with LRU audio cache), `mayura:v1`, `sarvam-translate:v1`, `text-lid`, `transliterate`, and `sarvam-vision` Document AI receipt extraction.
  - **Budget & Gamification Engine (`app/engines/budget.py`):** Dynamic Daily Safe-to-Spend math using personal shares (Udhaar excluded), leap-year & last-day-of-month safety, line-item tier rollups, Convenience Tax tracking, and Kanjoos XP Rank progression.
  - **Multi-Modal Expense Parser (`app/engines/parser.py`):** Indian number slang normalization (*dedh sau*, *dhai sau*, *paune do sau*, *2.5k*), bank/UPI SMS privacy redaction + duplicate detection, mixed bill line-item splitting, friend Udhaar parsing, and `sarvam-105b` JSON extraction.
  - **Dynamic City & 4-Metro Commute Engine (`app/engines/transit.py`, `data/metro_networks.py`):** GPS & landmark city resolution across **Bengaluru, Delhi NCR, Mumbai, Hyderabad** + non-metro public bus dynamic fallback, Dijkstra shortest-path metro routing with interchange penalties & official fare slabs, honoring user's `prefer_public_transit` & `transit_preference` settings.
  - **Quick-Commerce Impulse Shield (`app/engines/impulse.py`):** Late-night Zepto/Blinkit/Instamart detection, pharmacy/medicine exemption, mixed-cart split detection, Convenience Tax ratio alerting, and persona-styled *"Was that really necessary?"* voice nudges.
  - **Food & Craving Optimizer (`app/engines/food_mcp.py`):** Real Streamable HTTP MCP client adapters (`mcp` SDK) for Zomato MCP & Swiggy Builders Club MCP + OAuth flow + toggleable realistic Sandbox, true landed-cost calculator, rating floor enforcement, and `sarvam-105b` 15-minute easy home recipes.
  - **Multilingual Voice Coach (`app/engines/coach.py`, `app/routers/coach_sarvam.py`):** Grounded Q&A & morning audio briefings in the user's language and persona.
- **Automated Test Suite (`backend/tests/`):**
  - **34 / 34** offline unit, edge-case, and FastAPI HTTP integration tests passing in `0.63s` (caught and fixed a real colon-delimited mixed bill parsing edge case!).
  - **5 / 5** live Sarvam AI integration tests (`pytest -m live_sarvam`) passing in `5.97s` against `api.sarvam.ai`.

### Added — Planning, Live API Verification & Documentation Suite
- **Live Sarvam AI API Discovery & Verification:** Empirically probed all Sarvam endpoints against `SARVAM_API_KEY`:
  - Confirmed `sarvam-105b` (with `reasoning_effort="none"|"low"` and native tool-calling) and `sarvam-105b-conversations` (~257ms) on `POST /v2/chat/completions`.
  - Confirmed `sarvam-prism` on `POST /v2/systemone` (~198ms, 0 output tokens) for calibrated category, intent tier, and nudge probability scoring.
  - Confirmed `saaras:v4` (`mode="codemix"`, ~241ms) round-trip transcription from `bulbul:v3` audio (~662ms REST, ~319ms streaming).
  - Confirmed `mayura:v1` (`code-mixed`), `sarvam-translate:v1` (22 Indian languages), `text-lid`, and `transliterate`.
- **Comprehensive Documentation Hub (`docs/`):**
  - [docs/INDEX.md](docs/INDEX.md) — Master documentation index & reading guide.
  - [docs/PLAN.md](docs/PLAN.md) — Updated master plan locking Next.js + FastAPI, Web PWA + Capacitor Mobile App path, dynamic city detection + 4 metro networks + public transit preference, Google OAuth, and live Zomato/Swiggy MCP + Sandbox toggle.
  - [docs/FEATURES.md](docs/FEATURES.md) — Complete feature catalog (`F-01` through `F-24`) with Web/Mobile parity matrix & status tracker.
  - [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) — Deep technical architecture, monorepo layout, DB schema, Google OAuth flow, MCP client design, 4-metro Dijkstra trade-off algorithm, and PWA/Capacitor setup.
  - [docs/DESIGN.md](docs/DESIGN.md) — Warm Indian fintech design system, Indic script typography, mobile-first + desktop layouts, and micro-interaction specs.
  - [docs/SARVAM_MODELS.md](docs/SARVAM_MODELS.md) — Verified model matrix, speaker mappings, 22-language support matrix, and all 7 dynamic prompts/queries.
  - [docs/USE_CASES.md](docs/USE_CASES.md) — 8 concrete everyday Indian user journeys and subtle edge cases.
  - [docs/TESTING.md](docs/TESTING.md) — Testing pyramid, edge-case checklists, and live test results log.
- Expanded `.gitignore` to protect `.env` secrets and exclude Python/Node/Capacitor build artifacts cleanly.
