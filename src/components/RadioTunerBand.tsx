import React, { useRef, useState } from 'react';
import { Radio } from 'lucide-react';
import { PLATFORM_SHORT_CODES } from '../data/mockData';
import type { SleepTrack } from '../types/sleep';

interface RadioTunerBandProps {
  readonly tracks: readonly SleepTrack[];
  readonly currentTrack: SleepTrack | undefined;
  readonly isPlaying: boolean;
  readonly onSweepTrack: (track: SleepTrack) => void;
}

export const RadioTunerBand: React.FC<RadioTunerBandProps> = ({
  tracks,
  currentTrack,
  isPlaying,
  onSweepTrack,
}) => {
  const scaleRef = useRef<HTMLDivElement | null>(null);
  const lastSweptIdRef = useRef<string | null>(null);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);

  if (tracks.length === 0) {
    return null;
  }

  const foundIndex = currentTrack
    ? tracks.findIndex((item) => item.id === currentTrack.id)
    : -1;
  const activeIndex = foundIndex >= 0 ? foundIndex : 0;
  const displayTrack = tracks[activeIndex];
  const needlePct =
    tracks.length <= 1 ? 50 : (activeIndex / (tracks.length - 1)) * 100;
  const primaryFreq = displayTrack.frequencyTag.split('·')[0]?.trim() ?? displayTrack.frequencyTag;

  const tuneByClientX = (clientX: number, forceTrigger = false) => {
    const el = scaleRef.current;
    if (!el || tracks.length === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx =
      tracks.length === 1
        ? 0
        : Math.max(0, Math.min(tracks.length - 1, Math.round(ratio * (tracks.length - 1))));
    const target = tracks[idx];
    if (!target) return;

    if (forceTrigger || lastSweptIdRef.current !== target.id) {
      lastSweptIdRef.current = target.id;
      onSweepTrack(target);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsScrubbing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    tuneByClientX(e.clientX, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    tuneByClientX(e.clientX, false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    setIsScrubbing(false);
    lastSweptIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = tracks[(activeIndex + 1) % tracks.length];
      if (next) onSweepTrack(next);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      const prev = tracks[(activeIndex - 1 + tracks.length) % tracks.length];
      if (prev) onSweepTrack(prev);
    }
  };

  return (
    <section
      aria-label="Analog Radio Frequency Tuner"
      className="space-y-2.5 rounded-[26px] bg-surface p-3.5 shadow-keycap transition-colors duration-200 dark:bg-night-surface dark:shadow-keycap-dark sm:p-4"
    >
      {/* Backlit Y2K Recessed LCD Readout */}
      <div
        className={`flex items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2 shadow-recessed transition-colors duration-200 dark:shadow-recessed-dark ${
          isPlaying && foundIndex >= 0
            ? 'bg-tonal-amber dark:bg-night-tonal-amber'
            : 'bg-recessed dark:bg-night-recessed'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Radio
            className={`h-4 w-4 shrink-0 ${
              isPlaying && foundIndex >= 0
                ? 'text-led-amber dark:text-night-led-amber'
                : 'text-ink-muted dark:text-night-ink-muted'
            }`}
          />
          <span
            className={`shrink-0 font-display text-sm font-bold tabular-nums sm:text-base ${
              isPlaying && foundIndex >= 0
                ? 'text-led-amber dark:text-night-led-amber'
                : 'text-ink dark:text-night-ink'
            }`}
          >
            CH {displayTrack.channelIndex}
          </span>
          <span className="hidden shrink-0 font-sans text-xs font-semibold uppercase tracking-wider text-ink-muted dark:text-night-ink-muted sm:inline">
            {primaryFreq} · {PLATFORM_SHORT_CODES[displayTrack.source]}
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-display text-xs font-semibold text-ink dark:text-night-ink sm:text-sm">
            {displayTrack.title}
          </span>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 font-sans text-xs font-semibold ${
              isPlaying && foundIndex >= 0
                ? 'bg-led-amber text-surface dark:bg-night-led-amber dark:text-night-canvas'
                : 'bg-surface/80 text-ink-muted dark:bg-night-surface/80 dark:text-night-ink-muted'
            }`}
          >
            {isPlaying && foundIndex >= 0 ? 'Tuned' : 'Dial'}
          </span>
        </div>
      </div>

      {/* Scrubbable Braun Analog Frequency Dial Scale */}
      <div
        ref={scaleRef}
        role="slider"
        tabIndex={0}
        aria-label="Sweep across radio sleep channels"
        aria-valuemin={1}
        aria-valuemax={tracks.length}
        aria-valuenow={activeIndex + 1}
        aria-valuetext={`Channel ${displayTrack.channelIndex}: ${displayTrack.title}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className="relative select-none touch-none rounded-2xl bg-recessed px-3 pb-2.5 pt-3 shadow-recessed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:bg-night-recessed dark:shadow-recessed-dark dark:focus-visible:ring-night-led-amber cursor-ew-resize"
      >
        <div className="relative h-9 w-full">
          {/* Fine background analog dial ticks */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1.5 flex items-end justify-between opacity-45"
          >
            {Array.from({ length: 25 }).map((_, tickIdx) => (
              <span
                key={tickIdx}
                className={`w-0.5 rounded-full bg-ink-muted dark:bg-night-ink-muted ${
                  tickIdx % 4 === 0 ? 'h-3' : 'h-1.5'
                }`}
              />
            ))}
          </div>

          {/* Station Channel Tick Markers */}
          <div className="pointer-events-none relative flex h-full items-end justify-between">
            {tracks.map((track, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <div key={track.id} className="flex flex-col items-center gap-1">
                  <span
                    className={`w-0.5 rounded-full transition-all duration-150 ${
                      isSelected
                        ? 'h-4 bg-led-amber dark:bg-night-led-amber'
                        : 'h-2.5 bg-hairline dark:bg-night-hairline'
                    }`}
                  />
                  <span
                    className={`font-sans text-xs font-semibold tabular-nums transition-colors duration-150 ${
                      isSelected
                        ? 'text-led-amber dark:text-night-led-amber'
                        : 'text-ink-muted dark:text-night-ink-muted'
                    }`}
                  >
                    {track.channelIndex}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Warm Amber Analog Tuning Needle */}
          <div
            aria-hidden="true"
            style={{ left: `${needlePct}%` }}
            className={`pointer-events-none absolute top-0 bottom-4 w-1 -translate-x-1/2 rounded-full bg-led-amber shadow-led-amber dark:bg-night-led-amber ${
              isScrubbing ? 'transition-none scale-y-110' : 'ease-m3 transition-all duration-200'
            }`}
          />
        </div>
      </div>
    </section>
  );
};

export default RadioTunerBand;
