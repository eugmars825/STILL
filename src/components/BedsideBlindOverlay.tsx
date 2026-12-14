import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TIMER_PRESETS } from '../data/mockData';
import type { AudioErrorState, BedsideScreenMode, SleepTrack } from '../types/sleep';
import { isRadioStreamTrack } from '../utils/bookmarks';
import { formatDurationClock } from '../utils/formatters';
import { formatVolumeForDisplay, setNativeKeepScreenOn } from '../utils/nativePlatform';
import type { LiveRadioMeta } from '../utils/radioEngine';
import { AudioErrorStrip } from './AudioErrorStrip';
import { CdDiscGlyph } from './CdDiscGlyph';
import { HardwareFader } from './HardwareFader';

interface BedsideBlindOverlayProps {
  readonly open: boolean;
  readonly skipEntranceFade?: boolean;
  readonly currentTrack: SleepTrack | undefined;
  readonly isPlaying: boolean;
  readonly isBuffering?: boolean;
  readonly volume: number;
  readonly activeTimerMin: number;
  readonly remainingTimerSec: number;
  readonly isShort?: boolean;
  readonly isExpandedPlus?: boolean;
  readonly bedsideScreenMode?: BedsideScreenMode;
  readonly audioError?: AudioErrorState | null;
  readonly onTogglePlay: () => void;
  readonly onSelectTimer: (minutes: number) => void;
  readonly onExtend15Min: () => void;
  readonly onVolumeChange: (nextVol: number) => void;
  readonly onRetryError?: () => void;
  readonly onResaveError?: () => void;
  readonly onPlayOriginalError?: () => void;
  readonly onDismissError?: () => void;
  readonly onClose: () => void;
  readonly liveRadioMeta?: LiveRadioMeta | null;
  /** Set while YouTube/Spotify plays in its own app: shows that countdown instead of STILL's controls. */
  readonly externalSession?: { readonly label: string; readonly remainingSec: number | null } | null;
  readonly externalMediaSilent?: boolean;
  readonly onSwitchToYouTubeBedside?: () => void;
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

const DEEP_DIM_IDLE_MS = 5 * 60 * 1000;
const OLED_SHIFT_INTERVAL_MS = 60 * 1000;

function getClockParts(): { digits: string; meridiem: string } {
  const now = new Date();
  const rawHours = now.getHours();
  const meridiem = rawHours >= 12 ? 'PM' : 'AM';
  const h12 = rawHours % 12 || 12;
  const hh = String(h12).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return { digits: `${hh}:${mm}`, meridiem };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const BedsideBlindOverlay: React.FC<BedsideBlindOverlayProps> = ({
  open,
  skipEntranceFade = false,
  currentTrack,
  isPlaying,
  isBuffering = false,
  volume,
  activeTimerMin,
  remainingTimerSec,
  isShort = false,
  isExpandedPlus = false,
  bedsideScreenMode = 'keep-on',
  audioError = null,
  onTogglePlay,
  onSelectTimer,
  onExtend15Min,
  onVolumeChange,
  onRetryError,
  onResaveError,
  onPlayOriginalError,
  onDismissError,
  onClose,
  liveRadioMeta = null,
  externalSession = null,
  externalMediaSilent = false,
  onSwitchToYouTubeBedside,
}) => {
  const [clock, setClock] = useState<{ digits: string; meridiem: string }>(() => getClockParts());
  const [feedback, setFeedback] = useState<string>('Tap the clock to pause · double tap for +15 min');
  const [controlsAwake, setControlsAwake] = useState<boolean>(false);
  const [deepDimmed, setDeepDimmed] = useState<boolean>(false);
  const [clockOffset, setClockOffset] = useState<{ readonly x: number; readonly y: number }>({
    x: 0,
    y: 0,
  });
  const [isClosing, setIsClosing] = useState<boolean>(false);

  const lastTapRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const wakeTimerRef = useRef<number | null>(null);
  const deepDimTimerRef = useRef<number | null>(null);
  const pausedReleaseTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const pauseBtnRef = useRef<HTMLButtonElement | null>(null);

  const scheduleDeepDim = useCallback(() => {
    if (deepDimTimerRef.current !== null) {
      window.clearTimeout(deepDimTimerRef.current);
    }
    deepDimTimerRef.current = window.setTimeout(() => {
      deepDimTimerRef.current = null;
      setDeepDimmed(true);
    }, DEEP_DIM_IDLE_MS);
  }, []);

  const wakeControlsBriefly = useCallback(() => {
    setControlsAwake(true);
    scheduleDeepDim();
    if (wakeTimerRef.current !== null) {
      window.clearTimeout(wakeTimerRef.current);
    }
    wakeTimerRef.current = window.setTimeout(() => {
      wakeTimerRef.current = null;
      setControlsAwake(false);
    }, 6000);
  }, [scheduleDeepDim]);

  const releaseWakeLock = useCallback(() => {
    setNativeKeepScreenOn(false);
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    if (sentinel && !sentinel.released) {
      void sentinel.release().catch(() => {
        // Ignore wake lock release errors
      });
    }
  }, []);

  const requestWakeLock = useCallback(() => {
    if (bedsideScreenMode !== 'keep-on' || !open || document.visibilityState !== 'visible') {
      return;
    }
    setNativeKeepScreenOn(true);
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }
    const navWithWake = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!navWithWake.wakeLock) return;
    void navWithWake.wakeLock
      .request('screen')
      .then((sentinel) => {
        if (!open || bedsideScreenMode !== 'keep-on') {
          void sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
      })
      .catch(() => {
        // Silently ignore if OS denies wake lock (low battery, etc.)
      });
  }, [open, bedsideScreenMode]);

  // Body scroll lock, clock tick, deep-dim timer, and A8 Pause button focus on open
  useEffect(() => {
    if (!open) return undefined;
    setIsClosing(false);
    setControlsAwake(false);
    setDeepDimmed(false);
    setClockOffset({ x: 0, y: 0 });
    scheduleDeepDim();

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const updateClock = () => setClock(getClockParts());
    updateClock();
    const timer = window.setInterval(updateClock, 15000);

    const focusRaf = window.requestAnimationFrame(() => {
      pauseBtnRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(focusRaf);
      window.clearInterval(timer);
      if (deepDimTimerRef.current !== null) {
        window.clearTimeout(deepDimTimerRef.current);
        deepDimTimerRef.current = null;
      }
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [open, scheduleDeepDim]);

  // A2: Screen Wake Lock lifecycle (acquire on open, release on exit/hidden/long pause, re-acquire on visible)
  useEffect(() => {
    if (!open || bedsideScreenMode !== 'keep-on') {
      releaseWakeLock();
      return undefined;
    }

    requestWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
      } else {
        releaseWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseWakeLock();
    };
  }, [open, bedsideScreenMode, requestWakeLock, releaseWakeLock]);

  // A2: Release wake lock if paused longer than the active timer duration
  useEffect(() => {
    if (pausedReleaseTimerRef.current !== null) {
      window.clearTimeout(pausedReleaseTimerRef.current);
      pausedReleaseTimerRef.current = null;
    }
    if (!open || bedsideScreenMode !== 'keep-on') return undefined;

    if (isPlaying) {
      if (!wakeLockRef.current) {
        requestWakeLock();
      }
      return undefined;
    }

    const releaseDelayMs =
      activeTimerMin > 0 ? activeTimerMin * 60 * 1000 : 30 * 60 * 1000;
    pausedReleaseTimerRef.current = window.setTimeout(() => {
      pausedReleaseTimerRef.current = null;
      releaseWakeLock();
    }, releaseDelayMs);

    return () => {
      if (pausedReleaseTimerRef.current !== null) {
        window.clearTimeout(pausedReleaseTimerRef.current);
        pausedReleaseTimerRef.current = null;
      }
    };
  }, [open, isPlaying, activeTimerMin, bedsideScreenMode, requestWakeLock, releaseWakeLock]);

  // A4: OLED burn-in protection — shift ONLY the clock block within ±8px X / ±6px Y every 60s
  useEffect(() => {
    if (!open || prefersReducedMotion()) {
      setClockOffset({ x: 0, y: 0 });
      return undefined;
    }
    const interval = window.setInterval(() => {
      const nextX = Math.floor(Math.random() * 17) - 8; // -8..8
      const nextY = Math.floor(Math.random() * 13) - 6; // -6..6
      setClockOffset({ x: nextX, y: nextY });
    }, OLED_SHIFT_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [open]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current !== null) window.clearTimeout(singleTapTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (wakeTimerRef.current !== null) window.clearTimeout(wakeTimerRef.current);
      if (deepDimTimerRef.current !== null) window.clearTimeout(deepDimTimerRef.current);
      if (pausedReleaseTimerRef.current !== null) window.clearTimeout(pausedReleaseTimerRef.current);
      releaseWakeLock();
    };
  }, [releaseWakeLock]);

  if (!open) return null;

  const handleRequestClose = () => {
    if (isClosing) return;
    releaseWakeLock();
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, 200);
  };

  // A3: First tap while deeply dimmed ONLY restores brightness (never pauses or activates buttons)
  const handleShellPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    scheduleDeepDim();
    if (deepDimmed) {
      setDeepDimmed(false);
      e.stopPropagation();
      e.preventDefault();
    }
  };

  const handleShellKeyDownCapture = (e: React.KeyboardEvent<HTMLDivElement>) => {
    scheduleDeepDim();
    if (deepDimmed) {
      setDeepDimmed(false);
      if (e.key !== 'Escape') {
        e.stopPropagation();
        e.preventDefault();
      }
    }
  };

  const safeVolumePct = Number.isFinite(volume)
    ? Math.round(Math.max(0, Math.min(1, volume)) * 100)
    : 68;
  const volumeLabel = formatVolumeForDisplay(volume);

  const safeRemainingSec = Number.isFinite(remainingTimerSec) ? Math.max(0, remainingTimerSec) : 0;

  const externalLabel = externalSession
    ? externalSession.label === 'STILL layers'
      ? 'LAYERS'
      : `${externalSession.label.toUpperCase()} APP`
    : '';
  const isRadio = isRadioStreamTrack(currentTrack);
  const timerReadout = externalSession
    ? externalSession.remainingSec !== null
      ? `${externalLabel} · STOPS IN ${formatDurationClock(Math.max(0, externalSession.remainingSec))}`
      : `${externalLabel} · NO SLEEP TIMER`
    : activeTimerMin === -1
      ? 'TIMER OFF'
      : activeTimerMin === -2
        ? isRadio
          ? '24/7 LIVE · NO END TIMER'
          : `TIMER ${formatDurationClock(safeRemainingSec)} · END`
        : `TIMER ${formatDurationClock(safeRemainingSec)} LEFT`;

  const handleCenterTap = () => {
    // The other app controls playback; a tap here must not start STILL's own audio.
    if (externalSession) return;
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      if (externalSession) return;
      onExtend15Min();
      setFeedback('Added +15 min to sleep timer');
    } else {
      lastTapRef.current = now;
      singleTapTimerRef.current = window.setTimeout(() => {
        onTogglePlay();
        setFeedback(isPlaying ? 'Paused · tap clock to resume' : 'Playing · tap clock to pause');
        singleTapTimerRef.current = null;
      }, 280);
    }
  };

  const clockBlock = (
    <div
      style={{
        transform: `translate(${clockOffset.x}px, ${clockOffset.y}px)`,
        transition: prefersReducedMotion() ? 'none' : 'transform 2s ease',
      }}
      className={isShort ? 'w-full' : 'flex w-full flex-1 items-center justify-center'}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={handleCenterTap}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onTogglePlay();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center text-center focus-visible:outline-none ${
          isShort ? 'gap-2' : 'mx-auto w-full max-w-[640px] gap-4 m3-exp:max-w-none'
        }`}
      >
        <div
          className={`bedside-clock-box relative inline-block w-fit max-w-full rounded-[22px] ${
            isShort ? 'px-5 py-3.5' : 'px-4 py-3.5 sm:px-8 sm:py-6 m3-exp:px-10 m3-exp:py-7'
          }`}
        >
          <div
            aria-hidden="true"
            className={`bedside-clock-ghost bedside-clock-scale pointer-events-none absolute font-lcd font-extrabold ${
              isShort
                ? 'inset-x-5 top-3.5'
                : 'inset-x-4 top-3.5 sm:inset-x-8 sm:top-6 m3-exp:inset-x-10 m3-exp:top-7'
            }`}
          >
            88:88
          </div>
          <div className="bedside-clock-digits bedside-clock-scale relative font-lcd font-extrabold">
            {clock.digits}
          </div>
          <div className="bedside-clock-meridiem absolute right-3 top-2 font-lcd text-[11px] font-extrabold m3-exp:right-4 m3-exp:top-3 m3-exp:text-[clamp(11px,1.6vh,18px)]">
            {clock.meridiem}
          </div>
        </div>

        <div className="bedside-track-title max-w-full truncate font-lcd font-extrabold uppercase tracking-[0.06em]">
          {currentTrack?.title ?? 'Ambient Mixer'}
        </div>

        {!externalSession && isRadio && liveRadioMeta?.title ? (
          <p className="bedside-muted max-w-full truncate text-xs font-semibold">
            Now playing · {liveRadioMeta.title}
          </p>
        ) : null}

        <div className="bedside-timer-readout font-lcd font-extrabold uppercase tracking-[0.08em]">
          {timerReadout}
        </div>

        <p role="status" aria-live="polite" className="bedside-hint">
          {externalSession
            ? `Playing in the ${externalSession.label === 'STILL layers' ? 'background' : `${externalSession.label} app`} · press Exit to see STILL`
            : feedback}
        </p>

        {externalSession?.label === 'YouTube' && externalMediaSilent && onSwitchToYouTubeBedside ? (
          <div
            onClick={(e) => e.stopPropagation()}
            data-testid="external-yt-paused-prompt"
            className="mt-1 w-full max-w-md space-y-2 rounded-2xl border border-[#9B6A2E] bg-[#140E06] px-4 py-3 text-center"
          >
            <p className="text-xs font-semibold text-[#F2A84B]">
              YouTube paused when you left? Free YouTube needs the screen on.
            </p>
            <button
              type="button"
              data-testid="switch-to-bedside-youtube-btn"
              onClick={onSwitchToYouTubeBedside}
              className="bedside-outline-amber !min-h-[44px] w-full cursor-pointer px-4 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-led-amber"
            >
              Switch to Bedside × YouTube
            </button>
            <p className="text-[11px] text-[#A39B8E]">
              For screen-off audio, use Originals, Live Radio, Your audio, or Spotify.
            </p>
          </div>
        ) : null}

        {audioError ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md pt-1 text-left"
          >
            <AudioErrorStrip
              error={audioError}
              onRetry={onRetryError}
              onResave={onResaveError}
              onPlayOriginal={onPlayOriginalError}
              onDismiss={onDismissError}
            />
          </div>
        ) : null}
      </div>
    </div>
  );

  const volumeControl = (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[13px]">
        <span>Volume</span>
        <span className="bedside-track-title font-lcd text-[14px] font-extrabold !text-[14px]">
          {volumeLabel}
        </span>
      </div>
      <HardwareFader
        variant="bedside"
        showGrip={false}
        value={safeVolumePct}
        min={0}
        max={100}
        onChange={(pct) => {
          onVolumeChange(pct / 100);
          setFeedback(`Volume ${pct}`);
        }}
        ariaLabel="Bedside volume"
        ariaValueText={`Volume ${volumeLabel}`}
      />
    </div>
  );

  const timerButtons = (
    <div className={isExpandedPlus && !isShort ? 'flex shrink-0 items-center gap-1.5' : 'grid grid-cols-3 gap-1.5'}>
      {TIMER_PRESETS.map((preset) => {
        const isSelected = activeTimerMin === preset.minutes;
        const shortLabel =
          preset.minutes === -1
            ? 'OFF'
            : preset.minutes === -2
              ? 'END'
              : String(preset.minutes);
        return (
          <button
            key={preset.label}
            type="button"
            aria-pressed={isSelected}
            aria-label={preset.label}
            onClick={() => {
              onSelectTimer(preset.minutes);
              setFeedback(`Timer set to ${preset.label}`);
            }}
            className={`cursor-pointer transition-transform duration-150 active:scale-95 ${
              isExpandedPlus && !isShort ? 'min-w-[50px] px-3' : ''
            } ${isSelected ? 'bedside-seg-active' : 'bedside-seg-idle'}`}
          >
            {shortLabel}
          </button>
        );
      })}
    </div>
  );

  const pauseButton = (
    <button
      ref={pauseBtnRef}
      type="button"
      onClick={onTogglePlay}
      aria-label={isPlaying ? 'Pause sleep audio' : 'Resume sleep audio'}
      className={`bedside-outline-amber cursor-pointer transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-led-amber ${
        isExpandedPlus && !isShort ? 'shrink-0 px-6 !h-12 min-w-[100px]' : ''
      }`}
    >
      {isPlaying ? 'Pause' : 'Play'}
    </button>
  );

  const exitButton = (
    <button
      type="button"
      onClick={handleRequestClose}
      aria-label="Exit bedside mode"
      className={`bedside-outline-muted cursor-pointer transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-led-amber ${
        isExpandedPlus && !isShort
          ? 'shrink-0 whitespace-nowrap px-5 !h-12'
          : externalSession
            ? 'min-w-[180px] whitespace-nowrap px-7'
            : ''
      }`}
    >
      Exit bedside
    </button>
  );

  const actionPills = (
    <div className="grid grid-cols-2 gap-2.5">
      {pauseButton}
      {exitButton}
    </div>
  );

  const reduced = prefersReducedMotion();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bedside Alarm-Clock Mode"
      onPointerDownCapture={handleShellPointerDownCapture}
      onKeyDownCapture={handleShellKeyDownCapture}
      className={`bedside-shell fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto select-none transition-opacity duration-200 ${
        isClosing
          ? 'opacity-0'
          : skipEntranceFade
            ? 'opacity-100'
            : 'animate-overlay-fade opacity-100'
      }`}
    >
      {/* A3: 5-minute deep dim veil (50% brightness over 10s, instant wake on first tap) */}
      <div
        aria-hidden="true"
        style={{
          transition: deepDimmed && !reduced ? 'opacity 10s linear' : 'none',
        }}
        className={`pointer-events-none fixed inset-0 z-20 bg-black ${
          deepDimmed ? 'opacity-50' : 'opacity-0'
        }`}
      />

      {/* Top Dim Status Row */}
      <div className="mx-auto flex w-full max-w-[1040px] shrink-0 items-center justify-between">
        <span className="bedside-chip gap-1.5">
          {isPlaying && isBuffering ? (
            <CdDiscGlyph variant="icon" isSpinning className="!h-3 !w-3" />
          ) : null}
          <span>
            {externalSession
              ? `IN ${externalLabel}`
              : isPlaying
                ? isBuffering
                  ? 'BUFFERING…'
                  : 'PLAYING'
                : 'PAUSED'}
          </span>
        </span>
        <span className="bedside-muted text-[13px]">Bedside</span>
      </div>

      {/* Compact height / Landscape (e.g. 812x375 nightstand): two columns, zero scrolling */}
      {isShort ? (
        <div className="mx-auto grid w-full max-w-[960px] flex-1 grid-cols-2 items-center gap-6 py-1">
          <div className="min-w-0">{clockBlock}</div>
          <div
            onPointerDown={wakeControlsBriefly}
            onFocus={wakeControlsBriefly}
            className={`flex min-w-0 flex-col gap-3 transition-opacity duration-300 ${
              controlsAwake ? 'opacity-100' : 'opacity-80'
            }`}
          >
            {volumeControl}
            {externalSession ? null : timerButtons}
            {externalSession ? <div className="flex justify-center">{exitButton}</div> : actionPills}
          </div>
        </div>
      ) : (
        <>
          {clockBlock}

          {/* Controls: >= 840px one centred group (max 900px: Volume · Timer · Pause · Exit); < 840px unchanged */}
          {isExpandedPlus ? (
            <div
              onPointerDown={wakeControlsBriefly}
              onFocus={wakeControlsBriefly}
              className={`mx-auto flex w-full max-w-[900px] shrink-0 items-end gap-3 transition-opacity duration-300 m3-lg:gap-4 ${
                controlsAwake ? 'opacity-100' : 'opacity-80'
              }`}
            >
              <div className="min-w-[160px] flex-1">{volumeControl}</div>
              {externalSession ? null : timerButtons}
              {externalSession ? null : pauseButton}
              {exitButton}
            </div>
          ) : (
            <div
              onPointerDown={wakeControlsBriefly}
              onFocus={wakeControlsBriefly}
              className={`mx-auto flex w-full max-w-md shrink-0 flex-col gap-3.5 transition-opacity duration-300 ${
                controlsAwake ? 'opacity-100' : 'opacity-80'
              }`}
            >
              <div>{volumeControl}</div>
              {externalSession ? null : <div>{timerButtons}</div>}
              <div className={externalSession ? 'flex justify-center' : ''}>
                {externalSession ? exitButton : actionPills}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default BedsideBlindOverlay;
