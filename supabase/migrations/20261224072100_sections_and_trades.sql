-- sections of the home page, where each one is enabled, and the trades of craftsmen.

create type public.section_kind as enum ('products', 'service');
create type public.brand_color as enum ('yellow', 'orange', 'purple', 'teal', 'navy');

create table public.sections (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (private.trim_whitespace(name_ar) <> ''),
  name_en text not null check (private.trim_whitespace(name_en) <> ''),
  kind public.section_kind not null,
  icon text not null,
  color public.brand_color not null check (color <> 'navy'),
  image_path text references public.media (path),
  is_returnable boolean,
  position integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sections_products_have_return_rule check ((kind = 'products') = (is_returnable is not null))
);

create index sections_image_path_idx on public.sections (image_path);

comment on column public.sections.icon is 'name of a lucide icon.';
comment on column public.sections.is_returnable is
  'after a failed delivery: true, the store takes the items back and repays the driver. false, laffa compensates the driver.';

create table public.center_sections (
  center_id bigint not null references public.centers (id) on delete cascade,
  section_id bigint not null references public.sections (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (center_id, section_id)
);

create index center_sections_section_id_idx on public.center_sections (section_id);

comment on table public.center_sections is 'a row means the section is enabled in the center.';

create table public.trades (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_ar text not null check (private.trim_whitespace(name_ar) <> ''),
  name_en text not null check (private.trim_whitespace(name_en) <> ''),
  icon text not null,
  image_path text references public.media (path),
  position integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index trades_image_path_idx on public.trades (image_path);

alter table public.sections enable row level security;
alter table public.center_sections enable row level security;
alter table public.trades enable row level security;

create trigger set_updated_at before update on public.sections
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.trades
for each row execute function private.set_updated_at();
create trigger check_image before insert or update of image_path on public.sections
for each row execute function private.check_media('image_path', 'section_image');
create trigger check_image before insert or update of image_path on public.trades
for each row execute function private.check_media('image_path', 'trade_image');

-- privileges

grant select on public.sections, public.center_sections, public.trades to anon, authenticated;
grant insert, update, delete on public.sections, public.center_sections, public.trades to authenticated;

-- policies

create policy "anyone reads active sections"
on public.sections for select
to anon, authenticated
using (is_active);

create policy "admin manages sections"
on public.sections for all
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));

create policy "anyone reads enabled sections that are visible"
on public.center_sections for select
to anon, authenticated
using (
  center_id in (select c.id from public.centers as c)
  and section_id in (select s.id from public.sections as s)
);

create policy "admin manages enabled sections"
on public.center_sections for all
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));

create policy "anyone reads active trades"
on public.trades for select
to anon, authenticated
using (is_active);

create policy "admin manages trades"
on public.trades for all
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));
