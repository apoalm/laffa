-- offers are paid by the merchant, coupons by laffa. banners are the slides of the home page.

create type public.offer_target as enum ('product', 'category', 'store', 'order');
create type public.discount_type as enum ('percent', 'amount');
create type public.banner_target as enum ('store', 'section', 'coupon');

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  target public.offer_target not null,
  product_id uuid,
  category_id uuid,
  discount_type public.discount_type not null,
  percent smallint check (percent between 1 and 100),
  amount_cents integer check (amount_cents > 0),
  min_order_cents integer check (min_order_cents > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  weekdays smallint[] check (cardinality(weekdays) > 0 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  daily_from time,
  daily_to time,
  is_active boolean not null default true,
  stopped_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (product_id, store_id) references public.products (id, store_id) on delete cascade,
  foreign key (category_id, store_id) references public.store_categories (id, store_id) on delete cascade,
  constraint offers_target_matches check (
    (target = 'product') = (product_id is not null) and (target = 'category') = (category_id is not null)
  ),
  constraint offers_discount_matches check (
    (discount_type = 'percent') = (percent is not null) and (discount_type = 'amount') = (amount_cents is not null)
  ),
  constraint offers_wide_targets_take_percent check (target not in ('category', 'store') or discount_type = 'percent'),
  constraint offers_order_has_minimum check ((target = 'order') = (min_order_cents is not null)),
  constraint offers_ends_after_start check (ends_at > starts_at),
  constraint offers_daily_hours_are_a_pair check ((daily_from is null) = (daily_to is null) and daily_from <> daily_to)
);

create index offers_store_id_idx on public.offers (store_id);
create index offers_product_id_store_id_idx on public.offers (product_id, store_id);
create index offers_category_id_store_id_idx on public.offers (category_id, store_id);

comment on column public.offers.weekdays is 'cairo days, 0 is sunday. null is every day.';
comment on column public.offers.daily_from is 'cairo time. with daily_to at or before it, the hours pass midnight.';
comment on column public.offers.stopped_at is 'an admin stopped the offer. the merchant cannot undo it.';

create table public.coupons (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[A-Z0-9]{3,20}$'),
  discount_type public.discount_type not null,
  percent smallint check (percent between 1 and 100),
  amount_cents integer check (amount_cents > 0),
  max_discount_cents integer check (max_discount_cents > 0),
  min_order_cents integer not null default 0 check (min_order_cents >= 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  max_uses integer check (max_uses > 0),
  max_uses_per_customer integer not null default 1 check (max_uses_per_customer > 0),
  first_order_only boolean not null default false,
  center_id bigint references public.centers (id),
  section_id bigint references public.sections (id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_discount_matches check (
    (discount_type = 'percent') = (percent is not null) and (discount_type = 'amount') = (amount_cents is not null)
  ),
  constraint coupons_cap_is_for_percent check (max_discount_cents is null or discount_type = 'percent'),
  constraint coupons_ends_after_start check (ends_at > starts_at)
);

create index coupons_center_id_idx on public.coupons (center_id);
create index coupons_section_id_idx on public.coupons (section_id);

comment on table public.coupons is
  'laffa pays the discount. a code that is not in a running banner stays unknown to customers: place_order checks what they type.';

create table public.banners (
  id bigint generated always as identity primary key,
  badge_ar text,
  badge_en text,
  title_ar text not null check (private.trim_whitespace(title_ar) <> ''),
  title_en text not null check (private.trim_whitespace(title_en) <> ''),
  subtitle_ar text,
  subtitle_en text,
  button_ar text,
  button_en text,
  color public.brand_color not null,
  icon text,
  image_path text references public.media (path),
  target public.banner_target not null,
  store_id uuid references public.stores (id) on delete cascade,
  section_id bigint references public.sections (id) on delete cascade,
  coupon_id bigint references public.coupons (id) on delete cascade,
  center_id bigint references public.centers (id) on delete cascade,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint banners_target_matches check (
    (target = 'store') = (store_id is not null)
    and (target = 'section') = (section_id is not null)
    and (target = 'coupon') = (coupon_id is not null)
  ),
  constraint banners_texts_are_in_both_languages check (
    (badge_ar is null) = (badge_en is null)
    and (subtitle_ar is null) = (subtitle_en is null)
    and (button_ar is null) = (button_en is null)
  ),
  constraint banners_ends_after_start check (ends_at > starts_at)
);

create index banners_store_id_idx on public.banners (store_id);
create index banners_section_id_idx on public.banners (section_id);
create index banners_coupon_id_idx on public.banners (coupon_id);
create index banners_center_id_idx on public.banners (center_id);
create index banners_image_path_idx on public.banners (image_path);

comment on column public.banners.center_id is 'null shows the banner in every center.';

alter table public.offers enable row level security;
alter table public.coupons enable row level security;
alter table public.banners enable row level security;

create trigger set_updated_at before update on public.offers
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.coupons
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.banners
for each row execute function private.set_updated_at();
create trigger check_image before insert or update of image_path on public.banners
for each row execute function private.check_media('image_path', 'banner_image');

-- privileges

grant select on public.offers, public.coupons, public.banners to anon, authenticated;
grant insert (
  id, store_id, target, product_id, category_id, discount_type, percent, amount_cents, min_order_cents,
  starts_at, ends_at, weekdays, daily_from, daily_to, is_active
) on public.offers to authenticated;
-- without store_id and stopped_at.
grant update (
  target, product_id, category_id, discount_type, percent, amount_cents, min_order_cents,
  starts_at, ends_at, weekdays, daily_from, daily_to, is_active
) on public.offers to authenticated;
grant delete on public.offers to authenticated;
grant insert, update, delete on public.coupons, public.banners to authenticated;

-- policies

create policy "anyone reads running offers of public stores"
on public.offers for select
to anon, authenticated
using (
  is_active
  and stopped_at is null
  and now() >= starts_at
  and now() < ends_at
  and store_id in (select private.public_store_ids())
);

create policy "merchant manages own offers"
on public.offers for all
to authenticated
using (store_id = (select private.my_store_id()))
with check (store_id = (select private.my_store_id()));

create policy "admin reads offers"
on public.offers for select
to authenticated
using ((select private.has_role('admin')));

create policy "anyone reads running banners"
on public.banners for select
to anon, authenticated
using (
  is_active
  and now() >= starts_at
  and (ends_at is null or now() < ends_at)
  and (center_id is null or center_id in (select c.id from public.centers as c))
  and (section_id is null or section_id in (select s.id from public.sections as s))
  and (store_id is null or store_id in (select private.public_store_ids()))
);

create policy "admin manages banners"
on public.banners for all
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));

-- the subquery follows the policies of banners. those must not read coupons, or the two would call each other.
create policy "anyone reads coupons of running banners"
on public.coupons for select
to anon, authenticated
using (id in (select b.coupon_id from public.banners as b));

create policy "admin manages coupons"
on public.coupons for all
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));
