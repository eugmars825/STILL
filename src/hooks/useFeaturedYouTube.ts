import { useEffect, useState } from 'react';
import { FEATURED_YOUTUBE_TRACKS, featuredVideoId } from '../data/featuredYouTube';

const CACHE_KEY = 'still-featured-yt-dead-v1';
const CACHE_MS = 6 * 60 * 60 * 1000;

/**
 * Returns the IDs of built-in YouTube picks that are no longer available (stream restarted
 * under a new ID, video removed). YouTube's oEmbed answers with an empty object for those.
 * Checked at most every 6 hours; offline or on error, nothing is hidden.
 */
export function useDeadFeaturedYouTube(): ReadonlySet<string> {
  const [dead, setDead] = useState<ReadonlySet<string>>(() => {
    try {
      const raw = window.sessionStorage.getItem(CACHE_KEY) ?? window.localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { at: number; ids: string[] };
        return new Set(parsed.ids);
      }
    } catch {
      // Ignore
    }
    return new Set();
  });

  useEffect(() => {
    let cancelled = false;
    try {
      const raw = window.localStorage.getItem(CACHE_KEY);
      if (raw && Date.now() - (JSON.parse(raw) as { at: number }).at < CACHE_MS) return undefined;
    } catch {
      // Ignore
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return undefined;

    const check = async (trackId: string): Promise<boolean> => {
      const videoId = featuredVideoId(trackId);
      if (!videoId) return true;
      const ctrl = new AbortController();
      const t = window.setTimeout(() => ctrl.abort(), 5000);
      try {
        const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`;
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) return res.status >= 500; // 401/404 = unavailable; server error = assume fine
        const data = (await res.json()) as { title?: unknown };
        return typeof data.title === 'string' && data.title.length > 0;
      } catch {
        return true; // network trouble: don't hide anything
      } finally {
        window.clearTimeout(t);
      }
    };

    void Promise.all(FEATURED_YOUTUBE_TRACKS.map(async (tr) => [tr.id, await check(tr.id)] as const)).then(
      (results) => {
        if (cancelled) return;
        const ids = results.filter(([, alive]) => !alive).map(([id]) => id);
        setDead(new Set(ids));
        try {
          window.localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), ids }));
        } catch {
          // Ignore
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return dead;
}
