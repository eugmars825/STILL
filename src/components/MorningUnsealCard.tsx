import React from 'react';
import { Check, Eye, Sunrise, Trash2, X } from 'lucide-react';
import type { ParkedThought } from '../types/sleep';

interface MorningUnsealCardProps {
  readonly parkedThoughts: readonly ParkedThought[];
  readonly thoughtsSealed: boolean;
  readonly onUnseal: () => void;
  readonly onCompleteThought: (id: string) => void;
  readonly onClearAll: () => void;
  readonly onDismissForNow: () => void;
}

export const MorningUnsealCard: React.FC<MorningUnsealCardProps> = ({
  parkedThoughts,
  thoughtsSealed,
  onUnseal,
  onCompleteThought,
  onClearAll,
  onDismissForNow,
}) => {
  if (parkedThoughts.length === 0) {
    return null;
  }

  return (
    <section aria-label="Morning Unseal Parked Thoughts" className="y2k-card space-y-3 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="y2k-tile y2k-accent-text inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <Sunrise className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="y2k-heading text-base">Good morning notes</h2>
              <span className="y2k-chip">{parkedThoughts.length} SAVED</span>
            </div>
            <p className="y2k-text-secondary text-xs sm:text-sm">
              You set {parkedThoughts.length} thought{parkedThoughts.length > 1 ? 's' : ''} aside last night so your mind could rest.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismissForNow}
          aria-label="Hide morning unseal card for now"
          className="y2k-tile flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full y2k-text-secondary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {thoughtsSealed ? (
        <div className="y2k-tray flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
          <span className="y2k-text-primary text-sm font-medium">
            Saved safely overnight — ready whenever you want to review.
          </span>
          <button
            type="button"
            onClick={onUnseal}
            className="y2k-start-btn inline-flex !h-11 min-h-[44px] cursor-pointer items-center gap-2 px-4 !text-xs font-semibold"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Show notes</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <ul className="space-y-2">
            {parkedThoughts.map((item) => (
              <li
                key={item.id}
                className="y2k-tray flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="y2k-text-primary text-sm font-medium">{item.text}</p>
                  <span className="y2k-text-secondary font-lcd text-[11px]">
                    SAVED {item.createdAt}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onCompleteThought(item.id)}
                  aria-label={`Mark "${item.text}" done`}
                  className="y2k-chip cursor-pointer !h-11 !w-11 min-h-[44px] min-w-[44px] !p-0"
                >
                  <Check className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onUnseal}
              className="y2k-action-muted min-h-[44px] cursor-pointer px-4 py-1.5 text-xs font-semibold"
            >
              Hide notes
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="y2k-action-muted inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 px-4 py-1.5 text-xs font-semibold"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear all</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default MorningUnsealCard;
