import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

export interface StillAndroidBridge {
  startExternalSleepTimer?: (minutes: number, fadeSeconds: number, label: string) => boolean;
  cancelExternalSleepTimer?: () => void;
  getExternalSleepTimerRemainingSec?: () => number;
  setKeepScreenOn?: (keepOn: boolean) => void;
  setAudioPlaybackActive?: (playing: boolean, title: string) => void;
  saveBase64ToDownloads?: (base64Data: string, fileName: string, mimeType: string) => boolean;
  getSystemVolume?: () => number;
  setSystemVolume?: (normalized: number) => boolean;
  isExternalMediaActive?: () => boolean;
  openExternalUrl?: (url: string) => void;
  layersPrepare?: (id: string, pcm16Base64: string, sampleRate: number) => boolean;
  layersIsPrepared?: (id: string) => boolean;
  layersSetLevels?: (rain: number, brown: number, hearth: number) => void;
  layersFadeOut?: (seconds: number) => void;
  layersStop?: () => void;
  isRadioSupported?: () => boolean;
  radioPlay?: (
    url: string,
    title: string,
    gain: number,
    timerRemainingSec: number,
    fadeSec: number
  ) => boolean;
  radioSetVolume?: (gain: number) => void;
  radioSetTimer?: (remainingSec: number, fadeSec: number) => void;
  radioStop?: () => void;
}

declare global {
  interface Window {
    StillAndroid?: StillAndroidBridge;
  }
}

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isCapacitorAppPluginAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('App');
  } catch {
    return false;
  }
}

export function hasNativeSystemVolumeSync(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = window.StillAndroid;
  return Boolean(
    bridge &&
      typeof bridge.getSystemVolume === 'function' &&
      typeof bridge.setSystemVolume === 'function'
  );
}

export function getNativeSystemVolume(): number | null {
  if (!hasNativeSystemVolumeSync()) return null;
  try {
    const val = window.StillAndroid?.getSystemVolume?.();
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      return Math.max(0, Math.min(1, val));
    }
  } catch {
    // Ignore bridge read errors
  }
  return null;
}

export function setNativeSystemVolume(normalized: number): boolean {
  if (!hasNativeSystemVolumeSync()) return false;
  try {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(normalized) ? normalized : 0.68));
    return Boolean(window.StillAndroid?.setSystemVolume?.(clamped));
  } catch {
    return false;
  }
}

// ---- Volume display scale ----
// Samsung One UI shows media volume as 0–150 ("fine volume"). When the Android app reports that
// scale, STILL shows the same numbers so the app and the phone's panel read identically.
// Everywhere else (web, other phones) STILL shows 0–100. Slider positions are unaffected.
const VOLUME_SCALE_KEY = 'still-volume-scale-v1';
let volumeDisplayMax = 100;
try {
  const saved = typeof window !== 'undefined' ? Number(window.localStorage.getItem(VOLUME_SCALE_KEY)) : NaN;
  if (saved === 150 && isNativeAndroid()) volumeDisplayMax = 150;
} catch {
  // Ignore storage errors
}

export function formatVolumeForDisplay(volume: number): number {
  const v = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.68;
  return Math.round(v * volumeDisplayMax);
}

function updateVolumeDisplayScale(detail: { readonly fine?: boolean; readonly max?: number } | null | undefined): void {
  if (!detail) return;
  const next = detail.fine === true && typeof detail.max === 'number' && detail.max > 100 ? detail.max : detail.fine === false ? 100 : volumeDisplayMax;
  if (next === volumeDisplayMax) return;
  volumeDisplayMax = next;
  try {
    window.localStorage.setItem(VOLUME_SCALE_KEY, String(next));
  } catch {
    // Ignore storage errors
  }
}

export function subscribeNativeSystemVolume(
  listener: (volume: number) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<{ readonly volume?: number; readonly fine?: boolean; readonly max?: number } | null>;
    updateVolumeDisplayScale(custom?.detail);
    const vol = custom?.detail?.volume;
    if (typeof vol === 'number' && Number.isFinite(vol) && vol >= 0) {
      listener(Math.max(0, Math.min(1, vol)));
    }
  };
  window.addEventListener('still-native-volume-change', handler as EventListener);
  return () => {
    window.removeEventListener('still-native-volume-change', handler as EventListener);
  };
}

// ---- Layers under other apps ----
// STILL's rain/brown/hearth layers are Web Audio, which doesn't take Android audio focus, so they can
// keep playing quietly underneath the YouTube or Spotify app. When the user hands off to one of those
// apps with layers on, STILL starts its media foreground service so Android doesn't freeze it.
// The service is started via the bridge directly (not setNativeAudioPlayback), so the other-app
// timer is NOT cancelled.
let layersAudible = false;
let layersKeepAliveActive = false;
// True while STILL's own track has started the media foreground service (setNativeAudioPlayback).
let nativeTrackServiceActive = false;
export const LAYERS_EVENT = 'still-layers-audible-change';
/** Label used when the native timer only has STILL's own layers to stop. */
export const STILL_LAYERS_LABEL = 'STILL layers';

export function setLayersAudibleHint(audible: boolean, _stillTrackPlaying: boolean): void {
  // A YouTube video in the full player counts as "playing" but has no service, so go by the
  // service itself rather than the caller's playing flag.
  const stillTrackPlaying = nativeTrackServiceActive;
  const changed = audible !== layersAudible;
  layersAudible = audible;
  // Layers alone (no STILL track) still need the media foreground service, or Android freezes
  // the app a few seconds after the screen locks and the rain stops. The service takes no audio
  // focus, so YouTube/Spotify keep playing alongside. While a STILL track plays, the engine's
  // own service call already covers it.
  if (isNativeAndroid()) {
    if (audible && !stillTrackPlaying && !layersKeepAliveActive) {
      try {
        window.StillAndroid?.setAudioPlaybackActive?.(true, 'Sleep layers playing');
        layersKeepAliveActive = true;
      } catch {
        // Ignore native bridge errors
      }
      // Layers now play natively and outlive a frozen web app, so the sleep timer must run
      // natively too, or rain would play all night. Reuses the other-app timer service.
      if (externalTimerMinutes > 0 && getExternalSleepTimerRemainingSec() === null) {
        startExternalSleepTimer(externalTimerMinutes, STILL_LAYERS_LABEL);
      }
    } else if (layersKeepAliveActive && (!audible || stillTrackPlaying)) {
      // Track took over (its service is running) or layers went silent.
      layersKeepAliveActive = false;
      if (!audible && !stillTrackPlaying) {
        try {
          window.StillAndroid?.setAudioPlaybackActive?.(false, '');
        } catch {
          // Ignore native bridge errors
        }
      }
    }
  }
  if (changed) {
    try {
      window.dispatchEvent(new CustomEvent(LAYERS_EVENT));
    } catch {
      // Ignore
    }
  }
}

export function areLayersAudible(): boolean {
  return layersAudible;
}

/** Called when the other-app timer ends: the native side has already stopped the service. */
export function clearLayersKeepAlive(): void {
  layersKeepAliveActive = false;
}

// "Go dim after starting": opening YouTube/Spotify from STILL marks a hand-off; when the user
// comes back to STILL, the app opens the dim bedside screen instead of the full UI.
const HANDOFF_KEY = 'still-external-handoff-v1';

export function consumeExternalHandoff(): string | null {
  try {
    const label = window.sessionStorage.getItem(HANDOFF_KEY);
    if (label) window.sessionStorage.removeItem(HANDOFF_KEY);
    return label;
  } catch {
    return null;
  }
}

export function openExternalLink(url: string): void {
  {
    const label = externalAppLabelForUrl(url);
    if (label) {
      try {
        window.sessionStorage.setItem(HANDOFF_KEY, label);
      } catch {
        // Ignore storage errors
      }
    }
    if (label && externalTimerMinutes > 0) startExternalSleepTimer(externalTimerMinutes, label);
    if (label && layersAudible && isNativeAndroid()) {
      try {
        window.StillAndroid?.setAudioPlaybackActive?.(true, `Sleep layers under ${label}`);
        layersKeepAliveActive = true;
      } catch {
        // Ignore native bridge errors
      }
    }
  }
  if (typeof window === 'undefined') return;
  const trimmed = url.trim();
  if (!trimmed) return;
  try {
    if (typeof window.StillAndroid?.openExternalUrl === 'function') {
      window.StillAndroid.openExternalUrl(trimmed);
      return;
    }
  } catch {
    // Fall back to standard window.open / location navigation
  }
  if (isNativeApp()) {
    window.location.href = trimmed;
  } else {
    window.open(trimmed, '_blank', 'noopener,noreferrer');
  }
}

export function setNativeKeepScreenOn(keepOn: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.StillAndroid?.setKeepScreenOn?.(keepOn);
  } catch {
    // Ignore native bridge errors
  }
}

export function setNativeAudioPlayback(playing: boolean, title = 'STILL Sleep Audio'): void {
  // STILL is playing its own audio again: the other-app timer must not pause it later.
  if (playing) {
    cancelExternalSleepTimer();
    layersKeepAliveActive = false;
  }
  nativeTrackServiceActive = playing;
  if (typeof window === 'undefined') return;
  try {
    window.StillAndroid?.setAudioPlaybackActive?.(playing, title);
  } catch {
    // Ignore native bridge errors
  }
  // The track stopped but layers are still on: keep the service for the layers.
  if (!playing && layersAudible) setLayersAudibleHint(true, false);
}

export function syncSystemBarsTheme(isDark: boolean): void {
  if (!isNativeApp()) return;
  try {
    void SystemBars.setStyle({
      style: isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
    }).catch(() => {
      // Ignore unsupported system bar calls
    });
  } catch {
    // Ignore unsupported system bar calls
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode file data'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export async function saveBlobToDeviceDownloads(
  blob: Blob,
  fileName: string,
  mimeType: string
): Promise<'saved-native' | 'saved-web' | 'error'> {
  if (typeof window === 'undefined') return 'error';

  const nativeSaver = window.StillAndroid?.saveBase64ToDownloads;
  if (typeof nativeSaver === 'function') {
    try {
      const dataUrl = await blobToDataUrl(blob);
      const ok = nativeSaver(dataUrl, fileName, mimeType);
      return ok ? 'saved-native' : 'error';
    } catch {
      return 'error';
    }
  }

  try {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 2000);
    return 'saved-web';
  } catch {
    return 'error';
  }
}


// ---- Sleep timer for other apps (YouTube / Spotify apps) ----------------------------
// The WebView's timers are suspended while STILL is in the background, so when the user
// hands playback to another app the countdown runs natively (ExternalSleepTimerService):
// it fades media volume, pauses the other app via a standard audio-focus request, and
// restores the volume. Minutes follow the sleep timer chosen in STILL (OFF/END = none).
let externalTimerMinutes = 0;
const EXTERNAL_FADE_SECONDS = 30;

export function setExternalTimerPreference(minutes: number): void {
  externalTimerMinutes = Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : 0;
}

export function externalAppLabelForUrl(url: string): string | null {
  const u = url.trim().toLowerCase();
  if (/^(https?:\/\/)?([a-z0-9-]+\.)*(youtube\.com|youtu\.be)(\/|$)/.test(u) || u.startsWith('vnd.youtube:')) return 'YouTube';
  if (/^(https?:\/\/)?([a-z0-9-]+\.)*spotify\.com(\/|$)/.test(u) || u.startsWith('spotify:')) return 'Spotify';
  return null;
}

// Which app the running other-app timer controls, so the dock can say "Timer controls: YouTube app".
// Kept in localStorage because Android may recreate the WebView while the native timer keeps running.
const EXTERNAL_TIMER_LABEL_KEY = 'still-external-timer-label-v1';
export const EXTERNAL_TIMER_EVENT = 'still-external-timer-change';

function setExternalTimerLabel(label: string | null): void {
  try {
    if (label) window.localStorage.setItem(EXTERNAL_TIMER_LABEL_KEY, label);
    else window.localStorage.removeItem(EXTERNAL_TIMER_LABEL_KEY);
  } catch {
    // Ignore storage errors
  }
  try {
    window.dispatchEvent(new CustomEvent(EXTERNAL_TIMER_EVENT));
  } catch {
    // Ignore
  }
}

export function getExternalTimerLabel(): string | null {
  try {
    return window.localStorage.getItem(EXTERNAL_TIMER_LABEL_KEY);
  } catch {
    return null;
  }
}

export function getExternalTimerPreference(): number {
  return externalTimerMinutes;
}

export function startExternalSleepTimer(minutes: number, label: string): boolean {
  if (!isNativeAndroid() || minutes <= 0) return false;
  try {
    const ok = Boolean(window.StillAndroid?.startExternalSleepTimer?.(Math.round(minutes), EXTERNAL_FADE_SECONDS, label));
    if (ok) setExternalTimerLabel(label);
    return ok;
  } catch {
    return false;
  }
}

export function cancelExternalSleepTimer(): void {
  try {
    window.StillAndroid?.cancelExternalSleepTimer?.();
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined' && getExternalTimerLabel() !== null) setExternalTimerLabel(null);
}

export function getExternalSleepTimerRemainingSec(): number | null {
  try {
    const v = window.StillAndroid?.getExternalSleepTimerRemainingSec?.();
    return typeof v === 'number' && v >= 0 ? v : null;
  } catch {
    return null;
  }
}

// ---- Native 24/7 radio player (FastCast4U / Icecast / Shoutcast) ----
export type NativeRadioState =
  | 'buffering'
  | 'playing'
  | 'paused'
  | 'timer-ended'
  | 'stopped-from-notification'
  | 'error';

export function hasNativeRadioPlayer(): boolean {
  if (typeof window === 'undefined' || !isNativeAndroid()) return false;
  const bridge = window.StillAndroid;
  if (!bridge || typeof bridge.radioPlay !== 'function' || typeof bridge.radioStop !== 'function') {
    return false;
  }
  try {
    return typeof bridge.isRadioSupported === 'function' ? Boolean(bridge.isRadioSupported()) : true;
  } catch {
    return false;
  }
}

export function startNativeRadioStream(
  url: string,
  title: string,
  gain: number,
  timerRemainingSec: number,
  fadeSec: number
): boolean {
  if (!hasNativeRadioPlayer()) return false;
  try {
    return Boolean(
      window.StillAndroid?.radioPlay?.(
        url,
        title,
        Math.max(0, Math.min(1, Number.isFinite(gain) ? gain : 0.68)),
        Math.max(0, Math.floor(timerRemainingSec)),
        Math.max(0, Math.min(120, Math.floor(fadeSec)))
      )
    );
  } catch {
    return false;
  }
}

export function setNativeRadioVolume(gain: number): void {
  if (!hasNativeRadioPlayer()) return;
  try {
    window.StillAndroid?.radioSetVolume?.(Math.max(0, Math.min(1, Number.isFinite(gain) ? gain : 0.68)));
  } catch {
    // Ignore native bridge errors
  }
}

export function setNativeRadioTimer(remainingSec: number, fadeSec: number): void {
  if (!hasNativeRadioPlayer()) return;
  try {
    window.StillAndroid?.radioSetTimer?.(
      Math.max(0, Math.floor(remainingSec)),
      Math.max(0, Math.min(120, Math.floor(fadeSec)))
    );
  } catch {
    // Ignore native bridge errors
  }
}

export function stopNativeRadioStream(): void {
  if (!hasNativeRadioPlayer()) return;
  try {
    window.StillAndroid?.radioStop?.();
  } catch {
    // Ignore native bridge errors
  }
}

export function subscribeNativeRadioState(
  listener: (state: NativeRadioState, detail?: string) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<{ readonly state?: NativeRadioState; readonly detail?: string } | null>;
    const state = custom?.detail?.state;
    if (state) {
      listener(state, custom?.detail?.detail);
    }
  };
  window.addEventListener('still-native-radio-state', handler as EventListener);
  return () => {
    window.removeEventListener('still-native-radio-state', handler as EventListener);
  };
}

export function subscribeNativeRadioMeta(
  listener: (meta: { readonly title: string; readonly station?: string }) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<{ readonly title?: string; readonly station?: string } | null>;
    const title = custom?.detail?.title?.trim();
    if (title) {
      listener({ title, station: custom?.detail?.station?.trim() || undefined });
    }
  };
  window.addEventListener('still-native-radio-meta', handler as EventListener);
  return () => {
    window.removeEventListener('still-native-radio-meta', handler as EventListener);
  };
}

export function checkNativeExternalMediaActive(): boolean | null {
  if (typeof window === 'undefined' || !isNativeAndroid()) return null;
  const fn = window.StillAndroid?.isExternalMediaActive;
  if (typeof fn !== 'function') return null;
  try {
    return Boolean(fn());
  } catch {
    return null;
  }
}

export function subscribeNativeStopRequested(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => {
    nativeTrackServiceActive = false;
    layersKeepAliveActive = false;
    listener();
  };
  window.addEventListener('still-native-stop-requested', handler as EventListener);
  return () => {
    window.removeEventListener('still-native-stop-requested', handler as EventListener);
  };
}
