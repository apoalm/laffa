-- the menu of a store: categories, products and their options.
-- every row repeats store_id. the foreign keys include it, so nothing can point into another store,
-- and the policies need no join.

create type public.sale_unit as enum ('piece', 'kg');

create table public.store_categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  name text not null check (private.trim_whitespace(name) <> '' and char_length(name) <= 60),
  name_en text check (private.trim_whitespace(name_en) <> '' and char_length(name_en) <= 60),
  position integer not null default 0,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, store_id)
);

create index store_categories_store_id_position_idx on public.store_categories (store_id, position);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  category_id uuid not null,
  name text not null check (private.trim_whitespace(name) <> '' and char_length(name) <= 100),
  name_en text check (private.trim_whitespace(name_en) <> '' and char_length(name_en) <= 100),
  description text check (char_length(description) <= 500),
  image_path text references public.media (path),
  sale_unit public.sale_unit not null default 'piece',
  price_cents integer not null check (price_cents > 0),
  is_available boolean not null default true,
  requires_prescription boolean not null default false,
  position integer not null default 0,
  search_text text not null generated always as (
    private.normalize_search(name || coalesce(' ' || name_en, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, store_id),
  foreign key (category_id, store_id) references public.store_categories (id, store_id)
);

create index products_store_id_category_id_position_idx on public.products (store_id, category_id, position);
create index products_category_id_store_id_idx on public.products (category_id, store_id);
create index products_image_path_idx on public.products (image_path);
create index products_search_text_idx on public.products using gin (search_text extensions.gin_trgm_ops);

comment on column public.products.price_cents is 'price of one piece, or of one kilo when sale_unit is kg.';
comment on column public.products.is_available is 'false means sold out. the product stays on the menu.';

create table public.product_option_groups (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  product_id uuid not null,
  name text not null check (private.trim_whitespace(name) <> '' and char_length(name) <= 60),
  name_en text check (private.trim_whitespace(name_en) <> '' and char_length(name_en) <= 60),
  min_select smallint not null default 0 check (min_select >= 0),
  max_select smallint not null default 1 check (max_select >= 1),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, store_id),
  foreign key (product_id, store_id) references public.products (id, store_id) on delete cascade,
  check (max_select >= min_select)
);

create index product_option_groups_product_id_store_id_idx on public.product_option_groups (product_id, store_id);
create index product_option_groups_store_id_idx on public.product_option_groups (store_id);

comment on column public.product_option_groups.min_select is '0 is optional, 1 or more is required.';

create table public.product_options (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  group_id uuid not null,
  name text not null check (private.trim_whitespace(name) <> '' and char_length(name) <= 60),
  name_en text check (private.trim_whitespace(name_en) <> '' and char_length(name_en) <= 60),
  price_cents integer not null default 0 check (price_cents >= 0),
  is_available boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (group_id, store_id) references public.product_option_groups (id, store_id) on delete cascade
);

create index product_options_group_id_store_id_idx on public.product_options (group_id, store_id);
create index product_options_store_id_idx on public.product_options (store_id);

comment on column public.product_options.price_cents is 'added to the price of the product.';

alter table public.store_categories enable row level security;
alter table public.products enable row level security;
alter table public.product_option_groups enable row level security;
alter table public.product_options enable row level security;

create trigger set_updated_at before update on public.store_categories
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.products
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.product_option_groups
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.product_options
for each row execute function private.set_updated_at();
create trigger check_image before insert or update of image_path on public.products
for each row execute function private.check_media('image_path', 'product_image');

-- privileges

grant select on public.store_categories, public.products, public.product_option_groups, public.product_options
to anon, authenticated;
grant insert, delete on public.store_categories, public.products, public.product_option_groups, public.product_options
to authenticated;
-- store_id is left out, so nothing moves to another store.
grant update (name, name_en, position, is_hidden) on public.store_categories to authenticated;
grant update (
  category_id, name, name_en, description, image_path, sale_unit, price_cents, is_available, requires_prescription, position
) on public.products to authenticated;
grant update (name, name_en, min_select, max_select, position) on public.product_option_groups to authenticated;
grant update (name, name_en, price_cents, is_available, position) on public.product_options to authenticated;

-- policies

create policy "anyone reads shown categories of public stores"
on public.store_categories for select
to anon, authenticated
using (not is_hidden and store_id in (select private.public_store_ids()));

create policy "merchant manages own categories, admin any"
on public.store_categories for all
to authenticated
using (store_id = (select private.my_store_id()) or (select private.has_role('admin')))
with check (store_id = (select private.my_store_id()) or (select private.has_role('admin')));

create policy "anyone reads products of public stores"
on public.products for select
to anon, authenticated
using (store_id in (select private.public_store_ids()));

create policy "merchant manages own products, admin any"
on public.products for all
to authenticated
using (store_id = (select private.my_store_id()) or (select private.has_role('admin')))
with check (store_id = (select private.my_store_id()) or (select private.has_role('admin')));

create policy "anyone reads option groups of public stores"
on public.product_option_groups for select
to anon, authenticated
using (store_id in (select private.public_store_ids()));

create policy "merchant manages own option groups, admin any"
on public.product_option_groups for all
to authenticated
using (store_id = (select private.my_store_id()) or (select private.has_role('admin')))
with check (store_id = (select private.my_store_id()) or (select private.has_role('admin')));

create policy "anyone reads options of public stores"
on public.product_options for select
to anon, authenticated
using (store_id in (select private.public_store_ids()));

create policy "merchant manages own options, admin any"
on public.product_options for all
to authenticated
using (store_id = (select private.my_store_id()) or (select private.has_role('admin')))
with check (store_id = (select private.my_store_id()) or (select private.has_role('admin')));
