# Kanjoos-e-Azam — Technical Implementation Guide

This document explains the **technical depth, system architecture, data contracts, algorithms, OAuth/MCP flows, and Web + Mobile App packaging** for Kanjoos-e-Azam.

---

## 1. Monorepo Architecture

```text
Kanjoos-e-Azam/
├── .env                         # Local secrets (SARVAM_API_KEY, GOOGLE_CLIENT_ID, etc.) — GITIGNORED
├── .env.example                 # Safe template documenting all environment variables
├── CHANGELOG.md                 # Chronological progress, features, and test runs
├── docs/                        # Complete documentation hub (see docs/INDEX.md)
├── backend/                     # FastAPI (Python 3.11+) API & AI Orchestration Engine
│   ├── requirements.txt         # Python dependencies
│   ├── pytest.ini               # Pytest configuration & markers
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, lifespan, routers
│   │   ├── config.py            # Pydantic Settings loading root .env safely
│   │   ├── database.py          # SQLAlchemy engine, session factory, Base
│   │   ├── models.py            # ORM models (User, Expense, LineItem, GoalJar, Udhaar, etc.)
│   │   ├── schemas.py           # Pydantic v2 request/response contracts
│   │   ├── auth/                # Google OAuth 2.0 / OIDC + JWT session management
│   │   ├── sarvam/              # Unified async Sarvam AI Gateway (all 6 modalities)
│   │   ├── engines/
│   │   │   ├── budget.py        # Daily Safe-to-Spend math, streaks, Kanjoos XP/Ranks
│   │   │   ├── parser.py        # Voice multi-expense NLP, Indian slang, SMS parser, bill splitter
│   │   │   ├── impulse.py       # Quick-commerce impulse shield, convenience tax, bulk list
│   │   │   ├── transit.py       # Dynamic city detector + 4-metro Dijkstra + trade-off engine
│   │   │   ├── food_mcp.py      # Live Zomato/Swiggy MCP adapters + Sandbox + landed cost + recipes
│   │   │   └── coach.py         # Multilingual voice coach & morning briefing
│   │   ├── data/
│   │   │   ├── metro_networks.py # Bengaluru, Delhi NCR, Mumbai, Hyderabad station graphs + fare slabs
│   │   │   ├── sandbox_food.py   # Realistic city restaurant & quick-comm catalogs (MCP fallback)
│   │   │   └── demo_seed.py      # Realistic 14-day Indian user persona seeder
│   │   └── routers/             # Modular FastAPI routers (/auth, /users, /expenses, /transit, /food, /coach, /sarvam)
│   └── tests/                   # Comprehensive unit, edge-case, API, and live Sarvam integration tests
└── web/                         # Next.js 15 (TypeScript) Responsive Website + PWA + Capacitor Mobile App
    ├── package.json
    ├── capacitor.config.ts      # Native Android / iOS mobile packaging config
    ├── public/
    │   ├── manifest.json        # Installable PWA manifest
    │   └── sw.js                # Lightweight offline shell service worker
    └── src/
        ├── app/                 # Next.js App Router pages & layouts
        ├── components/          # Reusable UI primitives, gauges, voice recorder, swipe triage
        ├── lib/                 # Typed API client, audio utilities, geolocation helper, i18n dictionary
        └── types/               # Shared TypeScript interfaces matching FastAPI schemas
```

---

## 2. Website + Mobile App Dual-Platform Strategy

Because **a website is fastest to iterate and demo** while **realistic daily expense tracking happens on a phone**, we design the frontend from day one to serve **both platforms from one codebase**:

### Layer A: Responsive Mobile-First Website & Installable PWA (Immediate)
- Built with **Next.js (App Router, TypeScript, Tailwind CSS)** using a mobile-first single-column layout (`max-w-md` bottom-nav app shell on phones, expanding gracefully into a multi-column workspace on desktop).
- Ships with `public/manifest.json`, app icons, viewport safe-area insets (`env(safe-area-inset-bottom)`), and a service worker (`public/sw.js`) so users on Android Chrome or iOS Safari can click **"Add to Home Screen"** for an instant full-screen mobile app experience.

### Layer B: Native Mobile App Wrapper via Capacitor (Native Downloads & Packaging)
- The `web/` project includes **Capacitor** configuration (`@capacitor/core`, `@capacitor/cli`, `@capacitor/geolocation`, `@capacitor/camera`, `@capacitor/app`) pointing to the static/hosted Next.js bundle (`capacitor.config.ts`).
- **Required downloads for local Web + Mobile dev:**
  1. **Backend:** Python 3.11+ venv (`fastapi`, `uvicorn`, `sqlalchemy`, `pydantic-settings`, `httpx`, `python-multipart`, `authlib`, `PyJWT`, `mcp`, `pytest`, `pytest-asyncio`).
  2. **Frontend & PWA:** Node.js 20+ (`next`, `react`, `tailwindcss`, `lucide-react`, `framer-motion`, `recharts`, `@capacitor/core`, `@capacitor/cli`).
  3. **Optional Native Binary Builds (when building APK/IPA):** Android Studio (Android SDK) for `npx cap add android && npx cap sync` and Xcode (macOS) for `npx cap add ios`.
- **Platform Abstraction Layer (`web/src/lib/platform.ts`):** Abstracts `getCurrentCoordinates()`, `capturePhoto()`, and `recordAudio()` so components automatically use Capacitor native plugins inside an Android/iOS build and seamlessly fall back to standard Web APIs (`navigator.geolocation`, `MediaRecorder`, `<input type="file" capture>`) in browsers.

---

## 3. Authentication: Live Google Sign-In (OAuth 2.0 / OIDC) + Dev Fallback

### Live Google OAuth Flow
1. Frontend initiates `GET /api/auth/google/login` -> Backend generates a cryptographically signed CSRF `state` token and redirects to Google's OAuth 2.0 consent endpoint (`https://accounts.google.com/o/oauth2/v2/auth`) requesting `openid email profile`.
2. Google redirects back to `GET /api/auth/google/callback?code=...&state=...`.
3. Backend validates `state`, exchanges `code` at `https://oauth2.googleapis.com/token`, verifies the ID token / userinfo payload, upserts the `User` row by `google_sub` / `email`, mints a signed **HS256 JWT** (`JWT_SECRET`), and redirects to `${FRONTEND_URL}/auth/callback#token=...` (token in the URL fragment so it never reaches the web host's logs or `Referer`; the callback page reads the fragment first, then the query) and sets an `HttpOnly` cookie for same-origin use.
4. **Mobile Deep-Link Support:** When initiated from Capacitor with `platform=mobile`, the callback redirects to `kanjoos://auth/callback?token=...`.

### Graceful Local / Demo Mode
- When `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are not yet set in `.env`, the UI clearly shows the **Google Sign-In** button (indicating OAuth config status) alongside a **1-Click Instant Demo / Guest Sign-In** (`POST /api/auth/demo`) that issues the exact same real JWT so every feature works locally without blocking development.
- Demo sign-in has no password, so it only accepts emails in `DEMO_EMAIL_DOMAIN` (default `kanjoos.app`) and never an account that has a `google_sub`; `DEMO_LOGIN_ENABLED=false` turns it off (403). Demo-domain accounts are shared sandboxes: voice cloning returns 403 and statements are preview-only.

### WebSocket Tickets
- `POST /api/auth/ws-ticket` (authenticated) returns a 60-second JWT with `type: "ws"`. The sockets `/api/sarvam/ws/tts`, `/ws/dictate` and `/ws/call-munimji` take it as `?ticket=` and close with `4401` when it is missing or invalid (an access token is refused), `4429` when the user is over `SARVAM_USER_RPM`, and `1009` after 10 MiB of audio or 300 s. `call-munimji` also accepts the legacy access token as `?token=` until 2027-01-31 for installed mobile builds.

---

## 4. Database Schema (SQLAlchemy + SQLite / PostgreSQL)

Using SQLAlchemy 2.0 ORM with `DATABASE_URL` defaulting to `sqlite:///./kanjoos.db` (zero setup) and supporting 1-line PostgreSQL switch (`postgresql+psycopg://...`):

| Table | Key Columns | Purpose |
| :--- | :--- | :--- |
| `users` | `id`, `email`, `google_sub`, `name`, `avatar_url`, `preferred_language`, `speech_style`, `persona`, `city`, `detected_lat`, `detected_lng`, `transit_preference`, `max_extra_transit_mins`, `min_transit_savings_inr`, `monthly_income`, `fixed_bills_total`, `monthly_savings_target`, `time_value_per_hour`, `streak_days`, `kanjoos_xp`, `onboarding_completed` | User profile, localization, transit/budget preferences, gamification |
| `expenses` | `id`, `user_id`, `merchant`, `amount`, `user_share_amount`, `category`, `intent_tier`, `impulse_score`, `prism_confidence`, `source_modality`, `raw_input`, `convenience_fee_total`, `is_split`, `triage_status`, `notes`, `occurred_at` | Core transaction ledger |
| `expense_line_items` | `id`, `expense_id`, `item_name`, `quantity`, `price`, `item_tier` (`need`/`want`/`impulse`/`fee`) | Mixed bill segregation (e.g., Blinkit milk vs. chips vs. handling fee) |
| `commute_logs` | `id`, `expense_id`, `user_id`, `city`, `origin`, `destination`, `mode_taken`, `actual_fare`, `actual_duration_mins`, `recommended_mode`, `recommended_fare`, `recommended_duration_mins`, `potential_savings_inr`, `verdict` | Commute history & repeat expensive route detection |
| `nudges` | `id`, `user_id`, `expense_id`, `nudge_type`, `title`, `message`, `message_localized`, `potential_savings_inr`, `status` (`pending`/`accepted`/`dismissed`), `metadata_json`, `created_at` | Impulse nudges, food swaps, commute recommendations |
| `goal_jars` | `id`, `user_id`, `title`, `target_amount`, `current_saved`, `icon`, `target_date` | Savings targets fueled by *"Claim Savings"* actions |
| `udhaar_splits` | `id`, `expense_id`, `user_id`, `friend_name`, `amount_owed`, `status` (`pending`/`settled`) | Friend split IOUs |
| `recurring_bills` | `id`, `user_id`, `name`, `amount`, `category`, `billing_day`, `active` | Monthly fixed obligations & renewal alerts |
| `bulk_grocery_items` | `id`, `user_id`, `item_name`, `estimated_price`, `added_from_merchant`, `purchased` | Weekly bulk list diverted from small-cart quick-comm orders |
| `mcp_connections` | `id`, `user_id`, `provider` (`zomato`/`swiggy`/`instamart`), `mode` (`live_mcp`/`sandbox`), `server_url`, `oauth_connected`, `access_token_enc`, `updated_at` | Per-user MCP connection state & live/sandbox toggle |

---

## 5. Core Algorithmic Engines

### 5.1 Daily Safe-to-Spend & Recalibration (`engines/budget.py`)
- Computes days remaining in the current calendar month (inclusive of today, handling leap years and end-of-month edge cases).
- Day and month boundaries are **IST** (UTC+05:30): "today" is the IST date and each expense is bucketed by its IST date; naive datetimes from SQLite are treated as UTC.
- Effective spend uses `user_share_amount` (not full group bill `amount`) so Udhaar splits never distort personal budgets!
- Formula:
  - `monthly_discretionary = max(0, monthly_income - fixed_bills_total - monthly_savings_target)`
  - `spent_before_today = sum(user_share_amount for expenses in current month before today 00:00)`
  - `remaining_month_pool = monthly_discretionary - spent_before_today`
  - `daily_limit = max(0, round(remaining_month_pool / days_left_including_today, 2))`
  - `left_today = round(daily_limit - spent_today, 2)` (can go negative to show exact overspend!)
- **Kanjoos Rank Ladder:** XP awarded for logging (+5), swiping triage (+10), staying under daily budget (+25), and claiming real savings (+30):
  - `0–99 XP`: *Fuzool Kharch*
  - `100–299 XP`: *Thoda Sambhal*
  - `300–699 XP`: *Hoshiyar*
  - `700–1499 XP`: *Chatur Baniya*
  - `1500+ XP`: *Kanjoos-e-Azam*

### 5.2 Dynamic City Detection & 4-Metro Commute Trade-Off Engine (`engines/transit.py`)
1. **Dynamic City Resolution:**
   - Accepts explicit `city`, GPS `(lat, lng)` (nearest city bounding box / Haversine match across Bengaluru, Delhi NCR, Mumbai, Hyderabad, Chennai, Kolkata, Pune + reverse-geocode fallback), OR infers city dynamically from landmarks mentioned in the user's query (e.g., *"Indiranagar to Majestic"* -> `Bengaluru`, *"Hauz Khas to Rajiv Chowk"* -> `Delhi NCR`, *"Andheri to BKC"* -> `Mumbai`, *"Hitec City to Ameerpet"* -> `Hyderabad`).
2. **Multi-City Metro Network Graph + Dijkstra Shortest Path:**
   - Bundled accurate station graphs (`data/metro_networks.py`) for:
     - **Bengaluru (Namma Metro):** Purple Line, Green Line, Yellow Line (interchanges at Majestic, RV Road) + major city hubs mapped to nearest stations (Koramangala, Bellandur, HSR, Electronic City, Airport, MG Road, Indiranagar, Whitefield, etc.).
     - **Delhi NCR (DMRC):** Yellow, Blue, Magenta, Violet, Red, Pink, Airport Express lines (interchanges at Rajiv Chowk, Hauz Khas, Kashmere Gate, Mandi House, Botanical Garden, Central Secretariat, Janakpuri West, etc.).
     - **Mumbai (Metro + Local Rail):** Line 1 (Versova–Ghatkopar), Line 2A/7 (Dahisar–Andheri W/Gundavali), Line 3 Aqua (Aarey–BKC–Colaba), plus Western/Central Suburban connectors.
     - **Hyderabad (HMRL):** Red, Blue, and Green lines (interchanges at Ameerpet, MG Bus Station, Parade Ground).
   - **Routing Algorithm:**
     - Geocodes/matches Origin & Destination landmarks to `(lat, lng)`.
     - Computes straight-line × urban road tortuosity factor (`1.32x`) — or optional live OSRM road distance when reachable — to estimate **Auto/Cab fare** (city-specific base + per-km + traffic time + peak surge) vs. **Metro/Public Transit itinerary**:
       - First-mile distance (Origin -> Nearest Station): walk if ≤ 1.1 km, else feeder auto/e-rickshaw (₹30–₹50).
       - Metro leg: **Dijkstra shortest path** minimizing `(travel_mins + interchange_penalty_mins)` across lines, computing exact station hops, interchanges, and city-specific **official distance-slab fare**.
       - Last-mile distance (Dest Station -> Destination): walk if ≤ 1.1 km, else feeder auto.
   - **Dynamic Non-Metro City / Poor-Metro-Coverage Handling:**
     - If the user's city has no metro network (e.g., Pune outer corridor, Jaipur, Lucknow, Tier-2 cities) OR nearest metro station is > 4.5 km away, dynamically evaluates **City AC/Non-AC Bus + Shared Auto / Rapido Bike** trade-offs instead of hallucinating a metro line!
3. **Personalized Trade-Off Math (`transit_preference` aware):**
   - Evaluates against user's preferences:
     - `always_suggest`: Recommends Metro/Public Transit whenever it is cheaper and adds ≤ `max_extra_transit_mins + 15`.
     - `smart_tradeoff` (default): Recommends Metro if `money_saved >= min_transit_savings_inr` AND (`extra_mins <= 0` OR `(extra_mins <= max_extra_transit_mins AND implied_hourly_savings >= time_value_per_hour)`).
     - `metro_only`: Recommends Metro only if total walking/feeder distance is comfortable and route uses Metro rail.
     - `comfort_first`: Recommends Metro only when savings ≥ ₹150 and extra time ≤ 10 mins (or Metro is actually *faster* than traffic!).

### 5.3 Zomato & Swiggy MCP Adapter + Landed-Cost & Recipe Engine (`engines/food_mcp.py`)
- **Dual-Mode Provider Pattern:**
  1. **`LiveMCPFoodAdapter`**: Uses the official Python `mcp` SDK (`streamablehttp_client`) to connect to:
     - **Zomato MCP:** `https://mcp-server.zomato.com/mcp` (per-user OAuth bearer token via PKCE/OAuth flow exposed in `/api/food/mcp/oauth/{provider}`).
     - **Swiggy Builders Club MCP:** configurable `SWIGGY_MCP_URL` / `SWIGGY_INSTAMART_MCP_URL` (local loopback or hosted OAuth endpoint).
     - Dynamically discovers tool schemas (`session.list_tools()`), binds them to `sarvam-105b` tool-calling, executes `session.call_tool(...)`, and normalizes results into `FoodOption`.
  - The backend only connects to the server-configured MCP URL for each provider (`ZOMATO_MCP_URL`, `SWIGGY_MCP_URL`, `SWIGGY_INSTAMART_MCP_URL`); `PATCH /api/food/mcp/{provider}` rejects any other `server_url` (SSRF guard). The OAuth callback verifies `state` but does not store the authorization code (token exchange is not implemented), so connections stay in sandbox.
  2. **`SandboxFoodAdapter`**: Toggleable per-user (default active until OAuth is linked, or manually switchable in UI at any time!). Uses identical tool schemas over rich realistic catalogs for Bengaluru, Delhi NCR, Mumbai, and Hyderabad — including **true landed cost** calculation:
     $$\text{Landed Cost} = \text{Base Item Price} + \text{Packaging} + \text{Delivery Fee} + \text{Platform Fee} + \text{GST (5\%)} - \text{Applicable Coupon}$$
- **Alternative Ranking:** Filters dishes matching the user's craving with rating ≥ `min_rating` (default `4.1★`), sorts by true landed cost, compares Zomato vs. Swiggy side-by-side, and pairs them with a `sarvam-105b` **15-Minute Easy Home Recipe** (with per-serving ingredient cost in ₹ and step-by-step instructions ready for `bulbul` TTS!).

### 5.4 Quick-Commerce Impulse Shield & Convenience Tax (`engines/impulse.py`)
- Detects quick-commerce apps (`Zepto`, `Blinkit`, `Swiggy Instamart`, `BigBasket Now`, `Flipkart Minutes`, `Dunzo`).
- Computes composite impulse signals:
  1. `sarvam-prism` calibrated `impulse` probability and `should_nudge` probability.
  2. Late-night multiplier (`22:00–03:30 IST`).
  3. Junk SKU dictionary match (chips, soda, chocolates, ice cream, cookies, energy drinks, instant snacks) vs. staples (milk, eggs, atta, dal, veggies, fruits, curd).
  4. Small-cart fee ratio (`convenience_fee_total / total_amount > 0.12`).
- Generates a subtle, non-preachy localized nudge (*"Was that really necessary?"*) styled by user persona via `sarvam-105b-conversations` + `bulbul` audio, and suggests moving recurring staples to the **Weekly Bulk Grocery List** with calculated monthly fee savings.

---

## 6. Security, Privacy & Resilience

- **Secret Hygiene:** `.env` is strictly gitignored; `config.py` reads `SARVAM_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `JWT_SECRET` without ever logging them.
- **SMS Redaction:** Before parsing bank/UPI SMS text with Sarvam LLMs, regex redacts 10–16 digit account/card numbers (`A/c XX1234` -> `A/c [REDACTED]`), spaced/dashed card (4×4) and Aadhaar (3×4) numbers, and OTPs. Credit, refund, cashback and OTP SMS are never logged as spends.
- **Paid Sarvam usage guards:** all paid Sarvam routes require sign-in; `app/ratelimit.py` keeps an in-process per-user sliding window (`SARVAM_USER_RPM`, 429 + `Retry-After`) and upload caps (10 MiB audio, 8 MiB receipts, 413); `sarvam/client.py` counts every paid call (retries included) against `SARVAM_DAILY_CALL_CAP` per IST day and raises `SarvamBudgetExceeded`, which routes map to 429 while the parser and coach fall back to heuristics. Both counters are per process, so run one API worker.
- **Bounded retries:** idempotent Sarvam HTTP calls (chat, Prism, STT, translate, language ID, transliterate) make at most 3 attempts on connect/read timeouts and 429/502/503/504 with 0.5 s / 1 s jittered backoff (`Retry-After` honoured up to 5 s). Voice-clone creation, document jobs and receipt extraction are not retried.
- **Webhooks fail closed:** Telegram requires `TELEGRAM_WEBHOOK_SECRET` in `X-Telegram-Bot-Api-Secret-Token`; WhatsApp requires `X-Hub-Signature-256` = HMAC-SHA256(`WHATSAPP_APP_SECRET`, raw body). Unset secret = 503, mismatch = 403, unknown sender = nothing written.
- **Output safety:** statement HTML escapes every user and LLM value and renders in a `sandbox=""` iframe; CSV exports prefix `'` to text cells starting with `= + - @ \t \r`; statements are emailed only to the signed-in user's address.
- **Production guard:** `APP_ENV=production` refuses the default `JWT_SECRET` (or one under 32 chars) and the default `WHATSAPP_VERIFY_TOKEN`, and disables the server-side Splitwise key fallback. `GET /ready` returns 200 only when the database answers.
- **Latency & Graceful Degradation:**
  - TTS audio cache keyed by `(hash(text), lang, speaker, model)` avoids repeat Sarvam TTS calls for greetings, persona previews, and repeated nudges.
  - If any external API times out or is unreachable offline, deterministic heuristic fallbacks keep core expense logging, metro routing, and sandbox comparisons functional while surfacing clear status indicators.
