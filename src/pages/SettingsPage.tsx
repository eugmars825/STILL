import React, { useEffect, useRef, useState } from 'react';
import { EyeOff } from 'lucide-react';
import { CircadianDawnDeck } from '../components/CircadianDawnDeck';
import { LoadInOverlay } from '../components/LoadInOverlay';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { useSleepApp } from '../context/SleepAppContext';
import { UI_COPY } from '../data/mockData';
import { resolveLoadInMedia } from '../hooks/useSleepAudio';
import type { BedsideScreenMode, LoadInMedia, LoadInStyle } from '../types/sleep';
import { isNativeApp } from '../utils/nativePlatform';

interface SettingsPageProps {
  readonly className?: string;
}

const LOAD_IN_OPTIONS: ReadonlyArray<{ readonly value: LoadInStyle; readonly label: string }> = [
  { value: 'auto', label: 'AUTO' },
  { value: 'cd', label: 'CD' },
  { value: 'cassette', label: 'TAPE' },
  { value: 'off', label: 'OFF' },
];

const LOAD_IN_HELPERS: Record<LoadInStyle, string> = {
  auto: 'Matches the channel: CD for music and nature, tape for radio and stories.',
  cd: 'Always loads a CD.',
  cassette: 'Always loads a cassette.',
  off: 'Goes straight to the bedside clock.',
};

const BEDSIDE_SCREEN_OPTIONS: ReadonlyArray<{
  readonly value: BedsideScreenMode;
  readonly label: string;
}> = [
  { value: 'keep-on', label: 'KEEP ON' },
  { value: 'let-sleep', label: 'LET IT SLEEP' },
];

const NOOP = () => {};

export const SettingsPage: React.FC<SettingsPageProps> = ({ className = '' }) => {
  const {
    isExpandedPlus,
    currentTrack,
    openBedsideOnPlay,
    bedsideScreenMode,
    loadInStyle,
    hasYouTubePremium,
    limiterEnabled,
    acousticDescentEnabled,
    voiceCrossfadeEnabled,
    keyClickEnabled,
    circadian,
    dawnPreviewActive,
    dawnProgress,
    toggleOpenBedsideOnPlay,
    setBedsideScreenMode,
    setLoadInStyle,
    toggleYouTubePremium,
    toggleLimiter,
    toggleAcousticDescent,
    toggleVoiceCrossfade,
    toggleKeyClick,
    openBlindMode,
    toggleAutoTheme,
    setBedtime,
    setWakeTime,
    toggleDawnAlarm,
    setDawnRampMinutes,
    startDawnPreview,
  } = useSleepApp();

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [previewRun, setPreviewRun] = useState<{
    readonly id: number;
    readonly media: LoadInMedia;
    readonly channelLabel: string;
    readonly trackTitle: string;
  } | null>(null);

  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const nativeApp = isNativeApp();
  const wakeLockSupported = (typeof navigator !== 'undefined' && 'wakeLock' in navigator) || nativeApp;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReducedMotion(mq.matches);
    onChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const triggerSelectLoadIn = (next: LoadInStyle) => {
    setLoadInStyle(next);
    if (next === 'off' || prefersReducedMotion) {
      setPreviewRun(null);
      return;
    }
    const previewMedia = resolveLoadInMedia(next, currentTrack?.category ?? 'music');
    setPreviewRun({
      id: Date.now(),
      media: previewMedia,
      channelLabel: previewMedia === 'cassette' ? 'CH 10' : `CH ${currentTrack?.channelIndex ?? '01'}`,
      trackTitle:
        previewMedia === 'cassette'
          ? 'Tokyo Bookshop Rain Story'
          : currentTrack?.title ?? 'Sub-Zero Brown Drift',
    });
  };

  const handleRadioKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIndex = (index + 1) % LOAD_IN_OPTIONS.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIndex = (index - 1 + LOAD_IN_OPTIONS.length) % LOAD_IN_OPTIONS.length;
    }
    if (nextIndex !== null) {
      e.preventDefault();
      triggerSelectLoadIn(LOAD_IN_OPTIONS[nextIndex].value);
      radioRefs.current[nextIndex]?.focus();
    }
  };

  const loadInHelperText = prefersReducedMotion
    ? 'Animations are off because Reduce Motion is on.'
    : LOAD_IN_HELPERS[loadInStyle];

  return (
    /* All sizes: single column, max 720px, centred */
    <div className={`mx-auto w-full max-w-[720px] space-y-5 ${className}`}>
      <header className="max-w-prose space-y-1 px-1">
        <h1 className="y2k-heading text-[26px] leading-tight">
          {UI_COPY.settingsTitle}
        </h1>
        <p className="y2k-text-secondary text-sm">{UI_COPY.settingsSubtitle}</p>
      </header>

      <section
        aria-label="Bedside and Playback Defaults"
        className="y2k-card space-y-3 p-4 sm:p-5"
      >
        <h2 className="y2k-heading text-base">Playback &amp; bedside</h2>

        <div className="space-y-2.5">
          <div className="y2k-tray flex items-center justify-between gap-4 rounded-2xl px-3.5 py-2.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="y2k-text-primary text-[15px] font-semibold">
                Open Bedside screen on play
              </p>
              <p className="y2k-text-secondary text-xs sm:text-sm">
                Automatically dim into the alarm-clock screen when you press Start Tonight.
              </p>
            </div>
            <ToggleSwitch
              checked={openBedsideOnPlay}
              onChange={toggleOpenBedsideOnPlay}
              ariaLabel="Open Bedside screen on play"
            />
          </div>

          <div
            data-testid="youtube-premium-setting-row"
            className="y2k-tray flex items-center justify-between gap-4 rounded-2xl px-3.5 py-2.5"
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="y2k-text-primary text-[15px] font-semibold">
                YouTube Premium
              </p>
              <p className="y2k-text-secondary text-xs sm:text-sm">
                Prioritize Open in YouTube with STILL&apos;s background sleep timer. Leave off for
                Free YouTube to keep Bedside × YouTube primary.
              </p>
            </div>
            <ToggleSwitch
              checked={hasYouTubePremium}
              onChange={toggleYouTubePremium}
              ariaLabel="YouTube Premium"
            />
          </div>

          {/* Loading animation 4-option radiogroup + silent preview (ANIMATION.md §8) */}
          <div className="y2k-tray space-y-2.5 rounded-2xl px-3.5 py-3">
            <div className="space-y-0.5">
              <p className="y2k-text-primary text-[15px] font-semibold">
                Loading animation
              </p>
              <p className="y2k-text-secondary text-xs sm:text-sm">
                Play a short CD or cassette load-in when you start tonight&apos;s sound.
              </p>
            </div>

            <div
              role="radiogroup"
              aria-label="Loading animation"
              className="y2k-tray grid grid-cols-4 gap-1.5 rounded-[18px] p-[5px]"
            >
              {LOAD_IN_OPTIONS.map((opt, idx) => {
                const isSelected = loadInStyle === opt.value;
                return (
                  <button
                    key={opt.value}
                    ref={(el) => {
                      radioRefs.current[idx] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => triggerSelectLoadIn(opt.value)}
                    onKeyDown={(e) => handleRadioKeyDown(e, idx)}
                    className={`cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
                      isSelected ? 'y2k-seg-btn-active' : 'y2k-seg-btn'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <p className="y2k-text-secondary text-xs sm:text-sm">{loadInHelperText}</p>

            {previewRun && loadInStyle !== 'off' && !prefersReducedMotion ? (
              <div className="flex justify-center pt-1">
                <div className="h-[160px] w-[240px] m3-exp:h-[200px] m3-exp:w-[360px]">
                  <LoadInOverlay
                    key={previewRun.id}
                    runId={previewRun.id}
                    mode="preview"
                    media={previewRun.media}
                    layout={isExpandedPlus ? 'wide' : 'portrait'}
                    channelLabel={previewRun.channelLabel}
                    trackTitle={previewRun.trackTitle}
                    keyClickEnabled={false}
                    showClockHandoff={false}
                    onAudioStart={NOOP}
                    onDone={NOOP}
                  />
                </div>
              </div>
            ) : null}
          </div>

          {/* Appendix A2: Bedside screen Wake Lock setting (hidden cleanly if unsupported) */}
          {wakeLockSupported ? (
            <div className="y2k-tray space-y-2 rounded-2xl px-3.5 py-3">
              <div className="space-y-0.5">
                <p className="y2k-text-primary text-[15px] font-semibold">Bedside screen</p>
                <p className="y2k-text-secondary text-xs sm:text-sm">
                  Keep the alarm clock visible overnight or let your device sleep normally.
                </p>
              </div>
              <div
                role="radiogroup"
                aria-label="Bedside screen"
                className="y2k-tray grid grid-cols-2 gap-1.5 rounded-[18px] p-[5px]"
              >
                {BEDSIDE_SCREEN_OPTIONS.map((opt) => {
                  const isSelected = bedsideScreenMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setBedsideScreenMode(opt.value)}
                      className={`cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-led-amber dark:focus-visible:ring-night-led-amber ${
                        isSelected ? 'y2k-seg-btn-active' : 'y2k-seg-btn'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="y2k-tray flex items-center justify-between gap-4 rounded-2xl px-3.5 py-2.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="y2k-text-primary text-[15px] font-semibold">Steady volume</p>
              <p className="y2k-text-secondary text-xs sm:text-sm">
                Smooths out sudden loud sounds so nothing jolts you awake.
              </p>
            </div>
            <ToggleSwitch
              checked={limiterEnabled}
              onChange={toggleLimiter}
              ariaLabel="Steady volume"
            />
          </div>

          <div className="y2k-tray flex items-center justify-between gap-4 rounded-2xl px-3.5 py-2.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="y2k-text-primary text-[15px] font-semibold">Gentle fade-out</p>
              <p className="y2k-text-secondary text-xs sm:text-sm">
                Slowly softens audio tone and volume as your sleep timer nears the end.
              </p>
            </div>
            <ToggleSwitch
              checked={acousticDescentEnabled}
              onChange={toggleAcousticDescent}
              ariaLabel="Gentle fade-out"
            />
          </div>

          <div className="y2k-tray flex items-center justify-between gap-4 rounded-2xl px-3.5 py-2.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="y2k-text-primary text-[15px] font-semibold">Fade voice into rain</p>
              <p className="y2k-text-secondary text-xs sm:text-sm">
                Gradually fades spoken radio or stories into soft rain and warm brown noise.
              </p>
            </div>
            <ToggleSwitch
              checked={voiceCrossfadeEnabled}
              onChange={toggleVoiceCrossfade}
              ariaLabel="Fade voice into rain"
            />
          </div>

          <div className="y2k-tray flex items-center justify-between gap-4 rounded-2xl px-3.5 py-2.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="y2k-text-primary text-[15px] font-semibold">Button click sound</p>
              <p className="y2k-text-secondary text-xs sm:text-sm">
                Plays a soft plastic tick when you press controls.
              </p>
            </div>
            <ToggleSwitch
              checked={keyClickEnabled}
              onChange={toggleKeyClick}
              ariaLabel="Button click sound"
            />
          </div>
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={openBlindMode}
            className="y2k-action-btn inline-flex min-h-[48px] cursor-pointer items-center gap-2 px-5 text-sm font-semibold"
          >
            <EyeOff className="h-4 w-4" />
            <span>Open bedside screen now</span>
          </button>
        </div>
      </section>

      <CircadianDawnDeck
        settings={circadian}
        dawnPreviewActive={dawnPreviewActive}
        dawnProgress={dawnProgress}
        onToggleAutoTheme={toggleAutoTheme}
        onBedtimeChange={setBedtime}
        onWakeTimeChange={setWakeTime}
        onToggleDawnAlarm={toggleDawnAlarm}
        onSelectDawnRamp={setDawnRampMinutes}
        onToggleDawnPreview={startDawnPreview}
      />

    </div>
  );
};

export default SettingsPage;
