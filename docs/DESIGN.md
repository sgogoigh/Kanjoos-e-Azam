# Kanjoos-e-Azam — UI/UX Design System & User Flows

This document defines the visual language, interaction architecture, multilingual typography, and intuitive user flows for **Kanjoos-e-Azam** across **Mobile App / PWA** and **Desktop Web**.

> **Superseded visuals (2026-12-30).** The colour, type and surface tokens below describe the original "Editorial Neo-Ledger" look. The current UI is the **Jharokha Dusk** revamp: see [`DESIGN_REVAMP_PLAN.md`](DESIGN_REVAMP_PLAN.md) §3 for tokens and §8 for implementation notes, and `web/src/app/globals.css` as the source of truth. In short:
> - **Palette:** night `#151638`, violet `#3B2A5E`, rose `#C85A76`, saffron `#F2A541`, brass `#D9A55B`, jade `#1F9E7A`, vermilion `#D9502F` and indigo `#4B47A8`, on parchment `#F7F0E4` (light) or `#100E1C` (dark).
> - **Text:** ink `#1E1B17`, with ink-3 `#6E665A`.
> - **Type:** Fraunces 300/400 for display, Plus Jakarta Sans 400/500 for UI, JetBrains Mono for amounts and 11 px kickers, and Noto Indic at a line-height of 1.55 or more. Nothing is heavier than 500.
> - **Surfaces:** dusk-sky mastheads with a night scrim, glass telemetry, and a floating glass tab bar with a centre voice button.
> - **Mobile (Expo):** tokens are mirrored in `mobile/src/theme/tokens.ts`.
>
> The user flows and interaction architecture in this document still apply.

---

## 1. Design Philosophy: "Modern Bahi-Khata × Editorial Neo-Ledger"

Most finance apps feel either cold and intimidating (corporate blue spreadsheets) or generic AI SaaS templates (monotone puffy `rounded-3xl` cards with one repetitive sans font). **Kanjoos-e-Azam** uses a niche, tactile Indian financial editorial aesthetic:
- **3-Font Editorial Typography:**
  - **Display Serif (`Fraunces`):** Warm, authoritative serif for greetings, rupee mastheads, and section headings.
  - **UI Sans (`Plus Jakarta Sans` + Indic Noto Sans stack):** Crisp, accessible everyday UI copy across all 22 scheduled Indian languages.
  - **Financial Monospace (`JetBrains Mono`):** Strict `tabular-nums` for `₹` amounts, percentages, dates, countdowns, and ledger rows.
- **Architectural Widget Variety:** Replaces repetitive rounded bubbles with crisp hairline-bordered `ledger-sheet` folios, a custom **SVG semicircular Safe-to-Spend Arc Dial**, `2×2` vertical-rule telemetry matrices, `border-l-[3px]` tier-coded cards, underlined `.editorial-tab` navigation, and double-ruled accounting summary footers.
- **First-Class Light & Dark Mode:**
  - **Light Mode — *Bahi-Khata Archival Paper*:** Warm vellum `#F4EFE6` with subtle dot-grid texture, parchment sidebar `#ECE5D8`, cotton ledger sheets `#FCFBF7`, botanical ink `#10201B`, sindoor vermilion `#C84323`, and jade `#0D7A62`.
  - **Dark Mode — *Midnight Obsidian & Burnished Brass*:** Deep obsidian `#0D1110`, dark rail `#090C0B`, elevated pine-slate `#141A18`, warm parchment ink `#F2EDE3`, burnished brass `#E5AF56`, and glowing jade `#34C79B`.
- **User-First Left Navigation & Segregated Account Controls:**
  - Left sidebar is organized strictly around user financial life (`LEDGER`: Overview, Transactions; `MY MONEY`: Goals & Cool-Off, Splits & Friends, Statements & Vault, Subscriptions; `EVERYDAY SAVINGS`: Dining & Recipes, Commute & Transit, Ask Munim-ji) rather than developer/app-internal terms.
  - **`Preferences`** (Appearance, Language & Voice Persona, Monthly Budget Formula, City & Transit, Safe Preference Reset) and **`Settings`** (Profile, Google OAuth, Connected MCP/Splitwise Adapters, Consent Voice Clone, WhatsApp/Telegram Bots, Clear Expenses, Full Factory Account Reset) are cleanly separated at the sidebar footer alongside a dedicated Light/Dark toggle.

---

## 2. Color System & Design Tokens

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#FAF7F2` (Warm Ivory) | Primary app background (soft on eyes day & night) |
| `--bg-surface` | `#FFFFFF` | Elevated cards with subtle `#EAE2D6` hairline borders |
| `--bg-dark-card` | `#122620` (Deep Royal Pine) | Hero Daily Safe-to-Spend card & Voice Coach modal |
| `--brand-emerald` | `#0F766E` / `#10B981` | Savings, under-budget safe zone, Goal Jar fills, Metro savings |
| `--brand-saffron` | `#EA580C` / `#F59E0B` | Primary voice CTA pulse, Kanjoos Streak flames, cautions |
| `--brand-indigo` | `#3730A3` | MCP Food & AI Insights accents |
| `--tier-need` | `#047857` (Bg `#ECFDF5`) | Essential / Need badge |
| `--tier-want` | `#B45309` (Bg `#FFFBEB`) | Planned Want badge |
| `--tier-impulse` | `#BE123C` (Bg `#FFF1F2`) | Impulse / Junk badge |
| `--tier-fee` | `#6D28D9` (Bg `#F5F3FF`) | Hidden Convenience Tax badge |
| `--text-primary` | `#1C1917` (Warm Charcoal) | High-contrast readable body & figures |
| `--text-muted` | `#6B655E` | Secondary metadata, timestamps, hints |

---

## 3. Multilingual & Indic Script Typography

Because **Kanjoos-e-Azam** renders **22 Indian languages + English** alongside rupee figures:
- **Latin & Tabular Numbers:** `Plus Jakarta Sans` (headings/UI) + `JetBrains Mono` / `tabular-nums` for aligned ₹ figures so budgets never jitter when updating.
- **Indic Script Fallback Stack:** `Noto Sans Devanagari`, `Noto Sans Tamil`, `Noto Sans Telugu`, `Noto Sans Bengali`, `Noto Sans Kannada`, `Noto Sans Malayalam`, `Noto Sans Gujarati`, `Noto Sans Gurmukhi`, `Noto Sans Oriya` — loaded cleanly via Google Fonts / CSS fallbacks with generous `line-height: 1.55` so Indic matras (vowel diacritics) never clip!
- **Currency Formatting:** Indian numbering system (`₹1,25,400`, not `₹125,400`) via `Intl.NumberFormat('en-IN')`.

---

## 4. Responsive Shell: Mobile App (PWA) & Desktop Web

### Mobile App Layout (`< 768px` — Primary Daily Use)
```text
┌────────────────────────────────────┐
│  [Avatar] Kanjoos-e-Azam  [📍BLR]  │  <- Compact top bar: city pill, lang pill, streak flame
├────────────────────────────────────┤
│  ┌──────────────────────────────┐  │
│  │   DAILY SAFE-TO-SPEND        │  │  <- Deep Pine hero card w/ radial gauge
│  │        ₹ 315 left            │  │     "of ₹500 today · 4-day streak 🔥"
│  └──────────────────────────────┘  │
│                                    │
│  [⚡ Quick Add] [📸 Scan] [📩 SMS] │  <- Horizontal 1-tap capture strip
│                                    │
│  ┌──────────────────────────────┐  │
│  │ 🤔 Blinkit ₹245 · 11:42 PM   │  │  <- Subtle Impulse Nudge card w/ ▶ voice play
│  │ "Was that really necessary?" │  │     [Split Bill] [Impulse] [Worth It]
│  └──────────────────────────────┘  │
│                                    │
│  Recent Spends & Buckets...        │
├────────────────────────────────────┤
│  Home   Buckets  (🎙️)  Deals  Coach │  <- Sticky bottom nav + raised center Mic FAB
└────────────────────────────────────┘
```

### Desktop Web Layout (`≥ 1024px` — Deep Planning & Analytics)
- **Left Rail (240px):** Brand logo, Language/City quick switcher, Nav links (`Dashboard`, `Buckets & Triage`, `Food MCP & Recipes`, `Commute Analyzer`, `Voice Coach`, `Goal Jars & Udhaar`, `Settings & MCP`), Kanjoos Rank progress card.
- **Main Stage:** Two-column responsive grid pairing the **Daily Safe-to-Spend Hero + Quick Multi-Modal Capture** alongside **Active Smart Nudges, Convenience Tax Breakdown, and Goal Jars**.
- **Floating Voice Dock:** Always-accessible press-to-talk bar in the bottom-right corner so users can speak expenses or ask Munim-ji from any page.

---

## 5. Key Screen Flows & Micro-Interactions

### 5.1 5-Step Guided Onboarding (First Launch)
1. **Welcome & Sign-In:** Google Sign-In button + Instant Demo/Guest Start.
2. **Language & Code-Mix:** Visual language grid showing native scripts (`हिन्दी`, `தமிழ்`, `తెలుగు`, `বাংলা`, `ಕನ್ನಡ`, `मराठी`, `ગુજરાતી`, `മലയാളം`, `ਪੰਜਾਬੀ`, `ଓଡ଼ିଆ`, + 12 more + English) and a clear toggle: *"Talk like real life (Code-Mix: Hinglish/Tanglish)"*.
3. **Voice Coach Persona:** 3 illustrated cards (*Strict Desi Parent*, *Witty Dost*, *Calm CA*) each with a **▶ Hear Sample** button playing live `bulbul` audio in the selected language!
4. **Budget & First Goal Jar:** Sliders/inputs for Monthly Income, Fixed Bills, Savings Target -> live animated preview of **Daily Safe-to-Spend (₹/day)** + create first Goal Jar.
5. **City, Location & Public Transit Preference:**
   - Button: **"📍 Detect My City Automatically"** (Geolocation API) OR manual city pills (`Bengaluru`, `Delhi NCR`, `Mumbai`, `Hyderabad`, `Other`).
   - Clear toggle card: **"Save money with Metro & Public Transport?"** (`Smart Trade-Off` / `Always Suggest` / `Metro Only` / `Comfort First`) + comfort slider (*"Max extra mins I'm okay with: 15 min"*).
   - Optional Zomato/Swiggy MCP connect or *"Use Realistic Sandbox for Now"*.

### 5.2 Voice Capture & Live Confirmation Sheet
- Press & hold (or tap toggle) center **Mic FAB** -> glowing saffron waveform pulses with live recording timer.
- Release -> shows animated pipeline pills: `Hearing (Saaras V4)` -> `Extracting (Sarvam 105B)` -> `Scoring (Sarvam Prism)`.
- Displays clean **Review Cards** for all extracted expenses (1 or multiple from one sentence!), showing auto-detected Category, Intent Tier badge, and Udhaar split toggle -> 1-tap **"Save All"** immediately updates the Daily Gauge and pops any relevant Impulse/Commute/Food recommendation card with a **▶ Play Voice Nudge** button.

### 5.3 Bucket Segregation, Line-Item Splitter & Nightly Swipe Triage
- **Bucket Board:** Filterable tabs (`All`, `Essential`, `Planned Want`, `Impulse`, `Convenience Tax`). Every transaction card has 1-tap pill buttons to shift across `Need` / `Want` / `Impulse` immediately — zero friction!
- **Line-Item Splitter Modal:** Clicking **"Split Items"** on a Zepto/Blinkit/Swiggy order lists each product with instant Need/Impulse toggles + a live summary bar (*"₹164 Essential · ₹195 Impulse · ₹45 Convenience Tax"*).
- **Nightly Swipe Triage ("Hisab-Kitab"):** Stacked swipeable card deck with Framer Motion drag physics:
  - Drag Right (green glow) -> **Worth It**
  - Drag Left (rose glow) -> **Regret / Impulse**
  - Tap bottom chip -> **Shift Category / Split**

### 5.4 Food MCP + Recipe Advisor Screen
- Search bar (text or voice): *"What are you craving right now?"* + quick craving chips (*Biryani*, *Paneer Roll*, *Masala Dosa*, *Cold Coffee*, *Momos*).
- Top status pill shows **MCP Mode:** `🟢 Zomato Live MCP` / `🟢 Swiggy Live MCP` OR `🧪 Realistic City Sandbox (Toggle)` + **"Connect Zomato / Swiggy OAuth"** drawer.
- Renders a crisp **3-Column Comparison**:
  1. **Smartest Delivery Deal (≥4.2★)** — transparent fee breakdown (`Base + Delivery + Packaging + GST - Coupon = Landed ₹`) comparing Zomato vs. Swiggy.
  2. **15-Min Easy Home Recipe** — ingredients checklist, home cost (₹), total saved vs. delivery, and **🔊 Cook With Me (Voice Steps)**.
  3. **Budget Impact** — shows exact remaining Daily Safe-to-Spend for each choice + **"I Picked Smarter — Claim ₹185 Savings!"** button.

### 5.5 Dynamic Commute Trade-Off Screen
- Auto-populates current detected city badge (editable anytime) + Origin & Destination inputs (with popular city landmark autocomplete + **"Use Current GPS"** for origin).
- Side-by-side cards: **Auto / Cab** vs. **Recommended Metro / Public Transit Line** (with color-coded metro line chips like `Purple Line`, `Yellow Line`, `Blue Line`, `Aqua Line`, interchange pills, walking/feeder leg breakdown).
- Prominent **Verdict Banner:**
  - *Green Win:* **"Metro Wins! Save ₹170 for just +6 mins (₹1,700/hr value)"** + **"I Took Metro — Claim ₹170!"**
  - *Honest Call:* **"Auto Makes Sense Today — Metro adds +36 mins to save only ₹45."**

---

## 6. Accessibility & Delight Checklist
- High-contrast text (WCAG AA ≥ 4.5:1) on both warm ivory and deep pine surfaces.
- Every voice feature has a seamless text fallback (never voice-only).
- Every TTS audio reply also renders full localized text so users in quiet offices/metros can read silently.
- Celebratory subtle confetti & progress ring animation whenever a user claims savings into a Goal Jar.
