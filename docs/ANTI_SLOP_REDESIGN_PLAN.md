# Kanjoos-e-Azam: anti-slop redesign plan (web and mobile)

Status: plan only, 2027-01-02. Nothing outside `docs/` is changed by this document.
Supersedes: `docs/DESIGN_REVAMP_PLAN.md` ("Jharokha Dusk", commit aec53ba).
Mockup: `docs/mockups/anti-slop/mockup.html`, with screenshots `antislop-web-ledger.png`, `antislop-web-buckets.png` and `antislop-mobile-ledger.png` in the same folder.
Guidelines used: the anti-slop-design skill (20 rules, passes A to E, swap test), Unslop (signs, tokens) and Hallmark (gates, redesign, craft, app screens, states, fonts, responsive), all from `Portfolio Projects/Design Artifacts`.

---

## 1. Direction lock

| Line | Decision |
|---|---|
| Name | Kanjoos-e-Azam. The wordmark is set in Bricolage Grotesque 500, with "Azam" in the ballpoint accent. It has no monogram tile and no gradient. |
| Offer | Say what you spent in your own language. Kanjoos logs it, puts it in a bucket and shows where you can save. |
| Primary action | Hold to speak, one filled button per screen. Typing is a quiet field next to it. |
| Character | Thrifty, quick, plain-spoken. Short sentences, real rupee figures, no exclamation marks, no "smart" or "AI-powered". |
| World | A kirana bahi-khata filled in with blue ballpoint: cool ruled paper, hairline rules, one money column on the right behind a double rule, and the newest entry written in blue. |
| Palette | Cobalt Workshop adapted. A cool blue-grey paper ramp (not beige), ballpoint blue #0A47A8 (dark #6E9CFF) on no more than 5% of any screen, muted red for spent or over, muted green for saved, both only on real deltas. Light is the default, dark follows the system, and the toggle stays. |
| Type | Bricolage Grotesque 400/500 for headings and the wordmark. Noto Sans 400/500 and its Indic siblings for everything else, amounts included, with tabular figures and Indian grouping (₹1,23,456). |
| Evidence | The capture bar turns "ऑटो का 180 दिया ऑफिस तक" into a ruled row (time, entry, note, bucket, amount) that lands highlighted with Undo. The ledger is ruled rows, not cards. |

Signature detail, used once: the money column. Amounts are right-aligned with tabular figures behind a 3px double rule, the way a bahi-khata separates the rupee column. It appears on every ledger-shaped table and nowhere else.

---

## 2. Baseline

### 2.1 sloplint (Hallmark), `web/src`, `--scope app`
**85 FAIL, 6 REFLEX, 15 WARN across 15 files** (matches the brief). The FAILs by gate:

| Gate | What | Where (file:line) |
|---|---|---|
| 48 colour literal outside tokens | about 31 in CSS, 3 in TSX | `globals.css:201-769`; `page.tsx:435,630,903`; `CaptureBar.tsx:400,432,441`; `VoiceCoachPanel.tsx:270` |
| 54 numbered or tracked eyebrow | 15 | `PreferencesPanel.tsx:154,179,234,320,402,463`; `SettingsPanel.tsx:174,258,356,445,514`; `MoneyToolsPanel.tsx:327,675,1021`; `TransitAnalyzerPanel.tsx:145`; `VoiceCoachPanel.tsx:278`; `BucketsAndTriage.tsx:320` |
| 30a emoji as icon | 12 | `page.tsx:87-94`; `AuthOnboardingModal.tsx:489`; `FoodMCPPanel.tsx:138`; `TransitAnalyzerPanel.tsx:178`; `VoiceCoachPanel.tsx:299` |
| 67 uppercase tracked label | 7 | `globals.css:281,350`; `page.tsx:454,659,731`; `FoodMCPPanel.tsx:176`; `TransitAnalyzerPanel.tsx:310` |
| 10a width transition | 3 | `globals.css:670`; `page.tsx:630`; `AuthOnboardingModal.tsx:181` |
| 2a gradient surface | 2 | `globals.css:201` (dark body), `342` (.monogram) |
| 38i italic in heading | 2 | `page.tsx:519`; `AuthOnboardingModal.tsx:166` |
| 7a white on a CTA | 1 | `globals.css:485` (.btn-voice) |
| 19 dash in copy | 1 | `MoneyToolsPanel.tsx:831` |
| 63 middle dot separator | 1 | `AuthOnboardingModal.tsx:171` |
| 34 no `overflow-x: clip` | 1 | `globals.css:1` (the brief missed this one) |
| 20 stamp | 1 | `globals.css:1`. This is Hallmark-internal bookkeeping, not a design defect |

REFLEX: 24b (`globals.css:654`), 26b (no `:active` anywhere), 64 (`globals.css:282,351,540,568`). WARN: 29 glow (`globals.css:267,362,369`, `CaptureBar.tsx:441`), 49 long labels (`MoneyToolsPanel.tsx` x6, `FoodMCPPanel.tsx:210`, `PreferencesPanel.tsx:188,208`), F3, F24 (`AuthOnboardingModal.tsx:146`).

### 2.2 Worst web tells outside the linter
- Ten Google font calls at build time: Fraunces, Plus Jakarta Sans, JetBrains Mono and seven Noto families (`layout.tsx`). Gurmukhi and Odia are never loaded, although Punjabi and Odia are in the language list.
- `viewport.maximumScale: 1` (`layout.tsx`) blocks pinch zoom.
- 122 mono usages, 21 tracked labels, 21 blurs, 12 gradients, 10 italics in `web/src` (scan script).
- Three nav groups in shouting caps ("LEDGER", "MY MONEY", "EVERYDAY SAVINGS", `page.tsx:303-331`) over 11 tab ids, plus a 7-item mobile strip and a 4-item bottom bar that disagree with each other.
- Gradient dial (`page.tsx:118-153`), glass telemetry grid (`page.tsx:579-617`), a raised glowing centre mic in the tab bar (`page.tsx:896-914`), a radial orb with pulsing pipeline pills in the capture sheet (`CaptureBar.tsx` sheet).
- A four-hue tier bar (jade, brass, vermilion, indigo, `page.tsx:711-724`): a rainbow for four buckets.
- Model names as UI ("Hearing · Saaras V4"), plus "LIVE STREAM" / "BATCH STT" toggles shown to end users.

### 2.3 Mobile audit (`mobile/`, no linter covers it)
- 80 emoji (74 in `src/`, 6 tab icons in `App.tsx:119-126`). They include every tab icon, "👋" (`DashboardScreen.tsx:185`), "📍 … 🔥" (`:187`), "⚙ Prefs" (`:191`), "📴" offline (`:199`), "⏹/🎙️" mic (`:252`), "✨📸🖼️" chips (`:268-274`), and 10 emoji-led tool pills (`ToolsScreen.tsx:120-131`).
- 85 font weights of 600 to 900 (`App.tsx:186` tab label weight 700/800 at 9px).
- 29 font sizes under 12px. 146 hex or rgba literals. The worst are Tailwind defaults such as #6EE7B7 (`AuthOnboardingScreen.tsx:298,324`), #FBBF24 (`BucketsScreen.tsx:148`, `TransitScreen.tsx:213`) and #A7F3D0 (`ToolsScreen.tsx:729`).
- Two palettes at once: `theme/tokens.ts` (Jharokha, purple hero #2B1F4C) and `theme/colors.ts` (pine, saffron, violet #6D28D9, white). Only `CoachScreen.tsx` uses tokens throughout.
- `toUpperCase()` labels (`BucketsScreen.tsx:45`, `DashboardScreen.tsx:208`, `FoodMCPScreen.tsx:67,106`, `ToolsScreen.tsx:358,430,653,671`).
- `app.json` forces `userInterfaceStyle: "light"`, has no icon or splash files, and splash #122620 belongs to neither theme. `SafeAreaView` comes from `react-native`, not the installed `react-native-safe-area-context`.

### 2.4 Four-line read
1. The product is good and specific (voice in 12 languages, line-item splits, commute swaps). The skin hides that behind palace decoration.
2. Almost every tell is one of three habits: decoration standing in for hierarchy (gradients, glass, orbs, eyebrows), emoji standing in for icons, and too many destinations.
3. The wiring is sound: API client, WebSocket capture, offline queue, i18n. The redesign is a presentation rewrite, not a rebuild.
4. Mobile is further behind than web, and the two disagree on palette, tabs and icons, so one token file and one IA must drive both.

---

## 3. Rule by rule, before and after

| Pass | Rule | Before | After |
|---|---|---|---|
| A | 1 Replace slop visuals | Jaali paper texture, jharokha dusk SVG, radial orb | No imagery. The paper is a flat token. The empty ledger uses a 1px ruled-sheet line drawing (Hairline Loupe idiom, static SVG) |
| A | 2 Kill the purple gradient | Dusk hero, gradient dial, monogram, streak card, dark body radials | Zero gradients. Progress is a flat 6px meter scaled with `transform: scaleX` |
| A | 5 Blend images | Background SVGs behind glass | No images to blend. Surfaces are paper, sheet, raised and deep, separated by hairlines |
| A | 8 One accent | Rose, brass, jade, vermilion, indigo, saffron | Ballpoint blue only, on the primary button, the open tab underline, links, the newest entry and the Impulse series. Red and green only on real deltas |
| A | 11 Solid text colours | Translucent inks on glass | Three solid inks with measured contrast (section 4) |
| B | 3 Merge nav links | 11 panels in 3 groups, plus two mobile navs | 4 destinations: Ledger, Buckets, Tools, Settings. Same on web and mobile |
| B | 6 Drop fake badges | "{n} ACTIVE", "LIVE STREAM", ★ ratings, "CHEAPER" ribbon | Plain counts in sentence case. Ratings as "4.3 rating" text. The saving is stated as "Saves ₹150" |
| B | 7 Cut decorative icons | Emoji on every row, tab and chip | Lucide (web) or Feather (mobile) on nav tabs and icon-only buttons only. Ledger rows carry no icon; the bucket is a word |
| B | 9 One primary action | "Log by voice", "Log", "Add to ledger", claim buttons, raised mic, all filled | One filled "Hold to speak" per screen. Everything else is quiet or a text link |
| B | 10 Name the offer | "Smart Multilingual Indian Money Buddy", "powered 100% by Sarvam AI" | "Say what you spent. See where to save." Sarvam credit moves to Settings, About |
| C | 4 Remove extra containers | Cards in cards: masthead, glass tiles, nudge cards, jar cards | One sheet per table. Rows are ruled lines. The right rail has at most two bordered blocks |
| C | 13 Align related elements | Mixed left and centre alignment, amounts in pills | A 4px grid. Amounts right-aligned in one column. Labels left-aligned with their values |
| C | 14 Hide internal labels | "Saaras V4", "BATCH STT", "MCP", "Hidden Convenience Tax" | "Listening", "Reading", "Filed". Voice mode moves to Settings as "Live" or "After you stop" |
| C | 17 Group related content | Buckets, triage, splitter and udhaar on different panels | Buckets holds everything about where money went. Tools holds everything about saving it |
| C | 19 Reveal on demand | Everything open at once | Tools is a list; each tool opens in place. Split rows expand. Settings sections collapse |
| D | 12 Simplify type | 3 families, 122 mono kickers, italics, tracked caps | 2 families, 7 sizes, weights 400 and 500, no italics, no tracking, no caps |
| D | 15 Fillers to specifics | "Zero-Friction Multi-Modal Capture" | "Log a spend", with the sample "Blinkit 240 doodh aur chips" |
| D | 16 Vanity metrics | Streak flame, "days protected", telemetry tiles | Left to spend today, spent today, month by bucket. Each is a number the user acts on |
| D | 18 Show evidence | A parsed card with no provenance | The transcript is quoted, then the row it became, then Undo |
| D | 20 Distinctive name | Name present but buried under "Namaste, {name}." in italic rose | The wordmark leads the top bar. The page title is the date, the ledger's natural heading |
| E | Motion and a11y floor | pulse-ring, orb-ring, wave-bar, shimmer, width transitions, zoom blocked | One easing curve, transform and opacity only, reduced-motion honoured, zoom allowed, 44px targets, visible focus, aria-live on capture |

---

## 4. Tokens

### 4.1 Web (`web/src/app/globals.css`, exposed through Tailwind v4 `@theme inline`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | #F3F5F8 | #101318 | page |
| `--sheet` | #FBFCFD | #161A21 | ledger sheet, top bar, rail blocks |
| `--raised` | #E8EBF0 | #1F242D | segmented track, meter track, hover |
| `--deep` | #EBEEF2 | #0B0D11 | pressed, inset field |
| `--ink-1` | #121722 | #ECEEF2 | primary text, amounts |
| `--ink-2` | #444E60 | #A3AAB6 | secondary text, Need series |
| `--ink-3` | #5C6576 | #858D9B | meta, time, placeholders |
| `--edge` | #7A8393 | #6B7382 | input borders, line drawings (non-text 3:1) |
| `--rule` | rgba(18,23,34,.10) | rgba(236,238,242,.09) | row hairlines |
| `--rule-strong` | rgba(18,23,34,.22) | rgba(236,238,242,.20) | table head, money column, capture border |
| `--accent` | #0A47A8 | #6E9CFF | primary, open tab, links, newest entry, Impulse |
| `--accent-hover` | #083B8C | #8AB0FF | hover and held |
| `--accent-ink` | #F7F9FC | #0A1224 | text on accent |
| `--accent-wash` | #E3EBF7 | #17233A | new-row highlight, Fees fill |
| `--spent` | #A3342B | #EC8D84 | over limit, negative delta |
| `--saved` | #1C6E47 | #5FAF88 | claimed saving, positive delta |
| `--want` | #858E9D | #6B7382 | Want series |
| `--focus` | #0A47A8 | #8AB0FF | 2px focus ring, 2px offset |

Measured WCAG ratios (calculator in the scratchpad, sRGB relative luminance):

| Pair | on paper | on sheet | on raised |
|---|---|---|---|
| ink-1 light / dark | 16.41 / 16.02 | 17.45 / 15.02 | 15.00 / 13.41 |
| ink-2 light / dark | 7.68 / 7.96 | 8.16 / 7.46 | 7.02 / 6.66 |
| ink-3 light / dark | 5.37 / 5.57 | 5.71 / 5.22 | 4.91 / 4.66 |
| accent light / dark | 7.75 / 6.97 | 8.24 / 6.53 | 7.09 / 5.83 |
| spent light / dark | 6.24 / 7.72 | 6.63 / 7.23 | 5.70 / 6.46 |
| saved light / dark | 5.70 / 7.07 | 6.07 / 6.62 | 5.21 / 5.91 |
| edge light / dark (3:1 floor) | 3.50 / 3.90 | 3.72 / 3.65 | 3.20 / 3.26 |

Also: accent-ink on accent 8.03 light, 6.99 dark. Accent on wash 7.05 light, 5.88 dark. ink-3 on wash 4.89 light, 4.69 dark. Want on sheet 3.22 light, 3.65 dark. The first edge candidate (#838C9C) measured 2.84 on raised and was darkened to #7A8393.

Bucket treatment, no rainbow: Need uses `--ink-2`, Want uses `--want`, Impulse uses `--accent` (the one series worth acting on), and Fees uses `--accent-wash` with a 1px accent outline. Every series is labelled in text with its amount, so colour is never the only channel. Charts use bklit conventions only: dashed grid `4,4` in `--rule`, one accent series, and a text description under each chart (pattern from `bar-chart-description.ts`).

Spacing: `--space-1..16` on a 4px base (4, 8, 12, 16, 20, 24, 32, 40, 48, 64). Every padding, margin and gap uses a token.
Radii, concentric: `--radius-sm` 4 (chips, fields), `--radius-md` 8 (buttons, segmented), `--radius-lg` 12 (sheets). Inner radius equals outer radius minus padding. The mobile frame is 28.
Motion: one curve, `--ease: cubic-bezier(0.2, 0.7, 0.2, 1)`, durations 160ms (state) and 240ms (sheet). Transform and opacity only. `prefers-reduced-motion` drops everything to 1ms and shows the still waveform.
Shadows: none. Elevation comes from hairlines. The sheet on mobile gets `0 -1px 0 var(--rule)`.

Type scale (ratio about 1.2), weights 400 and 500 only:

| Role | Size | Latin line-height | Indic line-height | Family |
|---|---|---|---|---|
| meta | 12 | 1.45 | 1.6 | Noto |
| caption | 13 | 1.45 | 1.65 | Noto |
| body | 15 | 1.5 | 1.7 (Tamil, Malayalam 1.75) | Noto |
| sub | 18 | 1.35 | 1.5 | Bricolage (Latin), Noto (Indic) |
| h2 | 22 | 1.25 | 1.4 | same |
| title | 28 | 1.2 | 1.35 | same |
| figure | 40 | 1.1 | 1.1 | Noto 500, tabular |

Headings fall back to the Noto script family when `lang` is not English. Bricolage has no Indic glyphs, so the display face appears only on Latin text. Amounts use Noto because its tabular figures and ₹ glyph are verified. Bricolage's `tnum` coverage is not.

### 4.2 Mobile (`mobile/src/theme/tokens.ts`)
The same names and values, exported as `LIGHT` and `DARK` objects plus `SPACE`, `RADIUS`, `TYPE` and `MOTION`. `TYPE` carries `fontSize`, `lineHeight` (absolute numbers, computed per script from the table) and `fontWeight` of `'400'` or `'500'` only. Fonts: **system fonts on the same scale by default** (Roboto, San Francisco, and the OS Indic fonts), because `expo-font` is only a transitive dependency and cannot be imported under pnpm's strict layout. Bundling Bricolage and Noto through `npx expo install expo-font` is open decision 1. `theme/colors.ts` is retired once every screen reads `tokens.ts`. `duskTokens()` and `HERO` are removed.

---

## 5. Screens under the new IA

| New | Holds (old panels) | Web | Mobile tab (Feather) |
|---|---|---|---|
| Ledger | overview, transactions, capture | default route | `book-open` खाता |
| Buckets | buckets, triage, line-item splitter, udhaar, bulk list | tab | `layers` बकेट |
| Tools | goals (cool-off, chillar), splits (Splitwise), statements (email, CSV, vault), subscriptions, dining, commute, Munim-ji coach | list with disclosure | `tool` टूल्स |
| Settings | preferences, account, theme, language, voice mode, About | tab | `settings` सेटिंग्स |

Old mobile notification targets map as follows: `coach` to Tools/coach, `buckets` to Buckets, `toolkit` to Tools/cool-off (`mobile/src/lib/notifications.ts:66,81,105,129`). Old web tab ids redirect to their new home so stored state and deep links survive.

**Ledger.** Top bar: wordmark, 4 tabs (open tab underlined in accent), language menu, theme toggle. The h1 is the date, with "15 days left in the month" beside it. Then the capture bar (Hold to speak plus a type field with an Enter hint), the "Heard" line, and today's ledger sheet. The right rail has Left to spend today (figure plus meter), at most one nudge (accent left rule with a text-link claim), and the month by bucket. Earlier days load below Today as their own sheets ("Yesterday, ₹412").
- Empty: the ruled-sheet drawing plus "Nothing logged today. Hold the button and say what you spent." Rail figures show the full limit.
- Loading: ruled skeleton rows at the real row height, no shimmer. The figure shows "₹..." in ink-3.
- Recording: the button reads "Release to log" with a 2px fill bar (transform). The waveform replaces the Heard line, and aria-live reads "Listening".
- Parsed: the row lands at the top with accent wash, accent amount and Undo for 8 seconds or until the next entry. Undo calls `api.deleteExpense(id)`.
- Error: an inline line under the capture bar in ink-1 with a `--spent` icon, for example "No amount found. Try: Blinkit 240 doodh aur chips". Mic denied: "Microphone is off. Type instead, or allow it in browser settings."
- Offline-queued: a raised banner under the top bar ("Offline. 1 entry will sync later.") and the queued row shows "Waiting to sync" in ink-3 instead of Undo.

**Buckets.** h1 "Where January went" with the date range, a segmented filter (All, Need, Want, Impulse; links, per the originui guidance for exclusive filters), and a table by bucket (share bar, entry count, amount in the money column). The rail holds Split a bill (line items with Need/Want/Impulse pickers, fees counted separately) and udhaar. Nightly triage appears as a table of unsorted rows with the same pickers. Empty udhaar uses the ruled drawing and a text link.

**Tools.** A single-column list of ruled rows: tool name, one-line specific ("Cool-off: 2 items waiting, ₹3,499"), and a chevron. Opening a row expands it in place (web) or pushes a screen (mobile). Dining and commute keep their comparisons as two-column tables ("Metro ₹30, 4 min longer" against "Auto ₹180"). Munim-ji coach keeps the call flow with plain states: "Calling", "On call", "Call ended".

**Settings.** Sections: Language and city, Travel preference, Voice mode, Theme (Light, Dark, System), Account, About (credits Sarvam models by name). No numbered eyebrows.

**Auth and onboarding.** One sheet on paper: wordmark, the offer line, then the steps as a numbered list in plain sentences. No dusk hero, no stars.

---

## 6. Component sourcing (patterns copied into local files, zero new dependencies)

| Pattern | Source in Design Artifacts | Local target |
|---|---|---|
| Hold to speak | `repos/agent-ui/kokonutui/components/kokonutui/hold-button.tsx`: pointer down/up/leave/cancel, release implicit touch capture, `HOLD_KEYS` Space and Enter with `!e.repeat`, 300ms drain, sr-only aria-live, reduced motion. Replace motion/react and cva with CSS `transform: scaleX` and plain classes | `web/src/components/ledger/HoldToSpeak.tsx`; mobile `Pressable` onPressIn/onPressOut in `mobile/src/components/HoldToSpeak.tsx` |
| Waveform and review | `ai-voice.tsx`: 48 bars, 70ms sampling, rest level 0.12, one rAF loop writing transforms, idle/recording/review modes, still levels under reduced motion | inside HoldToSpeak |
| Money formatting and row rhythm | `receipt-printer.tsx:105` (moneyFormatter), `:155-193` (tabular rows), `:89` (8ms haptic) | `web/src/lib/format.ts` (`Intl.NumberFormat('en-IN')`), `LedgerTable.tsx`; mobile `lib/format.ts` plus `expo-haptics` (already installed) |
| Segmented filter | `repos/components/originui/.../segmented-control.tsx`: `gap-0.5 p-0.5` track, one indicator surface, `aria-current`. Drop `@base-ui/react`; render links | `web/src/components/ui/Segmented.tsx` |
| Input with addon | originui `input-group.tsx` (inline-end addon) | capture field with the Enter hint |
| Empty ruled sheet | `repos/visuals-motion/hairline` Loupe figure, drawn as a static 1px SVG | `web/src/components/ui/EmptySheet.tsx`, mobile `react-native-svg` only if already present, otherwise a View with borders |
| Chart grid and text description | bklit-ui `chart-grid.tsx` (`4,4` dash), `bar-chart-description.ts` | share bars and month stack. bklit's RN package needs RN 0.80+ and React 19, so it is not used |

Emoji to icon mapping (lucide-react 0.469 for web, Feather from @expo/vector-icons for mobile; every name checked against the installed packages):

| Emoji | Meaning | Web (lucide) | Mobile (Feather) |
|---|---|---|---|
| 🍛 | food delivery | `UtensilsCrossed` | `package` |
| 🛵 | quick commerce | `ShoppingBasket` | `truck` |
| 🛒 | groceries | `ShoppingCart` | `shopping-cart` |
| ☕ | dining | `Coffee` | `coffee` |
| 🚇 🚌 🛺 | commute, bus, auto | `TramFront`, `Bus`, `CarTaxiFront` | `navigation` (mode named in text) |
| 🧾 | bills, receipts | `ReceiptText` | `file-text` |
| 🛍 | shopping | `ShoppingBag` | `shopping-bag` |
| 🎬 | entertainment | `Clapperboard` | `film` |
| 💊 | health | `Pill` | `activity` |
| ₹ tile | other | `IndianRupee` | text "₹" (Feather has no rupee glyph) |
| 📞 🎙 | call, mic | `Phone`, `Mic` | `phone`, `mic` |
| 🌅 | morning briefing | `Sunrise` | `sunrise` |
| 📸 🖼️ | scan bill, gallery | `Camera`, `Image` | `camera`, `image` |
| 🔊 | play nudge voice | `Volume2` | `volume-2` |
| 📴 | offline | `WifiOff` | `wifi-off` |
| ⚙ 🔔 | settings, alerts | `Settings`, `Bell` | `settings`, `bell` |
| ★ 🎉 🔥 👋 ✨ 🔴 ↗ | decoration | removed (ratings as text, "Live" as text, `ArrowUpRight` for external links) | removed |

Category icons appear only in the bucket picker and in Tools rows, never on ledger rows. Goal jar icons currently come from backend data (`jar.icon` emoji); the UI ignores that field and shows the goal name (open decision 7).

---

## 7. What is kept

- Wiring: `web/src/lib/api.ts`, `theme.tsx` (storage key `kanjoos_theme_v1`, THEME_INIT_SCRIPT), `i18n.tsx` provider and cache, the offline queue, `mobile/src/lib/*`, auth flow, notification scheduling, Capacitor static export.
- CaptureBar logic, restyled only: the text, SMS, voice (live WebSocket and batch) and receipt paths, `REGIONAL_SAMPLES`, and the readyState fix at `CaptureBar.tsx:268-270`, which must survive verbatim:
  ```ts
  // The socket can finish opening while getUserMedia is still awaiting; don't miss that event.
  if (ws.readyState === WebSocket.OPEN) onOpen();
  else ws.onopen = onOpen;
  ```
  Tap-to-toggle becomes hold-to-speak. Tap still works for switch and keyboard users: a short press (under 250ms) toggles, matching the kokonutui keyboard path.
- All 52 baseline i18n keys stay defined. Keys whose English text changes are listed below. New keys: `nav_ledger`, `nav_tools`, `btn_hold_speak`, `btn_release_log`, `btn_undo`, `heard_label`, `left_today`, `empty_ledger`, `offline_entries`, `mic_denied`.

Copy changes (the English default changes in `web/src/lib/i18n.tsx` DEFAULT_UI_STRINGS, `backend/app/engines/i18n_ui.py` BASE_UI_STRINGS and `mobile/src/lib/i18n.tsx` together):

| Where | Before | After |
|---|---|---|
| `capture_title` | Zero-Friction Multi-Modal Capture | Log a spend |
| `btn_speak` | Speak | Hold to speak |
| `active_nudges` | Active Kanjoos Nudges & Swaps | Ways to save today |
| `convenience_tax` | Hidden Convenience Tax | Delivery and platform fees |
| `btn_preferences` | Language · City · Transit | Language, city and travel |
| `offline_queue_banner` | Saved offline — tap to sync | Offline. Entries will sync later. |
| `tagline` | Smart Multilingual Indian Money Buddy | Say what you spent. See where to save. |
| `nav_home` | Overview | Ledger (via `nav_ledger`) |
| metadata title | Kanjoos-e-Azam — Modern Indian Personal Ledger | Kanjoos-e-Azam, a spoken expense ledger |
| metadata description | … powered 100% by Sarvam AI | Say what you spent in your language. Kanjoos logs it, buckets it and shows where to save. |
| manifest name | Kanjoos-e-Azam — … (em dash) | Kanjoos-e-Azam |
| CaptureBar success | Logged N expense(s) cleanly! | Logged 1 entry / Logged N entries |
| CaptureBar error | Couldn't find a valid rupee amount. Try e.g. '…' | No amount found. Try: Blinkit 240 doodh aur chips |
| capture pipeline | Hearing · Saaras V4, Reading · …, Filing · … | Listening, Reading, Filed |
| capture mode toggle | LIVE STREAM / BATCH STT | moved to Settings: Voice mode, Live or After you stop |
| header | Namaste, *{firstName}.* (italic rose) | the date as h1; the name lives in Settings |
| nav groups | LEDGER, MY MONEY, EVERYDAY SAVINGS | removed |
| counts | {n} ACTIVE, ENTRIES, TOTAL MONTH LEDGER, ACCOUNT | "4 entries", "Total", section headings in sentence case |
| nudges empty | Sab theek hai. | Sab theek hai. Nothing to save on today. |
| Food claim | I picked the smarter deal: claim | Save ₹{x} with this |
| Transit ribbon | CHEAPER | Saves ₹{x} |
| Preferences eyebrows | 01 · PERSONALIZATION … | Language and city, Travel, Voice, Theme |
| Theme labels | Bahi-Khata Paper (Light), … | Light, Dark, System |
| Preferences intro (`:115`) | Namaste! Let's protect… | Set your language and daily limit. |
| Settings (`:64`, `:112`) | sentences with "!" and a dash | same meaning, full stops, no dash |
| Coach status strings | "…!" and dashes | Calling, On call, Call ended, Couldn't connect. Try again. |
| Mobile greeting | 👋 Namaste, … / 📍 … 🔥 | आज बचे ₹{x} (the figure is the greeting) |

Because `_load_disk_cache` in `i18n_ui.py` trusts any cached translation, changed English keys must invalidate caches: version the cache directory (for example `i18n_cache/v2/`) and bump the web localStorage key to `kanjoos_ui_i18n_v2_${lang}`.

Tests that change (`web/tests/`):
- `design-guard.test.mjs`: keep the weight, size, `!`, palette-class and reduced-motion checks. Drop the "11px mono kicker" allowance, the `pulse-ring` and `dial-fill` keyframe requirements. Add: no `linear-gradient`/`radial-gradient`, no `backdrop-filter`, no `italic`, no `uppercase`, no `letter-spacing` other than 0, no `transition` on `width`, `overflow-x: clip` on html and body, `:active` and `:disabled` present.
- `fonts-assets.test.mjs`: rewrite for local fonts. Bricolage, Noto Sans and 9 Noto script subsets exist under `web/public/fonts`, are referenced with `unicode-range`, and no `next/font/google` import remains. The jaali and jharokha background assertions go.
- `theme-tokens.test.mjs`: new required token names and values from section 4, contrast pairs at the measured ratios (text 4.5, large and non-text 3.0), and the Expo mirror test pointed at the new `LIGHT`/`DARK` exports.
- `i18n-keys.test.mjs`: baseline fixture gains the new keys. No baseline key is removed.

---

## 8. Files

Edit (web): `web/src/app/layout.tsx`, `page.tsx`, `globals.css`, `auth/callback/page.tsx`; `web/src/components/*.tsx` (all nine); `web/src/lib/i18n.tsx`; `web/public/manifest.json`, `sw.js`, `icon.svg`; `web/capacitor.config.ts` (splash colour, cleartext only in dev); `web/tests/*.mjs` and `tests/fixtures/i18n-keys.baseline.json`.
Edit (mobile): `mobile/App.tsx`, `mobile/app.json`, `mobile/src/theme/tokens.ts`, all 7 screens, `components/SplitItemsModal.tsx`, `lib/i18n.tsx`, `lib/notifications.ts` (target mapping).
Edit (backend, copy only): `backend/app/engines/i18n_ui.py` (BASE_UI_STRINGS and cache version).
Edit (docs): `docs/DESIGN.md` (point to this plan), `docs/INDEX.md`, `docs/TESTING.md` (new checks).

Create: `web/src/components/ledger/{LedgerTable,HoldToSpeak,CaptureBarInline}.tsx`, `web/src/components/ui/{Segmented,EmptySheet,TopBar}.tsx`, `web/src/lib/format.ts`, `web/src/lib/icons.ts` (category to lucide map), `web/public/fonts/*.woff2`, `web/src/app/not-found.tsx`, `web/src/app/error.tsx`, `web/public/icons/{192,512,maskable-512,apple-touch-180}.png`, `web/public/og.png`; `mobile/src/components/{HoldToSpeak,LedgerRow,Segmented}.tsx`, `mobile/src/lib/icons.ts`, `mobile/assets/{icon,adaptive-icon,splash}.png`; `web/tests/mobile-no-emoji.test.mjs` (scans `mobile/App.tsx` and `mobile/src`).

Retire (listed for approval, not deleted by this plan):
- `web/public/backgrounds/jaali-paper.svg`, `jharokha-dusk.svg`
- `docs/mockups/assets/jaali-paper.svg`, `jharokha-dusk.svg`
- `docs/mockups/revamp-mockup.html`, `revamp-overview.png`, `revamp-mobile.png`
- `docs/mockups/implemented/*.png` (33 screenshots of Jharokha)
- `docs/DESIGN_REVAMP_PLAN.md` (marked superseded; keep as history or move to `docs/archive/`)
- `mobile/src/theme/colors.ts` (after the last screen migrates)

---

## 9. Verification

1. `cd web && npm test` with the rewritten design-guard, fonts, tokens and i18n tests, then `npm run typecheck`, `npm run build` and `NEXT_OUTPUT_EXPORT=1 npm run build` (Capacitor export).
2. Contrast: the tokens test computes every pair in section 4.1 from `globals.css` and `tokens.ts` so the two cannot drift.
3. Mobile: `cd mobile && pnpm typecheck`, plus the emoji scan test (zero matches for `\p{Extended_Pictographic}` in `App.tsx` and `src/`), plus a grep gate of no `fontWeight` above `'500'`, no `fontSize` under 12, and no hex outside `tokens.ts`.
4. sloplint on `web/src --scope app`: target **0 FAIL**, REFLEX only where justified in a stamp. Gate 20 is satisfied by the check stamp on line 1 of `globals.css`.
5. Visual pass in Hindi, Tamil, Bengali and Malayalam at 390, 768 and 1440 widths: no clipped matras, figures aligned in the money column, tab labels on one line, and the Tools list still scannable. Add Urdu once RTL lands (decision 6).
6. Swap test on each screen: replace the wordmark with a competitor's name. If the screen could still be theirs, it needs another specific (a real merchant, the money column, the transcript).
7. Keyboard: Space and Enter hold to record, Tab order matches visual order, focus ring visible on every control, Undo reachable right after a log.

Mockup result: `sloplint docs/mockups/anti-slop/mockup.html --scope page` gives **0 FAIL, 0 REFLEX, 0 WARN, 1 DISMISSED**. The dismissal is gate 3 ("side stripe"), which reads the money column's 3px double rule as an accent stripe. It is a table column divider drawn on every row, head and total, so it is the signature rather than a card stripe, and the stamp records that reason.

---

### Result

`sloplint web/src --scope app` after phase 4: **0 FAIL, 0 REFLEX, 0 WARN, 1 DISMISSED** across 22 files (baseline 85 FAIL, 6 REFLEX, 15 WARN across 15 files). The dismissal is gate 3 again: the 3px double rule on `.ledger .amt` is the money column divider, drawn on every row, head and total, and the stamp on line 2 of `globals.css` records that reason. Gate 20 is met by the stamp on line 1 of `globals.css`. The new `design-guard.test.mjs` and `mobile-no-emoji.test.mjs` hold these rules in CI, since sloplint is a read-only check here.

## 10. What more, beyond the 20 rules (deployment readiness)

- **Zoom:** remove `maximumScale: 1` from `layout.tsx`.
- **Self-hosted fonts:** a build no longer needs network access, Capacitor works offline, and the payload drops from about 10 families to Latin plus the user's script. Load Gurmukhi and Odia too (Punjabi and Odia are offered but unstyled today).
- **RTL:** Urdu, Sindhi and Kashmiri are offered but nothing sets `dir="rtl"` or loads Noto Naskh Arabic or Nastaliq. Either add `dir` in the I18nProvider and logical CSS properties (`margin-inline-start`, `text-align: end` for amounts), or hide those languages until it ships. Santali (Ol Chiki) has no font at all.
- **App icons:** PNG 192, 512 and maskable 512 in the manifest, `apple-touch-icon`, favicon, an OG image, and Expo `icon`, `adaptive-icon` and `splash` assets. The new icon is a ballpoint-blue ₹ on sheet, weight 500, with no amber-on-pine.
- **Service worker:** version the cache name per build, precache the font files and the shell, and add an offline fallback page. Today only `/` and the manifest are cached.
- **Error pages:** `not-found.tsx` and `error.tsx` in the ledger style, with a way back to Ledger.
- **Capacitor:** `cleartext: true` only in dev, splash and status bar from the tokens, and generate the android and ios projects (neither exists yet).
- **Expo:** set `userInterfaceStyle: "automatic"`, use `SafeAreaView` from `react-native-safe-area-context`, splash colours from the tokens, and a status bar style that follows the theme.
- **Performance budget:** no font over 60 KB per subset, first-load JS for `/` under 180 KB, no layout shift from font swap (`size-adjust` fallbacks).
- **Accessibility:** 44px minimum targets, `aria-live="polite"` for capture results, a real `<table>` for the ledger, the segmented filter as links with `aria-current`, and haptics (8ms) on hold start and log on mobile.
- **Privacy in UI:** the "Heard" line shows what was recorded. Add "Delete voice clips" in Settings if clips are stored (backend question).
- **Print and export:** a print stylesheet for the month ledger (the paper metaphor earns it), next to the existing CSV export.

---

## 11. Phases (each ends at a commit point with its checks)

| Phase | Scope | Checks before the commit |
|---|---|---|
| 0 | This plan, the mockup, screenshots, the superseded note | sloplint on the mockup: 0 FAIL |
| 1 | Tokens and fonts: new `globals.css` token blocks, `@theme inline`, self-hosted fonts, `layout.tsx` (zoom, metadata), rewritten tokens and fonts tests | `npm test`, typecheck, build |
| 2 | IA and chrome: TopBar with 4 tabs, old tab id redirects, remove nav groups, mobile 4 tabs with Feather and notification mapping | `npm test`, typecheck, mobile typecheck, manual tab walk |
| 3 | Ledger and capture: LedgerTable, HoldToSpeak, inline capture restyle, Heard line, Undo, all five states | `npm test`, readyState fix present (grep), keyboard hold test, screenshots at 3 widths |
| 4 | Buckets, Tools and Settings panels: containers removed, eyebrows removed, emoji to lucide, copy changes, i18n keys and cache versions in web, backend and mobile | `npm test` including i18n, backend i18n unit test, sloplint on `web/src` at 0 FAIL |
| 5 | Mobile screens: `tokens.ts` everywhere, `colors.ts` retired, emoji scan, weights and sizes | mobile typecheck, emoji test, grep gates, device screenshots in Hindi and Tamil |
| 6 | Deployment readiness (section 10), then retire the approved assets | build and export, Lighthouse a11y 100 and PWA installable, language pass in 4 scripts |

---

## 12. Open decisions (with recommendations)

1. **Bundle fonts on mobile?** Adding `expo-font` directly (`npx expo install expo-font`, already in the lockfile tree) plus about 6 TTFs gives brand parity. Recommend **yes, in phase 5**. Until then, system fonts on the same scale.
2. **Hairline package or static SVG for empty states?** Recommend a **static SVG**. Hairline is DOM-only, so mobile could not use it anyway.
3. **`next/font/local` or plain `@font-face`?** Recommend **`next/font/local`** with a `declarations` array (unicode-range) for preload and fallback metrics. Plain `@font-face` is the fallback if static export misbehaves.
4. **Undo semantics.** `deleteExpense` removes the row, but whether udhaar or goal side effects roll back is a backend question. Recommend Undo only for entries under 8 seconds old with no split or udhaar attached, until the backend confirms.
5. **Change English copy now?** This touches three string tables and requires a cache version bump. Recommend **yes, in phase 4, in one commit**.
6. **RTL scope.** Recommend **hiding ur, sd and ks** behind a flag until RTL is done properly (phase 6 or later) rather than shipping broken layouts.
7. **Goal jar emoji from the backend.** Recommend the UI ignores `jar.icon` now, and a later backend change drops the field.
8. **Retire the listed assets.** Recommend **approve**. They are only referenced by tests that phase 1 rewrites.
9. **Bricolage for amounts?** Recommend **no**. Noto Sans 500 tabular is verified, while Bricolage's `tnum` and ₹ support should be checked before it is used for figures.

---

## 13. Done when

- [ ] sloplint `web/src --scope app` reports 0 FAIL. Any REFLEX carries a stamp reason.
- [ ] Zero emoji in `web/src`, `mobile/App.tsx` and `mobile/src`.
- [ ] Zero gradients, blurs, italics, uppercase transforms and letter-spacing in web and mobile.
- [ ] One token source per platform with identical values, with contrast tests passing at the ratios in section 4.
- [ ] 4 destinations on web and mobile, old tab ids and notification targets mapped.
- [ ] Hold to speak works with pointer, touch, Space and Enter. A short press still toggles. The readyState fix is intact.
- [ ] A spoken entry appears as a ruled row with accent amount and a working Undo.
- [ ] Empty, loading, error, recording and offline-queued states exist on Ledger, web and mobile.
- [ ] Fonts self-hosted, with Gurmukhi and Odia included. Zoom allowed. Icons, manifest, service worker and error pages shipped.
- [ ] English copy updated in all three string tables, with i18n caches versioned.
- [ ] Hindi, Tamil, Bengali and Malayalam screenshots reviewed at 390 and 1440.
- [ ] Retired assets removed only after approval. `DESIGN.md` points here.
