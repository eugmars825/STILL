import React, { useState } from 'react';
import { Brain, Eye, EyeOff, NotebookPen, SkipForward, Trash2, Volume2 } from 'lucide-react';
import type { ParkedThought } from '../types/sleep';

interface MindOffloadDeckProps {
  readonly stacked?: boolean;
  readonly shuffleActive: boolean;
  readonly currentWord: string;
  readonly shuffleSecondsLeft: number;
  readonly voiceCueEnabled: boolean;
  readonly parkedThoughts: readonly ParkedThought[];
  readonly thoughtsSealed: boolean;
  readonly onToggleShuffle: () => void;
  readonly onNextWord: () => void;
  readonly onToggleVoiceCue: () => void;
  readonly onParkThought: (text: string) => void;
  readonly onToggleSeal: () => void;
  readonly onClearThoughts: () => void;
}

export const MindOffloadDeck: React.FC<MindOffloadDeckProps> = ({
  stacked = false,
  shuffleActive,
  currentWord,
  shuffleSecondsLeft,
  voiceCueEnabled,
  parkedThoughts,
  thoughtsSealed,
  onToggleShuffle,
  onNextWord,
  onToggleVoiceCue,
  onParkThought,
  onToggleSeal,
  onClearThoughts,
}) => {
  const [thoughtDraft, setThoughtDraft] = useState<string>('');

  const handleParkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!thoughtDraft.trim()) return;
    onParkThought(thoughtDraft);
    setThoughtDraft('');
  };

  const progressPct = Math.round(((8 - shuffleSecondsLeft) / 8) * 100);

  return (
    <section
      aria-label="Word Drift and Save a Thought for Morning"
      className={stacked ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 gap-4 lg:grid-cols-2'}
    >
      {/* Word Drift Card */}
      <article className="y2k-card-sm flex flex-col justify-between p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between pb-2.5">
            <div className="flex items-center gap-2">
              <Brain className="y2k-accent-text h-4 w-4" />
              <h3 className="y2k-heading text-base">Word drift</h3>
            </div>
            <span className={shuffleActive ? 'y2k-chip' : 'y2k-chip-idle'}>
              {shuffleActive ? `${shuffleSecondsLeft}S` : 'OFF'}
            </span>
          </div>

          <p className="y2k-text-secondary text-xs sm:text-sm">
            Picture each simple word briefly to quiet busy thoughts before sleep.
          </p>

          <div className="lcd my-4 px-4 py-5 text-center">
            <p
              key={currentWord}
              className="animate-page-enter text-[28px] font-extrabold leading-none tracking-wider"
            >
              {currentWord}
            </p>
            <div className="y2k-fader-track mx-auto mt-3.5 h-1.5 w-36 overflow-hidden rounded-full">
              <div
                style={{ width: `${shuffleActive ? progressPct : 0}%` }}
                className="y2k-fader-fill h-full rounded-full transition-all duration-700"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleShuffle}
            className={`cursor-pointer px-4 text-xs font-semibold ${
              shuffleActive ? 'y2k-action-btn' : 'y2k-start-btn !h-12 !text-xs'
            }`}
          >
            {shuffleActive ? 'Pause' : 'Start drift'}
          </button>

          <button
            type="button"
            onClick={onNextWord}
            className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold"
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span>Next word</span>
          </button>

          <button
            type="button"
            onClick={onToggleVoiceCue}
            title="Softly speak each word aloud"
            className={`inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-semibold ${
              voiceCueEnabled ? 'y2k-action-btn' : 'y2k-action-muted'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Whisper</span>
          </button>
        </div>
      </article>

      {/* Notes for Morning Card */}
      <article className="y2k-card-sm flex flex-col justify-between p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between pb-2.5">
            <div className="flex items-center gap-2">
              <NotebookPen className="y2k-accent-text h-4 w-4" />
              <h3 className="y2k-heading text-base">Notes for morning</h3>
            </div>
            <span className={parkedThoughts.length > 0 ? 'y2k-chip' : 'y2k-chip-idle'}>
              {parkedThoughts.length} SAVED
            </span>
          </div>

          <p className="y2k-text-secondary text-xs sm:text-sm">
            Write down a reminder for tomorrow so you can let it go tonight. It greets you in Lightly mode.
          </p>

          <form onSubmit={handleParkSubmit} className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              value={thoughtDraft}
              onChange={(e) => setThoughtDraft(e.target.value)}
              placeholder="Write a note to review tomorrow..."
              className="y2k-tray y2k-text-primary min-h-[48px] min-w-[180px] flex-1 rounded-full px-4 py-2 text-sm placeholder:text-ink-muted focus-visible:outline-none dark:placeholder:text-night-ink-muted"
            />
            <button
              type="submit"
              disabled={!thoughtDraft.trim()}
              className="y2k-action-btn min-h-[48px] cursor-pointer px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
            >
              Save note
            </button>
          </form>

          <div className="y2k-tray mt-3 rounded-2xl p-3.5">
            {parkedThoughts.length === 0 ? (
              <p className="y2k-text-secondary text-xs sm:text-sm">
                No notes saved tonight. Your mind is clear.
              </p>
            ) : thoughtsSealed ? (
              <p className="y2k-text-primary text-xs sm:text-sm">
                {parkedThoughts.length} note{parkedThoughts.length > 1 ? 's' : ''} tucked away until morning.
              </p>
            ) : (
              <ul className="max-h-28 space-y-1.5 overflow-y-auto">
                {parkedThoughts.map((item) => (
                  <li
                    key={item.id}
                    className="y2k-text-primary flex items-baseline justify-between gap-2 text-sm"
                  >
                    <span className="truncate">{item.text}</span>
                    <span className="y2k-text-secondary shrink-0 font-lcd text-[11px] font-extrabold">
                      {item.createdAt}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={parkedThoughts.length === 0}
            onClick={onToggleSeal}
            className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
          >
            {thoughtsSealed ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>{thoughtsSealed ? 'Show notes' : 'Hide notes'}</span>
          </button>

          <button
            type="button"
            disabled={parkedThoughts.length === 0}
            onClick={onClearThoughts}
            className="y2k-action-muted inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear all</span>
          </button>
        </div>
      </article>
    </section>
  );
};

export default MindOffloadDeck;
