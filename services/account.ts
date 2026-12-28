import { fetchAll, requireUserId } from './api';
import { removeStoredAvatars } from './avatar';
import { supabase } from './supabase';

const PERSONAL_TABLES = ['favorites', 'notes', 'verse_notes', 'highlights', 'saved_replies', 'chat_messages', 'reading_logs'];

/** Everything the app stores about the signed-in user, ready to be saved as a file. */
export const exportMyData = async (): Promise<Record<string, unknown>> => {
  const userId = await requireUserId();
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const tables = await Promise.all(
    PERSONAL_TABLES.map((table) =>
      fetchAll<Record<string, unknown>>((from, to) =>
        supabase.from(table).select('*').eq('user_id', userId).order('id').range(from, to)),
    ),
  );
  return {
    exported_at: new Date().toISOString(),
    account: { email: data.user.email, created_at: data.user.created_at, ...data.user.user_metadata },
    ...Object.fromEntries(PERSONAL_TABLES.map((table, i) => [table, tables[i]])),
  };
};

/** Permanently deletes the account and everything stored with it. */
export const deleteMyAccount = async (): Promise<void> => {
  const userId = await requireUserId();
  // Files first: once the account is gone nobody could remove them
  await removeStoredAvatars(userId);
  const { error } = await supabase.rpc('delete_own_account');
  if (error) throw error;
};
