import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { ExternalLink, Pause, ShieldAlert } from 'lucide-react';
import type { SleepTrack } from '../types/sleep';
import {
  hasNativeSystemVolumeSync,
  isCapacitorAppPluginAvailable,
  openExternalLink,
} from '../utils/nativePlatform';
import { parseYouTubeUrl } from '../utils/youtubeEngine';

interface YTPlayerInstance {
  playVideo?: () => void;
  pauseVideo?: () => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume?: (volume: number) => void;
  mute?: () => void;
  unMute?: () => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerState?: () => number;
  destroy?: () => void;
}

interface YTGlobal {
  Player: new (
    elementId: string,
    options: {
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED?: number;
    ENDED?: number;
    PLAYING?: number;
    PAUSED?: number;
    BUFFERING?: number;
    CUED?: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTGlobal> | null = null;

function ensureYouTubeIframeApi(): Promise<YTGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No browser window'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YTGlobal>((resolve, reject) => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      ytApiPromise = null;
      reject(new Error('YouTube IFrame API load timed out'));
    }, 12000);

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // Ignore chained callback errors
      }
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        ytApiPromise = null;
        reject(new Error('YouTube IFrame API did not initialize'));
      }
    };

    const existing = document.getElementById('still-yt-iframe-api');
    if (!existing) {
      const script = document.createElement('script');
      script.id = 'still-yt-iframe-api';
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        ytApiPromise = null;
        reject(new Error('Could not load YouTube player script'));
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export interface YouTubeVisiblePlayerProps {
  readonly track: SleepTrack;
  readonly isPlaying: boolean;
  readonly isVisible: boolean;
  readonly volume: number;
  readonly layoutMode?: 'full' | 'bedside';
  readonly seekCommand?: { readonly sec: number; readonly seq: number } | null;
  readonly policyPausedNotice?: boolean;
  readonly onPlaybackStateChange: (state: 'playing' | 'paused' | 'buffering' | 'ended') => void;
  readonly onProgress: (currentTimeSec: number, durationSec: number) => void;
  readonly onPolicyAutoPause: () => void;
  readonly onPauseBeforeExternal?: () => void;
}

/**
 * Visible YouTube IFrame Player embedded inside STILL's Full Player and Bedside × YouTube screens.
 * Follows YouTube Terms: stays clearly visible on screen whenever playing and
 * pauses automatically if STILL moves to the background or the screen locks.
 */
export const YouTubeVisiblePlayer: React.FC<YouTubeVisiblePlayerProps> = ({
  track,
  isPlaying,
  isVisible,
  volume,
  layoutMode = 'full',
  seekCommand = null,
  policyPausedNotice = false,
  onPlaybackStateChange,
  onProgress,
  onPolicyAutoPause,
  onPauseBeforeExternal,
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const iframeId = `still-yt-player-${reactId}`;

  const parsed = useMemo(() => parseYouTubeUrl(track.externalUrl), [track.externalUrl]);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [apiReady, setApiReady] = useState<boolean>(false);

  const playerRef = useRef<YTPlayerInstance | null>(null);
  const lastYtStateRef = useRef<number>(-1);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const isVisibleRef = useRef<boolean>(isVisible);
  const volumeRef = useRef<number>(volume);
  const callbacksRef = useRef({
    onPlaybackStateChange,
    onProgress,
    onPolicyAutoPause,
  });

  isPlayingRef.current = isPlaying;
  isVisibleRef.current = isVisible;
  volumeRef.current = volume;
  callbacksRef.current = {
    onPlaybackStateChange,
    onProgress,
    onPolicyAutoPause,
  };

  const embedUrl = useMemo(() => {
    if (!parsed) return '';
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://localhost';
    const params = new URLSearchParams({
      enablejsapi: '1',
      playsinline: '1',
      rel: '0',
      modestbranding: '1',
      origin,
    });
    if (parsed.videoId) {
      if (parsed.playlistId) params.set('list', parsed.playlistId);
      if (parsed.startSec > 0) params.set('start', String(parsed.startSec));
      return `https://www.youtube.com/embed/${encodeURIComponent(parsed.videoId)}?${params.toString()}`;
    }
    if (parsed.playlistId) {
      params.set('listType', 'playlist');
      params.set('list', parsed.playlistId);
      return `https://www.youtube.com/embed/videoseries?${params.toString()}`;
    }
    return '';
  }, [parsed]);

  const applyVolumeToPlayer = (player: YTPlayerInstance | null, vol: number) => {
    if (!player) return;
    try {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.68));
      // On Android with STREAM_MUSIC synced, hardware scales loudness cleanly; avoid double attenuation
      const pct = hasNativeSystemVolumeSync()
        ? clamped <= 0.001
          ? 0
          : 100
        : Math.round(clamped * 100);
      if (pct <= 0) {
        player.mute?.();
        player.setVolume?.(0);
      } else {
        player.unMute?.();
        player.setVolume?.(pct);
      }
    } catch {
      // Ignore YT volume API transient errors
    }
  };

  useEffect(() => {
    if (!embedUrl) return undefined;
    let cancelled = false;
    setEmbedError(null);
    setApiReady(false);
    lastYtStateRef.current = -1;

    void ensureYouTubeIframeApi()
      .then((YT) => {
        if (cancelled) return;
        const player = new YT.Player(iframeId, {
          events: {
            onReady: (ev) => {
              if (cancelled) {
                try {
                  ev.target?.destroy?.();
                } catch {
                  // Ignore cleanup error
                }
                return;
              }
              playerRef.current = ev.target;
              setApiReady(true);
              applyVolumeToPlayer(ev.target, volumeRef.current);
              const dur = ev.target?.getDuration?.();
              if (typeof dur === 'number' && Number.isFinite(dur) && dur > 0) {
                callbacksRef.current.onProgress(0, Math.round(dur));
              }
              if (isPlayingRef.current && isVisibleRef.current && document.visibilityState === 'visible') {
                try {
                  ev.target?.playVideo?.();
                } catch {
                  // Ignore autoplay restriction
                }
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const code = ev.data;
              lastYtStateRef.current = code;
              if (code === 1) {
                if (!isVisibleRef.current || document.visibilityState !== 'visible') {
                  try {
                    ev.target?.pauseVideo?.();
                  } catch {
                    // Ignore pause error
                  }
                  callbacksRef.current.onPolicyAutoPause();
                  return;
                }
                setEmbedError(null);
                callbacksRef.current.onPlaybackStateChange('playing');
              } else if (code === 2) {
                callbacksRef.current.onPlaybackStateChange('paused');
              } else if (code === 3) {
                callbacksRef.current.onPlaybackStateChange('buffering');
              } else if (code === 0) {
                callbacksRef.current.onPlaybackStateChange('ended');
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              const code = ev?.data;
              const detail =
                code === 101 || code === 150
                  ? 'Uploader disabled embedded playback for this video.'
                  : code === 100
                    ? 'This YouTube video is unavailable or private.'
                    : `YouTube player could not load in-app (Error ${code ?? 'unknown'}).`;
              setEmbedError(detail);
              callbacksRef.current.onPlaybackStateChange('paused');
            },
          },
        });
        playerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) {
          setEmbedError('Could not load the YouTube player right now.');
          callbacksRef.current.onPlaybackStateChange('paused');
        }
      });

    return () => {
      cancelled = true;
      const p = playerRef.current;
      playerRef.current = null;
      if (p) {
        try {
          p.pauseVideo?.();
          p.destroy?.();
        } catch {
          // Ignore teardown errors
        }
      }
    };
  }, [iframeId, embedUrl]);

  // Sync Play / Pause & visibility enforcement
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !apiReady) return;
    if (!isVisible) {
      if (lastYtStateRef.current === 1 || lastYtStateRef.current === 3) {
        try {
          player.pauseVideo?.();
        } catch {
          // Ignore pause errors
        }
        callbacksRef.current.onPolicyAutoPause();
      }
      return;
    }

    try {
      if (isPlaying) {
        if (lastYtStateRef.current !== 1) {
          applyVolumeToPlayer(player, volumeRef.current);
          player.playVideo?.();
        }
      } else if (lastYtStateRef.current === 1 || lastYtStateRef.current === 3) {
        player.pauseVideo?.();
      }
    } catch {
      // Ignore YT control transient errors
    }
  }, [isPlaying, isVisible, apiReady]);

  // Sync volume slider / hardware keys -> YT Player volume
  useEffect(() => {
    if (!apiReady) return;
    applyVolumeToPlayer(playerRef.current, volume);
  }, [volume, apiReady]);

  // Sync timeline seeks
  useEffect(() => {
    if (!apiReady || !seekCommand) return;
    try {
      playerRef.current?.seekTo?.(seekCommand.sec, true);
    } catch {
      // Ignore seek error
    }
  }, [seekCommand, apiReady]);

  // Poll playback progress while active
  useEffect(() => {
    if (!isPlaying || !isVisible || !apiReady) return undefined;
    const id = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      try {
        const cur = p.getCurrentTime?.() ?? 0;
        const dur = p.getDuration?.() ?? 0;
        if (Number.isFinite(cur) && cur >= 0) {
          callbacksRef.current.onProgress(
            Math.floor(cur),
            Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 0
          );
        }
      } catch {
        // Ignore progress read error
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, isVisible, apiReady]);

  // YouTube policy guard: immediately pause when app backgrounds or screen locks
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const pauseForBackground = () => {
      const p = playerRef.current;
      const activeYt =
        isPlayingRef.current || lastYtStateRef.current === 1 || lastYtStateRef.current === 3;
      if (p) {
        try {
          p.pauseVideo?.();
        } catch {
          // Ignore pause error
        }
      }
      if (activeYt) {
        callbacksRef.current.onPolicyAutoPause();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') {
        pauseForBackground();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', pauseForBackground);

    let mounted = true;
    let removeCapListener: (() => Promise<void>) | null = null;
    if (isCapacitorAppPluginAvailable()) {
      try {
        void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
          if (mounted && !isActive) {
            pauseForBackground();
          }
        })
          .then((handle) => {
            if (!mounted) {
              void handle.remove().catch(() => {
                // Ignore listener cleanup errors
              });
            } else {
              removeCapListener = () => handle.remove();
            }
          })
          .catch(() => {
            // Ignore unimplemented App plugin errors in mocked Android bridges
          });
      } catch {
        // Ignore synchronous bridge errors
      }
    }

    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', pauseForBackground);
      if (removeCapListener) {
        void removeCapListener().catch(() => {
          // Ignore listener cleanup errors
        });
      }
    };
  }, []);

  const handleOpenExternal = () => {
    try {
      playerRef.current?.pauseVideo?.();
    } catch {
      // Ignore pause error
    }
    onPauseBeforeExternal?.();
    openExternalLink(track.externalUrl);
  };

  const isBedsideLayout = layoutMode === 'bedside';

  if (!parsed || !embedUrl) {
    return (
      <div
        className={
          isBedsideLayout
            ? 'flex flex-col gap-2 rounded-[14px] border border-[#F2A84B]/20 bg-[#110C05]/90 p-3.5 text-xs text-[#E8A65A]'
            : 'y2k-tray flex flex-col gap-2.5 rounded-[14px] p-3.5 text-xs'
        }
      >
        <p className={isBedsideLayout ? 'font-semibold text-[#F2A84B]' : 'y2k-text-primary font-semibold'}>
          Invalid YouTube link
        </p>
        <p className={isBedsideLayout ? 'text-[#8E877C]' : 'y2k-text-secondary'}>
          This saved link couldn&apos;t be parsed as a playable YouTube video or playlist.
        </p>
        <button
          type="button"
          data-testid="youtube-open-external-btn"
          onClick={handleOpenExternal}
          className={
            isBedsideLayout
              ? 'bedside-outline-muted inline-flex !h-11 !min-h-[44px] cursor-pointer items-center justify-center gap-1.5 px-3 text-xs font-semibold'
              : 'y2k-action-muted inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 px-3 text-xs font-semibold'
          }
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Open in YouTube</span>
        </button>
      </div>
    );
  }

  return (
    <div data-testid="youtube-visible-player" className={isBedsideLayout ? 'space-y-1.5' : 'space-y-2.5'}>
      <div
        className={`relative aspect-video min-h-[200px] min-w-[200px] w-full overflow-hidden bg-black ring-1 ${
          isBedsideLayout
            ? 'rounded-[16px] ring-[#F2A84B]/15'
            : 'rounded-[14px] ring-black/15 dark:ring-[#F2A84B]/15'
        }`}
      >
        <iframe
          id={iframeId}
          data-testid="youtube-visible-iframe"
          src={embedUrl}
          title={track.title}
          referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          className="block h-full w-full border-0"
        />
      </div>

      {embedError ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="youtube-embed-error"
          className={
            isBedsideLayout
              ? 'flex items-start gap-2 rounded-xl border border-[#F2A84B]/20 bg-[#110C05]/90 px-3 py-1.5 text-[11px] text-[#E8A65A]'
              : 'y2k-tray flex items-start gap-2 rounded-xl px-3 py-2 text-xs'
          }
        >
          <ShieldAlert
            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
              isBedsideLayout ? 'text-[#F2A84B]' : 'y2k-accent-text'
            }`}
            aria-hidden="true"
          />
          <p className={isBedsideLayout ? 'text-[#E8A65A]' : 'y2k-text-primary'}>{embedError}</p>
        </div>
      ) : null}

      {policyPausedNotice ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="youtube-policy-pause-notice"
          className={
            isBedsideLayout
              ? 'flex items-start gap-2 rounded-xl border border-[#F2A84B]/20 bg-[#110C05]/90 px-3 py-1.5 text-[11px] text-[#E8A65A]'
              : 'y2k-tray flex items-start gap-2 rounded-xl px-3 py-2 text-xs'
          }
        >
          <Pause
            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
              isBedsideLayout ? 'text-[#F2A84B]' : 'y2k-accent-text'
            }`}
            aria-hidden="true"
          />
          <p className={isBedsideLayout ? 'text-[#E8A65A]' : 'y2k-text-primary'}>
            Paused when STILL left the screen — YouTube requires videos to stay visible while
            playing.
          </p>
        </div>
      ) : null}

      {isBedsideLayout ? (
        <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5">
          <p data-testid="youtube-visible-note" className="min-w-0 flex-1 text-[11px] leading-snug text-[#A39B8E]">
            Video stays visible · pauses if you lock the screen
          </p>

          <button
            type="button"
            data-testid="youtube-open-external-btn"
            onClick={handleOpenExternal}
            aria-label={`Open ${track.title} in YouTube`}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold text-[#C8924E] transition-colors hover:text-[#F2A84B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-night-led-amber"
          >
            Open in YouTube ↗
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p data-testid="youtube-visible-note" className="y2k-text-secondary min-w-0 flex-1 text-[11px] leading-snug">
            Stays visible while playing. Pauses on background, minimize, or screen lock.
          </p>

          <button
            type="button"
            data-testid="youtube-open-external-btn"
            onClick={handleOpenExternal}
            className="y2k-action-muted inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open in YouTube</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default YouTubeVisiblePlayer;
