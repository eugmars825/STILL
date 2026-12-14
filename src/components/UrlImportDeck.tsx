import React, { useState } from 'react';
import { Plus, Radio } from 'lucide-react';
import { CATEGORY_LABELS, PLATFORM_LABELS } from '../data/mockData';
import { detectPlatformFromUrl } from '../hooks/useSourceConnections';
import type { ContentCategory, PlatformSource, SleepTrack } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';
import {
  isFastCast4UUrl,
  parseRadioStreamUrl,
  STARTER_RADIO_STATIONS,
} from '../utils/radioEngine';
import { parseSpotifyUrl } from '../utils/spotifyApi';
import { parseYouTubeUrl } from '../utils/youtubeEngine';
import { ServiceLogo } from './ServiceLogo';

interface UrlImportDeckProps {
  readonly onImportTrack: (params: {
    url: string;
    source: PlatformSource;
    category: ContentCategory;
    customTitle?: string;
  }) => SleepTrack | void;
}

const SOURCE_OPTIONS: readonly PlatformSource[] = ['radio', 'youtube', 'spotify', 'apple-music'];
const CATEGORY_OPTIONS: readonly ContentCategory[] = ['music', 'broadcast', 'video-audio'];

export const UrlImportDeck: React.FC<UrlImportDeckProps> = ({ onImportTrack }) => {
  const [url, setUrl] = useState<string>('');
  const [customTitle, setCustomTitle] = useState<string>('');
  const [source, setSource] = useState<PlatformSource>('radio');
  const [category, setCategory] = useState<ContentCategory>('music');
  const [lastNotice, setLastNotice] = useState<string>('');

  const handleUrlChange = (nextUrl: string) => {
    setUrl(nextUrl);
    const detected = detectPlatformFromUrl(nextUrl, source);
    if (detected !== source) {
      setSource(detected);
      if (detected === 'youtube' && category === 'music') {
        setCategory('video-audio');
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      sleepAudioEngine.playMechanicalClick('normal');
      setLastNotice('Paste a FastCast4U / radio stream, YouTube, Spotify, or Apple Music link first.');
      return;
    }

    const effectiveSource = detectPlatformFromUrl(trimmed, source);
    if (effectiveSource === 'radio' && !parseRadioStreamUrl(trimmed)) {
      sleepAudioEngine.playMechanicalClick('normal');
      setLastNotice(
        'Enter a valid radio stream URL (e.g. FastCast4U https://.../proxy/name?mp=/stream or .mp3/.aac/.pls).'
      );
      return;
    }
    if (effectiveSource === 'youtube' && !parseYouTubeUrl(trimmed)) {
      sleepAudioEngine.playMechanicalClick('normal');
      setLastNotice(
        'Enter a valid YouTube link (e.g. youtube.com/watch?v=... or youtu.be/...).'
      );
      return;
    }
    if (effectiveSource === 'spotify' && !parseSpotifyUrl(trimmed)) {
      sleepAudioEngine.playMechanicalClick('normal');
      setLastNotice(
        'Enter a valid Spotify track, album, playlist, episode, or URI link.'
      );
      return;
    }

    onImportTrack({
      url: trimmed,
      source: effectiveSource,
      category,
      customTitle,
    });
    setLastNotice(
      effectiveSource === 'radio'
        ? isFastCast4UUrl(trimmed)
          ? 'FastCast4U live radio added to Tonight. Plays inside STILL even with the screen locked.'
          : '24/7 radio station added to Tonight. Plays inside STILL with screen locked + sleep timer.'
        : effectiveSource === 'youtube'
          ? 'YouTube video added to Bookmarks. Tapping it plays visible inside Full Player.'
          : effectiveSource === 'spotify'
            ? 'Spotify link added to your Tonight channels.'
            : 'Apple Music bookmark added to your Sources list.'
    );
    setUrl('');
    setCustomTitle('');
  };

  const trimmedInput = url.trim();
  const parsedRadioPreview = source === 'radio' && trimmedInput ? parseRadioStreamUrl(trimmedInput) : null;
  const radioHelperText = !trimmedInput
    ? 'Paste your FastCast4U HTTPS Proxy URL (or any Icecast/Shoutcast .mp3/.aac/.pls/.m3u link). Plays in Standby with screen locked.'
    : parsedRadioPreview?.isFastCast4U && parsedRadioPreview.isHttps
      ? 'FastCast4U HTTPS stream detected — plays in STILL with screen locked + sleep timer.'
      : parsedRadioPreview && !parsedRadioPreview.isHttps
        ? "Tip: FastCast4U's HTTPS Proxy link (port 443) is most reliable on mobile networks, though HTTP links also play."
        : 'Ready to add as a 24/7 live radio channel in STILL.';

  const handleAddStarterStation = (station: (typeof STARTER_RADIO_STATIONS)[number]) => {
    onImportTrack({
      url: station.url,
      source: 'radio',
      category: station.category,
      customTitle: station.title,
    });
    setLastNotice(`${station.title} added to Tonight. Plays inside STILL even with screen locked.`);
  };

  return (
    <section aria-label="Add a link" className="y2k-card p-4 sm:p-5">
      <div className="mb-3.5 max-w-prose space-y-1">
        <h2 className="y2k-heading text-base">Add a link</h2>
        <p className="y2k-text-secondary text-xs sm:text-sm">
          Paste a FastCast4U / radio stream, YouTube, Spotify, or Apple Music URL to add it to Tonight and Sources.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            id="still-url-import-input"
            type="text"
            value={url}
            onChange={(e) => handleUrlChange(e.target.value)}
            placeholder="Paste FastCast4U proxy URL, radio stream, YouTube, or Spotify..."
            aria-label="External stream URL"
            className="y2k-tray y2k-text-primary min-h-[48px] rounded-2xl px-4 py-2 text-sm placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:placeholder:text-night-ink-muted dark:focus-visible:ring-night-led-amber sm:col-span-7"
          />
          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Optional station name / title"
            aria-label="Optional bookmark title"
            className="y2k-tray y2k-text-primary min-h-[48px] rounded-2xl px-4 py-2 text-sm placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:placeholder:text-night-ink-muted dark:focus-visible:ring-night-led-amber sm:col-span-5"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="y2k-tray flex flex-wrap items-center gap-1 rounded-2xl p-1">
              {SOURCE_OPTIONS.map((src) => (
                <button
                  key={src}
                  type="button"
                  data-testid={`url-source-btn-${src}`}
                  onClick={() => setSource(src)}
                  className={`${
                    source === src ? 'y2k-chip' : 'y2k-chip-idle'
                  } !h-12 cursor-pointer !rounded-xl px-3`}
                >
                  <ServiceLogo source={src} className="h-3.5 w-3.5" />
                  <span>{PLATFORM_LABELS[src]}</span>
                </button>
              ))}
            </div>

            <div className="y2k-tray flex flex-wrap items-center gap-1 rounded-2xl p-1">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`${
                    category === cat ? 'y2k-chip' : 'y2k-chip-idle'
                  } !h-12 cursor-pointer !rounded-xl px-3`}
                >
                  <span>{CATEGORY_LABELS[cat]}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            data-testid="url-import-submit-btn"
            className="y2k-start-btn inline-flex !h-12 cursor-pointer items-center gap-1.5 px-5 !text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            <span>Add link</span>
          </button>
        </div>

        {source === 'radio' ? (
          <div className="y2k-tray space-y-2.5 rounded-2xl p-3">
            <p data-testid="radio-import-helper" className="y2k-text-secondary text-xs leading-relaxed">
              {radioHelperText}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="y2k-text-muted mr-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider">
                <Radio className="h-3 w-3" aria-hidden="true" />
                <span>24/7 presets:</span>
              </span>
              {STARTER_RADIO_STATIONS.map((station) => (
                <button
                  key={station.id}
                  type="button"
                  data-testid={`starter-radio-btn-${station.id}`}
                  onClick={() => handleAddStarterStation(station)}
                  className="y2k-chip-idle min-h-[44px] cursor-pointer px-3.5 text-[11px] transition-transform duration-150 active:scale-95"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>{station.chipLabel}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {lastNotice ? (
          <p role="status" data-testid="url-import-notice" className="y2k-accent-text text-xs font-semibold">
            {lastNotice}
          </p>
        ) : null}
      </form>
    </section>
  );
};

export default UrlImportDeck;
