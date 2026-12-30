import { fetchAll, getUserId, requireUserId } from './api';
import { supabase } from './supabase';

/** Notes and highlights on single verses, keyed like "jo-2-16". They belong to the signed-in account. */
export type VerseNotes = Record<string, { ref: string; text: string }>;
export type Highlights = Record<string, boolean>;

const LOCAL_NOTES = 'user_verse_notes';
const LOCAL_HIGHLIGHTS = 'user_highlights';

const readLocal = <T extends object>(key: string): T => {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}');
    return value && typeof value === 'object' ? value : ({} as T);
  } catch {
    return {} as T;
  }
};

export const getVerseNotes = async (): Promise<VerseNotes> => {
  const userId = await getUserId();
  if (!userId) return {};
  const rows = await fetchAll<{ verse_key: string; verse_ref: string; text: string }>((from, to) =>
    supabase.from('verse_notes').select('verse_key, verse_ref, text').eq('user_id', userId).order('id').range(from, to),
  );
  return Object.fromEntries(rows.map((r) => [r.verse_key, { ref: r.verse_ref, text: r.text }]));
};

/** Saves the note on a verse; saving blank text removes it. */
export const saveVerseNote = async (key: string, ref: string, text: string): Promise<void> => {
  const userId = await requireUserId();
  const { error } = text.trim()
    ? await supabase.from('verse_notes').upsert(
        { user_id: userId, verse_key: key, verse_ref: ref, text, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,verse_key' },
      )
    : await supabase.from('verse_notes').delete().eq('user_id', userId).eq('verse_key', key);
  if (error) throw error;
};

/** Signed-out readers keep highlights in this browser only. */
export const getHighlights = async (): Promise<Highlights> => {
  const userId = await getUserId();
  if (!userId) return readLocal<Highlights>(LOCAL_HIGHLIGHTS);
  const rows = await fetchAll<{ verse_key: string }>((from, to) =>
    supabase.from('highlights').select('verse_key').eq('user_id', userId).order('id').range(from, to),
  );
  return Object.fromEntries(rows.map((r) => [r.verse_key, true]));
};

export const setHighlighted = async (keys: string[], highlighted: boolean): Promise<void> => {
  const userId = await getUserId();
  if (!userId) {
    const local = readLocal<Highlights>(LOCAL_HIGHLIGHTS);
    for (const key of keys) {
      if (highlighted) local[key] = true;
      else delete local[key];
    }
    localStorage.setItem(LOCAL_HIGHLIGHTS, JSON.stringify(local));
    return;
  }
  const { error } = highlighted
    ? await supabase.from('highlights').upsert(
        keys.map((verse_key) => ({ user_id: userId, verse_key })),
        { onConflict: 'user_id,verse_key', ignoreDuplicates: true },
      )
    : await supabase.from('highlights').delete().eq('user_id', userId).in('verse_key', keys);
  if (error) throw error;
};

/**
 * Earlier versions kept notes and highlights in the browser without saying whose they were.
 * Only the amount is shown until someone claims them.
 */
export const countLocalMarks = (): number =>
  Object.keys(readLocal(LOCAL_NOTES)).length + Object.keys(readLocal(LOCAL_HIGHLIGHTS)).length;

/**
 * Moves browser data into the account. A verse with a different note in each place keeps both texts,
 * the account's first; local data goes only after success.
 */
export const claimLocalMarks = async (): Promise<void> => {
  const userId = await requireUserId();
  const notes = Object.entries(readLocal<VerseNotes>(LOCAL_NOTES)).filter(([, note]) => note?.text?.trim());
  if (notes.length > 0) {
    const stored = await getVerseNotes();
    const rows = notes
      // Already there when an earlier attempt stopped halfway
      .filter(([key, note]) => !stored[key]?.text.includes(note.text))
      .map(([key, note]) => ({
        user_id: userId,
        verse_key: key,
        verse_ref: stored[key]?.ref ?? note.ref ?? key,
        text: stored[key] ? `${stored[key].text}\n\n${note.text}` : note.text,
        updated_at: new Date().toISOString(),
      }));
    if (rows.length > 0) {
      const { error } = await supabase.from('verse_notes').upsert(rows, { onConflict: 'user_id,verse_key' });
      if (error) throw error;
    }
  }
  const keys = Object.keys(readLocal(LOCAL_HIGHLIGHTS));
  if (keys.length > 0) await setHighlighted(keys, true);
  discardLocalMarks();
};

export const discardLocalMarks = () => {
  localStorage.removeItem(LOCAL_NOTES);
  localStorage.removeItem(LOCAL_HIGHLIGHTS);
};
