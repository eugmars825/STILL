import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  EyeOff,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Wind,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, MIXER_LAYERS, PLATFORM_LABELS, TIMER_PRESETS } from '../data/mockData';
import type {
  AudioErrorState,
  BedsideScreenMode,
  BreathingProtocol,
  MixerLayerId,
  MixerLevels,
  PlayerDockState,
  SleepTrack,
} from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';
import {
  isBookmarkOnlyTrack,
  isRadioStreamTrack,
  isSpotifyBookmarkTrack,
  isYouTubeBookmarkTrack,
} from '../utils/bookmarks';
import { formatDurationClock } from '../utils/formatters';
import { formatVolumeForDisplay, openExternalLink } from '../utils/nativePlatform';
import type { LiveRadioMeta } from '../utils/radioEngine';
import { getSpotifyPlaybackMode } from '../utils/spotifyApi';
import { parseYouTubeUrl } from '../utils/youtubeEngine';
import { AudioErrorStrip } from './AudioErrorStrip';
import { CdDiscGlyph } from './CdDiscGlyph';
import { HardwareFader } from './HardwareFader';
import { LcdMarquee } from './LcdMarquee';
import { CassetteMiniGlyph, PlayerMediaStage } from './PlayerMediaStage';
import { YouTubeBedsidePanel } from './YouTubeBedsidePanel';
import { YouTubeVisiblePlayer } from './YouTubeVisiblePlayer';

interface FloatingMediaPlayerProps {
  readonly dockState: PlayerDockState;
  readonly hideMiniBar?: boolean;
  readonly isObscured?: boolean;
  readonly youtubeBedsideOpen?: boolean;
  readonly isShort?: boolean;
  readonly bedsideScreenMode?: BedsideScreenMode;
  readonly railExpanded?: boolean;
  readonly currentTrack: SleepTrack | undefined;
  readonly allTracks?: readonly SleepTrack[];
  readonly downloadedIds?: readonly string[];
  readonly isPlaying: boolean;
  readonly isSpotifyActive?: boolean;
  readonly isBuffering?: boolean;
  readonly isOfflineCached: boolean;
  readonly liveRadioMeta?: LiveRadioMeta | null;
  readonly audioError?: AudioErrorState | null;
  readonly elapsedSec: number;
  readonly volume: number;
  readonly warmthHz: number;
  readonly effectiveWarmthHz: number;
  readonly videoAudioOnly: boolean;
  readonly limiterEnabled: boolean;
  readonly acousticDescentEnabled: boolean;
  readonly voiceCrossfadeEnabled: boolean;
  readonly voiceCrossfadePct: number;
  readonly mixerLevels?: MixerLevels;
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
  readonly onSwitchChannel?: (track: SleepTrack) => void;
  readonly onExpandFullscreen: () => void;
  readonly onMinimize: () => void;
  readonly onDismiss: () => void;
  readonly onSeekElapsed: (sec: number) => void;
  readonly onVolumeChange: (val: number) => void;
  readonly onWarmthChange: (hz: number) => void;
  readonly onSelectTimer: (minutes: number) => void;
  readonly onMixerLayerChange?: (id: MixerLayerId, val: number) => void;
  readonly onCycleBreathing: () => void;
  readonly onToggleVideoAudioOnly: () => void;
  readonly onToggleLimiter: () => void;
  readonly onToggleAcousticDescent: () => void;
  readonly onToggleVoiceCrossfade: () => void;
  readonly onOpenBlindMode: () => void;
  readonly onCloseBlindMode?: () => void;
  readonly youtubePolicyPaused?: boolean;
  readonly youtubeSeekCommand?: { readonly sec: number; readonly seq: number } | null;
  readonly onYouTubeStateChange?: (state: 'playing' | 'paused' | 'buffering' | 'ended') => void;
  readonly onYouTubeProgress?: (currentTimeSec: number, durationSec: number) => void;
  readonly onYouTubePolicyAutoPause?: () => void;
  readonly onOpenExternalBookmark?: (track: SleepTrack) => void;
  readonly onRetryError?: () => void;
  readonly onResaveError?: () => void;
  readonly onPlayOriginalError?: () => void;
  readonly onDismissError?: () => void;
}

const DEFAULT_MIXER_LEVELS: MixerLevels = { rain: 0, brown: 0, hearth: 0 };

const SWEEP_UP_THRESHOLD = -45;
const SWEEP_DOWN_THRESHOLD = 55;
const SEEK_HOLD_MS = 350;

export const FloatingMediaPlayer: React.FC<FloatingMediaPlayerProps> = ({
  dockState,
  hideMiniBar = false,
  isObscured = false,
  youtubeBedsideOpen = false,
  isShort = false,
  bedsideScreenMode = 'keep-on',
  railExpanded = false,
  currentTrack,
  allTracks = [],
  downloadedIds = [],
  isPlaying,
  isSpotifyActive = false,
  isBuffering = false,
  isOfflineCached,
  liveRadioMeta = null,
  audioError = null,
  elapsedSec,
  volume,
  warmthHz,
  effectiveWarmthHz: _effectiveWarmthHz,
  videoAudioOnly: _videoAudioOnly,
  limiterEnabled: _limiterEnabled,
  acousticDescentEnabled: _acousticDescentEnabled,
  voiceCrossfadeEnabled: _voiceCrossfadeEnabled,
  voiceCrossfadePct: _voiceCrossfadePct,
  mixerLevels = DEFAULT_MIXER_LEVELS,
  activeTimerMin,
  remainingTimerSec,
  currentBreathing,
  breathingPhase,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onSwitchChannel,
  onExpandFullscreen,
  onMinimize,
  onDismiss,
  onSeekElapsed,
  onVolumeChange,
  onWarmthChange,
  onSelectTimer,
  onMixerLayerChange,
  onCycleBreathing,
  onToggleVideoAudioOnly: _onToggleVideoAudioOnly,
  onToggleLimiter: _onToggleLimiter,
  onToggleAcousticDescent: _onToggleAcousticDescent,
  onToggleVoiceCrossfade: _onToggleVoiceCrossfade,
  onOpenBlindMode,
  onCloseBlindMode,
  youtubePolicyPaused = false,
  youtubeSeekCommand = null,
  onYouTubeStateChange,
  onYouTubeProgress,
  onYouTubePolicyAutoPause,
  onOpenExternalBookmark,
  onRetryError,
  onResaveError,
  onPlayOriginalError,
  onDismissError,
}) => {
  const [dragY, setDragY] = useState<number>(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState<boolean>(false);
  const [sheetEntered, setSheetEntered] = useState<boolean>(false);
  const [isClosingFullscreen, setIsClosingFullscreen] = useState<boolean>(false);
  const [isExitingMini, setIsExitingMini] = useState<boolean>(false);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [showAllChannels, setShowAllChannels] = useState<boolean>(false);
  const [ambientThumbFailed, setAmbientThumbFailed] = useState<boolean>(false);

  const startYRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const seekHoldTimerRef = useRef<number | null>(null);
  const seekArmedRef = useRef<boolean>(false);
  const timerRadioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const dialogRef = useRef<HTMLElement | null>(null);
  const minimizeBtnRef = useRef<HTMLButtonElement | null>(null);
  const bedsideBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevYouTubeBedsideRef = useRef<boolean>(false);

  const isFullscreen = dockState === 'fullscreen';
  const isYouTubeTrack = isYouTubeBookmarkTrack(currentTrack);
  const isYouTubeBedside = Boolean(isFullscreen && isYouTubeTrack && youtubeBedsideOpen);
  const ytVideoId =
    isYouTubeTrack && currentTrack ? parseYouTubeUrl(currentTrack.externalUrl)?.videoId ?? null : null;
  const ytAmbientThumbUrl = ytVideoId
    ? `https://i.ytimg.com/vi/${encodeURIComponent(ytVideoId)}/hqdefault.jpg`
    : null;

  useEffect(() => {
    setAmbientThumbFailed(false);
  }, [ytAmbientThumbUrl]);

  useEffect(() => {
    const wasBedside = prevYouTubeBedsideRef.current;
    prevYouTubeBedsideRef.current = isYouTubeBedside;
    if (wasBedside && !isYouTubeBedside && isFullscreen) {
      window.requestAnimationFrame(() => {
        bedsideBtnRef.current?.focus({ preventScroll: true });
      });
    }
  }, [isYouTubeBedside, isFullscreen]);

  useEffect(() => {
    setSheetEntered(false);
    setIsClosingFullscreen(false);
    setIsExitingMini(false);
    setIsDraggingSheet(false);
    setDragY(0);
    setIsScrolled(false);
    setShowAllChannels(false);
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, [dockState]);

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    minimizeBtnRef.current?.focus({ preventScroll: true });
    const focusRaf = window.requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (!document.activeElement || !dialog.contains(document.activeElement)) {
        minimizeBtnRef.current?.focus({ preventScroll: true });
      }
    });
    return () => {
      window.cancelAnimationFrame(focusRaf);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen || isObscured) return undefined;
    const handleTrapKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter(
        (el) =>
          el.tabIndex >= 0 &&
          el.getClientRects().length > 0 &&
          !el.closest('[inert]') &&
          window.getComputedStyle(el).visibility !== 'hidden'
      );
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !dialog.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }
      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleTrapKeyDown);
    return () => document.removeEventListener('keydown', handleTrapKeyDown);
  }, [isFullscreen, isObscured]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (seekHoldTimerRef.current !== null) window.clearTimeout(seekHoldTimerRef.current);
    };
  }, []);

  const otherTracks = useMemo(() => {
    if (!currentTrack || allTracks.length === 0) return [];
    return allTracks
      .filter((t) => t.id !== currentTrack.id && !isBookmarkOnlyTrack(t))
      .sort((a, b) => {
        const aNum = Number.parseInt(a.channelIndex, 10);
        const bNum = Number.parseInt(b.channelIndex, 10);
        if (Number.isFinite(aNum) && Number.isFinite(bNum) && aNum !== bNum) {
          return aNum - bNum;
        }
        return a.channelIndex.localeCompare(b.channelIndex);
      });
  }, [allTracks, currentTrack]);

  if (dockState === 'hidden' || !currentTrack) {
    return null;
  }

  if (dockState === 'mini' && hideMiniBar) {
    return null;
  }

  const isRadioStream = isRadioStreamTrack(currentTrack);
  const isSpotifyCustom = isSpotifyBookmarkTrack(currentTrack);
  const spotifyMode = isSpotifyCustom ? getSpotifyPlaybackMode() : null;
  const isSpotifyFallback = Boolean(isSpotifyCustom && spotifyMode && !spotifyMode.canControlInApp);

  const isOff = activeTimerMin === -1;
  const isEndOfTrack = activeTimerMin === -2;
  const safeRemainingSec = Number.isFinite(remainingTimerSec) ? Math.max(0, remainingTimerSec) : 0;
  const safeElapsedSec = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const safeDurationSec =
    Number.isFinite(currentTrack.durationSec) && currentTrack.durationSec > 0
      ? currentTrack.durationSec
      : 3600;
  const safeVolumePct = Number.isFinite(volume)
    ? Math.round(Math.max(0, Math.min(1, volume)) * 100)
    : 68;
  const volumeLabel = formatVolumeForDisplay(volume);
  const safeWarmthHz = Number.isFinite(warmthHz) ? warmthHz : 920;

  const timerReadout = isOff
    ? 'OFF'
    : isEndOfTrack
      ? isRadioStream
        ? 'LIVE'
        : 'END'
      : formatDurationClock(safeRemainingSec);
  const miniStatusText = isOff ? 'TIMER OFF' : `${formatDurationClock(safeRemainingSec)} LEFT`;

  const subtitleText = isYouTubeTrack
    ? 'YouTube · Visible in-app video'
    : isRadioStream
      ? liveRadioMeta?.title
        ? `Now playing · ${liveRadioMeta.title}`
        : `${currentTrack.creator} · 24/7 live stream · Plays when locked`
      : isSpotifyCustom && spotifyMode
        ? `Spotify · ${spotifyMode.label}`
        : currentTrack.isCustomBookmark
          ? `${PLATFORM_LABELS[currentTrack.source]} · ${currentTrack.frequencyTag}`
          : `${currentTrack.creator} · ${currentTrack.frequencyTag}`;

  const progressPct = Math.max(0, Math.min(100, (safeElapsedSec / safeDurationSec) * 100));

  const triggerMinimize = () => {
    if (isClosingFullscreen) return;
    setIsClosingFullscreen(true);
    if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      onMinimize();
    }, 160);
  };

  const triggerDismiss = () => {
    if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    if (isFullscreen) {
      if (isClosingFullscreen) return;
      setIsClosingFullscreen(true);
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        onDismiss();
      }, 160);
    } else {
      if (isExitingMini) return;
      setIsExitingMini(true);
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        onDismiss();
      }, 180);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    startYRef.current = e.clientY;
    setSheetEntered(true);
    setIsDraggingSheet(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const delta = e.clientY - startYRef.current;
    const clamped = isFullscreen
      ? Math.max(-12, Math.min(140, delta))
      : Math.max(-120, Math.min(18, delta));
    setDragY(clamped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const delta = e.clientY - startYRef.current;
    startYRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDraggingSheet(false);
    setDragY(0);

    if (!isFullscreen && delta < SWEEP_UP_THRESHOLD) {
      onExpandFullscreen();
    } else if (isFullscreen && delta > SWEEP_DOWN_THRESHOLD) {
      triggerMinimize();
    }
  };

  const clearSeekHold = () => {
    if (seekHoldTimerRef.current !== null) {
      window.clearTimeout(seekHoldTimerRef.current);
      seekHoldTimerRef.current = null;
    }
    seekArmedRef.current = false;
  };

  const seekAtClientX = (clientX: number) => {
    const bar = progressBarRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeekElapsed(Math.round(ratio * safeDurationSec));
  };

  const handleProgressPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    clearSeekHold();
    const x = e.clientX;
    const target = e.currentTarget;
    const pointerId = e.pointerId;
    seekHoldTimerRef.current = window.setTimeout(() => {
      seekHoldTimerRef.current = null;
      seekArmedRef.current = true;
      sleepAudioEngine.playMechanicalClick('normal');
      try {
        target.setPointerCapture(pointerId);
      } catch {
        // Ignore capture errors
      }
      seekAtClientX(x);
    }, SEEK_HOLD_MS);
  };

  const handleProgressPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!seekArmedRef.current) return;
    seekAtClientX(e.clientX);
  };

  const handleProgressPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    clearSeekHold();
  };

  const handleTimerRadioKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (idx + 1) % TIMER_PRESETS.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (idx - 1 + TIMER_PRESETS.length) % TIMER_PRESETS.length;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      onSelectTimer(TIMER_PRESETS[nextIdx].minutes);
      timerRadioRefs.current[nextIdx]?.focus();
    }
  };

  const sweepPillHandle = (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="slider"
      aria-label={
        isFullscreen ? 'Sweep down to minimize player' : 'Sweep up to open full screen player'
      }
      aria-valuenow={dragY}
      tabIndex={isFullscreen ? -1 : 0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' && !isFullscreen) onExpandFullscreen();
        if (e.key === 'ArrowDown' && isFullscreen) triggerMinimize();
      }}
      className="group flex w-full cursor-grab touch-none select-none items-center justify-center py-2 active:cursor-grabbing focus-visible:outline-none"
    >
      <span className="h-1 w-11 rounded-full bg-hairline transition-all duration-200 group-hover:w-14 dark:bg-night-hairline" />
    </div>
  );

  // Full-Screen Player Sheet — isolated, max 1 blur layer on backdrop, scrollable cards
  if (isFullscreen) {
    const visibleSwitchTracks = showAllChannels ? otherTracks : otherTracks.slice(0, 3);
    const activeTimerPresetIdx = TIMER_PRESETS.findIndex((p) => p.minutes === activeTimerMin);

    return (
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        data-testid={isYouTubeBedside ? 'youtube-bedside-shell' : undefined}
        aria-label={
          isYouTubeBedside ? `Bedside mode: ${currentTrack.title}` : `Now playing: ${currentTrack.title}`
        }
        style={{
          transform:
            !isYouTubeBedside && isDraggingSheet && dragY !== 0
              ? `translateY(${dragY}px)`
              : 'none',
        }}
        className={
          isYouTubeBedside
            ? 'bedside-yt-shell fixed inset-0 z-50 flex h-[100dvh] flex-col opacity-100 select-none'
            : `y2k-player-sheet fixed inset-0 z-40 flex h-[100dvh] flex-col transition-opacity duration-150 ${
                isClosingFullscreen ? 'opacity-0' : 'animate-overlay-fade opacity-100'
              }`
        }
      >
        {isYouTubeBedside ? (
          <div
            key="yt-bedside-ambient"
            aria-hidden="true"
            data-testid="youtube-bedside-ambient"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050407]"
          >
            {ytAmbientThumbUrl && !ambientThumbFailed ? (
              <img
                src={ytAmbientThumbUrl}
                alt=""
                onError={() => setAmbientThumbFailed(true)}
                className="bedside-yt-ambient-img"
              />
            ) : null}
            <div className="bedside-yt-ambient-vignette" />
          </div>
        ) : null}

        {/* Pinned Header (hidden in Bedside × YouTube) */}
        {!isYouTubeBedside ? (
          <div
            key="fp-header"
            className="y2k-sheet-header shrink-0 pt-[max(0.2rem,env(safe-area-inset-top))]"
          >
            {sweepPillHandle}

            <div className="mx-auto flex w-full max-w-[720px] items-center justify-between gap-1.5 px-2.5 pb-2.5 sm:gap-2.5 sm:px-3 m3-exp:px-6 m3-lg:max-w-[1040px]">
              <button
                ref={minimizeBtnRef}
                type="button"
                onClick={triggerMinimize}
                aria-label="Minimize player"
                className="y2k-tile y2k-text-primary flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
              >
                <ChevronDown className="h-5 w-5" />
              </button>

              <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5 sm:gap-2">
                <span className="y2k-chip shrink-0">CH {currentTrack.channelIndex}</span>

                {isScrolled ? (
                  <span className="y2k-text-primary min-w-0 truncate text-[13px] font-semibold">
                    {currentTrack.title}
                  </span>
                ) : (
                  <>
                    <span className="y2k-sheet-category y2k-text-secondary shrink-0 text-xs font-semibold">
                      {CATEGORY_LABELS[currentTrack.category]}
                    </span>
                    {isOfflineCached ? (
                      <span className="y2k-chip shrink-0">SAVED</span>
                    ) : null}
                  </>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {isYouTubeTrack ? (
                  <button
                    ref={bedsideBtnRef}
                    type="button"
                    data-testid="youtube-bedside-btn"
                    onClick={onOpenBlindMode}
                    aria-label="Enter Bedside mode"
                    title="Bedside mode"
                    className="y2k-tile y2k-accent-text inline-flex h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                  >
                    <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bedside</span>
                  </button>
                ) : !isSpotifyFallback ? (
                  <button
                    type="button"
                    onClick={onOpenBlindMode}
                    aria-label="Enter Bedside Alarm-Clock Mode"
                    title="Bedside mode"
                    className="y2k-tile y2k-accent-text flex h-12 w-12 cursor-pointer items-center justify-center rounded-full active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                  >
                    <EyeOff className="h-4 w-4" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={triggerDismiss}
                  aria-label="Stop and close player"
                  title="Stop playback"
                  className="y2k-tile y2k-text-secondary flex h-12 w-12 cursor-pointer items-center justify-center rounded-full active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Scrollable Sheet Body (< 1200px single column max-w 720px; >= 1200px 2-col stage left / cards right) */}
        <div
          key="fp-body"
          ref={scrollContainerRef}
          onScroll={(e) => {
            const scrolledNow = e.currentTarget.scrollTop > 120;
            if (scrolledNow !== isScrolled) {
              setIsScrolled(scrolledNow);
            }
          }}
          className={
            isYouTubeBedside
              ? 'bedside-yt-body no-scrollbar relative z-10 flex flex-1 overflow-y-auto'
              : 'no-scrollbar flex-1 overflow-y-auto'
          }
        >
          <div
            key="fp-grid"
            className={
              isYouTubeBedside
                ? isShort
                  ? 'mx-auto grid w-full max-w-[1040px] flex-1 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-center gap-4'
                  : 'mx-auto flex w-full max-w-[540px] flex-1 flex-col justify-between gap-3'
                : 'mx-auto flex w-full max-w-[720px] flex-col gap-3.5 px-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-3 sm:px-6 m3-lg:grid m3-lg:max-w-[1040px] m3-lg:grid-cols-[minmax(360px,420px)_1fr] m3-lg:items-start m3-lg:gap-6 m3-lg:pt-5'
            }
          >
            {/* Left / Top Stage Column */}
            <div
              key="fp-stage-col"
              className={
                isYouTubeBedside
                  ? 'flex min-w-0 shrink-0 flex-col justify-center'
                  : 'flex flex-col gap-2.5 sm:gap-3 m3-lg:sticky m3-lg:top-5'
              }
            >
              {/* Compact Hero Stage Card (~200px) */}
              <div
                key="fp-stage-card"
                className={
                  isYouTubeBedside
                    ? isShort
                      ? 'bedside-yt-stage-landscape mx-auto w-full shrink-0'
                      : 'w-full shrink-0'
                    : 'y2k-card shrink-0 space-y-2.5 p-3.5 sm:p-4'
                }
              >
                {!isYouTubeBedside ? (
                  <div
                    key="fp-lcd"
                    role="status"
                    aria-live="polite"
                    className="lcd space-y-1.5 px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between text-[12px] font-extrabold leading-none">
                      <span>
                        {isSpotifyFallback
                          ? 'EXTERNAL SPOTIFY'
                          : isPlaying
                            ? isBuffering
                              ? 'BUFFERING…'
                              : 'PLAYING'
                            : 'PAUSED'}
                      </span>
                      <span className="y2k-lcd-subtle">VOL {volumeLabel}</span>
                    </div>

                    <LcdMarquee
                      text={currentTrack.title}
                      className="text-[19px] font-extrabold leading-tight sm:text-[21px]"
                    />

                    <div className="flex items-center justify-between text-[12px] font-extrabold leading-none">
                      <span>
                        {isSpotifyFallback ? 'MODE OPEN IN SPOTIFY' : `TIMER ${timerReadout}`}
                      </span>
                    </div>
                  </div>
                ) : null}

                {!isYouTubeBedside ? (
                  <AudioErrorStrip
                    key="fp-err"
                    error={audioError}
                    onRetry={onRetryError}
                    onResave={onResaveError}
                    onPlayOriginal={onPlayOriginalError}
                    onDismiss={onDismissError}
                  />
                ) : null}

                {isYouTubeTrack ? (
                  <YouTubeVisiblePlayer
                    key={currentTrack.id}
                    track={currentTrack}
                    isPlaying={isPlaying}
                    isVisible={isFullscreen && !isObscured}
                    volume={volume}
                    layoutMode={isYouTubeBedside ? 'bedside' : 'full'}
                    seekCommand={youtubeSeekCommand}
                    policyPausedNotice={youtubePolicyPaused}
                    onPlaybackStateChange={(state) => onYouTubeStateChange?.(state)}
                    onProgress={(cur, dur) => onYouTubeProgress?.(cur, dur)}
                    onPolicyAutoPause={() => onYouTubePolicyAutoPause?.()}
                    onPauseBeforeExternal={() => onYouTubeStateChange?.('paused')}
                  />
                ) : isSpotifyCustom && spotifyMode ? (
                  <div className="y2k-tray space-y-2.5 rounded-[14px] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        data-testid="spotify-mode-badge"
                        className={spotifyMode.canControlInApp ? 'y2k-chip' : 'y2k-chip-idle'}
                      >
                        {spotifyMode.badge}
                      </span>
                      <span className="y2k-text-secondary text-[11px] font-semibold">
                        {spotifyMode.label}
                      </span>
                    </div>
                    <p className="y2k-text-secondary text-xs leading-relaxed">
                      {spotifyMode.detail}
                    </p>
                    {!isSpotifyFallback ? (
                      <PlayerMediaStage category={currentTrack.category} isSpinning={isPlaying} />
                    ) : null}
                  </div>
                ) : (
                  <PlayerMediaStage category={currentTrack.category} isSpinning={isPlaying} />
                )}
              </div>

              {!isYouTubeBedside ? (
                <React.Fragment key="fp-stage-chrome">
                  {/* Single quiet subtitle line */}
                  <p className="y2k-text-secondary truncate px-1 text-center text-[13px] font-semibold leading-tight">
                    {subtitleText}
                  </p>

                  {/* Live stream badge row or 3px seekable progress line */}
                  {isRadioStream ? (
                    <div
                      data-testid="radio-live-indicator"
                      className="y2k-lcd-subtle flex items-center justify-between px-1 font-lcd text-[11px] font-extrabold tabular-nums"
                    >
                      <span>24/7 LIVE STREAM</span>
                      <span>{formatDurationClock(safeElapsedSec)}</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5 px-1">
                      <div
                        ref={progressBarRef}
                        onPointerDown={handleProgressPointerDown}
                        onPointerMove={handleProgressPointerMove}
                        onPointerUp={handleProgressPointerUp}
                        onPointerCancel={handleProgressPointerUp}
                        role="progressbar"
                        aria-label="Track progress"
                        aria-valuemin={0}
                        aria-valuemax={safeDurationSec}
                        aria-valuenow={safeElapsedSec}
                        className="flex h-5 cursor-default touch-pan-y items-center"
                      >
                        <div className="y2k-progress-track h-[3px] w-full overflow-hidden rounded-full">
                          <div
                            style={{ width: `${progressPct.toFixed(2)}%` }}
                            className="y2k-progress-fill h-full rounded-full transition-[width] duration-300"
                          />
                        </div>
                      </div>

                      <div className="y2k-lcd-subtle flex justify-between font-lcd text-[11px] font-extrabold tabular-nums">
                        <span>{formatDurationClock(safeElapsedSec)}</span>
                        <span>{formatDurationClock(safeDurationSec)}</span>
                      </div>
                    </div>
                  )}

                  {/* Transport Controls */}
                  <div className="flex shrink-0 items-center justify-center gap-2 pt-0.5 sm:gap-3.5">
                    <button
                      type="button"
                      onClick={onPrevTrack}
                      aria-label="Previous channel"
                      className="y2k-tile y2k-text-primary flex h-12 w-12 cursor-pointer items-center justify-center rounded-full active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                    >
                      <SkipBack className="h-5 w-5" />
                    </button>

                    {isSpotifyFallback ? (
                      <button
                        type="button"
                        data-testid="spotify-open-external-btn"
                        onClick={() => {
                          if (onOpenExternalBookmark) {
                            onOpenExternalBookmark(currentTrack);
                          } else {
                            openExternalLink(currentTrack.externalUrl);
                          }
                        }}
                        aria-label={`Open ${currentTrack.title} in Spotify`}
                        className="y2k-start-btn !h-[54px] flex min-w-[148px] cursor-pointer items-center justify-center gap-2 px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber sm:min-w-[184px] sm:px-6 sm:text-base"
                      >
                        <ExternalLink className="relative h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="relative">Open in Spotify</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onTogglePlay}
                        aria-label={isPlaying ? 'Pause sleep audio' : 'Play sleep audio'}
                        className="y2k-start-btn !h-[54px] flex min-w-[140px] cursor-pointer items-center justify-center gap-2.5 px-5 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber sm:min-w-[164px] sm:px-6"
                      >
                        {isPlaying ? (
                          <Pause className="relative h-5 w-5" />
                        ) : (
                          <Play className="relative h-5 w-5 translate-x-[1px]" />
                        )}
                        <span className="relative">{isPlaying ? 'Pause' : 'Play'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onNextTrack}
                      aria-label="Next channel"
                      className="y2k-tile y2k-text-primary flex h-12 w-12 cursor-pointer items-center justify-center rounded-full active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                    >
                      <SkipForward className="h-5 w-5" />
                    </button>
                  </div>
                </React.Fragment>
              ) : null}
            </div>

            {/* Right / Below Column */}
            <div
              key="fp-right-col"
              className={
                isYouTubeBedside
                  ? isShort
                    ? 'flex min-w-0 flex-col justify-center'
                    : 'flex min-w-0 flex-1 flex-col justify-between'
                  : 'flex flex-col gap-3.5 pt-1 m3-lg:pt-0'
              }
            >
              {isYouTubeBedside ? (
                <YouTubeBedsidePanel
                  key="yt-bedside-panel"
                  currentTrack={currentTrack}
                  isPlaying={isPlaying}
                  isBuffering={isBuffering}
                  volume={volume}
                  activeTimerMin={activeTimerMin}
                  remainingTimerSec={remainingTimerSec}
                  isShort={isShort}
                  bedsideScreenMode={bedsideScreenMode}
                  onTogglePlay={onTogglePlay}
                  onSelectTimer={onSelectTimer}
                  onVolumeChange={onVolumeChange}
                  onExitBedside={() => onCloseBlindMode?.()}
                />
              ) : (
                <React.Fragment key="fp-cards">
              {/* Card 1: Sound & sleep timer */}
              <section
                aria-label="Sound and sleep timer"
                className="y2k-card-sm shrink-0 space-y-3.5 p-4"
              >
                <div
                  aria-hidden="true"
                  className="mx-auto -mt-1 h-[3.5px] w-9 rounded-full bg-hairline/70 dark:bg-night-hairline"
                />

                <div className="flex items-center justify-between gap-2">
                  <h2 className="y2k-heading text-sm">Sound &amp; sleep timer</h2>
                  <span className="y2k-chip shrink-0">{timerReadout}</span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 m3-lg:grid-cols-1">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="y2k-text-secondary">Volume</span>
                      <span className="font-lcd text-sm font-extrabold text-ink dark:text-night-led-amber">
                        {volumeLabel}
                      </span>
                    </div>
                    <HardwareFader
                      value={safeVolumePct}
                      min={0}
                      max={100}
                      onChange={(pct) => onVolumeChange(pct / 100)}
                      ariaLabel="Master sleep volume"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="y2k-text-secondary">Tone warmth</span>
                      <span className="font-lcd text-xs font-extrabold text-ink dark:text-night-led-amber">
                        {safeWarmthHz < 650
                          ? 'DEEP WARM'
                          : safeWarmthHz < 1600
                            ? 'BALANCED'
                            : 'CLEAR'}
                      </span>
                    </div>
                    <HardwareFader
                      value={safeWarmthHz}
                      min={240}
                      max={3200}
                      step={20}
                      onChange={onWarmthChange}
                      ariaLabel="Tone warmth filter"
                    />
                  </div>
                </div>

                <div
                  aria-hidden="true"
                  className="h-px w-full bg-hairline/40 dark:bg-night-hairline/40"
                />

                <div className="space-y-2">
                  <span className="y2k-text-secondary block text-xs font-semibold">
                    Sleep timer
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Sleep timer"
                    className="y2k-tray grid grid-cols-3 gap-1.5 rounded-[16px] p-[5px] sm:grid-cols-6 m3-lg:grid-cols-3"
                  >
                    {TIMER_PRESETS.map((preset, idx) => {
                      const isSelected = activeTimerMin === preset.minutes;
                      const chipText =
                        preset.minutes === -1
                          ? 'OFF'
                          : preset.minutes === -2
                            ? 'END'
                            : String(preset.minutes);
                      const focusable =
                        isSelected || (activeTimerPresetIdx === -1 && idx === 0);

                      return (
                        <button
                          key={preset.label}
                          ref={(el) => {
                            timerRadioRefs.current[idx] = el;
                          }}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          aria-label={preset.label}
                          tabIndex={focusable ? 0 : -1}
                          onClick={() => onSelectTimer(preset.minutes)}
                          onKeyDown={(e) => handleTimerRadioKeyDown(e, idx)}
                          className={`cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
                            isSelected ? 'y2k-seg-btn-active' : 'y2k-seg-btn'
                          }`}
                        >
                          {chipText}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  aria-hidden="true"
                  className="h-px w-full bg-hairline/40 dark:bg-night-hairline/40"
                />

                {/* Sleep Lab ambient layers quick readout & control */}
                <div data-testid="player-layers-row" className="space-y-2">
                  {(() => {
                    const activeLayerCount = MIXER_LAYERS.filter(
                      (layer) => mixerLevels[layer.id] > 0.01
                    ).length;
                    return (
                      <div className="flex items-center justify-between gap-2">
                        <span className="y2k-text-secondary text-xs font-semibold">Layers</span>
                        <span
                          className={
                            !isSpotifyActive && activeLayerCount > 0 ? 'y2k-chip' : 'y2k-chip-idle'
                          }
                        >
                          {isSpotifyActive
                            ? 'OFF FOR SPOTIFY'
                            : activeLayerCount > 0
                              ? `${activeLayerCount}/3 ON`
                              : 'OFF'}
                        </span>
                      </div>
                    );
                  })()}

                  {isSpotifyActive ? (
                    <p className="y2k-text-secondary text-xs">
                      Ambient layers are switched off while Spotify plays.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 m3-lg:grid-cols-1">
                      {MIXER_LAYERS.map((layer) => {
                        const pct = Math.round(
                          Math.max(0, Math.min(1, mixerLevels[layer.id] ?? 0)) * 100
                        );
                        return (
                          <div key={layer.id} className="flex flex-col gap-0.5">
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span className="y2k-text-secondary">{layer.label}</span>
                              <span className="font-lcd text-xs font-extrabold text-ink dark:text-night-led-amber">
                                {pct}
                              </span>
                            </div>
                            <HardwareFader
                              value={pct}
                              min={0}
                              max={100}
                              onChange={(nextPct) =>
                                onMixerLayerChange?.(layer.id, nextPct / 100)
                              }
                              ariaLabel={`${layer.label} layer level`}
                              ariaValueText={`${pct}%`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* Card 2: Breathing pacer */}
              <section
                aria-label="Breathing pacer"
                className="y2k-card-sm shrink-0 space-y-3 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="y2k-heading text-sm">Breathing pacer</h2>
                    <p className="y2k-text-secondary text-xs">{currentBreathing.summary}</p>
                  </div>

                  <button
                    type="button"
                    onClick={onCycleBreathing}
                    aria-label={`Change breathing pacer, currently ${currentBreathing.label}`}
                    className="-my-1 inline-flex min-h-[48px] shrink-0 cursor-pointer items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                  >
                    <span
                      className={`${
                        currentBreathing.id !== 'off' ? 'y2k-chip' : 'y2k-chip-idle'
                      } !h-8 !px-3`}
                    >
                      <Wind className="h-3.5 w-3.5" />
                      <span>{currentBreathing.label}</span>
                    </span>
                  </button>
                </div>

                <div className="font-lcd text-[13px] font-extrabold tracking-wider text-ink dark:text-night-led-amber">
                  {breathingPhase.phase.toUpperCase()}
                  {breathingPhase.secondsLeft > 0 ? ` (${breathingPhase.secondsLeft}S)` : ''}
                </div>

                <div className="y2k-fader-track h-[7px] w-full overflow-hidden rounded-full">
                  <div
                    style={{ width: `${Math.round(breathingPhase.progress * 100)}%` }}
                    className="y2k-fader-fill h-full rounded-full transition-all duration-700"
                  />
                </div>
              </section>

              {/* Card 3: Switch channel */}
              {otherTracks.length > 0 ? (
                <section
                  aria-label="Switch channel"
                  className="y2k-card-sm shrink-0 space-y-2.5 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="y2k-heading text-sm">Switch channel</h2>
                  </div>

                  <div id="switch-channel-list" className="space-y-2">
                    {visibleSwitchTracks.map((track) => {
                      const isSaved = downloadedIds.includes(track.id);
                      const durationMin = Math.round(track.durationSec / 60);
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => onSwitchChannel?.(track)}
                          aria-label={`Switch to Channel ${track.channelIndex}, ${track.title}`}
                          className="y2k-switch-row flex min-h-[70px] w-full cursor-pointer items-stretch overflow-hidden text-left transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                        >
                          <div className="y2k-spine !w-[26px] shrink-0">
                            <span className="y2k-spine-label !text-[10px]">
                              CH {track.channelIndex}
                            </span>
                          </div>

                          <div className="flex min-w-0 flex-1 items-center justify-between gap-2.5 px-3 py-2.5">
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              {track.category === 'broadcast' ? (
                                <CassetteMiniGlyph />
                              ) : (
                                <CdDiscGlyph
                                  variant="case"
                                  isSpinning={false}
                                  className="!h-9 !w-9 shrink-0"
                                />
                              )}

                              <div className="min-w-0 flex-1">
                                <p className="y2k-text-primary line-clamp-2 text-[14px] font-semibold leading-snug">
                                  {track.title}
                                </p>
                                <p className="y2k-text-secondary mt-0.5 text-[11px] leading-tight">
                                  {CATEGORY_LABELS[track.category]} · {durationMin} min
                                </p>
                              </div>
                            </div>

                            {isRadioStreamTrack(track) ? (
                              <span className="y2k-chip shrink-0">LIVE</span>
                            ) : !track.isCustomBookmark ? (
                              <span
                                className={`shrink-0 ${isSaved ? 'y2k-chip' : 'y2k-chip-idle'}`}
                              >
                                {isSaved ? 'SAVED' : 'SAVE'}
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {otherTracks.length > 3 ? (
                    <button
                      type="button"
                      aria-expanded={showAllChannels}
                      aria-controls="switch-channel-list"
                      onClick={() => setShowAllChannels((prev) => !prev)}
                      className="y2k-action-muted flex min-h-[48px] w-full cursor-pointer items-center justify-center px-4 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
                    >
                      {showAllChannels
                        ? 'Show fewer channels'
                        : `See all ${allTracks.length} channels ›`}
                    </button>
                  ) : null}
                </section>
              ) : null}
                </React.Fragment>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Slim MP3 Mini Player docked above Tab Bar (landscape phone mode)
  const miniMotionClass = isExitingMini
    ? 'animate-mini-exit'
    : !sheetEntered
      ? 'animate-mini-rise'
      : isDraggingSheet
        ? 'transition-none'
        : 'transition-transform duration-300 ease-m3';

  const railLeftClass = railExpanded ? 'm3-md:left-[244px]' : 'm3-md:left-[104px]';

  return (
    <section
      aria-label="Mini Sleep Media Player"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && !isExitingMini) {
          setSheetEntered(true);
        }
      }}
      style={
        sheetEntered && !isExitingMini && dragY !== 0
          ? { transform: `translateY(${dragY}px)` }
          : undefined
      }
      className={`y2k-card-sm fixed inset-x-3 bottom-[calc(88px+env(safe-area-inset-bottom))] z-40 mx-auto h-auto max-w-[680px] rounded-[20px] p-1.5 m3-md:bottom-4 m3-md:right-6 short:bottom-3 short:left-[96px] short:right-4 ${railLeftClass} ${miniMotionClass}`}
    >
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onExpandFullscreen}
          data-full-player-opener="mini-lcd"
          aria-label={`Open full player for ${currentTrack.title}`}
          className="lcd flex min-h-[48px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 !rounded-[12px] px-3 py-2 text-left text-[12px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
        >
          <LcdMarquee
            text={`CH ${currentTrack.channelIndex} · ${currentTrack.title}`}
            className="min-w-0 flex-1"
          />
          <span className="shrink-0 whitespace-nowrap font-extrabold">{miniStatusText}</span>
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause sleep audio' : 'Resume sleep audio'}
          className="y2k-round-play shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
        >
          {isPlaying ? (
            <Pause className="h-4 w-4" fill="currentColor" />
          ) : (
            <Play className="h-4 w-4 translate-x-[1px]" fill="currentColor" />
          )}
        </button>

        <button
          type="button"
          onClick={onExpandFullscreen}
          data-full-player-opener="mini-expand"
          aria-label="Open full screen player"
          title="Expand player"
          className="hidden h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full y2k-text-secondary transition-colors hover:y2k-text-primary m3-md:inline-flex"
        >
          <ChevronUp className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={triggerDismiss}
          aria-label="Stop and hide media player"
          title="Stop playback"
          className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full y2k-text-secondary transition-colors hover:y2k-text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <AudioErrorStrip
        error={audioError}
        compact
        onRetry={onRetryError}
        onResave={onResaveError}
        onPlayOriginal={onPlayOriginalError}
        onDismiss={onDismissError}
      />
    </section>
  );
};

export default FloatingMediaPlayer;
