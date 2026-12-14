import React, { useState } from 'react';
import { ExternalLink, Pause, Play, Timer, X } from 'lucide-react';
import type { AudioErrorState } from '../types/sleep';
import { formatDurationClock } from '../utils/formatters';
import { AudioErrorStrip } from './AudioErrorStrip';
import { CdDiscGlyph } from './CdDiscGlyph';
import { ExternalTimerRow } from './ExternalTimerRow';
import { LcdMarquee } from './LcdMarquee';
import { formatVolumeForDisplay, isNativeAndroid } from '../utils/nativePlatform';

interface TonightDockProps {
  readonly mode: 'ready' | 'playing';
  readonly showFadeVeil: boolean;
  readonly isBookmarkOnly?: boolean;
  readonly isYouTubeTrack?: boolean;
  readonly isSpotifyFallback?: boolean;
  readonly hasYouTubePremium?: boolean;
  readonly bookmarkPlatformLabel?: string;
  readonly channelIndex: string;
  readonly trackTitle: string;
  readonly isPlaying: boolean;
  readonly isBuffering?: boolean;
  readonly volume: number;
  readonly activeTimerMin: number;
  readonly remainingTimerSec: number;
  readonly audioError?: AudioErrorState | null;
  readonly onOpenFullPlayer: () => void;
  readonly onOpenYouTubeBedside?: () => void;
  readonly onOpenBookmark?: () => void;
  readonly onCycleTimer: () => void;
  readonly onStartTonight: () => void;
  readonly onTogglePlay: () => void;
  readonly onStopAndClose: () => void;
  readonly onRetryError?: () => void;
  readonly onResaveError?: () => void;
  readonly onPlayOriginalError?: () => void;
  readonly onDismissError?: () => void;
}

export const TonightDock: React.FC<TonightDockProps> = ({
  mode,
  showFadeVeil,
  isBookmarkOnly = false,
  isYouTubeTrack = false,
  isSpotifyFallback = false,
  hasYouTubePremium = false,
  bookmarkPlatformLabel = 'YouTube',
  channelIndex,
  trackTitle,
  isPlaying,
  isBuffering = false,
  volume,
  activeTimerMin,
  remainingTimerSec,
  audioError = null,
  onOpenFullPlayer,
  onOpenYouTubeBedside,
  onOpenBookmark,
  onCycleTimer,
  onStartTonight,
  onTogglePlay,
  onStopAndClose,
  onRetryError,
  onResaveError,
  onPlayOriginalError,
  onDismissError,
}) => {
  const [timerLiveAnnouncement, setTimerLiveAnnouncement] = useState<string>('');

  const volumeLabel = formatVolumeForDisplay(volume);
  const safeRemainingSec = Number.isFinite(remainingTimerSec) ? Math.max(0, remainingTimerSec) : 0;

  if (isYouTubeTrack) {
    return (
      <>
        {showFadeVeil ? (
          <div
            aria-hidden="true"
            className="y2k-dock-fade pointer-events-none fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom,0px))] z-20 h-[220px] m3-md:bottom-0 m3-md:left-[80px]"
          />
        ) : null}

        <section
          aria-label="Tonight dock"
          className="y2k-tonight-dock fixed left-3 right-3 bottom-[calc(92px+env(safe-area-inset-bottom,0px))] z-30 rounded-[24px] p-[10px] m3-md:bottom-4 m3-md:left-[104px] m3-md:right-6 m3-md:mx-auto m3-md:max-w-[680px]"
        >
          <button
            type="button"
            onClick={onStartTonight}
            data-full-player-opener="dock-lcd"
            aria-label={`Open full player for ${trackTitle}`}
            className="lcd flex w-full cursor-pointer flex-col justify-center gap-1 !rounded-[12px] px-3 py-[9px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
          >
            <span className="flex items-center justify-between gap-2 text-[11px] font-extrabold leading-none normal-case tracking-normal">
              <span>YouTube · Visible in-app video</span>
              <span>VOL {volumeLabel} ›</span>
            </span>
            <LcdMarquee text={trackTitle} className="text-[15px] font-extrabold leading-tight" />
          </button>

          <ExternalTimerRow
            appLabel="YouTube"
            activeTimerMin={activeTimerMin}
            hasYouTubePremium={hasYouTubePremium}
            onCycleTimer={onCycleTimer}
          />

          {!isNativeAndroid() && !hasYouTubePremium ? (
            <p
              data-testid="youtube-premium-web-hint"
              className="y2k-text-secondary mt-2 px-1 text-[11px] leading-snug"
            >
              Screen-off play needs YouTube Premium · Free? Use Bedside × YouTube (or Live Radio /
              Originals).
            </p>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {hasYouTubePremium ? (
              <>
                <button
                  type="button"
                  data-testid="yt-primary-action-btn"
                  onClick={onOpenBookmark}
                  aria-label={`Open ${trackTitle} in YouTube`}
                  className="y2k-start-btn !h-[52px] flex min-w-[164px] flex-1 cursor-pointer items-center justify-center gap-2 px-3 text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                >
                  <ExternalLink className="relative h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="relative truncate">Open in YouTube</span>
                </button>

                <button
                  type="button"
                  data-testid="yt-secondary-action-btn"
                  onClick={onOpenYouTubeBedside ?? onStartTonight}
                  aria-label={`Open ${trackTitle} in Bedside × YouTube`}
                  className="y2k-action-muted inline-flex h-[52px] shrink-0 cursor-pointer items-center justify-center gap-1.5 px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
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
                  aria-label={`Open ${trackTitle} in Bedside × YouTube`}
                  className="y2k-start-btn !h-[52px] flex min-w-[164px] flex-1 cursor-pointer items-center justify-center gap-2 px-3 text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                >
                  <Play className="relative h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true" />
                  <span className="relative truncate">Bedside × YouTube</span>
                </button>

                <button
                  type="button"
                  data-testid="yt-secondary-action-btn"
                  onClick={onOpenBookmark}
                  aria-label={`Open ${trackTitle} in YouTube`}
                  className="y2k-action-muted inline-flex h-[52px] shrink-0 cursor-pointer items-center justify-center gap-1.5 px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Open in YouTube</span>
                </button>
              </>
            )}
          </div>
        </section>
      </>
    );
  }

  if (isBookmarkOnly || isSpotifyFallback) {
    const labelPrefix = isSpotifyFallback ? 'Spotify · Opens in Spotify' : `${bookmarkPlatformLabel} bookmark`;
    const buttonLabel = isSpotifyFallback ? 'Spotify' : bookmarkPlatformLabel;

    return (
      <>
        {showFadeVeil ? (
          <div
            aria-hidden="true"
            className="y2k-dock-fade pointer-events-none fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom,0px))] z-20 h-[210px] m3-md:bottom-0 m3-md:left-[80px]"
          />
        ) : null}

        <section
          aria-label="Tonight dock"
          className="y2k-tonight-dock fixed left-3 right-3 bottom-[calc(92px+env(safe-area-inset-bottom,0px))] z-30 rounded-[24px] p-[10px] m3-md:bottom-4 m3-md:left-[104px] m3-md:right-6 m3-md:mx-auto m3-md:max-w-[680px]"
        >
          {isSpotifyFallback ? (
            <button
              type="button"
              onClick={onOpenFullPlayer}
              data-full-player-opener="dock-lcd"
              aria-label={`Inspect Spotify mode for ${trackTitle}`}
              className="lcd flex w-full cursor-pointer flex-col justify-center gap-1 !rounded-[12px] px-3 py-[9px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
            >
              <span className="text-[11px] font-extrabold leading-none normal-case tracking-normal">
                {labelPrefix}
              </span>
              <LcdMarquee text={trackTitle} className="text-[15px] font-extrabold leading-tight" />
            </button>
          ) : (
            <div className="lcd flex flex-col justify-center gap-1 !rounded-[12px] px-3 py-[9px]">
              <span className="text-[11px] font-extrabold leading-none normal-case tracking-normal">
                {labelPrefix}
              </span>
              <LcdMarquee text={trackTitle} className="text-[15px] font-extrabold leading-tight" />
            </div>
          )}

          {buttonLabel === 'YouTube' || buttonLabel === 'Spotify' ? (
            <ExternalTimerRow appLabel={buttonLabel} activeTimerMin={activeTimerMin} onCycleTimer={onCycleTimer} />
          ) : null}

          <button
            type="button"
            onClick={onOpenBookmark}
            aria-label={`Open ${trackTitle} in ${buttonLabel}`}
            className="y2k-start-btn mt-2.5 !h-[54px] flex w-full cursor-pointer items-center justify-center gap-2 text-[16px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
          >
            <ExternalLink className="relative h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="relative">Open in {buttonLabel}</span>
          </button>
        </section>
      </>
    );
  }

  const isReady = mode === 'ready';
  const timerShortText =
    activeTimerMin === -1
      ? 'OFF'
      : activeTimerMin === -2
        ? 'END'
        : `${activeTimerMin} MIN`;

  const timerAriaLabel =
    activeTimerMin === -1
      ? 'Sleep timer off, tap to change'
      : activeTimerMin === -2
        ? 'Sleep timer end of track, tap to change'
        : `Sleep timer ${activeTimerMin} minutes, tap to change`;

  const timerRemainingLabel =
    activeTimerMin === -1
      ? 'TIMER OFF'
      : `${formatDurationClock(safeRemainingSec)} LEFT`;

  const handleTimerTap = () => {
    const nextMin =
      activeTimerMin === 15
        ? 30
        : activeTimerMin === 30
          ? 60
          : activeTimerMin === 60
            ? 90
            : activeTimerMin === 90
              ? -2
              : activeTimerMin === -2
                ? -1
                : 15;
    setTimerLiveAnnouncement(
      nextMin === -1
        ? 'Sleep timer turned off'
        : nextMin === -2
          ? 'Sleep timer set to end of track'
          : `Sleep timer set to ${nextMin} minutes`
    );
    onCycleTimer();
  };

  return (
    <>
      {/* Fade veil so scrolling channel cards slide cleanly under the dock */}
      {showFadeVeil ? (
        <div
          aria-hidden="true"
          className={`y2k-dock-fade pointer-events-none fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom,0px))] z-20 transition-[height] duration-200 m3-md:bottom-0 m3-md:left-[80px] ${
            isReady ? 'h-[220px]' : 'h-[150px]'
          }`}
        />
      ) : null}

      <section
        aria-label="Tonight dock"
        className={`y2k-tonight-dock fixed left-3 right-3 bottom-[calc(92px+env(safe-area-inset-bottom,0px))] z-30 transition-[padding,border-radius] duration-200 ease-out m3-md:bottom-4 m3-md:left-[104px] m3-md:right-6 m3-md:mx-auto m3-md:max-w-[680px] ${
          isReady ? 'rounded-[24px] p-[10px]' : 'rounded-[22px] px-[10px] py-[8px]'
        }`}
      >
        {/* Row 1: LCD Strip + Timer chip (ready) OR Pause + Stop/close (playing) */}
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={onOpenFullPlayer}
            data-full-player-opener="dock-lcd"
            aria-label={`Open full player for ${trackTitle}`}
            className="lcd flex min-w-0 flex-1 cursor-pointer flex-col justify-center gap-1 !rounded-[12px] px-3 py-[9px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
          >
            <span className="flex items-center justify-between gap-2 text-[11px] font-extrabold leading-none">
              {isReady ? (
                <>
                  <span>CH {channelIndex} · READY</span>
                  <span>VOL {volumeLabel} ›</span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    {isPlaying && isBuffering ? (
                      <CdDiscGlyph variant="icon" isSpinning className="!h-3 !w-3" />
                    ) : null}
                    <span>
                      {isPlaying ? '▶' : '❚❚'} CH {channelIndex}
                    </span>
                  </span>
                  <span>{isPlaying && isBuffering ? 'BUFFERING…' : timerRemainingLabel}</span>
                </>
              )}
            </span>

            <LcdMarquee
              text={trackTitle}
              className={
                isReady
                  ? 'text-[15px] font-extrabold leading-tight'
                  : 'text-[14px] font-extrabold leading-tight'
              }
            />
          </button>

          {isReady ? (
            <button
              type="button"
              onClick={handleTimerTap}
              aria-label={timerAriaLabel}
              className="y2k-dock-timer-chip flex shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 self-stretch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
            >
              <Timer className="h-[14px] w-[14px]" aria-hidden="true" />
              <span className="leading-none">{timerShortText}</span>
            </button>
          ) : (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="y2k-dock-pause-btn flex shrink-0 cursor-pointer items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4 translate-x-[1px]" fill="currentColor" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={onStopAndClose}
                aria-label="Stop and close"
                className="y2k-text-secondary flex h-[44px] w-[44px] min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:y2k-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Row 2: Start Tonight pill — smooth 200ms height + opacity collapse, zero transform */}
        <div
          aria-hidden={!isReady}
          className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out ${
            isReady
              ? 'mt-2.5 grid-rows-[1fr] opacity-100'
              : 'pointer-events-none mt-0 grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            <button
              type="button"
              tabIndex={isReady ? 0 : -1}
              onClick={onStartTonight}
              aria-label="Start Tonight sleep playback"
              className="y2k-start-btn !h-[54px] flex w-full cursor-pointer items-center justify-center gap-2.5 text-[17px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
            >
              <CdDiscGlyph variant="icon" isSpinning={false} />
              <span className="relative">Start Tonight</span>
            </button>
          </div>
        </div>

        <span role="status" aria-live="polite" className="sr-only">
          {timerLiveAnnouncement}
        </span>

        <AudioErrorStrip
          error={audioError}
          compact
          onRetry={onRetryError}
          onResave={onResaveError}
          onPlayOriginal={onPlayOriginalError}
          onDismiss={onDismissError}
        />
      </section>
    </>
  );
};

export default TonightDock;
