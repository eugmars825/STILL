import { useCallback, useEffect, useRef, useState } from 'react';
import { COGNITIVE_SHUFFLE_WORDS } from '../data/mockData';
import type { ParkedThought, ThemeMode } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';

const THOUGHTS_KEY = 'still-parked-thoughts-v1';

export function useMindOffload(theme: ThemeMode = 'light') {
  const [shuffleActive, setShuffleActive] = useState<boolean>(false);
  const [wordIndex, setWordIndex] = useState<number>(0);
  const [shuffleSecondsLeft, setShuffleSecondsLeft] = useState<number>(8);
  const [voiceCueEnabled, setVoiceCueEnabled] = useState<boolean>(false);

  const [parkedThoughts, setParkedThoughts] = useState<ParkedThought[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(THOUGHTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ParkedThought[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback
    }
    return [];
  });

  const [thoughtsSealed, setThoughtsSealed] = useState<boolean>(true);
  const [morningDismissed, setMorningDismissed] = useState<boolean>(false);
  const prevThemeRef = useRef<ThemeMode>(theme);

  useEffect(() => {
    if (prevThemeRef.current === 'dark' && theme === 'light') {
      setMorningDismissed(false);
    }
    prevThemeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    window.localStorage.setItem(THOUGHTS_KEY, JSON.stringify(parkedThoughts));
  }, [parkedThoughts]);

  const currentWord = COGNITIVE_SHUFFLE_WORDS[wordIndex % COGNITIVE_SHUFFLE_WORDS.length];

  const speakQuietly = useCallback(
    (word: string) => {
      if (!voiceCueEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(word);
        utter.rate = 0.72;
        utter.pitch = 0.85;
        utter.volume = 0.35;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech synthesis errors
      }
    },
    [voiceCueEnabled]
  );

  useEffect(() => {
    if (!shuffleActive) return undefined;

    const tick = window.setInterval(() => {
      setShuffleSecondsLeft((prev) => {
        if (prev <= 1) {
          setWordIndex((idx) => {
            const next = (idx + 1) % COGNITIVE_SHUFFLE_WORDS.length;
            speakQuietly(COGNITIVE_SHUFFLE_WORDS[next]);
            return next;
          });
          return 8;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(tick);
  }, [shuffleActive, speakQuietly]);

  const toggleShuffle = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setShuffleActive((prev) => {
      const next = !prev;
      if (next) {
        setShuffleSecondsLeft(8);
        speakQuietly(currentWord);
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return next;
    });
  }, [currentWord, speakQuietly]);

  const nextWord = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('normal');
    setShuffleSecondsLeft(8);
    setWordIndex((idx) => {
      const next = (idx + 1) % COGNITIVE_SHUFFLE_WORDS.length;
      if (shuffleActive) speakQuietly(COGNITIVE_SHUFFLE_WORDS[next]);
      return next;
    });
  }, [shuffleActive, speakQuietly]);

  const toggleVoiceCue = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setVoiceCueEnabled((prev) => !prev);
  }, []);

  const parkThought = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    sleepAudioEngine.playMechanicalClick('heavy');
    const now = new Date();
    const stamp = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setParkedThoughts((prev) => [
      { id: `tht-${Date.now()}`, text: trimmed, createdAt: stamp },
      ...prev,
    ]);
    setThoughtsSealed(true);
    setMorningDismissed(false);
  }, []);

  const removeThought = useCallback((id: string) => {
    sleepAudioEngine.playMechanicalClick('toggle');
    setParkedThoughts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toggleSeal = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('normal');
    setThoughtsSealed((prev) => !prev);
  }, []);

  const dismissMorningUnseal = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('normal');
    setMorningDismissed(true);
  }, []);

  const clearThoughts = useCallback(() => {
    sleepAudioEngine.playMechanicalClick('heavy');
    setParkedThoughts([]);
    setMorningDismissed(false);
  }, []);

  return {
    shuffleActive,
    currentWord,
    shuffleSecondsLeft,
    voiceCueEnabled,
    parkedThoughts,
    thoughtsSealed,
    morningDismissed,
    toggleShuffle,
    nextWord,
    toggleVoiceCue,
    parkThought,
    removeThought,
    toggleSeal,
    dismissMorningUnseal,
    clearThoughts,
  };
}
