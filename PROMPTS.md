# Stitch-Optimized Prompts — STILL Minimalist Sleep Console

Project ID: `5774823776032749188`  
Design System: `Acoustic Functionalism` (`assets/25374ec2436a46048533eac596af8e8f`)

---

## Screen 1: Sleep Console & Discovery Home (`home`) — Lightly Polarity

```markdown
A minimalist, industrial-precision sleep console web application designed to help people fall asleep quickly through music, calm broadcasts, and extracted video audio from Spotify, YouTube, and Apple Music, with offline downloads and tactile mechanical buttons throughout.

**DESIGN SYSTEM (REQUIRED):**
- Platform: Web, Desktop-first
- Theme: Lightly mode — Warm Industrial Minimalism with Tactile Mechanical Skeuomorphism (Dieter Rams / Teenage Engineering aesthetic)
- Background: Warm Alabaster (#F6F4EF) matte console chassis
- Surface Raised (Keycaps & Cards): Pure Chalk (#FFFFFF) with 1px Warm Taupe (#D5CFC3) border and crisp mechanical bottom-lip bezel shadow
- Surface Recessed (Wells, Troughs & Readouts): Stone Putty (#E8E4DC) with subtle inset top shadow and 1px Warm Taupe (#D5CFC3) border
- Primary Ink: Deep Midnight (#0D111A) for typography, active icons, and hardware markings
- Secondary Ink: Slate Charcoal (#5A5E6B) for telemetry labels and inactive states
- Active LED Accent: Warm Amber (#C97B3A) pinhole diode for live playback and sleep timer active state
- Offline-Ready LED Accent: Muted Sage (#3E7B5E) pinhole diode for downloaded offline audio and connected platforms
- Typography: Space Grotesk for headings and mode labels, Inter for clean descriptions, JetBrains Mono for tabular timers, frequencies (Hz), and engineering silkscreen labels
- Buttons: Tactile mechanical keycap buttons (4px rounded corners, 1px hairline border, crisp 2px bottom bezel edge that depresses downward on click)

**Page Structure:**
1. **Top Console Bar:** Minimal hardware header featuring the `STILL` wordmark on the left, mechanical keycap navigation tabs (`Console`, `Sources`, `Offline Vault`) in the center, and on the right a tactile `KEY CLICK` toggle keycap, an `OFFLINE` status indicator with Muted Sage (#3E7B5E) LED, and a physical two-position **LIGHTLY / NIGHTLY** mechanical rocker switch showing Warm Alabaster (#F6F4EF) vs Deep Midnight (#0D111A) polarity.
2. **Hero Quick Sleep Deck:** Centered precision console bay with a recessed Stone Putty (#E8E4DC) telemetry readout displaying the active track title, source badge (`Spotify` / `YouTube` / `Apple Music`), minimal calm waveform bars, a large JetBrains Mono countdown timer (`24:18`), and a 4-7-8 breathing cadence bar. Below the readout, arrange a row of raised Pure Chalk (#FFFFFF) mechanical transport keycaps (`PREV`, `PLAY / PAUSE` with Warm Amber #C97B3A LED, `NEXT`, `BREATHE`, `VIDEO AUDIO`), a segmented sleep timer keycap bank (`15M`, `30M`, `45M`, `60M`, `∞`), and two horizontal recessed fader troughs with ribbed mechanical thumb sliders for `MASTER VOLUME` and `LOW-PASS WARMTH (Hz)`.
3. **Content Filter & Search Strip:** Mechanical segmented tab trough (`All`, `Music`, `Broadcast`, `Video Audio`), platform source filter keycaps (`All Sources`, `Spotify`, `YouTube`, `Apple Music`), and a recessed search input field.
4. **Curated Sleep Rack:** Clean modular list/grid of 8 sleep tracks across Music, Broadcast, and Video Audio. Each row/card displays a JetBrains Mono channel index (`01`–`08`), track title and creator, content type badge, source platform badge (`Spotify`, `YouTube`, `Apple Music`), frequency and size telemetry (`432 Hz · 18.4 MB`), a raised mechanical `PLAY` keycap, and a raised mechanical `OFFLINE` download keycap (showing a Muted Sage #3E7B5E LED when cached offline).
```

---

## Screen 2: Connected Sources & Import Hub (`sources`) — Nightly Polarity

```markdown
A minimalist, low-glare Nightly-mode connected sources and cross-platform audio import console for a sleep application, allowing users to connect Spotify, YouTube, and Apple Music accounts and extract video audio, music, or broadcasts for offline sleep playback using tactile mechanical buttons.

**DESIGN SYSTEM (REQUIRED):**
- Platform: Web, Desktop-first
- Theme: Nightly mode — exact opposite polarity to Lightly mode, maintaining Warm Industrial Minimalism and Tactile Mechanical Skeuomorphism
- Background: Deep Midnight (#0D111A) matte anodized chassis
- Surface Raised (Keycaps & Cards): Midnight Keycap (#151B28) with 1px Steel Hairline (#252E42) border and crisp dark mechanical bottom bezel shadow
- Surface Recessed (Wells & Troughs): Deep Well (#080B12) with subtle inset depth and 1px Steel Hairline (#252E42) border
- Primary Ink: Warm Alabaster (#F6F4EF) for headings, active labels, and keycap legends
- Secondary Ink: Cool Slate (#8E96A8) for telemetry labels and inactive states
- Active LED Accent: Warm Amber (#E08E4B) pinhole diode for live extraction or active playback
- Connected LED Accent: Muted Sage (#529977) pinhole diode for linked platform accounts and cached tracks
- Typography: Space Grotesk for headings, Inter for descriptions, JetBrains Mono for tabular counts, URLs, and hardware silkscreen labels
- Buttons: Tactile mechanical keycap buttons (4px rounded corners, crisp bottom bezel lip)

**Page Structure:**
1. **Top Console Bar:** Same hardware navigation header (`STILL` wordmark, `Console`, `Sources` active keycap, `Offline Vault`, `KEY CLICK` toggle, `OFFLINE` LED) with the physical **LIGHTLY / NIGHTLY** mechanical rocker switch set to **NIGHTLY** (#0D111A).
2. **Platform Connection Deck:** Three equal-width hardware bay cards arranged in a 3-column grid for **Spotify** (`Music & Sleep Playlists`), **YouTube** (`Video Audio Extraction & Ambient Streams`), and **Apple Music** (`Spatial Sleep Audio & Radio Broadcasts`). Each bay features a pinhole status LED (Muted Sage #529977 when linked), synced track counter in JetBrains Mono, last sync timestamp, and a raised mechanical `CONNECTED / LINK ACCOUNT` toggle keycap.
3. **Direct Link & Video-Audio Extractor Bay:** Recessed Deep Well (#080B12) module with a URL input field (`Paste Spotify, YouTube, or Apple Music link...`), a mechanical format selector (`Music`, `Broadcast`, `Video Audio`), an `Auto-Download Offline` mechanical toggle keycap, and a prominent raised `IMPORT & EXTRACT` mechanical action keycap.
4. **Synced Cross-Platform Library Rack:** Compact tactile list of imported and synced tracks across Spotify, YouTube, and Apple Music with source filter keycaps and one-tap mechanical `PLAY` and `SAVE OFFLINE` buttons.
```

---

## Screen 3: Offline Vault & Storage Manager (`offline`) — Lightly Polarity

```markdown
A minimalist, distraction-free offline audio vault and storage manager for a tactile sleep app, letting users manage downloaded music, broadcasts, and extracted video audio for zero-network airplane-mode sleep playback using mechanical controls.

**DESIGN SYSTEM (REQUIRED):**
- Platform: Web, Desktop-first
- Theme: Lightly mode — Warm Industrial Minimalism with Tactile Mechanical Skeuomorphism
- Background: Warm Alabaster (#F6F4EF) matte console chassis
- Surface Raised (Keycaps & Cards): Pure Chalk (#FFFFFF) with 1px Warm Taupe (#D5CFC3) border and crisp mechanical bottom-lip bezel shadow
- Surface Recessed (Wells & Meters): Stone Putty (#E8E4DC) with subtle inset shadow and 1px Warm Taupe (#D5CFC3) border
- Primary Ink: Deep Midnight (#0D111A) for primary text and active controls
- Secondary Ink: Slate Charcoal (#5A5E6B) for storage units and metadata
- Active LED Accent: Warm Amber (#C97B3A) pinhole diode
- Offline-Ready LED Accent: Muted Sage (#3E7B5E) pinhole diode for verified offline-cached files
- Typography: Space Grotesk for headings, Inter for descriptions, JetBrains Mono for storage telemetry (MB), durations, and hardware labels
- Buttons: Tactile mechanical keycap buttons (4px rounded corners, crisp bottom bezel)

**Page Structure:**
1. **Top Console Bar:** Same hardware navigation header (`STILL` wordmark, `Console`, `Sources`, `Offline Vault` active keycap, `KEY CLICK` toggle, `OFFLINE` LED) with the **LIGHTLY / NIGHTLY** mechanical rocker switch set to **LIGHTLY** (#F6F4EF).
2. **Recessed Storage Telemetry Bay:** Wide recessed Stone Putty (#E8E4DC) chassis panel displaying total cached storage (`142.8 MB / 2,048 MB`), a segmented horizontal meter breaking down **Music**, **Broadcast**, and **Video Audio** usage, a master **AIRPLANE OFFLINE MODE** mechanical rocker switch, and raised Pure Chalk (#FFFFFF) action keycaps (`DOWNLOAD ALL`, `CLEAR CACHE`).
3. **Offline-Ready Track Rack:** Clean list of cached sleep tracks playable with zero network connection. Each row displays channel index, track title and creator, source badge (`Spotify`, `YouTube`, `Apple Music`), content type badge, verified Muted Sage (#3E7B5E) offline LED, file size (`24.6 MB`), mechanical `PLAY OFFLINE` keycap, and mechanical `REMOVE` keycap.
4. **Quick Queue for Offline Download:** Secondary compact rack below showing uncached tracks from connected platforms ready for one-tap mechanical download.
```
