import React, { useState } from 'react';
import { BookmarkPlus, Grid2x2, RotateCcw, Sliders } from 'lucide-react';
import { MIXER_LAYERS } from '../data/mockData';
import type { BedtimeRecipe, MixerLayerId, MixerLevels } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';
import { HardwareFader } from './HardwareFader';
import { XYMorphPad } from './XYMorphPad';

interface AmbientMixerDeckProps {
  readonly levels: MixerLevels;
  readonly activeLayerCount: number;
  readonly isSpotifyActive?: boolean;
  readonly recipes: readonly BedtimeRecipe[];
  readonly onLayerChange: (id: MixerLayerId, value: number) => void;
  readonly onBlendChange?: (next: MixerLevels) => void;
  readonly onApplyRecipe: (recipe: BedtimeRecipe) => void;
  readonly onSaveRecipe: (name: string) => void;
  readonly onReset: () => void;
  readonly compact?: boolean;
}

export const AmbientMixerDeck: React.FC<AmbientMixerDeckProps> = ({
  levels,
  activeLayerCount,
  isSpotifyActive = false,
  recipes,
  onLayerChange,
  onBlendChange,
  onApplyRecipe,
  onSaveRecipe,
  onReset,
  compact = false,
}) => {
  const [recipeName, setRecipeName] = useState<string>('');
  const [mode, setMode] = useState<'xy' | 'faders'>('xy');

  const handleBlend = (next: MixerLevels) => {
    if (onBlendChange) {
      onBlendChange(next);
      return;
    }
    onLayerChange('rain', next.rain);
    onLayerChange('brown', next.brown);
    onLayerChange('hearth', next.hearth);
  };

  const handleModeSwitch = (nextMode: 'xy' | 'faders') => {
    if (nextMode === mode) return;
    sleepAudioEngine.playMechanicalClick('toggle');
    setMode(nextMode);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipeName.trim()) return;
    onSaveRecipe(recipeName);
    setRecipeName('');
  };

  return (
    <section aria-label="Multi-Layer Sleep Soundscape Mixer" className="y2k-card p-4 sm:p-5">
      <div className="mb-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Sliders className="y2k-accent-text h-4 w-4 shrink-0" />
            <h2 className="y2k-heading truncate text-base">Ambient layer mixer</h2>
          </div>

          <span
            className={`shrink-0 ${
              !isSpotifyActive && activeLayerCount > 0 ? 'y2k-chip' : 'y2k-chip-idle'
            }`}
          >
            {isSpotifyActive ? 'OFF FOR SPOTIFY' : `${activeLayerCount}/3 ON`}
          </span>
        </div>

        <div
          data-testid="mixer-mode-row"
          className="flex flex-nowrap items-center justify-between gap-2"
        >
          <div className="y2k-tray inline-flex shrink-0 items-center gap-1 rounded-full p-1">
            <button
              type="button"
              onClick={() => handleModeSwitch('xy')}
              className={`inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-all sm:px-3.5 ${
                mode === 'xy' ? 'y2k-chip !h-12' : 'y2k-text-secondary'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5 shrink-0" />
              <span>XY Pad</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('faders')}
              className={`inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-all sm:px-3.5 ${
                mode === 'faders' ? 'y2k-chip !h-12' : 'y2k-text-secondary'
              }`}
            >
              <Sliders className="h-3.5 w-3.5 shrink-0" />
              <span>3 Sliders</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isSpotifyActive || activeLayerCount === 0}
            onClick={onReset}
            title="Zero all ambient mixer layers"
            aria-label="Zero all ambient mixer layers"
            className="y2k-action-muted inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center gap-1.5 !px-0 font-lcd text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:!px-3.5"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">ZERO</span>
          </button>
        </div>
      </div>

      {isSpotifyActive ? (
        <p className="y2k-text-secondary mb-3 text-xs">
          Ambient layers are switched off while Spotify plays.
        </p>
      ) : null}

      {mode === 'xy' ? (
        <div className="animate-page-enter space-y-2">
          <XYMorphPad compact={compact} levels={levels} onBlendChange={handleBlend} />
          <p className="y2k-text-secondary text-center text-xs">
            Slide one thumb anywhere in the pad to blend Rain, Brown, and Hearth.
          </p>
        </div>
      ) : (
        <div className="animate-page-enter space-y-2.5">
          {MIXER_LAYERS.map((layer) => {
            const val = levels[layer.id];
            const pct = Math.round(val * 100);
            const isLayerOn = pct > 0;
            return (
              <div key={layer.id} className="y2k-tray rounded-2xl p-3.5">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span
                    className={`text-sm font-semibold ${
                      isLayerOn ? 'y2k-accent-text' : 'y2k-text-primary'
                    }`}
                  >
                    {layer.label}
                  </span>
                  <span className="font-lcd text-sm font-extrabold text-ink dark:text-night-led-amber">
                    {pct}
                  </span>
                </div>
                {!compact ? (
                  <p className="y2k-text-secondary mb-2 text-xs">{layer.subtitle}</p>
                ) : null}
                <HardwareFader
                  value={pct}
                  min={0}
                  max={100}
                  onChange={(nextPct) => onLayerChange(layer.id, nextPct / 100)}
                  ariaLabel={`${layer.label} layer level`}
                  ariaValueText={`${pct}%`}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Bedtime Recipes */}
      <div className="mt-4 space-y-2.5 pt-2">
        <span className="y2k-text-secondary block text-xs font-semibold">Bedtime recipes</span>
        <div className="flex flex-wrap gap-2">
          {recipes.map((recipe) => (
            <button
              key={recipe.id}
              type="button"
              onClick={() => onApplyRecipe(recipe)}
              className="y2k-action-btn inline-flex min-h-[48px] cursor-pointer items-center px-4 text-xs font-semibold"
            >
              {recipe.name}
            </button>
          ))}
        </div>

        {!compact ? (
          <form onSubmit={handleSave} className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="text"
              value={recipeName}
              onChange={(e) => setRecipeName(e.target.value)}
              placeholder="Save current blend name..."
              className="y2k-tray y2k-text-primary min-h-[48px] min-w-[180px] flex-1 rounded-full px-4 py-2 text-sm placeholder:text-ink-muted focus-visible:outline-none dark:placeholder:text-night-ink-muted"
            />
            <button
              type="submit"
              disabled={!recipeName.trim()}
              className="y2k-action-btn inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Save recipe</span>
            </button>
          </form>
        ) : null}
      </div>
    </section>
  );
};

export default AmbientMixerDeck;
