# STILL — CD & Cassette Load-in Animation

> Build brief for Antigravity. Read with `DESIGN.md` (look) and `RESPONSIVE.md` (sizes).
> Visual reference: the four animated artboards on the design canvas
> ("Load-in — CD", "Load-in — Cassette", and their "(portrait)" versions), and in
> `design-reference/`: `load-in-cd.html`, `load-in-cassette.html` (landscape / large screens),
> `load-in-cd-portrait.html`, `load-in-cassette-portrait.html` (portrait phones).
> Open them in a browser and press Start Tonight / Replay.

---

## 1. What it is

A short, calm ritual between pressing **Start Tonight** and the **bedside clock**:
the disc goes into the player (or the cassette into the deck), it starts turning,
the sound fades in, and the player hands off to the clock.

- **Two versions:** *wide* (landscape phones, tablets, desktops) about **2.2s**, and *portrait* (phones held upright) about **1.6s**.
- **Audio does not wait** for the animation: the fade-in starts at **1.0s** (wide) or **0.6s** (portrait).
- **It must feel slow and soft.** No bounce, no overshoot, no flashes.

## 2. When it plays

| Situation | Animation |
|---|---|
| Landscape phone (`data-short="true"`) | ✅ plays the **wide** version (§4, §5) |
| Width ≥ 840px (tablets, laptops, desktops) | ✅ plays the **wide** version (§4, §5) |
| Portrait phone or portrait tablet under 840px | ✅ plays the **portrait** version (§5b) |
| `prefers-reduced-motion: reduce` | ❌ skip |
| Setting "Loading animation" = **Off** | ❌ skip |
| Resuming after Pause (not a fresh start) | ❌ skip |
| Switching track while already playing | ❌ skip |

**Skip:** tapping anywhere during the animation jumps straight to the bedside clock (audio keeps its normal fade).

## 3. CD or cassette?

The user chooses this in Settings (see §8). With the default **Auto**, pick by the channel's category:

| Category | Media | Player |
|---|---|---|
| Music | CD | slim Y2K CD player with a tray |
| Nature & Rain | CD | same |
| Radio & Stories | Cassette | tape deck with a door |

With **CD** or **Cassette** chosen in Settings, always use that one, whatever the channel.

## 4. CD sequence

| Time | What happens | Easing |
|---|---|---|
| 0.00–0.60s | The disc slides out of its case (from the left) into the open tray. The case fades to 0. | `cubic-bezier(.22,.61,.36,1)` |
| 0.60–1.00s | The tray slides in and closes. Soft click at 0.95s (only if "Button click sound" is on). LCD: `LOADING… CH 01`. | same |
| 1.00–1.80s | The disc starts spinning through the player's window: 0 → 1 rotation/s, slowly accelerating. **Audio fade-in starts at 1.00s.** LCD: `▶ CH 01  SUB-ZERO BROWN DRIFT`. | `ease-in` on rotation speed |
| 1.80–2.20s | The player scales to 0.92 and fades out. The bedside clock fades in from 0 → 1 at the same time. | `ease-out` |

## 5. Cassette sequence

| Time | What happens | Easing |
|---|---|---|
| 0.00–0.60s | The cassette lowers into the open deck door (from above), label facing out. | `cubic-bezier(.22,.61,.36,1)` |
| 0.60–1.00s | The door closes (rotates up 12° → 0°). Soft click at 0.95s (if sound is on). LCD: `LOADING… CH 03`. | same |
| 1.00–1.80s | Both reels start turning; the left reel's tape gets slightly smaller. **Audio fade-in starts at 1.00s.** Two VU bars rise gently. | `ease-in` |
| 1.80–2.20s | The deck scales to 0.92 and fades; the bedside clock fades in. | `ease-out` |

## 5b. Portrait version (phones held upright)

Same pieces, stacked vertically and shorter. The player sits in the centre of the screen at about 75% of the screen width; motion runs **top to bottom**.

**CD (portrait)**

| Time | What happens |
|---|---|
| 0.00–0.50s | The disc drops from its case (above the player) into the open tray, which sticks out above the player. The case fades out. |
| 0.50–0.80s | The tray slides down into the player. Soft click at 0.75s (if sound is on). LCD: `LOADING… CH 01`. |
| **0.60s** | **Audio fade-in starts.** |
| 0.80–1.30s | The disc spins up in the player's round window. LCD: `▶ CH 01  SUB-ZERO BROWN DRIFT`. |
| 1.30–1.60s | The player scales to 0.92 and fades; the bedside clock fades in. |

**Cassette (portrait)**

| Time | What happens |
|---|---|
| 0.00–0.50s | The tape drops into the deck window from above (the deck starts empty). |
| 0.50–0.80s | The door closes. Soft click at 0.75s (if sound is on). LCD: `LOADING… CH 10`. |
| **0.60s** | **Audio fade-in starts.** |
| 0.80–1.30s | Reels turn, the left reel's tape shrinks slightly, VU bars rise. |
| 1.30–1.60s | The deck scales to 0.92 and fades; the bedside clock fades in. |

Easing is the same as the wide version: `cubic-bezier(.22,.61,.36,1)` for moves, `ease-out` for fades, no bounce.

## 5c. Waiting for the sound (buffering)

The timings above are the **minimum**. The hand-off to the player only happens when the audio is **actually playing**.

**Flow**
1. The load-in plays as normal up to the spin phase (wide 1.0s / portrait 0.8s).
2. **Spin phase holds** until the audio element reports it is playing (`playing` event, or `readyState >= HAVE_FUTURE_DATA` and `!paused`):
   - **CD:** the disc keeps turning in the player window at a steady speed (one turn per 0.9s, `linear`, `infinite`).
   - **Cassette:** both reels keep turning (one turn per 1.2s); the VU bars stay low and pulse gently (scaleY .3 ↔ .5, 1.2s) until sound arrives.
   - **LCD:** `READING… CH 01` for CD, `CUEING… CH 10` for cassette, with the three dots animating every 0.4s.
   - Only the spin loops; the disc/tape **never goes back out and in again**.
3. When the audio is playing: wait for at least the normal minimum (1.3s portrait / 1.8s wide from Start), then run the hand-off (0.3s / 0.4s) to the player.
4. If the sound is ready **before** the spin phase, nothing changes: the normal timings apply.

**Timeouts**
- After **8s** of waiting: LCD changes to `STILL LOADING…` and a small `Cancel` button appears under the player.
- After **20s**: stop waiting, show the matching error from Appendix A6 on the LCD (`CAN'T PLAY OFFLINE` / `STREAM OFFLINE`), stop the spin, and show `Try again` and `Back`.
- Tap to skip still works at any time: it goes to the player, where the dock/bedside show the same buffering state (below).

**Buffering after the hand-off** (e.g. a stream stalls in the night)
- On a `waiting` / `stalled` event: the disc thumbnail on the channel card and the small disc in the dock / bedside status line spin, and the LCD shows `BUFFERING…`. No overlay comes back.
- When `playing` fires again, the spin stops and the normal LCD returns.

**Implementation notes**
- Drive the hold from audio events, not timers: `const [audioReady, setAudioReady] = useState(false)`; the hand-off effect runs when `audioReady && minTimeElapsed`.
- The spin loop is a separate CSS animation (`still-spin … infinite`) that only starts at the spin phase; it must not re-trigger the load-in keyframes (see the §0 fix in NEXT-FIXES.md).
- Settings preview has no audio: it uses a fake 0.6s "ready" so it never waits.
- Reduced motion: no spin; show the LCD text only.

## 6. Look per theme

| | Lightly | Nightly |
|---|---|---|
| Player body | frosted aqua plastic (`--surface-glass-strong`) | smoked plastic `#1E2025` |
| Disc | holographic (`--holo`) | flat `#2A2622` with amber hairline rings |
| Cassette | translucent aqua shell, white label | smoked shell, label `#3A2812` with amber text |
| LCD | green-grey LCD | amber LCD |
| Background | page background, dimmed 20% | `#07070A` (same as bedside) |

**Nightly rule from DESIGN.md still applies:** nothing brighter than soft amber; no white anywhere.

## 7. Implementation

New component: `src/components/LoadInOverlay.tsx`

```tsx
type Media = 'cd' | 'cassette';

interface Props {
  media: Media;
  channelLabel: string;   // "CH 01"
  trackTitle: string;     // "Sub-Zero Brown Drift"
  layout: 'wide' | 'portrait';
  onAudioStart: () => void;  // wide: 1000ms, portrait: 600ms
  onDone: () => void;        // wide: 2200ms, portrait: 1600ms, or on skip -> open bedside
}

// media = setting === 'cd' ? 'cd'
//       : setting === 'cassette' ? 'cassette'
//       : mediaFor(track.category)   // 'auto'
// layout = (data-short === 'true' || innerWidth >= 840) ? 'wide' : 'portrait'
// Re-check on orientation change: if the phone rotates mid-animation, finish
// the current one (don't restart).
```

Flow in `TonightRitualDeck` / wherever Start Tonight is handled:

```ts
function startTonight() {
  if (!shouldPlayLoadIn()) { startAudio(); openBedside(); return; }
  setLoadIn({ media: mediaFor(track.category), ... });
}
// LoadInOverlay calls onAudioStart (1.0s wide / 0.6s portrait) -> startAudio()
// and onDone (2.2s wide / 1.6s portrait, or on tap) -> openBedside()
```

`shouldPlayLoadIn()` = not reduced-motion AND setting !== 'off' AND fresh start. (All orientations now play it; `layout` picks the version.)

Use timers from a single `requestAnimationFrame`/`setTimeout` schedule, and **clear them on unmount and on skip**, so audio never starts twice.

### Keyframes (CSS, transform/opacity only)

```css
@keyframes still-disc-in   { from { transform: translateX(-140%) } to { transform: translateX(0) } }
@keyframes still-case-out  { from { opacity: 1 } to { opacity: 0 } }
@keyframes still-tray-in   { from { transform: translateX(0) } to { transform: translateX(-62%) } }
@keyframes still-spin      { to { transform: rotate(360deg) } }
@keyframes still-tape-in   { from { transform: translateY(-120%) } to { transform: translateY(0) } }
@keyframes still-door-shut { from { transform: rotateX(-12deg) } to { transform: rotateX(0) } }
@keyframes still-handoff   { from { opacity: 1; transform: scale(1) } to { opacity: 0; transform: scale(.92) } }
@keyframes still-clock-in  { from { opacity: 0 } to { opacity: 1 } }

.disc        { animation: still-disc-in .6s cubic-bezier(.22,.61,.36,1) both; }
.disc.spin   { animation: still-spin 1s linear infinite; }       /* start at 1.0s */
.tray        { animation: still-tray-in .4s cubic-bezier(.22,.61,.36,1) .6s both; }
.overlay-out { animation: still-handoff .4s ease-out 1.8s both; }
```

### Performance rules
- Animate **only `transform` and `opacity`**. No animated `filter`, `backdrop-filter`, `box-shadow` or layout properties.
- **No `backdrop-filter` inside the overlay** (remember the full-player rendering bug).
- Draw the disc, cassette and players as **inline SVG**; no images.
- `will-change: transform` only on the disc/reels while they move; remove it after.
- The overlay is `position: fixed; inset: 0; isolation: isolate; z-index` above the app, below system UI.

### Accessibility
- The overlay has `role="status"` and `aria-live="polite"` with text "Loading Sub-Zero Brown Drift".
- Tap/click/Enter/Space skips; focus moves to the bedside Pause button when done.
- `prefers-reduced-motion: reduce` → never mount the overlay.

## 8. Setting: Loading animation

Add to **Settings → Playback & Bedside**, after "Open bedside screen on play". It replaces any on/off switch for the animation.

**Loading animation**
*Play a short CD or cassette load-in when you start tonight's sound.*

A 4-option segmented control in the same style as the sleep-timer chips (recessed tray, LCD font, active chip filled):

| Option | Label | Behaviour |
|---|---|---|
| `auto` (default) | `AUTO` | CD for Music / Nature & Rain, cassette for Radio & Stories |
| `cd` | `CD` | always the CD load-in |
| `cassette` | `TAPE` | always the cassette load-in |
| `off` | `OFF` | no animation, straight to the bedside clock |

- Under the control, one helper line that changes with the choice:
  - Auto: "Matches the channel: CD for music and nature, tape for radio and stories."
  - CD: "Always loads a CD."
  - Cassette: "Always loads a cassette."
  - Off: "Goes straight to the bedside clock."
- **Preview:** tapping CD or TAPE (or AUTO) plays that animation once in a small preview box (about 240×160 on phones, 360×200 at ≥ 840px) under the control, **without audio**. No preview for OFF. The preview uses the portrait layout on phones and the wide layout at ≥ 840px.
- Store the value as `loadInStyle: 'auto' | 'cd' | 'cassette' | 'off'` with the other settings so it survives a reload.
- Migration: if an older on/off value exists, map `true → 'auto'` and `false → 'off'`.
- Accessibility: use a `radiogroup` with four `radio` buttons (`aria-checked`), label "Loading animation"; arrow keys move between options.
- With `prefers-reduced-motion: reduce`, keep the control usable but show the helper line "Animations are off because Reduce Motion is on." and don't play the preview.

## 9. Done when

- On a landscape phone and at ≥ 840px, Start Tonight plays the **wide** version (2.2s); on a portrait phone it plays the **portrait** version (1.6s). Both show the CD for Music / Nature & Rain and the cassette for Radio & Stories, then the bedside clock.
- Sound starts at 1.0s (wide) or 0.6s (portrait), not after the animation.
- Tapping during the animation skips straight to the clock, and audio starts only once.
- Reduced motion, Loading animation = OFF, and resuming after pause all skip it.
- Choosing CD or TAPE in Settings forces that animation on every channel; AUTO follows the channel; the choice survives a reload.
- Tapping an option in Settings plays a silent preview of it once.
- The portrait version matches `design-reference/load-in-cd-portrait.html` and `load-in-cassette-portrait.html` at 375×812 and 375×667.
- In Nightly at minimum brightness, nothing in the animation is brighter than the amber LCD.
- No rendering glitches after 10 starts in a row, in both themes.
- With a slow or delayed source (DevTools network throttling "Slow 3G" on a stream), the disc/reels keep spinning with `READING…` / `CUEING…` until the sound plays, then hand off; after 8s `STILL LOADING…` + Cancel; after 20s the error with Try again.

---

# Appendix A — Other improvements (not part of the animation)

> These were added to this file on request so everything is in one handoff.
> Do them **after** `LARGE-SCREEN-FIXES.md` and the animation above.
> Same rules apply: keep the Midnight Y2K look from `DESIGN.md` and the layouts from `RESPONSIVE.md`.

## A1. Full player: Breathe row is clipped (bug)

On phones the full player's main card cuts off the "Breathe 4-7-8 · Hold (6s)" row by about 29px (content 435px, card fixed at 389px with `overflow: hidden`).
- Let the card grow to fit its content, or let the sheet scroll.
- **Done when:** the Breathe row is fully visible at 375×812 and 375×667, in both themes.

## A2. Bedside: keep the screen on or let it sleep

- Use the **Screen Wake Lock API** (`navigator.wakeLock.request('screen')`) while bedside mode is open; release it on exit, on pause-for-more-than-the-timer, and when the page is hidden. Re-request it on `visibilitychange` when the page comes back.
- New setting in **Settings → Playback & Bedside**: **Bedside screen** — `KEEP ON` / `LET IT SLEEP` (default `KEEP ON`).
- If the API isn't supported, hide the setting and show nothing broken.

## A3. Bedside: dim further over time

- After **5 minutes** with no touch, fade the bedside screen to **50%** brightness over 10s (opacity on the whole bedside layer, or a black overlay at 50%).
- Any tap restores full bedside brightness instantly (that first tap only wakes the screen; it doesn't pause).
- Respect `prefers-reduced-motion`: switch without the 10s fade.

## A4. Bedside: protect OLED screens (burn-in)

- Every **60 seconds**, move the clock block by a small random offset within **±8px** horizontally and **±6px** vertically, with a 2s ease. Never move the controls.
- Off when `prefers-reduced-motion` is on (keep it still).

## A5. Dawn alarm: be honest about web limits

In a web app the alarm only fires if STILL is open, in front, and the device isn't asleep.
- Under the **Gentle Dawn Alarm** switch, add the line: *"Works while STILL is open on screen. Keep bedside mode on overnight."*
- When the alarm is armed and the user leaves bedside mode or the page is hidden, show a small toast: *"Dawn alarm needs STILL open on screen."*
- (Later, if STILL is wrapped with Capacitor, switch to native local notifications/alarms and remove these lines.)

## A6. Error states

Add short messages in the LCD style for:

| Situation | Message (LCD) | Action |
|---|---|---|
| Saved track won't play offline | `CAN'T PLAY OFFLINE` | "Try again" button; offer to remove and re-save |
| Storage full when saving | `STORAGE FULL` | Link to Saved to remove tracks |
| Bookmarked stream unreachable | `STREAM OFFLINE` | "Try again"; suggest a STILL Original |
| Audio blocked by the browser (autoplay) | `TAP TO START SOUND` | Tap anywhere starts audio |

Messages appear on the Tonight LCD, the mini player and the bedside screen, never as browser alerts.

## A7. Contrast of small LCD text (Nightly)

- Check every Doto text under 14px against its background; it must reach **4.5:1**.
- If a pair fails, raise the text colour toward `#E8A65A` / `#F2A84B` or use weight 800, but stay within the Nightly brightness rule (nothing brighter than `#F2C48A`).

## A8. Screen reader and keyboard pass

- **VoiceOver (iPhone):** every control has a label; LCD changes are announced politely (`role="status"`); the CD/TAPE/AUTO/OFF picker reads as a radio group.
- **Keyboard (laptop):** Tab order follows the visual order; focus is visible in both themes; Esc closes the full player and exits bedside; focus returns to the button that opened them.

## A9. Speed

- Run **Lighthouse** (mobile) on the production build (`npm run build && npm run preview`).
- Targets: **LCP < 2.5s**, **CLS < 0.1**, **INP < 200ms** on a mid-range phone profile.
- Preload the two fonts (`Unbounded`, `Doto`) with `font-display: swap`; lazy-load Sleep Lab, Sources and Settings routes; make sure blur layers stay at 1–2 per screen.

---

# Appendix B — For Eugene (not for Antigravity)

These need you, not code changes:

1. **Send me the link** once Antigravity has built the large-screen fixes, the animation and the setting, so I can check them.
2. **Real-phone test:** lock the iPhone during playback (does sound continue? does the timer still stop it?), then install from `npm run build && npm run preview` and test offline.
3. **Content:** the 12 "STILL Originals" need real recordings that loop without a gap and that you have the rights to, since the app calls them licensed.
