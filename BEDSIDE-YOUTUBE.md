# Bedside × YouTube — build spec (8 Dec 2026)

Design (approved by Eugene): STILL design canvas, boards "Bedside × YouTube — portrait (demo)" and
"— landscape (demo)": https://claude.ai/artifact/HQGZaukPz7nGqPnfD2HjWG

## What to build
When a YouTube track plays **inside STILL** (YouTubeVisiblePlayer in the Full Player), offer a
bedside-style layout that merges the dim clock screen with the video:

- **Portrait:** video full width at the top (16:9, rounded 16px). Below it: amber LCD clock
  (same style as BedsideBlindOverlay), title + channel, `TIMER mm:ss LEFT`, then volume,
  timer chips (15/30/60/OFF), Pause + Exit bedside.
- **Landscape (isShort):** video on the left (~60% width, 16:9), bedside column on the right
  (clock, title, timer, volume, chips, Pause/Exit).
- **Ambient glow:** behind everything, a blurred, darkened copy of the video thumbnail
  (`https://i.ytimg.com/vi/<id>/hqdefault.jpg`, `filter: blur(48px) brightness(.35)`) fading to
  #050407. Like YouTube's ambient mode.
- Small line under the video: "Video stays visible · pauses if you lock the screen" + "Open in YouTube ↗".
- Entry: a "Bedside" button in the YouTube Full Player (and auto-enter after the existing
  auto-blind idle timeout when a YouTube track is playing). Exit returns to the Full Player.

## Hard rules (YouTube API / Developer Policies)
- **Never put anything on top of the player** (no clock overlay, no tint/filter/red night mode,
  no opacity change). The bedside UI goes **around** the video, not over it.
- Player stays ≥ 200×200 px and fully visible; keep the existing pause on background / screen lock.
- The ambient glow is the thumbnail image, not the player.

## Also in this build (already in code, just needs the APK)
- Built-in YouTube picks incl. Osaka (`src/data/featuredYouTube.ts`), dim bedside on return
  from the YouTube/Spotify app (App.tsx `externalBedsideLabel`, BedsideBlindOverlay `externalSession`),
  native layers (NativeLayerPlayer.java). See HANDOFF-CLAUDE.md and ROUND-10-DONE.md.

## Building the APK
Build from the repository root: `npm.cmd run build:apk` (or double-click `build-apk.cmd`). Output: `STILL.apk` in the repository root.
