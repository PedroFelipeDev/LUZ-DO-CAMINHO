import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** False when the build has no Supabase settings; the app then shows a message instead of a blank page. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
    console.error("Missing Supabase environment variables");
}

// Read before the client starts, because it removes these values from the address
const linkParams = new URLSearchParams(window.location.hash.slice(1));

/** What an e-mail link brought: a password recovery, or a failure such as an expired link. */
export const authLink = {
    isRecovery: linkParams.get('type') === 'recovery' && linkParams.has('access_token'),
    failed: linkParams.has('error_code') || linkParams.has('error'),
};

// Otherwise the failure would show again on every reload
if (authLink.failed) window.history.replaceState(null, '', window.location.pathname);

export const supabase = createClient(
    supabaseUrl || 'http://supabase.invalid',
    supabaseAnonKey || 'not-configured',
);
