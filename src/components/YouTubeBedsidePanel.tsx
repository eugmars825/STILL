import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { BedsideScreenMode, SleepTrack } from '../types/sleep';
import { formatDurationClock } from '../utils/formatters';
import { formatVolumeForDisplay, setNativeKeepScreenOn } from '../utils/nativePlatform';
import { HardwareFader } from './HardwareFader';

interface YouTubeBedsidePanelProps {
  readonly currentTrack: SleepTrack;
  readonly isPlaying: boolean;
  readonly isBuffering?: boolean;
  readonly volume: number;
  readonly activeTimerMin: number;
  readonly remainingTimerSec: number;
  readonly isShort: boolean;
  readonly bedsideScreenMode: BedsideScreenMode;
  readonly onTogglePlay: () => void;
  readonly onSelectTimer: (minutes: number) => void;
  readonly onVolumeChange: (nextVol: number) => void;
  readonly onExitBedside: () => void;
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

const OLED_SHIFT_INTERVAL_MS = 60 * 1000;

const YT_BEDSIDE_TIMER_CHIPS: ReadonlyArray<{
  readonly label: string;
  readonly shortLabel: string;
  readonly minutes: number;
}> = [
  { label: '15 min', shortLabel: '15', minutes: 15 },
  { label: '30 min', shortLabel: '30', minutes: 30 },
  { label: '60 min', shortLabel: '60', minutes: 60 },
  { label: 'Off', shortLabel: 'OFF', minutes: -1 },
];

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

export const YouTubeBedsidePanel: React.FC<YouTubeBedsidePanelProps> = ({
  currentTrack,
  isPlaying,
  isBuffering = false,
  volume,
  activeTimerMin,
  remainingTimerSec,
  isShort,
  bedsideScreenMode,
  onTogglePlay,
  onSelectTimer,
  onVolumeChange,
  onExitBedside,
}) => {
  const [clock, setClock] = useState<{ digits: string; meridiem: string }>(() => getClockParts());
  const [clockOffset, setClockOffset] = useState<{ readonly x: number; readonly y: number }>({
    x: 0,
    y: 0,
  });

  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const pausedReleaseTimerRef = useRef<number | null>(null);
  const pauseBtnRef = useRef<HTMLButtonElement | null>(null);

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
    if (bedsideScreenMode !== 'keep-on' || document.visibilityState !== 'visible') {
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
        if (bedsideScreenMode !== 'keep-on') {
          void sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
      })
      .catch(() => {
        // Silently ignore if OS denies wake lock
      });
  }, [bedsideScreenMode]);

  useEffect(() => {
    const updateClock = () => setClock(getClockParts());
    updateClock();
    const clockInterval = window.setInterval(updateClock, 15000);
    const focusRaf = window.requestAnimationFrame(() => {
      pauseBtnRef.current?.focus({ preventScroll: true });
    });

    return () => {
      window.cancelAnimationFrame(focusRaf);
      window.clearInterval(clockInterval);
    };
  }, []);

  useEffect(() => {
    if (bedsideScreenMode !== 'keep-on') {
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
  }, [bedsideScreenMode, requestWakeLock, releaseWakeLock]);

  useEffect(() => {
    if (pausedReleaseTimerRef.current !== null) {
      window.clearTimeout(pausedReleaseTimerRef.current);
      pausedReleaseTimerRef.current = null;
    }
    if (bedsideScreenMode !== 'keep-on') return undefined;

    if (isPlaying) {
      if (!wakeLockRef.current) {
        requestWakeLock();
      }
      return undefined;
    }

    const releaseDelayMs = activeTimerMin > 0 ? activeTimerMin * 60 * 1000 : 30 * 60 * 1000;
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
  }, [isPlaying, activeTimerMin, bedsideScreenMode, requestWakeLock, releaseWakeLock]);

  // Subtle OLED burn-in shift on clock block only
  useEffect(() => {
    if (prefersReducedMotion()) {
      setClockOffset({ x: 0, y: 0 });
      return undefined;
    }
    const interval = window.setInterval(() => {
      const nextX = Math.floor(Math.random() * 13) - 6; // -6..6
      const nextY = Math.floor(Math.random() * 9) - 4; // -4..4
      setClockOffset({ x: nextX, y: nextY });
    }, OLED_SHIFT_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, []);

  const safeVolumePct = Number.isFinite(volume)
    ? Math.round(Math.max(0, Math.min(1, volume)) * 100)
    : 68;
  const volumeLabel = formatVolumeForDisplay(volume);
  const safeRemainingSec = Number.isFinite(remainingTimerSec) ? Math.max(0, remainingTimerSec) : 0;

  const timerReadout =
    activeTimerMin === -1
      ? 'TIMER OFF'
      : activeTimerMin === -2
        ? `TIMER ${formatDurationClock(safeRemainingSec)} · END`
        : `TIMER ${formatDurationClock(safeRemainingSec)} LEFT`;

  const channelLabel = currentTrack.creator?.trim() || 'YouTube';
  const reducedMotion = prefersReducedMotion();

  return (
    <div
      data-testid="youtube-bedside-panel"
      className={`flex w-full flex-col ${
        isShort ? 'gap-2' : 'flex-1 justify-between gap-3.5 pt-1'
      }`}
    >
      {/* Amber LCD clock + title + channel + timer readout */}
      <div
        className={`flex flex-col items-center text-center ${
          isShort ? 'gap-1.5' : 'gap-2.5'
        }`}
      >
        <div
          style={{
            transform: `translate(${clockOffset.x}px, ${clockOffset.y}px)`,
            transition: reducedMotion ? 'none' : 'transform 2s ease',
          }}
          className="inline-flex justify-center"
        >
          <div
            data-testid="youtube-bedside-clock"
            className={`bedside-clock-box relative inline-block w-fit max-w-full rounded-[20px] ${
              isShort ? 'px-4 py-2' : 'px-6 py-3'
            }`}
          >
            <div
              aria-hidden="true"
              className={`bedside-clock-ghost bedside-yt-clock-scale pointer-events-none absolute font-lcd font-extrabold ${
                isShort ? 'inset-x-4 top-2' : 'inset-x-6 top-3'
              }`}
            >
              88:88
            </div>
            <div className="bedside-clock-digits bedside-yt-clock-scale relative font-lcd font-extrabold">
              {clock.digits}
            </div>
            <div
              className={`bedside-clock-meridiem absolute font-lcd text-[10px] font-extrabold ${
                isShort ? 'right-2 top-1.5' : 'right-3 top-2 text-[11px]'
              }`}
            >
              {clock.meridiem}
            </div>
          </div>
        </div>

        <div className="w-full min-w-0 space-y-0.5 px-1">
          <p
            data-testid="youtube-bedside-title"
            className={`truncate font-semibold leading-tight text-[#E8A65A] ${
              isShort ? 'text-sm' : 'text-base'
            }`}
          >
            {currentTrack.title}
          </p>
          <p
            data-testid="youtube-bedside-channel"
            className={`truncate leading-tight text-[#8E877C] ${
              isShort ? 'text-[11px]' : 'text-xs'
            }`}
          >
            {channelLabel}
          </p>
        </div>

        <div
          data-testid="youtube-bedside-timer-readout"
          className={`font-lcd font-extrabold uppercase tracking-[0.08em] text-[#C8924E] ${
            isShort ? 'text-xs' : 'text-[13px]'
          }`}
        >
          {isPlaying && isBuffering ? 'BUFFERING… · ' : ''}
          {timerReadout}
        </div>
      </div>

      {/* Volume + Timer chips + Action pills */}
      <div className={`flex w-full flex-col ${isShort ? 'gap-2' : 'gap-3'}`}>
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-[#8E877C]">Volume</span>
            <span
              data-testid="youtube-bedside-volume-readout"
              className="font-lcd text-[14px] font-extrabold text-[#C8924E]"
            >
              {volumeLabel}
            </span>
          </div>
          <HardwareFader
            variant="bedside"
            showGrip={false}
            value={safeVolumePct}
            min={0}
            max={100}
            onChange={(pct) => onVolumeChange(pct / 100)}
            ariaLabel="Bedside volume"
            ariaValueText={`Volume ${volumeLabel}`}
          />
        </div>

        <div
          role="radiogroup"
          aria-label="Bedside sleep timer"
          className="grid grid-cols-4 gap-1.5"
        >
          {YT_BEDSIDE_TIMER_CHIPS.map((chip) => {
            const isSelected = activeTimerMin === chip.minutes;
            return (
              <button
                key={chip.shortLabel}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={chip.label}
                data-testid={`youtube-bedside-timer-${chip.shortLabel.toLowerCase()}`}
                onClick={() => onSelectTimer(chip.minutes)}
                className={`cursor-pointer transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-led-amber ${
                  isShort ? '!h-11 !min-h-[44px]' : ''
                } ${isSelected ? 'bedside-seg-active' : 'bedside-seg-idle'}`}
              >
                {chip.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            ref={pauseBtnRef}
            type="button"
            data-testid="youtube-bedside-play-btn"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause YouTube video' : 'Play YouTube video'}
            className={`bedside-outline-amber cursor-pointer transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-led-amber ${
              isShort ? '!h-11 !min-h-[44px] !text-[15px]' : ''
            }`}
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            data-testid="youtube-bedside-exit-btn"
            onClick={onExitBedside}
            aria-label="Exit bedside mode"
            className={`bedside-outline-muted cursor-pointer transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-led-amber ${
              isShort ? '!h-11 !min-h-[44px] !text-[15px]' : ''
            }`}
          >
            Exit bedside
          </button>
        </div>
      </div>
    </div>
  );
};

export default YouTubeBedsidePanel;
