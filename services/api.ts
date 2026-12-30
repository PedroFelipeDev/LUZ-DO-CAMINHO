import { computeStreak, localDate } from './streak';
import { supabase } from './supabase';

export class NotSignedInError extends Error {
    constructor() {
        super('Not signed in');
        this.name = 'NotSignedInError';
    }
}

export const getUserId = async (): Promise<string | null> => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.user?.id ?? null;
};

/** Every write needs a user: failing loudly keeps callers from reporting false success. */
export const requireUserId = async (): Promise<string> => {
    const userId = await getUserId();
    if (!userId) throw new NotSignedInError();
    return userId;
};

const PAGE_SIZE = 1000;

/** Reads every row; a single Supabase request returns at most 1,000. */
export const fetchAll = async <T>(
    page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> => {
    const rows: T[] = [];
    for (;;) {
        const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < PAGE_SIZE) return rows;
    }
};

/** Older versions saved Job and Acts with a lower-case name ("atos 2"). */
export const canonicalRef = (ref: string): string => ref.replace(/^(jó|atos) /, (m) => m[0].toUpperCase() + m.slice(1));
const refVariants = (ref: string): string[] =>
    /^(Jó|Atos) /.test(ref) ? [ref, ref[0].toLowerCase() + ref.slice(1)] : [ref];

/** Saves the reference only: the licence of the Bible text allows no stored copy. */
export const toggleFavorite = async (verseRef: string): Promise<'added' | 'removed'> => {
    const userId = await requireUserId();

    const { data: existing, error } = await supabase
        .from('favorites')
        .select('id')
        .eq('user_id', userId)
        .in('verse_ref', refVariants(verseRef));
    if (error) throw error;

    if (existing.length > 0) {
        const { error: deleteError } = await supabase.from('favorites').delete().in('id', existing.map(f => f.id));
        if (deleteError) throw deleteError;
        return 'removed';
    }

    const { error: insertError } = await supabase
        .from('favorites')
        .insert({ user_id: userId, verse_ref: verseRef, text: '' });
    if (insertError) throw insertError;
    return 'added';
};

/** References of everything the user saved, for marking chapters without one query each. */
export const getFavoriteRefs = async (): Promise<Set<string>> => {
    const userId = await getUserId();
    if (!userId) return new Set();
    const rows = await fetchAll<{ verse_ref: string }>((from, to) =>
        supabase.from('favorites').select('verse_ref').eq('user_id', userId).order('id').range(from, to));
    return new Set(rows.map(f => canonicalRef(f.verse_ref)));
};

export interface Favorite {
    id: number;
    user_id?: string;
    verse_ref: string;
    text: string;
    created_at?: string;
}

export const getAllFavorites = async (): Promise<Favorite[]> => {
    const userId = await getUserId();
    if (!userId) return [];
    return fetchAll<Favorite>((from, to) =>
        supabase.from('favorites').select('*').eq('user_id', userId)
            .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to));
};

export const deleteFavorite = async (id: number): Promise<void> => {
    const userId = await requireUserId();
    const { error } = await supabase.from('favorites').delete().eq('user_id', userId).eq('id', id);
    if (error) throw error;
};

// --- NOTES ---

export interface Note {
    id?: number;
    user_id?: string;
    book_abbrev: string;
    chapter_index: number;
    text: string;
    updated_at?: string;
}

/** Saves the chapter note; saving blank text removes it. */
export const saveNote = async (bookAbbrev: string, chapterIndex: number, text: string): Promise<void> => {
    const userId = await requireUserId();

    if (!text.trim()) {
        const { error } = await supabase
            .from('notes')
            .delete()
            .eq('user_id', userId)
            .eq('book_abbrev', bookAbbrev)
            .eq('chapter_index', chapterIndex);
        if (error) throw error;
        return;
    }

    const { error } = await supabase
        .from('notes')
        .upsert({
            user_id: userId,
            book_abbrev: bookAbbrev,
            chapter_index: chapterIndex,
            text: text,
            updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,book_abbrev,chapter_index' });
    if (error) throw error;
};

/** Throws when the read fails: an empty result must only ever mean "no note yet". */
export const getNote = async (bookAbbrev: string, chapterIndex: number): Promise<string> => {
    const userId = await requireUserId();

    const { data, error } = await supabase
        .from('notes')
        .select('text')
        .eq('user_id', userId)
        .eq('book_abbrev', bookAbbrev)
        .eq('chapter_index', chapterIndex)
        .maybeSingle();
    if (error) throw error;

    return data?.text || "";
};

export const getAllNotes = async (): Promise<Note[]> => {
    const userId = await getUserId();
    if (!userId) return [];
    return fetchAll<Note>((from, to) =>
        supabase.from('notes').select('*').eq('user_id', userId)
            .order('updated_at', { ascending: false }).order('id', { ascending: false }).range(from, to));
};

export const deleteNote = async (id: number): Promise<void> => {
    const userId = await requireUserId();
    const { error } = await supabase.from('notes').delete().eq('user_id', userId).eq('id', id);
    if (error) throw error;
};

// --- CHAT ---

export interface ChatMessage {
    id?: number;
    user_id?: string;
    role: 'user' | 'model';
    text: string;
    created_at?: string;
}

/** Stores a question with its reply, so history never holds one without the other. */
export const saveChatExchange = async (conversationId: string | null, question: string, reply: string): Promise<void> => {
    const userId = await requireUserId();
    const { error } = await supabase.from('chat_messages').insert([
        { user_id: userId, conversation_id: conversationId, role: 'user', text: question },
        { user_id: userId, conversation_id: conversationId, role: 'model', text: reply },
    ]);
    if (error) throw error;
};

/** Most recent messages sent to the model and shown on load. */
export const CHAT_HISTORY_LIMIT = 50;

export interface Conversation {
    /** Null for messages saved before conversations were separated. */
    id: string | null;
    messages: ChatMessage[];
}

/** The conversation used last, or null when there is none. */
export const getLatestConversation = async (): Promise<Conversation | null> => {
    const userId = await getUserId();
    if (!userId) return null;

    const newestFirst = () => supabase
        .from('chat_messages')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });

    const { data, error } = await newestFirst().limit(CHAT_HISTORY_LIMIT);
    if (error) throw error;
    if (data.length === 0) return null;

    // The newest rows may span conversations; keep only the current one, oldest first.
    const id: string | null = data[0].conversation_id ?? null;
    const messages = (data as (ChatMessage & { conversation_id?: string | null })[])
        .filter(m => (m.conversation_id ?? null) === id)
        .reverse();
    return { id, messages };
};

// --- SAVED AI REPLIES ---

export interface SavedReply {
    id: number;
    kind: 'favorite' | 'note';
    text: string;
}

export const saveReply = async (kind: SavedReply['kind'], text: string): Promise<void> => {
    const userId = await requireUserId();
    const { error } = await supabase.from('saved_replies').insert({ user_id: userId, kind, text });
    if (error) throw error;
};

export const getSavedReplies = async (kind: SavedReply['kind']): Promise<SavedReply[]> => {
    const userId = await getUserId();
    if (!userId) return [];
    return fetchAll<SavedReply>((from, to) =>
        supabase.from('saved_replies').select('id, kind, text').eq('user_id', userId).eq('kind', kind)
            .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to));
};

export const deleteSavedReply = async (id: number): Promise<void> => {
    const userId = await requireUserId();
    const { error } = await supabase.from('saved_replies').delete().eq('user_id', userId).eq('id', id);
    if (error) throw error;
};

// --- STATS ---

/** Marks today, in the reader's own calendar, as a reading day. */
export const logReading = async (): Promise<void> => {
    try {
        const userId = await getUserId();
        if (!userId) return;
        const { error } = await supabase
            .from('reading_logs')
            .upsert({ user_id: userId, read_date: localDate() }, { onConflict: 'user_id,read_date', ignoreDuplicates: true });
        if (error) throw error;
    } catch (error) {
        console.error("Error logging reading:", error);
    }
};

export interface ProfileStats {
    favoritesCount: number;
    streakDays: number;
}

export const getProfileStats = async (): Promise<ProfileStats> => {
    const userId = await getUserId();
    if (!userId) return { favoritesCount: 0, streakDays: 0 };

    const [favorites, logs] = await Promise.all([
        supabase.from('favorites').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        fetchAll<{ read_date: string }>((from, to) =>
            supabase.from('reading_logs').select('read_date').eq('user_id', userId)
                .order('read_date', { ascending: false }).range(from, to)),
    ]);
    if (favorites.error) throw favorites.error;

    return {
        favoritesCount: favorites.count || 0,
        streakDays: computeStreak(logs.map(log => log.read_date)),
    };
};
