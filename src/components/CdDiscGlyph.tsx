import React, { useEffect, useRef } from 'react';

export interface CdDiscGlyphProps {
  isSpinning: boolean;
  variant?: 'case' | 'icon';
  className?: string;
}

export const CdDiscGlyph: React.FC<CdDiscGlyphProps> = ({
  isSpinning,
  variant = 'case',
  className = '',
}) => {
  const rotorRef = useRef<HTMLDivElement | null>(null);
  const angleRef = useRef<number>(0);
  const velocityRef = useRef<number>(0); // deg/sec (45 deg/sec = 8s per rotation)
  const spinningRef = useRef<boolean>(isSpinning);

  useEffect(() => {
    spinningRef.current = isSpinning;
  }, [isSpinning]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      velocityRef.current = 0;
      return;
    }

    const TARGET_SPEED = 45; // 360deg / 8s
    const STOP_DECEL = TARGET_SPEED / 0.6; // ease to stop over 600ms

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (spinningRef.current) {
        // Gentle spin-up to 45 deg/s
        velocityRef.current = Math.min(TARGET_SPEED, velocityRef.current + TARGET_SPEED * 4 * dt);
      } else {
        // Smooth ease to stop over 600ms
        velocityRef.current = Math.max(0, velocityRef.current - STOP_DECEL * dt);
      }

      if (velocityRef.current > 0.05) {
        angleRef.current = (angleRef.current + velocityRef.current * dt) % 360;
        if (rotorRef.current) {
          rotorRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
        }
        rafId = window.requestAnimationFrame(tick);
      } else {
        velocityRef.current = 0;
      }
    };

    if (isSpinning || velocityRef.current > 0.05) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isSpinning]);

  if (variant === 'icon') {
    return (
      <div
        ref={rotorRef}
        aria-hidden="true"
        className={`inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center will-change-transform ${className}`}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="3.5" stroke="currentColor" strokeWidth="1.6" />
          <path d="M12 2.4V5.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity="0.55" />
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={rotorRef}
      aria-hidden="true"
      className={`y2k-cd-disc relative will-change-transform ${className}`}
    >
      {/* Subtle optical spindle sheen so rotation is gently legible */}
      <span className="pointer-events-none absolute inset-[2px] rounded-full opacity-35 bg-[conic-gradient(from_20deg,transparent_0deg,currentColor_24deg,transparent_64deg,transparent_180deg,currentColor_204deg,transparent_244deg)]" />
      <div className="y2k-cd-ring relative z-10">
        <div className="y2k-cd-hole" />
      </div>
    </div>
  );
};
