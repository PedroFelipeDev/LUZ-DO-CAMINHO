import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { toggleFavorite, saveNote, getNote, logReading, getFavoriteRefs } from '../services/api';
import { getHighlights, getVerseNotes, saveVerseNote, setHighlighted, Highlights, VerseNotes } from '../services/verseMarks';
import { supabase } from '../services/supabase';
import { adjacentChapter, BIBLE, BibleBook, Chapter, isNewTestament, loadChapter } from '../services/bibleService';
import { formatReference, normalizeText, parseNavKey } from '../services/references';
import { localDate } from '../services/streak';
import { prefersDark, saveTheme } from '../services/theme';
import LoadError from './LoadError';
import LocalMarksBanner from './LocalMarksBanner';
import Modal from './Modal';
import VerseParagraph, { FontSize, Pieces, SelectedVerseInfo } from './VerseParagraph';

interface RenderedChapter extends Chapter {
  bookAbbrev: string;
  bookName: string;
  chapterIndex: number;
  key: string; // Unique key for rendering (e.g., "gn-0")
}

const loadRenderedChapter = async (book: BibleBook, chapterIndex: number): Promise<RenderedChapter> => ({
  bookAbbrev: book.abbrev,
  bookName: book.name,
  chapterIndex,
  ...await loadChapter(book.abbrev, chapterIndex),
  key: `${book.abbrev}-${chapterIndex}`
});

const FONT_SIZES: FontSize[] = ['normal', 'large', 'xlarge'];
const savedFontSize = (): FontSize =>
  FONT_SIZES.find(size => size === localStorage.getItem('font_size')) ?? 'normal';

/** Where to reopen the Bible, as a navigation key. */
const rememberPosition = (key: string) => localStorage.setItem('last_read_chapter', key);

const offsetIn = (container: HTMLElement, el: HTMLElement): number =>
  el.getBoundingClientRect().top - container.getBoundingClientRect().top;

const confirmDiscard = (changed: boolean) =>
  !changed || window.confirm('Descartar o que você escreveu e ainda não salvou?');

/** Length limits of the database columns. */
const MAX_CHAPTER_NOTE = 50_000;
const MAX_VERSE_NOTE = 20_000;

/** Chapters kept on the page; the farthest ones are dropped so long sessions stay fast. */
/** The licence of the text allows at most two chapters on screen. */
const MAX_RENDERED_CHAPTERS = 2;

const chapterRef = (chapter: RenderedChapter): string => `${chapter.bookName} ${chapter.chapterIndex + 1}`;

type ModalStep = 'BOOKS' | 'CHAPTERS' | 'VERSES';

// Helper for formatting abbreviations
const formatAbbrev = (abbrev: string): string => {
  if (!abbrev) return '';

  // Check if starts with digit
  const match = abbrev.match(/^(\d+)([a-z]+)$/i);
  if (match) {
    return `${match[1]}${match[2].charAt(0).toUpperCase()}${match[2].slice(1)}`;
  }

  // Otherwise just title case first char
  return abbrev.charAt(0).toUpperCase() + abbrev.slice(1);
};

const checkAuth = async (): Promise<boolean> => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    alert("Você precisa estar logado para realizar esta ação. Vá ao Perfil para entrar.");
    return false;
  }
  return true;
};

// Sub-component to handle individual chapter state (actions)
const ChapterSection: React.FC<{
  chapter: RenderedChapter;
  onAnnotate: (chapter: RenderedChapter) => void;
  fontSize: FontSize;
  selectedVerses: { [key: string]: SelectedVerseInfo };
  onToggleSelection: (key: string, info: SelectedVerseInfo) => void;
  isSelectionMode: boolean;
  highlights: Highlights;
  verseNotes: VerseNotes;
  flashVerseId: string | null;
  isFavorite: boolean;
  onToggleFavorite: (chapter: RenderedChapter) => Promise<void>;
  onOpenNote: (ref: string, text: string) => void;
}> = ({ chapter, onOpenNote, isFavorite, onToggleFavorite, flashVerseId, onAnnotate, fontSize, selectedVerses, onToggleSelection, isSelectionMode, highlights, verseNotes }) => {
  const [isLoading, setIsLoading] = useState(false);

  const handleShare = async () => {
    const title = `${chapter.bookName} ${chapter.chapterIndex + 1}`;
    const text = `${title}\n\n${chapter.verses.map((v, i) => `${i + 1}. ${v.text}`).join('\n')}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: title,
          text: `${text.substring(0, 2000)}${text.length > 2000 ? '...' : ''}\n\n${chapter.copyright}`, // Limit checks
          url: window.location.href,
        });
      } catch (err) {
        console.error("Share failed", err);
      }
    } else {
      // Fallback to clipboard
      try {
        await navigator.clipboard.writeText(`${text}\n\n${chapter.copyright}`);
        alert("Capítulo copiado para a área de transferência!");
      } catch (err) {
        console.error("Clipboard failed", err);
        alert("Erro ao copiar para área de transferência.");
      }
    }
  };

  const handleFavoriteAction = async () => {
    setIsLoading(true);
    await onToggleFavorite(chapter);
    setIsLoading(false);
  };

  const handleAnnotateAction = async () => {
    if (!await checkAuth()) return;
    onAnnotate(chapter);
  };

  const getFontSizeClass = () => {
    switch (fontSize) {
      case 'large': return 'text-2xl leading-loose';
      case 'xlarge': return 'text-3xl leading-loose';
      default: return 'text-xl leading-relaxed';
    }
  };

  return (
    <section id={`chapter-${chapter.key}`} data-key={chapter.key} className="scroll-mt-20">
      <div className="mb-4">
        <h2 className="font-serif text-3xl font-bold text-[#1c1a0d] dark:text-[#fcfbf8] leading-tight">
          {chapter.bookName} {chapter.chapterIndex + 1}
        </h2>
        <div className="h-1 w-12 bg-primary mt-2 rounded-full"></div>
      </div>

      <article className={`font-serif text-justify text-[#1c1a0d] dark:text-[#e0e0e0] space-y-4 ${getFontSizeClass()}`}>
        {chapter.verses.map((verse, vIdx) => {
          const verseKey = `${chapter.key}-${vIdx + 1}`;
          const isSelected = !!selectedVerses[verseKey];
          const isHighlighted = !!highlights[verseKey];
          const hasNote = !!verseNotes[verseKey];

          const openNote = (text: string) => onOpenNote(`${chapterRef(chapter)}:${vIdx + 1}`, text);

          return (
            <React.Fragment key={vIdx}>
            {verse.headings.map((heading, i) => (
              <h3 key={i} className="pt-4 px-2.5 text-left text-[0.85em] font-bold leading-snug text-gray-700 dark:text-gray-300">
                <Pieces pieces={heading} onOpenNote={openNote} />
              </h3>
            ))}
            <VerseParagraph
              verseKey={verseKey}
              verse={verse}
              vIdx={vIdx}
              fontSize={fontSize}
              isSelected={isSelected}
              isSelectionActive={isSelectionMode}
              onToggleSelection={onToggleSelection}
              bookName={chapter.bookName}
              chapterIndex={chapter.chapterIndex}
              isHighlighted={isHighlighted}
              hasNote={hasNote}
              isFlashing={flashVerseId === `verse-${verseKey}`}
              onOpenNote={openNote}
            />
            </React.Fragment>
          );
        })}
      </article>

      {/* Notice and link required by the licence next to the text */}
      <footer className="mt-6 px-2.5 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
        <p className="whitespace-pre-line">{chapter.copyright}</p>
        <a href="https://www.biblica.com/" target="_blank" rel="noopener noreferrer" className="inline-block py-1 underline">Conheça a Biblica</a>
      </footer>

      {/* Quick Actions Bar */}
      <div className="px-6 py-8">
        <div className="flex items-center justify-around bg-primary/10 dark:bg-primary/5 rounded-2xl p-4">
          <button onClick={handleShare} className="flex flex-col items-center gap-1 group">
            <div className="bg-white dark:bg-[#332e18] p-3 rounded-full shadow-sm group-active:scale-95 transition-all">
              <span aria-hidden="true" className="material-symbols-outlined text-[#1c1a0d] dark:text-[#fcfbf8]">share</span>
            </div>
            <span className="text-xs font-medium text-[#1c1a0d] dark:text-[#fcfbf8]">Compartilhar</span>
          </button>
          <button onClick={handleAnnotateAction} className="flex flex-col items-center gap-1 group">
            <div className="bg-white dark:bg-[#332e18] p-3 rounded-full shadow-sm group-active:scale-95 transition-all">
              <span aria-hidden="true" className="material-symbols-outlined text-[#1c1a0d] dark:text-[#fcfbf8]">edit_note</span>
            </div>
            <span className="text-xs font-medium text-[#1c1a0d] dark:text-[#fcfbf8]">Anotar</span>
          </button>
          <button
            onClick={handleFavoriteAction}
            disabled={isLoading}
            aria-pressed={isFavorite}
            className={`flex flex-col items-center gap-1 group ${isLoading ? 'opacity-50' : ''}`}
          >
            <div className="bg-white dark:bg-[#332e18] p-3 rounded-full shadow-sm group-active:scale-95 transition-all">
              <span aria-hidden="true" className={`material-symbols-outlined ${isFavorite ? 'text-gold dark:text-primary filled-icon' : 'text-[#1c1a0d] dark:text-[#fcfbf8]'}`}>
                star
              </span>
            </div>
            <span className="text-xs font-medium text-[#1c1a0d] dark:text-[#fcfbf8]">
              {isFavorite ? 'Favorito' : 'Favoritar'}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};

interface ReadingViewProps {
  onModalToggle?: (isOpen: boolean) => void;
}

const ReadingView: React.FC<ReadingViewProps> = ({ onModalToggle }) => {
  const [renderedChapters, setRenderedChapters] = useState<RenderedChapter[]>([]);

  // Selection State
  const [selectedVerses, setSelectedVerses] = useState<{ [key: string]: SelectedVerseInfo }>({});
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [swapConfirmOpen, setSwapConfirmOpen] = useState(false);
  const [pendingSwapData, setPendingSwapData] = useState<{ key: string, info: SelectedVerseInfo } | null>(null);
  const [highlights, setHighlights] = useState<Highlights>({});
  const [marksLoaded, setMarksLoaded] = useState(false);
  const [verseNoteModalOpen, setVerseNoteModalOpen] = useState(false);
  const [activeVerseNoteKey, setActiveVerseNoteKey] = useState<string | null>(null);
  const [activeVerseNoteRef, setActiveVerseNoteRef] = useState<string>("");
  const [currentVerseNoteText, setCurrentVerseNoteText] = useState("");
  const [verseNotes, setVerseNotes] = useState<VerseNotes>({});

  const isAllHighlighted = Object.keys(selectedVerses).length > 0 &&
    Object.keys(selectedVerses).every(key => highlights[key]);

  /** Footnote of the Bible text being shown. */
  const [footnote, setFootnote] = useState<{ ref: string; text: string } | null>(null);
  const openFootnote = useCallback((ref: string, text: string) => setFootnote({ ref, text }), []);

  const [favoriteRefs, setFavoriteRefs] = useState<Set<string>>(new Set());

  // Personal marks load once per visit; if that fails the text stays readable
  const loadMarks = useCallback(async () => {
    try {
      const [notes, marks, refs] = await Promise.all([getVerseNotes(), getHighlights(), getFavoriteRefs()]);
      setVerseNotes(notes);
      setHighlights(marks);
      setFavoriteRefs(refs);
      setMarksLoaded(true);
    } catch (error) {
      console.error("Failed to load notes and highlights", error);
    }
  }, []);
  useEffect(() => { loadMarks(); }, [loadMarks]);

  const [isDarkMode, setIsDarkMode] = useState(prefersDark);

  // Navigation State
  const [currentTitle, setCurrentTitle] = useState("Carregando...");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState<ModalStep>('BOOKS');
  const [selectedBook, setSelectedBook] = useState<BibleBook | null>(null);
  const [selectedChapterIdx, setSelectedChapterIdx] = useState<number | null>(null);
  const [bookSearchQuery, setBookSearchQuery] = useState("");

  useEffect(() => {
    onModalToggle?.(modalOpen);
    if (!modalOpen) {
      setBookSearchQuery("");
    }
    return () => {
      onModalToggle?.(false);
    };
  }, [modalOpen, onModalToggle]);

  // Note Modal State
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [currentNote, setCurrentNote] = useState("");
  const [storedNote, setStoredNote] = useState("");
  const [activeNoteChapter, setActiveNoteChapter] = useState<RenderedChapter | null>(null);

  const [fontSize, setFontSize] = useState<FontSize>(savedFontSize);
  // Track the key of the chapter currently driving the title/focus
  const [activeChapterKey, setActiveChapterKey] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const isFetchingRef = useRef(false);
  const scrollTargetRef = useRef<{ verseId: string | null } | null>(null);
  const anchorRef = useRef<{ id: string; top: number } | null>(null);
  const textRef = useRef<HTMLDivElement>(null);
  /** The verse being read (element id), its distance from the top of the reading area, and the heights at that moment. */
  const placeRef = useRef<{ id: string; top: number; height: number; textHeight: number } | null>(null);
  const rememberPlace = (id: string | undefined) => {
    const verse = id && document.getElementById(id);
    const container = containerRef.current;
    if (verse && container) placeRef.current = { id: verse.id, top: offsetIn(container, verse), height: container.clientHeight, textHeight: textRef.current!.offsetHeight };
  };
  // Until the resize observer below corrects a new layout, positions read from it would be the displaced ones
  const followScroll = () => {
    if (placeRef.current && placeRef.current.textHeight === textRef.current?.offsetHeight) rememberPlace(placeRef.current.id);
  };
  /** Last way the reader scrolled, and the position after the last scroll, theirs or the app's. */
  const directionRef = useRef<1 | -1 | 0>(0);
  const lastTopRef = useRef(0);
  /** Side where a chapter is due but would push out one still on screen. */
  const waitingStepRef = useRef<1 | -1 | null>(null);
  // Grows with every jump, so a slower earlier download cannot replace a later choice
  const navigationRef = useRef(0);
  const failedTargetRef = useRef<{ book: BibleBook; chapterIndex: number; verse?: number } | null>(null);
  const [failedStep, setFailedStep] = useState<1 | -1 | null>(null);
  const [flashVerseId, setFlashVerseId] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // Read once per mount: the effect may run twice in development
  const pendingNavRef = useRef(parseNavKey(localStorage.getItem('pending_nav_chapter')));

  const activeChapter = renderedChapters.find(c => c.key === activeChapterKey);
  const headerIsFavorite = Boolean(activeChapter && favoriteRefs.has(chapterRef(activeChapter)));

  // --- Selection Actions ---
  const handleToggleSelection = (key: string, info: SelectedVerseInfo) => {
    setIsSelectionMode(true);
    
    // Check if selecting a different chapter
    const keys = Object.keys(selectedVerses);
    if (keys.length > 0) {
      const firstKey = keys[0];
      const selectedChapterKey = firstKey.substring(0, firstKey.lastIndexOf('-'));
      const currentChapterKey = key.substring(0, key.lastIndexOf('-'));

      if (selectedChapterKey !== currentChapterKey) {
        // Different chapter! Always open custom React modal with "Sim" / "Cancelar"
        setPendingSwapData({ key, info });
        setSwapConfirmOpen(true);
        return;
      }
    }

    // Same chapter, standard toggle
    setSelectedVerses(prev => {
      const next = { ...prev };
      if (next[key]) {
        delete next[key];
      } else {
        next[key] = info;
      }
      return next;
    });
  };

  const formatSelectedRef = () => {
    const infos = Object.values(selectedVerses);
    if (infos.length === 0) return "";
    return formatReference(infos[0].bookName, infos[0].chapterNum, infos.map(v => v.verseNum));
  };

  const formatSelectedText = () => {
    const sorted = Object.values(selectedVerses).sort((a, b) => a.verseNum - b.verseNum);
    return sorted.map(v => `${v.verseNum}. ${v.text}`).join('\n');
  };

  const handleSaveSelected = async () => {
    if (Object.keys(selectedVerses).length === 0) {
      alert("Por favor, selecione pelo menos um versículo para salvar.");
      return;
    }

    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      alert("Você precisa estar logado para salvar versículos. Vá ao Perfil para entrar.");
      return;
    }

    const ref = formatSelectedRef();

    try {
      if ((await toggleFavorite(ref)) === 'added') {
        alert(`Versículos salvos com sucesso!\n\nReferência: ${ref}`);
      } else {
        alert("Seleção removida dos salvos.");
      }
      setSelectedVerses({}); // Clear selection
      setIsSelectionMode(false); // Exit selection mode
    } catch (error) {
      console.error("Failed to save selection", error);
      alert("Erro ao salvar versículos.");
    }
  };

  const handleAnnotateSelected = async () => {
    if (Object.keys(selectedVerses).length === 0) {
      alert("Por favor, selecione pelo menos um versículo para anotar.");
      return;
    }

    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      alert("Você precisa estar logado para criar anotações. Vá ao Perfil para entrar.");
      return;
    }

    if (!marksLoaded) {
      // Without the stored notes the editor could replace one the reader cannot see
      alert("Suas anotações ainda não foram carregadas. Tente novamente em instantes.");
      loadMarks();
      return;
    }

    const ref = formatSelectedRef();
    // The note belongs to the lowest verse number selected
    const primaryKey = Object.values(selectedVerses).sort((a, b) => a.verseNum - b.verseNum)[0].id;

    setActiveVerseNoteKey(primaryKey);
    setActiveVerseNoteRef(ref);
    setCurrentVerseNoteText(verseNotes[primaryKey]?.text || "");
    setVerseNoteModalOpen(true);

    // Clear selection and close selection mode
    setSelectedVerses({});
    setIsSelectionMode(false);
  };

  const closeVerseNote = () => {
    const stored = (activeVerseNoteKey && verseNotes[activeVerseNoteKey]?.text) || "";
    if (confirmDiscard(currentVerseNoteText !== stored)) setVerseNoteModalOpen(false);
  };

  const handleSaveVerseNote = async () => {
    if (!activeVerseNoteKey) return;
    try {
      await saveVerseNote(activeVerseNoteKey, activeVerseNoteRef, currentVerseNoteText);
      setVerseNotes(({ [activeVerseNoteKey]: _previous, ...rest }) =>
        currentVerseNoteText.trim()
          ? { ...rest, [activeVerseNoteKey]: { ref: activeVerseNoteRef, text: currentVerseNoteText } }
          : rest
      );
      setVerseNoteModalOpen(false);
    } catch (error) {
      // The editor stays open so the text is not lost
      console.error("Failed to save verse note", error);
      alert("Erro ao salvar anotação. Seu texto continua aberto; tente novamente.");
    }
  };

  const handleHighlightSelected = async () => {
    const keys = Object.keys(selectedVerses);
    if (keys.length === 0) return;

    // When everything selected is already highlighted, the action clears it
    const highlighted = !keys.every(k => highlights[k]);
    try {
      await setHighlighted(keys, highlighted);
      setHighlights(prev => {
        const next = { ...prev };
        keys.forEach(k => { if (highlighted) next[k] = true; else delete next[k]; });
        return next;
      });
      setSelectedVerses({});
      setIsSelectionMode(false);
    } catch (error) {
      console.error("Failed to update highlights", error);
      alert("Não foi possível atualizar os destaques. Tente novamente.");
    }
  };

  const handleCopySelected = async () => {
    if (Object.keys(selectedVerses).length === 0) return;
    
    const text = formatSelectedText();
    const ref = formatSelectedRef();
    
    try {
      await navigator.clipboard.writeText(`${ref}\n\n${text}\n\n${renderedChapters[0].copyright}`);
      alert("Versículos copiados para a área de transferência!");
    } catch (err) {
      console.error("Clipboard failed", err);
      alert("Erro ao copiar para área de transferência.");
    }
    
    // Clear selection and close selection mode
    setSelectedVerses({});
    setIsSelectionMode(false);
  };

  // --- Actions ---
  const cycleFontSize = () => {
    const next = FONT_SIZES[(FONT_SIZES.indexOf(fontSize) + 1) % FONT_SIZES.length];
    localStorage.setItem('font_size', next);
    setFontSize(next);
  };

  const toggleTheme = () => {
    saveTheme(!isDarkMode);
    setIsDarkMode(!isDarkMode);
  };

  const handleToggleFavorite = async (chapter: RenderedChapter) => {
    if (!await checkAuth()) return;
    const ref = chapterRef(chapter);
    try {
      const added = (await toggleFavorite(ref)) === 'added';
      setFavoriteRefs(prev => {
        const next = new Set(prev);
        if (added) next.add(ref); else next.delete(ref);
        return next;
      });
    } catch (error) {
      console.error("Failed to toggle favorite", error);
      alert("Não foi possível atualizar o favorito. Tente novamente.");
    }
  };

  // --- Programmatic navigation ---
  /** Replaces the page with one chapter; the layout effect below then positions the verse. */
  const showChapter = useCallback(async (book: BibleBook, chapterIndex: number, verse?: number, flash = true) => {
    const navigation = ++navigationRef.current;
    isFetchingRef.current = true;
    directionRef.current = 0;
    waitingStepRef.current = null;
    setLoadFailed(false);
    setFailedStep(null);
    setCurrentTitle(`${book.name} ${chapterIndex + 1}${verse ? `:${verse}` : ''}`);
    try {
      const chapter = await loadRenderedChapter(book, chapterIndex);
      if (navigation !== navigationRef.current) return;
      const verseId = verse ? `verse-${chapter.key}-${verse}` : null;
      anchorRef.current = null;
      scrollTargetRef.current = { verseId };
      setRenderedChapters([chapter]);
      setActiveChapterKey(chapter.key);
      rememberPosition(verse ? `${chapter.key}-${verse}` : chapter.key);
      setFlashVerseId(flash ? verseId : null);
    } catch (error) {
      if (navigation !== navigationRef.current) return;
      console.error("Failed to load chapter", error);
      failedTargetRef.current = { book, chapterIndex, verse };
      setRenderedChapters([]);
      setLoadFailed(true);
    }
  }, []);

  // Scroll corrections run before paint, so inserting chapters never moves what is being read
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const target = scrollTargetRef.current;
    const anchor = anchorRef.current;
    if (target) {
      scrollTargetRef.current = null;
      const el = target.verseId && document.getElementById(target.verseId);
      container.scrollTop = el ? container.scrollTop + offsetIn(container, el) - container.clientHeight * 0.15 : 0;
      placeRef.current = null;
      if (el) rememberPlace(el.id);
    } else if (anchor) {
      anchorRef.current = null;
      const el = document.getElementById(anchor.id);
      if (el) container.scrollTop += el.getBoundingClientRect().top - anchor.top;
      rememberPlace(placeRef.current?.id);
    }
    lastTopRef.current = container.scrollTop;
    isFetchingRef.current = false;
  }, [renderedChapters]);

  // Turning the phone, changing the text size or a font that arrives late lays the text out again.
  // Resize observers run before the visibility observer below, so the place is still the one being read.
  useEffect(() => {
    const container = containerRef.current!;
    const observer = new ResizeObserver(() => {
      const place = placeRef.current;
      const verse = place && document.getElementById(place.id);
      if (!verse) return;
      // A shorter screen could hide it; otherwise it must not move at all, as when chapters are inserted
      const top = container.clientHeight === place.height ? place.top : Math.min(place.top, container.clientHeight * 0.4);
      container.scrollTop += offsetIn(container, verse) - top;
      lastTopRef.current = container.scrollTop;
      rememberPlace(verse.id);
    });
    observer.observe(textRef.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!flashVerseId) return;
    const timer = setTimeout(() => setFlashVerseId(null), 2000);
    return () => clearTimeout(timer);
  }, [flashVerseId]);

  // Counts today for the streak, also when the app stayed open since yesterday
  useEffect(() => {
    let logged = '';
    const logToday = () => {
      if (document.visibilityState === 'hidden' || logged === localDate()) return;
      logged = localDate();
      logReading();
    };
    logToday();
    document.addEventListener('visibilitychange', logToday);
    return () => document.removeEventListener('visibilitychange', logToday);
  }, []);

  // --- Initial Load ---
  useEffect(() => {
    // A pending deep link wins over the last position read
    const lastRead = parseNavKey(localStorage.getItem('last_read_chapter'));
    localStorage.removeItem('pending_nav_chapter');
    for (const target of [pendingNavRef.current, lastRead]) {
      const book = target && BIBLE.find(b => b.abbrev === target.bookAbbrev);
      if (target && book && target.chapterIndex < book.verseCounts.length) {
        showChapter(book, target.chapterIndex, target.verse, target === pendingNavRef.current);
        return;
      }
    }
    showChapter(BIBLE[0], 0);
  }, [showChapter]);

  // --- Infinite Scroll Logic ---
  /** Adds the chapter after (1) or before (-1) the ones on the page, in place of the one at the other end. */
  const extend = useCallback(async (step: 1 | -1, asked = false) => {
    if (isFetchingRef.current || renderedChapters.length === 0) return;
    // Only a chapter the reader has scrolled past may leave; otherwise short chapters would replace each other endlessly
    const mustWait = () => {
      if (asked || renderedChapters.length < MAX_RENDERED_CHAPTERS) return false;
      const leaving = document.getElementById(`chapter-${renderedChapters[step > 0 ? 0 : renderedChapters.length - 1].key}`);
      const view = containerRef.current!.getBoundingClientRect();
      const box = leaving?.getBoundingClientRect();
      return directionRef.current !== step || Boolean(box && box.bottom > view.top && box.top < view.bottom);
    };
    waitingStepRef.current = mustWait() ? step : null;
    if (waitingStepRef.current) return;
    const edge = step > 0 ? renderedChapters[renderedChapters.length - 1] : renderedChapters[0];
    const target = adjacentChapter(edge.bookAbbrev, edge.chapterIndex, step);
    if (!target) return;

    const navigation = navigationRef.current;
    isFetchingRef.current = true;
    try {
      const chapter = await loadRenderedChapter(target.book, target.chapterIndex);
      if (navigation !== navigationRef.current) return;
      if (mustWait()) {
        waitingStepRef.current = step;
        isFetchingRef.current = false;
        return;
      }
      // Remember where the neighbouring chapter is; the layout effect keeps it there
      const section = document.getElementById(`chapter-${edge.key}`);
      if (section) anchorRef.current = { id: section.id, top: section.getBoundingClientRect().top };
      setFailedStep(null);
      setRenderedChapters(prev =>
        step > 0
          ? [...prev, chapter].slice(-MAX_RENDERED_CHAPTERS)
          : [chapter, ...prev].slice(0, MAX_RENDERED_CHAPTERS)
      );
    } catch (error) {
      if (navigation !== navigationRef.current) return;
      console.error("Failed to load the next chapter", error);
      isFetchingRef.current = false;
      setFailedStep(step);
    }
  }, [renderedChapters]);

  const handleScroll = () => {
    followScroll();
    const top = containerRef.current!.scrollTop;
    if (top !== lastTopRef.current) directionRef.current = top > lastTopRef.current ? 1 : -1;
    lastTopRef.current = top;
    if (waitingStepRef.current) extend(waitingStepRef.current);
  };

  // Observers for Infinite Scroll
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          if (entry.target === topSentinelRef.current) {
            extend(-1);
          } else if (entry.target === bottomSentinelRef.current) {
            extend(1);
          }
        }
      });
    }, { root: containerRef.current, rootMargin: '600px 0px' });

    if (topSentinelRef.current) observer.observe(topSentinelRef.current);
    if (bottomSentinelRef.current) observer.observe(bottomSentinelRef.current);

    return () => observer.disconnect();
  }, [extend]);

  // Observer for updating Title based on Visibility
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver((entries) => {
      // Sort by intersection ratio (most visible first) or top position
      const visible = entries.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);

      if (visible.length > 0) {
        const target = visible[0].target as HTMLElement;
        const verse = target.getAttribute('data-verse');

        // Identify which chapter we are in
        const chapterKey = target.closest('section')?.getAttribute('data-key');
        if (chapterKey) {
          // Update active chapter key for header actions
          setActiveChapterKey(chapterKey);
          rememberPlace(target.id);
          // The first verse reopens at the top, where the chapter title shows
          rememberPosition(verse && verse !== '1' ? `${chapterKey}-${verse}` : chapterKey);

          const c = renderedChapters.find(ch => ch.key === chapterKey);
          if (c) {
            if (verse) {
              setCurrentTitle(`${c.bookName} ${c.chapterIndex + 1}:${verse}`);
            } else {
              setCurrentTitle(`${c.bookName} ${c.chapterIndex + 1}`);
            }
          }
        }
      }
    }, {
      root: container,
      threshold: [0.1, 0.5, 1.0],
      rootMargin: "-10% 0px -60% 0px" // Adjusted focus area
    });

    // Need to observe new elements after render
    setTimeout(() => {
      const verseElements = container.querySelectorAll('article > p');
      verseElements.forEach(el => observer.observe(el));
    }, 100); // Small delay to ensure DOM is ready

    return () => observer.disconnect();
  }, [renderedChapters]); // Re-attach when chapters change


  // --- Navigation Handlers ---
  /** Moves on when the chapters are too short for scrolling to bring the next one. */
  const stepButton = (step: 1 | -1) => {
    const edge = renderedChapters[step > 0 ? renderedChapters.length - 1 : 0];
    const target = adjacentChapter(edge.bookAbbrev, edge.chapterIndex, step);
    return target && (
      <div className="text-center">
        <button
          type="button"
          onClick={() => showChapter(target.book, target.chapterIndex)}
          className="min-h-11 px-5 rounded-full border border-primary/40 text-sm font-bold text-gold dark:text-primary hover:bg-primary/10"
        >
          {step > 0 ? 'Ir para' : 'Voltar para'} {target.book.name} {target.chapterIndex + 1}
        </button>
      </div>
    );
  };

  const openModal = () => {
    setModalStep('BOOKS');
    setSelectedBook(null);
    setSelectedChapterIdx(null);
    setModalOpen(true);
  };

  const handleBookSelect = (book: BibleBook) => {
    setSelectedBook(book);
    setModalStep('CHAPTERS');
  };

  const handleChapterSelect = (idx: number) => {
    setSelectedChapterIdx(idx);
    setModalStep('VERSES');
  };

  const handleVerseSelect = (verseIdx: number) => {
    if (selectedBook && selectedChapterIdx !== null) {
      showChapter(selectedBook, selectedChapterIdx, verseIdx + 1);
      setModalOpen(false);
    }
  };

  // --- Note Handling ---
  const handleOpenNoteModal = async (chapter: RenderedChapter) => {
    try {
      const savedNote = await getNote(chapter.bookAbbrev, chapter.chapterIndex);
      setActiveNoteChapter(chapter);
      setCurrentNote(savedNote);
      setStoredNote(savedNote);
      setNoteModalOpen(true);
    } catch (error) {
      // Never open an empty editor here: saving it would replace the stored note
      console.error("Failed to load note", error);
      alert("Não foi possível carregar sua anotação. Nada foi alterado. Tente novamente.");
    }
  };

  const closeNote = () => {
    if (confirmDiscard(currentNote !== storedNote)) setNoteModalOpen(false);
  };

  const handleSaveNote = async () => {
    if (activeNoteChapter) {
      try {
        await saveNote(activeNoteChapter.bookAbbrev, activeNoteChapter.chapterIndex, currentNote);
        setNoteModalOpen(false);
      } catch (error) {
        console.error("Failed to save note", error);
        alert("Erro ao salvar anotação. Seu texto continua aberto; tente novamente.");
      }
    }
  };

  // --- Modal Content ---
  const renderModalContent = () => {
    if (modalStep === 'BOOKS') {
      const filteredBible = BIBLE.filter(book => {
        const query = normalizeText(bookSearchQuery);
        return normalizeText(book.name).includes(query) || normalizeText(book.abbrev).includes(query);
      });

      const otBooks = filteredBible.filter(b => !isNewTestament(b.abbrev));
      const ntBooks = filteredBible.filter(b => isNewTestament(b.abbrev));

      return (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-white dark:bg-[#1e1e1e]">
          {/* Combobox Search Bar */}
          <div className="px-4 py-3 shrink-0 border-b border-gray-100 dark:border-white/5 flex flex-col gap-2 bg-gray-50/50 dark:bg-white/[0.02]">
            <div className="relative flex items-center">
              <span aria-hidden="true" className="material-symbols-outlined absolute left-3 text-gray-600 dark:text-gray-400 pointer-events-none select-none text-xl">search</span>
              <input
                type="text"
                aria-label="Pesquisar livro"
                placeholder="Pesquisar livro... (ex: Gênesis, mt, sl)"
                value={bookSearchQuery}
                onChange={(e) => setBookSearchQuery(e.target.value)}
                className="w-full pl-10 pr-10 py-2 bg-white dark:bg-[#2a2a2a] border border-gray-200 dark:border-white/10 rounded-full text-sm placeholder-gray-500 dark:placeholder-gray-400 text-[#1c1a0d] dark:text-[#fcfbf8] focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
              />
              {bookSearchQuery && (
                <button
                  type="button"
                  aria-label="Limpar pesquisa"
                  onClick={() => setBookSearchQuery("")}
                  className="absolute right-3 p-1 rounded-full text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-300 flex items-center justify-center"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-sm font-bold">close</span>
                </button>
              )}
            </div>
          </div>

          {/* Book Lists Sectioned and Colored */}
          <div className="flex-1 overflow-y-auto p-4 pb-16 custom-scrollbar flex flex-col gap-6">
            {/* Old Testament (Antigo Testamento) */}
            {otBooks.length > 0 && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-5 bg-emerald-500 rounded-full"></span>
                  <h4 className="font-serif text-sm font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Antigo Testamento</h4>
                  <span className="text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded-full font-bold">{otBooks.length}</span>
                </div>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-3">
                  {otBooks.map(book => (
                    <button
                      key={book.abbrev}
                      type="button"
                      aria-label={book.name}
                      onClick={() => handleBookSelect(book)}
                      className="aspect-square flex flex-col items-center justify-center rounded-2xl bg-emerald-50/40 hover:bg-emerald-50 dark:bg-emerald-500/5 dark:hover:bg-emerald-500/15 border border-emerald-100/50 dark:border-emerald-500/10 hover:border-emerald-300 dark:hover:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 transition-all hover:-translate-y-0.5 shadow-sm p-1 active:scale-95 duration-200 text-center"
                    >
                      <span className="font-bold text-sm sm:text-base leading-tight">{formatAbbrev(book.abbrev)}</span>
                      <span className="text-[9px] sm:text-[10px] opacity-75 dark:opacity-60 font-medium truncate max-w-full px-0.5 leading-tight">{book.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* New Testament (Novo Testamento) */}
            {ntBooks.length > 0 && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-5 bg-amber-500 rounded-full"></span>
                  <h4 className="font-serif text-sm font-bold text-amber-800 dark:text-amber-400 uppercase tracking-wider">Novo Testamento</h4>
                  <span className="text-[10px] bg-amber-500/10 text-amber-800 dark:text-amber-400 px-2 py-0.5 rounded-full font-bold">{ntBooks.length}</span>
                </div>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(80px,1fr))] gap-3">
                  {ntBooks.map(book => (
                    <button
                      key={book.abbrev}
                      type="button"
                      aria-label={book.name}
                      onClick={() => handleBookSelect(book)}
                      className="aspect-square flex flex-col items-center justify-center rounded-2xl bg-amber-50/40 hover:bg-amber-50 dark:bg-amber-500/5 dark:hover:bg-amber-500/15 border border-amber-100/50 dark:border-amber-500/10 hover:border-amber-300 dark:hover:border-amber-500/30 text-amber-800 dark:text-amber-300 transition-all hover:-translate-y-0.5 shadow-sm p-1 active:scale-95 duration-200 text-center"
                    >
                      <span className="font-bold text-sm sm:text-base leading-tight">{formatAbbrev(book.abbrev)}</span>
                      <span className="text-[9px] sm:text-[10px] opacity-75 dark:opacity-60 font-medium truncate max-w-full px-0.5 leading-tight">{book.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Empty State */}
            {otBooks.length === 0 && ntBooks.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-gray-600 dark:text-gray-400">
                <span aria-hidden="true" className="material-symbols-outlined text-4xl mb-2">menu_book</span>
                <p className="text-sm font-medium">Nenhum livro encontrado para "{bookSearchQuery}"</p>
              </div>
            )}
          </div>
        </div>
      );
    }
    if (modalStep === 'CHAPTERS' && selectedBook) {
      return (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex items-center gap-2 p-4 pb-2 shrink-0">
            <button type="button" aria-label="Voltar aos livros" onClick={() => setModalStep('BOOKS')} className="p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-full"><span aria-hidden="true" className="material-symbols-outlined text-[#1c1a0d] dark:text-[#fcfbf8]">arrow_back</span></button>
            <h3 className="font-bold text-lg text-[#1c1a0d] dark:text-[#fcfbf8]">{selectedBook.name}</h3>
          </div>
          <div className="flex-1 overflow-y-auto p-4 pb-16 custom-scrollbar">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(60px,1fr))] gap-3">
              {selectedBook.verseCounts.map((verseCount, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Capítulo ${idx + 1}, ${verseCount} versículos`}
                  onClick={() => handleChapterSelect(idx)}
                  className="aspect-square flex flex-col items-center justify-center rounded-lg bg-gray-50 dark:bg-white/5 hover:bg-primary/10 hover:text-gold dark:hover:text-primary transition-colors border border-gray-100 dark:border-white/10 relative shadow-sm"
                >
                  <span className="font-bold text-xl text-[#1c1a0d] dark:text-[#fcfbf8]">{idx + 1}</span>
                  <span className="text-[10px] text-gray-600 dark:text-gray-400 absolute bottom-1 right-1">{verseCount}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }
    if (modalStep === 'VERSES' && selectedBook && selectedChapterIdx !== null) {
      return (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex items-center gap-2 p-4 pb-2 shrink-0">
            <button type="button" aria-label="Voltar aos capítulos" onClick={() => setModalStep('CHAPTERS')} className="p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-full"><span aria-hidden="true" className="material-symbols-outlined text-[#1c1a0d] dark:text-[#fcfbf8]">arrow_back</span></button>
            <h3 className="font-bold text-lg text-[#1c1a0d] dark:text-[#fcfbf8]">{selectedBook.name} {selectedChapterIdx + 1}</h3>
          </div>
          <div className="flex-1 overflow-y-auto p-4 pb-16 custom-scrollbar">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(60px,1fr))] gap-3">
              {Array.from({ length: selectedBook.verseCounts[selectedChapterIdx] }, (_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Versículo ${idx + 1}`}
                  onClick={() => handleVerseSelect(idx)}
                  className="aspect-square flex items-center justify-center rounded-lg bg-gray-50 dark:bg-white/5 hover:bg-primary/10 hover:text-gold dark:hover:text-primary transition-colors border border-gray-100 dark:border-white/10 shadow-sm"
                >
                  <span className="font-bold text-xl text-[#1c1a0d] dark:text-[#fcfbf8]">{idx + 1}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="flex flex-col h-full bg-background-light dark:bg-background-dark relative">
      {/* Top Navigation Bar / Selection Bar Overlay */}
      <header className={`sticky top-0 z-40 border-b transition-all duration-300 ${
        isSelectionMode 
          ? 'bg-primary text-[#1c1a0d] border-primary/20 shadow-lg' 
          : 'bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-md border-gray-100 dark:border-white/10'
      }`}>
        <div className="flex items-center justify-between px-4 h-16 max-w-2xl mx-auto w-full">
          {isSelectionMode ? (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Cancelar seleção"
                  onClick={() => {
                    setSelectedVerses({});
                    setIsSelectionMode(false);
                  }}
                  className="p-2 hover:bg-black/10 rounded-full transition-colors flex items-center justify-center"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-2xl font-bold">close</span>
                </button>
                <span role="status" className="font-bold text-sm font-sans shrink-0">
                  {Object.keys(selectedVerses).length} sel.
                </span>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                <button
                  onClick={handleAnnotateSelected}
                  disabled={Object.keys(selectedVerses).length === 0}
                  className={`flex items-center gap-1 bg-black/5 hover:bg-black/10 text-black px-2.5 py-1.5 rounded-full font-bold text-[10px] sm:text-xs shadow-sm transition-all active:scale-95 shrink-0 ${
                    Object.keys(selectedVerses).length === 0 ? 'opacity-40 cursor-not-allowed' : ''
                  }`}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-xs sm:text-sm font-bold">edit_note</span>
                  Anotar
                </button>

                <button
                  onClick={handleHighlightSelected}
                  disabled={Object.keys(selectedVerses).length === 0}
                  className={`flex items-center gap-1 bg-black/5 hover:bg-black/10 text-black px-2.5 py-1.5 rounded-full font-bold text-[10px] sm:text-xs shadow-sm transition-all active:scale-95 shrink-0 ${
                    Object.keys(selectedVerses).length === 0 ? 'opacity-40 cursor-not-allowed' : ''
                  }`}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-xs sm:text-sm font-bold">
                    {isAllHighlighted ? 'ink_eraser' : 'border_color'}
                  </span>
                  {isAllHighlighted ? 'Apagar' : 'Destacar'}
                </button>

                <button
                  onClick={handleCopySelected}
                  disabled={Object.keys(selectedVerses).length === 0}
                  className={`flex items-center gap-1 bg-black/5 hover:bg-black/10 text-black px-2.5 py-1.5 rounded-full font-bold text-[10px] sm:text-xs shadow-sm transition-all active:scale-95 shrink-0 ${
                    Object.keys(selectedVerses).length === 0 ? 'opacity-40 cursor-not-allowed' : ''
                  }`}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-xs sm:text-sm font-bold">content_copy</span>
                  Copiar
                </button>

                <button
                  onClick={handleSaveSelected}
                  disabled={Object.keys(selectedVerses).length === 0}
                  className={`flex items-center gap-1 bg-black text-white px-3 py-1.5 rounded-full font-bold text-[10px] sm:text-xs shadow-md transition-all active:scale-95 shrink-0 ${
                    Object.keys(selectedVerses).length === 0 ? 'opacity-40 cursor-not-allowed' : 'hover:bg-black/80'
                  }`}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-xs sm:text-sm">bookmark</span>
                  Salvar
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={openModal}
                className="flex items-center gap-1 text-[#1c1a0d] dark:text-[#fcfbf8] font-bold text-lg hover:opacity-70 transition-opacity"
              >
                {currentTitle}
                <span aria-hidden="true" className="material-symbols-outlined text-gold dark:text-primary text-2xl">expand_more</span>
              </button>

              <div className="flex items-center gap-4">
                <button onClick={toggleTheme} className="text-gold dark:text-primary hover:bg-primary/10 p-2 rounded-full transition-colors flex items-center justify-center" title={isDarkMode ? "Modo Claro" : "Modo Escuro"} aria-label={isDarkMode ? "Usar modo claro" : "Usar modo escuro"}>
                  <span aria-hidden="true" className="material-symbols-outlined">
                    {isDarkMode ? 'light_mode' : 'dark_mode'}
                  </span>
                </button>
                <button type="button" aria-label={`Tamanho do texto: ${fontSize === 'normal' ? 'normal' : fontSize === 'large' ? 'grande' : 'muito grande'}`} onClick={cycleFontSize} className="text-gold dark:text-primary hover:bg-primary/10 p-2 rounded-full transition-colors flex items-center justify-center">
                  <span aria-hidden="true" className="material-symbols-outlined">text_fields</span>
                  <span className="text-[10px] ml-1 font-bold">{fontSize === 'normal' ? 'A' : fontSize === 'large' ? 'A+' : 'A++'}</span>
                </button>
                <button type="button" aria-label="Favoritar capítulo" aria-pressed={headerIsFavorite} onClick={() => activeChapter && handleToggleFavorite(activeChapter)} className="text-gold dark:text-primary hover:bg-primary/10 p-2 rounded-full transition-colors">
                  <span aria-hidden="true" className={`material-symbols-outlined ${headerIsFavorite ? 'filled-icon' : ''}`}>
                    {headerIsFavorite ? 'bookmark' : 'bookmark_border'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Navigation Modal */}
      {modalOpen && (
        <Modal
          labelledBy="picker-title"
          onClose={() => setModalOpen(false)}
          overlayClassName="fixed inset-0 z-50 bg-black/50 flex flex-col justify-end sm:justify-center items-center backdrop-blur-sm animate-in fade-in duration-200 p-4"
          className="bg-white dark:bg-[#1e1e1e] w-full max-w-2xl h-[80vh] sm:h-[70vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-300"
        >
            <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
              <span id="picker-title" className="font-bold text-lg text-[#1c1a0d] dark:text-[#fcfbf8]">
                {modalStep === 'BOOKS' ? 'Selecionar Livro' :
                  modalStep === 'CHAPTERS' ? 'Selecionar Capítulo' : 'Selecionar Versículo'}
              </span>
              <button type="button" aria-label="Fechar" onClick={() => setModalOpen(false)} className="p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-full">
                <span aria-hidden="true" className="material-symbols-outlined text-[#1c1a0d] dark:text-[#fcfbf8]">close</span>
              </button>
            </div>
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {renderModalContent()}
            </div>
        </Modal>
      )}

      {/* Custom Chapter Swap Confirmation Modal */}
      {swapConfirmOpen && (
        <Modal
          labelledBy="swap-title"
          onClose={() => {
            setSwapConfirmOpen(false);
            setPendingSwapData(null);
          }}
          overlayClassName="fixed inset-0 z-[100] bg-black/60 flex flex-col justify-end sm:justify-center items-center backdrop-blur-sm animate-in fade-in duration-200 p-4"
          className="bg-white dark:bg-[#1e1e1e] w-full max-w-md rounded-3xl shadow-2xl p-6 flex flex-col items-center text-center animate-in slide-in-from-bottom duration-300"
        >
            <div className="bg-primary/10 p-4 rounded-full mb-4 flex items-center justify-center">
              <span aria-hidden="true" className="material-symbols-outlined text-gold dark:text-primary text-4xl">warning</span>
            </div>
            
            <h3 id="swap-title" className="font-serif text-xl font-bold text-[#1c1a0d] dark:text-[#fcfbf8] mb-3">
              Mudar de Capítulo?
            </h3>
            
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-6 leading-relaxed">
              Você só pode selecionar versículos do mesmo capítulo. Deseja descartar a seleção anterior e iniciar uma nova neste capítulo?
            </p>
            
            <div className="flex items-center gap-3 w-full">
              <button
                onClick={() => {
                  setSwapConfirmOpen(false);
                  setPendingSwapData(null);
                }}
                className="flex-1 py-3 px-4 rounded-full font-bold text-sm border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 active:scale-95 transition-all"
              >
                Cancelar
              </button>
              
              <button
                onClick={() => {
                  if (pendingSwapData) {
                    setSelectedVerses({ [pendingSwapData.key]: pendingSwapData.info });
                  }
                  setSwapConfirmOpen(false);
                  setPendingSwapData(null);
                }}
                className="flex-1 py-3 px-4 rounded-full font-bold text-sm bg-primary text-[#1c1a0d] hover:opacity-90 active:scale-95 transition-all shadow-md"
              >
                Sim
              </button>
            </div>
        </Modal>
      )}

      {/* Footnote of the Bible text */}
      {footnote && (
        <Modal
          labelledBy="footnote-title"
          onClose={() => setFootnote(null)}
          overlayClassName="fixed inset-0 z-50 bg-black/50 flex flex-col justify-end sm:justify-center items-center backdrop-blur-sm animate-in fade-in duration-200 p-4"
          className="bg-white dark:bg-[#1e1e1e] w-full max-w-md max-h-[60vh] rounded-3xl shadow-2xl p-6 flex flex-col animate-in slide-in-from-bottom duration-300"
        >
          <div className="flex items-center justify-between mb-2 shrink-0">
            <h3 id="footnote-title" className="font-bold text-lg text-[#1c1a0d] dark:text-[#fcfbf8]">Nota de {footnote.ref}</h3>
            <button type="button" aria-label="Fechar" onClick={() => setFootnote(null)} className="p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-full">
              <span aria-hidden="true" className="material-symbols-outlined text-[#1c1a0d] dark:text-[#fcfbf8]">close</span>
            </button>
          </div>
          <p className="overflow-y-auto font-serif text-lg leading-relaxed text-[#1c1a0d] dark:text-[#e0e0e0]">{footnote.text}</p>
        </Modal>
      )}

      {/* Note Modal */}
      {noteModalOpen && (
        <Modal
          labelledBy="note-title"
          onClose={closeNote}
          overlayClassName="fixed inset-0 z-50 bg-black/50 flex flex-col justify-end sm:justify-center items-center backdrop-blur-sm animate-in fade-in duration-200"
          className="bg-white dark:bg-[#1e1e1e] w-full max-w-2xl h-[60vh] sm:h-[400px] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-300"
        >
            <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-800">
              <span id="note-title" className="font-bold text-lg text-[#1c1a0d] dark:text-[#fcfbf8] flex items-center gap-2">
                <span aria-hidden="true" className="material-symbols-outlined text-gold dark:text-primary">edit_note</span>
                Anotação: {activeNoteChapter?.bookName} {activeNoteChapter?.chapterIndex !== undefined ? activeNoteChapter.chapterIndex + 1 : ''}
              </span>
              <div className="flex items-center gap-2">
                <button onClick={handleSaveNote} className="text-gold dark:text-primary font-bold px-3 py-1 rounded-full hover:bg-primary/10 transition-colors">
                  Salvar
                </button>
                <button type="button" aria-label="Fechar" onClick={closeNote} className="p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-full">
                  <span aria-hidden="true" className="material-symbols-outlined text-[#1c1a0d] dark:text-[#fcfbf8]">close</span>
                </button>
              </div>
            </div>
            <div className="flex-1 p-4">
              <textarea
                className="w-full h-full resize-none bg-transparent border-none outline-none text-lg text-[#1c1a0d] dark:text-[#e0e0e0] placeholder-gray-400"
                aria-label="Texto da anotação"
                placeholder="Escreva suas reflexões sobre este capítulo..."
                maxLength={MAX_CHAPTER_NOTE}
                value={currentNote}
                onChange={(e) => setCurrentNote(e.target.value)}
                autoFocus
              />
            </div>
        </Modal>
      )}

      {/* Independent Verse Note Modal */}
      {verseNoteModalOpen && (
        <Modal
          labelledBy="verse-note-title"
          onClose={closeVerseNote}
          overlayClassName="fixed inset-0 z-50 bg-black/50 flex flex-col justify-end sm:justify-center items-center backdrop-blur-sm animate-in fade-in duration-200 p-4"
          className="bg-white dark:bg-[#1e1e1e] w-full max-w-lg rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-300"
        >
            <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-white/5 bg-gray-50/50 dark:bg-black/10">
              <span id="verse-note-title" className="font-bold text-base text-[#1c1a0d] dark:text-[#fcfbf8] flex items-center gap-2">
                <span aria-hidden="true" className="material-symbols-outlined text-gold dark:text-primary">edit_note</span>
                Anotação: {activeVerseNoteRef}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleSaveVerseNote}
                  className="bg-primary text-[#1c1a0d] font-bold px-4 py-1.5 rounded-full hover:opacity-90 transition-all text-xs shadow-sm active:scale-95"
                >
                  Salvar
                </button>
                <button
                  type="button"
                  aria-label="Fechar"
                  onClick={closeVerseNote}
                  className="p-1.5 hover:bg-gray-100 dark:hover:bg-white/5 rounded-full"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[#1c1a0d] dark:text-[#fcfbf8]">close</span>
                </button>
              </div>
            </div>
            <div className="p-5 h-64">
              <textarea
                className="w-full h-full resize-none bg-transparent border-none outline-none text-base text-[#1c1a0d] dark:text-[#e0e0e0] placeholder-gray-400 font-sans leading-relaxed"
                aria-label="Texto da anotação"
                placeholder="Escreva sua anotação pessoal independente para este versículo..."
                maxLength={MAX_VERSE_NOTE}
                value={currentVerseNoteText}
                onChange={(e) => setCurrentVerseNoteText(e.target.value)}
                autoFocus
              />
            </div>
        </Modal>
      )}

      {/* Main Content with Infinite Scroll */}
      <main
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto relative no-scrollbar [overflow-anchor:none]"
      >
        <h1 className="sr-only">Leitura da Bíblia</h1>
        <div ref={topSentinelRef} className="h-4 w-full" />

        <div ref={textRef} className="max-w-2xl mx-auto px-6 py-6 space-y-12">
          <LocalMarksBanner onClaimed={loadMarks} />
          {loadFailed && (
            <LoadError message="Não foi possível carregar a Bíblia. Verifique sua conexão ou tente de novo em alguns minutos." onRetry={() => {
              const target = failedTargetRef.current;
              if (target) showChapter(target.book, target.chapterIndex, target.verse);
            }} />
          )}
          {!loadFailed && renderedChapters.length === 0 && (
            <p role="status" className="py-20 text-center text-sm">Carregando...</p>
          )}
          {renderedChapters.length > 0 && failedStep !== -1 && stepButton(-1)}
          {failedStep === -1 && (
            <LoadError message="Não foi possível carregar o capítulo anterior." onRetry={() => extend(-1, true)} />
          )}
          {renderedChapters.map((chapter) => (
            <ChapterSection 
              key={chapter.key} 
              chapter={chapter} 
              onAnnotate={handleOpenNoteModal} 
              fontSize={fontSize}
              selectedVerses={selectedVerses}
              onToggleSelection={handleToggleSelection}
              isSelectionMode={isSelectionMode}
              highlights={highlights}
              verseNotes={verseNotes}
              flashVerseId={flashVerseId}
              isFavorite={favoriteRefs.has(chapterRef(chapter))}
              onToggleFavorite={handleToggleFavorite}
              onOpenNote={openFootnote}
            />
          ))}
          {renderedChapters.length > 0 && failedStep !== 1 && stepButton(1)}
          {failedStep === 1 && (
            <LoadError message="Não foi possível carregar o próximo capítulo." onRetry={() => extend(1, true)} />
          )}
        </div>

        <div ref={bottomSentinelRef} className="h-20 w-full flex items-center justify-center">
          {isFetchingRef.current && <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>}
        </div>
      </main>
    </div>
  );
};

export default ReadingView;
