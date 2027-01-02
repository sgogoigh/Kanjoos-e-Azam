> Superseded by [ANTI_SLOP_REDESIGN_PLAN.md](ANTI_SLOP_REDESIGN_PLAN.md) (2027-01-02).

# Kanjoos-e-Azam: frontend design revamp plan ("Jharokha Dusk")

Status: implemented (uncommitted) · 2026-12-30 · Scope: `web/` (Next.js and Capacitor), with a shared palette carried to `mobile/` (Expo). No backend changes.

This builds on [DESIGN.md](DESIGN.md) rather than replacing it. The bahi-khata ledger idea stays, and its look moves from flat parchment to Indian dusk.

Mockups: [desktop overview (light)](mockups/revamp-overview.png) · [mobile (dark)](mockups/revamp-mobile.png) · source [mockups/revamp-mockup.html](mockups/revamp-mockup.html)

![Desktop overview](mockups/revamp-overview.png)
![Mobile](mockups/revamp-mobile.png)

## 1. Why the current UI feels heavy

| Problem | Evidence in the code |
| --- | --- |
| Type is very heavy. | 177 `font-bold` and 37 `font-extrabold`. Plus Jakarta is loaded at 800. Every label shouts. |
| Text is too small. | 60 uses of `text-[9px]`, `text-[10px]` or `text-[11px]`. Indic matras get cramped at these sizes. |
| Surfaces are flat and repetitive. | A dot grid on parchment, and the same `ledger-sheet` box for every widget. The dark "masthead" is the only moment of colour. |
| Dark mode is patched on. | 20 `!important` overrides in `globals.css` remap hard-coded Tailwind colours (`bg-white`, `text-[#122620]`, `bg-emerald-50` and so on). |
| Fonts depend on the network. | Fonts load from the Google Fonts CDN. The Capacitor and offline build renders them in fallback fonts. |

## 2. Concept

**Jharokha Dusk** is the city at golden hour seen through a carved window (a jharokha).

- **Hero surfaces:** a saffron → rose → violet → night sky behind an eight-point jaali lattice, with a generic skyline of domes and arches (no real landmark) along the bottom edge.
- **Light mode:** warm parchment with a faint jaali watermark. Ledger sheets become semi-transparent paper.
- **Dark mode:** night violet with brass and saffron highlights.

The rupee figures are the hero: a large light serif amount next to an arc dial.

## 3. Design tokens

### Colour

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--night` | `#151638` | `#0E0C1E` | Sky top, dark base |
| `--violet` | `#3B2A5E` | `#2A2148` | Gradient mid-tone |
| `--rose` | `#C85A76` | `#E07A93` | Greeting accent, voice CTA end |
| `--saffron` | `#F2A541` | `#FFC98A` | Dial fill, highlights |
| `--brass` | `#D9A55B` | `#E5AF56` | Want tier, hairlines on dark |
| `--jade` | `#1F9E7A` | `#34C79B` | Need tier, savings, "save ₹x" chips |
| `--vermilion` | `#D9502F` | `#EF6746` | Impulse tier, voice CTA |
| `--indigo` | `#4B47A8` | `#8D8FF7` | Fee tier |
| `--parch` / `--sheet` | `#F7F0E4` / `rgba(255,252,246,.78)` | `#100E1C` / `rgba(255,255,255,.05)` | Canvas / panels |
| `--ink` / `--ink-2` / `--ink-3` | `#1E1B17` / `#514A40` / `#857C6E` | `#FFF4E2` / `rgba(255,244,226,.78)` / `.6` | Text levels |

The tier colours (need, want, impulse, fee) are unchanged in meaning from DESIGN.md. Only their values change to sit inside the dusk palette.

### Typography

Switch from the Google CDN `<link>` to `next/font/google`. It is part of Next.js, needs no new dependency, and self-hosts the fonts, so the Capacitor and offline builds get the real typefaces.

| Role | Font | Weights |
| --- | --- | --- |
| Greetings, amounts, headings | Fraunces | 300, 400 and italic |
| UI | Plus Jakarta Sans | 400 and 500 (drop 700 and 800) |
| Indic scripts | Noto Sans Devanagari, Tamil, Telugu, Bengali, Kannada, Malayalam, Gujarati | 400 and 500, loaded per active language |
| ₹, dates, counts | JetBrains Mono | 400 and 500, tabular-nums |

Rules:

- Nothing heavier than 500.
- Minimum text size is 12px (11px for mono kickers).
- Light-mode muted text (`--ink-3`) darkens from `#857C6E` (3.6:1 on parchment, which fails AA) to `#6E665A` (5.0:1). The mockup still shows the lighter value.
- Line-height is 1.55 or more wherever Indic text can appear.

### Backgrounds (custom, original)

The source files are in [mockups/assets/](mockups/assets/).

- `jharokha-dusk.svg`: the gradient sky, a sun glow, a jaali lattice that fades downward, two skyline silhouettes and grain. Used on the overview masthead, the mobile safe-to-spend card, the voice coach and the auth and onboarding modal.
- `jaali-paper.svg`: the light canvas, parchment with a 7%-opacity jaali watermark and a saffron glow in the corner.

Both are vector, under 10 KB, and stay sharp on any screen. They go in `web/public/backgrounds/`.

### Surfaces and motion

- **Panels:** sheets are radius 18px with a 1px `--line` border. Glass on dark is `blur(14px)`.
- **Masthead:** radius 22px, with a left-to-right night scrim so the amount stays readable over the sky.
- **Nudges:** keep a 4px tier-colour bar, plus a jade "save ₹x" chip.
- **Motion:**
  - The dial fills over 600 ms on load.
  - The voice orb has concentric pulse rings and a live waveform. This reuses the existing `pulse-ring` keyframes.
  - All motion is turned off under `prefers-reduced-motion`.

## 4. Screen by screen

| Area | Change |
| --- | --- |
| **Sidebar** | Monogram mark (क) with a dusk gradient. Light (400) nav labels with grouped mono kickers. A "Kanjoos streak" card at the bottom (mockup 1). |
| **Overview** | A serif greeting with a rose italic name. The dusk masthead holds the arc dial, a light 64px safe-to-spend amount and a 2×2 glass telemetry grid. Below it: nudges, a "where the month went" tier bar, and today's ledger with mono amounts and tier tags. |
| **Transactions, Goals, Splits, Statements, Subscriptions** | Same sheet system. Every amount in mono. The goal jar fill uses a saffron → jade gradient. The 24h Cool-Off countdown in a mono amber pill. |
| **Dining, Commute, Ask Munim-ji** | The Munim-ji chat uses the dark dusk panel. Transit comparisons are side-by-side cards with a jade "cheaper" ribbon. |
| **Voice capture** | A full-sheet dark modal: pulsing orb, waveform, the native-script transcript in large Noto, the English gloss under it, and the parsed result card with "Add to ledger" (mockup 2, right phone). |
| **Mobile and PWA** | Bottom tab bar as a floating glass pill with a centre voice button. The safe-to-spend card uses the dusk background (mockup 2, left phone). |
| **Preferences and Settings** | Same layout, restyled with tokens only. |

## 5. Implementation phases

Each phase is one pull request.

1. **Foundations.**
   - Load fonts through `next/font`.
   - Put the new tokens into the existing `:root` / `html[data-theme]` blocks in `globals.css`.
   - Add the SVGs to `public/backgrounds/`.
   - Lighten the `.ledger-*` utility classes (weights and sizes).
2. **Dark mode clean-up.** Replace hard-coded Tailwind colours (`bg-white`, `text-[#122620]`, `bg-emerald-50` and so on) with token classes, then delete the `!important` override block. This is the largest mechanical step: grep-driven, one component at a time.
3. **Shell and Overview.** `page.tsx` sidebar, masthead, nudges, tier bar, mobile tab bar.
4. **Feature panels.** `BucketsAndTriage`, `MoneyToolsPanel` (largest, 1,125 lines), `FoodMCPPanel`, `TransitAnalyzerPanel`, `VoiceCoachPanel`, `CaptureBar`, `AuthOnboardingModal`, `PreferencesPanel`, `SettingsPanel`.
5. **Mobile (Expo).** Copy the colour and font tokens into the mobile theme file, and apply them to the safe-to-spend card and the voice screen. Layout is unchanged.

## 6. Guardrails

- **Visual only.** No changes to API calls, auth, the offline queue or idempotency keys. i18n keys (`t("...")`) and their fallbacks stay the same.
- **No new npm dependencies.** Use `next/font`, Tailwind v4 and `lucide-react`.
- **Every one of the 22 languages renders without clipped matras.** Check at least Hindi, Tamil, Bengali and Malayalam at 12px and 16px.
- **Contrast:** AA on parchment and on the dusk sky. The masthead scrim must keep the amount at 4.5:1 or better over the brightest part of the sky.
- **Static export:** `NEXT_OUTPUT_EXPORT=1 next build` (static export) and `cap sync` still work. Background images use relative `public/` paths.

## 7. Done when

- [x] No `font-bold` or `font-extrabold`, and nothing under 12px, outside mono kickers (grep check).
- [x] The `html[data-theme="dark"] .bg-white`-style `!important` block is gone, and dark mode still looks right.
- [x] Web tsc and mobile tsc are green, and `next build` succeeds.
- [ ] Fonts render offline in the Capacitor build. (Fonts are self-hosted in `out/_next/static/media`; `cap sync` has not been run.)
- [ ] Lighthouse accessibility is 95 or higher on Overview, and was checked on a 360px-wide phone.

## 8. Implementation notes

Built on 2026-12-30 in the working tree; nothing is committed. All five phases landed together rather than as five pull requests.

### What was built

- **Foundations.**
  - Fonts load through `next/font/google`, self-hosted at build time with no CDN link:
    - Fraunces 300/400, normal and italic.
    - Plus Jakarta Sans 400/500 and JetBrains Mono 400/500.
    - Noto Sans Devanagari, Tamil, Telugu, Bengali, Kannada, Malayalam and Gujarati at 400/500. Only Latin and Devanagari are preloaded.
  - `layout.tsx` exposes each font as a `--font-*` variable, and `globals.css` builds the `--serif`, `--sans` and `--mono` stacks from them.
  - `i18n.tsx` sets `<html lang>` from the user's language, so the Indic line-height and kicker rules apply.
- **Tokens.**
  - Every token in §3 is defined in `:root` (light) and `html[data-theme="dark"]`, with light `--ink-3` set to `#6E665A`.
  - Added beyond the plan:
    - Tier inks (`--jade-ink`, `--verm-ink` and so on) for text on tints.
    - Hero tokens for text on the dusk sky.
    - `--on-accent`, `--cta-a/-b`, `--focus` and `--active`.
  - `@theme inline` registers them all as Tailwind colours (`bg-sheet`, `text-ink-3`, `bg-jade-soft` and so on).
  - The legacy variable names are kept as aliases.
- **Dark mode clean-up.**
  - The `html[data-theme="dark"] … !important` block is gone, and `globals.css` contains no `!important` at all.
  - Every component uses token classes. No palette shades, `bg-white`/`text-black` or arbitrary hex utilities remain.
- **Component layer.** In `@layer components`, so utilities still win:
  - Surfaces: `.ledger-sheet`, `.ledger-well`, `.ledger-kicker`, `.dusk-hero`/`.ledger-masthead` (sky SVG plus a night scrim), `.dusk-panel`, `.glass`, `.glass-soft`, `.monogram`.
  - Buttons: `.btn-ink`, `-jade`, `-voice`, `-cream`, `-ghost`, `-danger`.
  - Chips and tags: `.chip[data-active]`, `.save-chip`, `.countdown-pill`, `.tag-need/want/impulse/fee`.
  - Bars and states: `.tier-bar`, `.jar-track`/`.jar-fill` (saffron to jade), `.notice-*`, `.empty-state`, `.skeleton`, `.glass-tabbar`.
  - Motion: `pulse-ring`, `orb-ring`, `wave-bar`, `dial-fill` (600 ms) and `fade-up`, all switched off under `prefers-reduced-motion`.
- **Shell and Overview (`page.tsx`).**
  - Sidebar: क monogram, 400-weight nav, mono group kickers, Kanjoos streak card.
  - Header: serif greeting with the rose italic first name.
  - Desktop dusk masthead:
    - Saffron arc dial, vermilion when over budget.
    - 64 px light serif amount.
    - 2×2 glass telemetry.
  - Nudges have a 4 px tier rail and a jade save chip. Below them sit the "Where the month went" tier bar and today's ledger with mono amounts and tier tags.
  - Mobile: a stacked dusk safe-to-spend card, a quick-link chip strip, and the floating glass tab bar with a centre voice FAB.
- **Panels.**
  - Mono tabular amounts everywhere.
  - Goal jars, plus the Cool-Off countdown as a mono amber pill.
  - Munim-ji on the dark dusk panel with cream and glass bubbles.
  - Transit: side-by-side cards with the jade "CHEAPER" ribbon. The verdict sits on the dusk hero when transit wins.
  - Dining: landed-cost breakdown and a recipe card on the dusk panel.
  - Preferences and Settings: tokens only.
- **Voice capture (`CaptureBar.tsx`).** A dark full sheet, portaled to `<body>`:
  - Live/batch toggle and a pulsing orb with rings.
  - Saffron waveform.
  - Large native-script transcript.
  - Gloss and a parsed result card.
  - "Add to ledger", then "Done" / "Log another". Escape closes it.
  - It opens from the header "Log by voice" button, the tab-bar FAB and the bar mic.
- **AuthOnboardingModal.** Dusk hero banner ("Track every rupee in *5 seconds* flat.") on a solid sheet. The safe-to-spend preview is a small dusk card.
- **Expo (`mobile/`).**
  - New `src/theme/tokens.ts` mirrors the palette, the theme tokens, hero colours, a type scale capped at weight 500, and platform font faces.
  - Applied to the Dashboard safe-to-spend hero and capture mic, and to the Munim-ji coach screen (dusk night panel). Layout is unchanged.

### Files

- `web/src/app/`:
  - `globals.css` (rewritten)
  - `layout.tsx`
  - `page.tsx` (rewritten, same logic)
  - `auth/callback/page.tsx`
- `web/src/components/`:
  - `CaptureBar.tsx`, `VoiceCoachPanel.tsx`, `TransitAnalyzerPanel.tsx`, `FoodMCPPanel.tsx`
  - `MoneyToolsPanel.tsx`, `BucketsAndTriage.tsx`, `PreferencesPanel.tsx`, `SettingsPanel.tsx`, `AuthOnboardingModal.tsx`
- `web/src/lib/i18n.tsx`: one effect, `<html lang>`.
- `web/public/backgrounds/`: `jharokha-dusk.svg` and `jaali-paper.svg`, byte-identical to `docs/mockups/assets/`.
- `web/package.json`: adds a `"test"` script.
- `web/tests/` (new):
  - `helpers.mjs`
  - `index.js`
  - `design-guard`, `theme-tokens`, `fonts-assets` and `i18n-keys` test files
  - `fixtures/i18n-keys.baseline.json`
- `mobile/src/theme/tokens.ts` (new), plus `mobile/src/screens/DashboardScreen.tsx` and `CoachScreen.tsx`.
- `docs/mockups/implemented/`: 33 screenshots.

### Deviations and why

- **Mobile tab bar.** It holds Overview, Transactions, voice FAB, Goals and Splits. The other destinations moved to a chip strip under the greeting, because five labels plus a FAB is the most that fits at 360 px.
- **CaptureBar placement.** On desktop Overview it sits below the masthead row. Mockup 1 has no capture bar above the fold, and voice is one tap away in the header.
- **Greeting.** It keeps `t("greeting_namaste")` rather than the mockup's time-of-day text, because i18n keys must not change.
- **English gloss.** It comes from the parsed expense description, because no translation call was added. The parsed card appears after "Add to ledger" (parsing *is* the log call), not before it as in mockup 2.
- **"Fees" share in the tier bar.** It falls back to `convenience_tax_month` when `tier_breakdown` has no fee bucket.
- **Two small behaviour fixes found while testing:**
  - The live-dictation socket handler now handles a socket that opens while `getUserMedia` is still pending. Before, the `open` event could be missed and the recording never started.
  - The voice sheet's "Heard you · ‹language›" label reads the script of the transcript, so Hindi speech in an English UI says Hindi. Shared-script languages (Marathi, Nepali and others) keep the chosen language.
- **Reduced motion.** Every animated class is named in the reduced-motion block, because a class selector beats the `*` reset. A test now enforces this.
- **Translated kickers.** In non-English locales, kickers drop the letter-spacing and switch to the sans stack at 12 px. Tracking broke the Devanagari headstroke, and mono word spaces were too wide.
- **Expo fonts.** The Expo app uses platform serif, sans and mono faces: Georgia/serif, System and Menlo/monospace. Bundling Fraunces and the other faces would need `@expo-google-fonts/*`, a new dependency.
- **Test entry point.** `node --test tests/` cannot take a directory on Node 22, so `web/tests/index.js` imports each `*.test.mjs`.
- **Duplicate SVGs.** The mockup SVGs exist in both `docs/mockups/assets/` and `web/public/backgrounds/`. No files were deleted.

### Tests and results

- `node --test tests/` (from `web/`): **34 tests, 34 passed.**

  | Group | Checks |
  |---|---|
  | (a) Design guard | Weights ≤ 500; nothing under 12 px except 11 px mono kickers; no `!` modifiers; no palette or hex utilities; leading rules; reduced motion; focus ring |
  | (b) Tokens and dark mode | No `!important`; every token defined in both themes; values match this plan; utilities registered; Expo mirror |
  | (c) Fonts | `next/font` only; no CDN; weights; Fraunces italic; preload rules; every `--font-*` defined |
  | (d) Assets | SVGs exist, are under 10 KB, are valid and are referenced, and are identical to the mockup assets |
  | (e) Contrast | WCAG AA body pairs in both themes; `--ink-3` fix; dusk scrim at 4.5:1 or better; CTA and cream button |
  | (f) i18n | Every key without a fallback exists; all 52 baseline keys are still used, with their defaults |

- Builds and type checks:
  - Web `tsc --noEmit`: clean. Mobile `tsc --noEmit`: clean.
  - `next build`: succeeds. `/` is 53.1 kB (156 kB first load).
  - `NEXT_OUTPUT_EXPORT=1 next build`: succeeds. `out/` contains 39 self-hosted font files and both backgrounds, with no Google Fonts URLs.
- **API usage is unchanged.** For every changed file, the set of `api.*` / `mobileApi.*` calls and `localStorage` uses matches HEAD.
- **Visual check.** Playwright against `next dev -p 3103` with mocked API fixtures and a mocked dictation WebSocket, with no backend and no Sarvam calls. The 33 PNGs in `docs/mockups/implemented/` cover:
  - Every tab in light and dark at 1440×900.
  - Overview in dark and light at 390×844.
  - The voice flow (idle, listening, heard, added) in dark at 390×844.
  - The Hindi overview.
  - Auth in light, dark and mobile, and onboarding.

### Open items

- `next/font` downloads from Google at build time. One `Noto_Sans_Bengali` fetch failed transiently and passed on retry, so offline CI needs a warm cache.
- Not yet done:
  - Lighthouse accessibility.
  - A Capacitor `cap sync` run.
  - Visual checks of Tamil, Bengali and Malayalam (only Hindi was shot).
- A few strings inside the new UI are English-only literals with no i18n key yet: the dial's "of today used", "Where the month went", the voice-sheet prompts, and "Bengaluru · transit". The i18n guard passes because they are not `t()` keys.
- City chips in the commute panel still show emoji from the data layer.

