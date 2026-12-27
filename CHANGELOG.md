# Changelog — Kanjoos-e-Azam

All notable progress, documentation updates, features, architectural changes, and verified test runs are documented here.

---

## [Unreleased] — Sprint 1 (2026-12-27)

### Added — Planning, Live API Verification & Documentation Suite
- **Live Sarvam AI API Discovery & Verification:** Empirically probed all Sarvam endpoints against `SARVAM_API_KEY`:
  - Confirmed `sarvam-105b` (with `reasoning_effort="none"|"low"` and native tool-calling) and `sarvam-105b-conversations` (~257ms) on `POST /v2/chat/completions`.
  - Confirmed `sarvam-prism` on `POST /v2/systemone` (~198ms, 0 output tokens) for calibrated category, intent tier, and nudge probability scoring.
  - Confirmed `saaras:v4` (`mode="codemix"`, ~241ms) round-trip transcription from `bulbul:v3` audio (~662ms REST, ~319ms streaming).
  - Confirmed `mayura:v1` (`code-mixed`), `sarvam-translate:v1` (22 Indian languages), `text-lid`, and `transliterate`.
- **Comprehensive Documentation Hub (`docs/`):**
  - [docs/INDEX.md](docs/INDEX.md) — Master documentation index & reading guide.
  - [docs/PLAN.md](docs/PLAN.md) — Updated master plan locking Next.js + FastAPI, Web PWA + Capacitor Mobile App path, dynamic city detection + 4 metro networks + public transit preference, Google OAuth, and live Zomato/Swiggy MCP + Sandbox toggle.
  - [docs/FEATURES.md](docs/FEATURES.md) — Complete feature catalog (`F-01` through `F-24`) with Web/Mobile parity matrix & status tracker.
  - [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) — Deep technical architecture, monorepo layout, DB schema, Google OAuth flow, MCP client design, 4-metro Dijkstra trade-off algorithm, and PWA/Capacitor setup.
  - [docs/DESIGN.md](docs/DESIGN.md) — Warm Indian fintech design system, Indic script typography, mobile-first + desktop layouts, and micro-interaction specs.
  - [docs/SARVAM_MODELS.md](docs/SARVAM_MODELS.md) — Verified model matrix, speaker mappings, 22-language support matrix, and all 7 dynamic prompts/queries.
  - [docs/USE_CASES.md](docs/USE_CASES.md) — 8 concrete everyday Indian user journeys and subtle edge cases.
  - [docs/TESTING.md](docs/TESTING.md) — Testing pyramid, edge-case checklists, and live test results log.
- Expanded `.gitignore` to protect `.env` secrets and exclude Python/Node/Capacitor build artifacts cleanly.
