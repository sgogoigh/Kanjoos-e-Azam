# Kanjoos-e-Azam — Documentation Index

Welcome to the **Kanjoos-e-Azam** documentation hub. This repository builds a multilingual, voice-first Indian expense tracker, daily budget coach, and real-time savings advisor powered 100% by **Sarvam AI** models — spanning **Website / PWA (`web/`)**, **Native Mobile App (`mobile/` — Expo React Native)**, and **FastAPI Backend (`backend/`)**.

---

## Quick Navigation

| Document | Purpose | Audience |
| :--- | :--- | :--- |
| **[PLAN.md](./PLAN.md)** | High-level product vision, locked technical decisions, system overview, and sprint roadmap | Everyone |
| **[FEATURES.md](./FEATURES.md)** | Complete feature catalog, Web vs. Mobile parity matrix, and live implementation status tracker | Product, Engineering, Reviewers |
| **[IMPLEMENTATION.md](./IMPLEMENTATION.md)** | Deep technical architecture: monorepo structure, FastAPI + Next.js + Mobile integration, DB schema, Google OAuth, Zomato/Swiggy MCP, dynamic city & 4-metro routing math | Engineers |
| **[MOBILE_APP.md](./MOBILE_APP.md)** | Deep native Mobile App architecture (`mobile/` — Expo React Native TypeScript), hardware permissions (Mic, Camera, GPS, SecureStore, Haptics), Google OAuth deep-links, and APK/IPA build guide | Mobile & Full-Stack Engineers |
| **[DESIGN.md](./DESIGN.md)** | UI/UX design system, Indian fintech aesthetic, Indic script typography, mobile-first + desktop layouts, interactive flows, and accessibility | Designers, Frontend Engineers |
| **[SARVAM_MODELS.md](./SARVAM_MODELS.md)** | Verified Sarvam AI API catalog (`saaras:v4`, `bulbul:v3`/`v4-flash`, `sarvam-105b`, `sarvam-105b-conversations`, `sarvam-prism`, `sarvam-vision`, `mayura:v1`, `sarvam-translate:v1`, `text-lid`), dynamic prompts, and live latency benchmarks | AI / Backend Engineers |
| **[USE_CASES.md](./USE_CASES.md)** | End-to-end real-life Indian user journeys, persona flows, and subtle behavioral/technical edge cases | Product, QA, Reviewers |
| **[NEXT_FEATURES.md](./NEXT_FEATURES.md)** | Next-wave feature brainstorm & interactive prioritization roadmap (Sprint 2+) | Product, Engineering |
| **[TESTING.md](./TESTING.md)** | Testing pyramid, unit/edge-case matrices, live Sarvam API integration tests, and tracked test execution results | Engineers, QA |
| **[CHANGELOG.md](../CHANGELOG.md)** | Chronological record of all docs, features, architectural milestones, and verified test runs | Everyone |

---

## Recommended Reading Order

1. **New to the project?** Start with [PLAN.md](./PLAN.md) -> [FEATURES.md](./FEATURES.md) -> [USE_CASES.md](./USE_CASES.md).
2. **Building backend or AI workflows?** Read [SARVAM_MODELS.md](./SARVAM_MODELS.md) -> [IMPLEMENTATION.md](./IMPLEMENTATION.md) -> [TESTING.md](./TESTING.md).
3. **Building UI or mobile experience?** Read [DESIGN.md](./DESIGN.md) -> [IMPLEMENTATION.md](./IMPLEMENTATION.md) (Web + PWA + Capacitor section).
4. **Checking current sprint progress?** Check [CHANGELOG.md](../CHANGELOG.md) and [TESTING.md](./TESTING.md).
