import React, { useRef, useState } from 'react';
import { Move } from 'lucide-react';
import type { MixerLevels } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';

interface XYMorphPadProps {
  readonly levels: MixerLevels;
  readonly onBlendChange: (next: MixerLevels) => void;
  readonly compact?: boolean;
}

const ANCHORS = {
  rain: { x: 0.5, y: 0.08 },
  brown: { x: 0.12, y: 0.88 },
  hearth: { x: 0.88, y: 0.88 },
} as const;

function coordsToBlend(nx: number, ny: number): MixerLevels {
  const x = Math.max(0, Math.min(1, nx));
  const y = Math.max(0, Math.min(1, ny));

  const dRain = Math.hypot(x - ANCHORS.rain.x, y - ANCHORS.rain.y);
  const dBrown = Math.hypot(x - ANCHORS.brown.x, y - ANCHORS.brown.y);
  const dHearth = Math.hypot(x - ANCHORS.hearth.x, y - ANCHORS.hearth.y);

  const toLevel = (dist: number) => Math.max(0, Math.min(1, Number((1 - dist / 0.92).toFixed(2))));

  return {
    rain: toLevel(dRain),
    brown: toLevel(dBrown),
    hearth: toLevel(dHearth),
  };
}

function blendToCoords(levels: MixerLevels): { x: number; y: number } {
  const sum = levels.rain + levels.brown + levels.hearth;
  if (sum < 0.02) {
    return { x: 0.5, y: 0.52 };
  }
  const x =
    (levels.rain * ANCHORS.rain.x +
      levels.brown * ANCHORS.brown.x +
      levels.hearth * ANCHORS.hearth.x) /
    sum;
  const y =
    (levels.rain * ANCHORS.rain.y +
      levels.brown * ANCHORS.brown.y +
      levels.hearth * ANCHORS.hearth.y) /
    sum;
  return {
    x: Math.max(0.08, Math.min(0.92, x)),
    y: Math.max(0.08, Math.min(0.92, y)),
  };
}

export const XYMorphPad: React.FC<XYMorphPadProps> = ({
  levels,
  onBlendChange,
  compact = false,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const detentCellRef = useRef<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragCoords, setDragCoords] = useState<{ x: number; y: number } | null>(null);

  const hasActiveLayers = levels.rain + levels.brown + levels.hearth > 0.02;
  const puckCoords = isDragging && dragCoords ? dragCoords : blendToCoords(levels);

  const updateFromClientPos = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Math.max(0.06, Math.min(0.94, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.06, Math.min(0.94, (clientY - rect.top) / rect.height));
    setDragCoords({ x: nx, y: ny });

    const cellKey = `${Math.floor(nx * 5)}-${Math.floor(ny * 5)}`;
    if (detentCellRef.current !== cellKey) {
      detentCellRef.current = cellKey;
      sleepAudioEngine.playMechanicalClick('normal');
    }

    onBlendChange(coordsToBlend(nx, ny));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    setDragCoords(null);
    detentCellRef.current = '';
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = 0.08;
    let { x, y } = puckCoords;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      y = Math.max(0.06, y - step);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      y = Math.min(0.94, y + step);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      x = Math.max(0.06, x - step);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      x = Math.min(0.94, x + step);
    } else {
      return;
    }
    sleepAudioEngine.playMechanicalClick('normal');
    onBlendChange(coordsToBlend(x, y));
  };

  const rainPct = Math.round(levels.rain * 100);
  const brownPct = Math.round(levels.brown * 100);
  const hearthPct = Math.round(levels.hearth * 100);

  return (
    <div
      ref={padRef}
      role="slider"
      tabIndex={0}
      aria-label="2D Ambient Soundscape XY Morph Pad"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(puckCoords.x * 100)}
      aria-valuetext={`Rain ${rainPct}%, Brown ${brownPct}%, Hearth ${hearthPct}%`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`y2k-tray relative w-full cursor-crosshair select-none touch-none overflow-hidden rounded-[20px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
        compact ? 'h-44' : 'h-56'
      }`}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <polygon
          points="50,12 14,86 86,86"
          className={
            hasActiveLayers
              ? 'fill-led-amber/10 stroke-led-amber/40 dark:fill-night-led-amber/10 dark:stroke-night-led-amber/35'
              : 'fill-none stroke-hairline/55 dark:stroke-night-hairline/65'
          }
          strokeWidth="0.7"
          strokeDasharray="2.5 2.5"
        />
        <line
          x1="50"
          y1="8"
          x2="50"
          y2="92"
          className="stroke-hairline/35 dark:stroke-night-hairline/45"
          strokeWidth="0.5"
        />
        <line
          x1="10"
          y1="52"
          x2="90"
          y2="52"
          className="stroke-hairline/35 dark:stroke-night-hairline/45"
          strokeWidth="0.5"
        />
      </svg>

      <div className="pointer-events-none absolute inset-x-0 top-2.5 flex justify-center">
        <span className={rainPct > 5 ? 'y2k-chip' : 'y2k-chip-idle'}>RAIN {rainPct}</span>
      </div>

      <div className="pointer-events-none absolute bottom-2.5 left-3">
        <span className={brownPct > 5 ? 'y2k-chip' : 'y2k-chip-idle'}>BROWN {brownPct}</span>
      </div>

      <div className="pointer-events-none absolute bottom-2.5 right-3">
        <span className={hearthPct > 5 ? 'y2k-chip' : 'y2k-chip-idle'}>HEARTH {hearthPct}</span>
      </div>

      <div
        aria-hidden="true"
        style={{
          left: `${(puckCoords.x * 100).toFixed(1)}%`,
          top: `${(puckCoords.y * 100).toFixed(1)}%`,
        }}
        className={`y2k-tile pointer-events-none absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full ${
          isDragging ? 'scale-105 transition-none' : 'transition-all duration-200'
        } ${hasActiveLayers ? 'y2k-accent-text' : 'y2k-text-secondary'}`}
      >
        <Move className="h-4 w-4" />
      </div>
    </div>
  );
};

export default XYMorphPad;
