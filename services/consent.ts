import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';

/** Date of the privacy notice. Change it whenever the notice changes in substance: everyone is asked again. */
export const PRIVACY_VERSION = '2026-12-30';

/** Records the acceptance; the database adds the date. */
export const recordConsent = async (): Promise<void> => {
  const { error } = await supabase.from('privacy_consents').insert({ version: PRIVACY_VERSION });
  // 23505: already recorded, for example in another tab
  if (error && error.code !== '23505') throw error;
};

/** Whether the user still has to accept the current notice. Records what was accepted at sign-up. */
export const needsConsent = async (user: User): Promise<boolean> => {
  const { data, error } = await supabase
    .from('privacy_consents')
    .select('version')
    .eq('user_id', user.id)
    .eq('version', PRIVACY_VERSION);
  if (error) throw error;
  if (data.length > 0) return false;
  if (user.user_metadata?.privacy_version !== PRIVACY_VERSION) return true;
  await recordConsent();
  return false;
};
