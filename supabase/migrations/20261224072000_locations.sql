-- where laffa works: governorate, center, zone.

create type public.center_status as enum ('hidden', 'coming_soon', 'active');

create table public.governorates (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (private.trim_whitespace(name_ar) <> ''),
  name_en text not null check (private.trim_whitespace(name_en) <> ''),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.centers (
  id bigint generated always as identity primary key,
  governorate_id bigint not null references public.governorates (id),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (private.trim_whitespace(name_ar) <> ''),
  name_en text not null check (private.trim_whitespace(name_en) <> ''),
  status public.center_status not null default 'hidden',
  position integer not null default 0,
  max_order_cents integer not null default 100000 check (max_order_cents > 0),
  max_open_orders_per_driver smallint not null default 2 check (max_open_orders_per_driver > 0),
  max_open_now_jobs smallint not null default 1 check (max_open_now_jobs > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index centers_governorate_id_idx on public.centers (governorate_id);

comment on column public.centers.status is
  'hidden: nobody sees it. coming_soon: partners prepare, customers cannot browse. active: open.';
comment on column public.centers.max_order_cents is
  'largest value of the items of one order, after the offers of the store. the driver pays it out of pocket.';

create table public.zones (
  id bigint generated always as identity primary key,
  center_id bigint not null references public.centers (id),
  name_ar text not null check (private.trim_whitespace(name_ar) <> ''),
  name_en text not null check (private.trim_whitespace(name_en) <> ''),
  delivery_fee_cents integer not null check (delivery_fee_cents >= 0),
  delivery_minutes smallint check (delivery_minutes > 0),
  is_active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, center_id)
);

create index zones_center_id_position_idx on public.zones (center_id, position);

comment on column public.zones.delivery_minutes is
  'rough time from the store to the customer. null hides it.';

alter table public.governorates enable row level security;
alter table public.centers enable row level security;
alter table public.zones enable row level security;

create trigger set_updated_at before update on public.governorates
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.centers
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.zones
for each row execute function private.set_updated_at();

-- privileges

grant select on public.governorates, public.centers, public.zones to anon, authenticated;
grant insert, update, delete on public.governorates, public.centers, public.zones to authenticated;

-- policies

create policy "anyone reads centers that are not hidden"
on public.centers for select
to anon, authenticated
using (status <> 'hidden');

create policy "admin manages centers"
on public.centers for all
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));

-- the subqueries below follow the policies of centers.
create policy "anyone reads governorates with a visible center"
on public.governorates for select
to anon, authenticated
using (id in (select c.governorate_id from public.centers as c));

create policy "admin manages governorates"
on public.governorates for all
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));

create policy "anyone reads active zones of visible centers"
on public.zones for select
to anon, authenticated
using (is_active and center_id in (select c.id from public.centers as c));

create policy "admin manages zones"
on public.zones for all
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));
