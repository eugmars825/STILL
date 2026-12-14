import React from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/mockData';
import type { SleepTrack } from '../types/sleep';
import {
  getBookmarkPlatformLabel,
  isBookmarkOnlyTrack,
  isRadioStreamTrack,
  isSpotifyBookmarkTrack,
  isYouTubeBookmarkTrack,
} from '../utils/bookmarks';
import { getSpotifyPlaybackMode } from '../utils/spotifyApi';
import { CdDiscGlyph } from './CdDiscGlyph';
import { isFeaturedYouTubeTrack } from '../data/featuredYouTube';

interface ChannelPresetCardProps {
  readonly track: SleepTrack;
  readonly isActive: boolean;
  readonly isPlaying: boolean;
  readonly isDownloaded: boolean;
  readonly downloadProgress?: number;
  readonly compactDockMode?: boolean;
  readonly onSelectChannel: (track: SleepTrack) => void;
  readonly onActivateSelected?: () => void;
  readonly onDownload: (track: SleepTrack) => void;
  readonly onRemoveDownload: (trackId: string) => void;
}

export const ChannelPresetCard: React.FC<ChannelPresetCardProps> = ({
  track,
  isActive,
  isPlaying,
  isDownloaded,
  downloadProgress,
  compactDockMode = false,
  onSelectChannel,
  onActivateSelected,
  onDownload,
  onRemoveDownload,
}) => {
  const isBookmarkOnly = isBookmarkOnlyTrack(track);
  const isYouTube = isYouTubeBookmarkTrack(track);
  const isRadio = isRadioStreamTrack(track);
  const isSpotifyCustom = isSpotifyBookmarkTrack(track);
  const bookmarkPlatform = getBookmarkPlatformLabel(track.source);
  const spotifyMode = isSpotifyCustom ? getSpotifyPlaybackMode() : null;
  const isDownloading = downloadProgress !== undefined;
  const isTunedAndPlaying = !isBookmarkOnly && isActive && isPlaying;
  const durationMin = Math.round(track.durationSec / 60);
  const spineCode = isYouTube
    ? 'YT'
    : isRadio
      ? 'LIVE'
      : isBookmarkOnly
        ? 'AM'
        : `CH ${track.channelIndex}`;
  const cardMeta = isYouTube
    ? isFeaturedYouTubeTrack(track)
      ? `${track.frequencyTag} on YouTube`
      : 'YouTube · Plays in Full Player'
    : isRadio
      ? `${track.creator} · 24/7 Live Radio`
      : isBookmarkOnly
        ? `${bookmarkPlatform} · Opens in ${bookmarkPlatform}`
        : isSpotifyCustom && spotifyMode
          ? `Spotify · ${spotifyMode.label}`
          : `${CATEGORY_LABELS[track.category]} · ${durationMin} min`;

  const handleCardActivate = () => {
    if (isBookmarkOnly || isYouTube) {
      onSelectChannel(track);
      return;
    }
    if (compactDockMode && isActive && onActivateSelected) {
      onActivateSelected();
      return;
    }
    onSelectChannel(track);
  };

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCardActivate();
    }
  };

  const handleOfflineClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isDownloading) return;
    if (isDownloaded) {
      onRemoveDownload(track.id);
    } else {
      onDownload(track);
    }
  };

  if (compactDockMode) {
    return (
      <article
        role="button"
        tabIndex={0}
        aria-pressed={isBookmarkOnly ? undefined : isActive}
        aria-label={
          isYouTube
            ? `YouTube video, ${track.title} — plays in Full Player`
            : isBookmarkOnly
              ? `${bookmarkPlatform} bookmark, ${track.title} — opens in ${bookmarkPlatform}`
              : `Channel ${track.channelIndex}, ${track.title} — ${
                  isTunedAndPlaying ? 'playing' : isActive ? 'selected, tap again to play' : 'tap to select'
                }`
        }
        onClick={handleCardActivate}
        onKeyDown={handleCardKeyDown}
        className={`y2k-card-sm group flex min-h-[78px] cursor-pointer select-none items-stretch !rounded-[20px] transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
          isActive && !isBookmarkOnly ? 'y2k-channel-card-selected' : ''
        }`}
      >
        <div
          className={`y2k-spine !w-[24px] ${
            !isBookmarkOnly && (isActive || isTunedAndPlaying) ? 'y2k-spine-active' : ''
          }`}
        >
          <span className="y2k-spine-label !text-[11px]">{spineCode}</span>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5">
          <CdDiscGlyph variant="case" isSpinning={isTunedAndPlaying} className="!h-10 !w-10" />

          <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <h3 className="y2k-text-primary line-clamp-2 text-[15px] font-semibold leading-[1.25]">
              {track.title}
            </h3>
            <div className="y2k-text-secondary flex flex-wrap items-center gap-2.5 text-[12px] leading-tight tabular-nums">
              <span>{cardMeta}</span>
              {!isBookmarkOnly && isActive ? (
                <span className="y2k-channel-state-tag">
                  {isPlaying ? 'PLAYING' : 'SELECTED'}
                </span>
              ) : null}
            </div>
          </div>

          {isYouTube ? (
            <Play
              className="y2k-accent-text mr-1 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
          ) : isBookmarkOnly ? (
            <ExternalLink
              className="y2k-text-secondary mr-1 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
          ) : isRadio ? (
            <span
              className="y2k-chip shrink-0"
              title="24/7 live radio stream — plays with screen locked"
            >
              LIVE
            </span>
          ) : track.isUserFile ? (
            <span
              className="y2k-chip-idle shrink-0"
              title="Your own file, stored on this device"
            >
              ON DEVICE
            </span>
          ) : !track.isCustomBookmark ? (
            <button
              type="button"
              onClick={handleOfflineClick}
              disabled={isDownloading}
              title={
                isDownloaded
                  ? 'Saved offline — tap to remove'
                  : isDownloading
                    ? `Saving ${downloadProgress}%`
                    : 'Save for offline listening'
              }
              aria-label={
                isDownloaded
                  ? `Remove ${track.title} from saved tracks`
                  : `Save ${track.title} for offline listening`
              }
              className="-my-2 -mr-1.5 inline-flex min-h-[48px] min-w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-2xl px-1 transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
            >
              <span className={isDownloaded || isDownloading ? 'y2k-chip' : 'y2k-chip-idle'}>
                {isDownloading ? `${downloadProgress}%` : isDownloaded ? 'SAVED' : 'SAVE'}
              </span>
            </button>
          ) : null}
        </div>
      </article>
    );
  }

  return (
    <article
      role="button"
      tabIndex={0}
      aria-pressed={isBookmarkOnly ? undefined : isActive}
      aria-label={
        isYouTube
          ? `YouTube video, ${track.title} — plays in Full Player`
          : isBookmarkOnly
            ? `${bookmarkPlatform} bookmark, ${track.title} — opens in ${bookmarkPlatform}`
            : `Channel ${track.channelIndex}, ${track.title} — ${
                isTunedAndPlaying ? 'playing' : isActive ? 'selected' : 'tap to select'
              }`
      }
      onClick={handleCardActivate}
      onKeyDown={handleCardKeyDown}
      className="y2k-card-sm group flex min-h-[104px] cursor-pointer select-none items-stretch transition-transform duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
    >
      {/* CD Jewel Case Left Spine */}
      <div
        className={`y2k-spine ${
          !isBookmarkOnly && (isActive || isTunedAndPlaying) ? 'y2k-spine-active' : ''
        }`}
      >
        <span className="y2k-spine-label">{spineCode}</span>
      </div>

      {/* 2-row Jewel Case Interior: Disc + full-width Title on top, Category · Duration + Save chip in footer */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <CdDiscGlyph variant="case" isSpinning={isTunedAndPlaying} />
          <h3 className="y2k-text-primary min-w-0 flex-1 line-clamp-2 text-[15px] font-semibold leading-snug">
            {track.title}
          </h3>
        </div>

        <div className="flex min-w-0 items-center justify-between gap-2">
          <p className="y2k-text-secondary min-w-0 line-clamp-2 text-[12px] leading-tight tabular-nums sm:text-[13px]">
            {cardMeta}
          </p>

          {isYouTube ? (
            <Play className="y2k-accent-text h-4 w-4 shrink-0" aria-hidden="true" />
          ) : isBookmarkOnly ? (
            <ExternalLink className="y2k-text-secondary h-4 w-4 shrink-0" aria-hidden="true" />
          ) : isRadio ? (
            <span
              className="y2k-chip shrink-0"
              title="24/7 live radio stream — plays with screen locked"
            >
              LIVE
            </span>
          ) : track.isUserFile ? (
            <span
              className="y2k-chip-idle shrink-0"
              title="Your own file, stored on this device"
            >
              ON DEVICE
            </span>
          ) : !track.isCustomBookmark ? (
            <button
              type="button"
              onClick={handleOfflineClick}
              disabled={isDownloading}
              title={
                isDownloaded
                  ? 'Saved offline — tap to remove'
                  : isDownloading
                    ? `Saving ${downloadProgress}%`
                    : 'Save for offline listening'
              }
              aria-label={
                isDownloaded
                  ? `Remove ${track.title} from saved tracks`
                  : `Save ${track.title} for offline listening`
              }
              className="-my-2 -mr-1.5 inline-flex min-h-[48px] min-w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-2xl px-1 transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
            >
              <span className={isDownloaded || isDownloading ? 'y2k-chip' : 'y2k-chip-idle'}>
                {isDownloading ? `${downloadProgress}%` : isDownloaded ? 'SAVED' : 'SAVE'}
              </span>
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
};

export default ChannelPresetCard;
