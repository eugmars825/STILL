import React from 'react';
import { StorageTelemetryBay } from '../components/StorageTelemetryBay';
import { TrackRackItem } from '../components/TrackRackItem';
import { useSleepApp } from '../context/SleepAppContext';
import { UI_COPY } from '../data/mockData';

interface OfflineVaultPageProps {
  readonly className?: string;
}

export const OfflineVaultPage: React.FC<OfflineVaultPageProps> = ({ className = '' }) => {
  const {
    allTracks,
    offlineTracks,
    storageBreakdown,
    isOnline,
    currentTrack,
    isPlaying,
    downloadedIds,
    downloadProgress,
    downloadAllTracks,
    clearVault,
    selectChannel,
    downloadTrack,
    removeDownload,
  } = useSleepApp();

  const uncachedOriginals = allTracks.filter(
    (t) => !t.isCustomBookmark && !t.isUserFile && !downloadedIds.includes(t.id)
  );

  return (
    <div className={`w-full space-y-5 ${className}`}>
      <header className="max-w-prose space-y-1 px-1">
        <h1 className="y2k-heading text-[26px] leading-tight">{UI_COPY.offlineTitle}</h1>
        <p className="y2k-text-secondary text-sm">{UI_COPY.offlineSubtitle}</p>
      </header>

      {/* Compact/Medium: stacked; Expanded+: list-detail (sticky 360px storage left, tracks right) */}
      <div className="flex flex-col gap-6 m3-exp:flex-row m3-exp:items-start">
        <div className="w-full m3-exp:sticky m3-exp:top-[84px] m3-exp:w-[360px] m3-exp:flex-none">
          <StorageTelemetryBay
            storage={storageBreakdown}
            isOnline={isOnline}
            uncachedCount={uncachedOriginals.length}
            onDownloadAll={() => downloadAllTracks(uncachedOriginals)}
            onClearVault={clearVault}
          />
        </div>

        <section aria-label="Saved Offline Tracks" className="min-w-0 flex-1 space-y-3">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="y2k-heading text-base">Saved on this device</h2>
            <span className="y2k-chip-idle">{offlineTracks.length} TRACKS</span>
          </div>

          {offlineTracks.length === 0 ? (
            <div className="y2k-card-sm p-8 text-center">
              <p className="y2k-text-secondary text-sm">{UI_COPY.emptyVaultMessage}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {offlineTracks.map((track) => (
                <TrackRackItem
                  key={track.id}
                  track={track}
                  isActive={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isDownloaded
                  downloadProgress={downloadProgress[track.id]}
                  onSelectTrack={selectChannel}
                  onDownload={downloadTrack}
                  onRemoveDownload={removeDownload}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default OfflineVaultPage;
