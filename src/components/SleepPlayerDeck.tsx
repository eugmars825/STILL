import React from 'react';
import { Film, Headphones, Pause, Play, SkipBack, SkipForward, Wind } from 'lucide-react';
import {
 CATEGORY_LABELS,
 PLATFORM_LABELS,
 PLATFORM_SHORT_CODES,
 TIMER_PRESETS,
} from '../data/mockData';
import type { BreathingProtocol, SleepTrack } from '../types/sleep';
import { formatDurationClock } from '../utils/formatters';
import { MechanicalButton } from './MechanicalButton';
import { StatusLed } from './StatusLed';
import { formatVolumeForDisplay } from '../utils/nativePlatform';

interface SleepPlayerDeckProps {
 readonly currentTrack: SleepTrack | undefined;
 readonly isPlaying: boolean;
 readonly isOfflineCached: boolean;
 readonly elapsedSec: number;
 readonly volume: number;
 readonly warmthHz: number;
 readonly videoAudioOnly: boolean;
 readonly activeTimerMin: number;
 readonly remainingTimerSec: number;
 readonly currentBreathing: BreathingProtocol;
 readonly breathingPhase: {
 readonly phase: string;
 readonly secondsLeft: number;
 readonly progress: number;
 };
 readonly onTogglePlay: () => void;
 readonly onPrevTrack: () => void;
 readonly onNextTrack: () => void;
 readonly onVolumeChange: (val: number) => void;
 readonly onWarmthChange: (hz: number) => void;
 readonly onSelectTimer: (minutes: number) => void;
 readonly onCycleBreathing: () => void;
 readonly onToggleVideoAudioOnly: () => void;
}

const WAVEFORM_BARS = [24, 42, 68, 52, 85, 62, 38, 74, 90, 56, 44, 70, 50, 32, 60, 40] as const;

export const SleepPlayerDeck: React.FC<SleepPlayerDeckProps> = ({
 currentTrack,
 isPlaying,
 isOfflineCached,
 elapsedSec,
 volume,
 warmthHz,
 videoAudioOnly,
 activeTimerMin,
 remainingTimerSec,
 currentBreathing,
 breathingPhase,
 onTogglePlay,
 onPrevTrack,
 onNextTrack,
 onVolumeChange,
 onWarmthChange,
 onSelectTimer,
 onCycleBreathing,
 onToggleVideoAudioOnly,
}) => {
 const timerReadout = activeTimerMin < 0 ? 'ENDLESS': formatDurationClock(remainingTimerSec);

 return (
 <section
 aria-label="Active Sleep Console Supporting Pane"
 className="rounded-[28px] bg-surface p-4 shadow-keycap transition-colors duration-200 dark:bg-night-surface dark:shadow-keycap-dark md:p-6"
 >
 <div className="flex flex-col gap-5 md:grid md:grid-cols-12 md:gap-6 xl:flex xl:flex-col">
 {/* Recessed M3 Surface Container Display Well */}
 <div className="flex flex-col justify-between rounded-2xl bg-recessed p-4 shadow-recessed dark:bg-night-recessed dark:shadow-recessed-dark md:col-span-7 xl:col-span-12">
 <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
 <div className="flex flex-wrap items-center gap-2.5">
 <StatusLed
 tone={isPlaying ? 'amber': 'idle'}
 pulse={isPlaying}
 label={isPlaying ? 'ACTIVE OUTPUT': 'STANDBY'}
 />
 {isOfflineCached ? (
 <StatusLed tone="sage"label="OFFLINE READY"/>
 ) : null}
 </div>

 <div className="flex flex-wrap items-center gap-2 font-sans text-xs uppercase tracking-wider text-ink-muted dark:text-night-ink-muted">
 {currentTrack ? (
 <>
 <span className="rounded-full bg-surface px-2.5 py-0.5 text-ink dark:bg-night-surface dark:text-night-ink">
 CH {currentTrack.channelIndex}
 </span>
 <span>{PLATFORM_LABELS[currentTrack.source]}</span>
 <span>·</span>
 <span>{CATEGORY_LABELS[currentTrack.category]}</span>
 </>
 ) : null}
 </div>
 </div>

 <div className="my-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
 <div className="min-w-0 max-w-prose flex-1">
 <p className="font-sans text-xs uppercase tracking-widest text-ink-muted dark:text-night-ink-muted">
 {currentTrack
 ? `${PLATFORM_SHORT_CODES[currentTrack.source]} // ${currentTrack.frequencyTag}`
 : 'NO SIGNAL'}
 </p>
 <h2 className="mt-1 truncate font-display text-2xl leading-tight tracking-tight text-ink dark:text-night-ink sm:text-3xl">
 {currentTrack?.title ?? 'Select a sleep stream'}
 </h2>
 <p className="mt-1 line-clamp-2 text-sm text-ink-muted dark:text-night-ink-muted">
 {currentTrack?.creator} — {currentTrack?.description}
 </p>
 </div>

 <div className="shrink-0 text-left sm:text-right">
 <span className="block font-sans text-xs uppercase tracking-widest text-ink-muted dark:text-night-ink-muted">
 SLEEP TIMER
 </span>
 <span className="font-display text-3xl tabular-nums leading-none tracking-tight text-ink dark:text-night-ink sm:text-4xl">
 {timerReadout}
 </span>
 </div>
 </div>

 {/* Calm Acoustic Bars + Breathing Pacer */}
 <div className="space-y-3 pt-3">
 <div className="flex items-end justify-between gap-3">
 <div className="flex h-8 flex-1 items-end gap-1"aria-hidden="true">
 {WAVEFORM_BARS.map((heightPct, idx) => {
 const activeHeight = isPlaying
 ? Math.max(18, (heightPct + ((elapsedSec + idx) % 5) * 8) % 95)
 : Math.round(heightPct * 0.3);
 return (
 <span
 key={idx}
 style={{ height: `${activeHeight}%`}}
 className={`flex-1 rounded-full transition-all duration-500 ${
 isPlaying
 ? 'bg-ink/75 dark:bg-night-ink/80'
 : 'bg-ink-muted/30 dark:bg-night-ink-muted/25'
 }`}
 />
 );
 })}
 </div>
 <span className="font-sans text-sm tabular-nums text-ink-muted dark:text-night-ink-muted">
 {formatDurationClock(elapsedSec)} / {formatDurationClock(currentTrack?.durationSec ?? 0)}
 </span>
 </div>

 <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas/75 px-3 py-2 dark:bg-night-canvas/75">
 <div className="flex items-center gap-2">
 <StatusLed
 tone={currentBreathing.id === 'off'? 'idle': 'amber'}
 pulse={currentBreathing.id !== 'off'}
 />
 <span className="font-sans text-sm uppercase tracking-wider text-ink dark:text-night-ink">
 BREATHE {currentBreathing.label}: {breathingPhase.phase}
 {breathingPhase.secondsLeft > 0 ? `(${breathingPhase.secondsLeft}s)`: ''}
 </span>
 </div>
 <div className="h-2 w-24 overflow-hidden rounded-full bg-recessed dark:bg-night-recessed">
 <div
 style={{ width: `${Math.round(breathingPhase.progress * 100)}%`}}
 className="h-full rounded-full bg-led-amber transition-all duration-700 dark:bg-night-led-amber"
 />
 </div>
 </div>
 </div>
 </div>

 {/* Mechanical Transport Keys, Timer Bank & Faders */}
 <div className="flex flex-col justify-between gap-4 md:col-span-5 xl:col-span-12">
 {/* Transport Mechanical Keycaps */}
 <div>
 <span className="mb-2 block font-sans text-xs uppercase tracking-widest text-ink-muted dark:text-night-ink-muted">
 TRANSPORT DECK
 </span>
 <div className="flex flex-wrap items-center gap-2">
 <MechanicalButton
 shape="rounded"
 onClick={onPrevTrack}
 ariaLabel="Previous track"
 title="Previous track"
 >
 <SkipBack className="h-4 w-4"/>
 </MechanicalButton>

 <MechanicalButton
 onClick={onTogglePlay}
 variant="primary"
 shape="rounded"
 size="lg"
 active={isPlaying}
 ledTone={isPlaying ? 'amber': 'idle'}
 ledPulse={isPlaying}
 className="flex-1"
 ariaLabel={isPlaying ? 'Pause sleep audio': 'Play sleep audio'}
 >
 {isPlaying ? <Pause className="h-4 w-4"/> : <Play className="h-4 w-4"/>}
 <span>{isPlaying ? 'PAUSE': 'SLEEP PLAY'}</span>
 </MechanicalButton>

 <MechanicalButton
 shape="rounded"
 onClick={onNextTrack}
 ariaLabel="Next track"
 title="Next track"
 >
 <SkipForward className="h-4 w-4"/>
 </MechanicalButton>
 </div>
 </div>

 {/* Mode Switches: Breathing & Video-Audio Isolation */}
 <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
 <MechanicalButton
 size="sm"
 variant={currentBreathing.id !== 'off'? 'tonal': 'keycap'}
 active={currentBreathing.id !== 'off'}
 ledTone={currentBreathing.id !== 'off'? 'amber': 'idle'}
 onClick={onCycleBreathing}
 fullWidth
 title="Cycle sleep breathing cadence"
 >
 <Wind className="h-4 w-4"/>
 <span>PACER: {currentBreathing.label}</span>
 </MechanicalButton>

 <MechanicalButton
 size="sm"
 variant={videoAudioOnly ? 'subtle': 'keycap'}
 active={videoAudioOnly}
 ledTone={videoAudioOnly ? 'sage': 'idle'}
 onClick={onToggleVideoAudioOnly}
 fullWidth
 title="Strip screen video and output pure low-power sleep audio"
 >
 {videoAudioOnly ? <Headphones className="h-4 w-4"/> : <Film className="h-4 w-4"/>}
 <span>{videoAudioOnly ? 'AUDIO ONLY': 'AV SYNC'}</span>
 </MechanicalButton>
 </div>

 {/* Sleep Timer Segmented Keycap Bank */}
 <div>
 <span className="mb-2 block font-sans text-xs uppercase tracking-widest text-ink-muted dark:text-night-ink-muted">
 AUTO-FADEOUT TIMER
 </span>
 <div className="grid grid-cols-5 gap-1.5 rounded-full bg-recessed p-1.5 shadow-recessed dark:bg-night-recessed dark:shadow-recessed-dark">
 {TIMER_PRESETS.map((preset) => {
 const isSelected = activeTimerMin === preset.minutes;
 return (
 <MechanicalButton
 key={preset.label}
 size="xs"
 variant={isSelected ? 'tonal': 'keycap'}
 active={isSelected}
 ledTone={isSelected ? 'amber': undefined}
 onClick={() => onSelectTimer(preset.minutes)}
 fullWidth
 >
 {preset.label}
 </MechanicalButton>
 );
 })}
 </div>
 </div>

 {/* Ribbed Mechanical Faders */}
 <div className="grid grid-cols-1 gap-3 rounded-2xl bg-surface-low p-3.5 dark:bg-night-surface-low sm:grid-cols-2">
 <label className="flex flex-col gap-1.5">
 <span className="flex items-center justify-between font-sans text-xs uppercase tracking-wider text-ink-muted dark:text-night-ink-muted">
 <span>LEVEL</span>
 <span className="text-sm tabular-nums text-ink dark:text-night-ink">
 {formatVolumeForDisplay(volume)}
 </span>
 </span>
 <input
 type="range"
 min={0}
 max={100}
 value={Math.round(volume * 100)}
 onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
 className="mech-fader w-full"
 aria-label="Master sleep volume"
 />
 </label>

 <label className="flex flex-col gap-1.5">
 <span className="flex items-center justify-between font-sans text-xs uppercase tracking-wider text-ink-muted dark:text-night-ink-muted">
 <span>WARMTH LP</span>
 <span className="text-sm tabular-nums text-ink dark:text-night-ink">
 {warmthHz} Hz
 </span>
 </span>
 <input
 type="range"
 min={220}
 max={3200}
 step={20}
 value={warmthHz}
 onChange={(e) => onWarmthChange(Number(e.target.value))}
 className="mech-fader w-full"
 aria-label="Low-pass warmth cutoff frequency"
 />
 </label>
 </div>
 </div>
 </div>
 </section>
 );
};

export default SleepPlayerDeck;
