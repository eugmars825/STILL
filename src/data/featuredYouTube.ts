import type { SleepTrack } from '../types/sleep';

/**
 * Built-in YouTube picks shown on Tonight ("From YouTube").
 * Lightly (day) = Lofi Girl study/chill radios. Nightly = long sleep-music videos.
 * They play in STILL's visible YouTube player (or the YouTube app), exactly like links the
 * user adds. Live-stream IDs change when a stream restarts, so useFeaturedYouTube() checks each
 * one at runtime and hides dead picks. Last verified: 8 Dec 2026.
 */
export type FeaturedMood = 'lightly' | 'nightly';

interface FeaturedPick {
  readonly key: string;
  readonly videoId: string;
  readonly title: string;
  readonly creator: string;
  readonly mood: FeaturedMood;
  readonly isLive: boolean;
  readonly durationSec: number;
  readonly category: SleepTrack['category'];
}

const PICKS: readonly FeaturedPick[] = [
  {
    key: 'lofi-study',
    videoId: 'rFZHOHl-L8A',
    title: 'lofi hip hop radio — beats to relax/study to',
    creator: 'Lofi Girl',
    mood: 'lightly',
    isLive: true,
    durationSec: 3600,
    category: 'music',
  },
  {
    key: 'lofi-synthwave',
    videoId: '4xDzrJKXOOY',
    title: 'synthwave radio — beats to chill/game to',
    creator: 'Lofi Girl',
    mood: 'lightly',
    isLive: true,
    durationSec: 3600,
    category: 'music',
  },
  {
    key: 'lofi-bedtime',
    videoId: 'UJs6__K7gSY',
    title: 'Bedtime Lofi — 8 hours of relaxing beats to sleep to',
    creator: 'Lofi Girl',
    mood: 'nightly',
    isLive: false,
    durationSec: 8 * 3600,
    category: 'music',
  },
  {
    key: 'osaka-rain-lofi',
    videoId: 'Cl3OVsp5pvc',
    title: 'Raining in Osaka — rainy lofi hip hop',
    creator: 'Chill Cities Vibes',
    mood: 'nightly',
    isLive: false,
    durationSec: 3600,
    category: 'music',
  },
  {
    key: 'sleep-flying',
    videoId: '1ZYbU82GVz4',
    title: 'Flying — relaxing sleep music',
    creator: 'Soothing Relaxation',
    mood: 'nightly',
    isLive: false,
    durationSec: 3 * 3600,
    category: 'music',
  },
  {
    key: 'sleep-piano-water',
    videoId: '77ZozI0rw7w',
    title: 'Relaxing piano music & water sounds for sleep',
    creator: 'Soothing Relaxation',
    mood: 'nightly',
    isLive: false,
    durationSec: 3 * 3600,
    category: 'video-audio',
  },
];

export const FEATURED_ID_PREFIX = 'yt-pick-';

export const FEATURED_YOUTUBE_TRACKS: readonly SleepTrack[] = PICKS.map((p) => ({
  id: `${FEATURED_ID_PREFIX}${p.key}`,
  channelIndex: 'YT',
  title: p.title,
  creator: p.creator,
  category: p.category,
  source: 'youtube',
  durationSec: p.durationSec,
  fileSizeMb: 0,
  frequencyTag: p.isLive ? `${p.creator} · Live` : p.creator,
  synthProfile: 'ambient-pad',
  externalUrl: `https://www.youtube.com/watch?v=${p.videoId}`,
  description: `${p.creator} on YouTube. Plays in STILL's YouTube player or the YouTube app.`,
  isCustomBookmark: true,
}));

const MOOD_BY_ID = new Map<string, FeaturedMood>(PICKS.map((p) => [`${FEATURED_ID_PREFIX}${p.key}`, p.mood]));
const VIDEO_BY_ID = new Map<string, string>(PICKS.map((p) => [`${FEATURED_ID_PREFIX}${p.key}`, p.videoId]));

export function isFeaturedYouTubeTrack(track?: Pick<SleepTrack, 'id'> | null): boolean {
  return Boolean(track && track.id.startsWith(FEATURED_ID_PREFIX));
}

export function featuredMood(trackId: string): FeaturedMood | null {
  return MOOD_BY_ID.get(trackId) ?? null;
}

export function featuredVideoId(trackId: string): string | null {
  return VIDEO_BY_ID.get(trackId) ?? null;
}
