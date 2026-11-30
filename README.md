<p align="center">
  <img src="src/assets/app_logo.png" alt="AI Study Room Logo" width="110" />
</p>

<h1 align="center">AI Study Room</h1>

<p align="center">
  <strong>Multiplayer AI-Powered Technical Interview & Collaborative Learning Android App</strong><br/>
  Built with React Native (Bare Workflow), TypeScript, Zustand, Native Android Intents, and Cloudflare Workers + Durable Objects + D1.
</p>

---

## Overview

**AI Study Room** lets two or more friends join the same live technical interview or study session:
- **One Central AI Interviewer:** Every participant receives the exact same question simultaneously.
- **Simultaneous Answer Submission:** Everyone writes and submits answers concurrently on a synchronized countdown timer—no waiting for others, and answers stay private until evaluation.
- **Standardized 10-Mark Rubric:** One centralized evaluation grades every participant independently on Technical Correctness (4), Concept Understanding (2), Explanation Quality (2), Practical Example (1), and Communication (1).
- **Live Leaderboard & Operator Handover:** Track ranks, scores, and weak topics, and transfer AI Operator control mid-session between friends without losing interview context.

---

## Screenshots (Captured on `Pixel_API_35` Emulator)

| Onboarding | Home Dashboard | Create Room | Room Lobby | Mobile Tunnel |
| :---: | :---: | :---: | :---: | :---: |
| ![Onboarding](docs/screenshots/01_onboarding.png) | ![Home Dashboard](docs/screenshots/03_home_dashboard.png) | ![Create Room](docs/screenshots/04_create_room.png) | ![Room Lobby](docs/screenshots/05_room_lobby.png) | ![Mobile Tunnel](docs/screenshots/07_mobile_tunnel.png) |

---

## Download APK

- **Standalone Android Debug APK (No Metro Required):** [`releases/AIStudyRoom-debug.apk`](releases/AIStudyRoom-debug.apk) (~86 MB, includes bundled JS, custom launcher icon, and Termux `GOOS=android` `cloudflared` binaries for `arm64-v8a` & `x86_64`).

---

## End-to-End Workflow

```text
1. Profile Setup (Display Name, Avatar, Preferred AI App)
        │
        ▼
2. Create Room (Room ID + PBKDF2-Hashed Passkey)  ◄── Friends Join via Room ID & Passkey
        │
        ▼
3. Room Lobby (Ready Check, Host Controls, Min 2 Participants)
        │
        ▼
4. Central AI Question Generation (Mode 1 Share App OR Mode 2 Official API)
        │
        ▼
5. Simultaneous Answer Collection (Synced Countdown Timer + Live Typing/Submitted Status)
        │
        ▼
6. Centralized AI Evaluation (10-Mark Rubric, Individual Feedback, Model Answer)
        │
        ▼
7. Group Leaderboard, Operator Handover (if needed), & Session Report (JSON / TXT Export)
```

---

## Standalone Mobile Hosting & Deep-Link Invites (No PC Required)

- **On-Device Room Server + Built-in Cloudflare Quick Tunnel:** Tap **Settings → Host on This Phone (No PC)** to start the embedded Kotlin HTTP + RFC 6455 WebSocket server ([`MobileRoomServerModule.kt`](android/app/src/main/java/com/aistudyroom/MobileRoomServerModule.kt)) and automatically launch the bundled Termux `GOOS=android` `cloudflared` binary to obtain a live `https://*.trycloudflare.com` URL.
- **One-Tap Friend Join:** Sharing a room from **Room Lobby** generates an `aistudyroom://join?roomId=...&passkey=...&url=...` deep link so friends on different networks can tap once to auto-configure the tunnel URL and join.

---

## Hybrid AI Connection Engine

AI Study Room supports **two AI integration modes**—configurable in **Settings** or the **AI Operator Console**:

### Mode 1 – Existing AI Apps (Subscription / Share Mode, Zero API Keys)
- Uses your installed **ChatGPT** (`com.openai.chatgpt`) or **Gemini** (`com.google.android.apps.bard`) Android app.
- **Sending:** The app prepares the exact structured prompt, copies it to the clipboard, and launches ChatGPT/Gemini via Android `ACTION_SEND` (`AiIntentModule.kt`).
- **Returning:** Generate the response in ChatGPT/Gemini and tap **Share → AI Study Room**. Android delivers the response directly to `MainActivity.kt`, and `App.tsx` automatically detects whether it is a `question` or `evaluation` JSON, navigates to the matching screen, and validates it—**no copy-paste required**.

### Mode 2 – Official AI Integration (Fully Automatic Backend Mode)
- Configured **only on the Cloudflare backend** by the app owner using Wrangler secrets (`OPENAI_API_KEY`, `GEMINI_API_KEY`). Participants never enter API keys.
- **Automatic Question Generation:** `POST /api/rooms/:id/ai/generate-question` calls the **OpenAI Responses API** (`gpt-4.1-mini`) or **Gemini Developer API** (`gemini-2.5-flash`) and broadcasts the validated question to all participants.
- **Automatic Scoring:** `POST /api/rooms/:id/ai/evaluate` evaluates all submitted answers using the shared 10-mark rubric and publishes individual scores and the updated leaderboard.

---

## Project Structure

```text
AIStudyRoom/
|-- android/                          # Native Android project
|   |-- app/src/main/
|       |-- java/com/aistudyroom/
|       |   |-- AiIntentModule.kt        # ChatGPT/Gemini ACTION_SEND & package checks
|       |   |-- AiIntentPackage.kt       # ReactPackage registration
|       |   |-- MainActivity.kt          # ACTION_SEND share & deep-link receiver
|       |   |-- MainApplication.kt
|       |   |-- MobileRoomServerModule.kt# On-device HTTP/WS server + cloudflared runner
|       |-- jniLibs/                     # Termux GOOS=android libcloudflared.so (arm64/x86_64)
|       |-- res/mipmap-*/                # Launcher icons generated from app_logo.png
|-- releases/
|   |-- AIStudyRoom-debug.apk            # Standalone debug APK
|-- src/
|   |-- assets/                       # app_logo.png
|   |-- components/                   # Theme-aware custom UI components
|   |-- navigation/                   # Stack navigator & route types (16 screens)
|   |-- screens/                      # All 16 application screens
|   |-- services/
|   |   |-- aiBridge.ts               # Native Intent, Sharesheet & Clipboard bridge
|   |   |-- aiPrompts.ts              # Prompt builders, JSON validators & exporters
|   |   |-- api.ts                    # Cloudflare REST client + Local Dev routing
|   |   |-- localDevEngine.ts         # Offline single-device simulation engine
|   |   |-- wsClient.ts               # Reconnecting WebSocket client
|   |-- store/useAppStore.ts          # Zustand store with AsyncStorage persistence
|   |-- theme/theme.ts                # Light & Dark theme definitions
|   |-- types/index.ts                # Shared TypeScript interfaces
|-- cloudflare/
|   |-- migrations/0001_initial.sql   # D1 SQLite schema
|   |-- src/
|   |   |-- ai/officialAi.ts          # Mode 2 OpenAI Responses & Gemini Developer APIs
|   |   |-- auth/crypto.ts            # PBKDF2 passkeys & HMAC-SHA256 tokens
|   |   |-- database/d1.ts            # D1 persistence helpers
|   |   |-- rooms/RoomDurableObject.ts# Live room state, WebSockets & timer alarms
|   |   |-- rooms/leaderboard.ts      # Ranking & weak-topic calculator
|   |   |-- validation/schemas.ts     # Strict request & AI JSON validation
|   |   |-- tests/backend.test.ts     # Vitest unit tests
|   |-- wrangler.toml
|-- __tests__/                        # Jest unit tests
|-- docs/screenshots/                 # Emulator screenshots
```

---

## Getting Started

### 1. Mobile App Setup & Tests

```bash
cd AIStudyRoom
npm install
npx tsc --noEmit
npm test
npm run lint
```

### 2. Cloudflare Backend (Local & Production)

**Local Development:**
```bash
cd cloudflare
npm install
npm run typecheck
npm test
npm run db:migrate:local
npm run dev
```
In the Android app's **Settings** screen, set **Backend Mode** to **Cloudflare Live** and use `http://10.0.2.2:8787` when running on the Android Emulator. For offline single-device testing without a server, keep **Local Dev Mode** selected.

**Production Deployment:**
```bash
npx wrangler login
npx wrangler d1 create ai-study-room-db
# Update database_id in cloudflare/wrangler.toml
npx wrangler secret put TOKEN_SECRET
# Optional for Mode 2 (Official AI API):
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put GEMINI_API_KEY

npm run db:migrate:remote
npm run deploy
```

### 3. Building the Android APK

The debug build is configured with `debuggableVariants = []` in `android/app/build.gradle`, so `index.android.bundle` and all assets are bundled directly into `app-debug.apk` (runs standalone without Metro).

**Debug APK:**
```bash
cd android
./gradlew assembleDebug   # Windows: gradlew.bat assembleDebug
```
Output: `android/app/build/outputs/apk/debug/app-debug.apk`

**Release APK (Requires Signing Keystore):**
1. Generate a release keystore with `keytool` and configure `signingConfigs.release` in `android/app/build.gradle` via `gradle.properties` or environment variables.
2. Run:
   ```bash
   cd android
   ./gradlew assembleRelease
   ```
