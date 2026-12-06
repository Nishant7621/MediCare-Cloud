# Task 08 — Expo Mobile Offline-First SQLite Sync & Android APK Build

## Date
December 6, 2026

## 1. Offline-First Architecture (`expo-sqlite` + `@react-native-community/netinfo`)
1. **Local SQLite Read Cache (`appointments_cache`, `slots_cache`):**
   - Online reads cache API responses locally so Patients and Doctors can browse appointments and doctor slots with zero network signal.
2. **Write-Ahead Offline Mutation Queue (`sync_queue`):**
   - Slot bookings and status updates made offline write optimistically to SQLite and insert a replayable mutation entry (`BOOK_APPOINTMENT`, `UPDATE_STATUS`) into `sync_queue`.
   - `useOfflineSync` subscribes to `NetInfo` connectivity events and invokes `flushSyncQueue()` automatically once the device reconnects.
3. **Standalone Android APK Packaging (`eas.json`):**
   - Configured `"buildType": "apk"` under `preview` and `production` in `frontend-mobile/eas.json` so users can install a standalone `.apk` directly without needing an AAB Play Store upload.

## 2. APK Generation Paths & Install Commands
- **Cloud APK Build (No local Android SDK required):**
  - Run `cd frontend-mobile && npx eas-cli login && npm run build:apk` -> downloads standalone `medicare-cloud.apk` directly from Expo EAS.
- **Local Gradle APK Build (When Android SDK + JDK 17 are present):**
  - Run `cd frontend-mobile && npx expo prebuild --platform android && cd android && ./gradlew assembleRelease`
  - Output APK path: `frontend-mobile/android/app/build/outputs/apk/release/app-release.apk`
- **Device / Emulator Install:**
  - USB/Emulator: `adb install -r <path-to-apk>` or copy `.apk` to phone and enable **Install unknown apps**.

## 3. Interview / Viva Q&A
- **Q: How does your mobile client avoid losing bookings made while a patient has no signal?**
  - **A:** Mutations fall back to `sync_queue` in `expo-sqlite` while updating `appointments_cache` optimistically with `isOfflinePending: true`, then `NetInfo` auto-flushes queued requests sequentially on reconnect.
