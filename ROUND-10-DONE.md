# Round 10 — done (8 Dec 2026)

Antigravity ran out of usage partway through Round 10. Claude finished it and added a few things.
**Read this before changing any of the files listed below.** Everything here was tested in the
browser at 320, 375 and 1440 px, Lightly and Nightly; `tsc --noEmit` passes.
The Android changes are **not compiled or device-tested yet**.

Backups: `_backup-src-before-round10/` (whole `src` before Claude's edits),
`_backup-android-round10/` (MainActivity, StillNativeBridge, NativeYouTubePlayer).

---

## 1. Round 10 fixes (finished from Antigravity's work)

All five items from the Round 10 review are done. Antigravity wrote most of it; Claude verified it and fixed small gaps.

| Item | Status | Where |
|---|---|---|
| Bookmark channels aren't playable: dock shows "YouTube bookmark" + **Open in YouTube**, no timer/volume, full player never opens | ✅ | `TonightDock.tsx`, `TonightRitualDeck.tsx`, `ChannelPresetCard.tsx`, `App.tsx` |
| Bookmarks listed in a "Bookmarks" group **after CH 12** | ✅ | `ConsoleHomePage.tsx` |
| Long titles: 2-line clamp, cut at `|`, `ㅣ`, `｜`, ` - ` on save, **Rename** on Sources | ✅ | `utils/bookmarks.ts`, `SourcesPage.tsx` |
| Removing a saved track from a Tonight card shows a 5 s **Undo** toast | ✅ | `useOfflineVault.ts`, `App.tsx` |
| Sleep Lab mix saved in `still-mixer-v1`; restored layers stay silent until play or mixer touch | ✅ | `useSleepAudio.ts` |

Claude's own change here: removed the doubled icon on the Open button (it had both the ExternalLink icon and "↗").

## 2. NEW — "Your audio": import your own audio files

Users pick audio files they own from the device; they become normal STILL channels.

- **Sources page** → "Your audio" card (`components/UserAudioImportDeck.tsx`): category chips + **Choose audio files** (`<input type="file" accept="audio/*" multiple>`). Below it, a "Your audio files" list with Rename / Remove.
- **Storage:** `utils/userAudio.ts`. Files go in CacheStorage bucket **`still-my-audio-v1`**, key `/my-audio/<trackId>`. This is **separate from the Saved vault** (`still-offline-vault-v2`) on purpose, so *Clear saved* never deletes them. Calls `navigator.storage.persist()`. 300 MB per-file cap.
- **Track data:** stored with the other custom tracks in `still-custom-tracks-v2`. New fields: `source: 'local'` (added to `PlatformSource`) and `isUserFile: true`. IDs look like `trk-mine-<time>-<rand>`. Title comes from the file name (`titleFromFileName`), duration from file metadata.
- **Playback:** `audioEngine.resolveTrackAudioUrl()` checks `still-my-audio-v1` **first**, so imported files play through the same `<audio loop>` path as the Originals — sleep timer, layers, warmth, volume and lock-screen all work.
- **Treated as always available offline:** `isUserFile` is exempt from the offline filters in `ConsoleHomePage.tsx`, `useMediaFilter.ts` and `useSleepAudio.ts`. "Save all originals" on the Saved page skips them. Card chip says **ON DEVICE** instead of SAVE.
- **Remove** deletes both the list entry and the stored audio.

Do **not** merge these into the Saved vault or make "Clear saved" remove them.

## 3. Android volume sync (`MainActivity.java`)

Pressing the phone's volume keys moved the in-app slider to the wrong value. Two causes:
1. Android only reports media volume as 15 steps (`getStreamVolume`/`getStreamMaxVolume`), while HyperOS's panel shows its own finer %. The app shows `index / max`, so numbers will never match the phone's panel exactly — that's expected.
2. The app read the index while the panel was still animating. **Fix:** `scheduleVolumeSettleReads()` re-reads 150 ms and 450 ms after each `VOLUME_CHANGED` / settings change. Callbacks are cleared in `onDestroy`.

## 4. Removed: hidden YouTube WebView player

`NativeYouTubePlayer.java` (YouTube in a WebView at 1% opacity, forced "visible" to keep playing with the screen off) was **moved to `_backup-android-round10/`** and all references removed:
`MainActivity.java` (field, getter, onCreate, onDestroy), `StillNativeBridge.java` (`ytLoad/ytPlay/ytPause/ytStop/ytSeek/ytSetVolume`), `src/utils/nativePlatform.ts` (`yt*` types, `hasNativeYouTubeBridge`). Nothing in the web app used it any more.

**Don't add back** hidden/background YouTube playback or YouTube downloading. It breaks YouTube's terms and gets apps rejected from the Play Store. YouTube links stay bookmarks that open in YouTube. For audio that plays inside STILL, use "Your audio" (files the user owns) or Spotify (Premium).

---

## To do next

1. **Rebuild and test on the phone:** `npm run build` → `npx cap sync android` → build APK. Check:
   - Android compiles after the Java edits (not compiled yet — no Android SDK was available).
   - Import an MP3 via the phone's file picker; play it with the screen locked and a 30-min timer.
   - Volume keys: the slider settles on the right step.
2. Possible next features: "Share to STILL" from other apps; show imported files and their size on the Saved page; per-file loop vs play-once (voice memos and stories shouldn't loop).
3. Still open from earlier rounds: real recordings for the 12 Originals; a real Spotify Premium sign-in with the env Client ID; first-run screen on a fresh install.

---

## Update — 8 Dec afternoon (Claude, while Antigravity was at its quota)

Reviewed Antigravity's 13:34–13:48 changes (21 files):
- `YouTubeVisiblePlayer.tsx` (official IFrame player, visible in the Full Player, pauses on background/lock) — policy-compliant, kept. Claude raised its minimum height from 196 px to **200 px** (YouTube's minimum).
- Samsung fine-volume reflection in `MainActivity.java` (`semGetFineVolume` etc.) — the S24 Ultra test shows the slider still doesn't match, so the method names are probably wrong or blocked.

**Added: Settings → Volume diagnostics** (Android app only, read-only; hidden on web):
- `MainActivity.buildVolumeDiagnostics()` + `recordVolumeIntentForDiagnostics()` — public index/max/min/dB/mute, every `AudioManager` method with fine/sem/volume in its name (read-only getters are called with STREAM_MUSIC), every `Settings.System` / `Settings.Global` entry containing "volume", the last 8 volume broadcasts with all extras, and the value sent to the app.
- `StillNativeBridge.getVolumeDiagnostics()`, `nativePlatform.readNativeVolumeDiagnostics()`, `components/VolumeDiagnosticsPanel.tsx` (live, refreshes every 400 ms, Copy all).
- Backups: `_backup-android-diag/`.

**Next:** Eugene rebuilds (`npm run build:apk`), opens Settings → Volume diagnostics → Show on the S24 Ultra, presses volume up/down a few times and screenshots the panel next to the phone's own volume panel. Use those values to pick the real fine-volume source — don't guess method names again. Remove the panel (or hide it behind a long-press) before release.

### Diagnostics result (S24 Ultra, SM-S9280, Android 17 / One UI)
- `semGetFineVolume(STREAM_MUSIC)` **works**: 42 on a 0–150 scale while the public index was 5/15. STILL's slider showed 28 = 42/150, so the value itself is right.
- `recentVolumeEvents` was **empty**: VOLUME_CHANGED broadcasts don't reach the app on this phone. `Settings.System volume_music_speaker` only changes on whole 15-step moves. So the slider only caught up about once every 10 fine steps, unless the change came from a key press inside STILL (`dispatchKeyEvent`).
- **Fix (MainActivity):** while STILL is resumed, `volumePollTick` reads the fine volume every 250 ms and dispatches only on change (dedup + the 180 ms JS-write guard stay). Starts in `onResume`, stops in `onPause`. Covers the phone panel's slider, other apps and accessibility changes.
- Diagnostics panel stays until this is confirmed on the phone, then remove it or hide it.
- **Volume numbers match the phone's 0–150 scale:** `formatVolumeForDisplay()` in `nativePlatform.ts` shows volume as 0–150 when the Android app reports Samsung's fine scale (`fine: true, max: 150` in the volume event), and 0–100 everywhere else. It's remembered in `still-volume-scale-v1`. Only the numbers changed (dock, full player, wide Tonight panel, bedside screen, SleepPlayerDeck); sliders and stored volume (0–1) are unchanged.
