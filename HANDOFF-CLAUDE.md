# Handoff from Claude (2026-12-08 ~14:35 UTC)

Antigravity hit its Gemini quota before starting the "Sleep timer for other apps" task,
so Claude implemented it. Source edited only; APK not rebuilt by Claude (no Android SDK
in Claude's shell). Volume sync (S24 / One UI 9) is still waiting for the phone on ADB.

## Feature: Sleep timer for other apps (YouTube app / Spotify app)
When the user opens a YouTube or Spotify link in its own app and a STILL sleep timer
(15/30/60/90 min) is selected, STILL starts a native countdown. At the end it fades media
volume over 30 s, pauses the other app the standard way (AUDIOFOCUS_GAIN request + a
MEDIA_PAUSE key event), abandons focus, and restores the original volume.
Notification "STILL sleep timer — Pauses YouTube in N min" with a Cancel action.
OFF / END timers start nothing. Starting STILL's own playback cancels it.

Why native: the WebView's JS timers are suspended while STILL is in the background.

## Files
- NEW android/app/src/main/java/app/still/sleep/ExternalSleepTimerService.java
  (foreground service, type mediaPlayback; partial wake lock for timer + fade + 2 min)
- android/app/src/main/AndroidManifest.xml: registered the service
- StillNativeBridge.java: startExternalSleepTimer(min, fadeSec, label),
  cancelExternalSleepTimer(), getExternalSleepTimerRemainingSec()
- src/utils/nativePlatform.ts: bridge types; setExternalTimerPreference(),
  externalAppLabelForUrl(), start/cancel/getRemaining wrappers; openExternalLink()
  starts the timer for YouTube/Spotify URLs; setNativeAudioPlayback(true) cancels it
- src/hooks/useSleepAudio.ts: keeps the preference in sync with activeTimerMin

## Verified
- `tsc --noEmit` passes.
- Java NOT compiled yet: build on Windows:
  npm run build && npx cap sync android && cd android && gradlew.bat assembleRelease
  then apksigner verify, same release keystore (app.still.sleep upgrades in place).

## Device test (S24 Ultra)
1. Pick a 15-min timer in STILL, open a YouTube bookmark in the YouTube app
   ("Open in YouTube"), lock the screen (YouTube Premium background) or keep it on.
   Expect: notification countdown; at ~15 min volume fades, YouTube pauses, volume restored.
2. Same with "Open in Spotify".
3. Cancel from the notification: nothing pauses.

## Not done
- Dock/UI indicator for the running external timer (notification only for now).
- Volume sync: needs `adb shell dumpsys audio` + logcat from the S24.

## Update (2026-12-08 ~14:50 UTC, the other Claude session)
- Done: dock indicator. `components/ExternalTimerRow.tsx` + `hooks/useExternalSleepTimer.ts`, shown in the
  YouTube, bookmark and Spotify docks (`TonightDock.tsx`) and the wide layout (`TonightRitualDeck.tsx`).
  Before opening the app: "Pauses the YouTube app after [30 MIN]" (tap cycles 15/30/60/90/OFF).
  While running: "Timer controls: YouTube app · 14:32 left" + Cancel. Android app only.
- nativePlatform.ts: running label kept in localStorage `still-external-timer-label-v1` and an
  `still-external-timer-change` event, so the dock knows which app the native timer controls.
- APK rebuilt 14:50 UTC with the Java service; build OK (`build-apk.cmd`, log in build-apk.log).
- Volume sync: solved without ADB. See ROUND-10-DONE.md (fine-volume polling + 0–150 display).

## Update (2026-12-08 ~15:30 UTC) — layers survive the lock screen
- Device test: rain stopped a few seconds after locking, even with the foreground service. Cause: the
  layers were Web Audio inside the WebView, which stops processing when the app is hidden.
- Fix: NEW `NativeLayerPlayer.java` plays rain/brown/hearth natively (static AudioTrack, infinite loop
  points = gapless, no audio focus, so it mixes under YouTube/Spotify). `audioEngine.ts` renders each
  layer once (OfflineAudioContext, 6 s steady-state loop, 22.05 kHz mono PCM16) and sends it via
  `StillAndroid.layersPrepare/layersSetLevels/layersFadeOut/layersStop`. Web Audio stays the fallback
  on the web or if native prep fails.
- `ExternalSleepTimerService` fades/stops the native layers directly (the web app may be frozen).
- Layers-only with a STILL sleep timer: starts the native timer with label "STILL layers" so the rain
  stops at timer end even when the web app is frozen. Dock shows "Sleep timer: layers stop · mm:ss left".
- Fixed a build break: a misplaced `@Override` in MainActivity (before the liveInstance field).
- APK built 15:28 UTC, build OK.

## Update (2026-12-08 ~16:20 UTC) — built-in YouTube picks
- NEW `src/data/featuredYouTube.ts`: 4 picks merged into allTracks (ids `yt-pick-*`, source youtube,
  isCustomBookmark). Lightly: Lofi Girl relax/study (rFZHOHl-L8A, live) + synthwave (4xDzrJKXOOY, live).
  Nightly: Lofi Girl "Bedtime Lofi" 8 h (UJs6__K7gSY, regular video, from Eugene) + Soothing Relaxation
  "Flying" sleep music (1ZYbU82GVz4) + piano & water (77ZozI0rw7w).
- Lofi Girl live IDs change when a stream restarts (jfKfPfyJRdk and 28KRPhVzCus are dead now).
  NEW `hooks/useFeaturedYouTube.ts` checks each pick via youtube.com/oembed (empty object = dead),
  at most every 6 h, and hides dead ones. Update the IDs in featuredYouTube.ts when that happens.
- NEW `components/FeaturedYouTubeSection.tsx`: Tonight › "From YouTube · for the day / for tonight"
  with "Add your own ›" (Sources). Hidden offline. Picks are excluded from the user's Bookmarks list.
- APK built 16:19 UTC, build OK.
