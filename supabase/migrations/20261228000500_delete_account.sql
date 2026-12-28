-- Lets signed-in users delete their own account. Every personal table references
-- auth.users with "on delete cascade", so their rows go with it. Photo files are
-- removed by the app first, through the Storage API.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null then
        raise exception 'not signed in' using errcode = '42501';
    end if;
    delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
