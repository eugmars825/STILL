import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UI_COPY } from '../data/mockData';
import type { AudioErrorState, ConnectionMode, SleepTrack, StorageBreakdown } from '../types/sleep';
import {
  cacheOfflineAudio,
  clearOfflineAudioCache,
  ensureCachedOfflineAudio,
  removeOfflineAudio,
  sleepAudioEngine,
} from '../utils/audioEngine';

const OFFLINE_IDS_KEY = 'still-offline-track-ids-v1';

export function useOfflineVault(tracks: readonly SleepTrack[]) {
  const [downloadedIds, setDownloadedIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') {
      return tracks.filter((t) => t.defaultOffline).map((t) => t.id);
    }
    try {
      const raw = window.localStorage.getItem(OFFLINE_IDS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          return parsed.filter((item): item is string => typeof item === 'string');
        }
      }
    } catch {
      // Fallback to defaults
    }
    return tracks.filter((t) => t.defaultOffline).map((t) => t.id);
  });

  const [downloadProgress, setDownloadProgress] = useState<Record<string, number>>({});
  const [storageError, setStorageError] = useState<AudioErrorState | null>(null);
  const [removedUndo, setRemovedUndo] = useState<{ readonly track: SleepTrack } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const connectionMode: ConnectionMode = isOnline ? 'online' : 'offline';
  const offlineMode = !isOnline;

  useEffect(() => {
    try {
      window.localStorage.setItem(OFFLINE_IDS_KEY, JSON.stringify(downloadedIds));
    } catch {
      setStorageError({ code: 'STORAGE_FULL' });
    }
    // Populate real playable WAV files sequentially into CacheStorage without blocking startup
    let cancelled = false;
    const savedTracks = tracks.filter((track) => downloadedIds.includes(track.id));
    void (async () => {
      for (const track of savedTracks) {
        if (cancelled) return;
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 40);
        });
        if (cancelled) return;
        await ensureCachedOfflineAudio(track);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [downloadedIds, tracks]);

  const setConnectionMode = useCallback((_mode: ConnectionMode) => {
    // Read-only browser network status
  }, []);

  const cycleConnectionMode = useCallback(() => {
    // Read-only browser network status
  }, []);

  const toggleOfflineMode = useCallback(() => {
    // Read-only browser network status
  }, []);

  const offlineTracks = useMemo(
    () => tracks.filter((t) => downloadedIds.includes(t.id)),
    [tracks, downloadedIds]
  );

  const storageBreakdown: StorageBreakdown = useMemo(() => {
    let musicMb = 0;
    let broadcastMb = 0;
    let videoAudioMb = 0;
    for (const track of offlineTracks) {
      if (track.category === 'music') musicMb += track.fileSizeMb;
      else if (track.category === 'broadcast') broadcastMb += track.fileSizeMb;
      else videoAudioMb += track.fileSizeMb;
    }
    const totalMb = Number((musicMb + broadcastMb + videoAudioMb).toFixed(1));
    return {
      totalMb,
      maxMb: UI_COPY.offlineStorageLimitMb,
      musicMb: Number(musicMb.toFixed(1)),
      broadcastMb: Number(broadcastMb.toFixed(1)),
      videoAudioMb: Number(videoAudioMb.toFixed(1)),
      trackCount: offlineTracks.length,
    };
  }, [offlineTracks]);

  const clearStorageError = useCallback(() => {
    setStorageError(null);
  }, []);

  const downloadTrack = useCallback(
    (track: SleepTrack) => {
      if (downloadedIds.includes(track.id) || downloadProgress[track.id] !== undefined) {
        return;
      }
      if (storageBreakdown.totalMb + track.fileSizeMb > storageBreakdown.maxMb) {
        setStorageError({ code: 'STORAGE_FULL', trackId: track.id });
        return;
      }
      setStorageError(null);
      sleepAudioEngine.playMechanicalClick('normal');
      setDownloadProgress((prev) => ({ ...prev, [track.id]: 12 }));

      let progress = 12;
      const timer = window.setInterval(() => {
        progress = Math.min(100, progress + 22);
        setDownloadProgress((prev) => ({ ...prev, [track.id]: progress }));

        if (progress >= 100) {
          window.clearInterval(timer);
          void cacheOfflineAudio(track).then((status) => {
            if (status === 'quota-exceeded') {
              setStorageError({ code: 'STORAGE_FULL', trackId: track.id });
            } else {
              setDownloadedIds((prev) => (prev.includes(track.id) ? prev : [...prev, track.id]));
            }
          });
          setDownloadProgress((prev) => {
            const copy = { ...prev };
            delete copy[track.id];
            return copy;
          });
        }
      }, 140);
    },
    [downloadedIds, downloadProgress, storageBreakdown.totalMb, storageBreakdown.maxMb]
  );

  const removeDownload = useCallback(
    (trackId: string, options?: { readonly allowUndo?: boolean }) => {
      sleepAudioEngine.playMechanicalClick('normal');
      void removeOfflineAudio(trackId);
      setStorageError(null);
      setDownloadedIds((prev) => prev.filter((id) => id !== trackId));

      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }

      if (options?.allowUndo) {
        const removedTrack = tracks.find((t) => t.id === trackId);
        if (removedTrack) {
          setRemovedUndo({ track: removedTrack });
          undoTimerRef.current = window.setTimeout(() => {
            undoTimerRef.current = null;
            setRemovedUndo(null);
          }, 5000);
          return;
        }
      }

      setRemovedUndo(null);
    },
    [tracks]
  );

  const undoRemoveDownload = useCallback(() => {
    if (!removedUndo) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const { track } = removedUndo;
    setRemovedUndo(null);
    sleepAudioEngine.playMechanicalClick('toggle');
    setDownloadedIds((prev) => (prev.includes(track.id) ? prev : [...prev, track.id]));
    void cacheOfflineAudio(track);
  }, [removedUndo]);

  const resaveTrack = useCallback(
    (track: SleepTrack) => {
      void removeOfflineAudio(track.id).then(() => {
        setDownloadedIds((prev) => prev.filter((id) => id !== track.id));
        downloadTrack(track);
      });
    },
    [downloadTrack]
  );

  const downloadAllTracks = useCallback(
    (targetTracks: readonly SleepTrack[]) => {
      sleepAudioEngine.playMechanicalClick('heavy');
      const queued = targetTracks.filter(
        (t) => !downloadedIds.includes(t.id) && downloadProgress[t.id] === undefined
      );
      queued.forEach((t, index) => {
        window.setTimeout(() => {
          downloadTrack(t);
        }, index * 90);
      });
    },
    [downloadedIds, downloadProgress, downloadTrack]
  );

  const clearVault = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('heavy');
    void clearOfflineAudioCache();
    setStorageError(null);
    setDownloadedIds([]);
    setDownloadProgress({});
  }, []);

  return {
    downloadedIds,
    downloadProgress,
    storageError,
    isOnline,
    connectionMode,
    offlineMode,
    offlineTracks,
    storageBreakdown,
    removedUndo,
    clearStorageError,
    setConnectionMode,
    cycleConnectionMode,
    toggleOfflineMode,
    downloadTrack,
    removeDownload,
    undoRemoveDownload,
    resaveTrack,
    downloadAllTracks,
    clearVault,
  };
}
