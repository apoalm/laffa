-- orders of products. each part that some party must not see is in its own table, because rls hides rows and not columns:
-- orders and order_items for everyone in the order, order_payments without the merchant,
-- order_contacts for the driver only while the order is with them.

create type public.order_status as enum (
  'pending', 'accepted', 'driver_assigned', 'picked_up', 'delivered', 'rejected', 'cancelled', 'failed'
);
create type public.delivery_failure as enum ('refused', 'absent', 'no_answer');

-- orders, prescriptions and service requests share it, so a number means one thing to support.
create sequence public.request_number_seq as bigint start with 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.request_number_seq'),
  customer_id uuid not null references public.profiles (id),
  store_id uuid not null references public.stores (id),
  center_id bigint not null references public.centers (id),
  zone_id bigint not null,
  driver_id uuid references public.profiles (id),
  status public.order_status not null default 'pending',
  customer_name text not null,
  store_name text not null,
  store_name_en text,
  store_phone text not null,
  store_address text not null,
  zone_name_ar text not null,
  zone_name_en text not null,
  driver_name text,
  driver_phone text,
  is_returnable boolean not null,
  items_original_cents integer not null check (items_original_cents > 0),
  items_discount_cents integer not null default 0 check (items_discount_cents >= 0),
  offer_id uuid references public.offers (id) on delete set null,
  offer_discount_cents integer not null default 0 check (offer_discount_cents >= 0),
  items_total_cents integer not null check (items_total_cents >= 0),
  delivery_fee_cents integer not null check (delivery_fee_cents >= 0),
  delivery_minutes smallint check (delivery_minutes > 0),
  prep_minutes smallint check (prep_minutes > 0),
  note text check (char_length(note) <= 500),
  status_reason text check (char_length(status_reason) <= 500),
  failure public.delivery_failure,
  accepted_at timestamptz,
  delivered_at timestamptz,
  returned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (zone_id, center_id) references public.zones (id, center_id),
  constraint orders_total_adds_up check (
    items_total_cents = items_original_cents - items_discount_cents - offer_discount_cents
  ),
  constraint orders_driver_matches_status check (
    case
      when status in ('driver_assigned', 'picked_up', 'delivered', 'failed') then driver_id is not null
      when status in ('pending', 'accepted', 'rejected') then driver_id is null
      else true
    end
  ),
  constraint orders_accepted_has_prep_time check (
    status in ('pending', 'rejected', 'cancelled') or prep_minutes is not null
  ),
  constraint orders_failed_has_a_failure check ((status = 'failed') = (failure is not null)),
  constraint orders_delivered_has_its_time check ((status = 'delivered') = (delivered_at is not null)),
  constraint orders_only_failed_ones_return check (returned_at is null or (status = 'failed' and is_returnable)),
  constraint orders_driver_details_need_a_driver check (
    driver_id is not null or num_nonnulls(driver_name, driver_phone) = 0
  )
);

create index orders_customer_id_created_at_idx on public.orders (customer_id, created_at desc);
create index orders_store_id_status_created_at_idx on public.orders (store_id, status, created_at desc);
create index orders_center_id_status_idx on public.orders (center_id, status);
create index orders_driver_id_status_idx on public.orders (driver_id, status);
create index orders_zone_id_center_id_idx on public.orders (zone_id, center_id);
create index orders_offer_id_idx on public.orders (offer_id);

comment on table public.orders is
  'names, phone and address of the store and the zone are copies, so an old order reads the same after they change. no phone or address of the customer here: merchants read this table.';
comment on column public.orders.items_total_cents is
  'what the customer pays for items after the offers of the store. the driver pays it to the store, and the commission counts it.';
comment on column public.orders.offer_id is 'the offer on the whole order. offers on items are in order_items.';
comment on column public.orders.delivered_at is 'commissions, rewards, complaints and reviews count from it.';
comment on column public.orders.returned_at is 'after a failed delivery, the store confirmed that it has the items back.';

create table public.order_payments (
  order_id uuid primary key references public.orders (id),
  gross_cents integer not null check (gross_cents >= 0),
  coupon_id bigint references public.coupons (id),
  coupon_discount_cents integer not null default 0 check (coupon_discount_cents >= 0),
  wallet_cents integer not null default 0 check (wallet_cents >= 0),
  cash_due_cents integer not null check (cash_due_cents >= 0),
  created_at timestamptz not null default now(),
  constraint order_payments_cash_adds_up check (cash_due_cents = gross_cents - coupon_discount_cents - wallet_cents),
  constraint order_payments_discount_has_a_coupon check (coupon_discount_cents = 0 or coupon_id is not null)
);

create index order_payments_coupon_id_idx on public.order_payments (coupon_id);

comment on table public.order_payments is
  'gross_cents is items_total_cents plus delivery_fee_cents of the order. merchants do not read this table: coupons and wallets are between laffa and the customer.';

create table public.order_contacts (
  order_id uuid primary key references public.orders (id),
  phone text not null,
  address_label text not null,
  street text not null,
  landmark text,
  floor text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  created_at timestamptz not null default now()
);

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id),
  product_id uuid references public.products (id) on delete set null,
  name text not null,
  name_en text,
  sale_unit public.sale_unit not null,
  pieces integer,
  grams integer,
  unit_original_cents integer not null check (unit_original_cents > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  options jsonb not null default '[]' check (jsonb_typeof(options) = 'array'),
  offer_id uuid references public.offers (id) on delete set null,
  line_total_cents integer not null check (line_total_cents >= 0),
  prescription_path text references public.media (path),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint order_items_quantity_matches_unit check (
    case sale_unit
      when 'piece' then pieces is not null and pieces >= 1 and grams is null
      when 'kg' then grams is not null and grams >= 250 and grams % 250 = 0 and pieces is null
    end
  )
);

create index order_items_order_id_position_idx on public.order_items (order_id, position);
create index order_items_product_id_idx on public.order_items (product_id);
create index order_items_offer_id_idx on public.order_items (offer_id);
create index order_items_prescription_path_idx on public.order_items (prescription_path);

comment on table public.order_items is 'copies from the menu at the time of the order. product_id becomes null when the product is deleted.';
comment on column public.order_items.unit_original_cents is 'one piece or one kilo with its options, before the offer.';
comment on column public.order_items.unit_price_cents is 'the same after the offer.';
comment on column public.order_items.options is
  'chosen options: [{"group": text, "group_en": text or null, "name": text, "name_en": text or null, "price_cents": integer}].';

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id),
  from_status public.order_status,
  to_status public.order_status not null,
  driver_id uuid references public.profiles (id),
  actor_id uuid references public.profiles (id),
  reason text,
  created_at timestamptz not null default now()
);

create index order_status_history_order_id_id_idx on public.order_status_history (order_id, id);
create index order_status_history_actor_id_idx on public.order_status_history (actor_id);
create index order_status_history_driver_id_idx on public.order_status_history (driver_id);

comment on column public.order_status_history.actor_id is 'null when a scheduled job made the change.';
comment on column public.order_status_history.driver_id is
  'the driver of the order at that step. when an admin releases the order, the driver who had it.';

alter table public.orders enable row level security;
alter table public.order_payments enable row level security;
alter table public.order_contacts enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;

-- triggers

create function private.guard_order_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'invalid_status_transition' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if new.status <> old.status and not (
    case old.status
      when 'pending' then new.status in ('accepted', 'rejected', 'cancelled')
      when 'accepted' then new.status in ('driver_assigned', 'cancelled')
      -- back to accepted: an admin returns the order to the list of the drivers.
      when 'driver_assigned' then new.status in ('picked_up', 'cancelled', 'accepted')
      when 'picked_up' then new.status in ('delivered', 'failed')
      else false
    end
  ) then
    raise exception 'invalid_status_transition' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function private.guard_order_status() is
  'which status may follow which. who may do it is up to the function that makes the change.';

create function private.log_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, to_status, actor_id, reason)
    values (new.id, new.status, (select auth.uid()), new.status_reason);
  elsif new.status <> old.status then
    insert into public.order_status_history (order_id, from_status, to_status, driver_id, actor_id, reason)
    values (
      new.id, old.status, new.status, coalesce(new.driver_id, old.driver_id), (select auth.uid()), new.status_reason
    );
  end if;
  return null;
end;
$$;

create function private.forbid_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- a reason is free text and may name somebody whose account is deleted, so it alone can be cleared.
  if tg_op = 'UPDATE' then
    if (new.reason is null or new.reason = 'deleted')
      and to_jsonb(new) - 'reason' = to_jsonb(old) - 'reason' then
      return new;
    end if;
  end if;

  raise exception 'row_is_final' using errcode = 'P0001';
end;
$$;

comment on function private.forbid_change() is
  'for tables that only grow and have a reason column. it stops every role, so a mistake is corrected with a new row. only the reason can be cleared, to null or to deleted.';

create trigger set_updated_at before update on public.orders
for each row execute function private.set_updated_at();
create trigger guard_status before insert or update of status on public.orders
for each row execute function private.guard_order_status();
create trigger log_status after insert or update of status on public.orders
for each row execute function private.log_order_status();
create trigger forbid_change before update or delete on public.order_status_history
for each row execute function private.forbid_change();
create trigger check_prescription before insert or update of prescription_path on public.order_items
for each row execute function private.check_media('prescription_path', 'prescription');

-- privileges: everything is written by functions.

grant select on
  public.orders, public.order_payments, public.order_contacts, public.order_items, public.order_status_history
to authenticated;

-- policies

create policy "read the orders you are part of, or all as admin"
on public.orders for select
to authenticated
using (
  customer_id = (select auth.uid())
  or store_id = (select private.my_store_id())
  or (driver_id = (select auth.uid()) and (select private.has_role('driver')))
  or (select private.has_role('admin'))
);

-- the subquery follows the policy of orders.
create policy "read the items of the orders you read"
on public.order_items for select
to authenticated
using (exists (select 1 from public.orders as o where o.id = order_id));

create policy "read the history of the orders you read"
on public.order_status_history for select
to authenticated
using (exists (select 1 from public.orders as o where o.id = order_id));

-- merchants read orders, so the two policies below name who may read.
create policy "customer and driver read the payment, or all as admin"
on public.order_payments for select
to authenticated
using (
  exists (
    select 1 from public.orders as o
    where o.id = order_id
      and (o.customer_id = (select auth.uid()) or o.driver_id = (select auth.uid()))
  )
  or (select private.has_role('admin'))
);

create policy "customer reads the contact, the driver during the delivery, admin all"
on public.order_contacts for select
to authenticated
using (
  exists (
    select 1 from public.orders as o
    where o.id = order_id
      and (
        o.customer_id = (select auth.uid())
        or (o.driver_id = (select auth.uid()) and o.status in ('driver_assigned', 'picked_up'))
      )
  )
  or (select private.has_role('admin'))
);
