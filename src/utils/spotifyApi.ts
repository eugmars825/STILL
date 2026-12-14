import type { SpotifyPlaylistSummary, SpotifyProfile } from '../types/sleep';
import { isNativeAndroid, openExternalLink } from './nativePlatform';

const SPOTIFY_CLIENT_ID_KEY = 'still-spotify-client-id-v1';
const SPOTIFY_AUTH_STORAGE_KEY = 'still-spotify-auth-v1';
const SPOTIFY_PKCE_STORAGE_KEY = 'still-spotify-pkce-v1';
const PROCESSED_CODE_PREFIX = 'still-spotify-code-';

const SPOTIFY_SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
].join(' ');

export type SpotifyEntityType = 'track' | 'album' | 'playlist' | 'episode' | 'show';

export interface ParsedSpotifyTarget {
  readonly type: SpotifyEntityType;
  readonly id: string;
  readonly uri: string;
  readonly webUrl: string;
  readonly embedUrl: string;
}

export interface SpotifySession {
  readonly clientId: string;
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly expiresAt: number;
  readonly scope: string;
  readonly profile: SpotifyProfile;
}

export interface SpotifyDevice {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly isActive: boolean;
  readonly isRestricted: boolean;
  readonly volumePercent: number | null;
}

export interface SpotifyPlaybackSnapshot {
  readonly isPlaying: boolean;
  readonly progressMs: number;
  readonly durationMs: number;
  readonly deviceId: string | null;
}

export class SpotifyApiError extends Error {
  public readonly status: number;
  public readonly reason?: string;

  constructor(message: string, status: number, reason?: string) {
    super(message);
    this.name = 'SpotifyApiError';
    this.status = status;
    this.reason = reason;
  }
}

interface PendingPkceState {
  readonly verifier: string;
  readonly state: string;
  readonly redirectUri: string;
  readonly clientId: string;
  readonly createdAt: number;
}

const ENTITY_ID_RE = /^[A-Za-z0-9]{10,40}$/;
const handledCodesMemory = new Set<string>();
let refreshInFlight: Promise<string | null> | null = null;

function utf8ToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

/**
 * Pure-JS SHA-256 fallback used only when crypto.subtle is unavailable
 * (e.g. non-localhost plain HTTP preview contexts).
 */
function sha256Fallback(data: Uint8Array): Uint8Array {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i += 1) {
    outView.setUint32(i * 4, H[i], false);
  }
  return out;
}

async function computeCodeChallenge(verifier: string): Promise<string> {
  const encoded = utf8ToBytes(verifier);
  const bytes = new Uint8Array(encoded.byteLength);
  bytes.set(encoded);
  let digestBytes: Uint8Array;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest('SHA-256', bytes);
    digestBytes = new Uint8Array(buf);
  } else {
    digestBytes = sha256Fallback(bytes);
  }

  let binary = '';
  for (let i = 0; i < digestBytes.length; i += 1) {
    binary += String.fromCharCode(digestBytes[i]);
  }
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function generateRandomToken(length: number): string {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const out: string[] = [];
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint8Array(length);
    window.crypto.getRandomValues(arr);
    for (let i = 0; i < arr.length; i += 1) {
      out.push(charset[arr[i] % charset.length]);
    }
  } else {
    for (let i = 0; i < length; i += 1) {
      out.push(charset[Math.floor(Math.random() * charset.length)]);
    }
  }
  return out.join('');
}

export function getStoredSpotifyClientId(): string {
  const envClientId =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env?.VITE_SPOTIFY_CLIENT_ID === 'string'
      ? import.meta.env.VITE_SPOTIFY_CLIENT_ID.trim()
      : '';
  return envClientId;
}

export function clearLegacySpotifyClientId(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SPOTIFY_CLIENT_ID_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

export function getSpotifyRedirectUri(): string {
  if (isNativeAndroid()) {
    return 'still-sleep://spotify-callback';
  }
  if (typeof window !== 'undefined') {
    const basePath = import.meta.env.BASE_URL || '/';
    const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
    return `${window.location.origin}${normalizedBase}sources`;
  }
  return 'https://still.audio/sources';
}

export function isLocalhostSpotifyRedirectWarning(): boolean {
  if (isNativeAndroid() || typeof window === 'undefined') return false;
  return window.location.hostname.toLowerCase() === 'localhost';
}

export function parseSpotifyUrl(rawUrl: string): ParsedSpotifyTarget | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Handle spotify:track:ID, spotify:playlist:ID, or spotify:user:foo:playlist:ID
  if (trimmed.toLowerCase().startsWith('spotify:')) {
    const parts = trimmed.split(':').filter(Boolean);
    const validTypes: readonly SpotifyEntityType[] = [
      'track',
      'album',
      'playlist',
      'episode',
      'show',
    ];
    for (let i = parts.length - 2; i >= 1; i -= 1) {
      const candidateType = parts[i].toLowerCase() as SpotifyEntityType;
      const candidateId = parts[i + 1];
      if (validTypes.includes(candidateType) && ENTITY_ID_RE.test(candidateId)) {
        return {
          type: candidateType,
          id: candidateId,
          uri: `spotify:${candidateType}:${candidateId}`,
          webUrl: `https://open.spotify.com/${candidateType}/${candidateId}`,
          embedUrl: `https://open.spotify.com/embed/${candidateType}/${candidateId}`,
        };
      }
    }
    return null;
  }

  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProto);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'open.spotify.com' && host !== 'play.spotify.com') {
    return null;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  const startIdx = segments[0]?.startsWith('intl-') ? 1 : 0;
  const entityType = (segments[startIdx] ?? '').toLowerCase() as SpotifyEntityType;
  const entityId = segments[startIdx + 1] ?? '';

  if (
    entityType !== 'track' &&
    entityType !== 'album' &&
    entityType !== 'playlist' &&
    entityType !== 'episode' &&
    entityType !== 'show'
  ) {
    return null;
  }

  if (!ENTITY_ID_RE.test(entityId)) {
    return null;
  }

  return {
    type: entityType,
    id: entityId,
    uri: `spotify:${entityType}:${entityId}`,
    webUrl: `https://open.spotify.com/${entityType}/${entityId}`,
    embedUrl: `https://open.spotify.com/embed/${entityType}/${entityId}`,
  };
}

export function getSpotifySession(): SpotifySession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SPOTIFY_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SpotifySession>;
    if (
      typeof parsed.accessToken === 'string' &&
      parsed.accessToken.length > 0 &&
      typeof parsed.clientId === 'string' &&
      parsed.profile &&
      typeof parsed.profile.id === 'string'
    ) {
      return {
        clientId: parsed.clientId,
        accessToken: parsed.accessToken,
        refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : '',
        expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : 0,
        scope: typeof parsed.scope === 'string' ? parsed.scope : SPOTIFY_SCOPES,
        profile: {
          id: parsed.profile.id,
          displayName: parsed.profile.displayName || parsed.profile.id,
          product: parsed.profile.product || 'free',
        },
      };
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

function saveSpotifySession(session: SpotifySession): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SPOTIFY_AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage write error
  }
}

export function clearSpotifySession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SPOTIFY_AUTH_STORAGE_KEY);
    window.localStorage.removeItem(SPOTIFY_PKCE_STORAGE_KEY);
  } catch {
    // Ignore storage delete error
  }
}

export async function startSpotifyLogin(clientIdInput?: string): Promise<void> {
  const clientId = (clientIdInput ?? getStoredSpotifyClientId()).trim();
  if (!clientId) {
    throw new Error('Spotify sign-in is not configured in this build yet.');
  }

  const verifier = generateRandomToken(64);
  const state = generateRandomToken(24);
  const challenge = await computeCodeChallenge(verifier);
  const redirectUri = getSpotifyRedirectUri();

  const pending: PendingPkceState = {
    verifier,
    state,
    redirectUri,
    clientId,
    createdAt: Date.now(),
  };

  window.localStorage.setItem(SPOTIFY_PKCE_STORAGE_KEY, JSON.stringify(pending));

  const authUrl = new URL('https://accounts.spotify.com/authorize');
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('scope', SPOTIFY_SCOPES);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('show_dialog', 'false');

  if (isNativeAndroid()) {
    openExternalLink(authUrl.toString());
  } else {
    window.location.assign(authUrl.toString());
  }
}

async function fetchProfileWithToken(accessToken: string): Promise<SpotifyProfile> {
  const res = await fetch('https://api.spotify.com/v1/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new SpotifyApiError('Could not load Spotify profile.', res.status);
  }
  const data = (await res.json()) as {
    id?: string;
    display_name?: string;
    product?: string;
  };
  return {
    id: data.id ?? 'spotify-user',
    displayName: data.display_name?.trim() || data.id || 'Spotify User',
    product: (data.product ?? 'free').toLowerCase(),
  };
}

export async function handleSpotifyCallbackUrl(callbackUrl: string): Promise<{
  readonly ok: boolean;
  readonly profile?: SpotifyProfile;
  readonly error?: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(callbackUrl);
  } catch {
    return { ok: false, error: 'Malformed Spotify callback URL.' };
  }

  const errParam = parsed.searchParams.get('error');
  if (errParam) {
    window.localStorage.removeItem(SPOTIFY_PKCE_STORAGE_KEY);
    return {
      ok: false,
      error:
        errParam === 'access_denied'
          ? 'Spotify sign-in was cancelled.'
          : `Spotify authorization error: ${errParam}`,
    };
  }

  const code = parsed.searchParams.get('code');
  const returnedState = parsed.searchParams.get('state');
  if (!code) {
    return { ok: false, error: 'Missing Spotify authorization code.' };
  }

  if (handledCodesMemory.has(code)) {
    const existing = getSpotifySession();
    return existing ? { ok: true, profile: existing.profile } : { ok: false };
  }
  try {
    if (window.sessionStorage.getItem(`${PROCESSED_CODE_PREFIX}${code}`) === '1') {
      const existing = getSpotifySession();
      return existing ? { ok: true, profile: existing.profile } : { ok: false };
    }
    window.sessionStorage.setItem(`${PROCESSED_CODE_PREFIX}${code}`, '1');
  } catch {
    // Ignore sessionStorage unavailable
  }
  handledCodesMemory.add(code);

  let pending: PendingPkceState | null = null;
  try {
    const raw = window.localStorage.getItem(SPOTIFY_PKCE_STORAGE_KEY);
    if (raw) {
      pending = JSON.parse(raw) as PendingPkceState;
    }
  } catch {
    pending = null;
  }

  if (!pending || !pending.verifier || !pending.clientId) {
    return { ok: false, error: 'Spotify login session expired. Please try signing in again.' };
  }
  if (pending.state && returnedState && pending.state !== returnedState) {
    return { ok: false, error: 'Spotify login state mismatch. Please try again.' };
  }

  const body = new URLSearchParams({
    client_id: pending.clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: pending.redirectUri,
    code_verifier: pending.verifier,
  });

  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const tokenData = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error_description?: string;
    error?: string;
  };

  window.localStorage.removeItem(SPOTIFY_PKCE_STORAGE_KEY);

  if (!tokenRes.ok || !tokenData.access_token) {
    return {
      ok: false,
      error:
        tokenData.error_description ||
        tokenData.error ||
        'Spotify token exchange failed. Verify your Client ID and Redirect URI.',
    };
  }

  const profile = await fetchProfileWithToken(tokenData.access_token);
  const expiresInMs = Math.max(60, Number(tokenData.expires_in) || 3600) * 1000;
  const session: SpotifySession = {
    clientId: pending.clientId,
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token ?? '',
    expiresAt: Date.now() + expiresInMs,
    scope: tokenData.scope ?? SPOTIFY_SCOPES,
    profile,
  };
  saveSpotifySession(session);

  return { ok: true, profile };
}

export async function getValidSpotifyAccessToken(): Promise<string | null> {
  const session = getSpotifySession();
  if (!session) return null;

  if (Date.now() < session.expiresAt - 60_000) {
    return session.accessToken;
  }

  if (!session.refreshToken) {
    clearSpotifySession();
    return null;
  }

  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const body = new URLSearchParams({
        client_id: session.clientId,
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken,
      });
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      if (!res.ok) {
        if (res.status === 400 || res.status === 401) {
          clearSpotifySession();
        }
        return null;
      }
      const data = (await res.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
      };
      if (!data.access_token) {
        return null;
      }
      const nextSession: SpotifySession = {
        ...session,
        accessToken: data.access_token,
        refreshToken: data.refresh_token || session.refreshToken,
        expiresAt: Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000,
        scope: data.scope || session.scope,
      };
      saveSpotifySession(nextSession);
      return nextSession.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function spotifyFetch(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const token = await getValidSpotifyAccessToken();
  if (!token) {
    throw new SpotifyApiError('Spotify sign-in required.', 401, 'AUTH_REQUIRED');
  }

  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    clearSpotifySession();
    throw new SpotifyApiError('Spotify session expired.', 401, 'AUTH_REQUIRED');
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as {
      error?: { message?: string; reason?: string };
    };
    const msg = errBody.error?.message || `Spotify API error (${res.status})`;
    const reason = errBody.error?.reason;
    throw new SpotifyApiError(msg, res.status, reason);
  }

  return res;
}

export async function fetchSpotifyPlaylists(): Promise<SpotifyPlaylistSummary[]> {
  const res = await spotifyFetch('/me/playlists?limit=20');
  const data = (await res.json()) as {
    items?: Array<{
      id?: string;
      name?: string;
      uri?: string;
      external_urls?: { spotify?: string };
      tracks?: { total?: number };
      owner?: { display_name?: string };
    }>;
  };
  const items = Array.isArray(data.items) ? data.items : [];
  return items
    .filter((item): item is NonNullable<typeof item> & { id: string; name: string; uri: string } =>
      Boolean(item && item.id && item.name && item.uri)
    )
    .map((item) => ({
      id: item.id,
      name: item.name,
      uri: item.uri,
      externalUrl: item.external_urls?.spotify || `https://open.spotify.com/playlist/${item.id}`,
      trackCount: typeof item.tracks?.total === 'number' ? item.tracks.total : 0,
      ownerName: item.owner?.display_name || 'Spotify',
    }));
}

export async function fetchSpotifyMetadata(rawUrl: string): Promise<{
  readonly title?: string;
  readonly creator?: string;
  readonly durationSec?: number;
} | null> {
  const target = parseSpotifyUrl(rawUrl);
  if (!target) return null;

  const token = await getValidSpotifyAccessToken();
  if (token) {
    const pluralMap: Record<SpotifyEntityType, string> = {
      track: 'tracks',
      playlist: 'playlists',
      album: 'albums',
      episode: 'episodes',
      show: 'shows',
    };
    try {
      const res = await fetch(
        `https://api.spotify.com/v1/${pluralMap[target.type]}/${encodeURIComponent(target.id)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          name?: string;
          duration_ms?: number;
          artists?: Array<{ name?: string }>;
          owner?: { display_name?: string };
          publisher?: string;
          show?: { name?: string };
        };
        const title = data.name?.trim();
        const creator =
          data.artists?.map((a) => a.name).filter(Boolean).join(', ') ||
          data.owner?.display_name ||
          data.show?.name ||
          data.publisher ||
          'Spotify';
        const durationSec =
          typeof data.duration_ms === 'number' && data.duration_ms > 0
            ? Math.round(data.duration_ms / 1000)
            : undefined;
        return { title, creator, durationSec };
      }
    } catch {
      // Fall through to oEmbed
    }
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(target.webUrl)}`,
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; provider_name?: string };
    return {
      title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : undefined,
      creator: 'Spotify',
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function fetchSpotifyDevices(): Promise<SpotifyDevice[]> {
  const res = await spotifyFetch('/me/player/devices');
  const data = (await res.json()) as {
    devices?: Array<{
      id?: string;
      name?: string;
      type?: string;
      is_active?: boolean;
      is_restricted?: boolean;
      volume_percent?: number | null;
    }>;
  };
  const devices = Array.isArray(data.devices) ? data.devices : [];
  return devices
    .filter((d): d is NonNullable<typeof d> & { id: string } => Boolean(d && d.id))
    .map((d) => ({
      id: d.id,
      name: d.name || 'Spotify Device',
      type: d.type || 'Speaker',
      isActive: Boolean(d.is_active),
      isRestricted: Boolean(d.is_restricted),
      volumePercent: typeof d.volume_percent === 'number' ? d.volume_percent : null,
    }));
}

export async function spotifyApiPlay(
  uri: string,
  type: SpotifyEntityType,
  deviceId?: string | null,
  positionMs = 0
): Promise<void> {
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  const body =
    type === 'track' || type === 'episode'
      ? {
          uris: [uri],
          ...(positionMs > 0 ? { position_ms: Math.floor(positionMs) } : {}),
        }
      : {
          context_uri: uri,
          ...(positionMs > 0 ? { position_ms: Math.floor(positionMs) } : {}),
        };

  await spotifyFetch(`/me/player/play${query}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function spotifyApiResume(deviceId?: string | null): Promise<void> {
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  await spotifyFetch(`/me/player/play${query}`, { method: 'PUT' });
}

export async function spotifyApiPause(deviceId?: string | null): Promise<void> {
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  await spotifyFetch(`/me/player/pause${query}`, { method: 'PUT' });
}

export async function spotifyApiSeek(
  positionMs: number,
  deviceId?: string | null
): Promise<void> {
  const safeMs = Math.max(0, Math.floor(positionMs));
  const query = deviceId
    ? `?position_ms=${safeMs}&device_id=${encodeURIComponent(deviceId)}`
    : `?position_ms=${safeMs}`;
  await spotifyFetch(`/me/player/seek${query}`, { method: 'PUT' });
}

export async function spotifyApiSetVolume(
  volumePct: number,
  deviceId?: string | null
): Promise<void> {
  const safePct = Math.max(0, Math.min(100, Math.round(volumePct)));
  const query = deviceId
    ? `?volume_percent=${safePct}&device_id=${encodeURIComponent(deviceId)}`
    : `?volume_percent=${safePct}`;
  await spotifyFetch(`/me/player/volume${query}`, { method: 'PUT' });
}

export async function spotifyApiGetPlaybackState(): Promise<SpotifyPlaybackSnapshot | null> {
  const token = await getValidSpotifyAccessToken();
  if (!token) return null;
  const res = await fetch('https://api.spotify.com/v1/me/player', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 204 || !res.ok) return null;
  const data = (await res.json()) as {
    is_playing?: boolean;
    progress_ms?: number;
    item?: { duration_ms?: number } | null;
    device?: { id?: string } | null;
  };
  return {
    isPlaying: Boolean(data.is_playing),
    progressMs: typeof data.progress_ms === 'number' ? data.progress_ms : 0,
    durationMs: typeof data.item?.duration_ms === 'number' ? data.item.duration_ms : 0,
    deviceId: data.device?.id ?? null,
  };
}

export type SpotifyPlaybackMode = 'web-playback-sdk' | 'spotify-connect' | 'open-in-spotify';

export interface SpotifyPlaybackModeInfo {
  readonly mode: SpotifyPlaybackMode;
  readonly badge: string;
  readonly label: string;
  readonly detail: string;
  readonly canControlInApp: boolean;
}

export function getSpotifyPlaybackMode(): SpotifyPlaybackModeInfo {
  const clientId = getStoredSpotifyClientId();
  if (!clientId) {
    return {
      mode: 'open-in-spotify',
      badge: 'OPEN IN SPOTIFY',
      label: 'Opens in Spotify app',
      detail:
        'Spotify audio plays in the official Spotify app. In-app control needs a registered Spotify Client ID + Premium.',
      canControlInApp: false,
    };
  }

  const session = getSpotifySession();
  if (!session) {
    return {
      mode: 'open-in-spotify',
      badge: 'OPEN IN SPOTIFY',
      label: 'Opens in Spotify app',
      detail: 'Sign in with a Spotify Premium account on Sources for in-app Connect playback.',
      canControlInApp: false,
    };
  }

  if (session.profile.product && session.profile.product !== 'premium') {
    return {
      mode: 'open-in-spotify',
      badge: 'OPEN IN SPOTIFY',
      label: 'Opens in Spotify app (Free tier)',
      detail: 'Spotify Connect remote playback requires Spotify Premium; links open in the Spotify app.',
      canControlInApp: false,
    };
  }

  if (isNativeAndroid()) {
    return {
      mode: 'spotify-connect',
      badge: 'SPOTIFY CONNECT',
      label: 'Spotify Connect · controls Spotify app',
      detail: 'Controls playback in the Spotify app on this phone or another active Spotify Connect device.',
      canControlInApp: true,
    };
  }

  return {
    mode: 'web-playback-sdk',
    badge: 'SPOTIFY WEB SDK',
    label: 'Spotify Web Playback / Connect',
    detail: 'Plays via Spotify Web Playback SDK in this browser or hands off to Spotify Connect.',
    canControlInApp: true,
  };
}
