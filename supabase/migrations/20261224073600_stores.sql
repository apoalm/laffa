-- stores, their hours and their commission.

create extension if not exists pg_trgm with schema extensions;

create function private.normalize_search(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  -- removes marks (tashkeel) and the stretching character, then joins the forms of alef, teh marbuta and yeh.
  select lower(translate(
    regexp_replace(value, '[\u064B-\u065F\u0670\u0640]', '', 'g'),
    'أإآٱةى', 'ااااهي'
  ));
$$;

comment on function private.normalize_search(text) is
  'text as it is compared in a search. use it on the stored text and on what the user types.';

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null unique references public.profiles (id),
  section_id bigint not null references public.sections (id),
  center_id bigint not null references public.centers (id),
  zone_id bigint not null,
  name text not null check (private.trim_whitespace(name) <> '' and char_length(name) <= 80),
  name_en text check (private.trim_whitespace(name_en) <> '' and char_length(name_en) <= 80),
  description text check (char_length(description) <= 300),
  description_en text check (char_length(description_en) <= 300),
  phone text not null check (phone ~ '^\+?[0-9]{3,15}$'),
  address text not null check (private.trim_whitespace(address) <> '' and char_length(address) <= 200),
  logo_path text references public.media (path),
  cover_path text references public.media (path),
  min_order_cents integer not null default 0 check (min_order_cents >= 0),
  is_paused boolean not null default false,
  rating_sum integer not null default 0 check (rating_sum >= 0),
  rating_count integer not null default 0 check (rating_count >= 0),
  rating_avg numeric(2, 1) generated always as (
    case when rating_count > 0 then round(rating_sum::numeric / rating_count, 1) end
  ) stored,
  search_text text not null generated always as (
    private.normalize_search(name || coalesce(' ' || name_en, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (zone_id, center_id) references public.zones (id, center_id)
);

create index stores_center_id_section_id_idx on public.stores (center_id, section_id);
create index stores_section_id_idx on public.stores (section_id);
create index stores_zone_id_center_id_idx on public.stores (zone_id, center_id);
create index stores_logo_path_idx on public.stores (logo_path);
create index stores_cover_path_idx on public.stores (cover_path);
create index stores_search_text_idx on public.stores using gin (search_text extensions.gin_trgm_ops);

comment on index public.stores_search_text_idx is
  'like and similarity cannot use an index under rls, so the search is a security definer function that filters by private.public_store_ids().';
comment on column public.stores.phone is 'digits only: a mobile, a land line or a short number.';
comment on column public.stores.is_paused is 'the merchant closed the store for now, whatever its hours say.';

create table public.store_terms (
  store_id uuid primary key references public.stores (id) on delete cascade,
  commission_bps integer not null check (commission_bps between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.store_terms is
  'a commission for one store. a store without a row pays platform_settings.default_commission_bps.';

create table public.store_hours (
  store_id uuid not null references public.stores (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens_at time not null,
  closes_at time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (store_id, weekday)
);

comment on table public.store_hours is
  'cairo time, 0 is sunday. no row: closed that day. closes_at at or before opens_at: the next day, so equal times are 24 hours.';

alter table public.stores enable row level security;
alter table public.store_terms enable row level security;
alter table public.store_hours enable row level security;

create trigger set_updated_at before update on public.stores
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.store_terms
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.store_hours
for each row execute function private.set_updated_at();
create trigger check_logo before insert or update of logo_path on public.stores
for each row execute function private.check_media('logo_path', 'store_logo');
create trigger check_cover before insert or update of cover_path on public.stores
for each row execute function private.check_media('cover_path', 'store_cover');

-- visibility

create function private.public_store_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.stores as s
  join public.profiles as p on p.id = s.merchant_id
  join public.centers as c on c.id = s.center_id
  join public.sections as sec on sec.id = s.section_id
  join public.center_sections as cs on cs.center_id = s.center_id and cs.section_id = s.section_id
  where p.role = 'merchant'
    and p.status = 'active'
    and p.deleted_at is null
    and c.status = 'active'
    and sec.is_active;
$$;

comment on function private.public_store_ids() is
  'stores that customers may see. the only place that decides it: every policy about the content of a store uses it.';

create function private.my_store_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.stores as s
  where s.merchant_id = (select auth.uid())
    and (select private.has_role('merchant'));
$$;

comment on function private.my_store_id() is 'the store of the caller, or null unless the caller is an active merchant.';

-- privileges

-- the generated column runs with the privileges of whoever writes the row.
grant execute on function private.normalize_search(text) to authenticated;
-- anon needs no usage on the schema: a policy already holds the function itself, not its name.
grant execute on function private.public_store_ids() to anon, authenticated;
grant execute on function private.my_store_id() to authenticated;

grant select on public.stores, public.store_hours to anon, authenticated;
grant update (
  name, name_en, description, description_en, phone, address, zone_id, logo_path, cover_path, min_order_cents, is_paused
) on public.stores to authenticated;
grant insert, update, delete on public.store_hours to authenticated;
grant select, insert, update, delete on public.store_terms to authenticated;

-- policies

create policy "guests read public stores"
on public.stores for select
to anon
using (id in (select private.public_store_ids()));

create policy "read public stores and own store, or all as admin"
on public.stores for select
to authenticated
using (
  id in (select private.public_store_ids())
  or id = (select private.my_store_id())
  or (select private.has_role('admin'))
);

create policy "merchant updates own store, admin any"
on public.stores for update
to authenticated
using (id = (select private.my_store_id()) or (select private.has_role('admin')))
with check (id = (select private.my_store_id()) or (select private.has_role('admin')));

create policy "anyone reads the hours of public stores"
on public.store_hours for select
to anon, authenticated
using (store_id in (select private.public_store_ids()));

create policy "merchant manages own hours, admin any"
on public.store_hours for all
to authenticated
using (store_id = (select private.my_store_id()) or (select private.has_role('admin')))
with check (store_id = (select private.my_store_id()) or (select private.has_role('admin')));

create policy "merchant reads own terms"
on public.store_terms for select
to authenticated
using (store_id = (select private.my_store_id()));

create policy "admin manages terms"
on public.store_terms for all
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));
