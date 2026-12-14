# STILL — Large-Screen Fixes

> Build brief for Antigravity. Read with `DESIGN.md` and `RESPONSIVE.md`.
> **Only change layouts at 840px wide and above.** Nothing below 840px changes.

Test sizes (4:3 to 16:10):
`1024×768` · `1366×1024` · `1600×1200` · `1280×800` · `1440×900` · `1920×1200` · `2560×1600` — in both Lightly and Nightly.

---

## 1. Bedside clock scales with the screen

Today the clock is fixed at `120px` and the text under it is `12–14px`, which is too small on a tablet on a nightstand or a large monitor.

```css
.bedside-clock      { font-size: clamp(88px, 22vh, 280px); }
.bedside-track      { font-size: clamp(14px, 2.4vh, 28px); }   /* SUB-ZERO BROWN DRIFT */
.bedside-timer      { font-size: clamp(12px, 2vh, 22px); }     /* TIMER 29:57 LEFT */
.bedside-hint       { font-size: clamp(12px, 1.6vh, 16px); }   /* tap hint */
```
The unlit `88:88` ghost digits must use the same size as the clock.

## 2. Bedside controls: one centred group

Today Volume sits at the far left and Pause/Exit at the far right (about 1,700px apart at 1920px).

- Put volume, timer chips, Pause and Exit in **one centred row**, `max-width: 900px; margin-inline: auto`.
- Order: Volume slider (flexible) · timer chips · Pause · Exit.
- Below 840px keep the current layout.

## 3. Tonight on tall 4:3 screens

At `1366×1024` there is a large empty area under the Tonight card in the left pane.

- Centre the Tonight card vertically in the left pane when the pane is taller than the card: the pane is `display:flex; flex-direction:column; justify-content:center; min-height: calc(100dvh - <header>)`, and the card stays `position: sticky`.
- Optional alternative: show the **Bedtime recipes** chips (Rainy Broadcast, Deep Cabin, Warm Brown Bed) in a small card under the Tonight card when height ≥ 900px.

## 4. Extra-large screens (≥ 1600px)

- Channels: **3 columns** in the right pane (`grid-template-columns: repeat(3, minmax(0,1fr))`).
- Remove the empty gap between the side menu and the content: the content area starts right after the expanded rail and uses `max-width: 1440px` with `margin-inline: 0 auto` (left-aligned next to the rail), not centred in the whole window.

## 5. Theme switch position

Keep the Lightly/Nightly switch inside the content area (aligned to the right edge of the 1440px content), not the far edge of the window.

## 6. Full player is unreachable at ≥ 840px

The mini player is hidden from 840px up, and nothing else opens the full player, so the Breathe 4-7-8 pacer, tone warmth and track skip can't be reached on tablets and desktops.

- Add a **"Now playing"** button on the Tonight card (below the volume slider), visible at ≥ 840px whenever a track is loaded.
- Style: small outline pill, LCD font, label `NOW PLAYING ›`. Nightly: amber outline. Lightly: aqua outline.
- It opens the existing full player sheet (`aria-label="Open full player for <track>"`).
- At ≥ 840px the sheet's content is `max-width: 720px` and centred.

---

## Done when

- At `1920×1200` the bedside clock fills about a fifth of the screen height and the line under it is readable from 2 metres away.
- All bedside controls sit together in the middle.
- At `1366×1024` the Tonight card isn't stranded at the top of an empty pane.
- At `1920×1200` and `2560×1600` channels show in 3 columns with no big empty gap by the menu.
- The full player opens from the Tonight card at every width from 840px up.
