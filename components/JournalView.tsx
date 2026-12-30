import React, { useEffect, useState } from 'react';
import { Tab } from '../types';
import {
  getAllNotes, Note, getAllFavorites, Favorite, getSavedReplies, deleteSavedReply, SavedReply, canonicalRef,
  deleteFavorite, deleteNote, getUserId
} from '../services/api';
import { BIBLE, BOOK_NAMES } from '../services/bibleService';
import { getVerseNotes } from '../services/verseMarks';
import LocalMarksBanner from './LocalMarksBanner';
import { normalizeText, referenceToNavKey } from '../services/references';
import LoadError from './LoadError';
import Markdown from './Markdown';

/** Before saved replies had their own table they were stored under these names. */
const isLegacyReplyNote = (note: Note) => note.book_abbrev === 'Chat';
const isLegacyReplyFavorite = (fav: Favorite) => fav.verse_ref === 'Chat AI';

interface JournalViewProps {
  onNavigate?: (tab: Tab) => void;
}

const JournalView: React.FC<JournalViewProps> = ({ onNavigate }) => {
  const [activeTab, setActiveTab] = useState<'NOTES' | 'SAVED'>('NOTES');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [localNotes, setLocalNotes] = useState<Note[]>([]);
  const [localVerseNotes, setLocalVerseNotes] = useState<{ key: string; ref: string; text: string }[]>([]);
  const [localFavorites, setLocalFavorites] = useState<Favorite[]>([]);
  const [replies, setReplies] = useState<SavedReply[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  // Fetch data based on selected tab
  useEffect(() => {
    let isMounted = true;
    setLoadFailed(false);
    getUserId().then(userId => { if (isMounted) setSignedOut(!userId); });

    const loadNotes = async () => {
      setLoading(true);
      try {
        const [notes, verseNotes, replies] = await Promise.all([getAllNotes(), getVerseNotes(), getSavedReplies('note')]);
        if (isMounted) {
          setLocalNotes(notes);
          setLocalVerseNotes(Object.entries(verseNotes).map(([key, note]) => ({ key, ...note })));
          setReplies(replies);
        }
      } catch (error) {
        console.error("Failed to load notes", error);
        if (isMounted) {
          setLoadFailed(true);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    const loadFavorites = async () => {
      setLoading(true);
      try {
        const [favorites, replies] = await Promise.all([getAllFavorites(), getSavedReplies('favorite')]);
        if (isMounted) {
          setLocalFavorites(favorites);
          setReplies(replies);
        }
      } catch (error) {
        console.error("Failed to load favorites", error);
        if (isMounted) setLoadFailed(true);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    if (activeTab === 'NOTES') {
      loadNotes();
    } else {
      loadFavorites();
    }

    return () => {
      isMounted = false;
    };
  }, [activeTab, reloadCount]);

  const handleNoteClick = (note: Note) => {
    // Navigate to the note's book and chapter
    const navKey = `${note.book_abbrev}-${note.chapter_index}`;
    localStorage.setItem('pending_nav_chapter', navKey);
    if (onNavigate) {
      onNavigate(Tab.READING);
    }
  };

  const openInReader = (navKey: string) => {
    localStorage.setItem('pending_nav_chapter', navKey);
    onNavigate?.(Tab.READING);
  };

  // Verse note keys already are navigation keys, such as "gn-0-1"
  const handleVerseNoteClick = (vkey: string) => openInReader(vkey);

  const handleFavoriteClick = (fav: Favorite) => {
    const navKey = referenceToNavKey(fav.verse_ref, BIBLE);
    if (navKey) {
      openInReader(navKey);
    } else {
      alert("Não foi possível localizar esta passagem na Bíblia.");
    }
  };

  const confirmAndRemove = async (what: string, remove: () => Promise<void>) => {
    if (!window.confirm(`Remover ${what}? Não é possível desfazer.`)) return;
    try {
      await remove();
    } catch (error) {
      console.error('Failed to remove saved item', error);
      alert('Não foi possível remover. Tente novamente.');
    }
  };

  const removeReply = (reply: SavedReply) => confirmAndRemove('esta resposta salva', async () => {
    await deleteSavedReply(reply.id);
    setReplies(prev => prev.filter(r => r.id !== reply.id));
  });
  const removeFavorite = (fav: Favorite) => confirmAndRemove(
    isLegacyReplyFavorite(fav) ? 'esta resposta salva' : `${canonicalRef(fav.verse_ref)} dos salvos`,
    async () => {
      await deleteFavorite(fav.id);
      setLocalFavorites(prev => prev.filter(f => f.id !== fav.id));
    },
  );
  const removeLegacyNote = (note: Note) => confirmAndRemove('esta resposta salva', async () => {
    await deleteNote(note.id!);
    setLocalNotes(prev => prev.filter(n => n.id !== note.id));
  });

  const noteTitle = (note: Note) => `${BOOK_NAMES[note.book_abbrev] ?? note.book_abbrev} ${note.chapter_index + 1}`;
  const wanted = normalizeText(query);
  const matches = (...texts: string[]) => !wanted || texts.some(text => normalizeText(text).includes(wanted));

  const verseNotes = localVerseNotes.filter(note => matches(note.ref, note.text));
  const chapterNotes = localNotes.filter(note => !isLegacyReplyNote(note) && matches(noteTitle(note), note.text));
  const passages = localFavorites.filter(fav => !isLegacyReplyFavorite(fav) && matches(fav.verse_ref, fav.text));
  const visibleReplies = replies.filter(reply => matches(reply.text));
  const legacyReplies = (activeTab === 'NOTES'
    ? localNotes.filter(isLegacyReplyNote).map(note => ({ text: note.text, remove: () => removeLegacyNote(note) }))
    : localFavorites.filter(isLegacyReplyFavorite).map(fav => ({ text: fav.text, remove: () => removeFavorite(fav) }))
  ).filter(item => matches(item.text));
  const nothingFound = Boolean(wanted) && !loading && !loadFailed && legacyReplies.length + visibleReplies.length +
    (activeTab === 'NOTES' ? verseNotes.length + chapterNotes.length : passages.length) === 0;

  const renderReplies = () => (visibleReplies.length > 0 || legacyReplies.length > 0) && (
    <section className="space-y-3 pt-2">
      <h3 className="text-xs text-gray-600 dark:text-gray-400 uppercase tracking-widest pl-1 mb-1">Respostas da Bíblia AI</h3>
      {[...visibleReplies.map(reply => ({ text: reply.text, remove: () => removeReply(reply) })), ...legacyReplies]
        .map(({ text, remove }, idx) => (
          <article key={idx} className="bg-white dark:bg-white/5 p-5 rounded-2xl border border-gray-100 dark:border-white/10 shadow-sm">
            <div className="text-gray-600 dark:text-gray-300"><Markdown>{text}</Markdown></div>
            <button type="button" onClick={remove} className="mt-2 min-h-11 text-sm font-bold underline text-gray-600 dark:text-gray-300">
              Remover
            </button>
          </article>
        ))}
    </section>
  );

  return (
    <div className="flex flex-col h-full bg-background-light dark:bg-background-dark animate-in fade-in duration-300">
      
      {/* Top App Bar with Tabs Toggle */}
      <div className="shrink-0 z-30 bg-background-light/80 dark:bg-background-dark/80 backdrop-blur-md border-b border-gray-100 dark:border-white/5">
        <div className="flex items-center px-6 h-16 justify-between max-w-2xl mx-auto w-full">
          <button 
            onClick={() => onNavigate && onNavigate(Tab.READING)}
            aria-label="Voltar à leitura"
            className="size-11 flex items-center justify-start text-gray-600 dark:text-gray-400 hover:text-gold dark:hover:text-primary transition-colors"
          >
            <span aria-hidden="true" className="material-symbols-outlined">arrow_back_ios</span>
          </button>

          {/* Toggle Tabs */}
          <div className="flex bg-gray-100 dark:bg-white/5 rounded-xl p-1 shadow-inner">
            <button
              aria-pressed={activeTab === 'NOTES'}
              onClick={() => {
                setActiveTab('NOTES');
                setLoading(true);
              }}
              className={`px-5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'NOTES' 
                  ? 'bg-white dark:bg-[#332e18] text-[#1c1a0d] dark:text-white shadow-sm' 
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              Minhas Notas
            </button>
            <button
              aria-pressed={activeTab === 'SAVED'}
              onClick={() => {
                setActiveTab('SAVED');
                setLoading(true);
              }}
              className={`px-5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'SAVED' 
                  ? 'bg-white dark:bg-[#332e18] text-[#1c1a0d] dark:text-white shadow-sm' 
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              Salvos
            </button>
          </div>

          <button
            type="button"
            aria-label="Pesquisar no diário"
            aria-expanded={searchOpen}
            onClick={() => {
              setSearchOpen(open => !open);
              setQuery('');
            }}
            className="size-11 rounded-full bg-gray-200 dark:bg-white/10 flex items-center justify-center text-gray-700 dark:text-gray-300"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-xl">{searchOpen ? 'close' : 'search'}</span>
          </button>
        </div>
        {searchOpen && (
          <div className="px-6 pb-3">
            <input
              type="search"
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              aria-label="Pesquisar nas suas anotações e salvos"
              placeholder="Pesquisar..."
              className="w-full rounded-full border border-gray-300 bg-white px-4 py-2 text-base dark:border-white/20 dark:bg-[#2a2a2a] dark:text-white"
            />
          </div>
        )}
      </div>

      {/* Main Content */}
      <main className="min-h-0 flex-1 pb-28 max-w-2xl mx-auto px-6 w-full overflow-y-auto custom-scrollbar">
        <h1 className="sr-only">Diário</h1>
        <div className="space-y-4 pt-4">
          <LocalMarksBanner onClaimed={() => setReloadCount(n => n + 1)} />
          
          {loadFailed && !loading && (
            <LoadError
              message="Não foi possível carregar seu diário. Seus registros continuam salvos."
              onRetry={() => setReloadCount(n => n + 1)}
            />
          )}

          {signedOut && !loading && !loadFailed && (
            <div className="text-center py-20">
              <h3 className="font-bold text-[#1c1a0d] dark:text-white text-lg mb-1">Entre para ver seu diário</h3>
              <p className="text-gray-600 dark:text-gray-400 text-sm max-w-[280px] mx-auto leading-relaxed">
                Suas anotações e itens salvos ficam guardados na sua conta.
              </p>
              <button
                type="button"
                onClick={() => onNavigate?.(Tab.PROFILE)}
                className="mt-6 min-h-11 rounded-full bg-primary px-6 font-bold text-sm text-[#1c1a0d]"
              >
                Entrar
              </button>
            </div>
          )}

          {nothingFound && !signedOut && (
            <p role="status" className="text-center py-10 text-sm text-gray-600 dark:text-gray-300">Nada encontrado para "{query}".</p>
          )}

          {/* Notes Tab View */}
          {!loadFailed && (loading || !signedOut) && activeTab === 'NOTES' && (
            loading ? (
              <div className="flex justify-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
              </div>
            ) : (localNotes.length === 0 && localVerseNotes.length === 0 && replies.length === 0) ? (
              <div className="text-center py-20 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="bg-gray-100 dark:bg-white/5 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-5 border border-gray-200/50 dark:border-white/5">
                  <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 text-4xl">edit_note</span>
                </div>
                <h3 className="font-bold text-[#1c1a0d] dark:text-white text-lg mb-1">Seu diário está vazio</h3>
                <p className="text-gray-600 dark:text-gray-400 text-sm max-w-[280px] mx-auto leading-relaxed">
                  Navegue pelas Escrituras, selecione versículos e clique em "Anotar" para registrar suas reflexões pessoais.
                </p>
                <button 
                  onClick={() => onNavigate && onNavigate(Tab.READING)}
                  className="mt-6 bg-primary/10 hover:bg-primary/20 text-gold dark:text-primary font-bold text-xs px-5 py-2.5 rounded-full transition-all active:scale-[0.98]"
                >
                  Abrir Leitura
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Verse-level independent notes */}
                {verseNotes.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-xs text-gray-600 dark:text-gray-400 uppercase tracking-widest pl-1 mb-1">Anotações por Versículo</p>
                    <div className="grid gap-4">
                      {verseNotes.map((vnote) => (
                        <div
                          key={vnote.key}
                          className="group bg-white dark:bg-white/5 p-5 rounded-2xl border border-gray-100 dark:border-white/10 shadow-sm cursor-pointer hover:bg-primary/5 dark:hover:bg-primary/5 hover:border-primary/20 dark:hover:border-primary/20 transition-all duration-300 relative overflow-hidden"
                        >
                          <div className="absolute left-0 top-0 bottom-0 w-1 bg-transparent group-hover:bg-primary transition-all"></div>
                          <div className="flex items-center justify-between mb-2.5">
                            <div className="flex items-center gap-2">
                              <span aria-hidden="true" className="material-symbols-outlined text-gold dark:text-primary text-xl">edit_note</span>
                              <h4 className="font-serif font-bold text-[#1c1a0d] dark:text-white text-base leading-tight group-hover:text-gold dark:group-hover:text-primary transition-colors">
                                <button type="button" onClick={() => handleVerseNoteClick(vnote.key)} className="text-left after:absolute after:inset-0">
                                  {vnote.ref}
                                </button>
                              </h4>
                            </div>
                            <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 group-hover:text-gold dark:group-hover:text-primary transition-colors text-lg">
                              arrow_forward
                            </span>
                          </div>
                          <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed p-3 bg-gray-50/50 dark:bg-black/10 rounded-xl border border-gray-100/50 dark:border-white/5 font-sans whitespace-pre-wrap">
                            {vnote.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Chapter reflections */}
                {chapterNotes.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <p className="text-xs text-gray-600 dark:text-gray-400 uppercase tracking-widest pl-1 mb-1">Reflexões por Capítulo</p>
                    <div className="grid gap-4">
                      {chapterNotes.map((note, idx) => (
                        <div
                          key={note.id || idx}
                          className="group bg-white dark:bg-white/5 p-5 rounded-2xl border border-gray-100 dark:border-white/10 shadow-sm cursor-pointer hover:bg-primary/5 dark:hover:bg-primary/5 hover:border-primary/20 dark:hover:border-primary/20 transition-all duration-300 relative overflow-hidden"
                        >
                          <div className="absolute left-0 top-0 bottom-0 w-1 bg-transparent group-hover:bg-primary transition-all"></div>
                          <div className="flex items-center justify-between mb-2.5">
                            <div className="flex items-center gap-2">
                              <span aria-hidden="true" className="material-symbols-outlined text-gold dark:text-primary text-xl">menu_book</span>
                              <h4 className="font-serif font-bold text-[#1c1a0d] dark:text-white text-base leading-tight group-hover:text-gold dark:group-hover:text-primary transition-colors">
                                <button type="button" onClick={() => handleNoteClick(note)} className="text-left after:absolute after:inset-0">
                                  {noteTitle(note)}
                                </button>
                              </h4>
                            </div>
                            <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 group-hover:text-gold dark:group-hover:text-primary transition-colors text-lg">
                              arrow_forward
                            </span>
                          </div>
                          <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed p-3 bg-gray-50/50 dark:bg-black/10 rounded-xl border border-gray-100/50 dark:border-white/5 font-sans whitespace-pre-wrap line-clamp-4">
                            {note.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {renderReplies()}
              </div>
            )
          )}

          {/* Saved Tab View (Favorites) */}
          {!loadFailed && (loading || !signedOut) && activeTab === 'SAVED' && (
            loading ? (
              <div className="flex justify-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary"></div>
              </div>
            ) : (localFavorites.length === 0 && replies.length === 0) ? (
              <div className="text-center py-20 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="bg-gray-100 dark:bg-white/5 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-5 border border-gray-200/50 dark:border-white/5">
                  <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 text-4xl">bookmarks</span>
                </div>
                <h3 className="font-bold text-[#1c1a0d] dark:text-white text-lg mb-1">Nenhum capítulo salvo</h3>
                <p className="text-gray-600 dark:text-gray-400 text-sm max-w-[280px] mx-auto leading-relaxed">
                  Clique no ícone de marcador ou de estrela durante a leitura para salvar seus capítulos preferidos aqui.
                </p>
                <button 
                  onClick={() => onNavigate && onNavigate(Tab.READING)}
                  className="mt-6 bg-primary/10 hover:bg-primary/20 text-gold dark:text-primary font-bold text-xs px-5 py-2.5 rounded-full transition-all active:scale-[0.98]"
                >
                  Explorar a Bíblia
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {passages.length > 0 && (
                  <p className="text-xs text-gray-600 dark:text-gray-400 uppercase tracking-widest pl-1 mb-2">Seus Capítulos e Versículos Salvos</p>
                )}
                <div className="grid gap-4">
                  {passages.map((fav, idx) => (
                    <div
                      key={fav.id || idx}
                      className="group bg-white dark:bg-white/5 p-5 rounded-2xl border border-gray-100 dark:border-white/10 shadow-sm cursor-pointer hover:bg-primary/5 dark:hover:bg-primary/5 hover:border-primary/20 dark:hover:border-primary/20 transition-all duration-300 relative overflow-hidden"
                    >
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-transparent group-hover:bg-primary transition-all"></div>
                      <div className="flex items-center justify-between mb-2.5">
                        <div className="flex items-center gap-2">
                          <span aria-hidden="true" className="material-symbols-outlined text-gold dark:text-primary filled-icon text-xl">bookmark</span>
                          <h4 className="font-serif font-bold text-[#1c1a0d] dark:text-white text-lg leading-tight group-hover:text-gold dark:group-hover:text-primary transition-colors">
                            <button type="button" onClick={() => handleFavoriteClick(fav)} className="text-left after:absolute after:inset-0">
                              {canonicalRef(fav.verse_ref)}
                            </button>
                          </h4>
                        </div>
                        <span aria-hidden="true" className="material-symbols-outlined text-gray-600 dark:text-gray-400 group-hover:text-gold dark:group-hover:text-primary transition-colors text-lg">
                          arrow_forward
                        </span>
                      </div>
                      {fav.text && (
                        <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed line-clamp-2 italic bg-gray-50/50 dark:bg-black/10 p-3 rounded-xl border border-gray-100/50 dark:border-white/5 font-sans">
                          "{fav.text}"
                        </p>
                      )}
                      {/* Above the link that covers the card */}
                      <button
                        type="button"
                        aria-label={`Remover ${canonicalRef(fav.verse_ref)} dos salvos`}
                        onClick={() => removeFavorite(fav)}
                        className="relative z-10 mt-2 min-h-11 text-sm font-bold underline text-gray-600 dark:text-gray-300"
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
                {renderReplies()}
              </div>
            )
          )}

        </div>
      </main>

      {/* Floating Action Button (FAB) */}
      <div className="absolute bottom-6 right-6 z-30">
        <button 
          onClick={() => onNavigate && onNavigate(Tab.READING)}
          className="bg-primary hover:bg-[#d9ba0b] text-[#1c1a0d] w-14 h-14 rounded-full shadow-lg flex items-center justify-center active:scale-95 transition-transform group"
          title="Escolher versículo para anotar"
          aria-label="Escolher versículo para anotar"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-3xl font-bold transition-transform group-hover:rotate-90 duration-300">add</span>
        </button>
      </div>
    </div>
  );
};

export default JournalView;
