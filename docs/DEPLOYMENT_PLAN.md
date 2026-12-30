# Kanjoos-e-Azam — Deployment Plan

| Field | Value |
|---|---|
| Date | 2026-12-30 |
| Status | **plan — not executed**. No deployment plan existed before this one (`docs/` had none; `ls` found no Dockerfile, `vercel.json` or `eas.json`). |
| Author | Sunny.Gogoi (prepared with Claude) |
| Sizing | Hackathon / portfolio: one small backend host, a static or serverless web front, and sideloaded mobile builds |
| Depends on | [CHANGELOG.md](../CHANGELOG.md) (2026-12-30 entry; fix IDs such as C1/H2 below refer to it). §13 lists the IDs that must land before any public URL exists. |

Everything below was derived from the code at commit `946f522`. File:line references are given so
each statement can be re-checked. Claims about third-party hosts that were not measured are marked
**UNVERIFIED**.

---

## 1. What runs where

| Component | Code | Where it runs | Why |
|---|---|---|---|
| API (FastAPI + WebSockets) | `backend/app` (`main.py:20-61`) | **One container on a small always-on host with a persistent volume**. The worked example is Render (Docker web service + disk); Fly.io (1 machine + volume) is equivalent. | Needs long-lived WebSockets (`/api/sarvam/ws/*`, `coach_sarvam.py:84,115`, `sprint2.py:880`), so serverless (Vercel functions) does not fit. SQLite needs a disk that survives deploys. |
| Database | SQLite via `DATABASE_URL` (`config.py:25`, `database.py:14-21`) | A file on the host's persistent volume: `DATABASE_URL=sqlite:////data/kanjoos.db` | The default path is `backend/kanjoos.db` inside the image, which a redeploy **wipes**. Postgres is not a drop-in: no driver is in `requirements.txt`, and the column auto-migrator is SQLite-only (`database.py:26-27`). |
| Web app (Next.js 15) | `web/` | **Vercel**, project root `web`, default Next build (`pnpm build`) | Pure client app (`src/app/page.tsx`, `auth/callback/page.tsx`); no route handlers or middleware. |
| Android/iOS (Expo SDK 52) | `mobile/` | EAS Build, **preview** profile (internal APK for Android). iOS needs an Apple developer account (human). | The mobile deliverable for the portfolio. |
| Capacitor shell | `web/capacitor.config.ts` | **Deferred.** No `android/` or `ios/` folder exists, and `@capacitor/android` is not in `web/package.json` (adding it is a new dependency: owner decision). fix N1 makes the static export work, so it is ready when chosen. | Avoids shipping two mobile apps. |
| Translation cache | `engines/i18n_ui.py:17` writes `app/data/i18n_cache/` | Inside the container (ephemeral). 5 languages ship in git, and others are re-translated once after each deploy. | Bounded cost: at most one batch per language per deploy (whitelisted by `LANGUAGE_MAP`). |

**One worker only.** Run `uvicorn --workers 1`. The H2 rate limiter and daily cap are in-process
(fix H2), and SQLite handles a single writer process best.

### How each client finds the API

| Client | Mechanism | Value in deployment |
|---|---|---|
| Web | `NEXT_PUBLIC_API_URL` (`web/src/lib/api.ts:13`), **inlined at build time**; WebSocket base is derived as `http→ws` (`CaptureBar.tsx:135`, `VoiceCoachPanel.tsx:131`) | `https://<api-host>`, set in the Vercel project env, then **redeploy** (a change needs a rebuild) |
| Expo | `EXPO_PUBLIC_API_URL` (`mobile/src/lib/api.ts:19-21`), inlined at build; users can override it in-app (`setApiBase`, saved in SecureStore, `api.ts:44-49`) | `https://<api-host>` in the EAS build profile env. Release Android builds refuse cleartext HTTP, so the API must be HTTPS (UNVERIFIED for this exact SDK; HTTPS avoids the question). |
| Capacitor (later) | Same `NEXT_PUBLIC_API_URL`, baked into `web/out` at export time | Must be the public HTTPS URL. Inside the WebView, `localhost` is the phone. |

---

## 2. Environment variables (names only)

pydantic-settings maps each `Settings` field to an upper-case env var (`config.py:12-57`). In the
container there is no `.env` (`config.py:9,14` reads `<repo>/.env` only if present), so **every value
comes from the host's secret/env store**.

| Variable | Read at | Secret? | Production setting |
|---|---|---|---|
| `SARVAM_API_KEY` | `config.py:20`; `client.py:98` | **yes** | Dedicated key for this deployment; rotate after the event |
| `SARVAM_BASE_URL` | `config.py:21`; `client.py:103` | no | leave default |
| `APP_ENV` | `config.py:24` (enforced only after fix M2/H5) | no | `production` |
| `DATABASE_URL` | `config.py:25`; `database.py:20` | no | `sqlite:////data/kanjoos.db` |
| `FRONTEND_URL` | `config.py:26`; CORS `main.py:30`; OAuth redirect `auth.py:114` | no | `https://<web-host>` (exact, no trailing slash) |
| `BACKEND_URL` | `config.py:27`; `auth.py:65`; `food.py:85` | no | `https://<api-host>` |
| `JWT_SECRET` | `config.py:30`; `security.py:34,40` | **yes** | 48+ random bytes (`python -c "import secrets;print(secrets.token_urlsafe(48))"`) |
| `JWT_ALGORITHM` | `config.py:31` | no | leave `HS256` |
| `JWT_EXPIRE_HOURS` | `config.py:32` | no | default 168; 24 is reasonable for a public demo |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | `config.py:33-34`; `security.py:83,101-102` | secret: **yes** | from Google Cloud console (optional; demo works without) |
| `GOOGLE_REDIRECT_URI` | `config.py:35`; `security.py:84,103` | no | `https://<api-host>/api/auth/google/callback` |
| `ZOMATO_MCP_URL`, `ZOMATO_OAUTH_AUTHORIZE_URL`, `SWIGGY_MCP_URL`, `SWIGGY_INSTAMART_MCP_URL` | `config.py:38-41` | no | leave defaults; after H4 they are the **only** allowed MCP URLs |
| `DEFAULT_MCP_MODE` | `config.py:42`; `auth.py:67` | no | `sandbox` (live MCP has no token exchange, fix M7) |
| `SPLITWISE_API_BASE` | `config.py:45`; `splitwise.py:125` | no | leave default |
| `SPLITWISE_API_KEY` | `config.py:46`; `splitwise.py:172` | **yes** | **leave unset** in production (fix H5) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` | `config.py:49-53`; `statement_audit.py:184-198` | password: **yes** | **leave unset** for the portfolio deploy (preview + CSV still work, `statement_audit.py:181-182`) |
| `TELEGRAM_BOT_TOKEN` | `config.py:56` (read nowhere else in `app/`) | **yes** | unset (bot replies are not implemented) |
| `WHATSAPP_VERIFY_TOKEN` | `config.py:57`; `sprint2.py:851` | **yes** | random value if WhatsApp is registered, otherwise unset (M2 refuses the default in production) |
| *new, fix C1:* `DEMO_LOGIN_ENABLED`, `DEMO_EMAIL_DOMAIN` | — | no | see §3 |
| *new, fix C2:* `TELEGRAM_WEBHOOK_SECRET`, `WHATSAPP_APP_SECRET` | — | **yes** | unset means the webhooks answer 503 (fail closed) |
| *new, fix H2:* `SARVAM_USER_RPM`, `SARVAM_DAILY_CALL_CAP` | — | no | `20` and `1500` (see §8) |
| Web build: `NEXT_PUBLIC_API_URL` | `web/src/lib/api.ts:13` | no (public by design) | `https://<api-host>` |
| Web build: `NEXT_OUTPUT_EXPORT` (new, N1) | `web/next.config.ts` | no | only for Capacitor builds |
| Mobile build: `EXPO_PUBLIC_API_URL` | `mobile/src/lib/api.ts:20` | no (public by design) | `https://<api-host>` |

`backend/scripts/sarvam_quickstart.py:19` reads `SARVAM_API_KEY` from the process env. It is a local
smoke script and is not deployed.

## 3. Demo login and seeding in production

- Demo data is written only by `POST /api/auth/demo` with `seed_demo_data` (`auth.py:131-133`) and by
  `POST /api/auth/seed-demo` (`auth.py:177-180`, own account only, a no-op when expenses exist,
  `demo_seed.py:30-31`). **Nothing seeds at startup** (`main.py:14-17` only calls `init_db`).
- **Production default: `DEMO_LOGIN_ENABLED=false`** (Google sign-in only). Demo seeding is then
  unreachable for new visitors, because `/seed-demo` needs an existing session.
- **Showcase mode** (judges and portfolio visitors click "Instant Demo"): `DEMO_LOGIN_ENABLED=true`,
  `DEMO_EMAIL_DOMAIN=kanjoos.app`. After fix C1, only `@kanjoos.app` accounts are usable, they are
  public shared sandboxes, they cannot clone voices or send SMTP, and anyone can reset them
  (`auth.py:199-251`). Label the instance "demo, do not enter real data" in the README (fix L2).
- **Waiting on you:** choose production (private) or showcase for the single instance. This plan
  assumes **showcase**, with the §8 cost caps.

## 4. Secrets management

- Secrets live only in the host's secret store (Render "Environment" / Fly `fly secrets set`) and
  Vercel/EAS project env for the two public URLs. None go in the image, build args or git (SE.02).
- `.gitignore` already excludes `.env` and `*.db` (verified: `git check-ignore -v backend/kanjoos.db`
  gives `.gitignore:17:*.db`). fix A2's `.dockerignore` excludes `.env`, `.venv`, `*.db` and `tests/`.
  The Docker build context is `backend/`, so the root `.env` is outside it anyway.
- The Sarvam key stays **server-side only**. Neither client reads it: the only env names in `web/src`
  and `mobile/src` are `NEXT_PUBLIC_API_URL` and `EXPO_PUBLIC_API_URL` (grep). Never create a
  `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*` variable holding a key, because those are inlined into public bundles.
- Rotation: rotate `JWT_SECRET` (logs everyone out) and `SARVAM_API_KEY` after the hackathon judging window.

## 5. CORS, tokens and cookies across domains

- CORS origins are built at `main.py:29-36`: `FRONTEND_URL` plus `http://localhost:3000`, `http://127.0.0.1:3000`,
  `capacitor://localhost` (iOS Capacitor), `http://localhost` and `https://localhost` (Android Capacitor with
  `androidScheme: "https"`, `capacitor.config.ts:8`). Set `FRONTEND_URL` to the **production Vercel domain**.
  Vercel preview URLs are not allowed, by design. Expo native apps send no browser Origin, so CORS does not apply to them.
- Auth is a **Bearer header**: web from `localStorage` (`api.ts:16-35`), mobile from SecureStore (`mobile/src/lib/api.ts:30,52-55`).
  The `kanjoos_token` cookie (`auth.py:117,136`, `SameSite=Lax`, no `Secure`) is **not used cross-domain**:
  `apiFetch` does not send `credentials: "include"` (`api.ts:36`), and a Lax cookie is not sent on cross-site
  fetches anyway. Do not rely on it. No change is planned (out of scope).
- Google OAuth web redirect: the token arrives in the URL **fragment** after fix M7 (`/auth/callback#token=`),
  so it is not in Vercel's request logs.
- Web response headers (optional, recommended, additive in `web/next.config.ts` `headers()`, default build only):
  `Content-Security-Policy: default-src 'self'; connect-src 'self' https://<api-host> wss://<api-host>; media-src 'self' blob: data:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`. `connect-src` stops an injected script from
  sending the localStorage JWT anywhere but the API (SE.14; it backs up fix C3).

## 6. Google OAuth

1. Google Cloud console: OAuth client of type "Web application". **Authorised redirect URI:**
   `https://<api-host>/api/auth/google/callback`, exactly equal to `GOOGLE_REDIRECT_URI` (`security.py:84,103`).
   No JavaScript origin is needed (server-side code flow, `security.py:74-123`).
2. Mobile uses the same backend callback: the app opens `/api/auth/google/login?platform=mobile`
   (`auth.py:71-74`), and the backend redirects to `kanjoos://auth/callback?token=` (`auth.py:111-112`,
   scheme from `mobile/app.json` `"scheme": "kanjoos"`). Google never sees the custom scheme, so no extra URI is registered.
3. A consent screen left in "Testing" limits sign-in to listed test users. That is fine for a portfolio.
4. **Waiting on you:** console steps 1 and 3 (human-only).

## 7. Telegram / WhatsApp webhooks

- After fix C2, both webhooks **fail closed (503)** until their secret is set, and unknown senders log
  nothing. No flow links a chat to a user (only `sprint2.py:839,872` read those columns), and replies are never
  sent back (`TELEGRAM_BOT_TOKEN` is read nowhere). **Recommendation: do not register either webhook for this
  deployment.** The UI demo path is `POST /api/bot/simulate` (`sprint2.py:821`, authenticated).
- If registered later (human steps):
  - Telegram: call `setWebhook` with `url=https://<api-host>/api/bot/telegram/webhook` and
    `secret_token=<TELEGRAM_WEBHOOK_SECRET>`. Telegram then sends `X-Telegram-Bot-Api-Secret-Token`, which C2 checks.
  - WhatsApp Cloud API: callback URL `https://<api-host>/api/bot/whatsapp/webhook`, verify token =
    `WHATSAPP_VERIFY_TOKEN` (GET handshake, `sprint2.py:845-853`), app secret = `WHATSAPP_APP_SECRET`
    (C2 checks `X-Hub-Signature-256`).

## 8. Paid-API rate limits and cost guardrails

| Guard | Source | Setting |
|---|---|---|
| Auth on every paid Sarvam route and WebSocket | fix H2 (1)(2) | must land |
| Per-user limit | fix H2 (3), `SARVAM_USER_RPM` | 20/min |
| Global daily call cap; over it, the parser degrades to heuristics and TTS returns 429 | fix H2 (4), `SARVAM_DAILY_CALL_CAP` | 1500/day showcase (raise during live judging if needed) |
| Upload caps (10 MiB audio, 8 MiB receipts, 300 s / 10 MiB per WS session) | fix H2 (5) | must land |
| Bounded retries (max 3 attempts, each charged to the cap) | fix M8 | — |
| SMTP off, Splitwise server key off, voice clone blocked on demo accounts | §2, fix C1/H5 | — |
| Provider-side spend alert on the Sarvam account | Sarvam dashboard (**UNVERIFIED** whether it offers limits) | human check |
| Smallest always-on instance; no autoscaling (one worker is required anyway) | host setting | — |

## 9. Health, readiness, logging and monitoring

- **Liveness:** `GET /health` exists (`main.py:52-59`). It returns static status and config flags and does **not** touch the DB.
- **Readiness:** `GET /ready` (fix A1) runs `SELECT 1`. Point the host's health check at `/ready`.
- **Logging:** the app has no logging setup (no `logging` import in `app/`, grep), so output is uvicorn's stdout
  access/error log, kept by the host's log viewer. After fix M7, URLs carry at most a 60 s WS ticket,
  never the 7-day JWT. Until M7 lands, access logs would hold JWTs, which is one reason M7 is a pre-deploy item.
- **Monitoring (proportionate):** an external uptime check on `https://<api-host>/health` every 5 minutes with
  email alerts (any free uptime service; **UNVERIFIED** which one). Watch the host's memory and restart count.
  A spike of 429s in logs means the daily cap was hit.
- Not done, accepted as DEBT for a portfolio project: Sentry/error tracker, metrics, SLOs (P09).

## 10. Migrations on deploy

- Startup runs `init_db()` (`main.py:14-17` → `database.py:64-68`): `create_all` plus an **add-column-only**
  SQLite migrator (`database.py:24-61`). It never drops or alters columns.
- The 2026-12-30 fixes add **no schema change**, so this deploy runs no migration.
- **Before every deploy, back up the DB** (one command on the host shell):
  `python -c "import sqlite3,datetime; s=sqlite3.connect('/data/kanjoos.db'); d=sqlite3.connect('/data/backup-'+datetime.date.today().isoformat()+'.db'); s.backup(d); d.close(); s.close()"`.
  Keep the last 3.

## 11. Container (fix A2, summary)

`backend/Dockerfile`: `python:3.13-slim` (matches the tested `.venv`'s cpython-313 bytecode),
`pip install -r requirements.txt -c constraints.txt`, copy `app/`, run as a non-root user,
`CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --proxy-headers --forwarded-allow-ips="*"`.
Mount the volume at `/data`. `--proxy-headers` makes `request.url` scheme `https` behind the host's TLS proxy.

## 12. Rollback

| Layer | How | One-way? |
|---|---|---|
| API | Redeploy the previous image or deploy from the host dashboard (Render "Rollback", or `fly deploy --image <previous>`) | No. Schema is add-only, so an older image runs on a newer DB (extra columns are ignored). |
| DB | Stop the service, copy `/data/backup-<date>.db` over `/data/kanjoos.db`, start | Loses writes since the backup |
| Web | Vercel "Instant Rollback" to the previous deployment | No |
| Mobile | Installed builds cannot be recalled. The server stays backward compatible: the legacy WS `token` parameter is accepted until **2027-01-31** (fix H2/M7, owner Sunny.Gogoi). | Yes, for installed APKs |

## 13. Pre-deploy checklist

Status 2026-12-30: all code-level FIX ids are in the working tree (uncommitted), covered by 144 offline tests; see `CHANGELOG.md`. Still open: **A2** (skipped until deployment is scheduled) and **L3** (human task). Note: the code default for `SARVAM_DAILY_CALL_CAP` is 2000; set 1500 in the host env as §7 suggests.

**Must land first (no public URL before these):**

- [x] **C1** demo login restricted (or `DEMO_LOGIN_ENABLED=false`)
- [x] **C2** webhooks fail closed; first-user fallback removed
- [x] **C3** statement HTML escaped; iframe sandboxed
- [x] **H2** auth + per-user limit + daily cap + upload caps on paid Sarvam routes and WebSockets
- [x] **H3** email only to the signed-in user's address
- [x] **H4** MCP URL allowlist (SSRF)
- [x] **H5 / H6** no server Splitwise key for users; no sandbox import on live failure
- [x] **M2** production refuses the default JWT secret and verify token
- [x] **M7** no long-lived token in any URL; MCP code not stored as a token
- [x] **A1** `/ready`
- [ ] **A2** Dockerfile + `.dockerignore` + constraints (not started: no deployment yet)

**Should land before showcase traffic:** H1, H7, M1, M3, M4, M5, M6, M8, N2. (landed 2026-12-30)
**Before shipping a mobile build:** H8 (offline queue), and H2/M7's client cascade in `mobile/`. (landed 2026-12-30; offline queue still needs a manual device check, no Jest)
**Only if Capacitor is chosen:** N1 (+ adding `@capacitor/android`, an owner decision). (N1 static export landed 2026-12-30; `@capacitor/android` not added)
**Docs:** L1, L2 (says "demo, shared sandbox data"), L3. (L1, L2 landed; L3 screenshots/demo still open)

**Configuration checks on the day:**

- [ ] Offline battery green: `cd backend && .venv/Scripts/python -m pytest -q -p no:cacheprovider -m "not live_sarvam"`
- [ ] `cd web && pnpm build` with `NEXT_PUBLIC_API_URL=https://<api-host>`; `cd mobile && pnpm typecheck`
- [ ] Host env: `APP_ENV=production`, strong `JWT_SECRET`, `DATABASE_URL=sqlite:////data/kanjoos.db`, volume mounted at `/data`, `--workers 1`
- [ ] `FRONTEND_URL` = exact Vercel domain; `BACKEND_URL` and `GOOGLE_REDIRECT_URI` use the API's https host
- [ ] `SPLITWISE_API_KEY`, `SMTP_*` and `TELEGRAM_*` unset; `SARVAM_DAILY_CALL_CAP` set
- [ ] Health check path `/ready` returns 200; `/health` shows `sarvam_configured: true`
- [ ] Smoke: demo sign-in → log "Rs 1,200 at DMart" (expect ₹1,200, from H1) → voice coach turn → live dictate WebSocket opens over `wss://`
- [ ] Negative smoke: `curl -X POST https://<api-host>/api/sarvam/tts -H "Content-Type: application/json" -d '{"text":"hi"}'` returns **401**; `POST /api/bot/telegram/webhook` returns **503**
- [ ] DB backup taken (§10); previous image ID noted for rollback

**Waiting on you (human-only):** create the host service, volume and secrets; set up the Vercel project;
register the Google OAuth redirect URI; run the EAS build (Expo account); pick showcase or private mode (§3);
press deploy.

**Expected time (p50):** host + volume + secrets 20 min, Vercel 10 min, Google console 10 min,
EAS preview build 25 min (mostly queue), smoke checks 10 min. The overlapped total is about 45 min after the fixes land.

## 14. Top deployment risks

1. **Data loss on redeploy:** if `DATABASE_URL` is left at its default (`config.py:25`, inside the image) or the volume
   is not mounted, every deploy wipes all users. Mitigation: `/data` volume, `/ready`, pre-deploy backup.
2. **Paid-API cost from a public URL:** five paid Sarvam HTTP routes and two WebSockets are unauthenticated today
   (fix H2), and showcase mode shares one demo account. Mitigation: H2 + daily cap + a dedicated, rotated key.
3. **Build-time API URL and HTTPS:** `NEXT_PUBLIC_API_URL` and `EXPO_PUBLIC_API_URL` are baked in at build time.
   A localhost or HTTP value ships a broken app, and `FRONTEND_URL` must match the Vercel domain exactly or CORS blocks
   every call. Mitigation: the §13 config checks and the smoke test.
