# Kanjoos-e-Azam — User Journeys, Use Cases & Edge Cases

This document models realistic everyday Indian scenarios so every backend engine, Sarvam prompt, and UI interaction stays grounded in how normal people actually spend and save money.

---

## UC-01: First-Time Multilingual Onboarding with Dynamic Geolocation
- **Actor:** Aarav, a 23-year-old software engineer who recently moved to Bengaluru.
- **Flow:**
  1. Opens Kanjoos-e-Azam on his phone browser (and installs it to Home Screen as a PWA).
  2. Taps **Sign in with Google** (or Instant Demo).
  3. Picks **Hindi (`hi-IN`)** + toggles **Code-Mix (Hinglish)** ON.
  4. Samples the 3 voice personas via live `bulbul` audio -> selects **Witty Best Friend**.
  5. Enters monthly income ₹55,000, fixed bills ₹23,000, savings target ₹17,000 -> app calculates **₹500/day Safe-to-Spend** and creates his first Goal Jar (*Goa Trip ₹15,000*).
  6. Taps **"Detect My City"** -> GPS coordinates `(12.9716, 77.5946)` resolve dynamically to **Bengaluru**; he turns ON **"Prefer Metro / Public Transit (`smart_tradeoff`)"** with max +15 extra mins and min ₹60 savings.
- **Edge Cases Covered:**
  - User denies GPS permission -> smooth fallback to manual city selector without blocking onboarding.
  - User picks a language outside Bulbul's 11 core TTS languages (e.g., Maithili / Konkani) -> full Saaras V4 voice input + `sarvam-translate:v1` text output + clear notice with Hindi/English optional voice audio.

---

## UC-02: Single-Sentence Hinglish Multi-Expense Voice Dump
- **Actor:** Priya, a college student in Delhi NCR wrapping up her day at 9:15 PM.
- **Input (Voice via `saaras:v4` `codemix`):**
  > *"Subah chai bees rupaye, Hauz Khas se Rajiv Chowk auto dedh sau laga, dopahar Zomato se momos do sau assi, aur Blinkit se doodh aur chips 215."*
- **Expected System Behavior:**
  1. `saaras:v4` transcribes clean Hinglish text with normalized numbers.
  2. `sarvam-105b` parses **4 separate expenses**:
     - Chai (`₹20`, `dining`, `want`)
     - Auto (`₹150`, `commute`, origin=`Hauz Khas`, destination=`Rajiv Chowk`)
     - Zomato Momos (`₹280`, `food_delivery`)
     - Blinkit (`₹215`, `quick_commerce`, line items: `doodh` [`need`], `chips` [`impulse`])
  3. `sarvam-prism` scores all 4 in ~200ms.
  4. Two smart cards automatically surface:
     - **Commute Card:** Delhi Yellow Line Metro (Hauz Khas -> Rajiv Chowk) costs **₹40** and takes **24 mins** vs. Auto **₹150** (28 mins) — Metro is both **₹110 cheaper AND 4 minutes faster**!
     - **Blinkit Split Card:** Offers 1-tap split so *doodh* stays Essential while *chips* goes to Impulse.
- **Edge Cases Covered:**
  - Indian colloquial numbers (*dedh sau* = 150, *dhai sau* = 250, *sava sau* = 125, *paune do sau* = 175, *1.5k* = 1500).
  - Zero-amount or ambiguous utterance -> prompts editable confirmation instead of saving ₹0 garbage.

---

## UC-03: Late-Night Quick-Commerce Impulse Shield ("Was that really necessary?")
- **Actor:** Rohan in Mumbai ordering on Zepto at 11:48 PM.
- **Input:** Uploads Zepto bill screenshot (`sarvam-vision`) or logs *"Zepto 248: Doritos 50, Diet Coke 40, Chocolate 110, Handling & Rain Surge 48"*.
- **Expected System Behavior:**
  1. Line items and **₹48 Convenience Tax** (19.4% markup!) are extracted automatically.
  2. `sarvam-prism` returns `category=quick_commerce`, `intent_tier=impulse (0.97)`, `should_nudge=true`.
  3. `sarvam-105b-conversations` + `bulbul` generates a gentle, persona-matched voice nudge:
     > *"11:48 PM pe Zepto: chips, coke, chocolate + ₹48 sirf rain & handling fee! Bhai, was that really necessary?"*
  4. User gets 4 non-judgmental 1-tap actions: **Worth It** | **Mark Impulse** | **Split Essentials vs. Junk** | **Move to Weekly Bulk List**.
- **Edge Cases Covered:**
  - Mixed order where ₹420 is atta/milk/vegetables and ₹45 is chocolate -> **does NOT mark whole order as junk**; highlights only the ₹45 item and convenience fee!
  - Medicine / pharmacy late-night Blinkit order (e.g., Crocin, ORS, Band-Aid) -> `sarvam-prism` recognizes `health`/`need` and **suppresses** the "Was that really necessary?" nudge!

---

## UC-04: Pre-Spend Craving Check with Zomato/Swiggy MCP + Easy Recipe
- **Actor:** Sneha in Bengaluru craving Paneer Butter Masala & Naan at 8:00 PM.
- **Input:** Searches or asks by voice: *"Paneer Butter Masala mangwana hai, budget tight hai."*
- **Expected System Behavior:**
  1. `sarvam-105b` invokes MCP search tools (Live Zomato/Swiggy MCP if OAuth-linked, or Realistic City Sandbox when toggled).
  2. Compares **true landed cost** (item + delivery + packaging + platform fee + GST - coupon), NOT misleading base menu price:
     - Expensive usual spot: ₹295 menu -> **₹418 landed**
     - Cheaper 4.3★ Swiggy/Zomato alternative nearby: ₹189 menu -> **₹229 landed** (**Save ₹189!**)
  3. Side-by-side **15-Min Easy Home Recipe** (*Quick Dhaba Paneer Bhurji & Tawa Roti* — **₹85/serving**, 14 mins, **Save ₹333!**) with **🔊 Cook With Me** spoken steps via `bulbul`.
  4. Tapping **"I Cooked / Picked Smarter — Claim Savings"** drops ₹189 or ₹333 directly into her active Goal Jar and boosts her Kanjoos XP!
- **Edge Cases Covered:**
  - Live MCP server returns 401/expired OAuth token -> seamlessly prompts re-auth AND offers 1-tap switch to Sandbox so the user is never dead-ended.
  - Dietary filter (Veg / Egg / Non-Veg) respected in both dish search and recipe generation.

---

## UC-05: Dynamic Commute Trade-Off Across All 4 Metros & Non-Metro Cities
- **Case 5A — Bengaluru (Metro Wins):** Indiranagar -> Majestic. Auto: ₹210 (30 min) vs. Namma Metro Purple Line: ₹30–₹40 (24 min incl. walk). Verdict: **Take Purple Line — Save ₹170 AND 6 mins!**
- **Case 5B — Hyderabad (Interchange Trade-Off):** Hitec City -> LB Nagar. Auto: ₹340 (48 min) vs. Blue -> Red Line via Ameerpet: ₹55 (52 min). Verdict: **Save ₹285 for +4 mins (₹4,275/hr value!)**.
- **Case 5C — Mumbai (Honest Auto Recommendation):** Short 2.1 km neighborhood hop nowhere near Aqua/Line-1 station where metro adds 28 mins to save ₹35. Verdict: **Auto / Walk Makes Sense Today** (proves honest trade-off math!).
- **Case 5D — Non-Metro City (Dynamic Fallback):** User switches city to **Pune** or **Jaipur** where no metro connects the origin/destination -> system does **not** fabricate a metro line; instead dynamically recommends **City AC Bus / Shared Auto / Rapido** vs. Cab with realistic cost & time comparison!
- **Case 5E — Transit Preference Respected:** User switches preference to `always_suggest` -> suggests public transport even for smaller ₹40 savings; user switches to `comfort_first` -> recommends Metro only for high-value savings (≥₹150 and ≤10 extra mins) or when Metro beats traffic!

---

## UC-06: Group Dinner UPI Payment & Friend Udhaar Split
- **Actor:** Vikram pays ₹2,400 via GPay for 4 friends at a restaurant.
- **Input:** Voice: *"Paid 2400 at Meghana Foods for 4 people, Rahul Priya Amit owe me."*
- **Expected System Behavior:**
  - Full bill recorded as `amount=2400`, `is_split=true`, `user_share_amount=600`.
  - Daily Safe-to-Spend deducts **only ₹600** (not ₹2,400, avoiding false budget panic!).
  - Creates 3 pending Udhaar entries (`Rahul ₹600`, `Priya ₹600`, `Amit ₹600`).
  - Marking Rahul as "Settled" updates Pending Udhaar cleanly without double-counting income.

---

## UC-07: Bank / UPI SMS Batch Paste with Privacy Redaction
- **Input:** User pastes 5 HDFC/SBI/ICICI UPI debit alerts containing account number `XX8921`.
- **Expected System Behavior:**
  - Account digits redacted before any LLM call (`XX8921` -> `[REDACTED]`).
  - Extracts all 5 transactions accurately, ignores OTP/promotional/credit spam SMS lines, detects duplicates if pasted twice.

---

## UC-08: Shifting Expenses Across Buckets & Nightly Swipe Triage
- **Flow:** User opens **Buckets & Triage** at 10 PM:
  - Sees 4 unreviewed items from today.
  - Swipes right on ₹120 Filter Coffee (*Worth It* -> `want`), swipes left on ₹190 Blinkit Ice Cream (*Regret* -> `impulse`), taps **"Split"** on a ₹510 Zepto bill to move ₹340 groceries to `need` and ₹170 snacks to `impulse`.
  - Monthly analytics & Convenience Tax chart recalculate instantaneously.
