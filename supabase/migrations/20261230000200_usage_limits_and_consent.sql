-- Usage limits, consent record and safer defaults. No reader content is changed or removed.
-- Apply before publishing the code that calls consume_ai_request().

-- 1. AI allowance: per minute, per day, and for the whole app -----------------------------------------

alter table public.ai_usage add column if not exists window_start timestamptz not null default now();
alter table public.ai_usage add column if not exists window_count integer not null default 0;
create index if not exists ai_usage_usage_date_idx on public.ai_usage (usage_date);

-- Counts one request for the caller. Returns ok, slow_down, daily_limit, app_limit or sign_in_required.
create or replace function public.consume_ai_request()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    minute_limit constant integer := 6;
    daily_limit constant integer := 50;
    -- Ceiling for all accounts together: caps the Gemini bill if somebody creates many accounts
    app_daily_limit constant integer := 1000;
    caller constant uuid := auth.uid();
    usage public.ai_usage;
begin
    if caller is null then
        return 'sign_in_required';
    end if;

    insert into public.ai_usage (user_id, request_count) values (caller, 0)
    on conflict (user_id, usage_date) do nothing;
    if found then
        -- First question of the day: counters older than 30 days have no use
        delete from public.ai_usage where usage_date < current_date - 30;
    end if;

    -- The lock makes simultaneous requests of one user wait for each other
    select * into usage from public.ai_usage
    where user_id = caller and usage_date = current_date for update;

    if usage.request_count >= daily_limit then
        return 'daily_limit';
    end if;
    if usage.window_start <= now() - interval '1 minute' then
        usage.window_start := now();
        usage.window_count := 0;
    end if;
    if usage.window_count >= minute_limit then
        return 'slow_down';
    end if;
    if (select sum(request_count) from public.ai_usage where usage_date = current_date) >= app_daily_limit then
        return 'app_limit';
    end if;

    update public.ai_usage
    set request_count = request_count + 1, window_start = usage.window_start, window_count = usage.window_count + 1
    where user_id = caller and usage_date = current_date;
    return 'ok';
end;
$$;
revoke all on function public.consume_ai_request() from public, anon;
grant execute on function public.consume_ai_request() to authenticated;

-- Kept for the version of the endpoint that is live while this migration is applied
create or replace function public.consume_ai_quota()
returns boolean
language sql
security definer
set search_path = ''
as $$ select public.consume_ai_request() = 'ok' $$;
revoke all on function public.consume_ai_quota() from public, anon;
grant execute on function public.consume_ai_quota() to authenticated;

-- Readers may see their own counters, so the data export is complete. They still cannot change them.
grant select on public.ai_usage to authenticated;
drop policy if exists "Users can read their own AI usage" on public.ai_usage;
create policy "Users can read their own AI usage" on public.ai_usage
    for select to authenticated using ((select auth.uid()) = user_id);

-- 2. Storage limits: one account cannot fill the database ----------------------------------------------

-- Arguments: most rows per user and, for tables with text, most megabytes per user.
create or replace function public.enforce_storage_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
    owner uuid;
    row_total bigint;
    byte_total bigint;
begin
    for owner in select distinct user_id from changed_rows loop
        execute format(
            'select count(*), coalesce(sum(%s), 0) from %I.%I where user_id = $1',
            case when tg_nargs > 1 then 'pg_column_size(text)' else '0' end, tg_table_schema, tg_table_name
        ) into row_total, byte_total using owner;
        if row_total > tg_argv[0]::bigint
            or (tg_nargs > 1 and byte_total > tg_argv[1]::bigint * 1024 * 1024) then
            raise exception 'Storage limit reached for %', tg_table_name using errcode = 'check_violation';
        end if;
    end loop;
    return null;
end;
$$;
revoke all on function public.enforce_storage_limit() from public, anon, authenticated;

do $$
declare
    l record;
begin
    -- The Bible has 31,000 verses and 1,189 chapters, so normal use never reaches these
    for l in select * from (values
        ('favorites', '35000, 10'), ('notes', '2000, 10'), ('verse_notes', '35000, 10'),
        ('saved_replies', '5000, 10'), ('chat_messages', '50000, 30'),
        ('highlights', '35000'), ('reading_logs', '20000')
    ) as v(tab, args) loop
        execute format('drop trigger if exists limit_inserts on public.%I', l.tab);
        execute format('create trigger limit_inserts after insert on public.%I referencing new table as changed_rows
            for each statement execute function public.enforce_storage_limit(%s)', l.tab, l.args);
        execute format('drop trigger if exists limit_updates on public.%I', l.tab);
        execute format('create trigger limit_updates after update on public.%I referencing new table as changed_rows
            for each statement execute function public.enforce_storage_limit(%s)', l.tab, l.args);
    end loop;
end $$;

-- Profile photos: the app keeps one, or two while it replaces it
create or replace function public.can_add_avatar()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select count(*) < 5 from storage.objects
    where bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
$$;
revoke all on function public.can_add_avatar() from public, anon;
grant execute on function public.can_add_avatar() to authenticated;

drop policy if exists "Users keep few avatar files" on storage.objects;
create policy "Users keep few avatar files" on storage.objects
    as restrictive for insert to authenticated
    with check (bucket_id <> 'avatars' or (select public.can_add_avatar()));

-- 3. Consent record: who accepted which version of the privacy notice, and when ------------------------

create table if not exists public.privacy_consents (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    version text not null check (char_length(version) <= 20),
    accepted_at timestamptz not null default now(),
    primary key (user_id, version)
);
alter table public.privacy_consents enable row level security;
revoke all on public.privacy_consents from anon, authenticated;
-- Only the version comes from the browser; the date is always the server's, and a record cannot be edited
grant select, insert (version) on public.privacy_consents to authenticated;
drop policy if exists "Users can read their own consents" on public.privacy_consents;
create policy "Users can read their own consents" on public.privacy_consents
    for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can record their own consent" on public.privacy_consents;
create policy "Users can record their own consent" on public.privacy_consents
    for insert to authenticated with check ((select auth.uid()) = user_id);
drop trigger if exists limit_inserts on public.privacy_consents;
create trigger limit_inserts after insert on public.privacy_consents referencing new table as changed_rows
    for each statement execute function public.enforce_storage_limit(50);

-- 4. New tables and sequences start closed: each migration must grant what the app needs ---------------

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
