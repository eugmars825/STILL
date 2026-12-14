import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BREATHING_PROTOCOLS,
  DEFAULT_BEDTIME_RECIPES,
  PLATFORM_LABELS,
} from '../data/mockData';
import type {
  ActiveLoadIn,
  AudioErrorState,
  BedsideScreenMode,
  BedtimeRecipe,
  BreathingProtocol,
  ContentCategory,
  LoadInLayout,
  LoadInMedia,
  LoadInStyle,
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
import type { LiveRadioMeta } from '../utils/radioEngine';
import {
  cancelExternalSleepTimer,
  getNativeSystemVolume,
  hasNativeSystemVolumeSync,
  openExternalLink,
  setExternalTimerPreference,
  setLayersAudibleHint,
  clearLayersKeepAlive,
  setNativeSystemVolume,
  subscribeNativeStopRequested,
  subscribeNativeSystemVolume,
} from '../utils/nativePlatform';
import { getSpotifyPlaybackMode } from '../utils/spotifyApi';

const RECIPES_STORAGE_KEY = 'still-bedtime-recipes-v1';
const MIXER_STORAGE_KEY = 'still-mixer-v1';
const RITUAL_STORAGE_KEY = 'still-tonight-ritual-v3';
const LEGACY_RITUAL_KEYS = ['still-tonight-ritual-v2', 'still-tonight-ritual-v1'] as const;
const VOLUME_STORAGE_KEY = 'still-volume-v1';
const LOAD_IN_STYLE_STORAGE_KEY = 'still-load-in-style-v1';
const YOUTUBE_PREMIUM_STORAGE_KEY = 'still-youtube-premium-v1';
const AUTO_BLIND_IDLE_SECONDS = 60;

export function resolveLoadInMedia(
  style: LoadInStyle,
  category: ContentCategory
): LoadInMedia {
  if (style === 'cd') return 'cd';
  if (style === 'cassette') return 'cassette';
  return category === 'broadcast' ? 'cassette' : 'cd';
}

function parseLoadInStyle(raw: unknown): LoadInStyle | null {
  if (raw === 'auto' || raw === 'cd' || raw === 'cassette' || raw === 'off') {
    return raw;
  }
  if (typeof raw === 'boolean') {
    return raw ? 'auto' : 'off';
  }
  if (raw === 'true') return 'auto';
  if (raw === 'false') return 'off';
  return null;
}

function getCurrentLoadInLayout(): LoadInLayout {
  if (typeof window === 'undefined') return 'wide';
  const isShort =
    document.documentElement.getAttribute('data-short') === 'true' ||
    window.innerHeight < 480;
  return isShort || window.innerWidth >= 840 ? 'wide' : 'portrait';
}

function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface TonightRitualSnapshot {
  readonly trackId: string;
  readonly volume: number;
  readonly warmthHz: number;
  readonly mixerLevels: MixerLevels;
  readonly recipeLabel: string;
  readonly timerMin: number;
  readonly limiterEnabled: boolean;
  readonly acousticDescentEnabled: boolean;
  readonly keyClickEnabled: boolean;
  readonly autoBlindEnabled: boolean;
  readonly voiceCrossfadeEnabled: boolean;
  readonly openBedsideOnPlay: boolean;
  readonly bedsideScreenMode: BedsideScreenMode;
  readonly loadInStyle: LoadInStyle;
  readonly hasYouTubePremium: boolean;
}

interface UseSleepAudioDeps {
  readonly isOnline?: boolean;
  readonly downloadedIds?: readonly string[];
  readonly storageError?: AudioErrorState | null;
  readonly clearStorageError?: () => void;
  readonly resaveTrack?: (track: SleepTrack) => void;
}

const EMPTY_MIXER: MixerLevels = {
  rain: 0,
  brown: 0,
  hearth: 0,
};

function loadInitialRitual(fallbackTrackId: string): TonightRitualSnapshot {
  const defaultSnapshot: TonightRitualSnapshot = {
    trackId: fallbackTrackId,
    volume: 0.68,
    warmthHz: 920,
    mixerLevels: EMPTY_MIXER,
    recipeLabel: 'None',
    timerMin: 30,
    limiterEnabled: true,
    acousticDescentEnabled: true,
    keyClickEnabled: true,
    autoBlindEnabled: false,
    voiceCrossfadeEnabled: true,
    openBedsideOnPlay: true,
    bedsideScreenMode: 'keep-on',
    loadInStyle: 'auto',
    hasYouTubePremium: false,
  };
  if (typeof window === 'undefined') return defaultSnapshot;
  let savedStandaloneVolume: number | null = null;
  let savedStandaloneLoadIn: LoadInStyle | null = null;
  let savedStandaloneYtPremium: boolean | null = null;
  try {
    const volRaw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (volRaw !== null) {
      const parsedVol = Number(volRaw);
      if (Number.isFinite(parsedVol)) {
        savedStandaloneVolume = Math.max(0, Math.min(1, parsedVol));
      }
    }
    const loadInRaw = window.localStorage.getItem(LOAD_IN_STYLE_STORAGE_KEY);
    if (loadInRaw !== null) {
      savedStandaloneLoadIn = parseLoadInStyle(loadInRaw);
    }
    const ytPremiumRaw = window.localStorage.getItem(YOUTUBE_PREMIUM_STORAGE_KEY);
    if (ytPremiumRaw === 'true' || ytPremiumRaw === 'false') {
      savedStandaloneYtPremium = ytPremiumRaw === 'true';
    }
  } catch {
    // Ignore storage read error
  }

  try {
    const rawV3 = window.localStorage.getItem(RITUAL_STORAGE_KEY);
    const rawV2 = window.localStorage.getItem(LEGACY_RITUAL_KEYS[0]);
    const rawV1 = window.localStorage.getItem(LEGACY_RITUAL_KEYS[1]);
    const raw = rawV3 ?? rawV2 ?? rawV1;
    LEGACY_RITUAL_KEYS.forEach((legacyKey) => {
      window.localStorage.removeItem(legacyKey);
    });
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TonightRitualSnapshot> & {
        loadInEnabled?: unknown;
      };
      const validVolume =
        savedStandaloneVolume !== null
          ? savedStandaloneVolume
          : typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
            ? Math.max(0, Math.min(1, parsed.volume))
            : defaultSnapshot.volume;
      const validWarmth =
        typeof parsed.warmthHz === 'number' && Number.isFinite(parsed.warmthHz)
          ? Math.max(240, Math.min(3200, parsed.warmthHz))
          : defaultSnapshot.warmthHz;
      const validLoadInStyle =
        savedStandaloneLoadIn ??
        parseLoadInStyle(parsed.loadInStyle) ??
        parseLoadInStyle(parsed.loadInEnabled) ??
        defaultSnapshot.loadInStyle;
      const validBedsideScreen: BedsideScreenMode =
        parsed.bedsideScreenMode === 'let-sleep' ? 'let-sleep' : 'keep-on';
      const migratedSnapshot: TonightRitualSnapshot = {
        trackId: typeof parsed.trackId === 'string' ? parsed.trackId : defaultSnapshot.trackId,
        volume: validVolume,
        warmthHz: validWarmth,
        mixerLevels: parsed.mixerLevels
          ? {
              rain: Number(parsed.mixerLevels.rain) || 0,
              brown: Number(parsed.mixerLevels.brown) || 0,
              hearth: Number(parsed.mixerLevels.hearth) || 0,
            }
          : defaultSnapshot.mixerLevels,
        recipeLabel:
          typeof parsed.recipeLabel === 'string' && parsed.recipeLabel.trim()
            ? parsed.recipeLabel
            : defaultSnapshot.recipeLabel,
        timerMin:
          typeof parsed.timerMin === 'number' && parsed.timerMin !== 0
            ? parsed.timerMin
            : defaultSnapshot.timerMin,
        limiterEnabled:
          typeof parsed.limiterEnabled === 'boolean'
            ? parsed.limiterEnabled
            : defaultSnapshot.limiterEnabled,
        acousticDescentEnabled:
          typeof parsed.acousticDescentEnabled === 'boolean'
            ? parsed.acousticDescentEnabled
            : defaultSnapshot.acousticDescentEnabled,
        keyClickEnabled:
          typeof parsed.keyClickEnabled === 'boolean'
            ? parsed.keyClickEnabled
            : defaultSnapshot.keyClickEnabled,
        autoBlindEnabled:
          typeof parsed.autoBlindEnabled === 'boolean'
            ? parsed.autoBlindEnabled
            : defaultSnapshot.autoBlindEnabled,
        voiceCrossfadeEnabled:
          typeof parsed.voiceCrossfadeEnabled === 'boolean'
            ? parsed.voiceCrossfadeEnabled
            : defaultSnapshot.voiceCrossfadeEnabled,
        openBedsideOnPlay:
          typeof parsed.openBedsideOnPlay === 'boolean'
            ? parsed.openBedsideOnPlay
            : defaultSnapshot.openBedsideOnPlay,
        bedsideScreenMode: validBedsideScreen,
        loadInStyle: validLoadInStyle,
        hasYouTubePremium:
          savedStandaloneYtPremium ??
          (typeof parsed.hasYouTubePremium === 'boolean'
            ? parsed.hasYouTubePremium
            : defaultSnapshot.hasYouTubePremium),
      };
      if (!rawV3) {
        window.localStorage.setItem(RITUAL_STORAGE_KEY, JSON.stringify(migratedSnapshot));
      }
      return migratedSnapshot;
    }
  } catch {
    LEGACY_RITUAL_KEYS.forEach((legacyKey) => {
      try {
        window.localStorage.removeItem(legacyKey);
      } catch {
        // Ignore cleanup errors
      }
    });
  }
  return {
    ...defaultSnapshot,
    volume: savedStandaloneVolume ?? defaultSnapshot.volume,
    loadInStyle: savedStandaloneLoadIn ?? defaultSnapshot.loadInStyle,
    hasYouTubePremium: savedStandaloneYtPremium ?? defaultSnapshot.hasYouTubePremium,
  };
}

function loadInitialMixerLevels(): MixerLevels {
  if (typeof window === 'undefined') return EMPTY_MIXER;
  try {
    const raw = window.localStorage.getItem(MIXER_STORAGE_KEY);
    if (!raw) return EMPTY_MIXER;
    const parsed = JSON.parse(raw) as Partial<Record<MixerLayerId, unknown>>;
    const clampLayer = (val: unknown) =>
      typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : 0;
    return {
      rain: clampLayer(parsed.rain),
      brown: clampLayer(parsed.brown),
      hearth: clampLayer(parsed.hearth),
    };
  } catch {
    return EMPTY_MIXER;
  }
}

export function useSleepAudio(
  tracks: readonly SleepTrack[],
  deps: UseSleepAudioDeps = {}
) {
  const isOnline = deps.isOnline ?? true;
  const downloadedIds = deps.downloadedIds;
  const storageError = deps.storageError ?? null;
  const clearStorageError = deps.clearStorageError;
  const resaveTrack = deps.resaveTrack;
  const [savedRitual, setSavedRitual] = useState<TonightRitualSnapshot>(() =>
    loadInitialRitual(tracks[0]?.id ?? 'trk-01')
  );
  const [currentTrackId, setCurrentTrackId] = useState<string>(savedRitual.trackId);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playerDock, setPlayerDock] = useState<PlayerDockState>('hidden');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [externalDurationSec, setExternalDurationSec] = useState<number | null>(null);
  const [volume, setVolume] = useState<number>(() => {
    const sysVol = getNativeSystemVolume();
    return sysVol !== null ? sysVol : savedRitual.volume;
  });
  const [warmthHz, setWarmthHz] = useState<number>(savedRitual.warmthHz);
  const [videoAudioOnly, setVideoAudioOnly] = useState<boolean>(true);
  const [activeTimerMin, setActiveTimerMin] = useState<number>(savedRitual.timerMin);
  useEffect(() => {
    setExternalTimerPreference(activeTimerMin);
  }, [activeTimerMin]);
  const [remainingTimerSec, setRemainingTimerSec] = useState<number>(
    savedRitual.timerMin > 0 ? savedRitual.timerMin * 60 : 0
  );
  const [breathingId, setBreathingId] = useState<BreathingProtocol['id']>('4-7-8');
  const [breathTick, setBreathTick] = useState<number>(0);
  const [keyClickEnabled, setKeyClickEnabled] = useState<boolean>(savedRitual.keyClickEnabled);
  const [limiterEnabled, setLimiterEnabled] = useState<boolean>(savedRitual.limiterEnabled);
  const [acousticDescentEnabled, setAcousticDescentEnabled] = useState<boolean>(
    savedRitual.acousticDescentEnabled
  );
  const [voiceCrossfadeEnabled, setVoiceCrossfadeEnabled] = useState<boolean>(
    savedRitual.voiceCrossfadeEnabled
  );
  const [openBedsideOnPlay, setOpenBedsideOnPlay] = useState<boolean>(
    savedRitual.openBedsideOnPlay
  );
  const [bedsideScreenMode, setBedsideScreenModeState] = useState<BedsideScreenMode>(
    savedRitual.bedsideScreenMode
  );
  const [loadInStyle, setLoadInStyleState] = useState<LoadInStyle>(savedRitual.loadInStyle);
  const [hasYouTubePremium, setHasYouTubePremiumState] = useState<boolean>(
    savedRitual.hasYouTubePremium
  );
  const [activeLoadIn, setActiveLoadIn] = useState<ActiveLoadIn | null>(null);
  const [bedsideSkipFade, setBedsideSkipFade] = useState<boolean>(false);
  const [playbackError, setPlaybackError] = useState<AudioErrorState | null>(null);
  const [isAudioReady, setIsAudioReady] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [blindModeOpen, setBlindModeOpen] = useState<boolean>(false);
  const [autoBlindEnabled, setAutoBlindEnabled] = useState<boolean>(savedRitual.autoBlindEnabled);
  const [autoBlindIdleSec, setAutoBlindIdleSec] = useState<number>(AUTO_BLIND_IDLE_SECONDS);
  const [mixerLevels, setMixerLevels] = useState<MixerLevels>(() => loadInitialMixerLevels());
  const [liveRadioMeta, setLiveRadioMeta] = useState<LiveRadioMeta | null>(null);
  const [youtubePolicyPaused, setYoutubePolicyPaused] = useState<boolean>(false);
  const [youtubeSeekCommand, setYoutubeSeekCommand] = useState<{
    readonly sec: number;
    readonly seq: number;
  } | null>(null);
  const [customRecipes, setCustomRecipes] = useState<BedtimeRecipe[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(RECIPES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BedtimeRecipe[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback
    }
    return [];
  });

  const timerDeadlineRef = useRef<number | null>(null);
  const lastArmedTimerMinRef = useRef<number>(savedRitual.timerMin);
  const fullPlayerTriggerRef = useRef<HTMLElement | null>(null);
  const fullPlayerTriggerKeyRef = useRef<string | null>(null);
  const prevPlayerDockRef = useRef<PlayerDockState>(playerDock);
  const bedsideTriggerRef = useRef<HTMLElement | null>(null);
  const loadInTargetRef = useRef<SleepTrack | null>(null);
  const hasUserEngagedMixerRef = useRef<boolean>(false);

  const audioError: AudioErrorState | null = playbackError ?? storageError;

  useEffect(() => {
    sleepAudioEngine.setErrorListener((code, trackId, externalUrl) => {
      setPlaybackError({ code, trackId, externalUrl });
      if (code.startsWith('YOUTUBE_') || code.startsWith('SPOTIFY_') || code === 'RADIO_STREAM_ERROR') {
        setActiveLoadIn(null);
        loadInTargetRef.current = null;
        setIsPlaying(false);
      }
    });
    const unsubscribeRadioMeta = sleepAudioEngine.subscribeRadioMeta((meta) => {
      setLiveRadioMeta(meta);
    });
    sleepAudioEngine.setTrackEndedListener(() => {
      setIsPlaying(false);
      setElapsedSec(0);
    });
    const unsubscribePlayback = sleepAudioEngine.subscribePlaybackState(({ audioReady, buffering }) => {
      setIsAudioReady(audioReady);
      setIsBuffering(buffering);
    });
    const unsubscribeProgress = sleepAudioEngine.subscribeMediaProgress(
      ({ currentTimeSec, durationSec }) => {
        if (Number.isFinite(currentTimeSec) && currentTimeSec >= 0) {
          setElapsedSec(Math.floor(currentTimeSec));
        }
        if (Number.isFinite(durationSec) && durationSec > 0) {
          setExternalDurationSec(Math.round(durationSec));
        }
      }
    );
    const initialNativeVol = getNativeSystemVolume();
    if (initialNativeVol !== null) {
      setVolume(initialNativeVol);
      sleepAudioEngine.updateVolume(initialNativeVol);
    }
    const unsubscribeNativeVol = subscribeNativeSystemVolume((sysVol) => {
      setVolume(sysVol);
      sleepAudioEngine.updateVolume(sysVol);
      try {
        window.localStorage.setItem(VOLUME_STORAGE_KEY, String(sysVol));
      } catch {
        // Ignore storage quota errors
      }
      setSavedRitual((prev) => ({ ...prev, volume: sysVol }));
    });
    const unsubscribeNativeStop = subscribeNativeStopRequested(() => {
      hasUserEngagedMixerRef.current = false;
      clearLayersKeepAlive();
      setLayersAudibleHint(false, false);
      sleepAudioEngine.silenceLayers();
      sleepAudioEngine.stopSoundscape();
      setIsPlaying(false);
      setIsBuffering(false);
    });
    return () => {
      sleepAudioEngine.setErrorListener(null);
      sleepAudioEngine.setTrackEndedListener(null);
      unsubscribePlayback();
      unsubscribeProgress();
      unsubscribeNativeVol();
      unsubscribeRadioMeta();
      unsubscribeNativeStop();
    };
  }, []);

  // A6: Autoplay blocked -> tapping anywhere starts sound and clears the prompt
  useEffect(() => {
    if (playbackError?.code !== 'TAP_TO_START') return undefined;
    const handleUnlock = () => {
      sleepAudioEngine.resumeBlockedPlayback();
      setPlaybackError(null);
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    window.addEventListener('keydown', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [playbackError?.code]);

  // Clear offline-only errors automatically when network comes back online
  useEffect(() => {
    if (
      isOnline &&
      (playbackError?.code === 'STREAM_OFFLINE' || playbackError?.code === 'CANT_PLAY_OFFLINE')
    ) {
      setPlaybackError(null);
    }
  }, [isOnline, playbackError?.code]);

  const allRecipes = useMemo(
    () => [...DEFAULT_BEDTIME_RECIPES, ...customRecipes],
    [customRecipes]
  );

  const currentTrack = useMemo(() => {
    const base = tracks.find((t) => t.id === currentTrackId) ?? tracks[0];
    if (!base) return undefined;
    if (base.isCustomBookmark && externalDurationSec !== null && externalDurationSec > 0) {
      return { ...base, durationSec: externalDurationSec };
    }
    return base;
  }, [tracks, currentTrackId, externalDurationSec]);

  const isSpotifyActive = Boolean(
    isPlaying && currentTrack?.isCustomBookmark && currentTrack.source === 'spotify'
  );

  const currentBreathing = useMemo(
    () => BREATHING_PROTOCOLS.find((b) => b.id === breathingId) ?? BREATHING_PROTOCOLS[0],
    [breathingId]
  );

  const effectiveRemainingTimerSec = useMemo(() => {
    if (activeTimerMin === -2) {
      if (isRadioStreamTrack(currentTrack)) return 0;
      return Math.max(0, (currentTrack?.durationSec ?? 3600) - elapsedSec);
    }
    if (activeTimerMin < 0) return 0;
    return remainingTimerSec;
  }, [activeTimerMin, currentTrack, elapsedSec, remainingTimerSec]);

  const effectiveWarmthHz = useMemo(() => {
    if (!acousticDescentEnabled || !isPlaying) {
      return warmthHz;
    }
    const total =
      activeTimerMin === -2
        ? (currentTrack?.durationSec ?? 3600)
        : activeTimerMin > 0
          ? activeTimerMin * 60
          : 0;
    if (total <= 0) return warmthHz;
    const progress = Math.max(0, Math.min(1, 1 - effectiveRemainingTimerSec / total));
    const floorHz = Math.min(warmthHz, 240);
    return Math.round(warmthHz - (warmthHz - floorHz) * progress);
  }, [
    acousticDescentEnabled,
    activeTimerMin,
    isPlaying,
    currentTrack,
    effectiveRemainingTimerSec,
    warmthHz,
  ]);

  const voiceCrossfadePct = useMemo(() => {
    if (!voiceCrossfadeEnabled || !isPlaying || isSpotifyActive) return 0;
    if (activeTimerMin > 0) {
      const total = activeTimerMin * 60;
      const elapsedRatio = Math.max(0, Math.min(1, 1 - remainingTimerSec / total));
      return Math.round(Math.min(1, elapsedRatio * 1.35) * 100);
    }
    if (activeTimerMin === -2 && currentTrack) {
      const elapsedRatio = Math.max(0, Math.min(1, elapsedSec / currentTrack.durationSec));
      return Math.round(Math.min(1, elapsedRatio * 1.35) * 100);
    }
    if (activeTimerMin === -1) {
      return Math.round(Math.min(1, elapsedSec / (20 * 60)) * 100);
    }
    return 0;
  }, [
    voiceCrossfadeEnabled,
    isPlaying,
    isSpotifyActive,
    activeTimerMin,
    remainingTimerSec,
    elapsedSec,
    currentTrack,
  ]);

  // Spotify Developer Policy forbids overlapping Spotify audio with STILL's layers
  useEffect(() => {
    if (!isSpotifyActive) return;
    setMixerLevels(EMPTY_MIXER);
    setSavedRitual((prev) => ({
      ...prev,
      mixerLevels: EMPTY_MIXER,
      recipeLabel: 'None',
    }));
    sleepAudioEngine.setMixerLayers(EMPTY_MIXER);
  }, [isSpotifyActive]);

  useEffect(() => {
    sleepAudioEngine.setVoiceCrossfade(isSpotifyActive ? 0 : voiceCrossfadePct / 100, isPlaying);
  }, [voiceCrossfadePct, isPlaying, isSpotifyActive]);

  useEffect(() => {
    window.localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(customRecipes));
  }, [customRecipes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(RITUAL_STORAGE_KEY, JSON.stringify(savedRitual));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedRitual]);

  // Sync lock-screen-safe wall-clock timer deadline with HTML5 <audio> timeupdate
  useEffect(() => {
    if (!isPlaying || activeTimerMin === -1) {
      timerDeadlineRef.current = null;
      lastArmedTimerMinRef.current = activeTimerMin;
      sleepAudioEngine.setSleepTimerDeadline(null, acousticDescentEnabled);
      return;
    }

    const timerModeChanged = lastArmedTimerMinRef.current !== activeTimerMin;
    lastArmedTimerMinRef.current = activeTimerMin;

    let deadlineMs = timerDeadlineRef.current;
    if (
      (activeTimerMin === -2 && isRadioStreamTrack(currentTrack)) ||
      (activeTimerMin === -2) ||
      deadlineMs === null ||
      deadlineMs <= Date.now() ||
      timerModeChanged
    ) {
      if (activeTimerMin === -2 && isRadioStreamTrack(currentTrack)) {
        timerDeadlineRef.current = null;
        sleepAudioEngine.setSleepTimerDeadline(null, acousticDescentEnabled);
        return;
      }
      const secondsRemaining =
        activeTimerMin === -2
          ? Math.max(1, (currentTrack?.durationSec ?? 3600) - elapsedSec)
          : Math.max(1, remainingTimerSec > 0 ? remainingTimerSec : activeTimerMin * 60);
      deadlineMs = Date.now() + secondsRemaining * 1000;
      timerDeadlineRef.current = deadlineMs;
    }

    sleepAudioEngine.setSleepTimerDeadline(
      deadlineMs,
      acousticDescentEnabled,
      () => {
        hasUserEngagedMixerRef.current = false;
        clearLayersKeepAlive();
        setLayersAudibleHint(false, false);
        sleepAudioEngine.silenceLayers();
        setIsPlaying(false);
        if (activeTimerMin > 0) {
          setRemainingTimerSec(activeTimerMin * 60);
        }
      },
      (leftSec) => {
        if (activeTimerMin > 0) {
          setRemainingTimerSec(leftSec);
        }
      }
    );
    // Re-arm only when playing state, timer mode, or track changes (not every tick)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, activeTimerMin, currentTrack?.id, acousticDescentEnabled]);

  const shouldAutoBlind =
    autoBlindEnabled ||
    (openBedsideOnPlay && playerDock === 'fullscreen' && isYouTubeBookmarkTrack(currentTrack));

  // Optional 60-second idle auto-blind countdown
  useEffect(() => {
    if (!isPlaying || !shouldAutoBlind || blindModeOpen) {
      setAutoBlindIdleSec(AUTO_BLIND_IDLE_SECONDS);
      return undefined;
    }

    const resetIdle = () => {
      setAutoBlindIdleSec(AUTO_BLIND_IDLE_SECONDS);
    };

    window.addEventListener('pointerdown', resetIdle, { passive: true });
    window.addEventListener('keydown', resetIdle, { passive: true });
    window.addEventListener('wheel', resetIdle, { passive: true });
    window.addEventListener('touchstart', resetIdle, { passive: true });

    const interval = window.setInterval(() => {
      setAutoBlindIdleSec((prev) => {
        if (prev <= 1) {
          setBlindModeOpen(true);
          return AUTO_BLIND_IDLE_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.removeEventListener('pointerdown', resetIdle);
      window.removeEventListener('keydown', resetIdle);
      window.removeEventListener('wheel', resetIdle);
      window.removeEventListener('touchstart', resetIdle);
      window.clearInterval(interval);
    };
  }, [isPlaying, shouldAutoBlind, blindModeOpen]);

  useEffect(() => {
    sleepAudioEngine.setKeyClickEnabled(keyClickEnabled);
  }, [keyClickEnabled]);

  useEffect(() => {
    sleepAudioEngine.setLimiterEnabled(limiterEnabled);
  }, [limiterEnabled]);

  useEffect(() => {
    sleepAudioEngine.updateVolume(volume);
  }, [volume]);

  useEffect(() => {
    sleepAudioEngine.updateWarmth(effectiveWarmthHz);
  }, [effectiveWarmthHz]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(MIXER_STORAGE_KEY, JSON.stringify(mixerLevels));
    } catch {
      // Ignore storage quota errors
    }
  }, [mixerLevels]);

  useEffect(() => {
    if (isPlaying) {
      hasUserEngagedMixerRef.current = true;
    }
    if (!isPlaying && !hasUserEngagedMixerRef.current) {
      setLayersAudibleHint(false, isPlaying);
      return;
    }
    sleepAudioEngine.setMixerLayers(isSpotifyActive ? EMPTY_MIXER : mixerLevels);
    // Tell the native side whether layers are audible, so opening YouTube/Spotify keeps them
    // playing underneath (layers are Web Audio and don't take Android audio focus).
    const anyLayer = mixerLevels.rain > 0 || mixerLevels.brown > 0 || mixerLevels.hearth > 0;
    setLayersAudibleHint(anyLayer && !isSpotifyActive, isPlaying);
  }, [mixerLevels, isSpotifyActive, isPlaying]);

  // Sleep timer for other apps: STILL's layers fade with the YouTube/Spotify app and stop at the
  // end, so they don't come back when the phone volume is restored. The saved mix is kept.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onFade = (ev: Event) => {
      const sec = (ev as CustomEvent<{ readonly fadeSec?: number } | null>).detail?.fadeSec;
      sleepAudioEngine.fadeOutLayers(typeof sec === 'number' ? sec : 30);
    };
    const onEnded = () => {
      hasUserEngagedMixerRef.current = false;
      sleepAudioEngine.setMixerLayers(EMPTY_MIXER);
      clearLayersKeepAlive();
      setLayersAudibleHint(false, false);
    };
    window.addEventListener('still-external-timer-fade', onFade as EventListener);
    window.addEventListener('still-external-timer-ended', onEnded);
    return () => {
      window.removeEventListener('still-external-timer-fade', onFade as EventListener);
      window.removeEventListener('still-external-timer-ended', onEnded);
    };
  }, []);

  // Foreground elapsed clock & fallback countdown (synced with wall-clock deadline)
  const timerTrackId = currentTrack?.id;
  const timerTrackDurationSec = currentTrack?.durationSec ?? 3600;
  const timerTrackIsLive = isRadioStreamTrack(currentTrack);
  useEffect(() => {
    if (!isPlaying) return undefined;

    const timer = window.setInterval(() => {
      const limit = timerTrackDurationSec;

      setElapsedSec((prev) => {
        if (activeTimerMin === -2 && !timerTrackIsLive && prev + 1 >= limit) {
          hasUserEngagedMixerRef.current = false;
          clearLayersKeepAlive();
          setLayersAudibleHint(false, false);
          sleepAudioEngine.silenceLayers();
          sleepAudioEngine.stopSoundscape();
          setIsPlaying(false);
          return 0;
        }
        return !timerTrackIsLive && prev + 1 >= limit ? 0 : prev + 1;
      });

      if (activeTimerMin > 0 && timerDeadlineRef.current) {
        const left = Math.max(0, Math.ceil((timerDeadlineRef.current - Date.now()) / 1000));
        setRemainingTimerSec(left);
        if (left <= 0) {
          hasUserEngagedMixerRef.current = false;
          clearLayersKeepAlive();
          setLayersAudibleHint(false, false);
          sleepAudioEngine.silenceLayers();
          sleepAudioEngine.stopSoundscape();
          setIsPlaying(false);
          setRemainingTimerSec(activeTimerMin * 60);
        }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isPlaying, activeTimerMin, timerTrackId, timerTrackDurationSec, timerTrackIsLive]);

  useEffect(() => {
    if (breathingId === 'off') return undefined;
    const interval = window.setInterval(() => {
      setBreathTick((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [breathingId]);

  const openExternalBookmark = useCallback((track: SleepTrack) => {
    sleepAudioEngine.playMechanicalClick('heavy');
    sleepAudioEngine.stopSoundscape();
    setIsPlaying(false);
    setIsBuffering(false);
    setYoutubePolicyPaused(false);
    setPlaybackError(null);
    setExternalDurationSec(null);
    setActiveLoadIn(null);
    loadInTargetRef.current = null;
    setCurrentTrackId(track.id);
    setSavedRitual((prev) => ({ ...prev, trackId: track.id }));
    setElapsedSec(0);
    openExternalLink(track.externalUrl);
  }, []);

  const checkOfflinePlayable = useCallback(
    (track: SleepTrack): boolean => {
      if (isOnline) {
        setPlaybackError(null);
        return true;
      }
      if (track.isCustomBookmark) {
        setPlaybackError({
          code: 'STREAM_OFFLINE',
          trackId: track.id,
          externalUrl: track.externalUrl,
        });
        return false;
      }
      if (downloadedIds && !track.isUserFile && !downloadedIds.includes(track.id)) {
        setPlaybackError({ code: 'CANT_PLAY_OFFLINE', trackId: track.id });
        return false;
      }
      setPlaybackError(null);
      return true;
    },
    [isOnline, downloadedIds]
  );

  const openYouTubeInFullPlayer = useCallback(
    (track: SleepTrack, autoStart = true) => {
      sleepAudioEngine.playMechanicalClick('heavy');
      sleepAudioEngine.stopSoundscape();
      setActiveLoadIn(null);
      loadInTargetRef.current = null;
      setBlindModeOpen(false);
      setPlaybackError(null);
      setExternalDurationSec(null);
      setYoutubePolicyPaused(false);
      setCurrentTrackId(track.id);
      setSavedRitual((prev) => ({ ...prev, trackId: track.id }));
      setElapsedSec(0);
      setPlayerDock('fullscreen');
      if (autoStart && checkOfflinePlayable(track)) {
        setIsBuffering(true);
        setIsPlaying(true);
      } else {
        setIsBuffering(false);
        setIsPlaying(false);
      }
    },
    [checkOfflinePlayable]
  );

  const handleYouTubeStateChange = useCallback(
    (state: 'playing' | 'paused' | 'buffering' | 'ended') => {
      if (state === 'playing') {
        setPlaybackError(null);
        setYoutubePolicyPaused(false);
        setIsBuffering(false);
        setIsPlaying(true);
      } else if (state === 'buffering') {
        setIsBuffering(true);
      } else if (state === 'paused') {
        setIsBuffering(false);
        setIsPlaying(false);
      } else {
        setIsBuffering(false);
        setIsPlaying(false);
        setElapsedSec(0);
      }
    },
    []
  );

  const handleYouTubeProgress = useCallback((currentTimeSec: number, durationSec: number) => {
    if (Number.isFinite(currentTimeSec) && currentTimeSec >= 0) {
      setElapsedSec(Math.floor(currentTimeSec));
    }
    if (Number.isFinite(durationSec) && durationSec > 0) {
      setExternalDurationSec(Math.round(durationSec));
    }
  }, []);

  const handleYouTubePolicyAutoPause = useCallback(() => {
    setIsPlaying(false);
    setIsBuffering(false);
    setYoutubePolicyPaused(true);
  }, []);

  const selectChannel = useCallback(
    (track: SleepTrack) => {
      if (isBookmarkOnlyTrack(track)) {
        openExternalBookmark(track);
        return;
      }
      if (isYouTubeBookmarkTrack(track)) {
        openYouTubeInFullPlayer(track, true);
        return;
      }
      setPlaybackError(null);
      setExternalDurationSec(null);
      setYoutubePolicyPaused(false);
      setCurrentTrackId(track.id);
      setSavedRitual((prev) => ({ ...prev, trackId: track.id }));
      setElapsedSec(0);
      if (isSpotifyBookmarkTrack(track) && !getSpotifyPlaybackMode().canControlInApp) {
        if (isPlaying) {
          sleepAudioEngine.stopSoundscape();
          setIsPlaying(false);
        } else {
          sleepAudioEngine.playMechanicalClick('normal');
        }
        return;
      }
      if (isPlaying) {
        sleepAudioEngine.playRadioTuneSweep();
        sleepAudioEngine.startTrack(track, volume, effectiveWarmthHz, 600);
      } else {
        sleepAudioEngine.playMechanicalClick('normal');
      }
    },
    [isPlaying, volume, effectiveWarmthHz, openExternalBookmark, openYouTubeInFullPlayer]
  );

  const selectAndPlayTrack = useCallback(
    (track: SleepTrack) => {
      if (isBookmarkOnlyTrack(track)) {
        openExternalBookmark(track);
        return;
      }
      if (isYouTubeBookmarkTrack(track)) {
        openYouTubeInFullPlayer(track, true);
        return;
      }
      if (isSpotifyBookmarkTrack(track) && !getSpotifyPlaybackMode().canControlInApp) {
        sleepAudioEngine.playMechanicalClick('heavy');
        sleepAudioEngine.stopSoundscape();
        setIsPlaying(false);
        setPlaybackError(null);
        setCurrentTrackId(track.id);
        setSavedRitual((prev) => ({ ...prev, trackId: track.id }));
        setPlayerDock('fullscreen');
        return;
      }

      setPlayerDock((prev) => (prev === 'hidden' ? 'mini' : prev));

      if (currentTrack?.id === track.id && isPlaying) {
        sleepAudioEngine.playMechanicalClick('heavy');
        sleepAudioEngine.stopSoundscape();
        setIsPlaying(false);
        return;
      }

      if (currentTrack?.id !== track.id) {
        sleepAudioEngine.playRadioTuneSweep();
      } else {
        sleepAudioEngine.playMechanicalClick('heavy');
      }

      setPlaybackError(null);
      setExternalDurationSec(null);
      setYoutubePolicyPaused(false);
      setCurrentTrackId(track.id);
      setSavedRitual((prev) => ({ ...prev, trackId: track.id }));
      setElapsedSec(0);
      setIsPlaying(true);
      sleepAudioEngine.startTrack(track, volume, effectiveWarmthHz);
    },
    [currentTrack, isPlaying, volume, effectiveWarmthHz, openExternalBookmark, openYouTubeInFullPlayer]
  );

  const sweepToTrack = useCallback(
    (track: SleepTrack) => {
      if (isBookmarkOnlyTrack(track)) {
        openExternalBookmark(track);
        return;
      }
      if (isYouTubeBookmarkTrack(track)) {
        openYouTubeInFullPlayer(track, true);
        return;
      }
      if (isSpotifyBookmarkTrack(track) && !getSpotifyPlaybackMode().canControlInApp) {
        sleepAudioEngine.playMechanicalClick('normal');
        sleepAudioEngine.stopSoundscape();
        setIsPlaying(false);
        setPlaybackError(null);
        setCurrentTrackId(track.id);
        setSavedRitual((prev) => ({ ...prev, trackId: track.id }));
        setPlayerDock('fullscreen');
        return;
      }
      if (currentTrack?.id === track.id && isPlaying) {
        return;
      }
      sleepAudioEngine.playRadioTuneSweep();
      setPlayerDock((prev) => (prev === 'hidden' ? 'mini' : prev));
      setPlaybackError(null);
      setExternalDurationSec(null);
      setYoutubePolicyPaused(false);
      setCurrentTrackId(track.id);
      setSavedRitual((prev) => ({ ...prev, trackId: track.id }));
      setElapsedSec(0);
      setIsPlaying(true);
      sleepAudioEngine.startTrack(track, volume, effectiveWarmthHz);
    },
    [currentTrack, isPlaying, volume, effectiveWarmthHz, openExternalBookmark, openYouTubeInFullPlayer]
  );

  const runtimeRef = useRef({
    activeTimerMin,
    remainingTimerSec,
    volume,
    warmthHz,
    currentTrack,
    tracks,
    openBedsideOnPlay,
  });
  runtimeRef.current = {
    activeTimerMin,
    remainingTimerSec,
    volume,
    warmthHz,
    currentTrack,
    tracks,
    openBedsideOnPlay,
  };

  const startPlaybackImmediately = useCallback(
    (target: SleepTrack) => {
      if (isBookmarkOnlyTrack(target)) {
        openExternalBookmark(target);
        return false;
      }
      if (isYouTubeBookmarkTrack(target)) {
        openYouTubeInFullPlayer(target, true);
        return false;
      }
      if (isSpotifyBookmarkTrack(target) && !getSpotifyPlaybackMode().canControlInApp) {
        sleepAudioEngine.stopSoundscape();
        setIsPlaying(false);
        setPlaybackError(null);
        setPlayerDock('fullscreen');
        return false;
      }
      if (!checkOfflinePlayable(target)) return false;

      const rt = runtimeRef.current;
      if (rt.activeTimerMin === 0) {
        setActiveTimerMin(30);
        setRemainingTimerSec(30 * 60);
      } else if (rt.activeTimerMin > 0 && rt.remainingTimerSec <= 0) {
        setRemainingTimerSec(rt.activeTimerMin * 60);
      }

      setPlaybackError(null);
      setExternalDurationSec(null);
      setYoutubePolicyPaused(false);
      setCurrentTrackId(target.id);
      setSavedRitual((prev) => ({ ...prev, trackId: target.id }));
      setPlayerDock((prev) => (prev === 'hidden' ? 'mini' : prev));
      setAutoBlindIdleSec(AUTO_BLIND_IDLE_SECONDS);
      setIsPlaying(true);
      sleepAudioEngine.startTrack(target, rt.volume, rt.warmthHz);
      return true;
    },
    [checkOfflinePlayable, openExternalBookmark, openYouTubeInFullPlayer]
  );

  const startTonightRitual = useCallback(() => {
    const rt = runtimeRef.current;
    const target = rt.currentTrack ?? rt.tracks[0];
    if (!target) return;

    if (isPlaying) {
      sleepAudioEngine.playMechanicalClick('heavy');
      sleepAudioEngine.stopSoundscape();
      setIsPlaying(false);
      return;
    }

    if (isBookmarkOnlyTrack(target)) {
      openExternalBookmark(target);
      return;
    }

    if (isYouTubeBookmarkTrack(target)) {
      openYouTubeInFullPlayer(target, true);
      return;
    }

    if (isSpotifyBookmarkTrack(target) && !getSpotifyPlaybackMode().canControlInApp) {
      openExternalBookmark(target);
      return;
    }

    if (!checkOfflinePlayable(target)) {
      return;
    }

    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      bedsideTriggerRef.current = document.activeElement;
    }

    const shouldPlayLoadIn = loadInStyle !== 'off' && !prefersReducedMotionNow();
    if (!shouldPlayLoadIn) {
      sleepAudioEngine.playMechanicalClick('heavy');
      const started = startPlaybackImmediately(target);
      if (started && rt.openBedsideOnPlay) {
        setBedsideSkipFade(false);
        setBlindModeOpen(true);
      }
      return;
    }

    // Unlock audio element synchronously inside the Start Tonight user gesture
    sleepAudioEngine.primeFromUserGesture();
    if (rt.activeTimerMin === 0) {
      setActiveTimerMin(30);
      setRemainingTimerSec(30 * 60);
    } else if (rt.activeTimerMin > 0 && rt.remainingTimerSec <= 0) {
      setRemainingTimerSec(rt.activeTimerMin * 60);
    }
    setCurrentTrackId(target.id);
    setSavedRitual((prev) => ({ ...prev, trackId: target.id }));
    setPlayerDock((prev) => (prev === 'hidden' ? 'mini' : prev));

    loadInTargetRef.current = target;
    setActiveLoadIn({
      runId: Date.now(),
      media: resolveLoadInMedia(loadInStyle, target.category),
      layout: getCurrentLoadInLayout(),
      trackId: target.id,
      channelLabel: `CH ${target.channelIndex}`,
      trackTitle: target.title,
    });
  }, [
    isPlaying,
    checkOfflinePlayable,
    loadInStyle,
    startPlaybackImmediately,
    openExternalBookmark,
    openYouTubeInFullPlayer,
  ]);

  const completeLoadInAudioStart = useCallback(() => {
    const rt = runtimeRef.current;
    const target = loadInTargetRef.current ?? rt.currentTrack ?? rt.tracks[0];
    if (!target) return;
    startPlaybackImmediately(target);
  }, [startPlaybackImmediately]);

  const completeLoadInDone = useCallback(() => {
    setActiveLoadIn(null);
    loadInTargetRef.current = null;
    if (runtimeRef.current.openBedsideOnPlay) {
      setBedsideSkipFade(true);
      setBlindModeOpen(true);
    }
  }, []);

  const cancelLoadIn = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('normal');
    sleepAudioEngine.stopSoundscape();
    setIsPlaying(false);
    setPlayerDock('hidden');
    setActiveLoadIn(null);
    loadInTargetRef.current = null;
  }, []);

  const togglePlayPause = useCallback(() => {
    if (!currentTrack) return;
    if (isBookmarkOnlyTrack(currentTrack)) {
      openExternalBookmark(currentTrack);
      return;
    }
    if (isYouTubeBookmarkTrack(currentTrack)) {
      sleepAudioEngine.playMechanicalClick('heavy');
      sleepAudioEngine.stopSoundscape();
      if (playerDock !== 'fullscreen') {
        setBlindModeOpen(false);
      }
      if (isPlaying) {
        setIsBuffering(false);
        setIsPlaying(false);
      } else {
        if (!checkOfflinePlayable(currentTrack)) return;
        setPlaybackError(null);
        setYoutubePolicyPaused(false);
        setPlayerDock('fullscreen');
        setIsPlaying(true);
      }
      return;
    }
    if (isSpotifyBookmarkTrack(currentTrack) && !getSpotifyPlaybackMode().canControlInApp) {
      openExternalBookmark(currentTrack);
      return;
    }
    sleepAudioEngine.playMechanicalClick('heavy');
    setPlayerDock((prev) => (prev === 'hidden' ? 'mini' : prev));

    if (isPlaying) {
      sleepAudioEngine.stopSoundscape();
      setIsPlaying(false);
    } else {
      if (!checkOfflinePlayable(currentTrack)) return;
      setPlaybackError(null);
      setIsPlaying(true);
      sleepAudioEngine.startTrack(currentTrack, volume, effectiveWarmthHz);
    }
  }, [
    currentTrack,
    isPlaying,
    playerDock,
    checkOfflinePlayable,
    volume,
    effectiveWarmthHz,
    openExternalBookmark,
  ]);

  const clearAudioError = useCallback(() => {
    setPlaybackError(null);
    clearStorageError?.();
  }, [clearStorageError]);

  const retryAudioError = useCallback(() => {
    const target =
      (audioError?.trackId ? tracks.find((t) => t.id === audioError.trackId) : undefined) ??
      currentTrack ??
      tracks[0];
    setPlaybackError(null);
    clearStorageError?.();
    if (!target) return;
    if (audioError?.code === 'TAP_TO_START') {
      sleepAudioEngine.resumeBlockedPlayback();
      return;
    }
    startPlaybackImmediately(target);
  }, [audioError, tracks, currentTrack, clearStorageError, startPlaybackImmediately]);

  const playFallbackOriginal = useCallback(() => {
    const original = tracks.find(
      (t) =>
        !t.isCustomBookmark &&
        (isOnline || t.isUserFile || !downloadedIds || downloadedIds.includes(t.id))
    );
    setPlaybackError(null);
    if (original) {
      startPlaybackImmediately(original);
    }
  }, [tracks, isOnline, downloadedIds, startPlaybackImmediately]);

  const resaveErroredTrack = useCallback(() => {
    const target =
      (audioError?.trackId ? tracks.find((t) => t.id === audioError.trackId) : undefined) ??
      currentTrack;
    setPlaybackError(null);
    if (target && resaveTrack) {
      resaveTrack(target);
    }
  }, [audioError, tracks, currentTrack, resaveTrack]);

  const stepTrack = useCallback(
    (direction: -1 | 1, availableTracks: readonly SleepTrack[]) => {
      const sourcePool = availableTracks.length > 0 ? availableTracks : tracks;
      const playablePool = sourcePool.filter((t) => !isBookmarkOnlyTrack(t));
      const pool = playablePool.length > 0 ? playablePool : sourcePool;
      if (pool.length === 0) return;
      const idx = pool.findIndex((t) => t.id === currentTrack?.id);
      const nextIdx = idx === -1 ? 0 : (idx + direction + pool.length) % pool.length;
      const next = pool[nextIdx];
      if (isBookmarkOnlyTrack(next)) {
        openExternalBookmark(next);
        return;
      }
      if (isYouTubeBookmarkTrack(next)) {
        openYouTubeInFullPlayer(next, isPlaying || playerDock === 'fullscreen');
        return;
      }
      if (isSpotifyBookmarkTrack(next) && !getSpotifyPlaybackMode().canControlInApp) {
        sleepAudioEngine.playMechanicalClick('normal');
        sleepAudioEngine.stopSoundscape();
        setIsPlaying(false);
        setPlaybackError(null);
        setYoutubePolicyPaused(false);
        setCurrentTrackId(next.id);
        setSavedRitual((prev) => ({ ...prev, trackId: next.id }));
        setElapsedSec(0);
        return;
      }
      sleepAudioEngine.playMechanicalClick('normal');
      setPlaybackError(null);
      setExternalDurationSec(null);
      setYoutubePolicyPaused(false);
      setCurrentTrackId(next.id);
      setSavedRitual((prev) => ({ ...prev, trackId: next.id }));
      setElapsedSec(0);
      if (isPlaying) {
        sleepAudioEngine.startTrack(next, volume, effectiveWarmthHz, 600);
      }
    },
    [
      tracks,
      currentTrack,
      isPlaying,
      playerDock,
      volume,
      effectiveWarmthHz,
      openExternalBookmark,
      openYouTubeInFullPlayer,
    ]
  );

  const openFullscreenPlayer = useCallback(() => {
    const target = runtimeRef.current.currentTrack;
    if (isBookmarkOnlyTrack(target) && target) {
      openExternalBookmark(target);
      return;
    }
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      const activeEl = document.activeElement;
      fullPlayerTriggerRef.current = activeEl;
      const openerNode = activeEl.closest('[data-full-player-opener]');
      fullPlayerTriggerKeyRef.current =
        openerNode?.getAttribute('data-full-player-opener') ?? null;
    }
    sleepAudioEngine.playMechanicalClick('heavy');
    setPlayerDock('fullscreen');
  }, [openExternalBookmark]);

  const minimizePlayer = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('normal');
    if (isYouTubeBookmarkTrack(runtimeRef.current.currentTrack) && isPlaying) {
      // YouTube policy: pause visible video immediately when player is minimized
      setIsPlaying(false);
      setIsBuffering(false);
      setYoutubePolicyPaused(true);
    }
    setPlayerDock('mini');
  }, [isPlaying]);

  const dismissPlayer = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('normal');
    sleepAudioEngine.stopSoundscape();
    setIsPlaying(false);
    setIsBuffering(false);
    setYoutubePolicyPaused(false);
    setPlayerDock('hidden');
  }, []);

  // Restore keyboard focus to the opener after closing full player (works even when TonightDock remounts and inert clears)
  useEffect(() => {
    const prevDock = prevPlayerDockRef.current;
    prevPlayerDockRef.current = playerDock;
    if (prevDock !== 'fullscreen' || playerDock === 'fullscreen' || typeof document === 'undefined') {
      return;
    }
    const prevTrigger = fullPlayerTriggerRef.current;
    const prevKey = fullPlayerTriggerKeyRef.current;
    fullPlayerTriggerRef.current = null;
    fullPlayerTriggerKeyRef.current = null;

    const isFocusableTarget = (el: HTMLElement | null): el is HTMLElement =>
      Boolean(
        el &&
          el.isConnected &&
          !el.hasAttribute('disabled') &&
          !el.closest('[inert]') &&
          el.getClientRects().length > 0
      );

    if (isFocusableTarget(prevTrigger)) {
      prevTrigger.focus({ preventScroll: true });
      return;
    }
    if (prevKey) {
      const matchingOpener = Array.from(
        document.querySelectorAll<HTMLElement>(`[data-full-player-opener="${prevKey}"]`)
      ).find((el) => isFocusableTarget(el));
      if (matchingOpener) {
        matchingOpener.focus({ preventScroll: true });
        return;
      }
    }
    const fallbackOpener = Array.from(
      document.querySelectorAll<HTMLElement>('[data-full-player-opener]')
    ).find((el) => isFocusableTarget(el));
    if (fallbackOpener) {
      fallbackOpener.focus({ preventScroll: true });
    }
  }, [playerDock]);

  const seekElapsed = useCallback((sec: number) => {
    const clamped = Math.max(0, Math.floor(sec));
    setElapsedSec(clamped);
    if (isYouTubeBookmarkTrack(runtimeRef.current.currentTrack)) {
      setYoutubeSeekCommand((prev) => ({ sec: clamped, seq: (prev?.seq ?? 0) + 1 }));
      return;
    }
    sleepAudioEngine.seekTo(clamped);
  }, []);

  const persistRitual = useCallback(
    (updater: (prev: TonightRitualSnapshot) => TonightRitualSnapshot) => {
      setSavedRitual((prev) => {
        const next = updater(prev);
        try {
          window.localStorage.setItem(RITUAL_STORAGE_KEY, JSON.stringify(next));
          window.localStorage.setItem(VOLUME_STORAGE_KEY, String(next.volume));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    []
  );

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(nextVol) ? nextVol : 0.68));
      setVolume(clamped);
      try {
        window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
      } catch {
        // Ignore storage quota errors
      }
      persistRitual((prev) => ({ ...prev, volume: clamped }));
      sleepAudioEngine.updateVolume(clamped);
      if (hasNativeSystemVolumeSync()) {
        setNativeSystemVolume(clamped);
      }
    },
    [persistRitual]
  );

  const handleWarmthChange = useCallback((nextHz: number) => {
    const clamped = Math.max(240, Math.min(3200, Number.isFinite(nextHz) ? nextHz : 920));
    setWarmthHz(clamped);
    setSavedRitual((prev) => ({ ...prev, warmthHz: clamped }));
    sleepAudioEngine.updateWarmth(clamped);
  }, []);

  const setTimerMinutes = useCallback(
    (minutes: number) => {
      sleepAudioEngine.playMechanicalClick('normal');
      if (minutes === -2) {
        setActiveTimerMin(-2);
        setRemainingTimerSec(0);
        persistRitual((prev) => ({ ...prev, timerMin: -2 }));
        return;
      }
      if (minutes < 0) {
        timerDeadlineRef.current = null;
        sleepAudioEngine.setSleepTimerDeadline(null, acousticDescentEnabled);
        setActiveTimerMin(-1);
        setRemainingTimerSec(0);
        persistRitual((prev) => ({ ...prev, timerMin: -1 }));
        return;
      }
      if (minutes === 0) {
        timerDeadlineRef.current = null;
        setActiveTimerMin(0);
        setRemainingTimerSec(0);
        sleepAudioEngine.stopSoundscape();
        setIsPlaying(false);
        return;
      }
      const nextRemaining = minutes * 60;
      if (timerDeadlineRef.current !== null || isPlaying) {
        const nextDeadline = Date.now() + nextRemaining * 1000;
        timerDeadlineRef.current = nextDeadline;
        if (isPlaying) {
          sleepAudioEngine.setSleepTimerDeadline(
            nextDeadline,
            acousticDescentEnabled,
            () => {
              hasUserEngagedMixerRef.current = false;
              clearLayersKeepAlive();
              setLayersAudibleHint(false, false);
              sleepAudioEngine.silenceLayers();
              setIsPlaying(false);
              setRemainingTimerSec(nextRemaining);
            },
            (leftSec) => setRemainingTimerSec(leftSec)
          );
        }
      }
      setActiveTimerMin(minutes);
      setRemainingTimerSec(nextRemaining);
      persistRitual((prev) => ({ ...prev, timerMin: minutes }));
    },
    [persistRitual, isPlaying, acousticDescentEnabled]
  );

  const cycleDockTimer = useCallback(() => {
    const next =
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
    setTimerMinutes(next);
  }, [activeTimerMin, setTimerMinutes]);

  const extendTimer15Min = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    const curMin = runtimeRef.current.activeTimerMin;
    const curRemaining = runtimeRef.current.remainingTimerSec;
    const nextMin = curMin <= 0 ? 15 : curMin + 15;
    const nextRemaining = curRemaining <= 0 ? 15 * 60 : curRemaining + 15 * 60;

    setActiveTimerMin(nextMin);
    setRemainingTimerSec(nextRemaining);
    persistRitual((prev) => ({ ...prev, timerMin: nextMin }));

    if (timerDeadlineRef.current || isPlaying) {
      const nextDeadline = Date.now() + nextRemaining * 1000;
      timerDeadlineRef.current = nextDeadline;
      sleepAudioEngine.setSleepTimerDeadline(
        nextDeadline,
        acousticDescentEnabled,
        () => {
          hasUserEngagedMixerRef.current = false;
          clearLayersKeepAlive();
          setLayersAudibleHint(false, false);
          sleepAudioEngine.silenceLayers();
          setIsPlaying(false);
          setRemainingTimerSec(nextMin * 60);
        },
        (left) => setRemainingTimerSec(left)
      );
    }
  }, [acousticDescentEnabled, isPlaying, persistRitual]);

  const cycleBreathing = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    const idx = BREATHING_PROTOCOLS.findIndex((b) => b.id === breathingId);
    const next = BREATHING_PROTOCOLS[(idx + 1) % BREATHING_PROTOCOLS.length];
    setBreathingId(next.id);
    setBreathTick(0);
  }, [breathingId]);

  const toggleVideoAudioOnly = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setVideoAudioOnly((prev) => !prev);
  }, []);

  const toggleKeyClick = useCallback(() => {
    const next = !keyClickEnabled;
    sleepAudioEngine.setKeyClickEnabled(next);
    if (next) sleepAudioEngine.playMechanicalClick('toggle');
    setKeyClickEnabled(next);
    setSavedRitual((prev) => ({ ...prev, keyClickEnabled: next }));
  }, [keyClickEnabled]);

  const toggleLimiter = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setLimiterEnabled((prev) => {
      const next = !prev;
      setSavedRitual((ritual) => ({ ...ritual, limiterEnabled: next }));
      return next;
    });
  }, []);

  const toggleAcousticDescent = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setAcousticDescentEnabled((prev) => {
      const next = !prev;
      setSavedRitual((ritual) => ({ ...ritual, acousticDescentEnabled: next }));
      return next;
    });
  }, []);

  const toggleVoiceCrossfade = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setVoiceCrossfadeEnabled((prev) => {
      const next = !prev;
      setSavedRitual((ritual) => ({ ...ritual, voiceCrossfadeEnabled: next }));
      return next;
    });
  }, []);

  const toggleOpenBedsideOnPlay = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setOpenBedsideOnPlay((prev) => {
      const next = !prev;
      setSavedRitual((ritual) => ({ ...ritual, openBedsideOnPlay: next }));
      return next;
    });
  }, []);

  const setBedsideScreenMode = useCallback((mode: BedsideScreenMode) => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setBedsideScreenModeState(mode);
    persistRitual((ritual) => ({ ...ritual, bedsideScreenMode: mode }));
  }, [persistRitual]);

  const setLoadInStyle = useCallback(
    (style: LoadInStyle) => {
      sleepAudioEngine.playMechanicalClick('toggle');
      setLoadInStyleState(style);
      try {
        window.localStorage.setItem(LOAD_IN_STYLE_STORAGE_KEY, style);
      } catch {
        // Ignore storage errors
      }
      persistRitual((ritual) => ({ ...ritual, loadInStyle: style }));
    },
    [persistRitual]
  );

  const setHasYouTubePremium = useCallback(
    (next: boolean) => {
      sleepAudioEngine.playMechanicalClick('toggle');
      setHasYouTubePremiumState(next);
      try {
        window.localStorage.setItem(YOUTUBE_PREMIUM_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      persistRitual((ritual) => ({ ...ritual, hasYouTubePremium: next }));
    },
    [persistRitual]
  );

  const toggleYouTubePremium = useCallback(() => {
    setHasYouTubePremium(!hasYouTubePremium);
  }, [hasYouTubePremium, setHasYouTubePremium]);

  const openYouTubeBedsideNow = useCallback(
    (track?: SleepTrack) => {
      const rt = runtimeRef.current;
      const candidate = track ?? rt.currentTrack;
      const target =
        candidate && isYouTubeBookmarkTrack(candidate)
          ? candidate
          : rt.tracks.find((t) => isYouTubeBookmarkTrack(t));
      if (!target) return;
      cancelExternalSleepTimer();
      sleepAudioEngine.playMechanicalClick('heavy');
      sleepAudioEngine.stopSoundscape();
      setActiveLoadIn(null);
      loadInTargetRef.current = null;
      setPlaybackError(null);
      setExternalDurationSec(null);
      setYoutubePolicyPaused(false);
      setCurrentTrackId(target.id);
      setSavedRitual((prev) => ({ ...prev, trackId: target.id }));
      setElapsedSec(0);
      setPlayerDock('fullscreen');
      setBedsideSkipFade(false);
      setBlindModeOpen(true);
      if (checkOfflinePlayable(target)) {
        setIsBuffering(true);
        setIsPlaying(true);
      } else {
        setIsBuffering(false);
        setIsPlaying(false);
      }
    },
    [checkOfflinePlayable]
  );

  /** Bedside after handing playback to the YouTube/Spotify app: nothing plays in STILL's own
   *  YouTube player then, so the "keep the video visible" guard below doesn't apply. */
  const openBedsideForExternalApp = useCallback(() => {
    setBedsideSkipFade(false);
    setBlindModeOpen(true);
  }, []);

  const openBlindMode = useCallback(() => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      bedsideTriggerRef.current = document.activeElement;
    }
    sleepAudioEngine.playMechanicalClick('heavy');
    if (isYouTubeBookmarkTrack(runtimeRef.current.currentTrack)) {
      // YouTube plays visibly inside Bedside × YouTube in the Full Player sheet
      setPlayerDock('fullscreen');
    }
    setBedsideSkipFade(false);
    setBlindModeOpen(true);
  }, []);

  const closeBlindMode = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('normal');
    setBlindModeOpen(false);
    setBedsideSkipFade(false);
    setAutoBlindIdleSec(AUTO_BLIND_IDLE_SECONDS);
    const prevTrigger = bedsideTriggerRef.current;
    bedsideTriggerRef.current = null;
    if (prevTrigger && prevTrigger.isConnected) {
      window.requestAnimationFrame(() => prevTrigger.focus());
    }
  }, []);

  const toggleAutoBlind = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setAutoBlindEnabled((prev) => {
      const next = !prev;
      setSavedRitual((ritual) => ({ ...ritual, autoBlindEnabled: next }));
      return next;
    });
    setAutoBlindIdleSec(AUTO_BLIND_IDLE_SECONDS);
  }, []);

  const setMixerLevel = useCallback(
    (layer: MixerLayerId, val: number) => {
      if (isSpotifyActive) return;
      hasUserEngagedMixerRef.current = true;
      const clamped = Math.max(0, Math.min(1, val));
      setMixerLevels((prev) => {
        const next = {
          ...prev,
          [layer]: clamped,
        };
        const hasAny = Object.values(next).some((v) => v > 0.01);
        setSavedRitual((ritual) => ({
          ...ritual,
          mixerLevels: next,
          recipeLabel: hasAny ? 'Custom Blend' : 'None',
        }));
        return next;
      });
    },
    [isSpotifyActive]
  );

  const setMixerBlend = useCallback(
    (levels: MixerLevels) => {
      if (isSpotifyActive) return;
      hasUserEngagedMixerRef.current = true;
      const next: MixerLevels = {
        rain: Math.max(0, Math.min(1, levels.rain)),
        brown: Math.max(0, Math.min(1, levels.brown)),
        hearth: Math.max(0, Math.min(1, levels.hearth)),
      };
      const hasAny = Object.values(next).some((v) => v > 0.01);
      setMixerLevels(next);
      setSavedRitual((ritual) => ({
        ...ritual,
        mixerLevels: next,
        recipeLabel: hasAny ? 'Ambient Blend' : 'None',
      }));
    },
    [isSpotifyActive]
  );

  const applyRecipe = useCallback(
    (recipe: BedtimeRecipe) => {
      if (isSpotifyActive) return;
      hasUserEngagedMixerRef.current = true;
      sleepAudioEngine.playMechanicalClick('heavy');
      const nextLevels = { ...recipe.levels };
      setMixerLevels(nextLevels);
      setSavedRitual((prev) => ({
        ...prev,
        mixerLevels: nextLevels,
        recipeLabel: recipe.name,
      }));
    },
    [isSpotifyActive]
  );

  const saveRecipe = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      sleepAudioEngine.playMechanicalClick('toggle');
      const created: BedtimeRecipe = {
        id: `recipe-${Date.now()}`,
        name: trimmed.slice(0, 26),
        levels: { ...mixerLevels },
      };
      setCustomRecipes((prev) => [created, ...prev].slice(0, 6));
      setSavedRitual((prev) => ({
        ...prev,
        mixerLevels: { ...mixerLevels },
        recipeLabel: created.name,
      }));
    },
    [mixerLevels]
  );

  const resetMixer = useCallback(() => {
    hasUserEngagedMixerRef.current = true;
    sleepAudioEngine.playMechanicalClick('normal');
    setMixerLevels(EMPTY_MIXER);
    setSavedRitual((prev) => ({
      ...prev,
      mixerLevels: EMPTY_MIXER,
      recipeLabel: 'None',
    }));
  }, []);

  // Wire OS Lock-Screen & Hardware Media Session API
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack) {
      return;
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.isUserFile
          ? 'Your audio'
          : currentTrack.isCustomBookmark
            ? PLATFORM_LABELS[currentTrack.source]
            : 'STILL Originals',
        album: 'STILL Sleep Audio',
        artwork: [
          { src: `${import.meta.env.BASE_URL}pwa-192x192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${import.meta.env.BASE_URL}pwa-512x512.png`, sizes: '512x512', type: 'image/png' },
        ],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

      navigator.mediaSession.setActionHandler('play', () => {
        if (!isPlaying) togglePlayPause();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (isPlaying) togglePlayPause();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => stepTrack(-1, tracks));
      navigator.mediaSession.setActionHandler('nexttrack', () => stepTrack(1, tracks));
      navigator.mediaSession.setActionHandler('stop', () => dismissPlayer());
    } catch {
      // Ignore platforms with partial MediaSession support
    }
  }, [currentTrack, isPlaying, tracks, togglePlayPause, stepTrack, dismissPlayer]);

  // Keyboard accessibility: Spacebar = Play/Pause, Escape = exit Bedside or Fullscreen Player
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (blindModeOpen) {
          closeBlindMode();
          return;
        }
        if (playerDock === 'fullscreen') {
          minimizePlayer();
          return;
        }
      }
      if (e.code === 'Space' && !blindModeOpen && !activeLoadIn) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'button' || tag === 'a') {
          return;
        }
        e.preventDefault();
        togglePlayPause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [blindModeOpen, closeBlindMode, playerDock, minimizePlayer, togglePlayPause, activeLoadIn]);

  const breathingPhase = useMemo(() => {
    if (currentBreathing.id === 'off') {
      return { phase: 'Off', secondsLeft: 0, progress: 0 };
    }
    const total =
      currentBreathing.inhaleSec +
      currentBreathing.holdSec +
      currentBreathing.exhaleSec +
      currentBreathing.holdOutSec;
    const pos = breathTick % total;
    if (pos < currentBreathing.inhaleSec) {
      return {
        phase: 'Inhale',
        secondsLeft: currentBreathing.inhaleSec - pos,
        progress: (pos + 1) / currentBreathing.inhaleSec,
      };
    }
    const afterInhale = pos - currentBreathing.inhaleSec;
    if (afterInhale < currentBreathing.holdSec) {
      return {
        phase: 'Hold',
        secondsLeft: currentBreathing.holdSec - afterInhale,
        progress: 1,
      };
    }
    const afterHold = afterInhale - currentBreathing.holdSec;
    if (afterHold < currentBreathing.exhaleSec) {
      return {
        phase: 'Exhale',
        secondsLeft: currentBreathing.exhaleSec - afterHold,
        progress: 1 - (afterHold + 1) / currentBreathing.exhaleSec,
      };
    }
    const afterExhale = afterHold - currentBreathing.exhaleSec;
    return {
      phase: 'Rest',
      secondsLeft: currentBreathing.holdOutSec - afterExhale,
      progress: 0.15,
    };
  }, [currentBreathing, breathTick]);

  const activeMixerCount = useMemo(
    () => Object.values(mixerLevels).filter((v) => v > 0.01).length,
    [mixerLevels]
  );

  const tonightSummary = useMemo(() => {
    const target = currentTrack ?? tracks[0];
    const timerLabel =
      activeTimerMin === -2
        ? 'Track end'
        : activeTimerMin < 0
          ? 'Off'
          : `${activeTimerMin} min`;
    return {
      channelIndex: target?.channelIndex ?? '01',
      trackTitle: target?.title ?? 'Sub-Zero Brown Drift',
      recipeLabel: savedRitual.recipeLabel,
      timerLabel,
    };
  }, [currentTrack, tracks, savedRitual.recipeLabel, activeTimerMin]);

  return {
    currentTrack,
    isPlaying,
    isSpotifyActive,
    playerDock,
    elapsedSec,
    volume,
    warmthHz,
    effectiveWarmthHz,
    videoAudioOnly,
    activeTimerMin,
    remainingTimerSec: effectiveRemainingTimerSec,
    currentBreathing,
    breathingPhase,
    keyClickEnabled,
    limiterEnabled,
    acousticDescentEnabled,
    voiceCrossfadeEnabled,
    voiceCrossfadePct,
    openBedsideOnPlay,
    bedsideScreenMode,
    loadInStyle,
    hasYouTubePremium,
    activeLoadIn,
    bedsideSkipFade,
    audioError,
    isAudioReady,
    isBuffering,
    blindModeOpen,
    autoBlindEnabled,
    autoBlindIdleSec,
    tonightSummary,
    mixerLevels,
    activeMixerCount,
    liveRadioMeta,
    recipes: allRecipes,
    youtubePolicyPaused,
    youtubeSeekCommand,
    selectChannel,
    selectAndPlayTrack,
    sweepToTrack,
    startTonightRitual,
    completeLoadInAudioStart,
    completeLoadInDone,
    cancelLoadIn,
    togglePlayPause,
    handleYouTubeStateChange,
    handleYouTubeProgress,
    handleYouTubePolicyAutoPause,
    clearAudioError,
    retryAudioError,
    playFallbackOriginal,
    resaveErroredTrack,
    stepTrack,
    openExternalBookmark,
    openFullscreenPlayer,
    minimizePlayer,
    dismissPlayer,
    seekElapsed,
    handleVolumeChange,
    handleWarmthChange,
    setTimerMinutes,
    cycleDockTimer,
    extendTimer15Min,
    cycleBreathing,
    toggleVideoAudioOnly,
    toggleKeyClick,
    toggleLimiter,
    toggleAcousticDescent,
    toggleVoiceCrossfade,
    toggleOpenBedsideOnPlay,
    setBedsideScreenMode,
    setLoadInStyle,
    setHasYouTubePremium,
    toggleYouTubePremium,
    openYouTubeBedsideNow,
    openBlindMode,
    openBedsideForExternalApp,
    closeBlindMode,
    toggleAutoBlind,
    setMixerLevel,
    setMixerBlend,
    applyRecipe,
    saveRecipe,
    resetMixer,
  };
}
