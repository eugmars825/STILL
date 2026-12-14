import React from 'react';
import { Download, Trash2, Wifi, WifiOff } from 'lucide-react';
import type { StorageBreakdown } from '../types/sleep';

interface StorageTelemetryBayProps {
  readonly storage: StorageBreakdown;
  readonly isOnline: boolean;
  readonly uncachedCount: number;
  readonly onDownloadAll: () => void;
  readonly onClearVault: () => void;
}

export const StorageTelemetryBay: React.FC<StorageTelemetryBayProps> = ({
  storage,
  isOnline,
  uncachedCount,
  onDownloadAll,
  onClearVault,
}) => {
  const usedPct = Math.min(100, (storage.totalMb / storage.maxMb) * 100);

  return (
    <section aria-label="Saved Offline Storage Summary" className="y2k-card p-4 sm:p-5">
      <div className="flex flex-col gap-4">
        {/* LCD Storage Readout — Doto 800 at full contrast */}
        <div className="lcd flex flex-col gap-1.5 px-3.5 py-3">
          <div className="flex items-center justify-between text-[13px] font-extrabold">
            <span>SAVED {storage.trackCount}</span>
            <span className="inline-flex items-center gap-1">
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span>{isOnline ? 'ONLINE' : 'OFFLINE'}</span>
            </span>
          </div>

          <div className="text-[18px] font-extrabold leading-tight tabular-nums">
            {storage.totalMb.toFixed(1)} MB / {storage.maxMb} MB ({usedPct.toFixed(0)}%)
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-extrabold tabular-nums">
            <span>MUSIC {storage.musicMb}MB</span>
            <span>RADIO {storage.broadcastMb}MB</span>
            <span>NATURE {storage.videoAudioMb}MB</span>
          </div>
        </div>

        {/* Storage Meter */}
        <div className="y2k-fader-track h-2.5 w-full overflow-hidden rounded-full">
          <div
            style={{ width: `${usedPct}%` }}
            className="y2k-fader-fill h-full rounded-full transition-all duration-300"
          />
        </div>

        {/* Vault Actions (>= 48px touch height) */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {uncachedCount > 0 ? (
            <button
              type="button"
              onClick={onDownloadAll}
              className="y2k-start-btn inline-flex !h-12 cursor-pointer items-center gap-2 px-4 !text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save all originals ({uncachedCount})</span>
            </button>
          ) : null}

          <button
            type="button"
            disabled={storage.trackCount === 0}
            onClick={onClearVault}
            className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear saved</span>
          </button>
        </div>
      </div>
    </section>
  );
};

export default StorageTelemetryBay;
