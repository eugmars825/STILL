# STILL — Midnight Y2K Design Spec

> Build brief for Antigravity. This restyles the existing STILL app (React + Vite).
> **Do not change layout, routes, features or copy structure** unless a section below says so.
> Y2K changes *materials, type, icons and motion*, not the information architecture.

---

## 1. Concept

**"A 2000s bedside gadget, at low brightness."**

STILL should feel like a well-loved early-2000s device: a translucent CD/MiniDisc player by day, an amber-backlit alarm-clock radio by night.

| Theme | Name in app | Reference | Feeling |
|---|---|---|---|
| Light | **Lightly** | Frutiger Aero, iMac G3 / clear Game Boy plastic, pale aqua glass | airy, watery, bubbly |
| Dark | **Nightly** | smoked plastic hi-fi, amber LCD alarm clock | warm, dim, quiet |

**One reference per theme.** Don't mix CD + chrome + pixel art + Aero bubbles all at once.

### Non-negotiable sleep rules (Nightly)
1. **Nothing brighter than soft amber.** No pure white (`#FFF`) and no near-white fills anywhere in Nightly.
2. **No neon, no bright chrome reflections, no flashing.**
3. Largest bright area on screen at night is the LCD panel, and it is amber on near-black.
4. Glow effects in Nightly are limited to a faint amber `text-shadow` on LCD text.

---

## 2. Design tokens

Put these in `src/styles/tokens.css` and switch with `[data-theme="lightly"]` / `[data-theme="nightly"]` on `<html>` (keep the existing theme state; just map it to this attribute).

```css
:root,
[data-theme="lightly"] {
  /* page */
  --bg-page: linear-gradient(180deg, #EAF6F8 0%, #F5F9FA 55%, #E6F0F3 100%);
  --bg-bubbles: radial-gradient(circle at 20% 10%, rgba(120,210,225,.25) 0 18%, transparent 19%),
                radial-gradient(circle at 85% 30%, rgba(120,210,225,.18) 0 10%, transparent 11%);

  /* frosted plastic surfaces */
  --surface-glass: rgba(255,255,255,.55);
  --surface-glass-strong: rgba(255,255,255,.72);
  --glass-border: rgba(255,255,255,.85);
  --glass-edge: rgba(14,110,126,.14);
  --glass-blur: 18px;
  --glass-highlight: linear-gradient(180deg, rgba(255,255,255,.75) 0%, rgba(255,255,255,0) 45%);

  /* text */
  --text-primary: #13303A;
  --text-secondary: #4C6B75;
  --text-muted: #7C949B;

  /* accent: aqua */
  --accent: #2FA8BA;
  --accent-deep: #0E6E7E;
  --on-accent: #FFFFFF;

  /* LCD (classic MP3-player green-grey LCD) */
  --lcd-bg: #C7D6C0;
  --lcd-bg-shade: #B4C5AC;
  --lcd-text: #23331F;
  --lcd-ghost: rgba(35,51,31,.12);   /* unlit segments */
  --lcd-glow: none;

  /* holographic chip (Lightly only) */
  --holo: linear-gradient(110deg, #E6F7FF 0%, #F3E8FF 30%, #E8FFF4 60%, #FFF6E5 100%);

  /* controls */
  --slider-track: rgba(14,110,126,.15);
  --slider-fill: var(--accent);
  --chip-bg: rgba(255,255,255,.6);
  --chip-active-bg: var(--accent);
  --chip-active-text: #FFFFFF;

  --shadow-card: 0 10px 30px rgba(14,110,126,.12), inset 0 1px 0 rgba(255,255,255,.9);
}

[data-theme="nightly"] {
  --bg-page: linear-gradient(180deg, #0C0D10 0%, #0A0A0C 100%);
  --bg-bubbles: none;

  /* smoked plastic */
  --surface-glass: rgba(30,32,37,.72);
  --surface-glass-strong: rgba(36,38,44,.86);
  --glass-border: rgba(255,200,140,.06);
  --glass-edge: rgba(0,0,0,.5);
  --glass-blur: 14px;
  --glass-highlight: linear-gradient(180deg, rgba(255,220,180,.05) 0%, rgba(255,220,180,0) 40%);

  /* warm greys, never white */
  --text-primary: #CFC6B8;
  --text-secondary: #8E877C;
  --text-muted: #5E5952;

  /* accent: amber */
  --accent: #D98A33;
  --accent-deep: #A8661F;
  --on-accent: #1A1206;

  /* amber backlit LCD */
  --lcd-bg: #140E06;
  --lcd-bg-shade: #0F0A04;
  --lcd-text: #F2A84B;
  --lcd-ghost: rgba(242,168,75,.08);
  --lcd-glow: 0 0 6px rgba(242,168,75,.35);

  --holo: none;  /* holographic is Lightly-only */

  --slider-track: rgba(242,168,75,.18);   /* must stay visible */
  --slider-fill: #B87A35;
  --chip-bg: rgba(255,255,255,.04);
  --chip-active-bg: #6E4A1E;
  --chip-active-text: #F2C48A;

  --shadow-card: 0 10px 30px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,220,180,.04);
}
```

**Brightness check for Nightly:** the lightest colour allowed is `#F2C48A` (chip text) and `#F2A84B` (LCD). Search the codebase for `#fff`, `white`, `#f5`, `#ee` inside Nightly styles and replace them.

---

## 3. Typography

Load from Google Fonts:

```html
<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@400;500&family=Doto:wght@600;800&display=swap" rel="stylesheet">
```

| Role | Font | Use |
|---|---|---|
| Display / headings | **Unbounded** 500 | Page titles ("Tonight", "Sleep Lab"), app wordmark "STILL" |
| LCD / numbers | **Doto** 600–800 (dot-matrix) | Track name on LCD, timer, clock, CH numbers, volume % |
| Body / UI | keep current font | Descriptions, settings text, buttons |

```css
--font-display: "Unbounded", system-ui, sans-serif;
--font-lcd: "Doto", "VT323", ui-monospace, monospace;
```

- LCD text: `letter-spacing: .06em; text-transform: uppercase;` add `text-shadow: var(--lcd-glow)`.
- Headings: sentence case, weight 500, letter-spacing `-0.01em`.
- Don't use Doto for anything longer than ~30 characters.

---

## 4. Materials

### 4.1 Glass/plastic card (base for every card)

```css
.y2k-card {
  position: relative;
  background: var(--surface-glass);
  backdrop-filter: blur(var(--glass-blur)) saturate(140%);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(140%);
  border: 1px solid var(--glass-border);
  border-radius: 28px;
  box-shadow: var(--shadow-card);
  overflow: hidden;
}
.y2k-card::before {            /* the plastic top highlight */
  content: ""; position: absolute; inset: 0 0 auto 0; height: 55%;
  background: var(--glass-highlight);
  pointer-events: none;
}
```

### 4.2 Page background
`body { background: var(--bg-bubbles), var(--bg-page); background-attachment: fixed; }`
Lightly gets 2–3 large soft bubbles. Nightly gets none.

### 4.3 LCD panel

```css
.lcd {
  background: linear-gradient(180deg, var(--lcd-bg) 0%, var(--lcd-bg-shade) 100%);
  border-radius: 14px;
  box-shadow: inset 0 2px 6px rgba(0,0,0,.25), inset 0 0 0 1px rgba(0,0,0,.15);
  color: var(--lcd-text);
  font-family: var(--font-lcd);
  text-shadow: var(--lcd-glow);
  padding: 14px 16px;
}
```
Optional: faint 2px scanline (`repeating-linear-gradient` at 4% opacity). Lightly only.

---

## 5. Components

Map to existing files in brackets.

### 5.1 Tonight deck — the "player" [`TonightRitualDeck.tsx`]
Rename the page/tab label **Console → Tonight**.

Structure (top to bottom inside one `.y2k-card`):
1. **LCD panel** showing:
   - line 1: `CH 01` (left) · `▶ PLAY` / `❚❚ PAUSE` / `READY` (right), Doto 600, 13px
   - line 2: track name, Doto 800, 20px, **slow marquee** if it overflows (see Motion)
   - line 3: `TIMER 30:00` (left) · `VOL 68` (right), Doto 600, 13px
2. **Start Tonight button** — pill, 64px tall.
   - Lightly: aqua glass pill (`--accent` with glass highlight), white text.
   - Nightly: **amber outline only** — `background: transparent; border: 1.5px solid #8A5A22; color: #F2A84B;` No solid fill. This fixes the old glare issue.
   - Icon: a small CD glyph that spins while playing.
3. **Sleep timer** — 4 segmented "hardware" buttons in a recessed tray (`inset` shadow). Active = `--chip-active-bg`. Labels: `15`, `30`, `60`, `END` in Doto.
4. **Volume** — slider styled as a hardware fader: 6px track (`--slider-track`), fill `--slider-fill`, thumb = 22px rounded pill with a horizontal grip line. Must be clearly visible in Nightly.

### 5.2 Channel cards → CD cases [`ConsoleHomePage.tsx` channel list]
- Card with a **thin left "spine"** (8px wide strip) showing `CH 01` rotated 90°, Doto.
- Left of title: a 44px **disc thumbnail** (concentric circles: outer ring, label ring, centre hole). Lightly: iridescent (`--holo`). Nightly: flat `#2A2622` with amber hairline ring.
- Title in body font 500, subtitle in `--text-secondary`.
- Footer: category · duration, and the Save/Saved chip.
- **Playing** state: disc thumbnail spins slowly (8s/rotation), spine turns `--accent`.

### 5.3 Chips and badges ("Saved", "Playing", "Ready")
- Lightly: `background: var(--holo); border: 1px solid rgba(255,255,255,.9); color: var(--accent-deep);`
- Nightly: `background: rgba(242,168,75,.10); color: #E8A65A; border: 1px solid rgba(242,168,75,.18);`
- Pill, 24px tall, 11px Doto uppercase.

### 5.4 Mini player [`FloatingMediaPlayer.tsx`]
- Looks like a **slim MP3 player** docked above the tab bar: `.y2k-card` with a small inline LCD strip (track name marquee + `29:54 LEFT`).
- Play/pause button: round glass button. Nightly: amber outline, **never white fill**.

### 5.5 Bedside screen [`BedsideBlindOverlay.tsx`]
- Full-screen near-black (`#07070A` in both themes; bedside is always night).
- **Alarm-clock radio**: big clock in Doto 800, 88px, `#F2A84B`, `text-shadow: 0 0 10px rgba(242,168,75,.3)`, with unlit "ghost" segments behind (`--lcd-ghost`, render `88:88` underneath).
- Under it: track name (Doto 600, 16px) and `TIMER 29:58 LEFT`.
- Volume and timer controls at the bottom at **60% opacity** until touched.
- Pause / Exit: amber outline pills.

### 5.6 Header and tab bar [`App.tsx` / AppShell]
- Wordmark **STILL** in Unbounded 500 + a tiny four-point sparkle (✦ as SVG, 8px) top-right of the "L". Lightly: aqua. Nightly: `#6E4A1E`.
- Theme switch: a small **hardware toggle** (sun/moon) in a recessed tray.
- Tab bar: frosted strip. Active tab = glass "button pressed in" look (inset shadow) + accent icon. Labels: **Tonight · Sleep Lab · Sources · Saved · Settings**.

### 5.7 Settings switches [`SettingsPage.tsx`]
- Keep the current switch behaviour and `role="switch"`.
- Restyle as a **jelly/candy switch** in Lightly (aqua glossy track) and **smoked switch with amber knob dot** in Nightly.

---

## 6. Decoration (use sparingly)

- **Sparkles:** 4-point star SVG, max 3 per screen, 6–10px, Lightly only (Nightly: 1 max, at 30% opacity).
- **Orbit lines:** one thin elliptical ring behind the Tonight deck in Lightly (`stroke: rgba(14,110,126,.12)`).
- **No** pixel-art sprites, flames, tribal, chrome text effects, rainbow gradients, or WordArt.

---

## 7. Motion

| Element | Motion | Spec |
|---|---|---|
| LCD track marquee | scroll left when text overflows | 40px/s, 2s pause at each end, `prefers-reduced-motion` → static with ellipsis |
| CD icon / disc thumbnail | rotate while playing | 8s linear infinite; pause → ease to stop over 600ms |
| Start button press | "click-in" | `transform: translateY(1px) scale(.98)`, inset shadow, 120ms |
| Theme switch | crossfade | 400ms, no flash of white |
| Page change | keep current fade, max 200ms | |

Respect `prefers-reduced-motion: reduce` for all of the above.

---

## 8. Sound (optional, uses existing "Button click sound" setting)

- Click: short soft plastic "tick" (like an MP3 player button), −24 dB, 30ms.
- No startup chime at night. In Lightly, an optional 0.6s soft "Aero" chime on first open of the day.

---

## 9. Accessibility

- Body text contrast ≥ 4.5:1 in both themes (check `--text-secondary` on glass in Lightly).
- LCD text ≥ 14px except the small status line (13px minimum).
- All animated elements honour `prefers-reduced-motion`.
- Don't rely on holographic colour alone for state; keep the text label ("Saved").

---

## 10. Implementation checklist for Antigravity

1. Add `tokens.css` (section 2) and the Google Fonts link (section 3).
2. Map the existing Lightly/Nightly state to `data-theme` on `<html>`.
3. Create `.y2k-card` and `.lcd` utility classes (section 4) and apply them to existing cards. **No layout changes.**
4. Rebuild the Tonight deck top as the LCD + Start + timer tray + fader (5.1).
5. Restyle channel cards as CD cases (5.2), chips (5.3), mini player (5.4).
6. Restyle bedside screen as the amber alarm clock (5.5).
7. Rename tab/page "Console" → "Tonight" (5.1, 5.6).
8. Audit Nightly for any white or near-white fill and remove it (section 1 rules).
9. Add motion (section 7) with reduced-motion fallbacks.
10. Test at 375px and 320px width in both themes.

**Done when:** in Nightly at minimum screen brightness, the only bright thing is the amber LCD, and the app still has exactly the same screens and features as before.
