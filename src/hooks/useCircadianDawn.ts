import { useCallback, useEffect, useState } from 'react';
import type { CircadianSettings, ThemeMode } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';

const CIRCADIAN_KEY = 'still-circadian-settings-v1';

const DEFAULT_SETTINGS: CircadianSettings = {
  autoThemeEnabled: false,
  bedtime: '22:00',
  wakeTime: '07:00',
  dawnAlarmEnabled: false,
  dawnRampMinutes: 20,
};

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function isNightWindow(nowMin: number, bedtime: string, wakeTime: string): boolean {
  const bed = toMinutes(bedtime);
  const wake = toMinutes(wakeTime);
  if (bed > wake) {
    return nowMin >= bed || nowMin < wake;
  }
  return nowMin >= bed && nowMin < wake;
}

export function useCircadianDawn(setSpecificTheme: (mode: ThemeMode) => void) {
  const [settings, setSettings] = useState<CircadianSettings>(() => {
    if (typeof window === 'undefined') return DEFAULT_SETTINGS;
    try {
      const raw = window.localStorage.getItem(CIRCADIAN_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CircadianSettings>;
        return { ...DEFAULT_SETTINGS, ...parsed };
      }
    } catch {
      // Fallback
    }
    return DEFAULT_SETTINGS;
  });

  const [dawnPreviewActive, setDawnPreviewActive] = useState<boolean>(false);
  const [dawnProgress, setDawnProgress] = useState<number>(0);

  useEffect(() => {
    window.localStorage.setItem(CIRCADIAN_KEY, JSON.stringify(settings));
  }, [settings]);

  // Automatic bedtime/wake polarity schedule
  useEffect(() => {
    if (!settings.autoThemeEnabled) return undefined;

    const evaluate = () => {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const shouldBeNightly = isNightWindow(nowMin, settings.bedtime, settings.wakeTime);
      setSpecificTheme(shouldBeNightly ? 'dark' : 'light');
    };

    evaluate();
    const timer = window.setInterval(evaluate, 30000);
    return () => window.clearInterval(timer);
  }, [settings.autoThemeEnabled, settings.bedtime, settings.wakeTime, setSpecificTheme]);

  const toggleAutoTheme = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setSettings((prev) => ({ ...prev, autoThemeEnabled: !prev.autoThemeEnabled }));
  }, []);

  const setBedtime = useCallback((bedtime: string) => {
    setSettings((prev) => ({ ...prev, bedtime }));
  }, []);

  const setWakeTime = useCallback((wakeTime: string) => {
    setSettings((prev) => ({ ...prev, wakeTime }));
  }, []);

  const toggleDawnAlarm = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setSettings((prev) => ({ ...prev, dawnAlarmEnabled: !prev.dawnAlarmEnabled }));
  }, []);

  const setDawnRampMinutes = useCallback((minutes: number) => {
    sleepAudioEngine.playMechanicalClick('normal');
    setSettings((prev) => ({ ...prev, dawnRampMinutes: minutes }));
  }, []);

  const stopDawnPreview = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('normal');
    sleepAudioEngine.stopDawnTone();
    setDawnPreviewActive(false);
    setDawnProgress(0);
  }, []);

  const startDawnPreview = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('heavy');
    if (dawnPreviewActive) {
      stopDawnPreview();
      return;
    }
    setDawnPreviewActive(true);
    setDawnProgress(0);
    let flipped = false;

    sleepAudioEngine.startDawnTone(15, (pct) => {
      setDawnProgress(pct);
      if (pct >= 50 && !flipped) {
        flipped = true;
        setSpecificTheme('light');
      }
      if (pct >= 100) {
        setDawnPreviewActive(false);
      }
    });
  }, [dawnPreviewActive, stopDawnPreview, setSpecificTheme]);

  return {
    circadian: settings,
    dawnPreviewActive,
    dawnProgress,
    toggleAutoTheme,
    setBedtime,
    setWakeTime,
    toggleDawnAlarm,
    setDawnRampMinutes,
    startDawnPreview,
    stopDawnPreview,
  };
}
