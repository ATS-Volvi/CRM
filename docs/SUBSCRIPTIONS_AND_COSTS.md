# Nexus Inspect & CRM — Subscriptions and Cost Breakdown

**Last updated:** December 29, 2026  
**Scope:** Nexus Inspect mobile app (Android & iOS) + Nexus CRM web app & backend API (`https://crm-k8g4.onrender.com`)

---

## Executive Summary

| Scenario | One-Time Cost | Recurring Cost |
|---|---|---|
| **Internal Testing (Current)** | \$0 | \$0 (free tiers) |
| **Android Production Launch** | \$25 | ~\$13–15 / month |
| **Android + iOS Production Launch** | \$25 | \$99 / year + ~\$13–15 / month |
| **Scale / Full Field Rollout (Recommended)** | \$25 | \$99 / year + ~\$15–25 / month (+ usage-based APIs if enabled) |

> **Bottom line:** Launching on Android first requires only **\$25 one-time** for Google Play and **~\$13–15/month** for always-on Render hosting. Map tiles, routing, the 3D globe, and automated APK builds currently cost **\$0**.

---

## 1. App Store Subscriptions (Required to Publish)

| Service | Cost | Billing Cycle | Required For | Why We Need It |
|---|---|---|---|---|
| **Google Play Developer Account** | **\$25** | One-time | Android launch | Required to publish **Nexus Inspect** on the Google Play Store and upload signed release bundles (`app-release.aab`). No annual renewal fee. |
| **Apple Developer Program** | **\$99** | Annual | iOS launch | Required to sign builds, distribute beta builds via TestFlight, and publish **Nexus Inspect** on the Apple App Store. *(Only needed when starting iOS.)* |

---

## 2. Production Hosting & Infrastructure (Required for Always-On Use)

| Service | Cost | Billing Cycle | Why We Need It |
|---|---|---|---|
| **Render Web Service (Starter)** | **\$7 / month** | Monthly | Keeps the CRM frontend and mobile API running 24/7 with no sleep/cold-start delays (free tier sleeps when idle, causing 30–60s delays when field inspectors open the app). |
| **Render Postgres (Basic)** | **\$6 / month** + **\$0.30 / GB** | Monthly | Persistent production database for users, inspections, leads, opportunities, and quotes. Prevents data expiration. |

---

## 3. Services Currently Free (\$0)

These components are already integrated into the app with **no API key and no subscription cost**:

| Service | Cost | Purpose in Our App |
|---|---|---|
| **GitHub + GitHub Actions** | **\$0** | Hosts source code, runs automated Android APK builds (`android-build.yml`), and distributes direct APK downloads via GitHub Releases (`v1.0.3`). |
| **Esri World Street Map** | **\$0** | Live road map tiles inside Field Inspector Map Home (no watermark, no API key required). |
| **OSRM Public Routing** | **\$0** | Calculates road-following driving routes, distances, and drive-time estimates between stops. |
| **NASA Blue Marble Texture** | **\$0** | Public-domain satellite Earth image bundled locally inside the app for the 12s globe intro and offline `<MiniGlobe />`. |
| **Capacitor (Open Source)** | **\$0** | Wraps the React mobile bundle (`dist-mobile`) into native Android and iOS apps with GPS, Camera, and back-button access. |

---

## 4. Optional / Future Upgrades

| Service | Estimated Cost | When to Enable | Why You Would Need It |
|---|---|---|---|
| **Custom Domain** (e.g., `crm.yourcompany.com`) | **~\$10–15 / year** | Before client/store launch | Replaces the default `crm-k8g4.onrender.com` URL on login screens and the Privacy Policy link required by Google Play / Apple. |
| **Cloud Object Storage (AWS S3 / Cloudflare R2)** | **~\$0–5 / month** | Before heavy field photo uploads | Stores uploaded site-inspection photos permanently outside Render's ephemeral local filesystem so photos survive deploys/restarts. |
| **Paid Maps & Routing** (Google Maps / Mapbox) | Usage-based | Only at large fleet scale | Only needed if public Esri/OSRM endpoints hit rate limits or you require live traffic ETA routing. |
| **WhatsApp / Email APIs** (Twilio / Meta / SMTP) | Usage-based | Only when campaigns/alerts are live | Required only if automated outbound WhatsApp/email messaging is actively used in production. |

---

## 5. Notes & Key Management Checklist

- **Signing Key Backup:** Keep safe copies of `frontend/android/nexus-upload.keystore` and `frontend/android/keystore.properties`. Losing these prevents publishing updates to the same Google Play app.
- **Privacy Policy URL:** Already hosted live at `https://crm-k8g4.onrender.com/privacy` (required by both Google Play Console and Apple App Store Connect).
- **Direct APK Link (Pre-Store Testing):** `https://github.com/ATS-Volvi/CRM/releases/download/v1.0.3/Nexus-Inspect-v1.0.3.apk`
