import React, { useEffect, useRef } from 'react';
import type { ContentCategory } from '../types/sleep';

export interface PlayerMediaStageProps {
  readonly category: ContentCategory;
  readonly isSpinning: boolean;
  readonly className?: string;
}

export interface CassetteMiniGlyphProps {
  readonly className?: string;
}

const CD_TARGET_DEG_PER_SEC = 400; // 1 turn / 0.9s (ANIMATION.md / FULL-PLAYER-BUILD.md §5)
const REEL_TARGET_DEG_PER_SEC = 300; // 1 turn / 1.2s
const STOP_EASE_SEC = 0.6;
const START_EASE_SEC = 0.35;

export const CassetteMiniGlyph: React.FC<CassetteMiniGlyphProps> = ({ className = '' }) => (
  <svg
    width="36"
    height="26"
    viewBox="0 0 36 26"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <rect
      x="1"
      y="1"
      width="34"
      height="24"
      rx="4"
      className="y2k-cassette-mini-shell"
      strokeWidth="1.2"
    />
    <rect
      x="6"
      y="6"
      width="24"
      height="11"
      rx="2.5"
      className="y2k-cassette-mini-window"
      strokeWidth="1"
    />
    <circle
      cx="13"
      cy="11.5"
      r="3.2"
      className="y2k-cassette-mini-reel"
      strokeWidth="1.2"
    />
    <circle
      cx="23"
      cy="11.5"
      r="3.2"
      className="y2k-cassette-mini-reel"
      strokeWidth="1.2"
    />
    <path
      d="M10 21h16"
      className="y2k-cassette-mini-tape"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

export const PlayerMediaStage: React.FC<PlayerMediaStageProps> = ({
  category,
  isSpinning,
  className = '',
}) => {
  const isCassette = category === 'broadcast';
  const discRef = useRef<HTMLDivElement | null>(null);
  const leftReelRef = useRef<SVGGElement | null>(null);
  const rightReelRef = useRef<SVGGElement | null>(null);

  const angleRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);
  const spinningRef = useRef<boolean>(isSpinning);

  useEffect(() => {
    spinningRef.current = isSpinning;
  }, [isSpinning]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      velocityRef.current = 0;
      return undefined;
    }

    const targetSpeed = isCassette ? REEL_TARGET_DEG_PER_SEC : CD_TARGET_DEG_PER_SEC;
    const accel = targetSpeed / START_EASE_SEC;
    const decel = targetSpeed / STOP_EASE_SEC;

    let rafId = 0;
    let lastTime: number | null = null;

    const applyAngle = (deg: number) => {
      const rot = `rotate(${deg.toFixed(2)}deg)`;
      if (isCassette) {
        if (leftReelRef.current) leftReelRef.current.style.transform = rot;
        if (rightReelRef.current) rightReelRef.current.style.transform = rot;
      } else if (discRef.current) {
        discRef.current.style.transform = rot;
      }
    };

    const tick = (now: number) => {
      const rawDt = lastTime === null ? 0 : (now - lastTime) / 1000;
      lastTime = now;
      // Only guard large background-tab jumps (>500ms); keep real-time frame deltas exact
      const dt = Math.min(0.5, Math.max(0, rawDt));
      const prevVel = velocityRef.current;

      if (spinningRef.current) {
        velocityRef.current = Math.min(targetSpeed, prevVel + accel * dt);
      } else {
        velocityRef.current = Math.max(0, prevVel - decel * dt);
      }

      if (velocityRef.current > 0.1 || prevVel > 0.1) {
        angleRef.current =
          (angleRef.current + (prevVel + velocityRef.current) * 0.5 * dt) % 360;
        applyAngle(angleRef.current);
      }

      if (spinningRef.current || velocityRef.current > 0.1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        velocityRef.current = 0;
      }
    };

    if (isSpinning || velocityRef.current > 0.1) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isSpinning, isCassette]);

  return (
    <div
      data-media-kind={isCassette ? 'cassette' : 'cd'}
      data-spin-state={isSpinning ? 'spinning' : 'paused'}
      className={`y2k-media-bay relative flex h-[84px] w-full items-center justify-center overflow-hidden rounded-[16px] sm:h-[92px] ${className}`}
    >
      {!isCassette ? (
        <>
          <div aria-hidden="true" className="y2k-media-wave pointer-events-none" />
          <div
            ref={discRef}
            data-testid="player-stage-disc"
            aria-hidden="true"
            className="y2k-stage-disc relative z-10 h-[66px] w-[66px] rounded-full will-change-transform sm:h-[72px] sm:w-[72px]"
          >
            {/* Optical spokes make rotation legible while preserving matte Y2K tone */}
            <span className="y2k-stage-disc-sheen pointer-events-none absolute inset-[2px] rounded-full" />
            <div className="y2k-stage-disc-hub">
              <div className="y2k-stage-disc-hole" />
            </div>
          </div>
        </>
      ) : (
        <svg
          width="116"
          height="62"
          viewBox="0 0 116 62"
          fill="none"
          aria-hidden="true"
          data-testid="player-stage-cassette"
          className="relative z-10"
        >
          <rect
            x="2"
            y="2"
            width="112"
            height="58"
            rx="8"
            className="y2k-cassette-shell"
            strokeWidth="1.4"
          />
          <rect
            x="14"
            y="12"
            width="88"
            height="28"
            rx="5"
            className="y2k-cassette-window"
            strokeWidth="1"
          />

          <g
            ref={leftReelRef}
            data-testid="cassette-reel-left"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            className="will-change-transform"
          >
            <circle cx="38" cy="26" r="10" className="y2k-cassette-reel-ring" strokeWidth="1.6" />
            <circle cx="38" cy="26" r="3" className="y2k-cassette-reel-core" />
            <path
              d="M38 18v16M30 26h16"
              className="y2k-cassette-reel-spoke"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </g>

          <g
            ref={rightReelRef}
            data-testid="cassette-reel-right"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            className="will-change-transform"
          >
            <circle cx="78" cy="26" r="10" className="y2k-cassette-reel-ring" strokeWidth="1.6" />
            <circle cx="78" cy="26" r="3" className="y2k-cassette-reel-core" />
            <path
              d="M78 18v16M70 26h16"
              className="y2k-cassette-reel-spoke"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </g>

          <path
            d="M24 51h68"
            className="y2k-cassette-tape-line"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
};

export default PlayerMediaStage;
