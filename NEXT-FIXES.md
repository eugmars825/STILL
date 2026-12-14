# STILL — Next Fixes

> Build brief for Antigravity. Keep `DESIGN.md`, `RESPONSIVE.md`,
> `LARGE-SCREEN-FIXES.md`, `TONIGHT-DOCK.md` and `ANIMATION.md` as the rules.

## 0. URGENT — Load-in animation loops forever (bug)

**What happens:** after Start Tonight, the CD/cassette load-in keeps restarting and never hands over to the player. Measured: the disc animation resets to 0 about every 0.5s and never passes ~0.6s; the overlay stays up indefinitely until the user taps "Tap to skip".

**Cause:** in `src/components/LoadInOverlay.tsx`, the main `useEffect` (the one that sets `phase`, `running` and all the `setTimeout`s, including `fireDoneOnce` at `totalMs`) has these dependencies:

```ts
[isWide, isPreview, keyClickEnabled, fireAudioStartOnce, fireDoneOnce, clearAllTimers]
```

`fireDoneOnce` / `fireAudioStartOnce` depend on the `onDone` / `onAudioStart` props, which the parent creates as new functions on every render. The parent re-renders when audio starts and every second while the sleep timer counts down, so the effect re-runs, resets `phase` to `"load"`, `running` to `false`, clears the timers, and starts the animation again — forever.

**Fix:**
1. Keep the latest callbacks in refs and call them through the refs:
   ```ts
   const onDoneRef = useRef(onDone);           onDoneRef.current = onDone;
   const onAudioStartRef = useRef(onAudioStart); onAudioStartRef.current = onAudioStart;
   ```
   `fireDoneOnce` / `fireAudioStartOnce` call `onDoneRef.current()` / `onAudioStartRef.current()` and are created once (`useCallback(..., [])`).
2. Run the timeline effect **once per start**: dependencies `[isPreview, runId]` only (where `runId` changes only when the user presses Start / Replay). Don't depend on `keyClickEnabled` or the callbacks.
3. Read `isWide` **once at mount** (`useState(() => computeIsWide())`), so rotating the phone or a resize mid-animation doesn't restart it (as ANIMATION.md says: finish the current one).
4. Also wrap the parent's handlers in `useCallback` as a second safety net.

**Where it should end ("loading screen → player"):**
- "Open bedside screen on play" **on** (default): load-in → bedside alarm-clock screen.
- That setting **off**: load-in → back to Tonight with the dock in its **playing** state.
- In the Settings preview: plays once and stops on the last frame (no hand-off).

**Also add the buffering behaviour from ANIMATION.md §5c:** if the sound isn't ready yet, only the disc/reels keep spinning (with `READING…` / `CUEING…` on the LCD) until audio is actually playing, then hand off. That loop is intended; restarting the whole sequence is the bug.

**Done when:** after Start Tonight the load-in plays **exactly once** (1.6s portrait / 2.2s wide) and then shows the player as soon as the sound is playing (holding on the spinning disc/reels while it loads), with no tap needed; sound starts at 0.6s / 1.0s; the animation never restarts while the timer is counting. Test 5 starts in a row, in portrait and landscape, with the browser window visible.

---

## Prompt

> First fix §0 (the load-in loops forever). Then implement `TONIGHT-DOCK.md` (phones below 840px only). Also: on the bedside screen, apply the font sizes from LARGE-SCREEN-FIXES.md §1 to the track name (`clamp(14px, 2.4vh, 28px)`), the timer line (`clamp(12px, 2vh, 22px)`) and the hint (`clamp(12px, 1.6vh, 16px)`), and make the phone clock at least 88px.

---

## 1. Tonight dock is not built (TONIGHT-DOCK.md)

Phones (below 840px) still show the big Tonight card (LCD, Start, timer chips, volume) above the channel list, and the separate mini player.

- Build everything in `TONIGHT-DOCK.md`: channels first, one dock at the bottom (ready = LCD strip + timer chip + Start Tonight; playing = one slim row with Pause and ×).
- Match `design-reference/tonight-dock-ready.html` and `tonight-dock-playing.html`.
- Start Tonight in the dock must still trigger the load-in animation and then bedside (already working from the big card).
- **Done when:** at 375×812 at least 5 channel cards are visible above the dock, and only one player is ever on screen.

## 2. Bedside text under the clock doesn't scale

At 1920×1200 the clock is correctly 264px, but the lines under it are still small:

| Line | Now | Target |
|---|---|---|
| Track name ("Sub-Zero Brown Drift") | 17px | `clamp(14px, 2.4vh, 28px)` → ≈ 28px at 1200px tall |
| Timer ("TIMER 29:42 LEFT") | 14px | `clamp(12px, 2vh, 22px)` → ≈ 22px |
| Hint ("Tap the clock to pause…") | 13px | `clamp(12px, 1.6vh, 16px)` → ≈ 16px |

## 3. Phone bedside clock got smaller

At 375×812 the bedside clock is now 66px; the mockup and earlier build used 88px.

- Use `font-size: clamp(88px, 22vh, 280px)` on all sizes, but cap it on narrow screens so "02:31" still fits the width: `font-size: min(clamp(88px, 22vh, 280px), 24vw)`.
- **Done when:** the clock is at least 88px on a 375×812 phone and never wraps or overflows at 320px wide.

---

## Already verified as done (no action)

- Portrait and wide CD/cassette load-in, timings exact; cassette chosen for Radio & Stories; tap-to-skip moves focus to Pause.
- Loading animation setting (AUTO / CD / TAPE / OFF): help line, silent preview, saved after reload, radio group.
- Appendix A: full-player Breathe row no longer clipped; bedside KEEP ON / LET IT SLEEP with Wake Lock; dim and OLED-shift timers in code; dawn alarm note and warning; four error messages.
- Large screens: bedside clock 264px at 1920×1200, controls grouped in the centre, 3 channel columns, no gap by the menu, NOW PLAYING button, Tonight card centred at 1366×1024 with recipes, theme switch inside the content.

## Still for Eugene (not code)

- Real-iPhone test: lock the screen during playback; install from `npm run build && npm run preview` and test offline.
- Watch the bedside screen for 5+ minutes once to confirm the dim and the OLED clock shift actually happen.
