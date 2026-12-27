# Kanjoos-e-Azam — Next-Wave Feature Proposals (Interactive Discussion)

This document captures high-impact, realistic features tailored to normal Indian expense habits and Sarvam AI's full sovereign SDK — organized for interactive prioritization before Sprint 2.

---

## Pillar A: High-Impact Behavioral Saving Features (Everyday India)

### 1. 24-Hour "Pause & Cool-Off" Vault (Anti-Impulse Cart Blocker)
- **Real Problem:** Midnight Amazon/Myntra/Flipkart/Swiggy Instamart impulse buys often feel regrettable by 10 AM the next day.
- **How It Works:** User says *"I want to buy ₹2,499 sneakers on Myntra"* -> Kanjoos-e-Azam asks *"Want to park this in your 24-Hour Cool-Off Vault?"* Tomorrow at 10 AM, it pings: *"Still want those sneakers? If not, tap to drop ₹2,499 straight into your Goa Jar!"*
- **Sarvam Angle:** `sarvam-prism` scores impulse regret likelihood; `bulbul:v4-flash` delivers a playful morning check-in.

### 2. "Flatmates / Roommates / Family Shared Ledger" (Zero-Drama PG & Flat Splits)
- **Real Problem:** In India, roommates share rent, maid, electricity, Wi-Fi, water cans, and Blinkit groceries — spreadsheets always break down.
- **How It Works:** Shared mini-groups with automatic **minimal-transfer settlement math** (e.g., instead of 6 UPI transfers, computes *"Rahul pays Priya ₹840 — everyone settled!"*) plus 1-tap WhatsApp/UPI deep-link (`upi://pay?pa=...&am=840&tn=Flat+Split`).

### 3. Subscription & Silent Auto-Pay Assassin
- **Real Problem:** Forgotten ₹199–₹649 UPI AutoPay mandates (OTT trials, unused gym, cloud storage, Swiggy One / Zomato Gold renewals).
- **How It Works:** Tracks UPI AutoPay mandates + compares **membership ROI** (*"You paid ₹299 for Zomato Gold and saved ₹460 in delivery fees — KEEP!"* vs. *"You paid ₹649 for Netflix and logged 0 movie nights — PAUSE?"*).

### 4. Monthly Bank Statement PDF / CSV Forensic Audit (`sarvam-vision` + `sarvam-105b`)
- **Real Problem:** Normal people don't log every single spend manually all month, so end-of-month reality drifts.
- **How It Works:** Upload HDFC / SBI / ICICI / Axis / Paytm PDF/CSV statement -> `sarvam-vision` parses every transaction -> generates a **60-second Spoken Monthly Money Roast / Report Card** (`bulbul:v4-flash` in their language!) highlighting Top 3 Money Leaks, Total Convenience Tax, and Repeat Auto Routes.

### 5. "Chillar Auto-Sweep" Micro-Savings & Festival / Sale Shield
- **Real Problem:** Big Billion Days / Great Indian Festival / Diwali sales wipe out 3 months of savings in 48 hours.
- **How It Works:** Round-up virtual savings (spent ₹182 -> ₹18 virtual chillar into Goal Jar) + **Sale Shield Mode** that lets users pre-lock a hard Sale Cap before major Indian festival sales.

---

## Pillar B: Uniquely-Sarvam AI "Wow" Capabilities

### 6. Custom "Mom / Dad / Bestie" Voice Cloning (`sarvamai` `voice_cloning`)
- **Why It's Viral:** `sarvamai 0.1.52` ships `voice_cloning` and `voice_cloning_streaming`! With explicit consent, users could clone a friendly/funny voice sample (e.g., their own dramatic conscience or a consenting friend/sibling) to deliver *"Was that really necessary?"* nudges!

### 7. Bilingual Receipt Warranty & Tax Vault (`sarvam-vision` + `document_translation`)
- **Real Problem:** Indians lose electronics warranties, medical bills (80D/reimbursement), and rent receipts (HRA).
- **How It Works:** Auto-tag high-value shopping/medical/rent receipts, store warranty expiry reminders, and translate regional-language invoices cleanly via Sarvam `document_translation` for employer reimbursements!

### 8. WhatsApp / Telegram Quick-Log Bot Bridge
- **Real Problem:** Even opening an app feels like friction when paying at a tapri.
- **How It Works:** Forward a GPay screenshot or drop a 3-second Hindi/Tamil voice note to your Kanjoos WhatsApp/Telegram bot -> hits the exact same FastAPI `saaras:v4` / `sarvam-vision` pipeline -> replies with updated Daily Safe-to-Spend + voice nudge!

### 9. Real-Time Live Voice Call Mode ("Call Munim-ji")
- **How It Works:** Full-duplex hands-free voice session combining `dictate_streaming` + `sarvam-105b-conversations` + `text_to_speech_streaming` with VAD turn-taking — walk down the street asking *"Should I take the metro or an auto to Majestic, and can I afford biryani tonight?"*

### 10. Local Kirana & Mandi Price Benchmark vs. Quick-Commerce
- **Real Problem:** People don't realize tomatoes/milk/atta/fruits on 10-minute delivery apps carry a 18%–35% hidden markup plus handling fees over the corner kirana/sabzi mandi.
- **How It Works:** Shows a clean *"Quick-Comm vs. Local Kirana"* monthly markup meter alongside the Weekly Bulk Grocery List!
