/**
 * "Your audio": audio files the user imports from their own device.
 * Stored in their own CacheStorage bucket (separate from the Saved/offline vault)
 * so "Clear saved" never deletes them. Played by sleepAudioEngine like any other channel.
 */
export const USER_AUDIO_CACHE = 'still-my-audio-v1';
export const MAX_USER_AUDIO_MB = 300;

const ACCEPTED_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|mp4)$/i;

export function userAudioKey(trackId: string): string {
  return `/my-audio/${trackId}`;
}

export function isSupportedAudioFile(file: File): boolean {
  if (file.type && file.type.startsWith('audio/')) return true;
  return ACCEPTED_EXT.test(file.name);
}

/** "01 - Heavy_rain-on.tent (final).mp3" → "Heavy rain on tent" */
export function titleFromFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, '');
  const cleaned = base
    .replace(/[_]+/g, ' ')
    .replace(/\.+/g, ' ')
    .replace(/^\s*\d{1,3}\s*[-.)]\s*/, '')
    .replace(/\s*[([](final|copy|\d+)[)\]]\s*$/i, '')
    .replace(/\s+-\s+/g, ' – ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  const title = cleaned || base.trim() || 'Untitled audio';
  return title.charAt(0).toUpperCase() + title.slice(1, 96);
}

/** Reads duration from the file's metadata. Resolves 0 when the browser can't tell. */
export function readAudioDurationSec(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(0);
      return;
    }
    const url = URL.createObjectURL(file);
    const probe = new Audio();
    let settled = false;
    const done = (sec: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      probe.removeAttribute('src');
      resolve(Number.isFinite(sec) && sec > 0 ? Math.round(sec) : 0);
    };
    probe.preload = 'metadata';
    probe.addEventListener('loadedmetadata', () => done(probe.duration));
    probe.addEventListener('error', () => done(0));
    window.setTimeout(() => done(0), 8000);
    probe.src = url;
  });
}

export async function saveUserAudioFile(
  trackId: string,
  file: File
): Promise<'ok' | 'quota-exceeded' | 'unavailable' | 'error'> {
  if (typeof window === 'undefined' || !('caches' in window)) return 'unavailable';
  try {
    // Ask the browser to keep this storage; it is the user's own audio.
    if (navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => undefined);
    }
    const cache = await window.caches.open(USER_AUDIO_CACHE);
    const response = new Response(file, {
      headers: {
        'Content-Type': file.type || 'audio/mpeg',
        'X-Track-Id': trackId,
      },
    });
    await cache.put(userAudioKey(trackId), response);
    return 'ok';
  } catch (err: unknown) {
    const name =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name?: unknown }).name)
        : '';
    return name === 'QuotaExceededError' ? 'quota-exceeded' : 'error';
  }
}

export async function getUserAudioBlob(trackId: string): Promise<Blob | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(USER_AUDIO_CACHE);
    const match = await cache.match(userAudioKey(trackId));
    return match ? await match.blob() : null;
  } catch {
    return null;
  }
}

export async function removeUserAudioFile(trackId: string): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(USER_AUDIO_CACHE);
    await cache.delete(userAudioKey(trackId));
  } catch {
    // Graceful no-op
  }
}
