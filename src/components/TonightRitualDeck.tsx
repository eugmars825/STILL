import React from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { TIMER_PRESETS } from '../data/mockData';
import type { AudioErrorState } from '../types/sleep';
import { formatDurationClock } from '../utils/formatters';
import { AudioErrorStrip } from './AudioErrorStrip';
import { CdDiscGlyph } from './CdDiscGlyph';
import { HardwareFader } from './HardwareFader';
import { LcdMarquee } from './LcdMarquee';
import { formatVolumeForDisplay, isNativeAndroid } from '../utils/nativePlatform';
import { ExternalTimerRow } from './ExternalTimerRow';

interface TonightSummary {
  readonly channelIndex: string;
  readonly trackTitle: string;
  readonly recipeLabel: string;
  readonly timerLabel: string;
}

interface TonightRitualDeckProps {
  readonly isPlaying: boolean;
  readonly isBookmarkOnly?: boolean;
  readonly isYouTubeTrack?: boolean;
  readonly isSpotifyFallback?: boolean;
  readonly hasYouTubePremium?: boolean;
  readonly bookmarkPlatformLabel?: string;
  readonly isBuffering?: boolean;
  readonly tonightSummary: TonightSummary;
  readonly activeTimerMin: number;
  readonly remainingTimerSec?: number | null;
  readonly volume: number;
  readonly hasLoadedTrack?: boolean;
  readonly audioError?: AudioErrorState | null;
  readonly onStartTonight: () => void;
  readonly onOpenYouTubeBedside?: () => void;
  readonly onOpenBookmark?: () => void;
  readonly onSelectTimer: (minutes: number) => void;
  readonly onVolumeChange: (nextVol: number) => void;
  readonly onOpenFullPlayer?: () => void;
  readonly onRetryError?: () => void;
  readonly onResaveError?: () => void;
  readonly onPlayOriginalError?: () => void;
  readonly onDismissError?: () => void;
}

export const TonightRitualDeck: React.FC<TonightRitualDeckProps> = ({
  isPlaying,
  isBookmarkOnly = false,
  isYouTubeTrack = false,
  isSpotifyFallback = false,
  hasYouTubePremium = false,
  bookmarkPlatformLabel = 'YouTube',
  isBuffering = false,
  tonightSummary,
  activeTimerMin,
  remainingTimerSec,
  volume,
  hasLoadedTrack = false,
  audioError = null,
  onStartTonight,
  onOpenYouTubeBedside,
  onOpenBookmark,
  onSelectTimer,
  onVolumeChange,
  onOpenFullPlayer,
  onRetryError,
  onResaveError,
  onPlayOriginalError,
  onDismissError,
}) => {
  const safeVolumePct = Number.isFinite(volume)
    ? Math.round(Math.max(0, Math.min(1, volume)) * 100)
    : 68;
  const volumeLabel = formatVolumeForDisplay(volume);

  if (isYouTubeTrack) {
    return (
      <section
        aria-label="Tonight Sleep Player"
        className="y2k-card flex flex-col gap-3.5 p-4 short:gap-2.5 short:p-3"
      >
        <div
          role="status"
          aria-live="polite"
          className="lcd flex flex-col gap-1.5 px-3.5 py-3 short:gap-1 short:py-2"
        >
          <span className="text-[12px] font-extrabold leading-none normal-case tracking-normal">
            YouTube · Visible in-app video
          </span>
          <LcdMarquee
            text={tonightSummary.trackTitle}
            className="text-[20px] font-extrabold leading-tight sm:text-[21px] short:text-[18px]"
          />
        </div>

        <ExternalTimerRow
          appLabel="YouTube"
          activeTimerMin={activeTimerMin}
          hasYouTubePremium={hasYouTubePremium}
          onCycleTimer={() =>
            onSelectTimer(
              activeTimerMin === 15
                ? 30
                : activeTimerMin === 30
                  ? 60
                  : activeTimerMin === 60
                    ? 90
                    : activeTimerMin === 90
                      ? -1
                      : 15
            )
          }
        />

        {!isNativeAndroid() && !hasYouTubePremium ? (
          <p
            data-testid="youtube-premium-web-hint"
            className="y2k-text-secondary px-1 text-[11px] leading-snug"
          >
            Screen-off play needs YouTube Premium · Free? Use Bedside × YouTube (or Live Radio /
            Originals).
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          {hasYouTubePremium ? (
            <>
              <button
                type="button"
                data-testid="yt-primary-action-btn"
                onClick={onOpenBookmark}
                aria-label={`Open ${tonightSummary.trackTitle} in YouTube`}
                className="y2k-start-btn flex w-full cursor-pointer items-center justify-center gap-2.5 text-[17px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber short:!h-[52px] short:text-[16px]"
              >
                <ExternalLink className="relative h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="relative">Open in YouTube</span>
              </button>

              <button
                type="button"
                data-testid="yt-secondary-action-btn"
                onClick={onOpenYouTubeBedside ?? onStartTonight}
                data-full-player-opener="now-playing"
                aria-label={`Open ${tonightSummary.trackTitle} in Bedside × YouTube`}
                className="y2k-action-muted flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
              >
                <Play className="h-3.5 w-3.5 shrink-0" fill="currentColor" aria-hidden="true" />
                <span>Bedside × YouTube</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                data-testid="yt-primary-action-btn"
                onClick={onOpenYouTubeBedside ?? onStartTonight}
                data-full-player-opener="now-playing"
                aria-label={`Open ${tonightSummary.trackTitle} in Bedside × YouTube`}
                className="y2k-start-btn flex w-full cursor-pointer items-center justify-center gap-2.5 text-[17px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber short:!h-[52px] short:text-[16px]"
              >
                <Play className="relative h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true" />
                <span className="relative">Bedside × YouTube</span>
              </button>

              <button
                type="button"
                data-testid="yt-secondary-action-btn"
                onClick={onOpenBookmark}
                aria-label={`Open ${tonightSummary.trackTitle} in YouTube`}
                className="y2k-action-muted flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Open in YouTube</span>
              </button>
            </>
          )}
        </div>
      </section>
    );
  }

  if (isBookmarkOnly || isSpotifyFallback) {
    const labelPrefix = isSpotifyFallback
      ? 'Spotify · Opens in Spotify app'
      : `${bookmarkPlatformLabel} bookmark`;
    const buttonLabel = isSpotifyFallback ? 'Spotify' : bookmarkPlatformLabel;

    return (
      <section
        aria-label="Tonight Sleep Player"
        className="y2k-card flex flex-col gap-3.5 p-4 short:gap-2.5 short:p-3"
      >
        <div
          role="status"
          aria-live="polite"
          className="lcd flex flex-col gap-1.5 px-3.5 py-3 short:gap-1 short:py-2"
        >
          <span className="text-[12px] font-extrabold leading-none normal-case tracking-normal">
            {labelPrefix}
          </span>
          <LcdMarquee
            text={tonightSummary.trackTitle}
            className="text-[20px] font-extrabold leading-tight sm:text-[21px] short:text-[18px]"
          />
        </div>

        {buttonLabel === 'YouTube' || buttonLabel === 'Spotify' ? (
          <ExternalTimerRow
            appLabel={buttonLabel}
            activeTimerMin={activeTimerMin}
            onCycleTimer={() =>
              onSelectTimer(
                activeTimerMin === 15 ? 30 : activeTimerMin === 30 ? 60 : activeTimerMin === 60 ? 90 : activeTimerMin === 90 ? -1 : 15
              )
            }
          />
        ) : null}

        <button
          type="button"
          onClick={onOpenBookmark}
          aria-label={`Open ${tonightSummary.trackTitle} in ${buttonLabel}`}
          className="y2k-start-btn flex w-full cursor-pointer items-center justify-center gap-2.5 text-[17px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber short:!h-[52px] short:text-[16px]"
        >
          <ExternalLink className="relative h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="relative">Open in {buttonLabel}</span>
        </button>

        {isSpotifyFallback && onOpenFullPlayer ? (
          <button
            type="button"
            onClick={onOpenFullPlayer}
            data-full-player-opener="now-playing"
            className="y2k-action-muted flex min-h-[44px] w-full cursor-pointer items-center justify-center text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
          >
            Check Spotify mode details ›
          </button>
        ) : null}
      </section>
    );
  }

  const timerDisplay =
    activeTimerMin === -1
      ? 'OFF'
      : activeTimerMin === -2
        ? 'END'
        : remainingTimerSec != null && Number.isFinite(remainingTimerSec)
          ? formatDurationClock(remainingTimerSec)
          : formatDurationClock(Math.max(0, activeTimerMin) * 60);

  return (
    <section
      aria-label="Tonight Sleep Player"
      className="y2k-card flex flex-col gap-3.5 p-4 short:gap-2.5 short:p-3"
    >
      {/* Classic MP3 / Alarm-Clock LCD Readout — Doto 800 at full contrast */}
      <div
        role="status"
        aria-live="polite"
        className="lcd flex flex-col gap-1.5 px-3.5 py-3 short:gap-1 short:py-2"
      >
        <div className="flex items-center justify-between text-[13px] font-extrabold leading-none">
          <span>CH {tonightSummary.channelIndex}</span>
          <span>{isPlaying ? (isBuffering ? 'BUFFERING…' : 'PLAYING') : 'READY'}</span>
        </div>

        <LcdMarquee
          text={tonightSummary.trackTitle}
          className="text-[20px] font-extrabold leading-tight sm:text-[21px] short:text-[18px]"
        />

        <div className="flex items-center justify-between text-[13px] font-extrabold leading-none">
          <span>TIMER {timerDisplay}</span>
          <span>VOL {volumeLabel}</span>
        </div>
      </div>

      <AudioErrorStrip
        error={audioError}
        onRetry={onRetryError}
        onResave={onResaveError}
        onPlayOriginal={onPlayOriginalError}
        onDismiss={onDismissError}
      />

      {/* Primary Start Tonight Pill — Aqua Glass in Lightly, Amber Outline Only in Nightly */}
      <button
        type="button"
        onClick={onStartTonight}
        aria-label={isPlaying ? 'Pause sleep audio' : 'Start Tonight sleep playback'}
        className="y2k-start-btn flex w-full cursor-pointer items-center justify-center gap-3 text-[18px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber short:!h-[52px] short:text-[16px]"
      >
        <CdDiscGlyph variant="icon" isSpinning={isPlaying} />
        <span className="relative">{isPlaying ? 'Pause Tonight' : 'Start Tonight'}</span>
      </button>

      {/* Recessed Hardware Sleep Timer Tray (>= 48px touch buttons) */}
      <div className="flex flex-col gap-1.5 short:gap-1">
        <span className="y2k-text-secondary text-[13px] font-semibold">Sleep timer</span>
        <div className="y2k-tray grid grid-cols-3 gap-1.5 rounded-[18px] p-[5px] short:grid-cols-6">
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
                onClick={() => onSelectTimer(preset.minutes)}
                className={`cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
                  isSelected ? 'y2k-seg-btn-active' : 'y2k-seg-btn'
                }`}
              >
                {shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Hardware Fader Volume (>= 48px touch target) */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[13px] font-semibold">
          <span className="y2k-text-secondary">Volume</span>
          <span className="font-lcd text-[14px] font-extrabold tracking-wider text-ink dark:text-night-led-amber">
            {volumeLabel}
          </span>
        </div>
        <HardwareFader
          value={safeVolumePct}
          min={0}
          max={100}
          onChange={(pct) => onVolumeChange(pct / 100)}
          ariaLabel="Master sleep volume"
          ariaValueText={`Volume ${volumeLabel}`}
        />
      </div>

      {/* >= 840px: opens Full Player sheet (Breathe 4-7-8, Tone warmth, track skip) */}
      {hasLoadedTrack && onOpenFullPlayer ? (
        <div className="hidden pt-0.5 m3-exp:flex m3-exp:justify-end short:!hidden">
          <button
            type="button"
            onClick={onOpenFullPlayer}
            data-full-player-opener="now-playing"
            aria-label={`Open full player for ${tonightSummary.trackTitle}`}
            className="y2k-now-playing-btn inline-flex cursor-pointer items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
          >
            <span>NOW PLAYING ›</span>
          </button>
        </div>
      ) : null}
    </section>
  );
};

export default TonightRitualDeck;
