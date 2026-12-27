# Kanjoos-e-Azam — Product & Technical Master Plan

> **Tagline:** *Your witty, multilingual Indian money-buddy that tracks every rupee effortlessly, stops impulse spends gently, and finds smarter local alternatives in real time.*

---

## 0. Locked Sprint Decisions

| Decision Area | Locked Choice | Notes |
| :--- | :--- | :--- |
| **Tech Stack** | **Next.js (TypeScript Frontend) + FastAPI (Python Backend)** | Clean REST + WebSocket API boundary enabling both Web and Mobile clients |
| **Platform Strategy** | **Web App (Installable Mobile-First PWA) + Native Mobile App Path (Capacitor)** | Web delivers immediate access; PWA + Capacitor packages the exact UI into Android/iOS apps with native Mic, Camera, and GPS |
| **Authentication** | **Google Sign-In (Live OAuth 2.0 / OIDC)** + Local Dev/Demo Session | Full Google OAuth flow supported; smooth guest/demo fallback when Google credentials are not yet configured locally |
| **Dynamic City & Transit** | **Dynamic Geolocation + User City Picker** covering **Bengaluru, Delhi NCR, Mumbai, Hyderabad** + non-metro public transit logic | Dynamically detects city, checks metro/public-transit viability per query, and respects user's **Prefer Metro / Public Transit** setting |
| **Food & Quick-Comm MCP** | **Real Zomato MCP & Swiggy Builders Club MCP Adapters + OAuth UI** paired with a **Toggleable Realistic Sandbox** | Live MCP protocol when user connects accounts; instant realistic Sandbox toggle for zero-friction demos and automated testing |
| **AI Stack** | **100% Sarvam AI APIs** (`SARVAM_API_KEY`) | Verified live across `sarvam-105b`, `sarvam-105b-conversations`, `sarvam-prism`, `saaras:v4`, `bulbul:v3` / `bulbul:v4-flash`, `mayura:v1`, `sarvam-translate:v1`, `text-lid`, `transliterate`, and `sarvam-vision` Document AI |
| **Engineering Workflow** | **High-frequency commits directly to `main`**, comprehensive unit + edge-case + live Sarvam API tests, tracked in `CHANGELOG.md` and `docs/TESTING.md` | Every meaningful milestone is tested, documented, and committed |

---

## 1. Product Vision & Real-World User Empathy

Most expense trackers fail normal Indians within a week for four concrete reasons:
1. **UPI Micro-Spend Fatigue:** Paying ₹20 for chai, ₹140 for an auto, ₹289 on Blinkit, and ₹360 on Zomato happens 8–15 times a day. Manually typing every entry into dropdown forms kills retention.
2. **Post-Mortem Charts Don't Change Behavior:** Seeing a pie chart on the 30th saying *"You spent ₹12,400 on Food Delivery"* causes guilt, not action. People need a **daily budget pulse** and **concrete alternatives** at the moment of craving or right after spending.
3. **Rigid Buckets Ignore Reality:** A single ₹580 Zepto order contains ₹310 of milk, eggs, and vegetables (*Needs*) and ₹270 of chips, soda, and ice cream (*Impulse*). And a ₹2,400 UPI dinner payment might be split 4 ways (*₹600 my share, ₹1,800 friends owe me*).
4. **English-Only, Finance-Jargon UX:** Normal Indians think and talk about money in Hindi, Tamil, Telugu, Bengali, Marathi, Kannada, Gujarati — or naturally code-mixed (**Hinglish / Tanglish / Benglish**): *"Bhai 350 ka Zomato kiya aur 120 auto laga."*

### Core User Personas
| Persona | Typical Pain Points | What Hooks Them to Kanjoos-e-Azam |
| :--- | :--- | :--- |
| **College / PG Student** | Fixed pocket money, midnight Blinkit/Zepto cravings, frequent Zomato orders, friend splits | 5-second voice logging, hilarious Hinglish/regional nudges, 15-min hostel recipes vs. ₹350 delivery, Udhaar tracker |
| **Young Salaried Professional (Metro City)** | Death by 1,000 UPI cuts, ₹200+ daily autos despite nearby metro, forgotten subscriptions, convenience fees | Daily Safe-to-Spend gauge, Auto vs. Metro time-vs-money analyzer, Zomato/Swiggy MCP landed-cost comparison |
| **Family / Household Manager** | Bilingual kirana bills, mixed grocery/snack receipts, regional language comfort | Snap photo of paper bills/UPI screenshots (Sarvam Vision), native regional voice coaching (Saaras + Bulbul) |

---

## 2. 100% Sarvam AI Ecosystem Mapping

> Full endpoints, live verified schemas, prompts, and benchmarks live in **[SARVAM_MODELS.md](./SARVAM_MODELS.md)**.

| Sarvam Product / Model | Verified Endpoint | Role in Kanjoos-e-Azam |
| :--- | :--- | :--- |
| **Saaras V4** (`saaras:v4`) | `POST /speech-to-text` | Voice expense logging & voice coach queries across **22 Indian languages + English** with `codemix` mode |
| **Bulbul V3 & V4 Flash** (`bulbul:v3`, `bulbul:v4-flash`) | `POST /text-to-speech`, `/text-to-speech/stream` | Expressive Indian voice personas (Strict Desi Parent, Witty Friend, Calm CA) across 11 core TTS languages |
| **Sarvam 105B** (`sarvam-105b`) | `POST /v2/chat/completions` | Multi-expense structured extraction (`reasoning_effort="none"`), **MCP tool-calling**, recipe generation, commute trade-off advice (`reasoning_effort="low"`) |
| **Sarvam 105B Conversations** (`sarvam-105b-conversations`) | `POST /v2/chat/completions` | Sub-300ms conversational voice coaching ("Munim-ji Mode") and persona-styled witty nudges |
| **Sarvam Prism** (`sarvam-prism`) | `POST /v2/systemone` | ~200ms calibrated zero-output-token decision engine: category, `need`/`want`/`impulse` probabilities, and *"Was that really necessary?"* nudge gating |
| **Sarvam Vision / Document AI** | `POST /doc-ai/v1/job/extract` | Extract structured line items, merchant, and hidden delivery/platform/handling fees from UPI screenshots & bills |
| **Mayura & Sarvam-Translate** (`mayura:v1`, `sarvam-translate:v1`) | `POST /translate` | Dynamic localization (`code-mixed` & `modern-colloquial` for 10+1 languages; formal/all-22 Indian languages via `sarvam-translate:v1`) |
| **Text LID & Transliterate** | `POST /text-lid`, `POST /transliterate` | Auto-detect spoken/typed language + Latin/Indic script normalization |

---

## 3. Core Feature Architecture (Summary)

> Detailed feature matrix & status tracking live in **[FEATURES.md](./FEATURES.md)**.

1. **Multilingual Onboarding & Google Sign-In:** Google OAuth login, 22-language picker + Code-Mix toggle, 3 voice personas with live audio sample, dynamic geolocation city detection (Bengaluru / Delhi NCR / Mumbai / Hyderabad / Other), **Prefer Metro / Public Transit** budget preference, and Daily Safe-to-Spend calculator.
2. **Zero-Friction Multi-Modal Capture:** 1-tap voice dump (multi-expense single sentence with Indian number slang), UPI/receipt photo OCR via Sarvam Vision, bank/UPI SMS batch paste, quick-add chips, recurring bills, and friend Udhaar splits.
3. **Daily Safe-to-Spend & Goal Jars:** Dynamic daily allowance recalibrating through the month, Goal Jars, *"Claim Savings"* transfer from followed swaps, streaks, and Kanjoos Ranks.
4. **Segregation, Line-Item Splitting & Nightly Swipe Triage:** Two-axis segregation (Category + Need/Want/Impulse/Convenience Tax), drag-and-drop bucket reassignment, per-item splitting for mixed Zepto/Blinkit orders, and 60-second evening swipe review.
5. **Food & Craving Optimizer (Zomato/Swiggy MCP + Easy Recipes):** Live MCP client adapters (Zomato MCP & Swiggy Builders Club MCP) + toggleable Sandbox; compares true landed cost (item + delivery + packaging + platform fee - coupon) for ≥4.2★ dishes AND offers a 15-minute beginner recipe with cost savings + voice cooking mode.
6. **Dynamic City & Commute Trade-Off Analyzer:** Detects user's current city dynamically, runs Dijkstra over bundled 4-city metro graphs + road/auto estimates (and public bus/shared transit heuristics outside metro corridors), computes ₹/hr trade-off against the user's comfort & public-transit preference.
7. **Quick-Commerce Impulse Shield & Convenience Tax Tracker:** Detects Zepto/Blinkit/Instamart late-night orders, junk SKUs, and small-cart handling penalties -> fires subtle persona nudge (*"Was that really necessary?"*) + 1-tap Split / Weekly Bulk List.
8. **Conversational Multilingual Voice Coach ("Munim-ji"):** Full voice Q&A over live user spending, affordability checks, route queries, and morning audio briefings.

---

## 4. High-Level Sprint Roadmap

| Sprint Stage | Deliverables | Verification Gate |
| :--- | :--- | :--- |
| **Stage 1: Docs & Verification** | `INDEX.md`, `PLAN.md`, `FEATURES.md`, `IMPLEMENTATION.md`, `DESIGN.md`, `SARVAM_MODELS.md`, `USE_CASES.md`, `TESTING.md`, `CHANGELOG.md` + live Sarvam API verification | All Sarvam endpoints verified live; committed to `main` |
| **Stage 2: Backend Core & Sarvam Gateway** | FastAPI app, SQLAlchemy SQLite schema, Google OAuth2 + dev auth, Sarvam AI unified async gateway (`saaras:v4`, `bulbul`, `sarvam-105b`, `sarvam-prism`, `mayura`, `doc-ai`) | Unit tests + live Sarvam integration tests passing |
| **Stage 3: Intelligence Engines** | Expense/Budget/Segregation/Split/SMS engine, Dynamic 4-Metro Commute Trade-Off engine, Quick-Commerce Impulse Shield & Convenience Tax engine, Zomato/Swiggy MCP client + Sandbox + Recipe engine, Voice Coach | Comprehensive edge-case test suite passing (90%+ core logic coverage) |
| **Stage 4: Next.js Web + PWA/Mobile App** | Responsive mobile-first Next.js 15 TypeScript PWA + Capacitor mobile config, Design System, Onboarding (Language, Voice Persona, Geolocation, Transit Pref), Dashboard, Voice Logger, Receipt OCR, Bucket Split & Swipe Triage, Food MCP, Commute Analyzer, Voice Coach | TypeScript build, frontend checks, live end-to-end API + UI flows verified |
| **Stage 5: Hardening & Test Audit** | Full regression test run, edge-case hardening, updated `docs/TESTING.md` results & `CHANGELOG.md`, final `main` commit | Clean passing suite & reproducible run instructions |
