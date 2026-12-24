-- profiles: room for deleted accounts, and names that only look filled in are refused.

alter table public.profiles add column deleted_at timestamptz;

comment on column public.profiles.deleted_at is
  'set when the account is deleted. the row stays without personal data, because orders and wallet entries point to it.';

-- a check runs with the privileges of whoever writes the row.
grant execute on function private.trim_whitespace(text) to authenticated, service_role;

alter table public.profiles drop constraint profiles_full_name_check;
alter table public.profiles add constraint profiles_full_name_check
  check (char_length(private.trim_whitespace(full_name)) >= 2 and char_length(full_name) <= 80);

alter table public.profiles drop constraint profiles_registered_has_name;
alter table public.profiles add constraint profiles_registered_has_name
  check (status = 'incomplete' or full_name is not null or deleted_at is not null);

comment on constraint profiles_registered_has_name on public.profiles is
  'a registered account must have a name, until it is deleted.';

-- the session of a deleted account lives on until its token expires.
alter policy "update own profile" on public.profiles
using ((select auth.uid()) = id and deleted_at is null)
with check ((select auth.uid()) = id);

create or replace function private.has_role(required public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as p
    where p.id = (select auth.uid())
      and p.role = required
      and p.status = 'active'
      and p.deleted_at is null
  );
$$;
