import { supabase } from './supabase';



export class NotSignedInError extends Error {
    constructor() {
        super('Not signed in');
        this.name = 'NotSignedInError';
    }
}

/** Every write needs a user: failing loudly keeps callers from reporting false success. */
const requireUserId = async (): Promise<string> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) throw new NotSignedInError();
    return session.user.id;
};

export const toggleFavorite = async (verseRef: string, text: string): Promise<'added' | 'removed'> => {
    const userId = await requireUserId();

    const { data: existing, error } = await supabase
        .from('favorites')
        .select('id')
        .eq('user_id', userId)
        .eq('verse_ref', verseRef)
        .maybeSingle();
    if (error) throw error;

    if (existing) {
        const { error: deleteError } = await supabase.from('favorites').delete().eq('id', existing.id);
        if (deleteError) throw deleteError;
        return 'removed';
    }

    const { error: insertError } = await supabase
        .from('favorites')
        .insert({ user_id: userId, verse_ref: verseRef, text });
    if (insertError) throw insertError;
    return 'added';
};

export const checkFavorite = async (verseRef: string): Promise<boolean> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return false;

    const { data } = await supabase
        .from('favorites')
        .select('id')
        .eq('user_id', session.user.id)
        .eq('verse_ref', verseRef)
        .maybeSingle();

    return !!data;
};

export interface Favorite {
    id: number;
    user_id?: string;
    verse_ref: string;
    text: string;
    created_at?: string;
}

export const getAllFavorites = async (): Promise<Favorite[]> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return [];

    const { data, error } = await supabase
        .from('favorites')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false });

    if (error) throw error;
    return data as Favorite[];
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
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return [];

    const { data, error } = await supabase
        .from('notes')
        .select('*')
        .eq('user_id', session.user.id)
        .order('updated_at', { ascending: false });

    if (error) throw error;
    return data as Note[];
};

// --- CHAT ---

export interface ChatMessage {
    id?: number;
    user_id?: string;
    role: 'user' | 'model';
    text: string;
    created_at?: string;
}

export const saveChatMessage = async (role: 'user' | 'model', text: string): Promise<boolean> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return false;

    const { error } = await supabase
        .from('chat_messages')
        .insert({
            user_id: session.user.id,
            role: role,
            text: text
        });

    if (error) {
        console.error("Error saving chat message:", error);
        return false;
    }
    return true;
};

/** Most recent messages sent to the model and shown on load. */
export const CHAT_HISTORY_LIMIT = 50;

export const getChatHistory = async (): Promise<ChatMessage[]> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return [];

    const { data, error } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(CHAT_HISTORY_LIMIT);

    if (error) throw error;
    // Newest rows were selected; display and model context need oldest first.
    return (data as ChatMessage[]).reverse();
};

// --- STATS ---

export const logReading = async (): Promise<void> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;

    // Get current date string in UTC YYYY-MM-DD (matching database CURRENT_DATE default)
    const todayUTC = new Date().toISOString().split('T')[0];

    try {
        // Pre-check if reading log already exists for today to avoid 409 Conflict network warning
        const { data: existingLog } = await supabase
            .from('reading_logs')
            .select('id')
            .eq('user_id', session.user.id)
            .eq('read_date', todayUTC)
            .maybeSingle();

        if (!existingLog) {
            // Log reading for today
            await supabase
                .from('reading_logs')
                .insert({ user_id: session.user.id });
        }
    } catch (error) {
        console.error("Error logging reading:", error);
    }
};

export interface ProfileStats {
    favoritesCount: number;
    notesCount: number;
    streakDays: number;
}

export const getProfileStats = async (): Promise<ProfileStats> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { favoritesCount: 0, notesCount: 0, streakDays: 0 };

    // Parallel fetch
    const [favRes, noteRes, logRes] = await Promise.all([
        supabase.from('favorites').select('id', { count: 'exact', head: true }).eq('user_id', session.user.id),
        supabase.from('notes').select('id', { count: 'exact', head: true }).eq('user_id', session.user.id),
        supabase.from('reading_logs').select('read_date').eq('user_id', session.user.id).order('read_date', { ascending: false }).limit(30)
    ]);

    const failed = favRes.error || noteRes.error || logRes.error;
    if (failed) throw failed;

    // Calculate Streak
    let streak = 0;
    const logs = logRes.data || [];
    if (logs.length > 0) {
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);

        // Normalize dates to YYYY-MM-DD strings for comparison
        const toDateString = (d: Date) => d.toISOString().split('T')[0];
        const todayStr = toDateString(today);
        const yesterdayStr = toDateString(yesterday);

        const lastRead = logs[0].read_date; // string YYYY-MM-DD

        if (lastRead === todayStr || lastRead === yesterdayStr) {
            streak = 1;
            // Iterate backwards forcing UTC parsing to avoid client timezone shifts
            let currentCheck = new Date(lastRead + "T00:00:00Z");
            for (let i = 1; i < logs.length; i++) {
                currentCheck.setUTCDate(currentCheck.getUTCDate() - 1);
                const checkStr = currentCheck.toISOString().split('T')[0];
                if (logs[i].read_date === checkStr) {
                    streak++;
                } else {
                    break;
                }
            }
        }
    }

    return {
        favoritesCount: favRes.count || 0,
        notesCount: noteRes.count || 0,
        streakDays: streak
    };
};
