import React from 'react';
import { Link } from 'react-router-dom';
import type { AudioErrorState } from '../types/sleep';
import { openExternalLink } from '../utils/nativePlatform';
import { getStoredSpotifyClientId } from '../utils/spotifyApi';

interface AudioErrorStripProps {
  readonly error: AudioErrorState | null;
  readonly compact?: boolean;
  readonly onRetry?: () => void;
  readonly onResave?: () => void;
  readonly onPlayOriginal?: () => void;
  readonly onDismiss?: () => void;
}

const ERROR_LABELS: Record<AudioErrorState['code'], string> = {
  CANT_PLAY_OFFLINE: "CAN'T PLAY OFFLINE",
  STORAGE_FULL: 'STORAGE FULL',
  STREAM_OFFLINE: 'STREAM OFFLINE',
  TAP_TO_START: 'TAP TO START SOUND',
  YOUTUBE_INVALID_URL: 'INVALID YOUTUBE LINK',
  SPOTIFY_AUTH_REQUIRED: 'CONNECT SPOTIFY API',
  SPOTIFY_PREMIUM_REQUIRED: 'SPOTIFY PREMIUM REQUIRED',
  SPOTIFY_NO_DEVICE: 'NO ACTIVE SPOTIFY DEVICE',
  SPOTIFY_ERROR: 'SPOTIFY PLAYBACK ERROR',
  RADIO_STREAM_ERROR: 'RADIO STREAM UNAVAILABLE',
};

export const AudioErrorStrip: React.FC<AudioErrorStripProps> = ({
  error,
  compact = false,
  onRetry,
  onResave,
  onPlayOriginal,
  onDismiss,
}) => {
  if (!error) return null;

  const hasSpotifyClientId = Boolean(getStoredSpotifyClientId());
  const label =
    error.code === 'SPOTIFY_AUTH_REQUIRED' && !hasSpotifyClientId
      ? 'OPENS IN SPOTIFY APP'
      : ERROR_LABELS[error.code];
  const isYoutubeError = error.code.startsWith('YOUTUBE_');
  const isSpotifyError = error.code.startsWith('SPOTIFY_');
  const canOpenExternal = Boolean(error.externalUrl && (isYoutubeError || isSpotifyError));
  const showOpenSourcesForSpotify =
    error.code === 'SPOTIFY_AUTH_REQUIRED' && hasSpotifyClientId;
  const canRetry =
    error.code === 'CANT_PLAY_OFFLINE' ||
    error.code === 'STREAM_OFFLINE' ||
    error.code === 'SPOTIFY_NO_DEVICE' ||
    error.code === 'SPOTIFY_ERROR' ||
    error.code === 'RADIO_STREAM_ERROR';
  const canPlayOriginal =
    error.code === 'STREAM_OFFLINE' ||
    error.code === 'RADIO_STREAM_ERROR' ||
    isYoutubeError ||
    isSpotifyError;

  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1"
      >
        <span className="font-lcd text-xs font-extrabold tracking-wider text-ink dark:text-night-led-amber">
          {label}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {error.code === 'STORAGE_FULL' ? (
            <Link
              to="/offline"
              onClick={onDismiss}
              className="y2k-chip inline-flex min-h-[44px] items-center px-3.5"
            >
              SAVED
            </Link>
          ) : null}
          {showOpenSourcesForSpotify ? (
            <Link
              to="/sources"
              onClick={onDismiss}
              className="y2k-chip inline-flex min-h-[44px] items-center px-3.5"
            >
              OPEN SOURCES
            </Link>
          ) : null}
          {canOpenExternal && error.externalUrl ? (
            <button
              type="button"
              onClick={() => openExternalLink(error.externalUrl!)}
              className="y2k-chip inline-flex min-h-[44px] cursor-pointer items-center px-3.5"
            >
              {isYoutubeError ? 'OPEN YOUTUBE' : 'OPEN SPOTIFY'}
            </button>
          ) : null}
          {canRetry && onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="y2k-chip inline-flex min-h-[44px] cursor-pointer items-center px-3.5"
            >
              TRY AGAIN
            </button>
          ) : null}
          {canPlayOriginal && onPlayOriginal ? (
            <button
              type="button"
              onClick={onPlayOriginal}
              className="y2k-chip-idle inline-flex min-h-[44px] cursor-pointer items-center px-3.5"
            >
              ORIGINAL
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="lcd flex flex-col gap-2 px-3.5 py-2.5"
    >
      <div className="flex items-center justify-between gap-2 text-[13px] font-extrabold leading-tight">
        <span>{label}</span>
        {error.code === 'TAP_TO_START' ? (
          <span className="text-[11px]">TAP ANYWHERE</span>
        ) : onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error message"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center px-2 text-[11px] font-extrabold underline"
          >
            OK
          </button>
        ) : null}
      </div>

      {error.code !== 'TAP_TO_START' ? (
        <div className="flex flex-wrap items-center gap-2">
          {error.code === 'STORAGE_FULL' ? (
            <Link
              to="/offline"
              onClick={onDismiss}
              className="y2k-chip inline-flex min-h-[44px] items-center px-3.5"
            >
              OPEN SAVED TO REMOVE
            </Link>
          ) : null}

          {showOpenSourcesForSpotify ? (
            <Link
              to="/sources"
              onClick={onDismiss}
              className="y2k-chip inline-flex min-h-[44px] items-center px-3.5"
            >
              OPEN SOURCES
            </Link>
          ) : null}

          {canOpenExternal && error.externalUrl ? (
            <button
              type="button"
              onClick={() => openExternalLink(error.externalUrl!)}
              className="y2k-chip inline-flex min-h-[44px] cursor-pointer items-center px-3.5"
            >
              {isYoutubeError ? 'OPEN IN YOUTUBE' : 'OPEN IN SPOTIFY'}
            </button>
          ) : null}

          {canRetry && onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="y2k-chip inline-flex min-h-[44px] cursor-pointer items-center px-3.5"
            >
              TRY AGAIN
            </button>
          ) : null}

          {error.code === 'CANT_PLAY_OFFLINE' && onResave ? (
            <button
              type="button"
              onClick={onResave}
              className="y2k-chip-idle inline-flex min-h-[44px] cursor-pointer items-center px-3.5"
            >
              RE-SAVE
            </button>
          ) : null}

          {canPlayOriginal && onPlayOriginal ? (
            <button
              type="button"
              onClick={onPlayOriginal}
              className="y2k-chip-idle inline-flex min-h-[44px] cursor-pointer items-center px-3.5"
            >
              PLAY STILL ORIGINAL
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export default AudioErrorStrip;
