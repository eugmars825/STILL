# STILL — Responsive Layout Spec (Material 3 window size classes)

> Build brief for Antigravity. Read together with `DESIGN.md`.
> **Keep the Midnight Y2K look.** Material 3 is used here for *layout rules only*
> (breakpoints, navigation pattern, panes, margins). Do **not** swap in Material colours,
> fonts or components.

---

## 1. Breakpoints (Material 3 window size classes)

| Class | Width | Typical device | Panes |
|---|---|---|---|
| **Compact** | < 600px | phones, portrait | 1 |
| **Medium** | 600–839px | tablets portrait, foldables | 1 |
| **Expanded** | 840–1199px | tablets landscape | 2 |
| **Large** | 1200–1599px | big tablets, laptops | 2 |
| **Extra-large** | ≥ 1600px | desktop monitors | 2 (max width) |
| **Compact height** | height < 480px | phones in landscape | special case, see §5 |

Put these in `src/styles/breakpoints.css` and a hook:

```css
:root {
  --bp-medium: 600px;
  --bp-expanded: 840px;
  --bp-large: 1200px;
  --bp-xlarge: 1600px;
}
```

```ts
// src/hooks/useWindowSizeClass.ts
export type WidthClass = 'compact' | 'medium' | 'expanded' | 'large' | 'xlarge';
export function getWidthClass(w: number): WidthClass {
  if (w < 600) return 'compact';
  if (w < 840) return 'medium';
  if (w < 1200) return 'expanded';
  if (w < 1600) return 'large';
  return 'xlarge';
}
export const isCompactHeight = (h: number) => h < 480;
// subscribe with matchMedia listeners, not a resize loop
```

Set `data-width="compact|medium|…"` and `data-short="true|false"` on `<html>` so CSS can target them too.

---

## 2. Navigation per size class

| Class | Navigation | Notes |
|---|---|---|
| Compact | **Bottom navigation bar** (current) | 5 items: Tonight, Sleep Lab, Sources, Saved, Settings |
| Medium | **Navigation rail** (collapsed: icon + label under it) | **Switch at 600px**, today it switches around 768px |
| Expanded | Navigation rail (collapsed) | |
| Large / XL | **Expanded rail** (icon + label side by side, ~220px) | The hamburger at the top of the rail toggles collapsed/expanded |
| Compact height | Navigation rail | Rail must **scroll** or tighten spacing so all 5 items fit in 375px height |

Rail rules:
- Item touch target ≥ 48×48px; rail width 80px collapsed.
- Active item uses the same Y2K "pressed-in" style as the bottom bar.
- Logo at the top, items grouped near the top (not spread over the full height).
- Respect `env(safe-area-inset-left)` in landscape.

---

## 3. Margins and spacing

| Class | Side margin | Gap between panes |
|---|---|---|
| Compact | 16px | — |
| Medium | 24px | — |
| Expanded+ | 24px | 24px |

Content max width on XL: 1440px, centred.

---

## 4. Screen by screen

### 4.1 Tonight (home)

**Compact** — as now: Tonight deck, then channel list (1 column).

**Medium** — Tonight deck full width (max 720px, centred), channels in **2 columns**.
- Fix: channel titles are cut off ("Sub-Zero Bro…"). Allow titles to wrap to **2 lines**; drop the studio name from the subtitle at this size (keep "Music · 60 min").

**Expanded / Large / XL — Supporting-pane layout**

```
┌ rail ┬──────── left pane (fixed 400px, sticky) ─┬── right pane (flexible) ──────────┐
│      │  Tonight deck                             │  Channels  (2 cols; 3 cols ≥1200) │
│      │  LCD · Start · Timer · Volume             │  CD-case cards                    │
│      │  (sticky top: 24px)                       │  scrolls independently            │
└──────┴───────────────────────────────────────────┴───────────────────────────────────┘
```
- Left pane: `position: sticky; top: 24px; width: 400px; flex: none`.
- Right pane: `flex: 1; min-width: 0`.
- Hide the floating mini player at Expanded+ (the deck is always visible).

### 4.2 Bedside (most important)

**Portrait (any width)** — as now.

**Compact height / landscape (phone on the nightstand)** — **two columns**, no scrolling:
```
┌───────────────────────────┬────────────────────────┐
│        04:22  (LCD)       │  Volume                │
│  SUB-ZERO BROWN DRIFT     │  Timer 15 30 60 END    │
│  TIMER 29:58 LEFT         │  [ Pause ] [ Exit ]    │
└───────────────────────────┴────────────────────────┘
```
- Today in landscape the Timer, Pause and Exit controls are pushed off-screen and can't be reached. Must be fixed.
- Clock size: `clamp(64px, 18vh, 120px)`.

**Expanded+** — clock centred, max 640px wide; controls in one row below.

### 4.3 Sleep Lab
- Compact/Medium: single column (as now).
- Expanded+: **2 columns**: Mixer (left, wider) · Word Drift + Notes for Morning (right).

### 4.4 Sources
- Compact: single column.
- Medium+: account cards (Spotify / YouTube / Apple Music) in **3 columns** at Expanded+, 1 column below; "Save an external stream link" form max 640px.

### 4.5 Saved
- Compact/Medium: list.
- Expanded+: **list-detail**: storage summary card on the left (sticky, 360px), saved tracks list on the right.

### 4.6 Settings
- All sizes: single column, **max 720px**, centred. (Settings don't benefit from panes.)

### 4.7 First-run screen ("What helps you sleep?")
- Compact: 2×2 grid (as now).
- Medium+: 4 in a row, max 880px, centred.

---

## 5. Compact height (landscape phones)

- Use the rail instead of the bottom bar (saves vertical space).
- Tonight: deck and channel list **side by side** (same as Expanded layout, left pane 340px).
- Bedside: two columns (see 4.2).
- Nothing important may sit below the fold without being scrollable.

---

## 6. Other responsive rules

- Touch targets ≥ 48×48px at every size.
- Use `dvh` (not `vh`) for full-screen views so mobile browser bars don't cut content.
- Safe areas: `padding: env(safe-area-inset-*)` on the shell, rail and bottom bar.
- Images/discs scale with the card; no fixed pixel widths on text containers.
- Test at: **320, 375, 600, 768, 840, 1024, 1280, 1600** wide, and **812×375** landscape, in **both Lightly and Nightly**.

---

## 7. Polish fixes found in the current build

1. **Lightly:** the orbit ellipse behind the deck pokes out at the card's left and right edges at LCD height. Clip it inside the page background or move it behind the whole card.
2. **Lightly LCD:** small status text (CH 01, READY, TIMER, VOL) is faint. Use Doto weight 800 and `#23331F` at full opacity.
3. **Channel subtitles** are truncated on phone ("Music · 6…"). Show "Music · 60 min" only, or allow 2 lines.
4. **Nightly:** active timer chip is brighter than the spec. Use `#6E4A1E` fill with `#F2C48A` text.
5. **Bedside landscape:** controls unreachable (see 4.2).
6. **Landscape rail:** Saved and Settings are cut off at 375px height (see §2).
7. A white `<input>` background exists in Nightly (likely the range input). Set `background: transparent` on the volume slider input.

---

## 8. Done when

- Navigation switches bar → rail at exactly 600px wide, and rail → expanded rail at 1200px.
- At 1024px+ the Tonight deck and channels sit side by side.
- On a phone in landscape at bedtime, every bedside control is reachable without scrolling.
- Nothing is cut off at any width from 320px to 1920px, in either theme.
