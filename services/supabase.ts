import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** False when the build has no Supabase settings; the app then shows a message instead of a blank page. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
    console.error("Missing Supabase environment variables");
}

export const supabase = createClient(
    supabaseUrl || 'http://supabase.invalid',
    supabaseAnonKey || 'not-configured',
);
