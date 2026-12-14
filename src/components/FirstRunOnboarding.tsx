import React from 'react';
import { BookOpen, CloudRain, Music, Waves } from 'lucide-react';
import { APP_BRAND } from '../data/mockData';
import { sleepAudioEngine } from '../utils/audioEngine';
import { StillAppIcon } from './StillAppIcon';

export type SleepSoundPreference = 'rain' | 'noise' | 'stories' | 'music';

interface FirstRunOnboardingProps {
  readonly open: boolean;
  readonly onChoosePreference: (choice: SleepSoundPreference) => void;
}

const CHOICES: readonly {
  readonly id: SleepSoundPreference;
  readonly label: string;
  readonly sample: string;
  readonly Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'rain', label: 'Rain', sample: 'Kyoto Midnight Rain', Icon: CloudRain },
  { id: 'noise', label: 'Noise', sample: 'Sub-Zero Brown Drift', Icon: Waves },
  { id: 'stories', label: 'Stories', sample: 'Tokyo Bookshop Rain Story', Icon: BookOpen },
  { id: 'music', label: 'Music', sample: 'Slow Felt Piano', Icon: Music },
] as const;

export const FirstRunOnboarding: React.FC<FirstRunOnboardingProps> = ({
  open,
  onChoosePreference,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to STILL"
      className="y2k-player-sheet animate-overlay-fade fixed inset-0 z-50 flex min-h-[100dvh] flex-col items-center justify-center overflow-y-auto px-4 py-8 m3-md:px-6"
    >
      <div className="mx-auto w-full max-w-md space-y-7 text-center m3-md:max-w-[880px]">
        <div className="flex flex-col items-center gap-3">
          <StillAppIcon size="lg" />
          <span className="y2k-wordmark relative text-2xl leading-none">
            {APP_BRAND.wordmark}
            <svg
              width="9"
              height="9"
              viewBox="0 0 10 10"
              aria-hidden="true"
              className="y2k-sparkle pointer-events-none absolute -right-3 -top-1"
            >
              <path d="M5 0 L6 4 L10 5 L6 6 L5 10 L4 6 L0 5 L4 4 Z" />
            </svg>
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="y2k-heading text-2xl sm:text-[28px]">What helps you sleep?</h1>
          <p className="y2k-text-secondary text-sm sm:text-base">
            Pick one to set up your first channel. You can switch anytime.
          </p>
        </div>

        {/* Compact: 2x2 grid; Medium+: 4 in a row, max 880px centred */}
        <div className="grid grid-cols-2 gap-3 text-left m3-md:grid-cols-4 m3-md:gap-4">
          {CHOICES.map(({ id, label, sample, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                sleepAudioEngine.playMechanicalClick('heavy');
                onChoosePreference(id);
              }}
              className="y2k-card-sm group flex min-h-[124px] cursor-pointer flex-col justify-between p-4 transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber"
            >
              <span className="y2k-tray y2k-accent-text flex h-11 w-11 items-center justify-center rounded-2xl">
                <Icon className="h-5 w-5" />
              </span>
              <div className="space-y-0.5">
                <p className="y2k-heading text-base leading-tight">{label}</p>
                <p className="y2k-text-secondary line-clamp-2 text-xs">{sample}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default FirstRunOnboarding;
