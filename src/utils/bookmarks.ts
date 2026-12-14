import type { PlatformSource, SleepTrack } from '../types/sleep';

/**
 * Apple Music entries saved as external links cannot play inside STILL and open in Apple Music.
 * YouTube links play visibly inside Full Player via the official IFrame API;
 * Live Radio streams (FastCast4U / Icecast / Shoutcast) play directly in STILL (with screen-lock standby);
 * Spotify tracks use Connect/Web SDK (when configured) or fall back cleanly to Open in Spotify.
 */
export function isBookmarkOnlyTrack(
  track?: Pick<SleepTrack, 'isCustomBookmark' | 'source'> | null
): boolean {
  return Boolean(track?.isCustomBookmark && track.source === 'apple-music');
}

export function isYouTubeBookmarkTrack(
  track?: Pick<SleepTrack, 'isCustomBookmark' | 'source'> | null
): boolean {
  return Boolean(track?.isCustomBookmark && track.source === 'youtube');
}

export function isSpotifyBookmarkTrack(
  track?: Pick<SleepTrack, 'isCustomBookmark' | 'source'> | null
): boolean {
  return Boolean(track?.isCustomBookmark && track.source === 'spotify');
}

export function isRadioStreamTrack(
  track?: Pick<SleepTrack, 'source' | 'isLiveStream'> | null
): boolean {
  return Boolean(track && (track.source === 'radio' || track.isLiveStream));
}

export function isGroupedBookmarkTrack(
  track?: Pick<SleepTrack, 'isCustomBookmark' | 'source'> | null
): boolean {
  return Boolean(
    track?.isCustomBookmark && (track.source === 'youtube' || track.source === 'apple-music')
  );
}

export function getBookmarkPlatformLabel(source: PlatformSource): string {
  if (source === 'youtube') return 'YouTube';
  if (source === 'apple-music') return 'Apple Music';
  if (source === 'radio') return 'Live Radio';
  return 'Spotify';
}

const TITLE_CUT_RE = /\s*(?:\||ㅣ|｜)|\s+-\s+/;

/**
 * Trims noisy YouTube/Apple Music suffixes after "|", Korean "ㅣ", full-width "｜", or " - ",
 * and clamps length cleanly for narrow cards and LCD displays.
 */
export function cleanBookmarkTitle(raw: string): string {
  const trimmed = raw.trim().replace(/^[\s|ㅣ｜\-–—]+/, '').trim();
  if (!trimmed) return '';

  const match = TITLE_CUT_RE.exec(trimmed);
  let candidate = trimmed;
  if (match && typeof match.index === 'number') {
    const prefix = trimmed.slice(0, match.index).trim();
    if (prefix.length >= 2) {
      candidate = prefix;
    }
  }
  return candidate.slice(0, 96);
}
