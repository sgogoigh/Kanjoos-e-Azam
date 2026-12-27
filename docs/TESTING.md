# Kanjoos-e-Azam — Testing Strategy, Edge Cases & Live Results Log

This document tracks **every test suite, edge-case matrix, live Sarvam AI integration verification, and chronological test execution results**.

---

## 1. Testing Pyramid & Markers

| Layer | Directory / Command | Purpose | Runs Offline? |
| :--- | :--- | :--- | :---: |
| **Unit & Logic Edge-Case Tests** | `backend/tests/test_budget.py`, `test_parser.py`, `test_transit.py`, `test_impulse.py`, `test_food_mcp.py` | Deterministic testing of math, Indian slang parsing, 4-metro Dijkstra routing, landed-cost equations, impulse scoring, SMS redaction, bill splitting, leap years, zero/negative edge cases | Yes |
| **FastAPI API & Auth Tests** | `backend/tests/test_api_endpoints.py` | End-to-end HTTP testing via `TestClient` with isolated test SQLite DB: Google OAuth state validation, JWT auth, onboarding, expense CRUD, bucket shifts, line-item splits, Udhaar settle, Goal Jar savings claim, MCP sandbox toggle | Yes |
| **Live Sarvam AI Integration Tests** | `backend/tests/test_sarvam_live.py` (`pytest -m live_sarvam`) | Real network tests hitting `api.sarvam.ai` using `.env` `SARVAM_API_KEY`: `sarvam-105b`, `sarvam-105b-conversations`, `sarvam-prism`, `saaras:v4` (TTS->STT round-trip), `bulbul:v3`, `mayura:v1`, `sarvam-translate:v1`, `text-lid` | Requires network + key |
| **Frontend Build & Type Verification** | `cd web && npm run build` + lint/typecheck | Zero TypeScript errors, valid Next.js App Router production build, PWA manifest integrity | Yes |

---

## 2. Critical Edge Cases Verified by Automated Tests

### Budget & Daily Safe-to-Spend (`test_budget.py`)
- [x] Normal mid-month daily safe-to-spend calculation
- [x] Last day of month (`days_left = 1`) — no division-by-zero
- [x] Leap year February 29 handling
- [x] Fixed bills + savings target exceeding monthly income (clamps safely to ₹0 without crash)
- [x] Massive overspend today produces negative `left_today` and recalibrates remaining days accurately
- [x] Group split bill (`amount=2400`, `user_share_amount=600`) deducts ONLY `₹600` from Daily Safe-to-Spend
- [x] Kanjoos XP rank thresholds (`0`, `100`, `300`, `700`, `1500+`)

### Voice / Text / SMS Expense Parser (`test_parser.py`)
- [x] Indian number slang parsing (`dedh sau` -> 150, `dhai sau` -> 250, `paune do sau` -> 175, `sava sau` -> 125, `2.5k` -> 2500)
- [x] Multi-expense single-sentence splitting
- [x] Bank/UPI SMS account number & OTP redaction before LLM exposure
- [x] Ignoring promotional / OTP / credit SMS messages
- [x] Duplicate SMS detection guard
- [x] Mixed Zepto/Blinkit bill splitting into `need`, `impulse`, and `fee` line items
- [x] Negative/zero/malformed input graceful rejection

### Dynamic City & 4-Metro Commute Trade-Off Engine (`test_transit.py`)
- [x] GPS coordinate -> dynamic city detection for Bengaluru, Delhi NCR, Mumbai, Hyderabad, and non-metro city (Pune/Jaipur)
- [x] Landmark inference when city is omitted (*"Hauz Khas to Rajiv Chowk"* -> Delhi NCR)
- [x] Same-line metro route (e.g., Bengaluru Purple Line Indiranagar -> Majestic)
- [x] Multi-line interchange route (e.g., Hyderabad Hitec City Blue -> Ameerpet -> Red; Delhi Hauz Khas Yellow -> Rajiv Chowk -> Blue)
- [x] Honest "Auto Wins" verdict when metro requires excessive walking/detour for minimal savings
- [x] Non-metro city fallback recommending City Bus / Shared Auto / Rapido instead of hallucinating a metro
- [x] User `transit_preference` modes (`always_suggest`, `smart_tradeoff`, `metro_only`, `comfort_first`) change verdicts predictably
- [x] Origin == Destination zero-distance guard

### Quick-Commerce Impulse Shield & Convenience Tax (`test_impulse.py`)
- [x] Late-night Blinkit/Zepto snacks trigger `"Was that really necessary?"` nudge
- [x] Pharmacy/medical urgent order at midnight (`Crocin`, `ORS`, `Apollo`) suppresses impulse shaming!
- [x] Mixed essentials + junk bill isolates junk subtotal and suggests bill split + weekly bulk list
- [x] High convenience-fee ratio (>12% handling + delivery + rain surge) flagged accurately
- [x] Convenience Tax rollup sums fees cleanly across all merchants

### Food MCP + Landed Cost + Recipe Engine (`test_food_mcp.py`)
- [x] True landed cost formula (`base + packaging + delivery + platform + GST - coupon`) ranks a cheaper total dish above a deceptive low-base/high-fee dish
- [x] Rating floor enforcement (never recommends a <4.0★ restaurant just because it's cheap)
- [x] Zomato vs. Swiggy cross-platform comparison in Sandbox mode
- [x] Live MCP toggle gracefully falls back to Sandbox with clear warning metadata when OAuth token is absent/expired
- [x] Veg/non-veg dietary filter respected

### Live Sarvam AI API Verification (`test_sarvam_live.py`)
- [x] `sarvam-105b` JSON extraction (`reasoning_effort="none"`) + tool-calling
- [x] `sarvam-105b-conversations` persona Hinglish nudge
- [x] `sarvam-prism` `/v2/systemone` calibrated classification & nudge gating
- [x] `bulbul:v3` TTS -> `saaras:v4` (`codemix`) STT audio round-trip verification
- [x] `mayura:v1` (`code-mixed`) + `sarvam-translate:v1` (Tamil/Kannada/Bengali) translation
- [x] `text-lid` language + script identification

---

## 3. Tracked Test Execution Log

| Run # | Timestamp (IST) | Commit | Suite | Passed / Failed / Skipped | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **#0** | 2026-12-27 08:59 | `05dd902` | Live Sarvam API Endpoint Probe | **10 / 0 / 0** | Verified active model IDs, `sarvam-m` deprecation, `sarvam-prism` `criteria` schema, `saaras:v4` `codemix` currency normalization |
| **#1** | 2026-12-27 09:13 | `3e14189` | Backend Unit & API Suite (`pytest -m "not live_sarvam"`) | **33 / 1 / 5** | Caught real colon-bill comma-splitting bug in `heuristic_parse_expenses`; fixed immediately |
| **#2** | 2026-12-27 09:14 | `644d968` | Backend Unit & API Suite (`pytest -m "not live_sarvam"`) | **34 / 0 / 5** | 100% pass in 0.63s across budget, parser, 4-metro transit, impulse shield, food MCP, and FastAPI endpoints |
| **#3** | 2026-12-27 09:14 | `644d968` | Live Sarvam AI Integration Suite (`pytest -m live_sarvam`) | **5 / 0 / 34** | 100% pass in 5.97s live against `api.sarvam.ai` (`sarvam-105b`, `sarvam-prism`, `bulbul:v3`->`saaras:v4`, `mayura:v1`, `sarvam-translate:v1`, `text-lid`) |
| **#4** | 2026-12-27 09:21 | Next commit | Next.js 15 TypeScript Check (`tsc --noEmit`) & Production Build (`next build`) | **PASS (0 errors)** | Compiled in 14.7s, all 5 static routes prerendered (`/` 126 kB First Load JS, `/auth/callback` 105 kB) |
| **#5** | 2026-12-27 09:21 | `e526b28` | End-to-End FastAPI Seeded Demo Smoke Probe | **PASS** | `/health` OK (`sarvam_configured: True`), `/api/auth/demo` JWT + 8 realistic Indian expenses, 3 smart nudges, 3 goal jars, live Daily Safe-to-Spend verified |
| **#6** | 2026-12-27 09:24 | `6ebceb7` | Official `sarvamai` 0.1.52 SDK Quickstart (`backend/scripts/sarvam_quickstart.py`) | **PASS** | Live `sarvam-105b-conversations` Hinglish reply verified cleanly reading `SARVAM_API_KEY` from `.env` |
| **#7** | 2026-12-27 10:15 | `bee34e6` | Upgraded Full Suite (`34` offline + `7` live Sarvam + `next build`) | **41 / 0 / 0 + Build PASS** | Caught & fixed `convert(language_code=...)`, `DictateStreamingVocabularyEntry`, 16kHz PCM16 resampling, and VAD end flow! Verified `pronunciation_dictionary`, HTTP & WS `text_to_speech_streaming`, `bulbul:v4-flash` personas, and real-time `dictate_streaming` WebSocket live |
| **#8** | 2026-12-27 10:19 | Next commit | Pan-India 23-Language Live Sarvam Suite (`test_sarvam_multilingual_live.py` — initial run) | **52 / 4 / 0** | Caught 3 genuine multilingual edge cases: Tamil multi-expense merging in `sarvam-105b`, Tamil/Kannada pharmacy misclassified as `quick_commerce` in `sarvam-prism`, and `/text-lid` returning `null` for Assamese (`as-IN`); fixed all 3 in `parser.py` & `client.py` |
| **#9** | 2026-12-27 10:25 | `abffcfe` | Pan-India 23-Language Live Suite (`56`) + Offline Suite (`34`) + `mobile/` & `web/` Typechecks | **97 / 97 total pytest + Web/Mobile TS PASS** | **56 / 56** live across ALL 23 Indian languages in `41.36s` (12/12 Bulbul→Saaras round-trips, 11/11 non-Hindi extractions, 5/5 native Indic Prism, 11/11 extended scheduled translations, 7/7 regional persona nudges, 10/10 Indian script LID) + `mobile/` Expo React Native `tsc --noEmit` 0 errors |
| **#10** | 2026-12-27 10:50 | `f653c2f` → `1b283b5` | Sprint 2 Offline Suite (`42`) + Sprint 2 Live Sarvam (`6`: 22-lang full UI localization + bilingual vault) + `web/` `next build` + `mobile/` `tsc --noEmit` | **42/42 offline + 6/6 live Sprint 2 + Web/Mobile Builds PASS** | Verified F2–F9 engines (minimal-transfer Splitwise + `upi://pay`, Subscription ROI verdicts, Purpose-Annotated Statement HTML/CSV + Bank CSV audit, Chillar round-up edge cases & Sale Shield, Voice Clone consent guard, Vault expiry & live Tamil→English Sarvam translation, WhatsApp/Telegram webhooks, and live full 59-key UI translation + disk caching across Tamil `ta-IN`, Bengali `bn-IN`, Kannada `kn-IN`, Marathi `mr-IN`, Assamese `as-IN` in `16.14s`). Web `next build` 142 kB (0 errors), Mobile `tsc --noEmit` 0 errors. Total suite: **111 automated pytest cases** (`42` offline + `69` live Sarvam). |
| **#11** | 2026-12-27 11:03 | `559df42` | Feature 1 (24-Hour Cool-Off Vault): Offline Suite (`44`) + Live Sarvam Prism & Bulbul Check-In (`1`) + `web/` `next build` + `mobile/` `tsc --noEmit` | **44/44 offline + Live Prism/Bulbul + Web/Mobile PASS** | Verified 10:00 AM IST unlock math, Goal Jar willpower deposit (+50 XP), double-resolve guard (`400`), conscious-buy expense logging, and live `sarvam-prism` scoring midnight Myntra sneakers > Apollo pharmacy medicine + live `bulbul` check-in audio (`3.63s`). Total automated suite: **114 pytest cases** (`44` offline + `70` live Sarvam). |
| **#12** | 2026-12-27 11:30 | Current commit | Modern Bahi-Khata Redesign, Light/Dark Mode, Segregated Preferences/Settings & Reset APIs (`45` offline + `web/` `next build` + `mobile/` `tsc --noEmit`) | **45/45 offline + Web Build + Mobile TS PASS** | Verified `POST /api/auth/reset` across all 3 segregated scopes (`preferences` preserves expenses, `expenses` preserves preferences/goals, `full` resets onboarding cleanly) + full Next.js production build & Expo TypeScript check (**115 total automated pytest cases**). |
