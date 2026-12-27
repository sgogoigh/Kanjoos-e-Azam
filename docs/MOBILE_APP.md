# Kanjoos-e-Azam — Native Mobile App Architecture & Implementation Plan (`mobile/`)

While the Next.js website (`web/`) delivers instant browser & PWA access, **realistic daily expense tracking happens on a smartphone** right after scanning a UPI QR code, stepping out of an auto, or ordering late-night Blinkit. This document specifies the complete **Expo / React Native (TypeScript)** native mobile application (`mobile/`) built alongside the shared FastAPI backend (`backend/`).

---

## 1. Why Expo / React Native (`mobile/`) Alongside Next.js (`web/`)

| Requirement | Website / PWA (`web/`) | Native Mobile App (`mobile/` — Expo React Native) |
| :--- | :--- | :--- |
| **Daily Thumb-Zone Capture** | Good in browser | Native 60fps gestures, haptic feedback (`expo-haptics`), instant home-screen launch |
| **Voice Recording & Playback** | Web Audio / MediaRecorder | Native audio session (`expo-av`) with clean iOS/Android mic & speaker routing |
| **Receipt / UPI Scanning** | File picker | Native Camera & Gallery (`expo-image-picker`) + future Android Share Sheet (`Send to Kanjoos`) |
| **Dynamic City Detection** | Browser Geolocation | Native foreground GPS (`expo-location`) for Bengaluru, Delhi NCR, Mumbai, Hyderabad & non-metro cities |
| **Google Sign-In OAuth** | Browser redirect | Native system auth browser (`expo-web-browser`) returning via custom deep link `kanjoos://auth/callback` |
| **Token Security** | `localStorage` / Cookie | OS Keychain / Android Keystore (`expo-secure-store`) |
| **Phone Testing Speed** | LAN URL | Instant live reload on real Android/iOS phone via **Expo Go** + full standalone APK/AAB/IPA via EAS Build |
| **Backend Reuse** | Shared FastAPI API | 100% shared FastAPI REST + WebSocket API (`backend/`) — zero duplicated AI or business logic |

---

## 2. Mobile Monorepo Folder Structure

```text
mobile/
├── app.json                       # Expo config: appId, scheme "kanjoos://", Android/iOS permissions
├── package.json                   # Expo SDK 52, React Native, expo-av, expo-location, expo-image-picker, expo-secure-store, expo-haptics
├── tsconfig.json                  # Strict TypeScript config
├── App.tsx                        # Root Auth/Onboarding gate, Deep-Link OAuth listener, Bottom Tab Bar
└── src/
    ├── theme/
    │   └── colors.ts              # Shared Warm Indian Fintech design tokens (#FAF7F2, #122620, #0F766E, #EA580C)
    ├── types/
    │   └── api.ts                 # Shared TypeScript contracts matching FastAPI schemas
    ├── lib/
    │   ├── api.ts                 # Fetch client with SecureStore JWT + configurable LAN Backend URL
    │   ├── audio.ts               # Native `expo-av` recorder (M4A/WAV) & streaming/base64 Bulbul TTS player
    │   └── format.ts              # Indian ₹ formatting (`₹1,25,400`), category labels, regional sample prompts
    ├── components/
    │   ├── DailyGaugeCard.tsx     # Deep Royal Pine hero card + Safe-to-Spend progress bar + Convenience Tax
    │   ├── VoiceCaptureSheet.tsx  # Native Mic recording (`saaras:v4`), Camera receipt scan (`sarvam-vision`), Text/SMS log
    │   └── SplitItemsModal.tsx    # Native mixed-bill item splitter (Need / Want / Impulse / Fee)
    └── screens/
        ├── AuthOnboardingScreen.tsx  # Google Sign-In deep-link + Demo Sign-In + 22-Language grid + Bulbul Voice Preview + GPS City + Transit Pref
        ├── DashboardScreen.tsx       # Daily Gauge, Quick Capture, Impulse Nudges w/ Voice Play, Goal Jars
        ├── BucketsScreen.tsx         # Nightly Triage (with Haptics!), Segregated Buckets, Line-Item Split, Dost Udhaar
        ├── FoodMCPScreen.tsx         # Zomato/Swiggy MCP vs Sandbox toggle + OAuth + Landed Cost + 15-Min Recipe w/ Cook-With-Me audio
        ├── TransitScreen.tsx         # GPS City Detection + Public Transit Preference + Auto vs Metro Line/Interchange breakdown
        └── CoachScreen.tsx           # Push-to-Talk Multilingual Munim-ji Voice Coach + 15s Morning Audio Briefing
```

---

## 3. Native Hardware Permissions & Mobile Flows

### 3.1 Permissions Declared in `app.json`
- **Android:**
  - `RECORD_AUDIO` — Voice expense dumps (`saaras:v4`) & Munim-ji Voice Coach
  - `CAMERA` & `READ_MEDIA_IMAGES` — Scanning UPI screenshots, Zomato/Blinkit bills, and regional kirana receipts (`sarvam-vision`)
  - `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` — Dynamic city detection & Commute Trade-Off origin auto-fill
- **iOS (`Info.plist`):**
  - `NSMicrophoneUsageDescription`
  - `NSCameraUsageDescription` & `NSPhotoLibraryUsageDescription`
  - `NSLocationWhenInUseUsageDescription`

### 3.2 Native Google Sign-In Deep-Link Flow
1. User taps **Sign in with Google** in `AuthOnboardingScreen.tsx`.
2. App opens `WebBrowser.openAuthSessionAsync("${API_BASE}/api/auth/google/login?platform=mobile", "kanjoos://auth/callback")`.
3. Backend validates Google OAuth2 callback & redirects to `kanjoos://auth/callback?token=<JWT>` (already implemented in `backend/app/routers/auth.py`!).
4. Mobile app parses `token`, persists it securely in `expo-secure-store`, and hydrates the user workspace.

### 3.3 Native Voice Recording & Bulbul TTS Audio Pipeline (`src/lib/audio.ts`)
- **Recording:** Requests mic permission via `Audio.requestPermissionsAsync()`, sets `allowsRecordingIOS: true`, records high-clarity speech via `Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY)`, uploads multipart audio directly to `POST /api/expenses/parse-voice` or `POST /api/coach/voice` with user's selected `preferred_language` (any of 22 Indian languages!).
- **Playback:** Plays Sarvam `bulbul:v4-flash` / `bulbul:v3` audio directly from `POST /api/sarvam/tts/stream` (or base64 data URI fallback) via `Audio.Sound.createAsync()`, managing audio mode (`playsInSilentModeIOS: true`) so voice nudges & Cook-With-Me steps play cleanly even when ringer mute is on.

### 3.4 Mobile-Only Phase 2 Roadmap (Post-Initial App Build)
1. **Scheduled Local Notifications (`expo-notifications`):**
   - `08:30 AM`: *"Today's Safe-to-Spend is ₹480 — tap to hear your 15-sec Munim-ji briefing"*
   - `09:30 PM`: *"Hisab-Kitab Time! 3 expenses waiting for your 60-second swipe review"*
2. **Android Share-Sheet Receiver (`expo-share-intent`):**
   - Tap *Share* on any GPay / PhonePe / Paytm payment confirmation screen -> pick **Kanjoos-e-Azam** -> instant `sarvam-vision` extraction & impulse check without even opening the app manually!
3. **Optional Android Bank/UPI SMS Listener (Opt-In Native Module):**
   - Explicitly opt-in regex filter on incoming bank debit SMS alerts -> auto-redacts account digits on-device -> logs expense in background -> fires a gentle push notification (*"Blinkit ₹248 at 11:45 PM — Was that really necessary?"*) 5 seconds after payment.
4. **Implemented Sprint 2 Mobile-Native Killer UX (`mobile/`):**
   - **Interactive Split-Bill Modal (`src/components/SplitItemsModal.tsx`):** Tap `✂️ Split Bill` from Nightly Triage or any expense card to split mixed Blinkit/Zepto bills across `Need`, `Want`, `Impulse`, and `Fee` with live subtotals and tactile haptics.
   - **Scheduled Daily Push Notifications (`src/lib/notifications.ts`):** Uses `expo-notifications` to schedule on-device **8:30 AM Spoken Morning Briefing** (opens Voice Coach on tap) and **9:30 PM Nightly Hisab-Kitab Triage** (opens Buckets on tap), plus a 2-second preview trigger in `ToolsScreen`.
   - **Offline Sync Queue (`src/lib/offlineQueue.ts`):** Saves expenses locally in `@react-native-async-storage/async-storage` when underground in the Metro or offline, shows a live amber Offline banner on `DashboardScreen`, and flushes cleanly when tapped/reconnected.
   - **Full 22-Language UI Localization (`src/lib/i18n.tsx`) & Sprint 2 `ToolsScreen.tsx`:** Translates all 59 static UI labels across every screen into any of the 22 scheduled Indian languages + adds native Splitwise (`upi://pay` deep links), Subscription Assassin, Email Annotated Statement + Spoken Roast, Chillar/Sale Shield, Consent Voice Cloning, Bilingual Vault, Bot Simulator, and Live Call Munim-ji WebSocket mode.

---

## 4. Running & Building the Mobile App

### Option A: Instant Real-Phone Testing via Expo Go (Fastest)
1. Ensure the FastAPI backend is running on your LAN IP (`uvicorn app.main:app --host 0.0.0.0 --port 8000`).
2. Start Expo:
   ```bash
   cd mobile
   pnpm install
   npx expo start
   ```
3. Scan the QR code with **Expo Go** (Android / iOS). Inside the app's login screen, confirm or edit the **Backend URL** (defaults to your computer's LAN IP or `http://10.0.2.2:8000` on Android Emulator / `http://localhost:8000` on iOS Simulator).

### Option B: Standalone Native Android APK / iOS IPA
```bash
cd mobile
# Cloud native build (no local Android Studio/Xcode required):
npx eas build --platform android --profile preview
# Or local native prebuild (requires Android SDK / Xcode):
npx expo prebuild
npx expo run:android
```
