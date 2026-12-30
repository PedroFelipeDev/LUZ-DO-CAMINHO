import React, { useRef } from 'react';
import type { Piece, Verse } from '../services/bibleText';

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
  verse: Verse;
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
  onOpenNote: (text: string) => void;
}

const LONG_PRESS_MS = 700;
const MOVE_TOLERANCE_PX = 10;
const DROP_CAP_SIZE: Record<FontSize, string> = { normal: '3.5rem', large: '4rem', xlarge: '4.5rem' };

/** Text of the publisher with its line breaks, titles and notes. */
export const Pieces: React.FC<{ pieces: Piece[]; onOpenNote: (text: string) => void }> = ({ pieces, onOpenNote }) => (
  <>
    {pieces.map((piece, i) => {
      if ('lineBreak' in piece) return <br key={i} />;
      if ('heading' in piece) {
        return (
          <span key={i} className="block pt-4 pb-2 text-left text-[0.85em] font-bold leading-snug text-gray-700 dark:text-gray-300">
            <Pieces pieces={piece.heading} onOpenNote={onOpenNote} />
          </span>
        );
      }
      if ('note' in piece) {
        return (
          <button
            key={i}
            type="button"
            aria-label="Ver nota de rodapé"
            aria-haspopup="dialog"
            // A note is read, not selected with its verse
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenNote(piece.note);
            }}
            className="px-1.5 align-super text-[0.65em] leading-none font-sans font-bold text-gold dark:text-primary underline"
          >
            nota
          </button>
        );
      }
      if (piece.style === 'name') return <span key={i} className="[font-variant-caps:small-caps]">{piece.text}</span>;
      if (piece.style === 'italic') return <em key={i}>{piece.text}</em>;
      return <React.Fragment key={i}>{piece.text}</React.Fragment>;
    })}
  </>
);

/** The first letter, with any quotation mark before it, the end of its word, and what remains of the verse. */
const splitFirstLetter = (pieces: Piece[]): { letter: string; word: string; rest: Piece[] } | null => {
  const at = pieces.findIndex((p) => 'text' in p && p.text.trim());
  const first = pieces[at];
  const letter = first && 'text' in first && first.text.match(/^\s*([^\p{L}\s]?\s?\p{L})(\p{L}*)/u);
  if (!letter || !('text' in first)) return null;
  return { letter: letter[1], word: letter[2], rest: [...pieces.slice(0, at), { ...first, text: first.text.slice(letter[0].length) }, ...pieces.slice(at + 1)] };
};

/** A verse selected by long press, or with the keyboard through its number. */
const VerseParagraph: React.FC<VerseParagraphProps> = ({
  verseKey, verse, vIdx, fontSize, isSelected, isSelectionActive, onToggleSelection,
  bookName, chapterIndex, isHighlighted, hasNote, isFlashing, onOpenNote,
}) => {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressStartRef = useRef({ x: 0, y: 0 });
  // The click that ends a long press must not undo the selection it just made
  const ignoreClickRef = useRef(false);

  const toggle = () =>
    onToggleSelection(verseKey, { id: verseKey, bookName, chapterNum: chapterIndex + 1, verseNum: vIdx + 1, text: verse.text });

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

  const dropCap = vIdx === 0 ? splitFirstLetter(verse.pieces) : null;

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
      {dropCap && (
        <>
          <span className="sr-only">{dropCap.letter}{dropCap.word}</span>
          <span
            aria-hidden="true"
            className="float-left font-bold text-gold dark:text-primary mr-2 leading-[0.8] mt-2 mb-[-8px]"
            style={{ fontSize: DROP_CAP_SIZE[fontSize] }}
          >
            {dropCap.letter}
          </span>
          <span aria-hidden="true">{dropCap.word}</span>
        </>
      )}
      <Pieces pieces={dropCap ? dropCap.rest : verse.pieces} onOpenNote={onOpenNote} />
    </p>
  );
};

export default VerseParagraph;
