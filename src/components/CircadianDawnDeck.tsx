import React from 'react';
import { MoonStar, Sunrise } from 'lucide-react';
import { DAWN_RAMP_OPTIONS } from '../data/mockData';
import type { CircadianSettings } from '../types/sleep';
import { ToggleSwitch } from './ToggleSwitch';

interface CircadianDawnDeckProps {
  readonly settings: CircadianSettings;
  readonly dawnPreviewActive: boolean;
  readonly dawnProgress: number;
  readonly onToggleAutoTheme: () => void;
  readonly onBedtimeChange: (time: string) => void;
  readonly onWakeTimeChange: (time: string) => void;
  readonly onToggleDawnAlarm: () => void;
  readonly onSelectDawnRamp: (minutes: number) => void;
  readonly onToggleDawnPreview: () => void;
}

export const CircadianDawnDeck: React.FC<CircadianDawnDeckProps> = ({
  settings,
  dawnPreviewActive,
  dawnProgress,
  onToggleAutoTheme,
  onBedtimeChange,
  onWakeTimeChange,
  onToggleDawnAlarm,
  onSelectDawnRamp,
  onToggleDawnPreview,
}) => {
  return (
    <section
      aria-label="Auto-Nightly Schedule and Gentle Dawn Alarm"
      className="y2k-card space-y-6 p-4 sm:p-5"
    >
      {/* Night Schedule */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MoonStar className="y2k-accent-text h-4 w-4" />
            <h3 className="y2k-heading text-base">Night schedule</h3>
          </div>
          <ToggleSwitch
            checked={settings.autoThemeEnabled}
            onChange={onToggleAutoTheme}
            ariaLabel="Enable automatic Nightly and Lightly theme schedule"
          />
        </div>

        <p className="y2k-text-secondary text-xs sm:text-sm">
          Automatically switches between Lightly and Nightly themes at bedtime and wake time.
        </p>

        <div className="still-dawn-time-grid">
          <label className="lcd flex min-h-[56px] flex-col justify-center gap-1 px-3 py-2.5">
            <span className="text-[11px] font-extrabold">BEDTIME</span>
            <input
              type="time"
              value={settings.bedtime}
              onChange={(e) => onBedtimeChange(e.target.value)}
              className="bg-transparent font-lcd text-lg font-extrabold tabular-nums text-current focus:outline-none"
            />
          </label>

          <label className="lcd flex min-h-[56px] flex-col justify-center gap-1 px-3 py-2.5">
            <span className="text-[11px] font-extrabold">WAKE TIME</span>
            <input
              type="time"
              value={settings.wakeTime}
              onChange={(e) => onWakeTimeChange(e.target.value)}
              className="bg-transparent font-lcd text-lg font-extrabold tabular-nums text-current focus:outline-none"
            />
          </label>
        </div>
      </div>

      {/* Gentle Dawn Alarm */}
      <div className="space-y-3.5 pt-1">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sunrise className="y2k-accent-text h-4 w-4" />
            <h3 className="y2k-heading text-base">Gentle dawn alarm</h3>
          </div>
          <ToggleSwitch
            checked={settings.dawnAlarmEnabled}
            onChange={onToggleDawnAlarm}
            ariaLabel="Enable Gentle Dawn Alarm"
          />
        </div>

        <p className="y2k-text-secondary text-xs sm:text-sm">
          Wakes you gently with a soft warm chord and transitions into Lightly mode.
        </p>

        <p className="y2k-text-secondary text-xs sm:text-sm">
          Works while STILL is open on screen. Keep bedside mode on overnight.
        </p>

        <div className="space-y-1.5">
          <span className="y2k-text-secondary block text-xs font-semibold">
            Wake fade length
          </span>
          <div className="y2k-tray grid grid-cols-3 gap-1.5 rounded-[16px] p-1">
            {DAWN_RAMP_OPTIONS.map((mins) => (
              <button
                key={mins}
                type="button"
                aria-pressed={settings.dawnRampMinutes === mins}
                onClick={() => onSelectDawnRamp(mins)}
                className={`cursor-pointer ${
                  settings.dawnRampMinutes === mins ? 'y2k-seg-btn-active' : 'y2k-seg-btn'
                }`}
              >
                {mins}M
              </button>
            ))}
          </div>
        </div>

        {dawnPreviewActive ? (
          <div className="y2k-fader-track h-2 w-full overflow-hidden rounded-full">
            <div
              style={{ width: `${dawnProgress}%` }}
              className="y2k-fader-fill h-full rounded-full transition-all duration-200"
            />
          </div>
        ) : null}

        <div>
          <button
            type="button"
            onClick={onToggleDawnPreview}
            className="y2k-action-btn inline-flex min-h-[48px] cursor-pointer items-center gap-2 px-5 text-xs font-semibold"
          >
            <Sunrise className="h-3.5 w-3.5" />
            <span>
              {dawnPreviewActive ? `Stop preview (${dawnProgress}%)` : 'Preview dawn (15s)'}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};

export default CircadianDawnDeck;
