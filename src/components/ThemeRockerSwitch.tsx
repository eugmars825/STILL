import React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types/sleep';

interface ThemeRockerSwitchProps {
  readonly theme: ThemeMode;
  readonly onToggle: () => void;
  readonly onSelectTheme?: (mode: ThemeMode) => void;
  readonly className?: string;
}

export const ThemeRockerSwitch: React.FC<ThemeRockerSwitchProps> = ({
  theme,
  onToggle,
  onSelectTheme,
  className = '',
}) => {
  const isNightly = theme === 'dark';

  const handleLightClick = () => {
    if (onSelectTheme) {
      onSelectTheme('light');
    } else if (isNightly) {
      onToggle();
    }
  };

  const handleNightClick = () => {
    if (onSelectTheme) {
      onSelectTheme('dark');
    } else if (!isNightly) {
      onToggle();
    }
  };

  return (
    <div
      role="group"
      aria-label="Theme switch: Lightly or Nightly"
      className={`y2k-tray inline-flex shrink-0 items-center rounded-full p-[3px] ${className}`}
    >
      <button
        type="button"
        onClick={handleLightClick}
        aria-pressed={!isNightly}
        aria-label="Lightly mode"
        title="Lightly (Day)"
        className={`flex h-12 w-12 cursor-pointer items-center justify-center rounded-full transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
          !isNightly
            ? 'y2k-tile text-led-sage'
            : 'text-ink-muted hover:text-ink dark:text-night-ink-muted dark:hover:text-night-ink'
        }`}
      >
        <Sun className="h-[18px] w-[18px]" strokeWidth={2} />
      </button>

      <button
        type="button"
        onClick={handleNightClick}
        aria-pressed={isNightly}
        aria-label="Nightly mode"
        title="Nightly (Bedside)"
        className={`flex h-12 w-12 cursor-pointer items-center justify-center rounded-full transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
          isNightly
            ? 'y2k-tile text-night-led-amber'
            : 'text-ink-muted hover:text-ink dark:text-night-ink-muted dark:hover:text-night-ink'
        }`}
      >
        <Moon className="h-[18px] w-[18px]" strokeWidth={2} />
      </button>
    </div>
  );
};

export default ThemeRockerSwitch;
