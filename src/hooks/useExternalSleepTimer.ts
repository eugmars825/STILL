import { useEffect, useState } from 'react';
import {
  EXTERNAL_TIMER_EVENT,
  getExternalSleepTimerRemainingSec,
  getExternalTimerLabel,
} from '../utils/nativePlatform';

export interface ExternalSleepTimerState {
  /** "YouTube" or "Spotify" */
  readonly label: string;
  readonly remainingSec: number;
}

/**
 * Live state of the "Sleep timer for other apps" countdown (runs natively in
 * ExternalSleepTimerService). Null when no timer is running or on the web.
 */
export function useExternalSleepTimer(): ExternalSleepTimerState | null {
  const [state, setState] = useState<ExternalSleepTimerState | null>(null);

  useEffect(() => {
    const read = () => {
      const label = getExternalTimerLabel();
      if (!label) {
        setState(null);
        return;
      }
      const left = getExternalSleepTimerRemainingSec();
      if (left === null) {
        // Timer finished or was cancelled from the notification: forget the label.
        try {
          window.localStorage.removeItem('still-external-timer-label-v1');
        } catch {
          // Ignore storage errors
        }
        setState(null);
        return;
      }
      setState({ label, remainingSec: left });
    };
    read();
    const timer = window.setInterval(read, 1000);
    window.addEventListener(EXTERNAL_TIMER_EVENT, read);
    document.addEventListener('visibilitychange', read);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(EXTERNAL_TIMER_EVENT, read);
      document.removeEventListener('visibilitychange', read);
    };
  }, []);

  return state;
}
