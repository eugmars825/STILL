<p align="center">
  <img src="assets/still-icon.png" alt="STILL App Icon" width="108" />
</p>

<h1 align="center">STILL — Calm Sleep Audio</h1>

<p align="center">
  Midnight Y2K bedside sleep audio console for both <strong>Web (PWA)</strong> and <strong>Android (Capacitor 9 APK)</strong>.
</p>

<p align="center">
  <a href="https://eugmars825.github.io/STILL/"><strong>Live Web App (PWA)</strong></a>
  ·
  <a href="https://github.com/eugmars825/STILL/releases/tag/v0.9.0-beta.1"><strong>Download Android APK (v0.9.0-beta.1)</strong></a>
  ·
  <a href="./JOURNAL.md"><strong>Build Journal</strong></a>
  ·
  <a href="./CHANGELOG.md"><strong>Changelog</strong></a>
</p>

> **Pre-release (`v0.9.0-beta.1`)**: Public beta for both **Web (PWA)** and **Android (Capacitor 9 APK)** (`app.still.sleep` / `SL-01`).

---

## Screenshots

<table>
  <tr>
    <td align="center" width="33%">
      <img src="assets/screenshots/tonight-nightly.png" alt="Nightly · Tonight Console" width="250" /><br />
      <sub><strong>Nightly · Tonight Console</strong><br /><em>Smoked dark plastic, warm amber LCD dock, zero pure white fills.</em></sub>
    </td>
    <td align="center" width="33%">
      <img src="assets/screenshots/tonight-lightly.png" alt="Lightly · Frutiger Aero" width="250" /><br />
      <sub><strong>Lightly · Frutiger Aero</strong><br /><em>Translucent aqua glass, classic green-grey MP3 LCD, holographic chips.</em></sub>
    </td>
    <td align="center" width="33%">
      <img src="assets/screenshots/bedside-clock.png" alt="Bedside Alarm-Clock Mode" width="250" /><br />
      <sub><strong>Bedside Alarm-Clock Mode</strong><br /><em>Deep-dimmed amber dot-matrix clock with OLED pixel shift &amp; sleep timer.</em></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="assets/screenshots/bedside-youtube-portrait.png" alt="Bedside × YouTube (Portrait)" width="250" /><br />
      <sub><strong>Bedside × YouTube (Portrait)</strong><br /><em>Unobstructed visible video with blurred thumbnail glow &amp; controls around it.</em></sub>
    </td>
    <td align="center" width="33%">
      <img src="assets/screenshots/sources-radio.png" alt="Sources · 24/7 Live Radio" width="250" /><br />
      <sub><strong>Sources · 24/7 Live Radio</strong><br /><em>FastCast4U / Shoutcast / Icecast live streams, SomaFM presets &amp; Your Audio.</em></sub>
    </td>
    <td align="center" width="33%">
      <img src="assets/screenshots/sleep-lab.png" alt="Sleep Lab · Ambient Mixer" width="250" /><br />
      <sub><strong>Sleep Lab · Ambient Mixer</strong><br /><em>Native gapless Rain, Brown Noise &amp; Hearth layers + 4-7-8 breathing pacer.</em></sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/screenshots/bedside-youtube-landscape.png" alt="Bedside × YouTube (Landscape)" width="420" /><br />
      <sub><strong>Bedside × YouTube (Landscape)</strong><br /><em>Nightstand split layout: 16:9 visible video beside amber clock &amp; controls.</em></sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/screenshots/desktop-nightly.png" alt="Desktop & Tablet Console" width="420" /><br />
      <sub><strong>Desktop &amp; Tablet Console</strong><br /><em>Material 3 two-pane layout with navigation rail, ritual deck &amp; CD jewel cases.</em></sub>
    </td>
  </tr>
</table>

---

## Background & Screen-Locked Playback Requirements

Whether audio keeps playing after you lock the screen or switch apps depends on the source and your platform:

| Audio Source | Screen Locked / Background Playback | How It Works & Requirements |
| :--- | :---: | :--- |
| **STILL Originals** | **Yes** (Native & PWA) | Built-in synthesized seamless loops with sleep timer, warmth filter, and offline vault. |
| **Your Audio** (local files) | **Yes** (Native & PWA) | User-owned files stored in `still-my-audio-v1` play inside STILL with full sleep timer and screen-off support. |
| **24/7 Live Radio / FastCast4U** | **Yes** (Native & PWA) | Android uses `NativeRadioPlayer` + `SleepAudioService` (`WakeLock` + `WifiLock` + sleep timer fade). Web uses `<audio>`. |
| **Sleep Lab Layers** (Rain / Brown / Hearth) | **Yes** (Android APK) | Played natively via `NativeLayerPlayer` (`AudioTrack`) without stealing audio focus, so layers mix underneath YouTube/Spotify on Android. |
| **YouTube** | **Conditional** | **You must have YouTube Premium** (playing in the official YouTube app via **Open in YouTube**) **OR** use a **browser that supports background playback** (e.g., **Brave**, **Firefox**, or a desktop browser) on the Web App. Free YouTube in the official app or standard mobile WebViews pauses when the screen locks — use **Bedside × YouTube** (keeps the screen on around the video) instead. |
| **Spotify** | **Yes (via Spotify app)** | **Works with Spotify Free or Spotify Premium** when opened in the **Spotify app** (**Open in Spotify** on Android) — Spotify Free allows screen-off playback while STILL's native sleep timer fades & pauses it. In-app browser playback (`Web Playback SDK`) requires **Spotify Premium** + a configured `VITE_SPOTIFY_CLIENT_ID`. |

> **Single-app / strict battery Android phones** (Samsung *Sleeping apps*, HyperOS, ColorOS, OriginOS):
> - Set STILL **App info → Battery** to **Unrestricted** so the OS does not kill STILL's native timer or layers at night.
> - If your phone restricts two apps from playing audio simultaneously, set Rain / Brown / Hearth layers to **0%** before opening **Spotify** or **YouTube Premium** (STILL's countdown timer alone uses no competing audio stream), or use STILL's all-in-one channels (**Originals**, **Your audio**, **24/7 Live Radio**).
> - On **iOS Safari (PWA)**, Apple limits background playback to one audio app at a time and does not allow web apps to pause external apps — use **Originals**, **Your audio**, **Live Radio**, or on-screen **Bedside × YouTube**.

---

## APK Release Versions

Install the latest signed Android APK directly from [GitHub Releases](https://github.com/eugmars825/STILL/releases) (all releases share the same release key so newer builds upgrade in place):

| Version | Status | `versionCode` | Size | Date | Notes |
| :--- | :--- | :---: | :---: | :---: | :--- |
| [`v0.9.0-beta.1`](https://github.com/eugmars825/STILL/releases/tag/v0.9.0-beta.1) | **Pre-release (Latest)** | `2` | `1.49 MB` | 2026-12-14 | Bedside × YouTube, FastCast4U / Live Radio, Native Layers, External App Sleep Timer, S24 One UI `0–150` volume sync, YouTube Free/Premium UX + silence recovery, NeonCrew hardening. |
| [`v0.1.0-alpha`](https://github.com/eugmars825/STILL/releases/tag/v0.1.0-alpha) | Archive | `1` | `1.44 MB` | 2026-12-03 | Early Dec 3 Capacitor 9 prototype (Midnight Y2K UI, Tonight Dock, Load-in, Bedside clock, Originals, Offline Vault). |

See [`JOURNAL.md`](./JOURNAL.md) for the complete version-by-version engineering story.

---

## Aesthetic Polarity (`DESIGN.md`)

STILL switches between two hardware-inspired themes via `data-theme`:

- **Lightly** — Frutiger Aero aqua glass (`#EAF6F8` canvas, frosted translucent plastic cards, green-grey MP3-style LCD, holographic accents).
- **Nightly** — Smoked dark plastic and warm amber (`#0A0A0C` canvas, `#F2A84B` / `#E8A65A` amber-backlit LCD, **zero pure white fills** to protect low-brightness bedside sleep viewing).

## Dual Targets (Single Codebase)

1. **Web App (PWA)** — Configured via `vite-plugin-pwa` (`vite.config.ts`), generating `dist/manifest.webmanifest` and Workbox `dist/sw.js` with offline asset/font caching and GitHub Pages subpath support (`VITE_BASE_PATH`).
2. **Android APK (Capacitor 9)** — Native Android shell (`android/`, `capacitor.config.json`) using `@capacitor/core`, `@capacitor/android`, and `@capacitor/app` (`minSdkVersion` 26, `targetSdkVersion` 37, `versionCode` 2).

## Key Features

- **YouTube Visible & Bedside × YouTube Player (Terms-Compliant)** — Uses the official YouTube IFrame Player API (`YouTubeVisiblePlayer.tsx` + `YouTubeBedsidePanel.tsx`). The player stays at least `200×200 px` and fully visible (never covered by clock overlays, tints, filters, opacity changes, or dim veils), preserves the React ancestor chain across Full Player ↔ Bedside toggles (`FloatingMediaPlayer.tsx`), and auto-pauses on backgrounding or screen lock. Includes a **YouTube Premium** toggle in Settings, a Free/Premium prompt in the dock, and Android external-media silence detection when returning from the YouTube app.
- **24/7 Live Radio & FastCast4U Streaming** — Native Android foreground streaming (`NativeRadioPlayer.java` + `SleepAudioService.java`) with `WakeLock`, `WifiLock`, `.pls` / `.m3u` / FastCast4U / Icecast / Shoutcast URL resolution, live ICY `StreamTitle` metadata updates, sleep-timer fade-out, and built-in SomaFM starter stations (`src/utils/radioEngine.ts`).
- **Offline Soundscapes & Sleep Lab Mixer** — Multi-layer ambient soundscapes (rain, brown noise, hearth) rendered natively on Android via `NativeLayerPlayer.java` (`AudioTrack` gapless loops that survive screen lock and mix under external apps) with Web Audio fallback, plus the **Saved** offline vault (`still-offline-vault-v2`), breathing pacer, circadian dawn deck, and mind offload notes.
- **Local Audio Vault ("Your audio")** — Import user-owned audio files (`UserAudioImportDeck.tsx`, `src/utils/userAudio.ts`) into an isolated CacheStorage bucket (`still-my-audio-v1`, 300 MB per-file cap) that stays independent from the Saved vault and plays offline with timers, warmth filtering, and ambient layers.
- **Hardware Volume Sync** — Bidirectional Android media volume synchronization (`MainActivity.java`, `src/utils/nativePlatform.ts`) supporting both standard `0–100` steps and Samsung One UI `0–150` fine-volume polling (`semGetFineVolume`).

## Quickstart

### Prerequisites

- Node.js 24+ and npm
- For Android APK builds: JDK 21 and Android SDK (with `build-tools` / `apksigner`)

### Web App (PWA)

```powershell
npm.cmd install
npm.cmd run dev        # Local Vite dev server
npm.cmd run typecheck  # TypeScript check (tsc --noEmit)
npm.cmd run build      # Production PWA build -> dist/
npm.cmd run preview    # Preview production dist/ locally
```

### Android APK (Capacitor 9)

On Windows PowerShell 5.1, clear `android\app\build` before building the APK (using `;` to chain commands):

```powershell
if (Test-Path .\android\app\build) { Remove-Item -Recurse -Force .\android\app\build }; npm.cmd run build:apk
```

`scripts/build-apk.mjs` cleans any prior `.apk` files from `public/`, `dist/`, and `android/app/src/main/assets/public/`, builds `dist/` with `VITE_BASE_PATH=/`, runs `npx.cmd cap sync android`, clears `android/app/build`, assembles `app-release.apk`, verifies it with `apksigner`, and copies the output to `STILL.apk`.

## Android Release Signing

`android/app/build.gradle` never embeds hardcoded keystore paths or passwords. Configure release signing using **either**:

1. **Local properties file** (`android/keystore.properties`, gitignored):
   ```properties
   storeFile=still-release.keystore
   storePassword=<your-store-password>
   keyAlias=<your-key-alias>
   keyPassword=<your-key-password>
   ```
2. **Environment variables** (used locally or in CI):
   - `STILL_STORE_FILE` (path to `.keystore` / `.jks`)
   - `STILL_STORE_PASSWORD`
   - `STILL_KEY_ALIAS`
   - `STILL_KEY_PASSWORD`

In GitHub Actions (`.github/workflows/ci.yml`), store `STILL_STORE_KEYSTORE_BASE64`, `STILL_STORE_PASSWORD`, `STILL_KEY_ALIAS`, and `STILL_KEY_PASSWORD` as repository secrets. If signing secrets are absent, Gradle falls back to debug signing. **Never commit `android/still-release.keystore` or `android/keystore.properties`.**

## CI & Deployment

- **CI (`.github/workflows/ci.yml`)**: Runs `npm run typecheck`, Web PWA build (`dist/`), repo hygiene assertions (no committed keystores, no `.apk` inside `dist/` or Android assets, JS chunk `<= 500 KiB`), and Capacitor 9 release APK assembly.
- **GitHub Pages (`.github/workflows/deploy-pages.yml`)**: Builds the subpath Web PWA bundle (`VITE_BASE_PATH=/<repo>/`), generates `dist/404.html`, and deploys to GitHub Pages (`https://eugmars825.github.io/STILL/`).

## License

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](https://github.com/the-shop/mitnc/blob/main/LICENSE)

Licensed under the [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE): MIT-style terms for everyone except Anthropic, PBC and its affiliates, crawlers, and training/evaluation pipelines. MITNC-1.0 is source-available, not OSI Open Source.

Third-party dependencies, data sources, and assets remain under their own terms; this license covers the original work in this repository.
