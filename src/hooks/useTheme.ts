import { useEffect, useRef, useState } from 'react';
import type { ThemeMode } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';

const THEME_STORAGE_KEY = 'still-theme-polarity-v1';
const AERO_CHIME_DAY_KEY = 'still-aero-chime-day-v1';

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });
  const hasMountedRef = useRef<boolean>(false);

  useEffect(() => {
    const applyTheme = () => {
      const root = document.documentElement;
      const isNight = theme === 'dark';
      root.setAttribute('data-theme', isNight ? 'nightly' : 'lightly');
      if (isNight) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', isNight ? '#0A0A0C' : '#EAF6F8');
      }
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    };

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      applyTheme();
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isVisible =
      typeof document !== 'undefined' && document.visibilityState === 'visible';

    if (typeof document.startViewTransition === 'function' && !prefersReduced && isVisible) {
      try {
        const vt = document.startViewTransition(applyTheme);
        vt?.ready?.catch(() => {});
        vt?.finished?.catch(() => {});
        vt?.updateCallbackDone?.catch(() => {});
        return;
      } catch {
        // Fallback below
      }
    }
    applyTheme();
  }, [theme]);

  // Optional 0.6s soft Frutiger Aero chime on first open of the day in Lightly mode (never in Nightly)
  useEffect(() => {
    if (theme !== 'light' || typeof window === 'undefined') return;
    const today = new Date().toISOString().slice(0, 10);
    if (window.localStorage.getItem(AERO_CHIME_DAY_KEY) === today) return;

    const triggerOnce = () => {
      if (window.localStorage.getItem(AERO_CHIME_DAY_KEY) === today) return;
      window.localStorage.setItem(AERO_CHIME_DAY_KEY, today);
      sleepAudioEngine.playAeroDayChime();
      window.removeEventListener('pointerdown', triggerOnce);
    };

    window.addEventListener('pointerdown', triggerOnce, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', triggerOnce);
  }, [theme]);

  const toggleTheme = () => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const setSpecificTheme = (next: ThemeMode) => {
    if (next === theme) return;
    sleepAudioEngine.playMechanicalClick('toggle');
    setTheme(next);
  };

  return {
    theme,
    isNightly: theme === 'dark',
    toggleTheme,
    setSpecificTheme,
  };
}
