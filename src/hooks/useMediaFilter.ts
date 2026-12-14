import { useMemo, useState } from 'react';
import type { ContentCategory, PlatformSource, SleepTrack } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';

export function useMediaFilter(
  tracks: readonly SleepTrack[],
  downloadedIds: readonly string[],
  offlineMode: boolean
) {
  const [categoryFilter, setCategoryFilter] = useState<ContentCategory | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<PlatformSource | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const handleCategoryChange = (next: ContentCategory | 'all') => {
    sleepAudioEngine.playMechanicalClick('normal');
    setCategoryFilter((prev) => (prev === next ? 'all' : next));
  };

  const handleSourceChange = (next: PlatformSource | 'all') => {
    sleepAudioEngine.playMechanicalClick('normal');
    setSourceFilter((prev) => (prev === next ? 'all' : next));
  };

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((track) => {
      if (offlineMode && !track.isUserFile && !downloadedIds.includes(track.id)) return false;
      if (categoryFilter !== 'all' && track.category !== categoryFilter) return false;
      if (sourceFilter !== 'all' && track.source !== sourceFilter) return false;
      if (q.length > 0) {
        const haystack = `${track.title} ${track.creator} ${track.category} ${track.source}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [tracks, downloadedIds, offlineMode, categoryFilter, sourceFilter, searchQuery]);

  return {
    categoryFilter,
    sourceFilter,
    searchQuery,
    filteredTracks,
    setCategoryFilter: handleCategoryChange,
    setSourceFilter: handleSourceChange,
    setSearchQuery,
  };
}
