import { useEffect, useRef, useState } from 'react';
import type React from 'react';

const DRAG_THRESHOLD_PX = 5;

export function useHorizontalSwipe<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const downRef = useRef<boolean>(false);
  const movedRef = useRef<boolean>(false);
  const startXRef = useRef<number>(0);
  const startScrollRef = useRef<number>(0);

  // Convert vertical mouse wheel into horizontal scroll when strip overflows
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (e: React.PointerEvent<T>) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    const el = ref.current;
    if (!el) return;
    downRef.current = true;
    movedRef.current = false;
    startXRef.current = e.clientX;
    startScrollRef.current = el.scrollLeft;
  };

  const onPointerMove = (e: React.PointerEvent<T>) => {
    if (!downRef.current) return;
    const el = ref.current;
    if (!el) return;
    const dx = e.clientX - startXRef.current;

    if (!movedRef.current && Math.abs(dx) > DRAG_THRESHOLD_PX) {
      movedRef.current = true;
      setIsDragging(true);
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer cannot be captured
      }
    }

    if (movedRef.current) {
      el.scrollLeft = startScrollRef.current - dx;
    }
  };

  const finishDrag = (e: React.PointerEvent<T>) => {
    if (!downRef.current) return;
    downRef.current = false;
    setIsDragging(false);
    const el = ref.current;
    if (el && el.hasPointerCapture(e.pointerId)) {
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }
    if (movedRef.current) {
      window.setTimeout(() => {
        movedRef.current = false;
      }, 0);
    }
  };

  const onClickCapture = (e: React.MouseEvent<T>) => {
    if (movedRef.current) {
      e.preventDefault();
      e.stopPropagation();
      movedRef.current = false;
    }
  };

  return {
    ref,
    isDragging,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
      onClickCapture,
    },
  };
}
