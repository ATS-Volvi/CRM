# Google Play Console Submission Checklist — Nexus Inspect

## 1. App Identity
- **App Name**: `Nexus Inspect`
- **Package ID**: `com.nexus.fieldinspector`
- **Version**: `1.0.1` (`versionCode 2`)
- **Signed Release Bundle (`.aab`)**: `frontend/android/app/build/outputs/bundle/release/app-release.aab`
- **Phone Test APK**: `frontend/android/app/build/outputs/apk/debug/app-debug.apk`
- **Privacy Policy URL**: `https://crm-k8g4.onrender.com/privacy`

## 2. Store Listing Text
- **Short description (max 80 chars)**:
  `Field site feasibility surveys, live GPS route dispatch, and offline SLA audits.`
- **Full description**:
  `Nexus Inspect equips industrial and waste-management field teams with live route dispatch, gate GPS coordinate capture, offline-capable photographic evidence queues, and three-stage feasibility survey submission connected directly to Nexus CRM.`
  `\n\nKey Capabilities:\n• Interactive Dispatch Map with OSRM driving routes and one-tap turn-by-turn navigation\n• Duties Queue with search, SLA deadlines, route optimization, and scheduling\n• Survey Cockpit for gate GPS coordinates, mobilization corridors, disposal facility haulage distances, and evidence photos\n• Offline-first photo queue that syncs automatically when connectivity returns`

## 3. Store Graphics (`docs/play-store/`)
- **App icon (512 × 512 PNG)**: `docs/play-store/icon-512x512.png`
- **Feature graphic (1024 × 500 PNG)**: `docs/play-store/feature-graphic-1024x500.png`
- **Phone screenshots**:
  - `docs/play-store/screenshot-1-globe.png`
  - `docs/play-store/screenshot-2-map.png`
  - `docs/play-store/screenshot-4-cockpit.png`
  - `docs/play-store/screenshot-5-privacy.png`

## 4. Google Play Data Safety Answers
- **Collects or shares user data?**: **Yes** (collected, **not** sold or shared with advertisers).
- **Encrypted in transit?**: **Yes** (TLS / HTTPS).
- **Data deletion request available?**: **Yes** (`support@volvitech.com`, listed on `/privacy`).
- **Data types declared**:
  - **Personal info**: Name, Email address (account login & inspector audit attribution).
  - **Location**: Approximate location & Precise location (used for Dispatch Map routes & site gate GPS capture — **App functionality**).
  - **Photos and videos**: Photos (captured on site as survey inspection evidence — **App functionality**).

## 5. Upload Key Backup (Do NOT Commit to Git)
Keep a secure copy of both gitignored signing files in your password manager / encrypted drive:
- `frontend/android/nexus-upload.keystore`
- `frontend/android/keystore.properties`
