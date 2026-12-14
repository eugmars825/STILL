import React, { useRef, useState } from 'react';
import { FolderOpen, Loader2 } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/mockData';
import type { ContentCategory } from '../types/sleep';
import { sleepAudioEngine } from '../utils/audioEngine';
import { MAX_USER_AUDIO_MB } from '../utils/userAudio';

interface UserAudioImportDeckProps {
  readonly onImportFiles: (
    files: readonly File[],
    category: ContentCategory
  ) => Promise<{ readonly added: number; readonly problems: readonly string[] }>;
}

const CATEGORY_OPTIONS: readonly ContentCategory[] = ['video-audio', 'music', 'broadcast'];

/**
 * "Your audio": pick audio files you own (rain recordings, purchased tracks, voice notes)
 * from this device. They become STILL channels that play offline with the timer and layers.
 */
export const UserAudioImportDeck: React.FC<UserAudioImportDeckProps> = ({ onImportFiles }) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [category, setCategory] = useState<ContentCategory>('video-audio');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string>('');
  const [problems, setProblems] = useState<readonly string[]>([]);

  const handleFiles = async (list: FileList | null) => {
    const files = list ? Array.from(list) : [];
    if (inputRef.current) inputRef.current.value = '';
    if (files.length === 0) return;
    setBusy(true);
    setNotice('');
    setProblems([]);
    try {
      const result = await onImportFiles(files, category);
      setProblems(result.problems);
      setNotice(
        result.added === 0
          ? 'Nothing was added.'
          : result.added === 1
            ? 'Added to Tonight. It plays offline too.'
            : `${result.added} files added to Tonight. They play offline too.`
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Your audio" className="y2k-card p-4 sm:p-5">
      <div className="mb-3.5 max-w-prose space-y-1">
        <h2 className="y2k-heading text-base">Your audio</h2>
        <p className="y2k-text-secondary text-xs sm:text-sm">
          Add audio files you own — rain recordings, tracks you've bought, a voice memo. They play
          inside STILL with the sleep timer and layers, and work offline.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="radiogroup"
          aria-label="Category for new files"
          className="y2k-tray flex flex-wrap items-center gap-1 rounded-2xl p-1"
        >
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat}
              type="button"
              role="radio"
              aria-checked={category === cat}
              onClick={() => {
                sleepAudioEngine.playMechanicalClick('toggle');
                setCategory(cat);
              }}
              className={`${category === cat ? 'y2k-chip' : 'y2k-chip-idle'} !h-12 cursor-pointer !rounded-xl px-3`}
            >
              <span>{CATEGORY_LABELS[cat]}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="y2k-start-btn inline-flex !h-12 cursor-pointer items-center gap-1.5 px-5 !text-xs font-semibold disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="relative h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <FolderOpen className="relative h-4 w-4" aria-hidden="true" />
          )}
          <span className="relative">{busy ? 'Adding…' : 'Choose audio files'}</span>
        </button>

        <input
          ref={inputRef}
          type="file"
          accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac"
          multiple
          hidden
          aria-label="Audio files to add"
          onChange={(e) => void handleFiles(e.target.files)}
        />
      </div>

      <p className="y2k-text-secondary mt-3 text-[11px]">
        Up to {MAX_USER_AUDIO_MB} MB per file. Files stay on this device and aren't uploaded.
      </p>

      {notice ? (
        <p role="status" className="y2k-accent-text mt-2 text-xs font-semibold">
          {notice}
        </p>
      ) : null}
      {problems.length > 0 ? (
        <ul className="y2k-text-secondary mt-1.5 list-disc space-y-0.5 pl-5 text-xs">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
};

export default UserAudioImportDeck;
