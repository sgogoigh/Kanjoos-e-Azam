# Changelog — Kanjoos-e-Azam

All notable progress, documentation updates, features, architectural changes, and verified test runs are documented here.

---

## [Unreleased] — Jharokha Dusk frontend revamp (2026-12-30, uncommitted)

Visual only: API calls, auth, the offline queue, idempotency keys and i18n keys are unchanged, and no npm dependencies were added. See `docs/DESIGN_REVAMP_PLAN.md` §8.

### Changed
- **Tokens and dark mode (`web/src/app/globals.css`).** New palette and theme tokens in light and dark, with light `--ink-3` at `#6E665A` for AA. Component classes live in `@layer components`. The `!important` dark-override block is removed: dark mode now works through tokens alone.
- **Fonts (`web/src/app/layout.tsx`).** The Google Fonts CDN link is replaced with self-hosted `next/font`: Fraunces 300/400 plus italic, Plus Jakarta Sans, JetBrains Mono, and seven Noto Indic families, with only Devanagari preloaded. `<html lang>` now follows the user's language.
- **Shell and Overview (`web/src/app/page.tsx`).**
  - Sidebar: monogram, lighter nav and a streak card.
  - Masthead: dusk sky with a saffron safe-to-spend arc dial and glass telemetry.
  - Ledger: nudges with tier rails and save chips, the "Where the month went" tier bar, and today's ledger.
  - Mobile: dusk card, chip strip, and a floating glass tab bar with a centre voice FAB.
- **Voice capture (`CaptureBar.tsx`).** Dark full-sheet modal with a pulsing orb, waveform, large native transcript, gloss and parsed card.
- **Panels.**
  - All feature panels use the token classes.
  - Munim-ji sits on the dusk panel, and transit cards get a "CHEAPER" ribbon.
  - The Cool-Off countdown is a mono pill.
  - AuthOnboardingModal gets the dusk hero.
- **Expo.** New `mobile/src/theme/tokens.ts`, applied to the Dashboard safe-to-spend card, the capture mic and the Munim-ji coach screen. Layout is unchanged.
- **Backgrounds.** `web/public/backgrounds/jharokha-dusk.svg` and `jaali-paper.svg` are original SVGs under 3 KB.

### Fixed
- **Live dictation.** It no longer misses the WebSocket `open` event when the socket opens before `getUserMedia` resolves.
- **Reduced motion.** `prefers-reduced-motion` now stops every looping animation (orb, waveform, mic pulse, dial, skeleton).

### Tests
- New `web/tests/` suite, run with `npm test` (`node --test tests/`): **34/34 pass**. It covers:
  - The design guard: weights, sizes, important modifiers, palette classes and motion.
  - Theme tokens and WCAG contrast in both themes, including the dusk scrim.
  - Fonts and assets.
  - i18n key preservation.
  - The Expo token mirror.
- Web tsc, mobile tsc, `next build` and the `NEXT_OUTPUT_EXPORT=1` static export are all green.
- 33 Playwright screenshots in `docs/mockups/implemented/`.

---

## [Unreleased] — Security & Correctness Fixes (2026-12-30)

Fixes and additive guards only (no refactors, renames, schema changes or new dependencies). IDs refer to the
2026-12-30 review; see the test files named below.

### Security
- **C1 — Demo sign-in can no longer take over accounts (`routers/auth.py`, `config.py`).** `POST /api/auth/demo`
  returns 403 unless the email ends in `@DEMO_EMAIL_DOMAIN` (default `kanjoos.app`), the account has no
  `google_sub`, and `DEMO_LOGIN_ENABLED` is true (default). Demo-domain accounts are shared sandboxes: voice
  cloning returns 403 for them and statements are preview-only (no SMTP).
- **C2 — Telegram/WhatsApp webhooks fail closed (`routers/sprint2.py`).** 503 until `TELEGRAM_WEBHOOK_SECRET` /
  `WHATSAPP_APP_SECRET` is set; 403 unless the `X-Telegram-Bot-Api-Secret-Token` header or the
  `X-Hub-Signature-256` HMAC of the raw body matches (`hmac.compare_digest`). The "first user" fallback is gone:
  unknown senders get `{"ok": true, "linked": false}` and nothing is written. `/api/bot/simulate` is unchanged.
- **C3 — Stored XSS in the statement preview (`engines/statement_audit.py`, `MoneyToolsPanel.tsx`).** Merchant,
  description, line items, user name/city and the LLM roast are HTML-escaped; the preview iframe has `sandbox=""`.
- **H2 — Paid Sarvam routes.** `POST /api/sarvam/tts`, `/tts/stream`, `/translate` and
  `GET|POST /api/sarvam/pronunciation-dictionary[/sync]` now require auth. New in-process per-user limit
  (`app/ratelimit.py`, `SARVAM_USER_RPM`, default 20/min, 429 + `Retry-After`) on those routes plus coach chat/voice,
  parse-voice, scan-receipt and voice-clone create/speak. Global daily call cap per IST day in `sarvam/client.py`
  (`SARVAM_DAILY_CALL_CAP`, default 2000, routes answer 429). Uploads are read at most cap+1 bytes: 10 MiB audio
  (413), 8 MiB receipts. WebSockets (`/api/sarvam/ws/tts`, `/ws/dictate`, `/ws/call-munimji`) need a 60 s ticket
  from the new `POST /api/auth/ws-ticket` (`?ticket=`; close 4401 if missing/invalid, 4429 when rate limited) and
  close with 1009 after 10 MiB of audio or 300 s. `call-munimji` still accepts the legacy `?token=` until
  2027-01-31. Web (`platform.ts`, `CaptureBar.tsx`, `VoiceCoachPanel.tsx`) and mobile (`CoachScreen.tsx`) updated.
- **H3 — Statement email recipient (`routers/sprint2.py`).** `recipient_email` other than the signed-in user's
  address returns 403.
- **H4 — SSRF via MCP `server_url` (`routers/food.py`).** Only the server-configured URL per provider is
  accepted (400 otherwise), and `/api/food/optimize` always connects to the configured URL.
- **H5 — Splitwise server key (`engines/splitwise.py`).** Users' live syncs use only their own key; the server
  `SPLITWISE_API_KEY` is a fallback only when `APP_ENV=development`.
- **M2 — Production secret guard (`config.py`).** With `APP_ENV=production`, startup fails if `JWT_SECRET` is the
  dev default or shorter than 32 chars, or `WHATSAPP_VERIFY_TOKEN` is the default.
- **M7 — Tokens in URLs.** The Google web redirect puts the JWT in the fragment (`/auth/callback#token=`; the web
  callback reads the fragment first, query as fallback). The MCP OAuth callback no longer stores the authorization
  code as an access token (`connected: false`, sandbox stays).

### Fixed
- **H1** "Rs 1,200" / "1,00,000" parse as one amount (grouping commas stripped before clause split).
- **H6** A failed or empty live Splitwise sync imports nothing (sandbox data only in sandbox mode).
- **H7** Budget day/month boundaries use IST; naive (SQLite) datetimes are treated as UTC.
- **H8** Mobile offline queue: optional `client_request_id` on `POST /api/expenses/parse-text` (server stores
  `external_id = cr:<id>:<index>` and skips repeats as `duplicates_skipped`); mobile queues only on network
  failure, reuses the id, refreshes outside the save path, guards concurrent flushes and keeps items enqueued
  during a flush.
- **M1** Cool-off `resisted` before `unlock_at` returns 409 (no early XP/savings); `bought` stays allowed.
- **M3** Credit/refund/cashback and OTP SMS are never logged; `withdrawn` is a debit; credit clauses are skipped
  in the text heuristic.
- **M4** Spaced/dashed card (4x4) and Aadhaar (3x4) numbers are redacted.
- **M5** Group expenses reject non-members (400; `you` = the self member); shares are split in integer paise
  (100/3 = 33.34 + 33.33 + 33.33).
- **M6** Bank CSV audit: one logged expense matches at most one bank row; an empty Debit cell is never read from
  Amount; CSV export prefixes `'` to cells starting with `= + - @ \t \r`.
- **M8** Idempotent Sarvam HTTP calls retry at most 3 attempts on connect/read timeouts and 429/502/503/504
  (0.5 s / 1 s jittered backoff, `Retry-After` up to 5 s), each attempt charged to the daily cap. Voice-clone
  creation and document jobs are not retried.
- **N1** `NEXT_OUTPUT_EXPORT=1 pnpm build` writes a static `web/out/` for Capacitor; the default build is unchanged.
- **N2** Live Splitwise expenses keep their own date.

### Added
- **A1** `GET /ready` (200 only when the DB answers `SELECT 1`, else 503).
- Hermetic test guard in `tests/conftest.py`: SMTP, Splitwise and webhook secrets are always blanked and the
  Sarvam key is blanked for every non-`live_sarvam` test; limiter and daily-cap counters reset per test.
- 11 new test files (`backend/tests/test_fix_*.py`, 99 tests). Two existing tests changed only as the fixes
  require: `test_sprint2.py` statement test now emails the user's own address (H3), and the cool-off lifecycle
  test backdates `unlock_at` before resisting (M1).
- **Verification:** `144 / 144` offline pytest (`-m "not live_sarvam"`, keys blank, 214 collected in total),
  `web/` `tsc --noEmit` + `next build` (default and `NEXT_OUTPUT_EXPORT=1`), `mobile/` `tsc --noEmit`.

### Not done (by decision)
- **A2** Dockerfile / constraints (deployment is not in scope yet); **L3** screenshots/demo GIF (human task);
  **U13** removal of the legacy WS `?token=` (dated 2027-01-31; the server already refuses it after that date).

---

## [Unreleased] — Sprint 2 (2026-12-27)

### Changed — Modern Bahi-Khata Editorial Redesign, Dark Mode, User-First Sidebar & Segregated Preferences/Settings
- **Editorial Visual Overhaul (`web/src/app/layout.tsx`, `globals.css`, `page.tsx`, `MoneyToolsPanel.tsx`):**
  - Replaced generic monotone `rounded-3xl` cards with the **Modern Bahi-Khata × Editorial Neo-Ledger** visual system pairing **Fraunces** (editorial serif), **Plus Jakarta Sans** (+ Indic scripts), and **JetBrains Mono** (tabular `₹` numerals).
  - Built architectural widget primitives (`ledger-sheet`, `ledger-masthead`, custom **SVG semicircular Safe-to-Spend Arc Dial**, `2×2` hairline telemetry matrix, `border-l-[3px]` tier cards, underlined `.editorial-tab` bars, and double-ruled accounting statement totals).
- **Light & Dark Mode Switch (`web/src/lib/theme.tsx`, `mobile/src/lib/theme.tsx`, `mobile/src/theme/colors.ts`):**
  - Added zero-flash Light (*Bahi-Khata Paper*) ↔ Dark (*Midnight Obsidian & Brass*) theming persisted in `localStorage` / `AsyncStorage`, accessible directly from the sidebar footer, header, Preferences, and Mobile Tools.
- **User-First Left Sidebar Navigation (`web/src/app/page.tsx`):**
  - Replaced app/developer-centric nav labels ("Food MCP", "Money Tools") with user-centric financial sections: `LEDGER` (**Overview**, **Transactions**), `MY MONEY` (**Goals & Cool-Off**, **Splits & Friends**, **Statements & Vault**, **Subscriptions**), and `EVERYDAY SAVINGS` (**Dining & Recipes**, **Commute & Transit**, **Ask Munim-ji**).
- **Segregated Preferences vs. Settings + Granular Backend Resets (`PreferencesPanel.tsx`, `SettingsPanel.tsx`, `backend/app/routers/auth.py`):**
  - Added `PATCH /api/auth/profile` and `POST /api/auth/reset` (`scope: "preferences" | "expenses" | "full"`).
  - **Preferences** owns Appearance, 22-Language & Voice Persona, Monthly Budget Formula, City/Transit rules, Chillar defaults, and **Safe Preference Reset**.
  - **Settings** owns Profile/OAuth, Connected MCP & Splitwise API adapters, Consent Voice Cloning, WhatsApp/Telegram Bot webhooks, **Clear Expenses**, and **Full Account Factory Reset**.
- **Verification:** `45 / 45` offline pytest (`1.80s`), `web/` `tsc --noEmit` + `next build`, and `mobile/` `tsc --noEmit` all passing (**115 total pytest cases**).

### Added — Feature 1: 24-Hour "Pause & Cool-Off" Vault (Anti-Impulse Cart Blocker)
- **Backend (`models.py`, `engines/cooloff.py`, `routers/sprint2.py`, `demo_seed.py`):**
  - Added `CoolOffItem` model & REST APIs (`GET/POST /api/cooloff`, `POST /api/cooloff/{id}/checkin-voice`, `POST /api/cooloff/{id}/resolve`, `DELETE /api/cooloff/{id}`).
  - Uses `sarvam-prism` to score impulse regret likelihood (midnight Myntra/Amazon/Flipkart/Instamart buys vs essential medicines) and `sarvam-105b-conversations` + `bulbul` to synthesize playful 10 AM morning check-ins in the user's language.
  - Resisting drops the full item amount directly into the user's Savings Goal Jar (+50 Kanjoos XP); consciously buying logs a guilt-free `Expense`.
- **Web (`MoneyToolsPanel.tsx`) & Mobile (`ToolsScreen.tsx`, `notifications.ts`):**
  - Added **24h Cool-Off Vault** as the primary tab in Money Tools with live Prism regret badges, 1-click Myntra/Amazon/Instamart quick-fills, 10 AM Voice Check-In playback, Skip → Goal Jar (+50 XP), Still Buy, and automatic on-device 10 AM push notification scheduling on mobile (`scheduleCoolOffCheckinNotification`).
- **Verification:** `44 / 44` offline pytest (`1.48s`), live `sarvam-prism` + `bulbul` check-in test (`3.63s`), `web/` `tsc --noEmit` + `next build`, and `mobile/` `tsc --noEmit` all passing (total: **114 pytest cases**).

### Added — Full 22-Language UI Localization, Mobile-Native Killer UX & Features 2–9 (Feature 10 Excluded)
- **Full 22-Language Dynamic UI Localization (`backend/app/engines/i18n_ui.py`, `web/src/lib/i18n.tsx`, `mobile/src/lib/i18n.tsx`):**
  - Translates all 59 static UI navigation tabs, headings, KPI cards, filter pills, and action buttons into any of the 22 scheduled Indian languages + English (`GET /api/sarvam/ui-strings/{lang_code}`) via `sarvam-105b` JSON localization (core languages) and concurrent `sarvam-translate:v1` (extended scheduled languages), backed by disk JSON cache (`backend/app/data/i18n_cache/`) + browser `localStorage` / mobile `AsyncStorage` caching.
  - Pre-warmed & verified live caches for Tamil (`ta-IN`), Bengali (`bn-IN`), Kannada (`kn-IN`), Marathi (`mr-IN`), and Assamese (`as-IN`).
- **Mobile-Native Killer UX (`mobile/`):**
  - Interactive **Split-Bill Modal** (`SplitItemsModal.tsx`) for line-item splitting (`Need` / `Want` / `Impulse` / `Fee`) with live bucket totals and haptics.
  - **Scheduled Daily Push Notifications** (`notifications.ts` via `expo-notifications`): 8:30 AM Spoken Morning Briefing + 9:30 PM Nightly Hisab-Kitab Triage reminder + notification tap deep-routing + 2-second test alert.
  - **Offline Expense Sync Queue** (`offlineQueue.ts` via `AsyncStorage`): seamlessly queues offline expenses with an amber sync banner on `DashboardScreen` and flushes cleanly when back online.
  - Added full Sprint 2 **`ToolsScreen.tsx`** (native `upi://pay` links, subscriptions, email annotated statement + spoken roast, Chillar/Sale Shield, consent voice cloning, bilingual vault, bot simulator) and Live Call Munim-ji WebSocket mode in `CoachScreen.tsx`.
- **Sprint 2 Features Implemented Across FastAPI, Next.js Web (`MoneyToolsPanel.tsx`) & Expo Mobile (`ToolsScreen.tsx`):**
  - **F2 — Splitwise API v3.0 + Flatmates Shared Ledger (`engines/splitwise.py`):** Minimal-transfer debt settlement + 1-tap `upi://pay` links + live Splitwise API / Sandbox toggle syncing ONLY personal shares into Daily Safe-to-Spend without duplicates.
  - **F3 — Subscription & Silent Auto-Pay Assassin (`engines/subscriptions.py`):** ROI verdicts (`KEEP` / `REVIEW` / `KILL` / `ESSENTIAL`), usage logging, annual savings summary, and +25 Kanjoos XP on pause/kill.
  - **F4 — Email Purpose-Annotated Spending Statements & Bank CSV Audit (`engines/statement_audit.py`):** Generates & emails (via SMTP with HTML preview fallback) purpose-annotated HTML + CSV statements containing every human description & line item (solving cryptic bank statements), a 60s spoken Sarvam Money Roast (`bulbul`), and a Bank CSV narration cross-matcher.
  - **F5 — Chillar Auto-Sweep & Festival Sale Shield (`engines/chillar.py`):** Automatic ₹10/₹50/₹100 round-ups into Goal Jars on every expense + Festival Sale Shield cap tracker.
  - **F6 — Consent-Based Voice Cloning (`sarvam/client.py`, `routers/sprint2.py`):** Explicit consent enforcement + `sarvamai` `voice_cloning` sample upload/recording & personalized nudge synthesis.
  - **F7 — Bilingual Receipt Warranty & Tax Vault:** Tracks warranties with expiry countdown, 80D medical & HRA rent receipts + 1-tap Sarvam translation into English or any of 22 Indian languages.
  - **F8 — WhatsApp & Telegram Quick-Log Bot Bridge:** Live Meta WhatsApp Cloud API & Telegram Bot API webhooks + interactive in-app simulator.
  - **F9 — Full-Duplex "Call Munim-ji" Live Voice Call (`WS /api/sarvam/ws/call-munimji`):** Chains 16kHz PCM16 mic → `dictate_streaming` → `sarvam-105b-conversations` → `text_to_speech_streaming`.
  - **F10 — Excluded:** Local Kirana/Mandi Price Benchmark excluded per user request.
- **Verification:** `42 / 42` offline pytest (`1.27s`), `6 / 6` live Sarvam Sprint 2 tests (`16.14s`), `web/` `tsc --noEmit` + `next build` (0 errors, 142 kB), `mobile/` `tsc --noEmit` (0 errors). Total suite: **111 automated pytest cases**.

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
