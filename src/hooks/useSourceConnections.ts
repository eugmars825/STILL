import { useCallback, useEffect, useMemo, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { INITIAL_PLATFORMS, INITIAL_TRACKS } from '../data/mockData';
import { FEATURED_YOUTUBE_TRACKS } from '../data/featuredYouTube';
import type {
  ContentCategory,
  PlatformAccount,
  PlatformSource,
  SleepTrack,
  SpotifyPlaylistSummary,
  SpotifyProfile,
} from '../types/sleep';
import { cleanBookmarkTitle } from '../utils/bookmarks';
import {
  MAX_USER_AUDIO_MB,
  isSupportedAudioFile,
  readAudioDurationSec,
  removeUserAudioFile,
  saveUserAudioFile,
  titleFromFileName,
} from '../utils/userAudio';
import { sleepAudioEngine } from '../utils/audioEngine';
import { isCapacitorAppPluginAvailable } from '../utils/nativePlatform';
import {
  clearLegacySpotifyClientId,
  clearSpotifySession,
  fetchSpotifyMetadata,
  fetchSpotifyPlaylists,
  getSpotifySession,
  getStoredSpotifyClientId,
  handleSpotifyCallbackUrl,
  parseSpotifyUrl,
  startSpotifyLogin,
} from '../utils/spotifyApi';
import { spotifyEngine } from '../utils/spotifyEngine';
import {
  deriveRadioStationTitle,
  isFastCast4UUrl,
  looksLikeRadioStreamUrl,
  parseRadioStreamUrl,
} from '../utils/radioEngine';
import { fetchYouTubeTitle, parseYouTubeUrl } from '../utils/youtubeEngine';

const PLATFORMS_KEY = 'still-platforms-v2';
const LEGACY_PLATFORMS_KEY = 'still-platforms-v1';
const CUSTOM_TRACKS_KEY = 'still-custom-tracks-v2';
const LEGACY_CUSTOM_TRACKS_KEY = 'still-custom-tracks-v1';

export type SpotifyAuthStatus = 'idle' | 'authorizing' | 'exchanging' | 'connected' | 'error';

export function detectPlatformFromUrl(url: string, fallback: PlatformSource): PlatformSource {
  const lower = url.toLowerCase();
  if (lower.includes('spotify:') || lower.includes('open.spotify.com') || lower.includes('spotify.com')) {
    return 'spotify';
  }
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
    return 'youtube';
  }
  if (lower.includes('music.apple.com') || lower.includes('apple.com')) {
    return 'apple-music';
  }
  if (isFastCast4UUrl(url) || looksLikeRadioStreamUrl(url)) {
    return 'radio';
  }
  return fallback;
}

function normalizeBookmarkUrl(rawUrl: string, source: PlatformSource): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (source === 'youtube') {
    const yt = parseYouTubeUrl(trimmed);
    if (yt) return yt.canonicalUrl;
  }
  if (source === 'spotify') {
    const sp = parseSpotifyUrl(trimmed);
    if (sp) return sp.webUrl;
  }
  if (source === 'radio') {
    const radio = parseRadioStreamUrl(trimmed);
    if (radio) return radio.streamUrl;
  }
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function deriveTitleFromUrl(url: string, source: PlatformSource, category: ContentCategory): string {
  if (source === 'youtube') {
    const yt = parseYouTubeUrl(url);
    if (yt?.videoId) return `YouTube (${yt.videoId})`;
    if (yt?.playlistId) return 'YouTube Playlist';
  }
  if (source === 'spotify') {
    const sp = parseSpotifyUrl(url);
    if (sp) {
      const cap = sp.type.charAt(0).toUpperCase() + sp.type.slice(1);
      return `Spotify ${cap}`;
    }
  }
  if (source === 'radio') {
    return deriveRadioStationTitle(url);
  }
  try {
    const parsed = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    const slug = parsed.pathname.split('/').filter(Boolean).pop();
    if (slug && slug.length > 2 && slug !== 'watch') {
      return slug
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
        .slice(0, 42);
    }
  } catch {
    // Non-URL string fallback
  }
  const sourceLabel =
    source === 'spotify' ? 'Spotify' : source === 'youtube' ? 'YouTube' : 'Apple Music';
  const catLabel =
    category === 'video-audio' ? 'Ambient' : category === 'broadcast' ? 'Radio' : 'Playlist';
  return `${sourceLabel} ${catLabel}`;
}

function nextChannelIndex(tracks: readonly SleepTrack[]): string {
  let maxIdx = 12;
  for (const trk of tracks) {
    const parsed = Number.parseInt(trk.channelIndex, 10);
    if (Number.isFinite(parsed) && parsed > maxIdx) {
      maxIdx = parsed;
    }
  }
  return String(maxIdx + 1).padStart(2, '0');
}

export function useSourceConnections() {
  const [spotifyProfile, setSpotifyProfile] = useState<SpotifyProfile | null>(
    () => getSpotifySession()?.profile ?? null
  );
  const [spotifyAuthStatus, setSpotifyAuthStatus] = useState<SpotifyAuthStatus>(() =>
    getSpotifySession() ? 'connected' : 'idle'
  );
  const [spotifyAuthError, setSpotifyAuthError] = useState<string | null>(null);
  const [spotifyPlaylists, setSpotifyPlaylists] = useState<SpotifyPlaylistSummary[]>([]);
  const [spotifyLoadingPlaylists, setSpotifyLoadingPlaylists] = useState<boolean>(false);

  const [platforms, setPlatforms] = useState<PlatformAccount[]>(() => {
    const realSpotify = getSpotifySession();
    let base: PlatformAccount[] = [...INITIAL_PLATFORMS];
    if (typeof window !== 'undefined') {
      try {
        clearLegacySpotifyClientId();
        window.localStorage.removeItem(LEGACY_PLATFORMS_KEY);
        const raw = window.localStorage.getItem(PLATFORMS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as PlatformAccount[];
          if (Array.isArray(parsed) && parsed.length === INITIAL_PLATFORMS.length) {
            base = parsed;
          }
        }
      } catch {
        // Fallback
      }
    }
    return base.map((p) => {
      const initialDef = INITIAL_PLATFORMS.find((def) => def.id === p.id);
      const syncedPlatform: PlatformAccount = initialDef
        ? {
            ...p,
            name: initialDef.name,
            shortCode: initialDef.shortCode,
            capabilities: initialDef.capabilities,
            sampleUrl: initialDef.sampleUrl,
          }
        : p;
      if (syncedPlatform.id !== 'spotify') return syncedPlatform;
      if (realSpotify) {
        return {
          ...syncedPlatform,
          connected: true,
          accountHandle: `@${realSpotify.profile.displayName}`,
          lastSynced:
            realSpotify.profile.product === 'premium' ? 'Premium connected' : 'Free account',
        };
      }
      return {
        ...syncedPlatform,
        connected: false,
        accountHandle: '',
        lastSynced: 'Not connected',
      };
    });
  });

  const [customTracks, setCustomTracks] = useState<SleepTrack[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const rawV2 = window.localStorage.getItem(CUSTOM_TRACKS_KEY);
      const rawV1 = window.localStorage.getItem(LEGACY_CUSTOM_TRACKS_KEY);
      const chosenRaw = rawV2 ?? rawV1;
      let resolved: SleepTrack[] = [];
      if (chosenRaw) {
        const parsed = JSON.parse(chosenRaw) as SleepTrack[];
        if (Array.isArray(parsed)) {
          resolved = parsed;
          if (!rawV2 && rawV1) {
            window.localStorage.setItem(CUSTOM_TRACKS_KEY, JSON.stringify(parsed));
          }
        }
      }
      if (rawV1 !== null) {
        window.localStorage.removeItem(LEGACY_CUSTOM_TRACKS_KEY);
      }
      return resolved;
    } catch {
      try {
        window.localStorage.removeItem(LEGACY_CUSTOM_TRACKS_KEY);
      } catch {
        // Ignore cleanup errors
      }
    }
    return [];
  });

  useEffect(() => {
    window.localStorage.setItem(PLATFORMS_KEY, JSON.stringify(platforms));
  }, [platforms]);

  useEffect(() => {
    window.localStorage.setItem(CUSTOM_TRACKS_KEY, JSON.stringify(customTracks));
  }, [customTracks]);

  const allTracks: readonly SleepTrack[] = useMemo(
    () => [...INITIAL_TRACKS, ...FEATURED_YOUTUBE_TRACKS, ...customTracks],
    [customTracks]
  );

  const syncSpotifyPlatformCard = useCallback((profile: SpotifyProfile | null) => {
    setPlatforms((prev) =>
      prev.map((p) => {
        if (p.id !== 'spotify') return p;
        if (!profile) {
          return {
            ...p,
            connected: false,
            accountHandle: '',
            lastSynced: 'Not connected',
          };
        }
        return {
          ...p,
          connected: true,
          accountHandle: `@${profile.displayName}`,
          lastSynced: profile.product === 'premium' ? 'Premium · Just now' : 'Free tier',
        };
      })
    );
  }, []);

  const refreshSpotifyPlaylists = useCallback(async () => {
    const session = getSpotifySession();
    if (!session) {
      setSpotifyPlaylists([]);
      return;
    }
    setSpotifyLoadingPlaylists(true);
    try {
      const list = await fetchSpotifyPlaylists();
      setSpotifyPlaylists(list);
      setSpotifyAuthError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load Spotify playlists.';
      setSpotifyAuthError(msg);
    } finally {
      setSpotifyLoadingPlaylists(false);
    }
  }, []);

  const processSpotifyCallback = useCallback(
    async (callbackUrl: string) => {
      setSpotifyAuthStatus('exchanging');
      setSpotifyAuthError(null);
      try {
        const result = await handleSpotifyCallbackUrl(callbackUrl);
        if (result.ok && result.profile) {
          setSpotifyProfile(result.profile);
          setSpotifyAuthStatus('connected');
          syncSpotifyPlatformCard(result.profile);
          await refreshSpotifyPlaylists();
        } else {
          setSpotifyAuthStatus('error');
          setSpotifyAuthError(result.error || 'Could not complete Spotify sign-in.');
        }
      } catch (err) {
        setSpotifyAuthStatus('error');
        setSpotifyAuthError(
          err instanceof Error ? err.message : 'Spotify authorization failed.'
        );
      }
    },
    [refreshSpotifyPlaylists, syncSpotifyPlatformCard]
  );

  // Handle Spotify PKCE callback from either Web redirect query string or Android deep link
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const currentUrl = new URL(window.location.href);
    const hasCallbackParams =
      currentUrl.searchParams.has('code') || currentUrl.searchParams.has('error');
    if (hasCallbackParams) {
      void processSpotifyCallback(window.location.href).finally(() => {
        const cleaned = new URL(window.location.href);
        cleaned.searchParams.delete('code');
        cleaned.searchParams.delete('state');
        cleaned.searchParams.delete('error');
        cleaned.searchParams.delete('error_description');
        window.history.replaceState(null, '', cleaned.pathname + cleaned.search + cleaned.hash);
      });
    } else if (getSpotifySession()) {
      void refreshSpotifyPlaylists();
    }

    const onNativeDeepLink = (ev: Event) => {
      const custom = ev as CustomEvent<{ readonly url?: string } | null>;
      const url = custom?.detail?.url;
      if (url && url.startsWith('still-sleep://spotify-callback')) {
        void processSpotifyCallback(url);
      }
    };
    window.addEventListener('still-native-deep-link', onNativeDeepLink as EventListener);

    let active = true;
    let removeCapListener: (() => Promise<void>) | null = null;
    if (isCapacitorAppPluginAvailable()) {
      try {
        void CapacitorApp.getLaunchUrl()
          .then((launch) => {
            if (active && launch?.url && launch.url.startsWith('still-sleep://spotify-callback')) {
              void processSpotifyCallback(launch.url);
            }
          })
          .catch(() => {
            // Ignore unimplemented App plugin errors in mocked Android bridges
          });
        void CapacitorApp.addListener('appUrlOpen', ({ url }) => {
          if (active && url && url.startsWith('still-sleep://spotify-callback')) {
            void processSpotifyCallback(url);
          }
        })
          .then((handle) => {
            if (!active) {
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
      active = false;
      window.removeEventListener('still-native-deep-link', onNativeDeepLink as EventListener);
      if (removeCapListener) {
        void removeCapListener().catch(() => {
          // Ignore listener cleanup errors
        });
      }
    };
  }, [processSpotifyCallback, refreshSpotifyPlaylists]);

  const beginSpotifyOAuth = useCallback(async () => {
    const targetClientId = getStoredSpotifyClientId().trim();
    setSpotifyAuthError(null);
    if (!targetClientId) {
      setSpotifyAuthStatus('error');
      setSpotifyAuthError('Spotify sign-in is not configured in this build yet.');
      return;
    }
    setSpotifyAuthStatus('authorizing');
    sleepAudioEngine.playMechanicalClick('heavy');
    try {
      await startSpotifyLogin(targetClientId);
    } catch (err) {
      setSpotifyAuthStatus('error');
      setSpotifyAuthError(
        err instanceof Error ? err.message : 'Could not open Spotify authorization.'
      );
    }
  }, []);

  const connectPlatform = useCallback((id: PlatformSource, handle: string) => {
    sleepAudioEngine.playMechanicalClick('heavy');
    const cleanHandle = handle.trim() || '@connected';
    setPlatforms((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              connected: true,
              accountHandle: cleanHandle,
              lastSynced: 'Just now',
            }
          : p
      )
    );
  }, []);

  const disconnectPlatform = useCallback(
    (id: PlatformSource) => {
      sleepAudioEngine.playMechanicalClick('normal');
      if (id === 'spotify') {
        clearSpotifySession();
        spotifyEngine.disconnect();
        setSpotifyProfile(null);
        setSpotifyPlaylists([]);
        setSpotifyAuthStatus('idle');
        setSpotifyAuthError(null);
        syncSpotifyPlatformCard(null);
        return;
      }
      setPlatforms((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                connected: false,
                accountHandle: '',
                lastSynced: 'Not connected',
              }
            : p
        )
      );
    },
    [syncSpotifyPlatformCard]
  );

  const togglePlatformConnection = useCallback((id: PlatformSource) => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setPlatforms((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              connected: !p.connected,
              accountHandle: !p.connected ? p.accountHandle || '@connected' : '',
              lastSynced: !p.connected ? 'Just now' : 'Not connected',
            }
          : p
      )
    );
  }, []);

  const importExternalTrack = useCallback(
    (params: {
      url: string;
      source: PlatformSource;
      category: ContentCategory;
      customTitle?: string;
    }): SleepTrack => {
      sleepAudioEngine.playMechanicalClick('heavy');
      const detectedSource = detectPlatformFromUrl(params.url, params.source);
      const normalizedUrl = normalizeBookmarkUrl(params.url, detectedSource);
      const nextIndex = nextChannelIndex(allTracks);
      const hasCustomTitle = Boolean(params.customTitle && params.customTitle.trim().length > 0);
      const resolvedTitle = hasCustomTitle
        ? cleanBookmarkTitle(params.customTitle!) || params.customTitle!.trim().slice(0, 96)
        : detectedSource === 'radio'
          ? deriveTitleFromUrl(normalizedUrl, 'radio', params.category).slice(0, 96)
          : cleanBookmarkTitle(deriveTitleFromUrl(normalizedUrl, detectedSource, params.category)) ||
            deriveTitleFromUrl(normalizedUrl, detectedSource, params.category);

      if (detectedSource === 'radio') {
        const existingRadio = customTracks.find(
          (t) => t.source === 'radio' && t.externalUrl === normalizedUrl
        );
        if (existingRadio) {
          return existingRadio;
        }
      }

      const isFastCast = detectedSource === 'radio' && isFastCast4UUrl(normalizedUrl);
      const newTrackId = `trk-custom-${Date.now()}`;
      const newTrack: SleepTrack = {
        id: newTrackId,
        channelIndex: nextIndex,
        title: resolvedTitle,
        creator:
          detectedSource === 'spotify'
            ? 'Spotify'
            : detectedSource === 'youtube'
              ? 'YouTube'
              : detectedSource === 'radio'
                ? isFastCast
                  ? 'FastCast4U'
                  : 'Live Radio'
                : 'Apple Music Bookmark',
        category: params.category,
        source: detectedSource,
        durationSec: 3600,
        fileSizeMb: 0,
        frequencyTag:
          detectedSource === 'youtube'
            ? 'Opens in YouTube'
            : detectedSource === 'spotify'
              ? 'Spotify API'
              : detectedSource === 'radio'
                ? '24/7 Live Radio'
                : 'Opens in Apple Music',
        synthProfile:
          params.category === 'broadcast'
            ? 'broadcast-hum'
            : params.category === 'video-audio'
              ? 'pink-rain'
              : 'ambient-pad',
        externalUrl: normalizedUrl || 'https://still.audio/bookmark',
        description:
          detectedSource === 'youtube'
            ? 'YouTube bookmark that opens directly in the YouTube app or browser.'
            : detectedSource === 'spotify'
              ? 'Spotify stream controlled via Spotify API and your sleep timer.'
              : detectedSource === 'radio'
                ? '24/7 live internet radio stream. Plays inside STILL even with the screen locked, with sleep timer and layers.'
                : 'Apple Music bookmark that opens directly in Apple Music.',
        isCustomBookmark: true,
        isLiveStream: detectedSource === 'radio' ? true : undefined,
      };

      setCustomTracks((prev) => [...prev, newTrack]);
      setPlatforms((prev) =>
        prev.map((p) =>
          p.id === detectedSource
            ? {
                ...p,
                syncedCount: p.syncedCount + 1,
                lastSynced: p.connected ? 'Just now' : p.lastSynced,
              }
            : p
        )
      );

      if (!hasCustomTitle && detectedSource === 'youtube') {
        void fetchYouTubeTitle(normalizedUrl).then((realTitle) => {
          if (!realTitle) return;
          const cleaned = cleanBookmarkTitle(realTitle);
          if (!cleaned) return;
          setCustomTracks((prev) =>
            prev.map((t) => (t.id === newTrackId ? { ...t, title: cleaned } : t))
          );
        });
      } else if (!hasCustomTitle && detectedSource === 'spotify') {
        void fetchSpotifyMetadata(normalizedUrl).then((meta) => {
          if (!meta || (!meta.title && !meta.creator && !meta.durationSec)) return;
          const cleanedTitle = meta.title ? cleanBookmarkTitle(meta.title) || meta.title : '';
          setCustomTracks((prev) =>
            prev.map((t) =>
              t.id === newTrackId
                ? {
                    ...t,
                    title: cleanedTitle || t.title,
                    creator: meta.creator || t.creator,
                    durationSec: meta.durationSec || t.durationSec,
                  }
                : t
            )
          );
        });
      }

      return newTrack;
    },
    [allTracks, customTracks]
  );

  const importSpotifyPlaylist = useCallback(
    (playlist: SpotifyPlaylistSummary): SleepTrack => {
      const existing = customTracks.find(
        (t) =>
          t.source === 'spotify' &&
          (t.externalUrl === playlist.externalUrl || t.externalUrl === playlist.uri)
      );
      if (existing) {
        return existing;
      }
      return importExternalTrack({
        url: playlist.externalUrl,
        source: 'spotify',
        category: 'music',
        customTitle: playlist.name,
      });
    },
    [customTracks, importExternalTrack]
  );

  const renameCustomTrack = useCallback((trackId: string, nextTitle: string) => {
    const trimmed = nextTitle.trim().slice(0, 96);
    if (!trimmed) return;
    sleepAudioEngine.playMechanicalClick('normal');
    setCustomTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, title: trimmed } : t))
    );
  }, []);

  const removeCustomTrack = useCallback((trackId: string) => {
    sleepAudioEngine.playMechanicalClick('normal');
    setCustomTracks((prev) => prev.filter((t) => t.id !== trackId));
    void removeUserAudioFile(trackId);
  }, []);

  /**
   * Imports audio files the user owns (picked from their device) as playable STILL channels.
   * Files are stored on this device only and play with the sleep timer, layers and offline mode.
   */
  const importUserAudioFiles = useCallback(
    async (
      files: readonly File[],
      category: ContentCategory
    ): Promise<{ readonly added: number; readonly problems: readonly string[] }> => {
      const problems: string[] = [];
      const added: SleepTrack[] = [];
      let channelBase = Number.parseInt(nextChannelIndex([...allTracks]), 10);

      for (const file of files) {
        if (!isSupportedAudioFile(file)) {
          problems.push(`${file.name}: not an audio file`);
          continue;
        }
        const sizeMb = file.size / (1024 * 1024);
        if (sizeMb > MAX_USER_AUDIO_MB) {
          problems.push(`${file.name}: over ${MAX_USER_AUDIO_MB} MB`);
          continue;
        }
        const id = `trk-mine-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const durationSec = await readAudioDurationSec(file);
        if (durationSec === 0) {
          problems.push(`${file.name}: this device can't play that format`);
          continue;
        }
        const saved = await saveUserAudioFile(id, file);
        if (saved !== 'ok') {
          problems.push(
            saved === 'quota-exceeded'
              ? `${file.name}: not enough storage space`
              : `${file.name}: couldn't be saved`
          );
          continue;
        }
        added.push({
          id,
          channelIndex: String(channelBase).padStart(2, '0'),
          title: titleFromFileName(file.name),
          creator: 'Your audio',
          category,
          source: 'local',
          durationSec,
          fileSizeMb: Math.round(sizeMb * 10) / 10,
          frequencyTag: 'On this device',
          synthProfile:
            category === 'broadcast'
              ? 'broadcast-hum'
              : category === 'video-audio'
                ? 'pink-rain'
                : 'ambient-pad',
          externalUrl: '',
          description: 'Your own audio file, stored on this device.',
          isUserFile: true,
        });
        channelBase += 1;
      }

      if (added.length > 0) {
        sleepAudioEngine.playMechanicalClick('heavy');
        setCustomTracks((prev) => [...prev, ...added]);
      }
      return { added: added.length, problems };
    },
    [allTracks]
  );

  return {
    platforms,
    allTracks,
    customTracks,
    spotifyProfile,
    spotifyPlaylists,
    spotifyAuthStatus,
    spotifyAuthError,
    spotifyLoadingPlaylists,
    beginSpotifyOAuth,
    refreshSpotifyPlaylists,
    importSpotifyPlaylist,
    connectPlatform,
    disconnectPlatform,
    togglePlatformConnection,
    importExternalTrack,
    renameCustomTrack,
    importUserAudioFiles,
    removeCustomTrack,
  };
}
