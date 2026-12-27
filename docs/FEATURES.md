# Kanjoos-e-Azam — Feature Catalog & Tracker

This document is the single source of truth for **what features Kanjoos-e-Azam supports**, how each feature works across **Website (PWA)** and **Mobile App (Capacitor/Native)**, and its live sprint status.

**Status Legend:** `[ ]` Planned | `[/]` In Progress | `[x]` Implemented & Tested

---

## 1. Authentication, Onboarding & Localization

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-01** | **Google Sign-In (Live OAuth 2.0)** | Sign in with Google OAuth / OIDC; JWT session cookies + bearer token support; seamless Guest/Demo sign-in for zero-config local evaluation | Supported | Supported (OAuth deep-link) | `[ ]` |
| **F-02** | **22-Language Selector + Code-Mix Mode** | Select preferred language during initial onboarding (22 scheduled Indian languages + English) and toggle Pure Regional vs. Code-Mixed (`Hinglish`, `Tanglish`, etc.) | Supported | Supported | `[ ]` |
| **F-03** | **Kanjoos Coach Persona + Live Voice Preview** | Choose between *Strict Desi Parent (Munim-ji)*, *Witty Best Friend*, or *Calm CA Advisor*, with instant `bulbul` voice preview in selected language | Supported | Supported | `[ ]` |
| **F-04** | **Dynamic City Detection & Picker** | Automatically detect current city via Browser/GPS Geolocation + reverse geocoding, or let user pick/switch city manually (Bengaluru, Delhi NCR, Mumbai, Hyderabad, or Other) | Supported | Supported (GPS) | `[ ]` |
| **F-05** | **Metro & Public Transit Preference** | Dedicated onboarding + settings toggle for saving money via public transport (`always_suggest`, `smart_tradeoff`, `metro_only`, `comfort_first`) plus max extra minutes & min savings ₹ threshold | Supported | Supported | `[ ]` |
| **F-06** | **Daily Safe-to-Spend Setup** | Configure monthly income/pocket money, fixed bills, savings target, and first Goal Jar to dynamically compute daily budget | Supported | Supported | `[ ]` |

---

## 2. Multi-Modal Expense Capture

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-07** | **1-Tap Multilingual Voice Dump** | Record speech in any of 22 Indian languages/code-mix (`saaras:v4`) -> extract 1 or multiple expenses in a single sentence (`sarvam-105b`), understanding Indian slang (*dedh sau*, *dhai sau*, *2k*) | Supported (Web Audio) | Supported (Native Mic) | `[ ]` |
| **F-08** | **Receipt & UPI Screenshot OCR** | Upload/photograph GPay/PhonePe/Paytm screenshots, Zomato/Swiggy invoices, Zepto/Blinkit bills, or regional kirana receipts (`sarvam-vision` Doc AI) -> structured merchant, line items, and hidden fees | Supported (Upload/Camera) | Supported (Native Camera) | `[ ]` |
| **F-09** | **Bank / UPI SMS Batch Paste** | Paste single or multiple bank/UPI debit SMS messages -> redact account numbers, parse amounts/merchants/timestamps into structured expenses | Supported | Supported (+ future Android SMS share) | `[ ]` |
| **F-10** | **Quick-Add Daily Chips & Manual Form** | 1-tap customizable chips (*Chai ₹20*, *Metro ₹40*, *Lunch ₹120*) and clean manual entry | Supported | Supported | `[ ]` |
| **F-11** | **Friend Splits & "Dost Udhaar" Ledger** | Split group payments (e.g., ₹2,400 dinner for 4 -> ₹600 impacts user's daily budget; ₹1,800 tracked as pending IOUs with 1-tap settle) | Supported | Supported | `[ ]` |
| **F-12** | **Recurring Bills & Subscription Watch** | Track monthly fixed bills (Rent, Wi-Fi, OTT, Gym) with upcoming renewal reminders | Supported | Supported | `[ ]` |

---

## 3. Daily Goals, Segregation & Behavioral Triage

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-13** | **Dynamic Daily Safe-to-Spend Gauge** | Real-time remaining daily allowance recalibrated for days left in month, with overspend recovery and end-of-day surplus rollover into Goal Jars | Supported | Supported | `[ ]` |
| **F-14** | **Two-Axis Auto-Segregation (`sarvam-prism`)** | Instant ~200ms classification of every transaction into Primary Category + Intent Tier (`Need`, `Want`, `Impulse`) + impulse confidence score | Supported | Supported | `[ ]` |
| **F-15** | **Line-Item Bill Splitter** | Split mixed bills (e.g., Blinkit/Zepto order with milk + chips + handling fee) so individual items move cleanly between `Essential`, `Want`, `Impulse`, and `Convenience Tax` | Supported | Supported | `[ ]` |
| **F-16** | **Interactive Bucket Shifting & Nightly Swipe Triage** | Shift any expense across buckets/categories in 1 tap or drag-and-drop; 60-second evening *"Hisab-Kitab"* swipe review (*Worth It* vs. *Impulse/Regret*) | Supported | Supported (Touch Gestures) | `[ ]` |
| **F-17** | **Goal Jars, Streaks & Kanjoos Ranks** | Visual savings jars, *"Claim Savings"* button when user follows a recommendation, daily under-budget streak, and rank ladder (*Fuzool Kharch* -> *Kanjoos-e-Azam*) | Supported | Supported | `[ ]` |

---

## 4. Intelligent Savings & Recommendation Engines

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-18** | **Quick-Commerce Impulse Shield** | Detects Zepto/Blinkit/Instamart orders, late-night cravings (10 PM–3 AM), small-cart handling fees, and junk items -> subtle persona nudge (*"Was that really necessary?"*) with audio + 1-tap Split / Weekly Bulk List | Supported | Supported | `[ ]` |
| **F-19** | **Convenience Tax Dashboard** | Automatically sums hidden delivery, platform, packaging, handling, and surge fees across apps so users see their true monthly convenience tax | Supported | Supported | `[ ]` |
| **F-20** | **Dynamic Commute Trade-Off Analyzer** | Dynamically checks whether Metro or Public Transit is viable in the user's current city (Bengaluru, Delhi NCR, Mumbai, Hyderabad + non-metro public bus heuristic); analyzes exact ₹ saved vs. extra minutes (`₹/hr` trade-off) and repeat route leaks | Supported | Supported (GPS Origin) | `[ ]` |
| **F-21** | **Food & Craving Optimizer (Zomato & Swiggy MCP)** | Connects via real MCP client adapters (Zomato MCP & Swiggy Builders Club MCP) + OAuth UI + toggleable realistic Sandbox; finds cheaper ≥4.2★ alternatives comparing true landed cost (base + delivery + packaging - coupon) | Supported | Supported | `[ ]` |
| **F-22** | **15-Minute Easy Home Recipe Generator** | Side-by-side with delivery deals, `sarvam-105b` generates quick beginner/hostel-friendly Indian recipes with exact home cost vs. delivery cost + step-by-step `bulbul` voice cooking instructions | Supported | Supported | `[ ]` |

---

## 5. Conversational Multilingual Voice Coach

| ID | Feature | Description | Web (PWA) | Mobile App | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **F-23** | **Munim-ji / Kanjoos Buddy Voice Chat** | Full multilingual voice + text assistant (`saaras:v4` + `sarvam-105b-conversations` + `bulbul`) answering live spending queries, affordability checks, route advice, and meal ideas | Supported | Supported | `[ ]` |
| **F-24** | **Morning Audio Briefing & Demo Seeder** | 15-second spoken daily summary + 1-click realistic 14-day Indian Demo Seeder for instant evaluation | Supported | Supported | `[ ]` |

---

## 6. Cross-Platform Delivery Matrix (Web + Mobile App)

| Capability | Website (`web/` Next.js) | Installable PWA | Mobile Native App (`Capacitor`) |
| :--- | :--- | :--- | :--- |
| Responsive Mobile-First UI | Full | Full (standalone app shell) | Full (native WebView) |
| Offline App Shell & Manifest | N/A | Service Worker + `manifest.json` | Bundled assets |
| Microphone Voice Recording | `MediaRecorder` API | `MediaRecorder` API | Native audio permission + `MediaRecorder` |
| Receipt Camera Capture | File upload + `<input capture>` | Camera capture | `@capacitor/camera` |
| Dynamic City Geolocation | `navigator.geolocation` | `navigator.geolocation` | `@capacitor/geolocation` |
| Google Sign-In OAuth | Standard OAuth2 redirect | Standard OAuth2 redirect | Deep-link custom scheme callback |
