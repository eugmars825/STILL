import { getUserAudioBlob } from './userAudio';
import type { AudioErrorCode, MixerLevels, SleepTrack, SynthProfile } from '../types/sleep';
import { isRadioStreamTrack } from './bookmarks';
import {
  clearLayersKeepAlive,
  hasNativeRadioPlayer,
  hasNativeSystemVolumeSync,
  saveBlobToDeviceDownloads,
  setLayersAudibleHint,
  setNativeAudioPlayback,
  setNativeRadioTimer,
  setNativeRadioVolume,
  startNativeRadioStream,
  stopNativeRadioStream,
  subscribeNativeRadioMeta,
  subscribeNativeRadioState,
} from './nativePlatform';
import type { LiveRadioMeta } from './radioEngine';
import { getSpotifyPlaybackMode } from './spotifyApi';
import { spotifyEngine } from './spotifyEngine';

const CACHE_NAME = 'still-offline-vault-v2';

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-0.95, Math.min(0.95, samples[i]));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Generates a 10-second seamless PCM WAV loop with an equal-power 1.5s
 * cosine/sine head-tail crossfade and integer-cycle harmonic frequencies
 * so looping via HTML5 <audio loop> has zero audible seam or click.
 */
export function buildSeamlessWavBlob(profile: SynthProfile): Blob {
  const sampleRate = 22050;
  const loopSec = 10;
  const fadeSec = 1.5;
  const loopSamples = Math.floor(sampleRate * loopSec);
  const fadeSamples = Math.floor(sampleRate * fadeSec);
  const totalGen = loopSamples + fadeSamples;

  const raw = new Float32Array(totalGen);

  // Deterministic PRNG per profile so cached audio is consistent and smooth
  let seed = 1337;
  for (let i = 0; i < profile.length; i += 1) {
    seed = (seed * 31 + profile.charCodeAt(i)) >>> 0;
  }
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  let brown = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let lpState = 0;

  // One-pole low-pass warmth coefficient tailored to each profile
  const lpAlpha =
    profile === 'brown-noise'
      ? 0.08
      : profile === 'pink-rain'
        ? 0.24
        : profile === 'fireplace'
          ? 0.16
          : profile === 'night-train'
            ? 0.14
            : 0.19;

  // Quantize tonal frequencies to exact integer cycles over loopSec
  const qFreq = (hz: number) => Math.max(1, Math.round(hz * loopSec)) / loopSec;

  const deltaFreqs = [qFreq(108), qFreq(110), qFreq(162)];
  const padFreqs = [qFreq(146.83), qFreq(220), qFreq(293.66)];
  const broadcastCarrier = qFreq(128);
  const trainLfo = qFreq(1.1);

  for (let i = 0; i < totalGen; i += 1) {
    const t = i / sampleRate;
    const white = nextRand();

    brown = (brown + 0.025 * white) / 1.025;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.16;

    let sample = 0;
    if (profile === 'brown-noise') {
      sample = brown * 2.4;
    } else if (profile === 'pink-rain') {
      const swell = 0.88 + 0.12 * Math.sin(2 * Math.PI * qFreq(0.2) * t);
      sample = (pink * 1.15 + brown * 0.6) * swell;
    } else if (profile === 'fireplace') {
      const ember = Math.sin(2 * Math.PI * qFreq(82) * t) * 0.08;
      const crackle = Math.abs(white) > 0.996 ? white * 0.22 : 0;
      sample = brown * 1.65 + pink * 0.35 + ember + crackle;
    } else if (profile === 'broadcast-hum') {
      const carrier = Math.sin(2 * Math.PI * broadcastCarrier * t) * 0.07;
      const cadence = 0.72 + 0.28 * Math.sin(2 * Math.PI * qFreq(0.4) * t);
      sample = (brown * 1.1 + pink * 0.25) * cadence + carrier;
    } else if (profile === 'night-train') {
      const sway = 0.7 + 0.3 * Math.sin(2 * Math.PI * trainLfo * t);
      sample = (brown * 1.85 + pink * 0.22) * sway;
    } else if (profile === 'delta-drone') {
      const drone =
        Math.sin(2 * Math.PI * deltaFreqs[0] * t) * 0.18 +
        Math.sin(2 * Math.PI * deltaFreqs[1] * t) * 0.12 +
        Math.sin(2 * Math.PI * deltaFreqs[2] * t) * 0.06;
      sample = brown * 0.75 + drone;
    } else {
      // ambient-pad
      const breath = 0.78 + 0.22 * Math.sin(2 * Math.PI * qFreq(0.1) * t);
      const chord =
        (Math.sin(2 * Math.PI * padFreqs[0] * t) * 0.14 +
          Math.sin(2 * Math.PI * padFreqs[1] * t) * 0.09 +
          Math.sin(2 * Math.PI * padFreqs[2] * t) * 0.06) *
        breath;
      sample = brown * 0.65 + chord;
    }

    // Smooth low-pass warmth pass
    lpState += lpAlpha * (sample - lpState);
    raw[i] = lpState * 0.72;
  }

  // Equal-power cosine/sine crossfade of tail [loopSamples..totalGen] into head [0..fadeSamples]
  const out = new Float32Array(loopSamples);
  for (let i = 0; i < loopSamples; i += 1) {
    if (i < fadeSamples) {
      const u = i / fadeSamples;
      const headWeight = Math.sin(u * Math.PI * 0.5);
      const tailWeight = Math.cos(u * Math.PI * 0.5);
      out[i] = raw[i] * headWeight + raw[loopSamples + i] * tailWeight;
    } else {
      out[i] = raw[i];
    }
  }

  return encodeMonoWav(out, sampleRate);
}

class SleepAudioEngine {
  private ctx: AudioContext | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private limiterNode: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private mediaEl: HTMLAudioElement | null = null;
  private profileUrlCache = new Map<string, string>();
  private fadeInTimer: number | null = null;
  private fadeInFactor = 1;
  private timerDeadlineMs: number | null = null;
  private timerGentleFade = true;
  private timerExpireCb: (() => void) | null = null;
  private timerTickCb: ((remainingSec: number) => void) | null = null;
  private lastReportedRemaining = -1;
  private isPlayingStream = false;
  private activeBackend: 'native-audio' | 'spotify' | 'native-radio' | 'web-radio' = 'native-audio';
  private activeRequestId = 0;
  private activeRadioTrackId: string | undefined = undefined;
  private activeRadioExternalUrl: string | undefined = undefined;
  private currentRadioMeta: LiveRadioMeta | null = null;
  private nativeRadioSubscribed = false;
  private externalTimerInterval: number | null = null;
  private audioReady = false;
  private buffering = false;
  private radioMetaListeners = new Set<(meta: LiveRadioMeta | null) => void>();
  private playbackStateListeners = new Set<
    (state: { readonly audioReady: boolean; readonly buffering: boolean }) => void
  >();
  private mediaProgressListeners = new Set<
    (progress: { readonly currentTimeSec: number; readonly durationSec: number }) => void
  >();
  private trackEndedListener: (() => void) | null = null;
  private errorListener:
    | ((code: AudioErrorCode, trackId?: string, externalUrl?: string) => void)
    | null = null;

  private setPlaybackState(audioReady: boolean, buffering: boolean): void {
    if (this.audioReady === audioReady && this.buffering === buffering) return;
    this.audioReady = audioReady;
    this.buffering = buffering;
    const snapshot = { audioReady, buffering } as const;
    for (const listener of this.playbackStateListeners) {
      listener(snapshot);
    }
  }

  public getPlaybackState(): { readonly audioReady: boolean; readonly buffering: boolean } {
    return { audioReady: this.audioReady, buffering: this.buffering };
  }

  public subscribePlaybackState(
    listener: (state: { readonly audioReady: boolean; readonly buffering: boolean }) => void
  ): () => void {
    this.playbackStateListeners.add(listener);
    listener(this.getPlaybackState());
    return () => {
      this.playbackStateListeners.delete(listener);
    };
  }

  public setErrorListener(
    listener: ((code: AudioErrorCode, trackId?: string, externalUrl?: string) => void) | null
  ): void {
    this.errorListener = listener;
  }

  public setTrackEndedListener(listener: (() => void) | null): void {
    this.trackEndedListener = listener;
  }

  public subscribeMediaProgress(
    listener: (progress: { readonly currentTimeSec: number; readonly durationSec: number }) => void
  ): () => void {
    this.mediaProgressListeners.add(listener);
    return () => {
      this.mediaProgressListeners.delete(listener);
    };
  }

  public subscribeRadioMeta(listener: (meta: LiveRadioMeta | null) => void): () => void {
    this.radioMetaListeners.add(listener);
    listener(this.currentRadioMeta);
    return () => {
      this.radioMetaListeners.delete(listener);
    };
  }

  private emitRadioMeta(meta: LiveRadioMeta | null): void {
    if (
      this.currentRadioMeta?.title === meta?.title &&
      this.currentRadioMeta?.station === meta?.station
    ) {
      return;
    }
    this.currentRadioMeta = meta;
    for (const listener of this.radioMetaListeners) {
      listener(meta);
    }
  }

  private ensureNativeRadioListeners(): void {
    if (this.nativeRadioSubscribed || typeof window === 'undefined') return;
    this.nativeRadioSubscribed = true;

    subscribeNativeRadioState((state) => {
      if (this.activeBackend !== 'native-radio') return;
      if (state === 'playing') {
        this.setPlaybackState(true, false);
      } else if (state === 'buffering') {
        this.setPlaybackState(this.audioReady, true);
      } else if (state === 'error') {
        const trackId = this.activeRadioTrackId;
        const externalUrl = this.activeRadioExternalUrl;
        this.stopSoundscape();
        this.errorListener?.('RADIO_STREAM_ERROR', trackId, externalUrl);
      } else if (state === 'timer-ended') {
        const expire = this.timerExpireCb;
        this.timerDeadlineMs = null;
        this.lastReportedRemaining = -1;
        clearLayersKeepAlive();
        setLayersAudibleHint(false, false);
        this.silenceMixerBuses();
        this.stopSoundscape();
        expire?.();
      } else if (state === 'stopped-from-notification' || state === 'paused') {
        if (state === 'stopped-from-notification') {
          clearLayersKeepAlive();
          setLayersAudibleHint(false, false);
          this.silenceMixerBuses();
        }
        this.stopSoundscape();
        this.trackEndedListener?.();
      }
    });

    subscribeNativeRadioMeta((meta) => {
      if (this.activeBackend !== 'native-radio') return;
      this.emitRadioMeta(meta);
    });
  }

  private emitMediaProgress(currentTimeSec: number, durationSec: number): void {
    const snapshot = { currentTimeSec, durationSec } as const;
    for (const listener of this.mediaProgressListeners) {
      listener(snapshot);
    }
  }

  /**
   * Unlocks Web Audio & HTML5 <audio> synchronously inside a user gesture
   * so delayed playback (e.g. 0.6s–1.0s into the CD/cassette load-in) succeeds
   * without tripping Safari/Chrome autoplay restrictions.
   */
  public primeFromUserGesture(): void {
    this.ensureContext();
    spotifyEngine.primeFromUserGesture();
    const el = this.ensureMediaElement();
    if (!el || this.isPlayingStream) return;
    try {
      if (!el.src) {
        const silentWav = encodeMonoWav(new Float32Array(128), 22050);
        el.src = URL.createObjectURL(silentWav);
      }
      el.volume = 0;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        void p
          .then(() => {
            if (!this.isPlayingStream) {
              el.pause();
            }
          })
          .catch(() => {
            // Will surface TAP_TO_START if real startSoundscape is blocked
          });
      }
    } catch {
      // Ignore prime errors
    }
  }

  public resumeBlockedPlayback(): void {
    this.ensureContext();
    const el = this.mediaEl;
    if (!el || !this.isPlayingStream) return;
    this.applyEffectiveMediaVolume();
    void el.play().catch(() => {
      // Ignore secondary block
    });
  }

  private mixerNodes: AudioNode[] = [];
  // Android app: layers play natively (NativeLayerPlayer) so they survive a locked screen.
  private nativeLayersState: 'idle' | 'preparing' | 'ready' | 'failed' = 'idle';
  private lastLayerLevels: MixerLevels = { rain: 0, brown: 0, hearth: 0 };
  private crossfadeBedNodes: AudioNode[] = [];
  private crossfadeBedGain: GainNode | null = null;
  private mixerGains: Record<'rain' | 'brown' | 'hearth', GainNode | null> = {
    rain: null,
    brown: null,
    hearth: null,
  };
  private dawnNodes: AudioNode[] = [];
  private dawnTimer: number | null = null;
  private brownBuffer: AudioBuffer | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private keyClickEnabled = true;
  private limiterEnabled = true;
  private currentVolume = 0.68;
  private currentWarmthHz = 780;
  private voiceCrossfadeRatio = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private ensureMediaElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (this.mediaEl) return this.mediaEl;

    const el = new Audio();
    el.loop = true;
    el.preload = 'auto';
    el.setAttribute('playsinline', 'true');
    el.setAttribute('webkit-playsinline', 'true');

    // Fires reliably during iPhone/Android lock-screen <audio> playback
    el.addEventListener('timeupdate', () => {
      this.checkWallClockTimer();
      if (this.isPlayingStream && !el.paused && el.readyState >= 3) {
        this.setPlaybackState(true, false);
      }
    });

    el.addEventListener('playing', () => {
      if (this.isPlayingStream) {
        this.setPlaybackState(true, false);
      }
    });

    el.addEventListener('canplay', () => {
      if (this.isPlayingStream && !el.paused && el.readyState >= 3) {
        this.setPlaybackState(true, false);
      }
    });

    el.addEventListener('waiting', () => {
      if (this.isPlayingStream) {
        this.setPlaybackState(this.audioReady, true);
      }
    });

    el.addEventListener('stalled', () => {
      if (this.isPlayingStream) {
        this.setPlaybackState(this.audioReady, true);
      }
    });

    el.addEventListener('pause', () => {
      if (!this.isPlayingStream) {
        this.setPlaybackState(false, false);
      }
    });

    el.addEventListener('emptied', () => {
      if (!this.isPlayingStream) {
        this.setPlaybackState(false, false);
      }
    });

    el.addEventListener('error', () => {
      if (this.isPlayingStream && this.activeBackend === 'web-radio') {
        const trackId = this.activeRadioTrackId;
        const externalUrl = this.activeRadioExternalUrl;
        this.stopSoundscape();
        this.errorListener?.(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'STREAM_OFFLINE' : 'RADIO_STREAM_ERROR',
          trackId,
          externalUrl
        );
      }
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (this.isPlayingStream) {
          this.checkWallClockTimer();
        }
      });
    }

    this.mediaEl = el;
    return el;
  }

  private computeSoftwareUserGain(): number {
    // When Android hardware STREAM_MUSIC is synced, hardware handles volume scaling;
    // keep software gain at 1.0 (or 0.0 when muted) to avoid double-attenuation.
    if (hasNativeSystemVolumeSync()) {
      return this.currentVolume <= 0.001 ? 0 : 1;
    }
    return this.currentVolume;
  }

  private applyEffectiveMediaVolume(): void {
    const timerFadeFactor = this.computeTimerFadeFactor();
    const voiceFactor = Math.max(0.02, 1 - this.voiceCrossfadeRatio * 0.96);
    const limiterCeiling = this.limiterEnabled ? 0.72 : 0.92;
    const warmthScale = 0.72 + 0.28 * Math.max(0, Math.min(1, (this.currentWarmthHz - 240) / 2960));
    const userGain = this.computeSoftwareUserGain();

    if (this.activeBackend === 'spotify') {
      const spVol = Math.max(0, Math.min(1, userGain * this.fadeInFactor * timerFadeFactor));
      spotifyEngine.setVolume(spVol);
    }

    if (this.activeBackend === 'native-radio') {
      const radioVol = Math.max(
        0,
        Math.min(1, userGain * limiterCeiling * this.fadeInFactor * timerFadeFactor)
      );
      setNativeRadioVolume(radioVol);
      return;
    }

    const el = this.mediaEl;
    if (!el) return;

    const target =
      userGain *
      limiterCeiling *
      warmthScale *
      this.fadeInFactor *
      timerFadeFactor *
      voiceFactor;

    el.volume = Math.max(0, Math.min(1, target));
  }

  private computeTimerFadeFactor(): number {
    if (!this.timerDeadlineMs) return 1;
    const remainingSec = Math.max(0, (this.timerDeadlineMs - Date.now()) / 1000);
    // Slow 45-second fade-out before the timer ends (or 30s when gentle fade is off)
    const fadeWindowSec = this.timerGentleFade ? 45 : 30;
    if (remainingSec < fadeWindowSec) {
      return Math.max(0.01, Math.pow(remainingSec / fadeWindowSec, 1.35));
    }
    return 1;
  }

  private checkWallClockTimer(): void {
    if (!this.isPlayingStream || !this.timerDeadlineMs) return;

    const remainingMs = this.timerDeadlineMs - Date.now();
    const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));

    if (remainingSec !== this.lastReportedRemaining) {
      this.lastReportedRemaining = remainingSec;
      this.timerTickCb?.(remainingSec);
    }

    this.applyEffectiveMediaVolume();

    // Also scale Web Audio mixer bus gently during the final fade-out window
    if (this.ctx && this.masterGain) {
      const fade = this.computeTimerFadeFactor();
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.computeSoftwareUserGain() * 0.36 * fade),
        this.ctx.currentTime,
        0.2
      );
    }

    if (remainingMs <= 0) {
      const expire = this.timerExpireCb;
      this.timerDeadlineMs = null;
      this.lastReportedRemaining = -1;
      clearLayersKeepAlive();
      setLayersAudibleHint(false, false);
      this.silenceMixerBuses();
      this.stopSoundscape();
      expire?.();
    }
  }

  public setSleepTimerDeadline(
    deadlineMs: number | null,
    gentleFade: boolean,
    onExpire?: () => void,
    onTick?: (remainingSec: number) => void
  ): void {
    this.timerDeadlineMs = deadlineMs;
    this.timerGentleFade = gentleFade;
    this.timerExpireCb = onExpire ?? null;
    this.timerTickCb = onTick ?? null;
    this.lastReportedRemaining = -1;
    if (this.isPlayingStream) {
      this.applyEffectiveMediaVolume();
    }
    if (this.activeBackend === 'native-radio' && this.isPlayingStream) {
      const remainingSec = deadlineMs
        ? Math.max(1, Math.ceil((deadlineMs - Date.now()) / 1000))
        : 0;
      const fadeSec = gentleFade ? 45 : 30;
      setNativeRadioTimer(remainingSec, fadeSec);
    }
  }

  public invalidateTrackUrlCache(trackId?: string): void {
    if (trackId) {
      const key = `trk:${trackId}`;
      const existing = this.profileUrlCache.get(key);
      if (existing) {
        URL.revokeObjectURL(existing);
        this.profileUrlCache.delete(key);
      }
      return;
    }
    for (const [key, url] of this.profileUrlCache.entries()) {
      if (key.startsWith('trk:')) {
        URL.revokeObjectURL(url);
        this.profileUrlCache.delete(key);
      }
    }
  }

  private async resolveTrackAudioUrl(profile: SynthProfile, trackId?: string): Promise<string> {
    const cacheKey = trackId ? `trk:${trackId}` : `prof:${profile}`;
    const existing = this.profileUrlCache.get(cacheKey);
    if (existing) return existing;

    // The user's own imported audio file always wins
    if (trackId) {
      const userBlob = await getUserAudioBlob(trackId);
      if (userBlob) {
        const url = URL.createObjectURL(userBlob);
        this.profileUrlCache.set(cacheKey, url);
        return url;
      }
    }

    // Try real offline CacheStorage WAV first if track was saved
    if (trackId && typeof window !== 'undefined' && 'caches' in window) {
      try {
        const cache = await window.caches.open(CACHE_NAME);
        const match = await cache.match(`/offline-audio/${trackId}.wav`);
        if (match) {
          const blob = await match.blob();
          const url = URL.createObjectURL(blob);
          this.profileUrlCache.set(cacheKey, url);
          return url;
        }
      } catch {
        // Fall through to synthesis
      }
    }

    const profKey = `prof:${profile}`;
    const existingProf = this.profileUrlCache.get(profKey);
    if (existingProf) return existingProf;

    const wavBlob = buildSeamlessWavBlob(profile);
    const url = URL.createObjectURL(wavBlob);
    this.profileUrlCache.set(profKey, url);
    return url;
  }

  private ensureMasterBus(ctx: AudioContext): {
    filter: BiquadFilterNode;
    limiter: DynamicsCompressorNode;
    master: GainNode;
  } {
    if (this.filterNode && this.limiterNode && this.masterGain) {
      return {
        filter: this.filterNode,
        limiter: this.limiterNode,
        master: this.masterGain,
      };
    }

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(this.currentWarmthHz, now);
    filter.Q.value = 0.7;

    const limiter = ctx.createDynamicsCompressor();
    this.applyLimiterSettings(limiter, this.limiterEnabled, now);

    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.001, this.computeSoftwareUserGain() * 0.36), now);

    filter.connect(limiter);
    limiter.connect(master);
    master.connect(ctx.destination);

    this.filterNode = filter;
    this.limiterNode = limiter;
    this.masterGain = master;

    return { filter, limiter, master };
  }

  private applyLimiterSettings(
    limiter: DynamicsCompressorNode,
    enabled: boolean,
    now: number
  ): void {
    if (enabled) {
      limiter.threshold.setValueAtTime(-24, now);
      limiter.knee.setValueAtTime(12, now);
      limiter.ratio.setValueAtTime(12, now);
      limiter.attack.setValueAtTime(0.003, now);
      limiter.release.setValueAtTime(0.25, now);
    } else {
      limiter.threshold.setValueAtTime(0, now);
      limiter.knee.setValueAtTime(0, now);
      limiter.ratio.setValueAtTime(1, now);
      limiter.attack.setValueAtTime(0.003, now);
      limiter.release.setValueAtTime(0.1, now);
    }
  }

  public setKeyClickEnabled(enabled: boolean): void {
    this.keyClickEnabled = enabled;
  }

  public setLimiterEnabled(enabled: boolean): void {
    this.limiterEnabled = enabled;
    if (this.ctx && this.limiterNode) {
      this.applyLimiterSettings(this.limiterNode, enabled, this.ctx.currentTime);
    }
    this.applyEffectiveMediaVolume();
  }

  public playMechanicalClick(style: 'normal' | 'heavy' | 'toggle' = 'normal'): void {
    if (!this.keyClickEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Soft 30ms plastic MP3-player tick at ~-24 dB (0.06 linear)
    const now = ctx.currentTime;
    const dur = 0.03;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = style === 'toggle' ? 780 : style === 'heavy' ? 460 : 620;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + dur);

    const peak = style === 'heavy' ? 0.062 : 0.048;
    oscGain.gain.setValueAtTime(peak, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);

    const bufferSize = Math.floor(ctx.sampleRate * 0.016);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = style === 'toggle' ? 2100 : 1650;
    bp.Q.value = 2.0;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.035, now);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.016);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  public playAeroDayChime(): void {
    if (!this.keyClickEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Gentle 0.6s watery Frutiger Aero triad (Lightly first-open of the day only)
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0005, start);
      gain.gain.linearRampToValueAtTime(0.032, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  public playRadioTuneSweep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (this.keyClickEnabled) {
      const detentOsc = ctx.createOscillator();
      const detentGain = ctx.createGain();
      detentOsc.type = 'triangle';
      detentOsc.frequency.setValueAtTime(680, now);
      detentOsc.frequency.exponentialRampToValueAtTime(190, now + 0.014);
      detentGain.gain.setValueAtTime(0.05, now);
      detentGain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);
      detentOsc.connect(detentGain);
      detentGain.connect(ctx.destination);
      detentOsc.start(now);
      detentOsc.stop(now + 0.015);
    }

    const sweepSrc = ctx.createBufferSource();
    sweepSrc.buffer = this.getPinkBuffer(ctx);
    const sweepFilter = ctx.createBiquadFilter();
    sweepFilter.type = 'bandpass';
    sweepFilter.Q.value = 1.4;
    sweepFilter.frequency.setValueAtTime(1850, now);
    sweepFilter.frequency.exponentialRampToValueAtTime(460, now + 0.085);

    const sweepGain = ctx.createGain();
    sweepGain.gain.setValueAtTime(0.002, now);
    sweepGain.gain.linearRampToValueAtTime(0.055, now + 0.015);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    sweepSrc.connect(sweepFilter);
    sweepFilter.connect(sweepGain);
    sweepGain.connect(ctx.destination);
    sweepSrc.start(now);
    sweepSrc.stop(now + 0.09);
  }

  private getBrownBuffer(ctx: AudioContext): AudioBuffer {
    if (this.brownBuffer && this.brownBuffer.sampleRate === ctx.sampleRate) {
      return this.brownBuffer;
    }
    const seconds = 6;
    const length = ctx.sampleRate * seconds;
    const fadeLen = Math.floor(ctx.sampleRate * 0.8);
    const raw = new Float32Array(length + fadeLen);
    let lastOut = 0;
    for (let i = 0; i < raw.length; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      raw[i] = lastOut * 3.2;
    }
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      if (i < fadeLen) {
        const u = i / fadeLen;
        out[i] = raw[i] * Math.sin(u * Math.PI * 0.5) + raw[length + i] * Math.cos(u * Math.PI * 0.5);
      } else {
        out[i] = raw[i];
      }
    }
    this.brownBuffer = buffer;
    return buffer;
  }

  private getPinkBuffer(ctx: AudioContext): AudioBuffer {
    if (this.pinkBuffer && this.pinkBuffer.sampleRate === ctx.sampleRate) {
      return this.pinkBuffer;
    }
    const seconds = 6;
    const length = ctx.sampleRate * seconds;
    const fadeLen = Math.floor(ctx.sampleRate * 0.8);
    const raw = new Float32Array(length + fadeLen);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < raw.length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      raw[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
    }
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      if (i < fadeLen) {
        const u = i / fadeLen;
        out[i] = raw[i] * Math.sin(u * Math.PI * 0.5) + raw[length + i] * Math.cos(u * Math.PI * 0.5);
      } else {
        out[i] = raw[i];
      }
    }
    this.pinkBuffer = buffer;
    return buffer;
  }

  private startFadeInRamp(fadeInMs = 2500): void {
    if (this.fadeInTimer !== null) {
      window.clearInterval(this.fadeInTimer);
      this.fadeInTimer = null;
    }
    const safeFadeMs = Math.max(80, fadeInMs);
    this.fadeInFactor = 0.02;
    this.applyEffectiveMediaVolume();

    const startedAt = Date.now();
    this.fadeInTimer = window.setInterval(() => {
      if (!this.isPlayingStream) {
        if (this.fadeInTimer !== null) {
          window.clearInterval(this.fadeInTimer);
          this.fadeInTimer = null;
        }
        return;
      }
      const progress = Math.min(1, (Date.now() - startedAt) / safeFadeMs);
      this.fadeInFactor = 0.02 + 0.98 * (progress * progress * (3 - 2 * progress));
      this.applyEffectiveMediaVolume();
      if (progress >= 1 && this.fadeInTimer !== null) {
        window.clearInterval(this.fadeInTimer);
        this.fadeInTimer = null;
      }
    }, 60);
  }

  private startExternalTimerLoop(): void {
    if (this.externalTimerInterval !== null) {
      window.clearInterval(this.externalTimerInterval);
      this.externalTimerInterval = null;
    }
    this.externalTimerInterval = window.setInterval(() => {
      this.checkWallClockTimer();
    }, 1000);
  }

  public startTrack(
    track: SleepTrack,
    volume: number,
    warmthHz: number,
    fadeInMs = 2500
  ): void {
    this.stopSoundscape();
    this.currentVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.68));
    this.currentWarmthHz = Number.isFinite(warmthHz) ? warmthHz : 920;

    // Visible YouTube playback is owned by YouTubeVisiblePlayer inside Full Player —
    // never synthesize local audio or start background native service for YouTube.
    if (track.isCustomBookmark && track.source === 'youtube') {
      this.activeBackend = 'native-audio';
      this.silenceMixerBuses();
      this.setPlaybackState(false, false);
      return;
    }

    if (track.isCustomBookmark && track.source === 'spotify') {
      const modeInfo = getSpotifyPlaybackMode();
      if (!modeInfo.canControlInApp) {
        this.activeBackend = 'native-audio';
        this.isPlayingStream = false;
        this.setPlaybackState(false, false);
        this.errorListener?.('SPOTIFY_AUTH_REQUIRED', track.id, track.externalUrl);
        return;
      }

      const reqId = (this.activeRequestId += 1);
      this.activeBackend = 'spotify';
      // Spotify Developer Policy forbids overlapping Spotify audio with STILL's layers
      this.silenceMixerBuses();
      this.isPlayingStream = true;
      this.setPlaybackState(false, true);
      this.startFadeInRamp(fadeInMs);
      this.startExternalTimerLoop();

      void spotifyEngine
        .play(
          track.externalUrl,
          this.computeSoftwareUserGain() * this.fadeInFactor,
          {
            onReady: (durSec) => {
              if (reqId !== this.activeRequestId || !this.isPlayingStream) return;
              if (durSec > 0) {
                this.emitMediaProgress(0, durSec);
              }
            },
            onStateChange: (state) => {
              if (reqId !== this.activeRequestId || !this.isPlayingStream) return;
              if (state === 'playing') {
                setNativeAudioPlayback(true, track.title);
                this.setPlaybackState(true, false);
                this.applyEffectiveMediaVolume();
              } else if (state === 'buffering') {
                this.setPlaybackState(this.audioReady, true);
              } else if (state === 'ended') {
                this.stopSoundscape();
                this.trackEndedListener?.();
              }
            },
            onProgress: (curSec, durSec) => {
              if (reqId !== this.activeRequestId || !this.isPlayingStream) return;
              this.emitMediaProgress(curSec, durSec);
            },
            onError: (code) => {
              if (reqId !== this.activeRequestId) return;
              this.stopSoundscape();
              this.errorListener?.(code, track.id, track.externalUrl);
            },
          }
        )
        .catch(() => {
          if (reqId !== this.activeRequestId) return;
          this.stopSoundscape();
          this.errorListener?.('SPOTIFY_ERROR', track.id, track.externalUrl);
        });
      return;
    }

    if (isRadioStreamTrack(track)) {
      this.ensureNativeRadioListeners();
      this.activeRadioTrackId = track.id;
      this.activeRadioExternalUrl = track.externalUrl;
      this.emitRadioMeta(null);

      if (hasNativeRadioPlayer()) {
        this.activeBackend = 'native-radio';
        this.isPlayingStream = true;
        this.setPlaybackState(false, true);
        this.fadeInFactor = 0.02;
        const limiterCeiling = this.limiterEnabled ? 0.72 : 0.92;
        const initGain = Math.max(
          0,
          Math.min(1, this.computeSoftwareUserGain() * limiterCeiling * this.fadeInFactor)
        );
        const remainingSec = this.timerDeadlineMs
          ? Math.max(1, Math.ceil((this.timerDeadlineMs - Date.now()) / 1000))
          : 0;
        const fadeSec = this.timerGentleFade ? 45 : 30;
        const ok = startNativeRadioStream(
          track.externalUrl,
          track.title,
          initGain,
          remainingSec,
          fadeSec
        );
        if (!ok) {
          this.stopSoundscape();
          this.errorListener?.('RADIO_STREAM_ERROR', track.id, track.externalUrl);
          return;
        }
        this.startFadeInRamp(fadeInMs);
        this.startExternalTimerLoop();
        return;
      }

      // Web / PWA HTML5 streaming fallback
      const el = this.ensureMediaElement();
      if (!el) {
        this.errorListener?.('RADIO_STREAM_ERROR', track.id, track.externalUrl);
        return;
      }
      const reqId = (this.activeRequestId += 1);
      this.activeBackend = 'web-radio';
      this.isPlayingStream = true;
      this.setPlaybackState(false, true);
      setNativeAudioPlayback(true, track.title);
      this.fadeInFactor = 0.02;
      el.loop = false;
      el.volume = 0.005;
      el.src = track.externalUrl;
      void el
        .play()
        .then(() => {
          if (reqId !== this.activeRequestId || !this.isPlayingStream) return;
          if (!el.paused && el.readyState >= 3) {
            this.setPlaybackState(true, false);
          }
          this.applyEffectiveMediaVolume();
        })
        .catch((err: unknown) => {
          if (reqId !== this.activeRequestId || !this.isPlayingStream) return;
          const name =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name?: unknown }).name)
              : '';
          if (name === 'NotAllowedError') {
            this.errorListener?.('TAP_TO_START', track.id, track.externalUrl);
          } else {
            this.stopSoundscape();
            this.errorListener?.(
              typeof navigator !== 'undefined' && !navigator.onLine
                ? 'STREAM_OFFLINE'
                : 'RADIO_STREAM_ERROR',
              track.id,
              track.externalUrl
            );
          }
        });
      this.startFadeInRamp(fadeInMs);
      this.startExternalTimerLoop();
      return;
    }

    this.activeBackend = 'native-audio';
    this.startSoundscape(
      track.synthProfile,
      this.currentVolume,
      this.currentWarmthHz,
      track.id,
      track.title,
      fadeInMs
    );
  }

  public seekTo(sec: number): void {
    if (this.activeBackend === 'native-radio' || this.activeBackend === 'web-radio') {
      return;
    }
    const safeSec = Math.max(0, Math.floor(sec));
    if (this.activeBackend === 'spotify') {
      void spotifyEngine.seekTo(safeSec);
      return;
    }
    if (this.mediaEl && Number.isFinite(this.mediaEl.duration) && this.mediaEl.duration > 0) {
      this.mediaEl.currentTime = safeSec % this.mediaEl.duration;
    }
  }

  public startSoundscape(
    profile: SynthProfile,
    volume: number,
    warmthHz: number,
    trackId?: string,
    trackTitle?: string,
    fadeInMs = 2500
  ): void {
    this.activeBackend = 'native-audio';
    spotifyEngine.stop();
    if (this.externalTimerInterval !== null) {
      window.clearInterval(this.externalTimerInterval);
      this.externalTimerInterval = null;
    }

    this.currentVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.68));
    this.currentWarmthHz = Number.isFinite(warmthHz) ? warmthHz : 920;
    this.isPlayingStream = true;
    this.setPlaybackState(false, true);
    setNativeAudioPlayback(true, trackTitle ?? profile.replace(/-/g, ' '));

    const reqId = (this.activeRequestId += 1);
    const el = this.ensureMediaElement();
    if (!el) return;
    el.loop = true;

    if (this.fadeInTimer !== null) {
      window.clearInterval(this.fadeInTimer);
      this.fadeInTimer = null;
    }

    // Gentle 2.5-second starting volume ramp so playback never starts abruptly
    this.fadeInFactor = 0.02;
    el.volume = 0.005;

    void this.resolveTrackAudioUrl(profile, trackId).then((url) => {
      if (reqId !== this.activeRequestId || !this.isPlayingStream) return;
      if (el.src !== url) {
        el.src = url;
      }
      el.currentTime = 0;
      void el
        .play()
        .then(() => {
          if (reqId !== this.activeRequestId || !this.isPlayingStream) return;
          if (!el.paused && el.readyState >= 3) {
            this.setPlaybackState(true, false);
          }
        })
        .catch((err: unknown) => {
          const name =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name?: unknown }).name)
              : '';
          if (name === 'NotAllowedError') {
            this.errorListener?.('TAP_TO_START', trackId);
          } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
            this.errorListener?.('CANT_PLAY_OFFLINE', trackId);
          }
        });

      this.startFadeInRamp(fadeInMs);
    });
  }

  private ensureMixerGraph(ctx: AudioContext): void {
    if (this.mixerNodes.length > 0) return;
    const { filter } = this.ensureMasterBus(ctx);
    const now = ctx.currentTime;
    const created: AudioNode[] = [];

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.getPinkBuffer(ctx);
    rainSrc.loop = true;
    const rainBand = ctx.createBiquadFilter();
    rainBand.type = 'bandpass';
    rainBand.frequency.setValueAtTime(1100, now);
    rainBand.Q.value = 0.5;
    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0, now);
    rainSrc.connect(rainBand);
    rainBand.connect(rainGain);
    rainGain.connect(filter);
    rainSrc.start(now);
    this.mixerGains.rain = rainGain;
    created.push(rainSrc, rainBand, rainGain);

    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = this.getBrownBuffer(ctx);
    brownSrc.loop = true;
    const brownGain = ctx.createGain();
    brownGain.gain.setValueAtTime(0, now);
    brownSrc.connect(brownGain);
    brownGain.connect(filter);
    brownSrc.start(now);
    this.mixerGains.brown = brownGain;
    created.push(brownSrc, brownGain);

    const hearthSrc = ctx.createBufferSource();
    hearthSrc.buffer = this.getBrownBuffer(ctx);
    hearthSrc.loop = true;
    const hearthFilter = ctx.createBiquadFilter();
    hearthFilter.type = 'bandpass';
    hearthFilter.frequency.setValueAtTime(420, now);
    hearthFilter.Q.value = 1.2;
    const hearthGain = ctx.createGain();
    hearthGain.gain.setValueAtTime(0, now);
    const hearthOsc = ctx.createOscillator();
    hearthOsc.type = 'sine';
    hearthOsc.frequency.setValueAtTime(82.4, now);
    const hearthOscGain = ctx.createGain();
    hearthOscGain.gain.setValueAtTime(0.08, now);
    hearthSrc.connect(hearthFilter);
    hearthFilter.connect(hearthGain);
    hearthOsc.connect(hearthOscGain);
    hearthOscGain.connect(hearthGain);
    hearthGain.connect(filter);
    hearthSrc.start(now);
    hearthOsc.start(now);
    this.mixerGains.hearth = hearthGain;
    created.push(hearthSrc, hearthFilter, hearthOsc, hearthOscGain, hearthGain);

    this.mixerNodes = created;
  }

  private silenceMixerBuses(): void {
    this.voiceCrossfadeRatio = 0;
    if (this.nativeLayersState === 'ready') {
      try {
        window.StillAndroid?.layersStop?.();
      } catch {
        // Ignore native bridge errors
      }
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.mixerGains.rain?.gain.setTargetAtTime(0, now, 0.05);
    this.mixerGains.brown?.gain.setTargetAtTime(0, now, 0.05);
    this.mixerGains.hearth?.gain.setTargetAtTime(0, now, 0.05);
    this.crossfadeBedGain?.gain.setTargetAtTime(0, now, 0.05);
  }

  // ---- Native layers (Android app) ------------------------------------------------------
  // Web Audio in the WebView stops when the screen locks, so on Android the layers are rendered
  // once into seamless loops here and played by NativeLayerPlayer (gapless AudioTrack loops that
  // take no audio focus, so they also mix under the YouTube/Spotify apps).
  private useNativeLayers(): boolean {
    if (this.nativeLayersState === 'failed') return false;
    if (typeof window === 'undefined') return false;
    const b = window.StillAndroid;
    return Boolean(b && typeof b.layersSetLevels === 'function' && typeof b.layersPrepare === 'function');
  }

  private applyNativeLayerLevels(): void {
    if (this.nativeLayersState === 'idle') {
      void this.prepareNativeLayers();
      return; // levels are applied once the loops are ready
    }
    if (this.nativeLayersState !== 'ready') return;
    const l = this.lastLayerLevels;
    // Same loudness as the Web Audio mixer: layer gain x 0.36 master bus, undoing the
    // normalisation applied when each loop was rendered.
    const master = 0.36 * this.computeSoftwareUserGain();
    const n = this.layerNormGain;
    try {
      window.StillAndroid?.layersSetLevels?.(
        Math.min(1, (l.rain * 0.45 * master) / n.rain),
        Math.min(1, (l.brown * 0.55 * master) / n.brown),
        Math.min(1, (l.hearth * 0.48 * master) / n.hearth)
      );
    } catch {
      // Ignore native bridge errors
    }
  }

  private async prepareNativeLayers(): Promise<void> {
    if (this.nativeLayersState !== 'idle') return;
    this.nativeLayersState = 'preparing';
    try {
      const sampleRate = 22050;
      const ids: Array<'rain' | 'brown' | 'hearth'> = ['rain', 'brown', 'hearth'];
      for (const id of ids) {
        const pcm = await this.renderLayerLoop(id, sampleRate);
        const ok = window.StillAndroid?.layersPrepare?.(id, int16ToBase64(pcm), sampleRate);
        if (!ok) throw new Error(`layer ${id} not accepted`);
      }
      this.nativeLayersState = 'ready';
      // Native layers replace the Web Audio ones.
      if (this.ctx) {
        const now = this.ctx.currentTime;
        this.mixerGains.rain?.gain.setTargetAtTime(0, now, 0.05);
        this.mixerGains.brown?.gain.setTargetAtTime(0, now, 0.05);
        this.mixerGains.hearth?.gain.setTargetAtTime(0, now, 0.05);
      }
      this.applyNativeLayerLevels();
    } catch {
      this.nativeLayersState = 'failed';
      this.setMixerLayers(this.lastLayerLevels); // fall back to Web Audio
    }
  }

  /** Renders one seamless loop of a layer (steady-state second pass, so filters don't click). */
  private async renderLayerLoop(id: 'rain' | 'brown' | 'hearth', sampleRate: number): Promise<Int16Array> {
    const loopSec = 6; // matches getPinkBuffer / getBrownBuffer
    const loopFrames = loopSec * sampleRate;
    const ctx = new OfflineAudioContext(1, loopFrames * 2, sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = id === 'rain'
      ? this.getPinkBuffer(ctx as unknown as AudioContext)
      : this.getBrownBuffer(ctx as unknown as AudioContext);
    src.loop = true;
    let tail: AudioNode = src;
    if (id === 'rain') {
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      band.Q.value = 0.5;
      src.connect(band);
      tail = band;
    } else if (id === 'hearth') {
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 420;
      band.Q.value = 1.2;
      src.connect(band);
      const mix = ctx.createGain();
      band.connect(mix);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = Math.round(82.4 * loopSec) / loopSec; // whole cycles per loop: no seam
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.08;
      osc.connect(oscGain);
      oscGain.connect(mix);
      osc.start(0);
      tail = mix;
    }
    tail.connect(ctx.destination);
    src.start(0);
    const rendered = await ctx.startRendering();
    const data = rendered.getChannelData(0).subarray(loopFrames, loopFrames * 2);
    let peak = 0;
    for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i]));
    const norm = peak > 0 ? 0.9 / peak : 1;
    const out = new Int16Array(data.length);
    for (let i = 0; i < data.length; i += 1) {
      out[i] = Math.max(-32767, Math.min(32767, Math.round(data[i] * norm * 32767)));
    }
    this.layerNormGain[id] = norm;
    return out;
  }

  private layerNormGain: Record<'rain' | 'brown' | 'hearth', number> = { rain: 1, brown: 1, hearth: 1 };

  /** Slowly fades the rain/brown/hearth layers to silence (sleep timer for other apps). */
  public fadeOutLayers(seconds: number): void {
    if (this.nativeLayersState === 'ready') {
      try {
        window.StillAndroid?.layersFadeOut?.(Math.max(1, Math.round(Number.isFinite(seconds) ? seconds : 30)));
      } catch {
        // Ignore native bridge errors
      }
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = Math.max(0.5, Number.isFinite(seconds) ? seconds : 30);
    for (const g of [this.mixerGains.rain, this.mixerGains.brown, this.mixerGains.hearth]) {
      if (!g) continue;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + dur);
    }
  }

  /** Silences the layers immediately without forgetting the saved mix. */
  public silenceLayers(): void {
    this.silenceMixerBuses();
  }

  public setMixerLayers(levels: MixerLevels): void {
    if (this.activeBackend === 'spotify') {
      this.silenceMixerBuses();
      return;
    }
    this.lastLayerLevels = { ...levels };
    if (this.useNativeLayers()) {
      this.applyNativeLayerLevels();
      return;
    }
    const hasAnyLevel = levels.rain > 0 || levels.brown > 0 || levels.hearth > 0;
    if (!hasAnyLevel && this.mixerNodes.length === 0) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.ensureMixerGraph(ctx);
    const now = ctx.currentTime;
    this.mixerGains.rain?.gain.setTargetAtTime(levels.rain * 0.45, now, 0.12);
    this.mixerGains.brown?.gain.setTargetAtTime(levels.brown * 0.55, now, 0.12);
    this.mixerGains.hearth?.gain.setTargetAtTime(levels.hearth * 0.48, now, 0.12);
  }

  public updateVolume(volume: number): void {
    this.currentVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.68));
    this.applyEffectiveMediaVolume();
    if (this.nativeLayersState === 'ready') this.applyNativeLayerLevels();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(
      Math.max(0.0001, this.computeSoftwareUserGain() * 0.36 * this.computeTimerFadeFactor()),
      now,
      0.08
    );
  }

  public updateWarmth(warmthHz: number): void {
    this.currentWarmthHz = Number.isFinite(warmthHz) ? warmthHz : 920;
    this.applyEffectiveMediaVolume();
    if (!this.ctx || !this.filterNode) return;
    this.filterNode.frequency.setTargetAtTime(this.currentWarmthHz, this.ctx.currentTime, 0.08);
  }

  private ensureCrossfadeBed(ctx: AudioContext): void {
    if (this.crossfadeBedNodes.length > 0 && this.crossfadeBedGain) return;
    const { filter } = this.ensureMasterBus(ctx);
    const now = ctx.currentTime;

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0, now);

    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = this.getBrownBuffer(ctx);
    brownSrc.loop = true;
    const brownTrim = ctx.createGain();
    brownTrim.gain.setValueAtTime(0.42, now);

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.getPinkBuffer(ctx);
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(980, now);
    rainFilter.Q.value = 0.6;
    const rainTrim = ctx.createGain();
    rainTrim.gain.setValueAtTime(0.24, now);

    brownSrc.connect(brownTrim);
    brownTrim.connect(bedGain);
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainTrim);
    rainTrim.connect(bedGain);
    bedGain.connect(filter);

    brownSrc.start(now);
    rainSrc.start(now);

    this.crossfadeBedGain = bedGain;
    this.crossfadeBedNodes = [brownSrc, brownTrim, rainSrc, rainFilter, rainTrim, bedGain];
  }

  public setVoiceCrossfade(ratio: number, isPlaying: boolean): void {
    if (this.activeBackend === 'spotify') {
      this.silenceMixerBuses();
      this.applyEffectiveMediaVolume();
      return;
    }
    const r = Math.max(0, Math.min(1, ratio));
    this.voiceCrossfadeRatio = isPlaying ? r : 0;
    this.applyEffectiveMediaVolume();

    if (!isPlaying || r <= 0.005) {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        this.crossfadeBedGain?.gain.setTargetAtTime(0, now, 0.15);
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureCrossfadeBed(ctx);

    const now = ctx.currentTime;
    const manualMixerSum =
      (this.mixerGains.rain?.gain.value ?? 0) +
      (this.mixerGains.brown?.gain.value ?? 0) +
      (this.mixerGains.hearth?.gain.value ?? 0);
    const hasManualMixer = manualMixerSum > 0.05;
    this.crossfadeBedGain?.gain.setTargetAtTime(
      r * (hasManualMixer ? 0.16 : 0.38),
      now,
      0.25
    );
  }

  public stopSoundscape(): void {
    const wasWebRadio = this.activeBackend === 'web-radio';
    const wasNativeRadio = this.activeBackend === 'native-radio';
    this.isPlayingStream = false;
    this.activeRequestId += 1;
    this.voiceCrossfadeRatio = 0;
    this.activeRadioTrackId = undefined;
    this.activeRadioExternalUrl = undefined;
    this.emitRadioMeta(null);
    this.setPlaybackState(false, false);
    if (wasNativeRadio) {
      stopNativeRadioStream();
    }
    setNativeAudioPlayback(false);

    if (this.fadeInTimer !== null) {
      window.clearInterval(this.fadeInTimer);
      this.fadeInTimer = null;
    }

    if (this.externalTimerInterval !== null) {
      window.clearInterval(this.externalTimerInterval);
      this.externalTimerInterval = null;
    }

    if (this.mediaEl) {
      this.mediaEl.pause();
      if (wasWebRadio) {
        this.mediaEl.removeAttribute('src');
        this.mediaEl.load();
      }
      this.mediaEl.loop = true;
    }

    spotifyEngine.stop();
    this.activeBackend = 'native-audio';

    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.crossfadeBedGain?.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  public startDawnTone(durationSec: number, onProgress?: (pct: number) => void): void {
    this.stopDawnTone();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dawnFilter = ctx.createBiquadFilter();
    dawnFilter.type = 'lowpass';
    dawnFilter.frequency.setValueAtTime(240, now);
    dawnFilter.frequency.exponentialRampToValueAtTime(2200, now + durationSec);

    const dawnGain = ctx.createGain();
    dawnGain.gain.setValueAtTime(0.001, now);
    dawnGain.gain.linearRampToValueAtTime(0.22, now + durationSec);

    dawnFilter.connect(dawnGain);
    dawnGain.connect(ctx.destination);

    const chord = [220, 277.18, 329.63, 440];
    const nodes: AudioNode[] = [dawnFilter, dawnGain];

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.25 / chord.length, now);
      osc.connect(g);
      g.connect(dawnFilter);
      osc.start(now);
      nodes.push(osc, g);
    });

    this.dawnNodes = nodes;

    const startedAt = Date.now();
    const totalMs = durationSec * 1000;
    this.dawnTimer = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
      onProgress?.(pct);
      if (pct >= 100) {
        this.stopDawnTone();
      }
    }, 200);
  }

  public stopDawnTone(): void {
    if (this.dawnTimer !== null) {
      window.clearInterval(this.dawnTimer);
      this.dawnTimer = null;
    }
    for (const node of this.dawnNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped dawn nodes
      }
    }
    this.dawnNodes = [];
  }
}

export const sleepAudioEngine = new SleepAudioEngine();

export async function cacheOfflineAudio(
  track: SleepTrack
): Promise<'ok' | 'quota-exceeded' | 'error'> {
  if (typeof window === 'undefined' || !('caches' in window)) return 'ok';
  try {
    const blob = buildSeamlessWavBlob(track.synthProfile);
    const cache = await window.caches.open(CACHE_NAME);
    const response = new Response(blob, {
      headers: {
        'Content-Type': 'audio/wav',
        'X-Track-Id': track.id,
        'X-Track-Title': encodeURIComponent(track.title),
      },
    });
    await cache.put(`/offline-audio/${track.id}.wav`, response);
    return 'ok';
  } catch (err: unknown) {
    const name =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name?: unknown }).name)
        : '';
    if (name === 'QuotaExceededError') {
      return 'quota-exceeded';
    }
    return 'error';
  }
}

export async function ensureCachedOfflineAudio(track: SleepTrack): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    const existing = await cache.match(`/offline-audio/${track.id}.wav`);
    if (!existing) {
      await cacheOfflineAudio(track);
    }
  } catch {
    // Graceful no-op
  }
}

export async function removeOfflineAudio(trackId: string): Promise<void> {
  sleepAudioEngine.invalidateTrackUrlCache(trackId);
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    await cache.delete(`/offline-audio/${trackId}.wav`);
  } catch {
    // Graceful no-op
  }
}

export async function clearOfflineAudioCache(): Promise<void> {
  sleepAudioEngine.invalidateTrackUrlCache();
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    await window.caches.delete(CACHE_NAME);
  } catch {
    // Graceful no-op
  }
}

export async function exportTrackWavDownload(
  track: SleepTrack
): Promise<'saved-native' | 'saved-web' | 'error'> {
  let wavBlob: Blob | null = null;
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(CACHE_NAME);
      const match = await cache.match(`/offline-audio/${track.id}.wav`);
      if (match) {
        wavBlob = await match.blob();
      }
    } catch {
      // Fall through to on-device synthesis
    }
  }
  if (!wavBlob) {
    wavBlob = buildSeamlessWavBlob(track.synthProfile);
  }
  const slug = track.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const fileName = `STILL-CH${track.channelIndex}-${slug || track.id}.wav`;
  return saveBlobToDeviceDownloads(wavBlob, fileName, 'audio/wav');
}

function int16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}
