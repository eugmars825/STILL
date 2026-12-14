import React from 'react';
import { AmbientMixerDeck } from '../components/AmbientMixerDeck';
import { MindOffloadDeck } from '../components/MindOffloadDeck';
import { useSleepApp } from '../context/SleepAppContext';
import { UI_COPY } from '../data/mockData';

interface SleepLabPageProps {
  readonly className?: string;
}

export const SleepLabPage: React.FC<SleepLabPageProps> = ({ className = '' }) => {
  const {
    mixerLevels,
    activeMixerCount,
    isSpotifyActive,
    recipes,
    setMixerLevel,
    setMixerBlend,
    applyRecipe,
    saveRecipe,
    resetMixer,
    shuffleActive,
    currentWord,
    shuffleSecondsLeft,
    voiceCueEnabled,
    parkedThoughts,
    thoughtsSealed,
    toggleShuffle,
    nextWord,
    toggleVoiceCue,
    parkThought,
    toggleSeal,
    clearThoughts,
  } = useSleepApp();

  return (
    <div className={`w-full space-y-5 ${className}`}>
      <header className="max-w-prose space-y-1 px-1">
        <h1 className="y2k-heading text-[26px] leading-tight">{UI_COPY.labTitle}</h1>
        <p className="y2k-text-secondary text-sm">{UI_COPY.labSubtitle}</p>
      </header>

      {/* Compact/Medium: 1 column; Expanded+: 2 columns (Mixer left wider, Word Drift + Notes right) */}
      <div className="grid grid-cols-1 items-start gap-6 m3-exp:grid-cols-12">
        <div className="min-w-0 m3-exp:col-span-7">
          <AmbientMixerDeck
            levels={mixerLevels}
            activeLayerCount={activeMixerCount}
            isSpotifyActive={isSpotifyActive}
            recipes={recipes}
            onLayerChange={setMixerLevel}
            onBlendChange={setMixerBlend}
            onApplyRecipe={applyRecipe}
            onSaveRecipe={saveRecipe}
            onReset={resetMixer}
          />
        </div>

        <div className="min-w-0 m3-exp:col-span-5">
          <MindOffloadDeck
            stacked
            shuffleActive={shuffleActive}
            currentWord={currentWord}
            shuffleSecondsLeft={shuffleSecondsLeft}
            voiceCueEnabled={voiceCueEnabled}
            parkedThoughts={parkedThoughts}
            thoughtsSealed={thoughtsSealed}
            onToggleShuffle={toggleShuffle}
            onNextWord={nextWord}
            onToggleVoiceCue={toggleVoiceCue}
            onParkThought={parkThought}
            onToggleSeal={toggleSeal}
            onClearThoughts={clearThoughts}
          />
        </div>
      </div>
    </div>
  );
};

export default SleepLabPage;
