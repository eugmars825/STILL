# STILL — Tonight Dock (phone layout change)

> Build brief for Antigravity. Read with `DESIGN.md`, `RESPONSIVE.md` and `ANIMATION.md`.
> Visual reference: canvas artboards "Tonight dock — ready" and "Tonight dock — playing",
> and `design-reference/tonight-dock-ready.html` / `tonight-dock-playing.html`.
> **Applies below 840px wide only** (phones and small tablets). The two-pane layout at ≥ 840px does not change.

---

## 1. Why

Today the Tonight screen shows the big Tonight card **and** the mini player at the same time, with the same track, timer and play button. The big card also takes about 45% of the phone screen, so few channels are visible.

New layout: **channels on top, one player docked at the bottom.**

## 2. Layout (top to bottom)

1. Header (STILL + theme switch) — unchanged.
2. Title row: **Tonight** (left) · `12 sounds` (right).
3. **Channel list** — the existing CD-case cards, full width, scrolls.
4. **Tonight dock** — fixed above the tab bar (`bottom: 92px`, 12px side margins).
5. Tab bar — unchanged.

- Remove the big Tonight card (LCD + Start + timer tray + volume) from the phone layout.
- Remove the separate mini player on phones; the dock replaces it.
- Add a fade behind the dock so cards slide under it: `linear-gradient(transparent, page background 55%)`, height = dock height + 80px.
- Give the channel list `padding-bottom` = dock height + tab bar + 24px so the last card can scroll above the dock.

## 3. The dock — "ready" state (not playing)

Two rows inside one smoked-plastic card (`#1E2025`, radius 24px):

**Row 1**
- **LCD strip** (flexible width, button): line 1 `CH 01 · READY` … `VOL 35 ›`; line 2 track name in Doto 800 (scrolls slowly if too long, as in DESIGN.md §7). **Tap → opens the full player** (volume, tone warmth, Breathe, skip).
- **Timer chip** (74px wide, button): clock icon + `60 MIN`. **Tap cycles 15 → 30 → 60 → END → 15.** `aria-label="Sleep timer 60 minutes, tap to change"`.

**Row 2**
- **Start Tonight** — full-width pill, 54px tall, amber outline in Nightly / glossy aqua in Lightly (same styles as today's Start button). It triggers the CD/cassette load-in from `ANIMATION.md`, then bedside.

## 4. The dock — "playing" state

Collapses to one row (about 64px):
- **LCD strip**: line 1 `▶ CH 01` … `58:42 LEFT`; line 2 track name. Tap → full player.
- **Pause** (46px round, amber outline).
- **×** Stop and close → goes back to the "ready" dock (it does not disappear on the Tonight screen).

Animate between the two states with a 200ms height/opacity transition (no transform on a parent that contains blur — see the full-player bug).

## 5. Channel cards

- **First tap selects** a channel: the card gets the amber border + filled spine, and the dock updates (name, CH number). The card's second line shows `SELECTED`.
- **Tap the selected card again, or Start Tonight** → plays it.
- While playing, the card's tag reads `PLAYING` (amber).
- The tag sits on the **second line** next to "Music · 60 min", so titles keep their full width; long titles may wrap to 2 lines (no ellipsis).

## 6. Where things moved

| Control | Before | After (phones) |
|---|---|---|
| Start Tonight | big card | dock, row 2 |
| Sleep timer | 4 chips in big card | timer chip on dock (tap to cycle); 4 chips stay in full player and bedside |
| Volume | slider in big card | full player and bedside; the phone's volume buttons still work |
| Now-playing info | big LCD + mini player | dock LCD strip only |

## 7. Other screens

- On **Sleep Lab, Sources, Saved and Settings**, the dock shows only while something is playing (the "playing" row), exactly like today's mini player.
- First-run screen: unchanged. After picking, land on Tonight with that channel selected in the dock.
- Landscape phones (`data-short="true"`): keep the current side-by-side layout from `RESPONSIVE.md` §5 (deck left, channels right); no dock.

## 8. Lightly theme

Same layout: dock = frosted aqua glass (`.y2k-card` with **one** blur layer max), green-grey LCD strip, glossy aqua Start pill, timer chip with holographic background.

## 9. Accessibility

- Dock is a `<section aria-label="Tonight dock">`.
- LCD strip button: `aria-label="Open full player for <track>"`.
- Timer chip announces the new value after each tap (`aria-live="polite"`).
- Focus order: channel list → LCD strip → timer chip → Start/Pause → × → tab bar.

## 10. Done when

- On a 375×812 phone, the Tonight screen shows at least **5 channel cards** above the dock.
- There is only **one** player on screen at any time.
- Start Tonight in the dock plays the load-in animation, then bedside.
- The timer chip cycles 15/30/60/END and the value is remembered after reload.
- Tapping the LCD strip opens the full player with volume, tone warmth and Breathe.
- Nothing changes at ≥ 840px wide or in landscape phones.
