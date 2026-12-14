import React, { useEffect, useState } from 'react';
import { Timer, X } from 'lucide-react';
import { useExternalSleepTimer } from '../hooks/useExternalSleepTimer';
import { formatDurationClock } from '../utils/formatters';
import { LAYERS_EVENT, STILL_LAYERS_LABEL, areLayersAudible, cancelExternalSleepTimer, isNativeAndroid } from '../utils/nativePlatform';

interface ExternalTimerRowProps {
  /** "YouTube" or "Spotify" — the app this dock opens. */
  readonly appLabel: string;
  readonly activeTimerMin: number;
  readonly hasYouTubePremium?: boolean;
  readonly onCycleTimer: () => void;
}

/**
 * Dock row for "Sleep timer for other apps". Before opening the YouTube/Spotify app it shows
 * the timer that will follow you there (tap to change). While the native countdown runs it shows
 * "Timer controls: YouTube app · 14:32 left" with Cancel. Android app only.
 */
export const ExternalTimerRow: React.FC<ExternalTimerRowProps> = ({
  appLabel,
  activeTimerMin,
  hasYouTubePremium = false,
  onCycleTimer,
}) => {
  const running = useExternalSleepTimer();
  const [layersOn, setLayersOn] = useState<boolean>(areLayersAudible());
  useEffect(() => {
    const read = () => setLayersOn(areLayersAudible());
    window.addEventListener(LAYERS_EVENT, read);
    return () => window.removeEventListener(LAYERS_EVENT, read);
  }, []);
  if (!isNativeAndroid()) return null;
  const layersNote = layersOn ? ' · your layers keep playing underneath' : '';

  if (running) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="y2k-tray mt-2.5 flex min-h-[48px] items-center gap-2 rounded-2xl py-1 pl-3 pr-1"
      >
        <Timer className="y2k-accent-text h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="y2k-text-primary min-w-0 flex-1 text-[13px] leading-tight">
          <span className="font-semibold">
            {running.label === STILL_LAYERS_LABEL ? 'Sleep timer: layers stop' : `Timer controls: ${running.label} app`}
          </span>
          <span className="y2k-text-secondary">
            {' '}
            · {formatDurationClock(running.remainingSec)} left{layersNote}
          </span>
        </p>
        <button
          type="button"
          onClick={() => cancelExternalSleepTimer()}
          aria-label={`Cancel the sleep timer for the ${running.label} app`}
          className="y2k-action-muted inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 px-3 text-xs font-semibold"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cancel</span>
        </button>
      </div>
    );
  }

  const hasMinutes = activeTimerMin > 0;
  const subLine =
    appLabel === 'YouTube'
      ? `${
          hasYouTubePremium
            ? 'YouTube Premium · keeps playing with screen locked'
            : 'Screen-off play needs YouTube Premium · Free? Use Bedside × YouTube'
        }${layersOn ? ' · layers play underneath' : ''}`
      : layersOn
        ? 'Your layers keep playing underneath'
        : null;

  return (
    <button
      type="button"
      onClick={onCycleTimer}
      aria-label={
        hasMinutes
          ? `Sleep timer for the ${appLabel} app: ${activeTimerMin} minutes. Tap to change.`
          : `No sleep timer for the ${appLabel} app. Tap to set one.`
      }
      className="y2k-tray mt-2.5 flex min-h-[48px] w-full cursor-pointer items-center gap-2 rounded-2xl px-3 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
    >
      <Timer className="y2k-accent-text h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="y2k-text-primary min-w-0 flex-1 text-[13px] leading-tight">
        {hasMinutes
          ? `Pauses the ${appLabel} app after`
          : `Sleep timer for the ${appLabel} app`}
        {subLine ? (
          <span
            data-testid={appLabel === 'YouTube' ? 'youtube-external-timer-hint' : undefined}
            className="y2k-text-secondary mt-0.5 block text-[11px] leading-snug"
          >
            {subLine}
          </span>
        ) : null}
      </span>
      <span className={hasMinutes ? 'y2k-chip' : 'y2k-chip-idle'}>
        {hasMinutes ? `${activeTimerMin} MIN` : 'OFF'}
      </span>
    </button>
  );
};

export default ExternalTimerRow;
