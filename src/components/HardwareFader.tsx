import React from 'react';

export interface HardwareFaderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (next: number) => void;
  ariaLabel: string;
  ariaValueText?: string;
  variant?: 'default' | 'bedside';
  showGrip?: boolean;
  className?: string;
}

export const HardwareFader: React.FC<HardwareFaderProps> = ({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  ariaLabel,
  ariaValueText,
  variant = 'default',
  showGrip = true,
  className = '',
}) => {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 100;
  const safeVal = Number.isFinite(value)
    ? Math.max(safeMin, Math.min(safeMax, value))
    : safeMin;
  const pct = ((safeVal - safeMin) / (safeMax - safeMin)) * 100;

  const isBedside = variant === 'bedside';

  const handleRangeEvent = (e: React.FormEvent<HTMLInputElement>) => {
    const parsed = Number(e.currentTarget.value);
    if (Number.isFinite(parsed)) {
      onChange(parsed);
    }
  };

  return (
    <div className={`y2k-fader-wrap relative -my-1.5 flex h-12 w-full items-center select-none ${className}`}>
      {/* Visual 6px hardware track */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 right-0 top-1/2 h-[6px] -translate-y-1/2 rounded-full ${
          isBedside ? 'y2k-fader-bedside-track' : 'y2k-fader-track'
        }`}
      />
      {/* Visual active fill */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-1/2 h-[6px] -translate-y-1/2 rounded-full ${
          isBedside ? 'y2k-fader-bedside-fill' : 'y2k-fader-fill'
        }`}
        style={{ width: `${pct}%` }}
      />
      {/* Visual 36x22px pill thumb */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 flex h-[22px] w-[36px] -translate-y-1/2 items-center justify-center rounded-full ${
          isBedside ? 'y2k-fader-bedside-thumb' : 'y2k-fader-thumb'
        }`}
        style={{ left: `calc(${pct}% - ${pct * 0.36}px)` }}
      >
        {showGrip && !isBedside && (
          <span className="y2k-fader-grip h-[2px] w-[14px] rounded-full" />
        )}
      </div>

      {/* Accessible transparent native range overlay (zero white UA background) */}
      <input
        type="range"
        min={safeMin}
        max={safeMax}
        step={step}
        value={safeVal}
        aria-label={ariaLabel}
        aria-valuetext={ariaValueText}
        onInput={handleRangeEvent}
        onChange={handleRangeEvent}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent opacity-0 focus-visible:outline-none"
      />
    </div>
  );
};
