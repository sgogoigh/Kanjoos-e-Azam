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
- [ ] Normal mid-month daily safe-to-spend calculation
- [ ] Last day of month (`days_left = 1`) — no division-by-zero
- [ ] Leap year February 29 handling
- [ ] Fixed bills + savings target exceeding monthly income (clamps safely to ₹0 without crash)
- [ ] Massive overspend today produces negative `left_today` and recalibrates remaining days accurately
- [ ] Group split bill (`amount=2400`, `user_share_amount=600`) deducts ONLY `₹600` from Daily Safe-to-Spend
- [ ] Kanjoos XP rank thresholds (`0`, `100`, `300`, `700`, `1500+`)

### Voice / Text / SMS Expense Parser (`test_parser.py`)
- [ ] Indian number slang parsing (`dedh sau` -> 150, `dhai sau` -> 250, `paune do sau` -> 175, `sava sau` -> 125, `2.5k` -> 2500)
- [ ] Multi-expense single-sentence splitting
- [ ] Bank/UPI SMS account number & OTP redaction before LLM exposure
- [ ] Ignoring promotional / OTP / credit SMS messages
- [ ] Duplicate SMS detection guard
- [ ] Mixed Zepto/Blinkit bill splitting into `need`, `impulse`, and `fee` line items
- [ ] Negative/zero/malformed input graceful rejection

### Dynamic City & 4-Metro Commute Trade-Off Engine (`test_transit.py`)
- [ ] GPS coordinate -> dynamic city detection for Bengaluru, Delhi NCR, Mumbai, Hyderabad, and non-metro city (Pune/Jaipur)
- [ ] Landmark inference when city is omitted (*"Hauz Khas to Rajiv Chowk"* -> Delhi NCR)
- [ ] Same-line metro route (e.g., Bengaluru Purple Line Indiranagar -> Majestic)
- [ ] Multi-line interchange route (e.g., Hyderabad Hitec City Blue -> Ameerpet -> Red; Delhi Hauz Khas Yellow -> Rajiv Chowk -> Blue)
- [ ] Honest "Auto Wins" verdict when metro requires excessive walking/detour for minimal savings
- [ ] Non-metro city fallback recommending City Bus / Shared Auto / Rapido instead of hallucinating a metro
- [ ] User `transit_preference` modes (`always_suggest`, `smart_tradeoff`, `metro_only`, `comfort_first`) change verdicts predictably
- [ ] Origin == Destination zero-distance guard

### Quick-Commerce Impulse Shield & Convenience Tax (`test_impulse.py`)
- [ ] Late-night Blinkit/Zepto snacks trigger `"Was that really necessary?"` nudge
- [ ] Pharmacy/medical urgent order at midnight (`Crocin`, `ORS`, `Apollo`) suppresses impulse shaming!
- [ ] Mixed essentials + junk bill isolates junk subtotal and suggests bill split + weekly bulk list
- [ ] High convenience-fee ratio (>12% handling + delivery + rain surge) flagged accurately
- [ ] Convenience Tax rollup sums fees cleanly across all merchants

### Food MCP + Landed Cost + Recipe Engine (`test_food_mcp.py`)
- [ ] True landed cost formula (`base + packaging + delivery + platform + GST - coupon`) ranks a cheaper total dish above a deceptive low-base/high-fee dish
- [ ] Rating floor enforcement (never recommends a <4.0★ restaurant just because it's cheap)
- [ ] Zomato vs. Swiggy cross-platform comparison in Sandbox mode
- [ ] Live MCP toggle gracefully falls back to Sandbox with clear warning metadata when OAuth token is absent/expired
- [ ] Veg/non-veg dietary filter respected

### Live Sarvam AI API Verification (`test_sarvam_live.py`)
- [ ] `sarvam-105b` JSON extraction (`reasoning_effort="none"`) + tool-calling
- [ ] `sarvam-105b-conversations` persona Hinglish nudge
- [ ] `sarvam-prism` `/v2/systemone` calibrated classification & nudge gating
- [ ] `bulbul:v3` TTS -> `saaras:v4` (`codemix`) STT audio round-trip verification
- [ ] `mayura:v1` (`code-mixed`) + `sarvam-translate:v1` (Tamil/Kannada/Bengali) translation
- [ ] `text-lid` language + script identification

---

## 3. Tracked Test Execution Log

| Run # | Timestamp (IST) | Commit | Suite | Passed / Failed / Skipped | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **#0** | 2026-12-27 08:59 | Pre-code probe | Live Sarvam API Endpoint Probe (`sarvam-105b`, `sarvam-105b-conversations`, `sarvam-prism`, `saaras:v4`, `bulbul:v3`, `mayura:v1`, `sarvam-translate:v1`, `text-lid`, `transliterate`, `tts/stream`) | **10 / 0 / 0** | Verified active model IDs, `sarvam-m` deprecation, `sarvam-prism` `criteria` schema, `saaras:v4` `codemix` currency normalization, and ~200–700ms latencies |
