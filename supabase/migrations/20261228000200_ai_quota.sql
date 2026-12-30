-- Daily allowance for the AI endpoint. Users cannot read or change the counters directly.

create table if not exists public.ai_usage (
    user_id uuid not null references auth.users(id) on delete cascade,
    usage_date date not null default current_date,
    request_count integer not null default 1,
    primary key (user_id, usage_date)
);

alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Counts one request for the caller; false once the allowance is spent.
create or replace function public.consume_ai_quota()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    daily_limit constant integer := 50;
    used integer;
begin
    if auth.uid() is null then
        return false;
    end if;

    insert into public.ai_usage as u (user_id)
    values (auth.uid())
    on conflict (user_id, usage_date)
        do update set request_count = u.request_count + 1
        where u.request_count < daily_limit
    returning request_count into used;

    return used is not null;
end;
$$;

revoke all on function public.consume_ai_quota() from public, anon;
grant execute on function public.consume_ai_quota() to authenticated;
