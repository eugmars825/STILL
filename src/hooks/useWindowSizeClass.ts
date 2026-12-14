import { useEffect, useLayoutEffect, useState } from 'react';

export type WidthClass = 'compact' | 'medium' | 'expanded' | 'large' | 'xlarge';

export function getWidthClass(w: number): WidthClass {
  if (w < 600) return 'compact';
  if (w < 840) return 'medium';
  if (w < 1200) return 'expanded';
  if (w < 1600) return 'large';
  return 'xlarge';
}

export const isCompactHeight = (h: number): boolean => h < 480;

interface WindowSizeState {
  readonly widthClass: WidthClass;
  readonly isShort: boolean;
}

function readWindowSize(): WindowSizeState {
  if (typeof window === 'undefined') {
    return { widthClass: 'compact', isShort: false };
  }
  return {
    widthClass: getWidthClass(window.innerWidth),
    isShort: isCompactHeight(window.innerHeight),
  };
}

function syncRootAttributes(state: WindowSizeState): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-width', state.widthClass);
  root.setAttribute('data-short', String(state.isShort));
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function useWindowSizeClass() {
  const [size, setSize] = useState<WindowSizeState>(() => {
    const initial = readWindowSize();
    syncRootAttributes(initial);
    return initial;
  });

  useIsomorphicLayoutEffect(() => {
    syncRootAttributes(size);
  }, [size]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const queries = [
      window.matchMedia('(min-width: 600px)'),
      window.matchMedia('(min-width: 840px)'),
      window.matchMedia('(min-width: 1200px)'),
      window.matchMedia('(min-width: 1600px)'),
      window.matchMedia('(max-height: 479px)'),
    ];

    const handleChange = () => {
      const next = readWindowSize();
      syncRootAttributes(next);
      setSize((prev) =>
        prev.widthClass === next.widthClass && prev.isShort === next.isShort ? prev : next
      );
    };

    handleChange();

    for (const mq of queries) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', handleChange);
      } else {
        mq.addListener(handleChange);
      }
    }

    return () => {
      for (const mq of queries) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', handleChange);
        } else {
          mq.removeListener(handleChange);
        }
      }
    };
  }, []);

  const isMediumPlus = size.widthClass !== 'compact';
  const isExpandedPlus =
    size.widthClass === 'expanded' ||
    size.widthClass === 'large' ||
    size.widthClass === 'xlarge';
  const isLargePlus = size.widthClass === 'large' || size.widthClass === 'xlarge';
  const useRail = isMediumPlus || size.isShort;

  return {
    widthClass: size.widthClass,
    isShort: size.isShort,
    isMediumPlus,
    isExpandedPlus,
    isLargePlus,
    useRail,
  };
}
