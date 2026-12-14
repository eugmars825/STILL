import {
  fetchSpotifyDevices,
  getSpotifySession,
  getStoredSpotifyClientId,
  getValidSpotifyAccessToken,
  parseSpotifyUrl,
  spotifyApiGetPlaybackState,
  spotifyApiPause,
  spotifyApiPlay,
  spotifyApiResume,
  spotifyApiSeek,
  spotifyApiSetVolume,
  SpotifyApiError,
} from './spotifyApi';
import { isNativeAndroid } from './nativePlatform';

export type SpotifyEngineErrorCode =
  | 'SPOTIFY_AUTH_REQUIRED'
  | 'SPOTIFY_PREMIUM_REQUIRED'
  | 'SPOTIFY_NO_DEVICE'
  | 'SPOTIFY_ERROR';

export type SpotifyPlayState = 'buffering' | 'playing' | 'paused' | 'ended';

export interface SpotifyEngineCallbacks {
  readonly onReady?: (durationSec: number) => void;
  readonly onStateChange?: (state: SpotifyPlayState) => void;
  readonly onProgress?: (currentTimeSec: number, durationSec: number) => void;
  readonly onError?: (code: SpotifyEngineErrorCode) => void;
}

interface SpotifySdkPlayerState {
  paused: boolean;
  position: number;
  duration: number;
}

interface SpotifySdkPlayer {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  activateElement?: () => Promise<void>;
  resume: () => Promise<void>;
  pause: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  setVolume: (volume: number) => Promise<void>;
  getCurrentState: () => Promise<SpotifySdkPlayerState | null>;
  addListener: (event: string, cb: (payload: unknown) => void) => boolean;
}

interface SpotifyGlobal {
  Player: new (options: {
    name: string;
    getOAuthToken: (cb: (token: string) => void) => void;
    volume?: number;
  }) => SpotifySdkPlayer;
}

declare global {
  interface Window {
    Spotify?: SpotifyGlobal;
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

let sdkLoadPromise: Promise<SpotifyGlobal> | null = null;

function ensureSpotifySdk(): Promise<SpotifyGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No window'));
  }
  if (window.Spotify?.Player) {
    return Promise.resolve(window.Spotify);
  }
  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  sdkLoadPromise = new Promise<SpotifyGlobal>((resolve, reject) => {
    const prev = window.onSpotifyWebPlaybackSDKReady;
    window.onSpotifyWebPlaybackSDKReady = () => {
      prev?.();
      if (window.Spotify?.Player) {
        resolve(window.Spotify);
      } else {
        sdkLoadPromise = null;
        reject(new Error('Spotify SDK did not expose Player'));
      }
    };

    const existing = document.getElementById('still-spotify-sdk');
    if (!existing) {
      const script = document.createElement('script');
      script.id = 'still-spotify-sdk';
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.async = true;
      script.onerror = () => {
        sdkLoadPromise = null;
        reject(new Error('Failed to load Spotify Web Playback SDK'));
      };
      document.head.appendChild(script);
    }
  });

  return sdkLoadPromise;
}

class SpotifyEngine {
  private sdkPlayer: SpotifySdkPlayer | null = null;
  private sdkDeviceId: string | null = null;
  private connectDeviceId: string | null = null;
  private activeMode: 'sdk' | 'connect' = 'sdk';
  private active = false;
  private paused = true;
  private requestToken = 0;
  private volume = 0.68;
  private callbacks: SpotifyEngineCallbacks = {};
  private progressTimer: number | null = null;
  private lastPositionMs = 0;
  private lastDurationMs = 0;
  private lastApiVolumeSentAt = 0;
  private lastApiVolumeSentPct = -1;
  private pendingApiVolumeTimer: number | null = null;

  private clearProgressTimer(): void {
    if (this.progressTimer !== null) {
      window.clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  private mapApiError(err: unknown): SpotifyEngineErrorCode {
    if (err instanceof SpotifyApiError) {
      if (err.status === 401 || err.reason === 'AUTH_REQUIRED') {
        return 'SPOTIFY_AUTH_REQUIRED';
      }
      if (err.status === 403 || err.reason === 'PREMIUM_REQUIRED') {
        return 'SPOTIFY_PREMIUM_REQUIRED';
      }
      if (err.status === 404 || err.reason === 'NO_ACTIVE_DEVICE') {
        return 'SPOTIFY_NO_DEVICE';
      }
    }
    return 'SPOTIFY_ERROR';
  }

  private async ensureSdkDevice(initialVolume: number): Promise<string | null> {
    if (this.sdkPlayer && this.sdkDeviceId) {
      return this.sdkDeviceId;
    }

    const SpotifySdk = await ensureSpotifySdk();

    return new Promise<string | null>((resolve) => {
      let settled = false;
      const finish = (deviceId: string | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        resolve(deviceId);
      };

      const timeoutId = window.setTimeout(() => {
        finish(null);
      }, 4500);

      if (this.sdkPlayer) {
        try {
          this.sdkPlayer.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        this.sdkPlayer = null;
        this.sdkDeviceId = null;
      }

      const player = new SpotifySdk.Player({
        name: 'STILL Sleep Console',
        getOAuthToken: (cb) => {
          void getValidSpotifyAccessToken().then((tok) => {
            if (tok) cb(tok);
          });
        },
        volume: Math.max(0, Math.min(1, initialVolume)),
      });

      player.addListener('ready', (payload) => {
        const { device_id } = (payload as { device_id?: string }) ?? {};
        this.sdkDeviceId = device_id || null;
        finish(this.sdkDeviceId);
      });

      player.addListener('not_ready', () => {
        this.sdkDeviceId = null;
      });

      player.addListener('initialization_error', () => {
        // Common on restricted WebViews (EME/Widevine) — fall back to Spotify Connect
        this.sdkDeviceId = null;
        finish(null);
      });

      player.addListener('authentication_error', () => {
        this.sdkDeviceId = null;
        if (this.active) {
          this.callbacks.onError?.('SPOTIFY_AUTH_REQUIRED');
        }
        finish(null);
      });

      player.addListener('account_error', () => {
        this.sdkDeviceId = null;
        if (this.active) {
          this.callbacks.onError?.('SPOTIFY_PREMIUM_REQUIRED');
        }
        finish(null);
      });

      player.addListener('playback_error', () => {
        if (this.active && this.activeMode === 'sdk') {
          this.callbacks.onError?.('SPOTIFY_ERROR');
        }
      });

      player.addListener('player_state_changed', (payload) => {
        if (!this.active || this.activeMode !== 'sdk') return;
        const st = payload as SpotifySdkPlayerState | null;
        if (!st) return;

        const prevPos = this.lastPositionMs;
        const prevPlaying = !this.paused;
        this.lastPositionMs = Math.max(0, st.position || 0);
        this.lastDurationMs = Math.max(0, st.duration || 0);
        this.paused = Boolean(st.paused);

        const curSec = Math.floor(this.lastPositionMs / 1000);
        const durSec = Math.floor(this.lastDurationMs / 1000);
        if (durSec > 0) {
          this.callbacks.onReady?.(durSec);
        }
        this.callbacks.onProgress?.(curSec, durSec);

        if (!this.paused) {
          this.callbacks.onStateChange?.('playing');
          this.startProgressPoll();
        } else if (
          prevPlaying &&
          this.lastPositionMs === 0 &&
          prevPos > 1000 &&
          this.lastDurationMs > 0
        ) {
          this.clearProgressTimer();
          this.callbacks.onStateChange?.('ended');
        } else {
          this.clearProgressTimer();
          this.callbacks.onStateChange?.('paused');
        }
      });

      this.sdkPlayer = player;
      void player
        .connect()
        .then((ok) => {
          if (!ok) {
            finish(null);
          }
        })
        .catch(() => {
          finish(null);
        });
    });
  }

  private startProgressPoll(): void {
    this.clearProgressTimer();
    this.progressTimer = window.setInterval(() => {
      if (!this.active || this.paused) return;
      if (this.activeMode === 'sdk' && this.sdkPlayer) {
        void this.sdkPlayer
          .getCurrentState()
          .then((st) => {
            if (!st || !this.active) return;
            this.lastPositionMs = Math.max(0, st.position || 0);
            this.lastDurationMs = Math.max(0, st.duration || 0);
            this.callbacks.onProgress?.(
              Math.floor(this.lastPositionMs / 1000),
              Math.floor(this.lastDurationMs / 1000)
            );
          })
          .catch(() => {
            // Ignore SDK read error
          });
      } else if (this.activeMode === 'connect') {
        void spotifyApiGetPlaybackState()
          .then((snap) => {
            if (!snap || !this.active) return;
            this.lastPositionMs = Math.max(0, snap.progressMs);
            this.lastDurationMs = Math.max(0, snap.durationMs);
            const curSec = Math.floor(this.lastPositionMs / 1000);
            const durSec = Math.floor(this.lastDurationMs / 1000);
            if (durSec > 0) {
              this.callbacks.onReady?.(durSec);
            }
            this.callbacks.onProgress?.(curSec, durSec);
            if (!snap.isPlaying && !this.paused && snap.progressMs === 0) {
              this.paused = true;
              this.clearProgressTimer();
              this.callbacks.onStateChange?.('ended');
            }
          })
          .catch(() => {
            // Ignore transient polling failures
          });
      }
    }, 1500);
  }

  public primeFromUserGesture(): void {
    try {
      void this.sdkPlayer?.activateElement?.();
    } catch {
      // Ignore activateElement errors
    }
  }

  public async play(
    externalUrl: string,
    volume: number,
    callbacks: SpotifyEngineCallbacks
  ): Promise<void> {
    const token = (this.requestToken += 1);
    this.volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.68));
    this.callbacks = callbacks;
    this.active = true;
    this.paused = true;

    try {
      if (!getStoredSpotifyClientId()) {
        this.active = false;
        this.callbacks.onError?.('SPOTIFY_AUTH_REQUIRED');
        return;
      }

      const target = parseSpotifyUrl(externalUrl);
      if (!target) {
        this.active = false;
        this.callbacks.onError?.('SPOTIFY_ERROR');
        return;
      }

      const session = getSpotifySession();
      if (!session) {
        this.active = false;
        this.callbacks.onError?.('SPOTIFY_AUTH_REQUIRED');
        return;
      }
      if (session.profile.product && session.profile.product !== 'premium') {
        this.active = false;
        this.callbacks.onError?.('SPOTIFY_PREMIUM_REQUIRED');
        return;
      }

      const accessToken = await getValidSpotifyAccessToken();
      if (token !== this.requestToken || !this.active) return;
      if (!accessToken) {
        this.active = false;
        this.callbacks.onError?.('SPOTIFY_AUTH_REQUIRED');
        return;
      }

      this.callbacks.onStateChange?.('buffering');

      // Web Playback SDK (desktop/mobile browsers only; skip in Android WebView where EME/Widevine is restricted)
      if (!isNativeAndroid()) {
        try {
          const sdkDevice = await this.ensureSdkDevice(this.volume);
          if (token !== this.requestToken || !this.active) return;

          if (sdkDevice) {
            this.activeMode = 'sdk';
            await this.sdkPlayer?.activateElement?.().catch(() => {});
            await this.sdkPlayer?.setVolume(this.volume).catch(() => {});
            await spotifyApiPlay(target.uri, target.type, sdkDevice);
            if (token !== this.requestToken || !this.active) return;
            this.paused = false;
            this.callbacks.onReady?.(0);
            this.callbacks.onStateChange?.('playing');
            this.startProgressPoll();
            return;
          }
        } catch (err) {
          if (token !== this.requestToken || !this.active) return;
          const mapped = this.mapApiError(err);
          if (mapped === 'SPOTIFY_AUTH_REQUIRED' || mapped === 'SPOTIFY_PREMIUM_REQUIRED') {
            this.active = false;
            this.callbacks.onError?.(mapped);
            return;
          }
          // Fall through to Spotify Connect fallback if SDK playback transfer failed
        }
      }

      // Spotify Connect Web API (controls Spotify app on this phone or another active Connect device)
      const devices = await fetchSpotifyDevices();
      if (token !== this.requestToken || !this.active) return;

      const chosen =
        devices.find((d) => d.isActive && !d.isRestricted) ??
        devices.find((d) => !d.isRestricted);

      if (!chosen) {
        this.active = false;
        this.callbacks.onError?.('SPOTIFY_NO_DEVICE');
        return;
      }

      this.activeMode = 'connect';
      this.connectDeviceId = chosen.id;
      await spotifyApiPlay(target.uri, target.type, chosen.id);
      if (token !== this.requestToken || !this.active) return;

      void spotifyApiSetVolume(Math.round(this.volume * 100), chosen.id).catch(() => {});
      this.paused = false;
      this.callbacks.onReady?.(0);
      this.callbacks.onStateChange?.('playing');
      this.startProgressPoll();
    } catch (err) {
      if (token !== this.requestToken || !this.active) return;
      this.active = false;
      this.callbacks.onError?.(this.mapApiError(err));
    }
  }

  public async resume(): Promise<void> {
    if (!this.active) return;
    try {
      if (this.activeMode === 'sdk' && this.sdkPlayer) {
        await this.sdkPlayer.activateElement?.().catch(() => {});
        await this.sdkPlayer.resume();
      } else {
        await spotifyApiResume(this.connectDeviceId);
      }
      this.paused = false;
      this.callbacks.onStateChange?.('playing');
      this.startProgressPoll();
    } catch (err) {
      this.callbacks.onError?.(this.mapApiError(err));
    }
  }

  public async pause(): Promise<void> {
    if (!this.active) return;
    try {
      this.clearProgressTimer();
      this.paused = true;
      if (this.activeMode === 'sdk' && this.sdkPlayer) {
        await this.sdkPlayer.pause();
      } else {
        await spotifyApiPause(this.connectDeviceId);
      }
    } catch {
      // Ignore pause errors
    }
  }

  public stop(): void {
    try {
      this.requestToken += 1;
      this.active = false;
      this.paused = true;
      this.clearProgressTimer();
      if (this.pendingApiVolumeTimer !== null) {
        window.clearTimeout(this.pendingApiVolumeTimer);
        this.pendingApiVolumeTimer = null;
      }
      if (this.activeMode === 'sdk' && this.sdkPlayer) {
        void this.sdkPlayer.pause().catch(() => {});
      } else if (this.connectDeviceId) {
        void spotifyApiPause(this.connectDeviceId).catch(() => {});
      }
    } catch {
      // Ignore stop errors
    } finally {
      this.callbacks = {};
    }
  }

  public async seekTo(sec: number): Promise<void> {
    if (!this.active) return;
    const ms = Math.max(0, Math.floor(sec * 1000));
    try {
      if (this.activeMode === 'sdk' && this.sdkPlayer) {
        await this.sdkPlayer.seek(ms);
      } else {
        await spotifyApiSeek(ms, this.connectDeviceId);
      }
    } catch {
      // Ignore seek errors
    }
  }

  public setVolume(normalized: number): void {
    try {
      this.volume = Math.max(0, Math.min(1, Number.isFinite(normalized) ? normalized : 0.68));
      if (!this.active) return;

      if (this.activeMode === 'sdk' && this.sdkPlayer) {
        void this.sdkPlayer.setVolume(this.volume).catch(() => {});
        return;
      }

      const targetPct = Math.round(this.volume * 100);
      if (targetPct === this.lastApiVolumeSentPct) return;

      const elapsed = Date.now() - this.lastApiVolumeSentAt;
      if (elapsed >= 400) {
        this.lastApiVolumeSentAt = Date.now();
        this.lastApiVolumeSentPct = targetPct;
        void spotifyApiSetVolume(targetPct, this.connectDeviceId).catch(() => {});
        return;
      }

      if (this.pendingApiVolumeTimer === null) {
        this.pendingApiVolumeTimer = window.setTimeout(() => {
          this.pendingApiVolumeTimer = null;
          if (!this.active || this.activeMode !== 'connect') return;
          const pct = Math.round(this.volume * 100);
          if (pct === this.lastApiVolumeSentPct) return;
          this.lastApiVolumeSentAt = Date.now();
          this.lastApiVolumeSentPct = pct;
          void spotifyApiSetVolume(pct, this.connectDeviceId).catch(() => {});
        }, 420 - elapsed);
      }
    } catch {
      // Ignore Spotify volume sync errors
    }
  }

  public disconnect(): void {
    this.stop();
    if (this.sdkPlayer) {
      try {
        this.sdkPlayer.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.sdkPlayer = null;
    }
    this.sdkDeviceId = null;
    this.connectDeviceId = null;
  }
}

export const spotifyEngine = new SpotifyEngine();
