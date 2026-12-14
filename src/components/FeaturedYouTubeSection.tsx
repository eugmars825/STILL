import React from 'react';
import { Link } from 'react-router-dom';
import type { SleepTrack } from '../types/sleep';
import { ChannelPresetCard } from './ChannelPresetCard';

interface FeaturedYouTubeSectionProps {
  readonly tracks: readonly SleepTrack[];
  readonly isLightly: boolean;
  readonly currentTrackId?: string;
  readonly layout: 'compact' | 'grid';
  readonly onSelectChannel: (track: SleepTrack) => void;
  readonly onDownload: (track: SleepTrack) => void;
  readonly onRemoveDownload: (trackId: string) => void;
}

/** Tonight › "From YouTube": built-in picks for the current mode, plus a pointer to add your own. */
export const FeaturedYouTubeSection: React.FC<FeaturedYouTubeSectionProps> = ({
  tracks,
  isLightly,
  currentTrackId,
  layout,
  onSelectChannel,
  onDownload,
  onRemoveDownload,
}) => {
  if (tracks.length === 0) return null;
  const compact = layout === 'compact';
  return (
    <section aria-label="From YouTube" className={compact ? 'w-full' : 'space-y-3'}>
      <div className={`flex items-baseline justify-between ${compact ? 'mb-2.5 px-1' : 'px-1.5'}`}>
        <h2 className="y2k-heading text-[16px]">
          From YouTube <span className="y2k-text-secondary text-[13px] font-normal">· {isLightly ? 'for the day' : 'for tonight'}</span>
        </h2>
        <Link
          to="/sources"
          className="y2k-text-secondary min-h-[44px] content-center text-[12px] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
        >
          Add your own ›
        </Link>
      </div>
      <div className={compact ? 'grid grid-cols-1 gap-[10px] m3-md:grid-cols-2 m3-md:gap-3' : 'y2k-channels-grid'}>
        {tracks.map((track) => (
          <ChannelPresetCard
            key={track.id}
            track={track}
            compactDockMode={compact}
            isActive={currentTrackId === track.id}
            isPlaying={false}
            isDownloaded={false}
            onSelectChannel={onSelectChannel}
            onDownload={onDownload}
            onRemoveDownload={onRemoveDownload}
          />
        ))}
      </div>
    </section>
  );
};

export default FeaturedYouTubeSection;
