# Kanjoos-e-Azam — Feature Catalog & Tracker

This document is the single source of truth for **what features Kanjoos-e-Azam supports**, how each feature works across **Website (PWA)** and **Mobile App (Capacitor/Native)**, and its live sprint status.

**Status Legend:** `[ ]` Planned | `[/]` In Progress | `[x]` Implemented & Verified

---

## 1. Authentication, Onboarding & Localization

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-01** | **Google Sign-In (Live OAuth 2.0)** | Sign in with Google OAuth / OIDC; JWT session cookies + bearer token support; seamless Guest/Demo sign-in for zero-config local evaluation | Supported | Supported (OAuth deep-link) | `[x]` |
| **F-02** | **22-Language Selector + Code-Mix Mode** | Select preferred language during initial onboarding (22 scheduled Indian languages + English) and toggle Pure Regional vs. Code-Mixed (`Hinglish`, `Tanglish`, etc.) | Supported | Supported | `[x]` |
| **F-03** | **Kanjoos Coach Persona + Live Voice Preview** | Choose between *Strict Desi Parent (Munim-ji)*, *Witty Best Friend*, or *Calm CA Advisor*, with instant `bulbul` voice preview in selected language | Supported | Supported | `[x]` |
| **F-04** | **Dynamic City Detection & Picker** | Automatically detect current city via Browser/GPS Geolocation + landmark inference, or let user pick/switch city manually (Bengaluru, Delhi NCR, Mumbai, Hyderabad, or Other) | Supported | Supported (GPS) | `[x]` |
| **F-05** | **Metro & Public Transit Preference** | Dedicated onboarding + settings toggle for saving money via public transport (`always_suggest`, `smart_tradeoff`, `metro_only`, `comfort_first`) plus max extra minutes & min savings ₹ threshold | Supported | Supported | `[x]` |
| **F-06** | **Daily Safe-to-Spend Setup** | Configure monthly income/pocket money, fixed bills, savings target, and first Goal Jar to dynamically compute daily budget | Supported | Supported | `[x]` |

---

## 2. Multi-Modal Expense Capture

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-07** | **1-Tap Multilingual Voice Dump** | Record speech in any of 22 Indian languages/code-mix (`saaras:v4`) -> extract 1 or multiple expenses in a single sentence (`sarvam-105b`), understanding Indian slang (*dedh sau*, *dhai sau*, *2k*) | Supported (Web Audio) | Supported (Native Mic) | `[x]` |
| **F-08** | **Receipt & UPI Screenshot OCR** | Upload/photograph GPay/PhonePe/Paytm screenshots, Zomato/Swiggy invoices, Zepto/Blinkit bills, or regional kirana receipts (`sarvam-vision` Doc AI) -> structured merchant, line items, and hidden fees | Supported (Upload/Camera) | Supported (Native Camera) | `[x]` |
| **F-09** | **Bank / UPI SMS Batch Paste** | Paste single or multiple bank/UPI debit SMS messages -> redact account numbers, parse amounts/merchants/timestamps into structured expenses with duplicate guard | Supported | Supported (+ future Android SMS share) | `[x]` |
| **F-10** | **Quick-Add Examples & Instant Text Input** | 1-tap Hinglish sample chips and instant natural-language capture bar | Supported | Supported | `[x]` |
| **F-11** | **Friend Splits & "Dost Udhaar" Ledger** | Split group payments (e.g., ₹2,400 dinner for 4 -> ₹600 impacts user's daily budget; ₹1,800 tracked as pending IOUs with 1-tap settle) | Supported | Supported | `[x]` |
| **F-12** | **Recurring Bills & Subscription Watch** | Track monthly fixed bills (Rent, Wi-Fi, OTT, Gym) via backend API & seeded data | Supported | Supported | `[x]` |

---

## 3. Daily Goals, Segregation & Behavioral Triage

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-13** | **Dynamic Daily Safe-to-Spend Gauge** | Real-time remaining daily allowance recalibrated for days left in month, with overspend recovery and tomorrow projection | Supported | Supported | `[x]` |
| **F-14** | **Two-Axis Auto-Segregation (`sarvam-prism`)** | Instant ~200ms classification of every transaction into Primary Category + Intent Tier (`Need`, `Want`, `Impulse`) + impulse confidence score | Supported | Supported | `[x]` |
| **F-15** | **Line-Item Bill Splitter** | Split mixed bills (e.g., Blinkit/Zepto order with milk + chips + handling fee) so individual items move cleanly between `Essential`, `Want`, `Impulse`, and `Convenience Tax` | Supported | Supported | `[x]` |
| **F-16** | **Interactive Bucket Shifting & Nightly Triage** | Shift any expense across `Need`/`Want`/`Impulse` in 1 tap; 60-second evening *"Hisab-Kitab"* triage deck (*Worth It* vs. *Impulse/Regret*) | Supported | Supported | `[x]` |
| **F-17** | **Goal Jars, Streaks & Kanjoos Ranks** | Visual savings jars, *"Claim Savings"* button when user follows a recommendation, daily streak, and rank ladder (*Fuzool Kharch* -> *Kanjoos-e-Azam*) | Supported | Supported | `[x]` |

---

## 4. Intelligent Savings & Recommendation Engines

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-18** | **Quick-Commerce Impulse Shield** | Detects Zepto/Blinkit/Instamart orders, late-night cravings (10 PM–4 AM IST), small-cart handling fees, and junk items -> subtle persona nudge (*"Was that really necessary?"*) with audio + 1-tap Split / Weekly Bulk List; suppresses shaming for pharmacy/medicine | Supported | Supported | `[x]` |
| **F-19** | **Convenience Tax Dashboard** | Automatically sums hidden delivery, platform, packaging, handling, and surge fees across apps so users see their true monthly convenience tax | Supported | Supported | `[x]` |
| **F-20** | **Dynamic Commute Trade-Off Analyzer** | Dynamically checks whether Metro or Public Transit is viable in the user's current city (Bengaluru, Delhi NCR, Mumbai, Hyderabad + non-metro public bus heuristic); analyzes exact ₹ saved vs. extra minutes (`₹/hr` trade-off) and repeat route leaks | Supported | Supported (GPS Origin) | `[x]` |
| **F-21** | **Food & Craving Optimizer (Zomato & Swiggy MCP)** | Connects via real MCP client adapters (Zomato MCP & Swiggy Builders Club MCP) + OAuth UI + toggleable realistic Sandbox; finds cheaper ≥4.1★ alternatives comparing true landed cost (base + delivery + packaging + GST - coupon) | Supported | Supported | `[x]` |
| **F-22** | **15-Minute Easy Home Recipe Generator** | Side-by-side with delivery deals, `sarvam-105b` generates quick beginner/hostel-friendly Indian recipes with exact home cost vs. delivery cost + step-by-step `bulbul` voice cooking instructions | Supported | Supported | `[x]` |

---

## 5. Conversational Multilingual Voice Coach

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-23** | **Munim-ji / Kanjoos Buddy Voice Chat** | Full multilingual voice + text assistant (`saaras:v4` + `sarvam-105b-conversations` + `bulbul`) answering live spending queries, affordability checks, route advice, and meal ideas | Supported | Supported | `[x]` |
| **F-24** | **Morning Audio Briefing & Demo Seeder** | 15-second spoken daily summary + 1-click realistic Indian Demo Seeder for instant evaluation | Supported | Supported | `[x]` |

## Sprint 2 — Full 22-Language UI, Mobile Killer UX & Money Tools (`F-25`–`F-35`)

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-25** | **Full 22-Language Dynamic UI Localization** | Dynamically translates all 59 static UI tabs, buttons, headings, filters & modal labels into all 22 Indian languages + English via Sarvam (`GET /api/sarvam/ui-strings/{lang}`) with disk + client caching | Supported | Supported | `[x]` |
| **F-26** | **Native Split-Bill Modal** | Interactive tactile line-item bill splitter across `Need` / `Want` / `Impulse` / `Fee` with live bucket subtotals & haptics | Supported | Supported (`SplitItemsModal`) | `[x]` |
| **F-27** | **Scheduled Daily Push Notifications** | Local `expo-notifications` daily scheduler: 8:30 AM Spoken Briefing + 9:30 PM Nightly Hisab-Kitab Triage reminder + 2s test trigger | N/A (Mobile) | Supported | `[x]` |
| **F-28** | **Offline Expense Sync Queue** | `AsyncStorage` offline queue captures expenses with zero signal and flushes automatically on reconnect / banner tap | PWA Shell | Supported (`offlineQueue.ts`) | `[x]` |
| **F-29** | **Splitwise API v3.0 & Flatmates Minimal UPI Settlement** | Connects Splitwise API (or Sandbox), syncs personal share to budget without duplicates, computes optimal minimal transfers & `upi://pay` links | Supported | Supported (Native UPI link) | `[x]` |
| **F-30** | **Subscription & Silent Auto-Pay Assassin** | Evaluates ROI (`KEEP` / `REVIEW` / `KILL` / `ESSENTIAL`), tracks uses, annual savings & pause/kill (+25 XP) | Supported | Supported | `[x]` |
| **F-31** | **Email Purpose-Annotated Statement & Bank CSV Audit** | Emails HTML + CSV report with human spending descriptions & line items + 60s spoken Sarvam Money Roast + Bank CSV narration matcher | Supported | Supported | `[x]` |
| **F-32** | **Chillar Auto-Sweep & Festival Sale Shield** | Auto-rounds spends (`₹10` / `₹50` / `₹100`) into Goal Jars + locks hard Festival/Sale Cap with Safe/Warning/Breached tracking | Supported | Supported | `[x]` |
| **F-33** | **Consent-Based Voice Cloning** | Explicit speaker consent guard + 10s mic sample -> `sarvamai` `voice_cloning` for personalized spoken nudges | Supported | Supported | `[x]` |
| **F-34** | **Bilingual Receipt Warranty & Tax Vault** | Stores electronics warranties (with expiry countdown), 80D medical & HRA rent receipts + 1-tap 22-language Sarvam translation | Supported | Supported | `[x]` |
| **F-35** | **WhatsApp/Telegram Bot Bridge & Live Call Munim-ji** | Real WhatsApp Cloud & Telegram webhooks + interactive simulator + Full-Duplex `WS /api/sarvam/ws/call-munimji` voice call | Supported | Supported | `[x]` |
| **F-36** | **24-Hour "Pause & Cool-Off" Vault (Anti-Impulse Cart Blocker)** | Parks tempting Amazon/Myntra/Flipkart/Instamart buys until 10 AM IST next day (with `sarvam-prism` regret score + `bulbul` voice check-in + mobile push alert); resisting drops full amount into Goal Jar (+50 XP) | Supported | Supported (`expo-notifications`) | `[x]` |

## Behaviour Changes — Security & Correctness Fixes (2026-12-30)

| Feature | Change |
| :--- | :--- |
| **F-01** Sign-in | Instant Demo only for `@kanjoos.app` (shared sandbox accounts, `DEMO_LOGIN_ENABLED` to turn off); Google-linked accounts must use Google; web OAuth token arrives in the URL fragment |
| **F-07 / F-09 / F-10** Capture | `Rs 1,200` and `1,00,000` parse as one amount; credit/refund/cashback/OTP SMS are not logged; `withdrawn` counts as a debit; spaced card/Aadhaar numbers redacted |
| **F-13** Safe-to-Spend | Day/month boundaries follow IST |
| **F-21** Food MCP | Only server-configured MCP URLs; OAuth callback does not mark a provider live (sandbox remains the data source) |
| **F-23** Voice coach & voice routes | Sign-in required on TTS/translate/pronunciation routes; per-user limit (20/min default) and server daily cap answer 429; audio uploads capped at 10 MiB; live sockets use a 60 s ticket |
| **F-28** Offline queue | Queues only on network failure, retries with an idempotency id (never double-saves), keeps items added during a sync |
| **F-29** Splitwise | Live sync uses only the user's own key (server key only in development); a failed live sync imports nothing; live expenses keep their dates; group splits accept only members and split in exact paise |
| Cool-Off Vault | "Resisted" (+50 XP) only after the unlock time (409 before); "Bought" still allowed early |
| Statements & bank audit | Email goes only to your own address (demo accounts: preview only); preview HTML escaped and sandboxed; CSV formula cells neutralised; each logged expense matches at most one bank row |
| Bots (WhatsApp/Telegram) | Real webhooks need their secret (503 until configured) and only log for linked chats/phones; the in-app simulator is unchanged |
| Voice cloning | Disabled on shared demo accounts |
