import React from 'react';
import { Link } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { APP_BRAND } from '../data/mockData';
import type { ThemeMode } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';
import { StillAppIcon } from './StillAppIcon';
import { ThemeRockerSwitch } from './ThemeRockerSwitch';

interface TopConsoleBarProps {
  readonly theme: ThemeMode;
  readonly onToggleTheme: () => void;
  readonly onSelectTheme: (mode: ThemeMode) => void;
  readonly isOnline: boolean;
  readonly hideWordmark?: boolean;
}

export const TopConsoleBar: React.FC<TopConsoleBarProps> = ({
  theme,
  onToggleTheme,
  onSelectTheme,
  isOnline,
  hideWordmark = false,
}) => {
  return (
    <header className="y2k-header sticky top-0 z-30">
      <div className="mx-auto flex max-w-[1440px] flex-nowrap items-center justify-between gap-2 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] m3-md:px-6 m3-exp:ml-0 m3-exp:mr-auto short:py-1.5">
        {hideWordmark ? (
          <div aria-hidden="true" className="min-h-[48px]" />
        ) : (
          <Link
            to="/"
            onClick={() => sleepAudioEngine.playMechanicalClick('normal')}
            className="group inline-flex min-h-[48px] min-w-[48px] items-center gap-2.5 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
          >
            <StillAppIcon size="sm" className="m3-md:hidden short:hidden" />
            <span className="y2k-wordmark relative text-[20px] leading-none">
              {APP_BRAND.wordmark}
              <svg
                width="9"
                height="9"
                viewBox="0 0 10 10"
                aria-hidden="true"
                className="y2k-sparkle pointer-events-none absolute -right-[11px] -top-[4px]"
              >
                <path d="M5 0 L6 4 L10 5 L6 6 L5 10 L4 6 L0 5 L4 4 Z" />
              </svg>
            </span>
          </Link>
        )}

        <div className="flex shrink-0 flex-nowrap items-center gap-2.5">
          {!isOnline ? (
            <span
              role="status"
              aria-label="Network status: Offline"
              className="y2k-chip"
            >
              <WifiOff className="h-3 w-3" />
              <span>OFFLINE</span>
            </span>
          ) : null}

          <ThemeRockerSwitch
            theme={theme}
            onToggle={onToggleTheme}
            onSelectTheme={onSelectTheme}
          />
        </div>
      </div>
    </header>
  );
};

export default TopConsoleBar;
