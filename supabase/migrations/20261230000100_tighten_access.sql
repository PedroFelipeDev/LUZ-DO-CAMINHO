-- Least privilege and faster policies. No row is changed or removed.

-- The app never touches personal tables without a signed-in user; row level security stays as the second barrier.
do $$
declare
    t text;
begin
    foreach t in array array['favorites', 'notes', 'chat_messages', 'reading_logs', 'verse_notes', 'highlights', 'saved_replies'] loop
        execute format('revoke all on public.%I from anon', t);
        execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
    end loop;
end $$;
revoke all on public.devotionals from anon, authenticated;
grant select on public.devotionals to anon, authenticated;

-- "(select auth.uid())" runs once per query instead of once per row.
alter policy "Users can manage their own favorites" on public.favorites
    to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users can manage their own notes" on public.notes
    to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users can manage their own chat messages" on public.chat_messages
    to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users can manage their own reading logs" on public.reading_logs
    to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users manage their own verse notes" on public.verse_notes
    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users manage their own highlights" on public.highlights
    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy "Users manage their own saved replies" on public.saved_replies
    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Same rule as "Published devotionals are readable"
drop policy if exists "Allow public read access to published devotionals" on public.devotionals;

-- Each repeats the first column of another index on the same table
drop index if exists public.idx_favorites_user_id;
drop index if exists public.idx_notes_user_id;
drop index if exists public.idx_reading_logs_user_id;
drop index if exists public.idx_chat_messages_user_id;
