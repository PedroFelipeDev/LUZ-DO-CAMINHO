import { fetchAll, requireUserId } from './api';
import { removeStoredAvatars } from './avatar';
import { supabase } from './supabase';

/** Each table with the column that gives its rows a fixed order. */
const PERSONAL_TABLES = [
  ['favorites', 'id'], ['notes', 'id'], ['verse_notes', 'id'], ['highlights', 'id'], ['saved_replies', 'id'],
  ['chat_messages', 'id'], ['reading_logs', 'id'], ['ai_usage', 'usage_date'], ['privacy_consents', 'version'],
] as const;

/** Everything the app stores about the signed-in user, ready to be saved as a file. */
export const exportMyData = async (): Promise<Record<string, unknown>> => {
  const userId = await requireUserId();
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const tables = await Promise.all(
    PERSONAL_TABLES.map(([table, order]) =>
      fetchAll<Record<string, unknown>>((from, to) =>
        supabase.from(table).select('*').eq('user_id', userId).order(order).range(from, to)),
    ),
  );
  return {
    exported_at: new Date().toISOString(),
    account: { email: data.user.email, created_at: data.user.created_at, ...data.user.user_metadata },
    ...Object.fromEntries(PERSONAL_TABLES.map(([table], i) => [table, tables[i]])),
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
