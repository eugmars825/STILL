import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, Trash2 } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/mockData';
import type { SleepTrack } from '../types/sleep';
import { exportTrackWavDownload, sleepAudioEngine } from '../utils/audioEngine';
import { formatDurationClock } from '../utils/formatters';
import { CdDiscGlyph } from './CdDiscGlyph';

interface TrackRackItemProps {
  readonly track: SleepTrack;
  readonly isActive: boolean;
  readonly isPlaying: boolean;
  readonly isDownloaded: boolean;
  readonly downloadProgress?: number;
  readonly onSelectTrack: (track: SleepTrack) => void;
  readonly onDownload: (track: SleepTrack) => void;
  readonly onRemoveDownload: (trackId: string) => void;
  readonly compact?: boolean;
}

export const TrackRackItem: React.FC<TrackRackItemProps> = ({
  track,
  isActive,
  isPlaying,
  isDownloaded,
  downloadProgress,
  onSelectTrack,
  onDownload,
  onRemoveDownload,
  compact = false,
}) => {
  const isDownloading = downloadProgress !== undefined;
  const isTunedAndPlaying = isActive && isPlaying;
  const [exportState, setExportState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const exportResetRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exportResetRef.current !== null) {
        window.clearTimeout(exportResetRef.current);
      }
    };
  }, []);

  const handleExportWav = async () => {
    if (exportState === 'saving') return;
    sleepAudioEngine.playMechanicalClick('normal');
    setExportState('saving');
    const result = await exportTrackWavDownload(track);
    if (result !== 'error') {
      setExportState('saved');
      if (exportResetRef.current !== null) {
        window.clearTimeout(exportResetRef.current);
      }
      exportResetRef.current = window.setTimeout(() => {
        exportResetRef.current = null;
        setExportState('idle');
      }, 2400);
    } else {
      setExportState('idle');
    }
  };

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onSelectTrack(track)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectTrack(track);
        }
      }}
      className="y2k-card-sm flex min-h-[92px] cursor-pointer select-none items-stretch transition-transform duration-150 active:scale-[0.99]"
    >
      {/* Left Spine */}
      <div className={`y2k-spine ${isActive || isTunedAndPlaying ? 'y2k-spine-active' : ''}`}>
        <span className="y2k-spine-label">CH {track.channelIndex}</span>
      </div>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <CdDiscGlyph variant="case" isSpinning={isTunedAndPlaying} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="y2k-text-primary line-clamp-2 text-[15px] font-semibold leading-snug">
                {track.title}
              </h3>
              {isTunedAndPlaying ? <span className="y2k-chip">PLAYING</span> : null}
            </div>
            <p className="y2k-text-secondary mt-0.5 line-clamp-2 text-xs sm:text-[13px]">
              {CATEGORY_LABELS[track.category]}
              {!compact
                ? ` · ${formatDurationClock(track.durationSec)} · ${track.fileSizeMb.toFixed(1)} MB`
                : ''}
            </p>
          </div>
        </div>

        <div
          className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0 sm:justify-end"
          onClick={(e) => e.stopPropagation()}
        >
          {isDownloaded ? (
            <>
              <button
                type="button"
                disabled={exportState === 'saving'}
                onClick={() => {
                  void handleExportWav();
                }}
                title="Export .wav audio file to Downloads"
                aria-label={`Export ${track.title} audio file`}
                className="y2k-action-btn inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-3.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
              >
                {exportState === 'saved' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>
                  {exportState === 'saving'
                    ? 'Exporting…'
                    : exportState === 'saved'
                      ? 'Exported .wav'
                      : 'Export file'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveDownload(track.id)}
                title="Remove saved copy from this device"
                aria-label={`Remove ${track.title} from saved tracks`}
                className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isDownloading}
              onClick={() => onDownload(track)}
              aria-label={`Save ${track.title} for offline listening`}
              className="y2k-action-btn inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isDownloading ? `${downloadProgress}%` : 'Save'}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

export default TrackRackItem;
