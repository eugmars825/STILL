import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface LcdMarqueeProps {
  text: string;
  className?: string;
}

export const LcdMarquee: React.FC<LcdMarqueeProps> = ({ text, className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [overflowPx, setOverflowPx] = useState<number>(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useLayoutEffect(() => {
    let active = true;
    const measure = () => {
      if (!active) return;
      const box = containerRef.current;
      const span = textRef.current;
      if (!box || !span) return;
      const delta = Math.ceil(span.scrollWidth - box.clientWidth);
      setOverflowPx(delta > 2 ? delta : 0);
    };

    measure();
    const rafId = window.requestAnimationFrame(measure);

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      if (containerRef.current) ro.observe(containerRef.current);
      if (textRef.current) ro.observe(textRef.current);
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(measure);
    }

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [text]);

  const shouldScroll = overflowPx > 2 && !reducedMotion;

  // Web Animations API marquee: 40px/s scroll + 2s pause at each end (DESIGN.md §7)
  useEffect(() => {
    const span = textRef.current;
    if (!span || typeof span.animate !== 'function') return undefined;

    if (!shouldScroll) {
      return undefined;
    }

    const pauseMs = 2000;
    const panMs = Math.max(600, Math.round((overflowPx / 40) * 1000));
    const totalMs = pauseMs * 2 + panMs * 2;
    const shift = `translateX(-${overflowPx}px)`;

    const anim = span.animate(
      [
        { transform: 'translateX(0px)', offset: 0 },
        { transform: 'translateX(0px)', offset: pauseMs / totalMs },
        { transform: shift, offset: (pauseMs + panMs) / totalMs },
        { transform: shift, offset: (pauseMs * 2 + panMs) / totalMs },
        { transform: 'translateX(0px)', offset: 1 },
      ],
      {
        duration: totalMs,
        iterations: Infinity,
        easing: 'linear',
      }
    );

    return () => {
      anim.cancel();
    };
  }, [shouldScroll, overflowPx, text]);

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden whitespace-nowrap ${reducedMotion ? 'truncate' : ''} ${className}`}
      style={
        shouldScroll
          ? {
              maskImage: 'linear-gradient(90deg, #000 0%, #000 calc(100% - 10px), transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(90deg, #000 0%, #000 calc(100% - 10px), transparent 100%)',
            }
          : undefined
      }
      title={text}
    >
      <span
        ref={textRef}
        className={
          reducedMotion
            ? 'block w-full truncate'
            : 'inline-block whitespace-nowrap will-change-transform'
        }
      >
        {text}
      </span>
    </div>
  );
};
