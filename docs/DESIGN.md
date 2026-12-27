# Kanjoos-e-Azam — UI/UX Design System & User Flows

This document defines the visual language, interaction architecture, multilingual typography, and intuitive user flows for **Kanjoos-e-Azam** across **Mobile App / PWA** and **Desktop Web**.

---

## 1. Design Philosophy: "Warm Desi Craft Meets Modern Fintech"

Most finance apps feel either cold and intimidating (spreadsheets & corporate blue) or childish. **Kanjoos-e-Azam** strikes a distinctive, joyful balance:
- **Warm, Tactile & Grounded:** Inspired by modern Indian craft — warm alabaster/sand surfaces, deep emerald prosperity greens, terracotta/saffron energy accents, and royal indigo highlights. No generic flat gray or sterile SaaS blue.
- **Calm Clarity Under Pressure:** Money anxiety is real. Overspending turns indicators a warm amber/coral with constructive *next actions* rather than harsh red error screens.
- **Voice-First, Thumb-First:** On mobile, the **Primary Action (Hold/Tap to Speak Expenses)** sits dead-center in the bottom thumb zone so logging a ₹20 chai or ₹180 auto takes 3 seconds with one hand.
- **Playful, Non-Preachy Wit:** Subtle micro-copy in the user's chosen language & persona (*"Bhai, 11:45 PM Blinkit... was that really necessary?"*) feels like a caring friend, never a lecturing bank.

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
