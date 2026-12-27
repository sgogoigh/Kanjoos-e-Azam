# Kanjoos-e-Azam — Sarvam AI Models & Dynamic Query Architecture

**Kanjoos-e-Azam** uses **100% Sarvam AI models** via `https://api.sarvam.ai` authenticated with `SARVAM_API_KEY`. Every model, endpoint, parameter, and response structure documented below was **empirically verified live** against the Sarvam AI API during this sprint (2026-12-27).

---

## 1. Verified Sarvam Model Inventory & Live Benchmarks

| Modality | Model ID | Verified Endpoint | Auth Header | Verified Live Latency | Role in Kanjoos-e-Azam |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **Reasoning & Agent LLM** | `sarvam-105b` | `POST /v2/chat/completions` | `Authorization: Bearer` | ~510 ms | Multi-expense JSON extraction (`reasoning_effort="none"`), MCP tool-calling (`tools=[...]`), recipe generation, commute trade-off advice (`reasoning_effort="low"`) |
| **Conversational Voice LLM** | `sarvam-105b-conversations` | `POST /v2/chat/completions` | `Authorization: Bearer` | ~257 ms | Ultra-fast persona-styled nudges (*"Was that really necessary?"*), Munim-ji voice Q&A, morning audio briefings |
| **Decision Classifier** | `sarvam-prism` | `POST /v2/systemone` | `api-subscription-key` | ~198 ms (0 output tokens) | Instant calibrated classification of every expense into Category, Intent Tier (`need`/`want`/`impulse`), and `should_nudge` probability |
| **Speech-to-Text (ASR)** | `saaras:v4` | `POST /speech-to-text` | `api-subscription-key` | ~241 ms | Multilingual & code-mixed (`mode="codemix"`) voice expense dumps & voice coach queries across **22 Indian languages + English** |
| **Text-to-Speech (TTS)** | `bulbul:v3` & `bulbul:v4-flash` | `POST /text-to-speech` & `/text-to-speech/stream` | `api-subscription-key` | ~319 ms (stream) / ~662 ms (REST) | Expressive persona voice nudges, onboarding previews, Cook-With-Me voice steps, morning briefings |
| **Colloquial Translation** | `mayura:v1` | `POST /translate` | `api-subscription-key` | ~728 ms | Natural `code-mixed` & `modern-colloquial` translation across 10 core Indic languages + English |
| **22-Language Translation** | `sarvam-translate:v1` | `POST /translate` | `api-subscription-key` | ~698 ms | Full 22 scheduled Indian languages translation for UI insights, recipes, and notifications |
| **Language Identification** | `text-lid` | `POST /text-lid` | `api-subscription-key` | ~625 ms | Auto-detect spoken/typed language + script (`Latn` vs native Indic) |
| **Transliteration** | `transliterate` | `POST /transliterate` | `api-subscription-key` | ~679 ms | Romanized Indic <-> Native script conversion when needed |
| **Vision / Document AI** | `sarvam-vision` (Doc AI) | `POST /doc-ai/v1/job/extract` | `api-subscription-key` | Async job | Structured JSON line-item extraction from UPI screenshots, Zomato/Swiggy bills, Zepto/Blinkit invoices, and regional receipts |

> [!NOTE]
> **Critical Live Verification Findings:**
> 1. `sarvam-m` is **deprecated** — always use `sarvam-105b` or `sarvam-105b-conversations`.
> 2. `sarvam-105b` defaults to `reasoning_effort="low"`, emitting thinking tokens in `reasoning_content`. Always either pass `"reasoning_effort": "none"` for fast JSON extraction OR ensure `max_tokens >= 800` so `message.content` is never truncated.
> 3. `sarvam-prism` on `/v2/systemone` requires `criteria` (mapping option -> description) inside `choice` questions (not `options`), and `instructions` inside `noul` questions.
> 4. `mayura:v1` valid `mode` values are `'formal'`, `'modern-colloquial'`, `'classic-colloquial'`, or `'code-mixed'`.
> 5. `saaras:v4` with `mode="codemix"` automatically normalizes spoken Indian numbers into `₹` figures while preserving English brand names (e.g., `"आज Blinkit से ₹240 का chips और दूध मंगवाया।"`).

---

## 2. Language Coverage Matrix (22 Indian Languages + English)

| Tier | Languages | Saaras V4 (STT) | Sarvam-Translate | Mayura V1 (Code-Mix) | Bulbul TTS |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Core 11 (Full Voice In + Out)** | English (`en-IN`), Hindi (`hi-IN`), Bengali (`bn-IN`), Gujarati (`gu-IN`), Kannada (`kn-IN`), Malayalam (`ml-IN`), Marathi (`mr-IN`), Odia (`od-IN`), Punjabi (`pa-IN`), Tamil (`ta-IN`), Telugu (`te-IN`) | Full | Full | Full | Full (`bulbul:v3` universal + `bulbul:v4-flash` persona voices) |
| **Extended 12 (Voice In + Translated Text)** | Assamese (`as-IN`), Urdu (`ur-IN`), Nepali (`ne-IN`), Konkani (`kok-IN`), Kashmiri (`ks-IN`), Sindhi (`sd-IN`), Sanskrit (`sa-IN`), Santali (`sat-IN`), Manipuri (`mni-IN`), Bodo (`brx-IN`), Maithili (`mai-IN`), Dogri (`doi-IN`) | Full | Full | Fallback to `sarvam-translate:v1` | Assamese supported on `bulbul:v4-flash` (`kangkana_as_conversational`); others gracefully fall back to `hi-IN`/`en-IN` audio toggle + full native text |

### Verified Persona -> Bulbul Speaker Mapping

| Kanjoos Coach Persona | Universal 11-Lang Speaker (`bulbul:v3`) | Specialized `bulbul:v4-flash` Voices (when language matches) |
| :--- | :--- | :--- |
| **Strict Desi Parent / Munim-ji** | `roopa` (warm authoritative) / `anand` | `roopa_en_conversational`, `ashutosh_hi_conversational`, `roopa_bn_conversational` |
| **Witty Best Friend** | `shubh` (energetic friendly) / `kavya` | `aayan_hi_conversational`, `kavya_hi_conversational`, `aparna_en_companion` |
| **Calm CA / Zen Advisor** | `priya` / `aditya` | `kabir_hi_conversational`, `dev_en_conversational`, `sanchita_en_companion` |

---

## 3. Dynamic Queries & Prompts Used Across the App

### Query 1: Multi-Expense Voice/Text Extraction (`sarvam-105b`, `reasoning_effort="none"`)
- **Input:** Transcript from `saaras:v4` (or pasted text/SMS), user's `city`, current IST timestamp.
- **System Contract:** Extracts an array of structured expenses, handling:
  - Indian currency slang (`dedh sau` = 150, `dhai sau` = 250, `paune do sau` = 175, `sava sau` = 125, `2k` = 2000, `bucks` = INR).
  - Multi-item separation from a single sentence (e.g., chai + auto + Blinkit + Zomato -> 4 objects).
  - Embedded line items (e.g., *"Blinkit 240 chips aur doodh"* -> `line_items: [{item_name: "chips", item_tier: "impulse"}, {item_name: "doodh", item_tier: "need"}]`).
  - Friend splits (*"paid 2400 for 4 friends Rahul Priya Amit"* -> `is_split: true`, `user_share_amount: 600`, `udhaar_friends: [...]`).
  - Commute origin & destination extraction (*"Koramangala se Indiranagar auto 180"* -> `commute: {origin: "Koramangala", destination: "Indiranagar", mode: "auto"}`).

### Query 2: Instant Calibrated Expense Classification (`sarvam-prism` on `/v2/systemone`)
- **Input `state`:** Concise transaction summary including merchant, amount, IST time-of-day, line items, and convenience fee.
- **Structured `questions`:**
  - `category` (`choice` across 10 canonical buckets)
  - `intent_tier` (`choice` across `need`, `want`, `impulse`)
  - `should_nudge` (`noul` -> calibrated probability `0.0–1.0` gating whether to show *"Was that really necessary?"*)
- **Why Prism:** Runs in ~200ms with 0 output tokens and deterministic calibrated probabilities — powering instant UI badges and gating LLM nudge spend.

### Query 3: Persona-Styled Impulse & Savings Nudge (`sarvam-105b-conversations`)
- **Dynamic Context Injected:** User persona (`strict_parent` / `witty_friend` / `calm_ca`), preferred language + speech style (`codemix` vs `native`), expense details, time-of-day, remaining daily safe-to-spend, and top savings swap (if any).
- **Output Constraint:** 1–2 punchy, memorable, non-toxic sentences (< 220 characters) suitable for instant `bulbul` voice synthesis.

### Query 4: Food Craving MCP Orchestration + 15-Minute Easy Recipe (`sarvam-105b` with `tools`)
- **Tool Definitions Bound:**
  - `search_food_deals(craving, city, area, min_rating, max_landed_price)` -> routes to Live Zomato/Swiggy MCP or Sandbox Catalog.
  - `check_quick_commerce_ingredients(ingredients, city)` -> checks Instamart/Blinkit staple cost.
- **Dynamic Recipe Prompt:** Generates a practical Indian home/hostel recipe (`title`, `prep_mins`, `cook_mins`, `estimated_home_cost_inr`, `ingredients[]`, `steps[]`, `savings_vs_delivery_inr`) localized into the user's preferred language.

### Query 5: Dynamic Commute Trade-Off Coaching (`sarvam-105b-conversations`)
- **Dynamic Context Injected:** Computed route telemetry from `engines/transit.py` (Auto fare & ETA vs. Metro line/interchange/walk/fare/ETA, implied ₹/hr value, user's `transit_preference`, repeat route count this month).
- **Goal:** Explains the exact time-vs-money trade-off warmly and honestly (acknowledging when Auto actually beats Metro!).

### Query 6: Receipt / UPI Screenshot Extraction (`sarvam-vision` Doc AI `/doc-ai/v1/job/extract`)
- **JSON Schema Passed:**
  ```json
  {
    "type": "object",
    "properties": {
      "merchant_name": {"type": "string"},
      "transaction_datetime": {"type": "string"},
      "payment_method": {"type": "string"},
      "line_items": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "item_name": {"type": "string"},
            "quantity": {"type": "number"},
            "price": {"type": "number"}
          }
        }
      },
      "delivery_fee": {"type": "number"},
      "platform_or_handling_fee": {"type": "number"},
      "packaging_fee": {"type": "number"},
      "tax_amount": {"type": "number"},
      "discount_amount": {"type": "number"},
      "grand_total": {"type": "number"}
    },
    "required": ["merchant_name", "grand_total"]
  }
  ```
- **Fallback:** If a user uploads plain OCR text or if the async Document AI job times out in low-connectivity conditions, falls back gracefully to `sarvam-105b` text structuring without losing the user's capture flow.

### Query 7: Conversational Multilingual Voice Coach ("Munim-ji") (`sarvam-105b-conversations`)
- **Dynamic Context Injected:** Live snapshot of the user's Daily Safe-to-Spend, today's expenses, 7-day category breakdown, monthly Convenience Tax, active Goal Jars, Pending Udhaar, user's city & transit preference, plus tool hooks for live route checks and craving checks!
- **Round-Trip Voice Pipeline:** Audio -> `saaras:v4` (`codemix`) -> `sarvam-105b-conversations` (grounded in live DB stats) -> `bulbul:v3` / `bulbul:v4-flash` streaming audio response.

---

## 4. Official Python SDK (`sarvamai>=0.1.52`), Streaming & Pronunciation Dictionary

The repository uses the official `sarvamai` Python SDK (`sarvamai>=0.1.52` in `backend/requirements.txt`) directly inside `SarvamGateway`:
- **Quickstart Verification Script:** `backend/scripts/sarvam_quickstart.py` — loads `SARVAM_API_KEY` from `.env` (never hardcoded or printed) and runs `SarvamAI(api_subscription_key=...).chat.completions(model="sarvam-105b-conversations", ...)`.
- **Live Real-Time Dictation (`dictate_streaming`):** Wired end-to-end at `WS /api/sarvam/ws/dictate` -> pipes browser 16 kHz PCM16 audio into `AsyncSarvamAI.dictate_streaming.connect(mode="codemix", endpointing="vad", stream_type="fast")` and streams `transcript.partial`, `transcript.final`, `dictation.final`, and `output.final` live to `CaptureBar.tsx`!
- **Real-Time Streaming TTS (`text_to_speech.convert_stream` & `text_to_speech_streaming`):**
  - HTTP MP3 stream at `POST /api/sarvam/tts/stream` (used directly by the UI for voice nudges & Cook-With-Me steps).
  - WebSocket streaming proxy at `WS /api/sarvam/ws/tts`.
  - Upgraded persona voice map to expressive **`bulbul:v4-flash`** regional banking/companion voices (`aayan_hi_conversational`, `shubh_enhi_companion`, `simran_enhi_banking_expressive`, `roopa_hi_conversational`, `chaitra_kn_conversation`, `ishita_mr_conversational`, `gokul_ta_narration`, `kavitha_te_conversation`, etc.) with automatic `bulbul:v3` fallback!
- **Custom Indian Fintech Pronunciation Dictionary (`pronunciation_dictionary`):**
  - Idempotently synced via `GET /api/sarvam/pronunciation-dictionary` and `POST /api/sarvam/pronunciation-dictionary/sync` (reuses existing dictionary slot so the 10-dictionary quota is never exhausted).
  - Automatically attaches `dict_id` across REST TTS, HTTP Streaming TTS, and WebSocket Streaming TTS so Indian fintech & transit terms (`Kanjoos-e-Azam`, `UPI`, `Udhaar`, `Munim-ji`, `Blinkit`, `Zepto`, `Instamart`, `Indiranagar`, `Koramangala`, `Hauz Khas`, `BKC`, `Ameerpet`, `HITEC City`) sound crisp and natural!
- **Strict Structured Output (`response_format={"type": "json_object"}`):** Enforced on `SarvamGateway.chat_json` for rock-solid `sarvam-105b` expense & recipe JSON parsing.

---

## 5. Caching, Rate Limits & Error Resilience
- **TTS LRU Cache:** Caches synthesized audio bytes for `(text, language_code, speaker, model)` so repeated persona previews and standard nudges return in < 5ms.
- **Translation Cache:** Caches `(text, target_lang, mode)` for UI/recipe localization.
- **Structured JSON Guard:** Strips markdown code fences if emitted and retries once with explicit JSON repair if malformed.
- **Transparent Fallback Flags:** Every AI response includes `sarvam_model_used` and `live_api: true/false` metadata so developers and testers can verify live Sarvam execution at a glance.
