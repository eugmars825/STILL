export type ThemeMode = 'light' | 'dark';

export type ConnectionMode = 'online' | 'offline' | 'airplane';

export type ContentCategory = 'music' | 'broadcast' | 'video-audio';

export type PlatformSource = 'spotify' | 'youtube' | 'apple-music' | 'radio' | 'local';

export type PlayerDockState = 'hidden' | 'mini' | 'fullscreen';

export type MixerLayerId = 'rain' | 'brown' | 'hearth';

export type MixerLevels = Record<MixerLayerId, number>;

export type SynthProfile =
  | 'brown-noise'
  | 'pink-rain'
  | 'delta-drone'
  | 'ambient-pad'
  | 'fireplace'
  | 'broadcast-hum'
  | 'night-train';

export interface SleepTrack {
  readonly id: string;
  readonly channelIndex: string;
  readonly title: string;
  readonly creator: string;
  readonly category: ContentCategory;
  readonly source: PlatformSource;
  readonly durationSec: number;
  readonly fileSizeMb: number;
  readonly frequencyTag: string;
  readonly synthProfile: SynthProfile;
  readonly externalUrl: string;
  readonly description: string;
  readonly defaultOffline?: boolean;
  readonly isCustomBookmark?: boolean;
  /** Live 24/7 internet radio stream (e.g. FastCast4U, Icecast, Shoutcast). */
  readonly isLiveStream?: boolean;
  /** Audio file the user imported from their own device (stored in still-my-audio-v1). */
  readonly isUserFile?: boolean;
}

export interface PlatformAccount {
  readonly id: PlatformSource;
  readonly name: string;
  readonly shortCode: string;
  readonly connected: boolean;
  readonly accountHandle: string;
  readonly syncedCount: number;
  readonly lastSynced: string;
  readonly capabilities: readonly string[];
  readonly sampleUrl: string;
}

export interface SleepTimerPreset {
  readonly label: string;
  readonly minutes: number;
}

export interface BreathingProtocol {
  readonly id: 'off' | '4-7-8' | 'box' | 'resonance';
  readonly label: string;
  readonly inhaleSec: number;
  readonly holdSec: number;
  readonly exhaleSec: number;
  readonly holdOutSec: number;
  readonly summary: string;
}

export interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly code: string;
}

export interface StorageBreakdown {
  readonly totalMb: number;
  readonly maxMb: number;
  readonly musicMb: number;
  readonly broadcastMb: number;
  readonly videoAudioMb: number;
  readonly trackCount: number;
}

export interface MixerLayerMeta {
  readonly id: MixerLayerId;
  readonly label: string;
  readonly subtitle: string;
}

export interface BedtimeRecipe {
  readonly id: string;
  readonly name: string;
  readonly levels: MixerLevels;
}

export interface ParkedThought {
  readonly id: string;
  readonly text: string;
  readonly createdAt: string;
}

export interface CircadianSettings {
  readonly autoThemeEnabled: boolean;
  readonly bedtime: string;
  readonly wakeTime: string;
  readonly dawnAlarmEnabled: boolean;
  readonly dawnRampMinutes: number;
}

export type BedsideScreenMode = 'keep-on' | 'let-sleep';

export type LoadInStyle = 'auto' | 'cd' | 'cassette' | 'off';

export type LoadInMedia = 'cd' | 'cassette';

export type LoadInLayout = 'wide' | 'portrait';

export interface ActiveLoadIn {
  readonly runId: number;
  readonly media: LoadInMedia;
  readonly layout: LoadInLayout;
  readonly trackId: string;
  readonly channelLabel: string;
  readonly trackTitle: string;
}

export type AudioErrorCode =
  | 'CANT_PLAY_OFFLINE'
  | 'STORAGE_FULL'
  | 'STREAM_OFFLINE'
  | 'TAP_TO_START'
  | 'YOUTUBE_INVALID_URL'
  | 'SPOTIFY_AUTH_REQUIRED'
  | 'SPOTIFY_PREMIUM_REQUIRED'
  | 'SPOTIFY_NO_DEVICE'
  | 'SPOTIFY_ERROR'
  | 'RADIO_STREAM_ERROR';

export interface AudioErrorState {
  readonly code: AudioErrorCode;
  readonly trackId?: string;
  readonly externalUrl?: string;
}

export interface SpotifyProfile {
  readonly id: string;
  readonly displayName: string;
  readonly product: 'premium' | 'free' | 'open' | string;
}

export interface SpotifyPlaylistSummary {
  readonly id: string;
  readonly name: string;
  readonly uri: string;
  readonly externalUrl: string;
  readonly trackCount: number;
  readonly ownerName: string;
}
