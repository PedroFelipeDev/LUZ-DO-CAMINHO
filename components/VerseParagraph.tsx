import React, { useRef } from 'react';

export type FontSize = 'normal' | 'large' | 'xlarge';

export interface SelectedVerseInfo {
  id: string;
  bookName: string;
  chapterNum: number;
  verseNum: number;
  text: string;
}

interface VerseParagraphProps {
  verseKey: string;
  verse: string;
  vIdx: number;
  fontSize: FontSize;
  isSelected: boolean;
  isSelectionActive: boolean;
  onToggleSelection: (key: string, info: SelectedVerseInfo) => void;
  bookName: string;
  chapterIndex: number;
  isHighlighted: boolean;
  hasNote: boolean;
  isFlashing: boolean;
}

const LONG_PRESS_MS = 700;
const MOVE_TOLERANCE_PX = 10;
const DROP_CAP_SIZE: Record<FontSize, string> = { normal: '3.5rem', large: '4rem', xlarge: '4.5rem' };

/** A verse selected by long press, or with the keyboard through its number. */
const VerseParagraph: React.FC<VerseParagraphProps> = ({
  verseKey, verse, vIdx, fontSize, isSelected, isSelectionActive, onToggleSelection,
  bookName, chapterIndex, isHighlighted, hasNote, isFlashing,
}) => {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStartRef = useRef({ x: 0, y: 0 });
  // The click that ends a long press must not undo the selection it just made
  const ignoreClickRef = useRef(false);

  const toggle = () =>
    onToggleSelection(verseKey, { id: verseKey, bookName, chapterNum: chapterIndex + 1, verseNum: vIdx + 1, text: verse });

  const cancelPress = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  const startPress = (e: React.PointerEvent) => {
    ignoreClickRef.current = false;
    cancelPress();
    if (isSelectionActive || e.button > 0) return;
    pressStartRef.current = { x: e.clientX, y: e.clientY };
    timerRef.current = setTimeout(() => {
      ignoreClickRef.current = true;
      navigator.vibrate?.(50);
      toggle();
    }, LONG_PRESS_MS);
  };

  const trackMove = (e: React.PointerEvent) => {
    const { x, y } = pressStartRef.current;
    if (Math.hypot(e.clientX - x, e.clientY - y) > MOVE_TOLERANCE_PX) cancelPress();
  };

  const handleClick = () => {
    if (ignoreClickRef.current) {
      ignoreClickRef.current = false;
      return;
    }
    if (isSelectionActive) toggle();
  };

  /** Arrow keys walk through the chapter, so Tab does not stop at every verse. */
  const handleNumberKeys = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const numbers = [...e.currentTarget.closest('article')!.querySelectorAll<HTMLButtonElement>('[data-verse-number]')];
    const next = numbers[numbers.indexOf(e.currentTarget) + (e.key === 'ArrowDown' ? 1 : -1)];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  return (
    <p
      id={`verse-${verseKey}`}
      data-verse={vIdx + 1}
      onClick={handleClick}
      onPointerDown={startPress}
      onPointerMove={trackMove}
      onPointerUp={cancelPress}
      onPointerLeave={cancelPress}
      onPointerCancel={cancelPress}
      // Colours only: an animated text size would defeat the scroll correction in ReadingView
      className={`transition-colors duration-300 rounded px-2.5 py-1.5 relative cursor-pointer select-none [-webkit-touch-callout:none] ${
        isSelected
          ? 'bg-primary/25 border-l-4 border-primary pl-4'
          : isFlashing
            ? 'bg-primary/20'
            : isHighlighted
              ? 'bg-yellow-200/40 dark:bg-yellow-500/15 border-l-4 border-yellow-400/70 pl-4 shadow-sm'
              : 'hover:bg-gray-100/50 dark:hover:bg-white/5'
      }`}
    >
      <sup className="text-xs text-gold dark:text-primary font-bold mr-1 align-top inline-flex items-center gap-0.5">
        <button
          type="button"
          data-verse-number
          tabIndex={vIdx === 0 ? 0 : -1}
          aria-pressed={isSelected}
          aria-label={`Selecionar versículo ${vIdx + 1}${hasNote ? ', com anotação' : ''}${isHighlighted ? ', destacado' : ''}`}
          onClick={(e) => {
            // A pointer click belongs to the paragraph; keyboard activation has no pointer detail
            if (e.detail !== 0) return;
            e.stopPropagation();
            toggle();
          }}
          onKeyDown={handleNumberKeys}
        >
          {vIdx + 1}
        </button>
        {hasNote && (
          <span aria-hidden="true" className="material-symbols-outlined text-[10px] text-gold dark:text-primary font-bold filled-icon">edit_note</span>
        )}
      </sup>
      {vIdx === 0 ? (
        <>
          <span className="sr-only">{verse}</span>
          <span aria-hidden="true">
            <span
              className="float-left font-bold text-gold dark:text-primary mr-2 leading-[0.8] mt-2 mb-[-8px]"
              style={{ fontSize: DROP_CAP_SIZE[fontSize] }}
            >
              {verse.charAt(0)}
            </span>
            {verse.substring(1)}
          </span>
        </>
      ) : (
        verse
      )}
    </p>
  );
};

export default VerseParagraph;
