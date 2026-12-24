-- foundation: account profiles and public app settings.

-- helpers live here. the data api does not expose this schema.
create schema private;
grant usage on schema private to authenticated;

-- nothing is reachable until a migration grants it by name, service_role included.
-- hosted projects start closed, so an open local default would hide a missing grant from ci.
-- execute for public is a global default, so revoking it "in schema" would do nothing.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;

create type public.app_role as enum ('customer', 'merchant', 'driver', 'craftsman', 'admin');
create type public.account_status as enum ('incomplete', 'pending', 'active', 'rejected', 'suspended');
create type public.app_locale as enum ('ar', 'en');

-- profiles

create table public.profiles (
  id uuid primary key,
  phone text unique check (phone ~ '^\+[1-9][0-9]{1,14}$'),
  full_name text check (char_length(btrim(full_name)) >= 2 and char_length(full_name) <= 80),
  role public.app_role not null default 'customer',
  status public.account_status not null default 'incomplete',
  locale public.app_locale,
  invite_code text not null unique check (invite_code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  invited_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_registered_has_name check (status = 'incomplete' or full_name is not null)
);

create index profiles_invited_by_idx on public.profiles (invited_by);

comment on column public.profiles.id is
  'same value as auth.users.id, with no foreign key on purpose: deleting an account removes the login and keeps the profile that orders and wallet entries point to.';

comment on constraint profiles_registered_has_name on public.profiles is
  'a registered account must have a name. account deletion will have to relax this, because it clears the name and keeps the row.';

alter table public.profiles enable row level security;

-- app settings

create table public.app_settings (
  id boolean primary key default true check (id),
  default_locale public.app_locale not null default 'ar',
  support_phone text,
  updated_at timestamptz not null default now()
);

comment on table public.app_settings is
  'one row, readable by everyone including guests. never store internal numbers here (commissions, fees, deadlines).';

alter table public.app_settings enable row level security;

insert into public.app_settings default values;

-- functions

create function private.has_role(required public.app_role)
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
  );
$$;

comment on function private.has_role(public.app_role) is
  'true when the caller has the role and the account is active. in policies use (select private.has_role(...)).';

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- users control raw_user_meta_data, so nothing is read from it here.
create function private.sync_profile_from_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- no i, l, o, 0 or 1: they are easy to misread.
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  new_phone text;
  new_code text;
begin
  -- auth stores the phone without a plus. an empty or scrambled value (soft delete) becomes null.
  if new.phone ~ '^\+?[1-9][0-9]{1,14}$' then
    new_phone := '+' || ltrim(new.phone, '+');
  end if;

  -- a deleted account keeps its profile, which must not hold the number forever.
  update public.profiles as p
  set phone = null
  where p.phone = new_phone
    and p.id <> new.id
    and not exists (select 1 from auth.users as u where u.id = p.id);

  if tg_op = 'UPDATE' then
    update public.profiles as p
    set phone = new_phone
    where p.id = new.id
      and p.phone is distinct from new_phone;
    return null;
  end if;

  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1), '')
    into new_code
    from generate_series(1, 6);

    insert into public.profiles (id, phone, invite_code)
    values (new.id, new_phone, new_code)
    on conflict (invite_code) do nothing;

    exit when found;
  end loop;

  return null;
end;
$$;

-- triggers

create trigger set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

create trigger set_updated_at
before update on public.app_settings
for each row execute function private.set_updated_at();

create trigger sync_profile_from_auth_user
after insert or update of phone on auth.users
for each row execute function private.sync_profile_from_auth_user();

-- privileges

-- phone and invite_code belong to the auth trigger, so no api role updates them.
grant select on public.profiles to service_role;
grant update (role, status, full_name, locale) on public.profiles to service_role;

grant select on public.profiles to authenticated;
grant update (full_name, locale) on public.profiles to authenticated;

grant select, update on public.app_settings to service_role;
grant select on public.app_settings to anon, authenticated;
grant update (default_locale, support_phone) on public.app_settings to authenticated;

-- policies run with the caller's privileges.
grant execute on function private.has_role(public.app_role) to authenticated;

-- policies

create policy "read own profile, or all as admin"
on public.profiles for select
to authenticated
using ((select auth.uid()) = id or (select private.has_role('admin')));

create policy "update own profile"
on public.profiles for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "anyone reads settings"
on public.app_settings for select
to anon, authenticated
using (true);

create policy "admin updates settings"
on public.app_settings for update
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));
