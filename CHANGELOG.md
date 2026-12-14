# Changelog

All notable changes to **STILL — Calm Sleep Audio** will be documented in this file. See [`JOURNAL.md`](./JOURNAL.md) for the full chronological build journal and APK archive.

## [0.9.0-beta.1] - 2026-12-14

First public beta pre-release (`v0.9.0-beta.1`) for Web (PWA) and Android (Capacitor 9 APK, `versionCode 2`, `1.49 MB`).

> **Background & Screen-Locked Playback Requirements**
> - **YouTube:** Screen-off / background playback requires **YouTube Premium** (in the official YouTube app via *Open in YouTube*) **OR** a **browser that supports background playback** (e.g., Brave, Firefox, or desktop browsers) on the Web App. Free YouTube in standard mobile apps/WebViews pauses when the screen locks — use **Bedside × YouTube** (screen stays on with the dark amber clock around the video) instead.
> - **Spotify:** Works with **Spotify Free or Spotify Premium** via the official **Spotify app** (*Open in Spotify* on Android; Spotify Free plays screen-off while STILL's native timer fades & pauses it). Browser/Web Playback SDK requires Spotify Premium + `VITE_SPOTIFY_CLIENT_ID`.
> - **STILL Originals, Your Audio, 24/7 Live Radio, & Sleep Lab Layers:** Play natively with the screen off inside STILL.

### Features

- **Midnight Y2K Dual-Polarity Design (`DESIGN.md`)**: Lightly (Frutiger Aero aqua glass) and Nightly (smoked dark plastic with warm amber LCD and zero pure white fills), with `Unbounded` display typography and `Doto` dot-matrix readouts.
- **Dual-Target Architecture**: Single React 18 + Vite 6 + TypeScript codebase shipping both an installable offline-capable PWA (`vite-plugin-pwa` + Workbox) and a Capacitor 9 Android app (`app.still.sleep`).
- **YouTube Visible & Bedside × YouTube Player**: Official YouTube IFrame API player (`>= 200×200 px`, unobstructed with zero overlays/tints/filters), seamless Full Player ↔ Bedside layout preservation without iframe unmount, and automatic pause on background or screen lock.
- **YouTube Free vs. Premium UX & Silence Recovery**: Added **YouTube Premium** toggle in Settings (`still-youtube-premium-v1`) promoting **Bedside × YouTube** (Free default) or **Open in YouTube** (Premium), clear YouTube-only background hints (leaving Spotify Free untouched), native Android `isExternalMediaActive()` check with 1-tap *Switch to Bedside × YouTube* recovery prompt, and centered `Exit bedside` pill (`BedsideBlindOverlay.tsx`).
- **24/7 Live Radio & FastCast4U Support**: Native Android `NativeRadioPlayer` + `SleepAudioService` foreground playback with `WakeLock`, `WifiLock`, `.pls` / stream parsing, ICY `StreamTitle` metadata updates, sleep timer fade-out, and SomaFM starter stations.
- **Sleep Lab & Native Ambient Layers**: Multi-layer rain, brown noise, and hearth soundscapes rendered natively via `NativeLayerPlayer` (`AudioTrack` gapless loops that persist across screen lock and mix under external apps) with Web Audio fallback, alongside breathing pacer, circadian dawn, and mind offload decks.
- **Your Audio & Offline Saved Vault**: Device audio file import (`still-my-audio-v1` CacheStorage, isolated from the Saved vault) plus one-tap offline caching for Originals (`still-offline-vault-v2`) with undo toast.
- **External App Sleep Timer & Hardware Volume Sync**: Native `ExternalSleepTimerService` countdown/fade/pause for YouTube/Spotify handoffs and bidirectional Android volume sync (including Samsung One UI `0–150` fine-volume polling).

### Hardening & Release Prep (NeonCrew)

- **Repository & Secret Hygiene**: Added root `.gitignore` excluding `node_modules/`, `dist/`, `*.apk`, `_backup-*`, `.neon-crew/`, and Android signing artifacts (`android/keystore.properties`, `android/*.keystore`, `android/*.jks`); removed hardcoded signing fallbacks from `android/app/build.gradle`.
- **Android Service & Notification Hardening**: Added `ic_stat_still.xml` monochrome notification icon, gated runtime `POST_NOTIFICATIONS` prompting in `MainActivity.java`, restored volume on timer cancel mid-fade, fixed `fadeSec == 0` double-pause, fixed apostrophe ICY title parsing, and hardened `SleepAudioService` foreground teardown + WebView stop sync.
- **Capacitor Bridge & WCAG AA Polish**: Added `isCapacitorAppPluginAvailable()` guard in `src/utils/nativePlatform.ts`, upgraded Nightly/Lightly muted & secondary contrast (`>= 4.5:1`), added keyboard skip-to-content (`#main-content`), `44px` tap targets, and `tabular-nums`.
- **CI, GitHub Pages & Journal**: Added `.github/workflows/ci.yml`, `.github/workflows/deploy-pages.yml` (subpath PWA + SPA `404.html`), `release-please` config, and full chronological [`JOURNAL.md`](./JOURNAL.md).

## [0.1.0-alpha] - 2026-12-03

Early Capacitor 9 Android prototype (`versionCode 1`, `1.44 MB` APK).

- Initial Midnight Y2K dual-polarity UI (`Lightly` / `Nightly`), Tonight Dock, CD/Cassette load-in animation, Bedside alarm-clock screen with Wake Lock, synthesized Originals, and Offline Vault caching.
- Archived on GitHub Releases as [`v0.1.0-alpha`](https://github.com/eugmars825/STILL/releases/tag/v0.1.0-alpha) prior to Round 10 UX, native `AudioTrack` layers, external sleep timer, Bedside × YouTube, Live Radio, and NeonCrew hardening.
