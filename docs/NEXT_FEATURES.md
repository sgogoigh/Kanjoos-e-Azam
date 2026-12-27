# Kanjoos-e-Azam — Next-Wave Feature Proposals (Interactive Discussion)

This document captures high-impact, realistic features tailored to normal Indian expense habits and Sarvam AI's full sovereign SDK — organized for interactive prioritization before Sprint 2.

---

## Pillar A: High-Impact Behavioral Saving Features (Everyday India)

### 1. 24-Hour "Pause & Cool-Off" Vault (Anti-Impulse Cart Blocker) (`IMPLEMENTED ✅`)
- **Real Problem:** Midnight Amazon/Myntra/Flipkart/Swiggy Instamart impulse buys often feel regrettable by 10 AM the next day.
- **How It Works:** User parks a tempting item (e.g. *"Puma RS-X Sneakers ₹2,499 on Myntra"*) -> freezes for 24h / 48h or until tomorrow **10:00 AM IST** (with real local push wakeup on mobile via `expo-notifications`). At check-in, user hears a playful morning voice nudge and taps **"Skip — Drop ₹2,499 straight into Goal Jar (+50 XP)"** or **"Still Buy"** to log consciously (`backend/app/engines/cooloff.py`, `MoneyToolsPanel.tsx`, `ToolsScreen.tsx`).
- **Sarvam Angle:** `sarvam-prism` scores impulse regret likelihood; `sarvam-105b-conversations` + `bulbul` deliver the playful morning check-in in the user's language.

### 2. "Flatmates / Roommates / Family Shared Ledger" + Splitwise API (`IMPLEMENTED ✅`)
- **Real Problem:** In India, roommates share rent, maid, electricity, Wi-Fi, water cans, and Blinkit groceries — spreadsheets always break down.
- **How It Works:** Shared mini-groups with automatic **minimal-transfer settlement math** (e.g., instead of 6 UPI transfers, computes *"Rahul pays Priya ₹840 — everyone settled!"*) plus 1-tap `upi://pay` deep-links AND real **Splitwise REST API v3.0** connector (+ realistic Sandbox toggle) that syncs ONLY your personal share directly into Daily Safe-to-Spend (`backend/app/engines/splitwise.py`, `MoneyToolsPanel.tsx`, `ToolsScreen.tsx`).

### 3. Subscription & Silent Auto-Pay Assassin (`IMPLEMENTED ✅`)
- **Real Problem:** Forgotten ₹199–₹649 UPI AutoPay mandates (OTT trials, unused gym, cloud storage, Swiggy One / Zomato Gold renewals).
- **How It Works:** Tracks UPI AutoPay mandates + compares **membership ROI** (`KEEP` / `REVIEW` / `KILL` / `ESSENTIAL`), renewal countdowns, annual savings total, and +25 Kanjoos XP on pausing/cancelling (`backend/app/engines/subscriptions.py`).

### 4. Purpose-Annotated Spending Statement Emailer & Bank CSV Forensic Audit (`IMPLEMENTED ✅`)
- **Real Problem:** Bank statements only show cryptic UPI transaction narrations (e.g. `UPI/DR/892193/ZOMATO`) without explaining *why* you spent the money.
- **How It Works:** Generates & emails a clean HTML + downloadable CSV statement containing every human description, line-item split, and category via SMTP (with instant HTML preview fallback), includes a **60-second Spoken Monthly Money Roast** (`bulbul` in the user's language), and cross-references pasted bank CSV rows against Kanjoos descriptions (`backend/app/engines/statement_audit.py`).

### 5. "Chillar Auto-Sweep" Micro-Savings & Festival / Sale Shield (`IMPLEMENTED ✅`)
- **Real Problem:** Big Billion Days / Great Indian Festival / Diwali sales wipe out 3 months of savings in 48 hours.
- **How It Works:** Round-up virtual chillar auto-sweep (`₹10` / `₹50` / `₹100` tiers automatically swept on every expense into Goal Jars) + **Sale Shield Mode** that locks a hard Festival Sale Cap with Safe/Warning/Breached tracking (`backend/app/engines/chillar.py`).

---

## Pillar B: Uniquely-Sarvam AI "Wow" Capabilities

### 6. Consent-Based Custom Voice Cloning (`sarvamai` `voice_cloning`) (`IMPLEMENTED ✅`)
- **How It Works:** Explicit consent gate enforced server-side + browser/native mic 10s sample recording -> `sarvamai` `voice_cloning.create_voice` + `convert` so impulse nudges speak in your own (or a consenting family member's) voice!

### 7. Bilingual Receipt Warranty & Tax Vault (`sarvam-vision` + `sarvam-translate:v1`) (`IMPLEMENTED ✅`)
- **How It Works:** Stores warranties (with expiry countdown), 80D medical bills, and HRA rent receipts, and translates regional-language bills cleanly into English or any of the 22 Indian languages via Sarvam Translate.

### 8. WhatsApp / Telegram Quick-Log Bot Bridge (`IMPLEMENTED ✅`)
- **How It Works:** Live Meta WhatsApp Cloud API (`/api/bot/whatsapp/webhook` + challenge verification) and Telegram Bot API (`/api/bot/telegram/webhook`) webhooks plus an interactive in-app simulator hitting the exact same Sarvam expense parser and replying with updated Daily Safe-to-Spend.

### 9. Real-Time Live Voice Call Mode ("Call Munim-ji") (`IMPLEMENTED ✅`)
- **How It Works:** Full-duplex hands-free voice session (`WS /api/sarvam/ws/call-munimji`) combining `dictate_streaming` (VAD turn-taking) + `sarvam-105b-conversations` (grounded in live budget) + `text_to_speech_streaming` (`bulbul:v4-flash` + `dict_id`).

### 10. Local Kirana & Mandi Price Benchmark vs. Quick-Commerce (`EXCLUDED — Per User Request`)
- Explicitly excluded from Sprint 2 scope per user prioritization.
