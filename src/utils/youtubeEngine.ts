import { cleanBookmarkTitle } from './bookmarks';

export interface ParsedYouTubeTarget {
  readonly videoId?: string;
  readonly playlistId?: string;
  readonly startSec: number;
  readonly canonicalUrl: string;
}

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export function parseYouTubeStartTime(raw: string | null): number {
  if (!raw) return 0;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return 0;

  if (/^\d+$/.test(trimmed)) {
    return Math.max(0, Number.parseInt(trimmed, 10));
  }
  if (/^\d+s$/.test(trimmed)) {
    return Math.max(0, Number.parseInt(trimmed.slice(0, -1), 10));
  }

  const hms = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (hms && (hms[1] || hms[2] || hms[3])) {
    const h = hms[1] ? Number.parseInt(hms[1], 10) : 0;
    const m = hms[2] ? Number.parseInt(hms[2], 10) : 0;
    const s = hms[3] ? Number.parseInt(hms[3], 10) : 0;
    return Math.max(0, h * 3600 + m * 60 + s);
  }
  return 0;
}

function normalizeUrlInput(rawUrl: string): URL | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withProto);
  } catch {
    return null;
  }
}

export function parseYouTubeUrl(rawUrl: string): ParsedYouTubeTarget | null {
  const parsed = normalizeUrlInput(rawUrl);
  if (!parsed) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const startSec = parseYouTubeStartTime(
    parsed.searchParams.get('t') ?? parsed.searchParams.get('start')
  );
  const rawList = parsed.searchParams.get('list')?.trim() ?? '';
  const playlistId = PLAYLIST_ID_RE.test(rawList) ? rawList : undefined;

  let videoId: string | undefined;

  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    if (VIDEO_ID_RE.test(seg)) {
      videoId = seg;
    }
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (parsed.pathname === '/watch' || segments.length === 0) {
      const v = parsed.searchParams.get('v')?.trim() ?? '';
      if (VIDEO_ID_RE.test(v)) {
        videoId = v;
      }
    } else if (
      segments[0] === 'shorts' ||
      segments[0] === 'live' ||
      segments[0] === 'embed' ||
      segments[0] === 'v'
    ) {
      const candidate = segments[1] ?? '';
      if (VIDEO_ID_RE.test(candidate)) {
        videoId = candidate;
      }
    } else if (segments[0] === 'playlist') {
      if (!playlistId) return null;
    }
  } else {
    return null;
  }

  if (!videoId && !playlistId) {
    return null;
  }

  const canonicalUrl = videoId
    ? `https://www.youtube.com/watch?v=${videoId}${playlistId ? `&list=${playlistId}` : ''}${
        startSec > 0 ? `&t=${startSec}s` : ''
      }`
    : `https://www.youtube.com/playlist?list=${playlistId}`;

  return {
    videoId,
    playlistId,
    startSec,
    canonicalUrl,
  };
}

export async function fetchYouTubeTitle(rawUrl: string): Promise<string | null> {
  const target = parseYouTubeUrl(rawUrl);
  if (!target) return null;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 4000);

  try {
    const endpoint = `https://noembed.com/embed?url=${encodeURIComponent(target.canonicalUrl)}`;
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: unknown };
    if (typeof data.title === 'string' && data.title.trim().length > 0) {
      return cleanBookmarkTitle(data.title);
    }
    return null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
