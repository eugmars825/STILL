import type { ContentCategory } from '../types/sleep';

export interface ParsedRadioStream {
  readonly streamUrl: string;
  readonly host: string;
  readonly isFastCast4U: boolean;
  readonly isHttps: boolean;
  readonly stationHint: string | null;
}

export interface LiveRadioMeta {
  readonly title: string;
  readonly station?: string;
}

export interface StarterRadioStation {
  readonly id: string;
  readonly title: string;
  readonly chipLabel: string;
  readonly creator: string;
  readonly category: ContentCategory;
  readonly url: string;
}

export const STARTER_RADIO_STATIONS: readonly StarterRadioStation[] = [
  {
    id: 'starter-somafm-dronezone',
    title: 'SomaFM · Drone Zone',
    chipLabel: 'Drone Zone',
    creator: 'SomaFM',
    category: 'video-audio',
    url: 'https://ice1.somafm.com/dronezone-128-mp3',
  },
  {
    id: 'starter-somafm-deepspace',
    title: 'SomaFM · Deep Space One',
    chipLabel: 'Deep Space',
    creator: 'SomaFM',
    category: 'video-audio',
    url: 'https://ice1.somafm.com/deepspaceone-128-mp3',
  },
  {
    id: 'starter-somafm-groovesalad',
    title: 'SomaFM · Groove Salad',
    chipLabel: 'Groove Salad',
    creator: 'SomaFM',
    category: 'music',
    url: 'https://ice1.somafm.com/groovesalad-128-mp3',
  },
];

function normalizeUrlInput(rawUrl: string): URL | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^spotify:/i.test(trimmed)) return null;
  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed);
  if (hasExplicitScheme && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  const withProto = hasExplicitScheme ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProto);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname || !u.hostname.includes('.')) return null;
    return u;
  } catch {
    return null;
  }
}

function isKnownNonRadioPlatform(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h.includes('youtube.com') ||
    h === 'youtu.be' ||
    h.endsWith('.youtu.be') ||
    h.includes('spotify.com') ||
    h.includes('music.apple.com') ||
    h.includes('itunes.apple.com')
  );
}

export function isFastCast4UUrl(rawUrl: string): boolean {
  const parsed = normalizeUrlInput(rawUrl);
  if (parsed) {
    return parsed.hostname.toLowerCase().includes('fastcast4u');
  }
  return rawUrl.toLowerCase().includes('fastcast4u');
}

export function looksLikeRadioStreamUrl(rawUrl: string): boolean {
  const parsed = normalizeUrlInput(rawUrl);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase();
  if (isKnownNonRadioPlatform(host)) return false;

  if (host.includes('fastcast4u')) return true;
  if (
    host.includes('somafm.com') ||
    host.includes('radioparadise.com') ||
    host.includes('nightride.fm') ||
    host.includes('icecast') ||
    host.includes('shoutcast')
  ) {
    return true;
  }

  const lowerPath = parsed.pathname.toLowerCase();
  if (/\.(mp3|aac|m4a|ogg|opus|flac|m3u8|pls|m3u)$/.test(lowerPath)) {
    return true;
  }
  if (lowerPath.includes('/proxy/') || /\/(stream|listen|radio|live)(\/|$)/.test(lowerPath)) {
    return true;
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    return true;
  }
  return false;
}

function cleanHint(raw: string): string {
  return raw
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

export function parseRadioStreamUrl(rawUrl: string): ParsedRadioStream | null {
  const parsed = normalizeUrlInput(rawUrl);
  if (!parsed) return null;
  const host = parsed.hostname.toLowerCase();
  if (isKnownNonRadioPlatform(host)) return null;

  const isFastCast4U = host.includes('fastcast4u');
  const segments = parsed.pathname.split('/').filter(Boolean);
  let stationHint: string | null = null;

  if (isFastCast4U && segments[0]?.toLowerCase() === 'proxy' && segments[1]) {
    stationHint = cleanHint(decodeURIComponent(segments[1]));
  } else if (host.includes('somafm.com') && segments[0]) {
    const channelRaw = segments[0].replace(/-\d+-(mp3|aac|aacp)$/i, '');
    stationHint = cleanHint(channelRaw);
  } else if (segments.length > 0) {
    const candidate = segments[segments.length - 1]
      .replace(/\.(mp3|aac|ogg|opus|flac|m3u8|pls|m3u)$/i, '')
      .trim();
    if (candidate && candidate.toLowerCase() !== 'stream' && candidate.toLowerCase() !== 'listen') {
      stationHint = cleanHint(candidate);
    }
  }

  return {
    streamUrl: parsed.toString(),
    host,
    isFastCast4U,
    isHttps: parsed.protocol === 'https:',
    stationHint: stationHint || null,
  };
}

export function deriveRadioStationTitle(rawUrl: string): string {
  const starter = STARTER_RADIO_STATIONS.find((s) => s.url === rawUrl.trim());
  if (starter) return starter.title;

  const parsed = parseRadioStreamUrl(rawUrl);
  if (!parsed) return 'Live Radio Stream';

  if (parsed.isFastCast4U) {
    return parsed.stationHint ? `FastCast4U · ${parsed.stationHint}` : 'FastCast4U Radio';
  }
  if (parsed.host.includes('somafm.com')) {
    return parsed.stationHint ? `SomaFM · ${parsed.stationHint}` : 'SomaFM Radio';
  }
  const hostClean = parsed.host.replace(/^www\./, '');
  return parsed.stationHint ? `${parsed.stationHint} (${hostClean})` : hostClean;
}
