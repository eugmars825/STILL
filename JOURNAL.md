# STILL — Full Build Journal (`v0.1.0-alpha` → `v0.9.0-beta.1`)

Chronological engineering log of **STILL — Calm Sleep Audio** (`app.still.sleep` / `SL-01`), from the first Midnight Y2K visual specs and Android prototype through the `v0.9.0-beta.1` public beta.

---

## Background & Screen-Locked Playback Requirements

> **Important before using YouTube or Spotify at bedtime:**
>
> - **YouTube (background / screen locked):** You **must** have **YouTube Premium** (playing in the official YouTube app via **Open in YouTube**) **OR** use a **browser that supports background playback** (such as **Brave**, **Firefox** with background media support, or a desktop browser) on the [Live Web App](https://eugmars825.github.io/STILL/). Free YouTube inside the official YouTube app or standard mobile WebViews pauses when the screen locks — use **Bedside × YouTube** (keeps the screen on with the dark amber clock around the video) instead.
> - **Spotify (background / screen locked):** Works with **Spotify Free or Spotify Premium** when handing off to the official **Spotify app** (**Open in Spotify** on Android) — Spotify Free allows screen-off background playback while STILL's native timer fades and pauses it. In-app Spotify playback on Web (`Web Playback SDK`) requires **Spotify Premium** + a build-time `VITE_SPOTIFY_CLIENT_ID`.
> - **STILL Originals, Your Audio, 24/7 Live Radio, & Sleep Lab Layers:** Play natively with the screen off inside STILL — no subscription required.

---

## APK Release Archive

| Version | Tag | Android `versionCode` | APK Size | Date | Notes | Download |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| **`v0.9.0-beta.1`** *(Latest)* | [`v0.9.0-beta.1`](https://github.com/eugmars825/STILL/releases/tag/v0.9.0-beta.1) | `2` | `1.49 MB` | 2026-12-14 | Dual-target PWA + Android APK, Bedside × YouTube, Native Radio & FastCast4U, Native `AudioTrack` Layers, External App Sleep Timer, S24 One UI `0–150` volume sync, YouTube Free/Premium UX + NeonCrew audit fixes. | [STILL-v0.9.0-beta.1.apk](https://github.com/eugmars825/STILL/releases/download/v0.9.0-beta.1/STILL-v0.9.0-beta.1.apk) |
| **`v0.1.0-alpha`** *(Archive)* | [`v0.1.0-alpha`](https://github.com/eugmars825/STILL/releases/tag/v0.1.0-alpha) | `1` | `1.44 MB` | 2026-12-03 | Early Capacitor 9 Android prototype (`app-release` signed APK). Core Midnight Y2K UI, Tonight Dock, CD/Cassette load-in, Bedside clock, Originals, and Offline Vault. Predates native layers, external app timer, Bedside × YouTube, and Live Radio. | [STILL-v0.1.0-alpha.apk](https://github.com/eugmars825/STILL/releases/download/v0.1.0-alpha/STILL-v0.1.0-alpha.apk) |

---

## Chronological Engineering Log

### Phase 1 — Midnight Y2K Dual Polarity & Material 3 Layout Specs
*Specs: [`DESIGN.md`](./DESIGN.md), [`RESPONSIVE.md`](./RESPONSIVE.md), [`LARGE-SCREEN-FIXES.md`](./LARGE-SCREEN-FIXES.md)*

- Designed two hardware-inspired themes on one codebase:
  - **Lightly** — Frutiger Aero aqua glass (`#EAF6F8` canvas, translucent frosted plastic, green-grey MP3-style LCD, holographic accents).
  - **Nightly** — Smoked dark plastic (`#0A0A0C`) and warm amber LCD (`#F2A84B` / `#E8A65A`), designed with **zero pure white fills** for low-brightness bedside sleep viewing.
- Adopted Material 3 window size classes (`Compact < 600px`, `Medium 600–839px`, `Expanded 840–1199px`, `Large 1200–1599px`, `Extra-large >= 1600px`, plus `short` landscape height `< 480px`).
- Resolved large-screen Bedside Alarm-Clock typography (`clamp(88px, 22vh, 280px)` capped at `24vw` on narrow phones) and multi-column Tonight channel grids.

### Phase 2 — Phone Tonight Dock & CD / Cassette Load-In Ritual
*Specs: [`TONIGHT-DOCK.md`](./TONIGHT-DOCK.md), [`ANIMATION.md`](./ANIMATION.md), [`NEXT-FIXES.md`](./NEXT-FIXES.md)*

- Replaced duplicate stacked player chrome on phones (`< 840px`) with a channels-first list and a single bottom **TonightDock** (`ready` and `playing` states with scroll-under fade veil).
- Implemented the **CD & Cassette Load-in Animation** (`1.6s` portrait / `2.2s` wide, audio starting cleanly during load-in) and fixed the infinite-restart timer dependency bug in `LoadInOverlay.tsx` so each start plays cleanly once.
- Added `inert` isolation in `App.tsx` whenever the Full Player opens so keyboard and screen-reader focus stays trapped cleanly inside the active sheet.

### Phase 3 — Early Android Capacitor 9 Prototype (`v0.1.0-alpha`, Dec 3, 2026)
- Wrapped the Vite/React/PWA build in **Capacitor 9** (`app.still.sleep`, `minSdkVersion 26`, `targetSdkVersion 37`).
- Built and signed the initial `1.44 MB` release APK (`versionCode 1`, `versionName "1.0.0"`), verifying offline Originals synthesis (`buildSeamlessWavBlob`), Saved vault caching (`still-offline-vault-v2`), and Bedside Wake Lock.

### Phase 4 — Round 10 UX, "Your Audio" Vault & Samsung S24 Ultra Volume Sync
*Docs: [`ROUND-10-DONE.md`](./ROUND-10-DONE.md)*

- **Local Audio Import ("Your audio"):** Added device file import (`UserAudioImportDeck.tsx`, `userAudio.ts`) backed by its own isolated `CacheStorage` bucket (`still-my-audio-v1`, 300 MB per-file cap) so *Clear saved* never deletes user-owned files.
- **Policy Cleanup:** Removed the legacy hidden 1%-opacity YouTube WebView (`NativeYouTubePlayer.java`) to comply with YouTube Developer Terms, keeping bookmarks safe and policy-compliant.
- **Samsung S24 Ultra (One UI / Android 17) Volume Sync:** Diagnosed via live diagnostics why hardware volume keys and Samsung's `0–150` panel diverged from standard Android's `0–15` stream index (`VOLUME_CHANGED` broadcasts weren't delivered cleanly and `Settings.System` snapped to 15 coarse steps). Wired reflection on `semGetFineVolume` / `semSetFineVolume` with `250 ms` resumed polling and `formatVolumeForDisplay()` so STILL mirrors Samsung's `0–150` readout while staying `0–100` on web and other devices.
- **Spotify Safety Guard:** Prevented Spotify crashes by gating Android Spotify paths cleanly (`getSpotifyPlaybackMode()`) with clear *Open in Spotify* handoff vs. Web Playback SDK mode.

### Phase 5 — External App Sleep Timer & Native `AudioTrack` Ambient Layers
*Docs: [`HANDOFF-CLAUDE.md`](./HANDOFF-CLAUDE.md)*

- **`ExternalSleepTimerService.java`:** Native Android `mediaPlayback` foreground service with countdown notification + **Cancel** action that counts down while YouTube or Spotify plays in the background, fades system media volume smoothly over `30 s`, sends standard `AUDIOFOCUS_GAIN` + `KEYCODE_MEDIA_PAUSE`, and restores original volume afterward.
- **`NativeLayerPlayer.java`:** Solved WebView audio suspension when the phone locks by rendering Rain, Brown noise, and Hearth loops to PCM16 and playing them via native gapless `AudioTrack` loops **without taking audio focus**, allowing ambient layers to mix underneath Spotify or YouTube Premium.
- **`ExternalTimerRow.tsx` & Dim Return Screen:** Turning back from YouTube or Spotify opens STILL's dim `BedsideBlindOverlay` showing the remaining external timer countdown.

### Phase 6 — Curated YouTube Picks & Terms-Compliant **Bedside × YouTube**
*Docs: [`BEDSIDE-YOUTUBE.md`](./BEDSIDE-YOUTUBE.md)*

- Added curated YouTube picks (`featuredYouTube.ts` + `FeaturedYouTubeSection.tsx`) with 6-hour `oembed` liveness checks (`useFeaturedYouTube.ts`) so dead streams auto-hide.
- Embedded the official YouTube IFrame API player inside STILL (`YouTubeVisiblePlayer.tsx`) and created **Bedside × YouTube** (`YouTubeBedsidePanel.tsx`):
  - **Zero overlays over video:** The `#050407` ambient shell, blurred thumbnail glow, amber LCD clock, countdown, volume slider, and controls sit strictly *around* the video — never over it.
  - **Seamless Full Player ↔ Bedside transition:** Preserved the exact React ancestor chain in `FloatingMediaPlayer.tsx` so toggling Bedside mode never unmounts or reloads the YouTube iframe.
  - **Auto-pause on hide/lock:** Pauses playback on `visibilitychange` / `appStateChange` with an explanatory policy banner.

### Phase 7 — FastCast4U & 24/7 Live Internet Radio Streaming
- Built `NativeRadioPlayer.java` + `SleepAudioService.java` Stop notification integration so **FastCast4U** HTTPS/HTTP streams, Shoutcast/Icecast URLs, `.pls`/`.m3u` playlists, and `.m3u8` streams play natively with screen lock, `WakeLock`, `WifiLock`, exponential reconnect retries, sleep-timer fade-out, and live ICY `StreamTitle` updates.
- Added **Live Radio** source tab (`radioEngine.ts`, `UrlImportDeck.tsx`, `SourcesPage.tsx`) with FastCast4U HTTP port-443 guidance, 3 one-tap SomaFM starter presets, `LIVE` jewel-case badges, and Web `<audio>` fallback for browser/PWA users.

### Phase 8 — NeonCrew 8-Agent Audit, Hardening & CI/Pages Prep
- Executed a full 8-agent NeonCrew review (`Pico`, `Dottie`, `Kite`, `Moss`, `Fizz`, `Zeph`, `Echo`, `Inky`):
  - **Security & Git Hygiene:** Added root `.gitignore` protecting `android/keystore.properties`, `android/*.keystore`, `android/*.jks`, `.env`, local backups, and build artifacts; stripped hardcoded signing password fallbacks from `android/app/build.gradle` (now reads `keystore.properties` or `STILL_STORE_*` env vars with debug fallback when absent); removed local absolute script paths from `package.json`.
  - **Android 13–17 Hardening:** Added `POST_NOTIFICATIONS` permission + one-time API 33+ runtime prompt, monochrome `ic_stat_still.xml` status icon, `allowBackup="false"`, `fadeSec == 0` guard + cancel volume restore in `ExternalSleepTimerService`, zombie layer cleanup + JS `still-native-stop-requested` sync in `SleepAudioService`, apostrophe-safe ICY metadata regex, and `WIFI_MODE_FULL_LOW_LATENCY`.
  - **PWA, Accessibility & Bridge Safety:** Updated WCAG AA contrast tokens (`>= 4.5:1` across Lightly & Nightly), keyboard skip-to-content (`#main-content`), `44px` tap targets, `tabular-nums`, Rollup `manualChunks` (`455 KB` → `270 KB` main chunk), base-path portability (`VITE_BASE_PATH` for GitHub Pages), `isCapacitorAppPluginAvailable()` guards, CI + Pages workflows (`.github/workflows/`), and 47/47 Playwright checks.

### Phase 9 — YouTube Free vs. Premium UX, Silence Recovery & Polish (`v0.9.0-beta.1`)
- Clarified **YouTube Premium vs. Free** (and background-capable browsers) clearly in the UI without falsely flagging Spotify Free.
- Added persistent **YouTube Premium** toggle in Settings (`still-youtube-premium-v1`) that flips the primary CTA between **Bedside × YouTube** (Free default) and **Open in YouTube** (Premium).
- Added Android native silence detection (`MainActivity.isExternalMediaActive()`, inspecting `AudioManager.isMusicActive()` and `getActivePlaybackConfigurations()`) so returning from YouTube after Free YouTube auto-paused shows a 1-tap **Switch to Bedside × YouTube** card.
- Centered the solo **Exit bedside** pill on external-app bedside screens (`BedsideBlindOverlay.tsx`) with balanced horizontal pill padding (`index.css`).
