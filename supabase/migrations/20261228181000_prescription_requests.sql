-- a customer sends photos of a prescription to a pharmacy, and gets a quote. an accepted quote is an order with the same id and number.

alter table public.prescription_requests
  add column request_id uuid,
  add column status_reason text check (char_length(status_reason) <= 500),
  add column expires_at timestamptz,
  add column closed_at timestamptz;
create unique index prescription_requests_customer_id_request_id_idx on public.prescription_requests (customer_id, request_id)
where request_id is not null;
create index prescription_requests_expires_at_idx on public.prescription_requests (expires_at) where status = 'quoted';

comment on column public.prescription_requests.request_id is
  'the name that the app gave to the request. sending it again finds the request in the place of making another one.';
comment on column public.prescription_requests.status is
  'declined: the customer refused the quote. rejected: the pharmacy could not help. cancelled: the customer stopped before the quote. expired: nobody answered the quote in time.';
comment on column public.prescription_requests.status_reason is 'why the pharmacy rejected it. the customer reads it.';
comment on column public.prescription_requests.quoted_at is 'also the name of the quote: a corrected one has another time.';
comment on column public.prescription_requests.expires_at is 'the quote can be accepted until then, also while the job has not come by.';
comment on column public.prescription_requests.closed_at is 'when it was accepted, declined, rejected, cancelled or expired.';
comment on column public.prescription_requests.delivery_fee_cents is 'from when it was sent. another area has its own fee when the quote is accepted.';

alter table public.prescription_images add column position smallint not null default 0;

alter table public.platform_settings
  add column quote_minutes smallint not null default 120 check (quote_minutes between 10 and 1440);
comment on column public.platform_settings.quote_minutes is 'for how long a customer can accept the quote of a pharmacy. quotes that were sent keep their time.';
grant update (quote_minutes) on public.platform_settings to authenticated;

create or replace function private.guard_prescription_status()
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
      when 'pending' then new.status in ('quoted', 'rejected', 'cancelled')
      when 'quoted' then new.status in ('accepted', 'declined', 'expired')
      else false
    end
  ) then
    raise exception 'invalid_status_transition' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- what a cart and a quote have in common

create function private.take_off(
  p_cart jsonb,
  p_customer_id uuid,
  p_store_id uuid,
  p_code text,
  p_use_wallet boolean,
  p_is_order boolean,
  p_at timestamptz
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  coupon constant jsonb := private.check_coupon(p_code, p_customer_id, p_store_id, (p_cart ->> 'items_total_cents')::bigint, p_is_order, p_at);
  balance_cents constant bigint := private.wallet_balance(p_customer_id);
  left_cents constant bigint := (p_cart ->> 'total_cents')::bigint - coalesce((coupon ->> 'discount_cents')::bigint, 0);
  wallet_cents constant bigint := case when p_use_wallet then greatest(least(balance_cents, left_cents), 0) else 0 end;
begin
  return p_cart || jsonb_build_object(
    'coupon', coupon,
    'wallet_balance_cents', balance_cents,
    'wallet_cents', wallet_cents,
    'cash_due_cents', left_cents - wallet_cents
  );
end;
$$;

comment on function private.take_off(jsonb, uuid, uuid, text, boolean, boolean, timestamptz) is
  'what laffa takes off a price: first the coupon, then the wallet. a coupon with a problem takes nothing off.';

create or replace function private.price_order(
  p_customer_id uuid,
  p_store_id uuid,
  p_items jsonb,
  p_zone_id bigint,
  p_code text,
  p_use_wallet boolean,
  p_is_order boolean,
  p_at timestamptz
)
returns jsonb
language sql
set search_path = ''
as $$
  select private.take_off(private.price_cart(p_store_id, p_items, p_zone_id, p_at), p_customer_id, p_store_id, p_code, p_use_wallet, p_is_order, p_at);
$$;

comment on function private.price_order(uuid, uuid, jsonb, bigint, text, boolean, boolean, timestamptz) is
  'private.price_cart, and what laffa takes off it.';

create function private.write_order(
  p_id uuid,
  p_number bigint,
  p_request_id uuid,
  p_customer public.profiles,
  p_store_id uuid,
  p_address public.customer_addresses,
  p_quote jsonb,
  p_note text,
  p_has_prescription boolean,
  p_photo_path text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  wallet_cents constant integer := (p_quote ->> 'wallet_cents')::integer;
  used_coupon_id bigint;
begin
  -- a coupon that gives nothing is not used up.
  if (p_quote -> 'coupon' ->> 'discount_cents')::integer > 0 then
    select c.id into used_coupon_id from public.coupons as c where c.code = p_quote -> 'coupon' ->> 'code';
  end if;

  insert into public.orders (
    id, number, customer_id, request_id, store_id, center_id, zone_id, customer_name, store_name, store_name_en, store_phone, store_address,
    zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_discount_cents, offer_id, offer_discount_cents,
    items_total_cents, delivery_fee_cents, delivery_minutes, note, has_prescription
  )
  select
    p_id, p_number, p_customer.id, p_request_id, s.id, s.center_id, z.id, p_customer.full_name, s.name, s.name_en, s.phone, s.address,
    z.name_ar, z.name_en, sec.is_returnable, (p_quote ->> 'items_original_cents')::integer, (p_quote ->> 'items_discount_cents')::integer,
    (p_quote ->> 'order_offer_id')::uuid, (p_quote ->> 'offer_discount_cents')::integer,
    (p_quote ->> 'items_total_cents')::integer, (p_quote ->> 'delivery_fee_cents')::integer, z.delivery_minutes,
    case when not p_has_prescription then p_note end, p_has_prescription
  from public.stores as s
  join public.sections as sec on sec.id = s.section_id
  join public.zones as z on z.id = p_address.zone_id
  where s.id = p_store_id;

  if p_has_prescription and p_note is not null then
    insert into public.order_private_notes (order_id, note) values (p_id, p_note);
  end if;

  insert into public.order_payments (order_id, gross_cents, coupon_id, coupon_discount_cents, wallet_cents, cash_due_cents)
  values (
    p_id, (p_quote ->> 'total_cents')::integer, used_coupon_id, coalesce((p_quote -> 'coupon' ->> 'discount_cents')::integer, 0),
    wallet_cents, (p_quote ->> 'cash_due_cents')::integer
  );
  if used_coupon_id is not null then
    insert into public.coupon_redemptions (coupon_id, customer_id, order_id) values (used_coupon_id, p_customer.id, p_id);
  end if;
  if wallet_cents > 0 then
    insert into public.wallet_entries (profile_id, type, amount_cents, order_id) values (p_customer.id, 'order_payment', -wallet_cents, p_id);
  end if;

  insert into public.order_contacts (order_id, phone, address_label, street, landmark, floor, latitude, longitude)
  values (
    p_id, p_address.phone, p_address.label, p_address.street, p_address.landmark, p_address.floor, p_address.latitude, p_address.longitude
  );

  insert into public.order_items (
    order_id, product_id, name, name_en, sale_unit, pieces, grams, unit_original_cents, unit_price_cents, options, offer_id,
    line_total_cents, prescription_path, position
  )
  select
    p_id, l.product_id, l.name, l.name_en, l.sale_unit, l.pieces, l.grams, l.unit_original_cents, l.unit_price_cents, l.options, l.offer_id,
    l.total_cents, case when l.needs_prescription then p_photo_path end, l.position
  from rows from (
    jsonb_to_recordset(p_quote -> 'lines') as (
      product_id uuid, name text, name_en text, sale_unit public.sale_unit, pieces integer, grams integer, unit_original_cents integer,
      unit_price_cents integer, options jsonb, offer_id uuid, total_cents integer, needs_prescription boolean
    )
  ) with ordinality as l (
    product_id, name, name_en, sale_unit, pieces, grams, unit_original_cents, unit_price_cents, options, offer_id, total_cents, needs_prescription,
    position
  );
  return p_id;
end;
$$;

comment on function private.write_order(uuid, bigint, uuid, public.profiles, uuid, public.customer_addresses, jsonb, text, boolean, text) is
  'the only place that writes a new order, with the numbers of private.take_off. whoever calls it has the lock of the customer, and has checked everything.';

create or replace function public.place_order(
  p_request_id uuid,
  p_store_id uuid,
  p_items jsonb,
  p_address_id uuid,
  p_note text,
  p_total_cents integer,
  p_coupon_code text default null,
  p_wallet_cents integer default 0,
  p_prescription_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_pending constant integer := 3;
  clean_note constant text := nullif(private.trim_whitespace(p_note), '');
  photo_path constant text := nullif(private.trim_whitespace(p_prescription_path), '');
  customer public.profiles;
  address public.customer_addresses;
  quote jsonb;
  needs_photo boolean;
  new_id uuid;
begin
  if not (select private.has_role('customer')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_request_id is null then
    raise exception 'cart_invalid' using errcode = 'P0001';
  end if;

  -- two presses, or two devices, wait for each other here. the second one finds the order of the first.
  select p.* into customer from public.profiles as p where p.id = (select auth.uid()) for update;
  select o.id into new_id from public.orders as o where o.customer_id = customer.id and o.request_id = p_request_id;
  if found then
    return new_id;
  end if;
  -- an admin may have suspended the account while this waited.
  if customer.status <> 'active' or customer.role <> 'customer' then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  if (
    select count(*) from public.orders as o where o.customer_id = customer.id and o.status = 'pending'
  ) >= max_pending then
    raise exception 'too_many_pending_orders' using errcode = 'P0001';
  end if;

  select a.* into address from public.customer_addresses as a where a.id = p_address_id and a.customer_id = customer.id;
  if not found then
    raise exception 'address_not_found' using errcode = 'P0001';
  end if;

  if char_length(clean_note) > 500 then
    raise exception 'text_too_long' using errcode = 'P0001';
  end if;

  -- nothing below may refuse an order after its price was accepted: that would tell if a code exists, and undo the guess.
  -- one that takes the last use of a coupon makes the others wait here, and they count it.
  perform 1 from public.coupons as c
  where c.code = private.coupon_code(p_coupon_code) and private.has_found_coupon(customer.id, p_coupon_code)
  for update;
  -- it refuses a store that is not public, and an area that is closed or of another town.
  quote := private.price_order(customer.id, p_store_id, p_items, address.zone_id, p_coupon_code, p_wallet_cents > 0, true, now());

  if quote ->> 'state' <> 'open' then
    raise exception 'store_closed' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(quote -> 'lines') as l where l ->> 'problem' is not null) then
    raise exception 'cart_changed' using errcode = 'P0001';
  end if;

  -- the menu decides, and not the site: the store may have marked the item while it was in the cart.
  needs_photo := exists (select 1 from jsonb_array_elements(quote -> 'lines') as l where (l ->> 'needs_prescription')::boolean);
  if needs_photo then
    if photo_path is null then
      raise exception 'prescription_required' using errcode = 'P0001';
    end if;
    -- the nightly job deletes photos that no order has after a week. it leaves this one alone until the order is written.
    perform 1 from public.media as m
    where m.path = photo_path and m.owner_id = customer.id and m.kind = 'prescription' and m.uploaded_at is not null
    for key share;
    if not found then
      raise exception 'prescription_missing' using errcode = 'P0001';
    end if;
  end if;

  if (quote ->> 'is_below_min')::boolean then
    raise exception 'order_too_small' using errcode = 'P0001';
  end if;
  if (quote ->> 'is_over_max')::boolean then
    raise exception 'order_too_big' using errcode = 'P0001';
  end if;
  -- the customer pays what they saw, or is asked again. a coupon that ended and a balance that was spent are another price. when the
  -- balance pays for all of it, the cash is always the same.
  if (quote ->> 'cash_due_cents')::bigint is distinct from p_total_cents or (quote ->> 'wallet_cents')::bigint is distinct from p_wallet_cents then
    raise exception 'price_changed' using errcode = 'P0001';
  end if;

  begin
    new_id := private.write_order(
      gen_random_uuid(), nextval('public.request_number_seq'), p_request_id, customer, p_store_id, address, quote, clean_note, needs_photo, photo_path
    );
  exception
    -- the merchant deleted an item or an offer since the price was worked out.
    when foreign_key_violation then
      raise exception 'cart_changed' using errcode = 'P0001';
  end;

  return new_id;
end;
$$;

-- the customer sends it

create function public.request_prescription(p_request_id uuid, p_store_id uuid, p_address_id uuid, p_photos text[], p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_open constant integer := 3;
  max_photos constant integer := 3;
  clean_note constant text := nullif(private.trim_whitespace(p_note), '');
  photos constant text[] := array(
    select t.path from unnest(p_photos) with ordinality as t (path, place) where t.path is not null group by t.path order by min(t.place)
  );
  customer public.profiles;
  address public.customer_addresses;
  store public.stores;
  zone public.zones;
  held integer;
  new_id uuid;
begin
  if not (select private.has_role('customer')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_request_id is null then
    raise exception 'cart_invalid' using errcode = 'P0001';
  end if;

  -- as in place_order: two presses wait for each other here, and the second one finds the request of the first.
  select p.* into customer from public.profiles as p where p.id = (select auth.uid()) for update;
  select r.id into new_id from public.prescription_requests as r where r.customer_id = customer.id and r.request_id = p_request_id;
  if found then
    return new_id;
  end if;
  if customer.status <> 'active' or customer.role <> 'customer' then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  if (
    select count(*) from public.prescription_requests as r
    where r.customer_id = customer.id and (r.status = 'pending' or (r.status = 'quoted' and r.expires_at > now()))
  ) >= max_open then
    raise exception 'too_many_prescriptions' using errcode = 'P0001';
  end if;

  if cardinality(photos) = 0 then
    raise exception 'prescription_required' using errcode = 'P0001';
  end if;
  if cardinality(photos) > max_photos then
    raise exception 'too_many_photos' using errcode = 'P0001';
  end if;
  -- the nightly job leaves them alone until the request is written.
  perform 1 from public.media as m
  where m.path = any (photos) and m.owner_id = customer.id and m.kind = 'prescription' and m.uploaded_at is not null
  for key share;
  get diagnostics held = row_count;
  if held <> cardinality(photos) then
    raise exception 'prescription_missing' using errcode = 'P0001';
  end if;
  if char_length(clean_note) > 500 then
    raise exception 'text_too_long' using errcode = 'P0001';
  end if;

  select a.* into address from public.customer_addresses as a where a.id = p_address_id and a.customer_id = customer.id;
  if not found then
    raise exception 'address_not_found' using errcode = 'P0001';
  end if;
  select s.* into store
  from public.stores as s
  join public.sections as sec on sec.id = s.section_id
  where s.id = p_store_id and sec.allows_prescription and s.id in (select private.public_store_ids());
  if not found then
    raise exception 'store_not_available' using errcode = 'P0001';
  end if;
  select z.* into zone from public.zones as z where z.id = address.zone_id and z.center_id = store.center_id and z.is_active;
  if not found then
    raise exception 'zone_not_available' using errcode = 'P0001';
  end if;
  if not private.store_is_open(store.id, now()) then
    raise exception 'store_closed' using errcode = 'P0001';
  end if;

  insert into public.prescription_requests (
    customer_id, request_id, store_id, zone_id, address_id, customer_name, store_name, store_name_en, zone_name_ar, zone_name_en, customer_note,
    delivery_fee_cents
  )
  values (
    customer.id, p_request_id, store.id, zone.id, address.id, customer.full_name, store.name, store.name_en, zone.name_ar, zone.name_en, clean_note,
    zone.delivery_fee_cents
  )
  returning id into new_id;
  insert into public.prescription_images (request_id, image_path, position)
  select new_id, t.path, t.place from unnest(photos) with ordinality as t (path, place);
  return new_id;
end;
$$;

comment on function public.request_prescription(uuid, uuid, uuid, text[], text) is
  'a customer sends one to three photos of a prescription to an open pharmacy. sending the same request id again returns the same request.';

create function private.my_prescription(p_id uuid)
returns public.prescription_requests
language plpgsql
set search_path = ''
as $$
declare
  target public.prescription_requests;
begin
  if not (select private.has_role('customer')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  -- a pharmacy that answers at the same moment waits for this one, or this one for the pharmacy.
  select r.* into target from public.prescription_requests as r where r.id = p_id and r.customer_id = (select auth.uid()) for update;
  if not found then
    raise exception 'prescription_not_found' using errcode = 'P0001';
  end if;
  return target;
end;
$$;

comment on function private.my_prescription(uuid) is 'a request of the customer who calls, locked.';

create function private.check_quote(p_request public.prescription_requests, p_quoted_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_request.status = 'expired' or (p_request.status = 'quoted' and p_request.expires_at <= now()) then
    raise exception 'quote_expired' using errcode = 'P0001';
  end if;
  if p_request.status <> 'quoted' then
    raise exception 'prescription_changed' using errcode = 'P0001';
  end if;
  if p_request.quoted_at is distinct from p_quoted_at then
    raise exception 'quote_changed' using errcode = 'P0001';
  end if;
end;
$$;

comment on function private.check_quote(public.prescription_requests, timestamptz) is
  'refuses an answer to a quote that is over, or that is not the one the customer saw.';

create function public.cancel_prescription(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.prescription_requests := private.my_prescription(p_id);
begin
  if target.status = 'cancelled' then
    return;
  end if;
  if target.status <> 'pending' then
    raise exception 'prescription_changed' using errcode = 'P0001';
  end if;
  update public.prescription_requests as r set status = 'cancelled', closed_at = now() where r.id = target.id;
end;
$$;

comment on function public.cancel_prescription(uuid) is 'a customer takes a prescription back before the pharmacy sent a quote.';

-- the pharmacy answers

create function private.prescription_of_my_store(p_id uuid)
returns public.prescription_requests
language plpgsql
set search_path = ''
as $$
declare
  my_store constant uuid := private.my_store_id();
  target public.prescription_requests;
begin
  if my_store is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select r.* into target from public.prescription_requests as r where r.id = p_id and r.store_id = my_store for update;
  if not found then
    raise exception 'prescription_not_found' using errcode = 'P0001';
  end if;
  return target;
end;
$$;

comment on function private.prescription_of_my_store(uuid) is 'a request that was sent to the pharmacy of the caller, locked.';

create function public.reject_prescription(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.prescription_requests := private.prescription_of_my_store(p_id);
  clean_reason constant text := private.trim_whitespace(p_reason);
begin
  if clean_reason is null or char_length(clean_reason) not between 3 and 300 then
    raise exception 'reason_invalid' using errcode = 'P0001';
  end if;
  if target.status = 'rejected' and target.status_reason = clean_reason then
    return;
  end if;
  if target.status <> 'pending' then
    raise exception 'prescription_changed' using errcode = 'P0001';
  end if;
  update public.prescription_requests as r set status = 'rejected', status_reason = clean_reason, closed_at = now() where r.id = target.id;
end;
$$;

comment on function public.reject_prescription(uuid, text) is 'a pharmacy cannot help. the customer reads the reason.';

create function public.quote_prescription(p_id uuid, p_items jsonb, p_prep_minutes integer, p_note text default null, p_quoted_at timestamptz default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_items constant integer := 50;
  max_pieces constant integer := 99;
  target constant public.prescription_requests := private.prescription_of_my_store(p_id);
  clean_note constant text := nullif(private.trim_whitespace(p_note), '');
  -- not now(): a corrected quote needs another time.
  sent_at constant timestamptz := clock_timestamp();
  items jsonb;
  old_items jsonb;
  total_cents numeric;
begin
  if target.status not in ('pending', 'quoted') or (target.status = 'quoted' and target.expires_at <= now()) then
    raise exception 'prescription_changed' using errcode = 'P0001';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and max_items then
    raise exception 'quote_invalid' using errcode = 'P0001';
  end if;
  begin
    select
      jsonb_agg(jsonb_build_object('name', i.name, 'pieces', i.pieces, 'price_cents', i.price_cents) order by i.line),
      sum(i.pieces::numeric * i.price_cents)
    into items, total_cents
    from (
      -- without a price, the pharmacy does not have it.
      select t.line, t.price_cents, private.trim_whitespace(t.name) as name, case when t.price_cents is null then 1 else t.pieces end as pieces
      from rows from (jsonb_to_recordset(p_items) as (name text, pieces integer, price_cents integer)) with ordinality as t (name, pieces, price_cents, line)
    ) as i;
  exception
    when data_exception then
      raise exception 'quote_invalid' using errcode = 'P0001';
  end;
  if total_cents is null or exists (
    select 1 from jsonb_to_recordset(items) as i (name text, pieces integer, price_cents integer)
    where not coalesce(char_length(i.name) between 1 and 100 and i.pieces between 1 and max_pieces and coalesce(i.price_cents, 1) > 0, false)
  ) then
    raise exception 'quote_invalid' using errcode = 'P0001';
  end if;
  if p_prep_minutes is null or p_prep_minutes not between 5 and 180 then
    raise exception 'prep_time_invalid' using errcode = 'P0001';
  end if;
  if char_length(clean_note) > 500 then
    raise exception 'text_too_long' using errcode = 'P0001';
  end if;
  if total_cents > (
    select c.max_order_cents from public.stores as s join public.centers as c on c.id = s.center_id where s.id = target.store_id
  ) then
    raise exception 'order_too_big' using errcode = 'P0001';
  end if;

  -- whoever has seen this quote and sends it again means it: the customer gets the whole time once more.
  if target.status = 'quoted' and target.quoted_at is distinct from p_quoted_at then
    select jsonb_agg(jsonb_build_object('name', i.name, 'pieces', i.pieces, 'price_cents', i.unit_price_cents) order by i.position) into old_items
    from public.prescription_quote_items as i where i.request_id = target.id;
    -- the first answer got lost, and the pharmacist pressed again.
    if old_items = items and target.prep_minutes = p_prep_minutes and target.pharmacist_note is not distinct from clean_note then
      return;
    end if;
    raise exception 'prescription_changed' using errcode = 'P0001';
  end if;

  delete from public.prescription_quote_items as i where i.request_id = target.id;
  insert into public.prescription_quote_items (request_id, name, pieces, is_available, unit_price_cents, position)
  select target.id, i.name, i.pieces, i.price_cents is not null, i.price_cents, i.line
  from rows from (jsonb_to_recordset(items) as (name text, pieces integer, price_cents integer)) with ordinality as i (name, pieces, price_cents, line);
  update public.prescription_requests as r
  set status = 'quoted', prep_minutes = p_prep_minutes, pharmacist_note = clean_note, quoted_at = sent_at,
    expires_at = sent_at + (select s.quote_minutes from public.platform_settings as s) * interval '1 minute'
  where r.id = target.id;
end;
$$;

comment on function public.quote_prescription(uuid, jsonb, integer, text, timestamptz) is
  'a pharmacy sends the final prices: [{"name", "pieces", "price_cents"}], where an item without a price is not available. it may correct the quote until the customer answers: p_quoted_at is the quote that it corrects, null for the first one.';

-- the customer answers

create function private.price_quote(
  p_request public.prescription_requests,
  p_zone_id bigint,
  p_code text,
  p_use_wallet boolean,
  p_is_order boolean,
  p_at timestamptz
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  shop record;
  fee_cents integer;
  lines jsonb;
  items_cents bigint;
begin
  select s.is_paused, s.center_id, c.max_order_cents into shop
  from public.stores as s
  join public.centers as c on c.id = s.center_id
  where s.id = p_request.store_id and s.id in (select private.public_store_ids());
  if not found then
    raise exception 'store_not_available' using errcode = 'P0001';
  end if;
  select case when z.id = p_request.zone_id then p_request.delivery_fee_cents else z.delivery_fee_cents end into fee_cents
  from public.zones as z
  where z.id = p_zone_id and z.center_id = shop.center_id and z.is_active;
  if not found then
    raise exception 'zone_not_available' using errcode = 'P0001';
  end if;

  select
    jsonb_agg(jsonb_build_object(
      'product_id', null, 'problem', null, 'needs_prescription', false, 'name', i.name, 'name_en', null, 'sale_unit', 'piece',
      'pieces', i.pieces, 'grams', null, 'options', '[]'::jsonb, 'offer_id', null,
      'unit_original_cents', i.unit_price_cents, 'unit_price_cents', i.unit_price_cents,
      'original_cents', i.pieces * i.unit_price_cents, 'total_cents', i.pieces * i.unit_price_cents
    ) order by i.position),
    sum(i.pieces * i.unit_price_cents)
  into lines, items_cents
  from public.prescription_quote_items as i
  where i.request_id = p_request.id and i.is_available;

  return private.take_off(jsonb_build_object(
    'state', case
      when shop.is_paused then 'paused'
      when private.store_is_open(p_request.store_id, p_at) then 'open'
      else 'closed'
    end,
    'lines', lines,
    'items_original_cents', items_cents,
    'items_discount_cents', 0,
    'order_offer_id', null,
    'offer_discount_cents', 0,
    'items_total_cents', items_cents,
    'delivery_fee_cents', fee_cents,
    'total_cents', items_cents + fee_cents,
    -- the customer cannot add to a quote, and the pharmacy could not send one that is too large.
    'min_order_cents', 0,
    'max_order_cents', shop.max_order_cents,
    'is_below_min', false,
    'is_over_max', false,
    'next_offer', null
  ), p_request.customer_id, p_request.store_id, p_code, p_use_wallet, p_is_order, p_at);
end;
$$;

comment on function private.price_quote(public.prescription_requests, bigint, text, boolean, boolean, timestamptz) is
  'the only place that prices a quote of a pharmacy, in the form of private.price_order. offers of the store do not count: its prices are final.';

create function public.price_prescription(p_id uuid, p_address_id uuid, p_coupon_code text default null, p_use_wallet boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.prescription_requests;
  zone_id bigint;
begin
  if not (select private.has_role('customer')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select r.* into target from public.prescription_requests as r where r.id = p_id and r.customer_id = (select auth.uid());
  if not found then
    raise exception 'prescription_not_found' using errcode = 'P0001';
  end if;
  perform private.check_quote(target, target.quoted_at);
  select a.zone_id into zone_id from public.customer_addresses as a where a.id = p_address_id and a.customer_id = target.customer_id;
  if not found then
    raise exception 'address_not_found' using errcode = 'P0001';
  end if;
  -- the items are in prescription_quote_items.
  return private.price_quote(target, zone_id, p_coupon_code, p_use_wallet, false, now()) || jsonb_build_object('lines', '[]'::jsonb, 'quoted_at', target.quoted_at);
end;
$$;

comment on function public.price_prescription(uuid, uuid, text, boolean) is
  'quote_order for the quote of a pharmacy: with the delivery to one of their addresses, their coupon and their balance. accept_prescription_quote wants to hear its quoted_at, its cash_due_cents and its wallet_cents.';

create function public.accept_prescription_quote(
  p_id uuid,
  p_quoted_at timestamptz,
  p_address_id uuid,
  p_total_cents integer,
  p_coupon_code text default null,
  p_wallet_cents integer default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer public.profiles;
  target public.prescription_requests;
  address public.customer_addresses;
  quote jsonb;
begin
  -- the customer before the request, for the balance and the coupon. two presses wait for each other here.
  select p.* into customer from public.profiles as p where p.id = (select auth.uid()) for update;
  target := private.my_prescription(p_id);
  if target.status = 'accepted' then
    return target.order_id;
  end if;
  perform private.check_quote(target, p_quoted_at);

  select a.* into address from public.customer_addresses as a where a.id = p_address_id and a.customer_id = customer.id;
  if not found then
    raise exception 'address_not_found' using errcode = 'P0001';
  end if;

  -- as in place_order: nothing below the price may refuse, and the last use of a coupon goes to one.
  perform 1 from public.coupons as c
  where c.code = private.coupon_code(p_coupon_code) and private.has_found_coupon(customer.id, p_coupon_code)
  for update;
  quote := private.price_quote(target, address.zone_id, p_coupon_code, p_wallet_cents > 0, true, now());
  if quote ->> 'state' <> 'open' then
    raise exception 'store_closed' using errcode = 'P0001';
  end if;
  if (quote ->> 'cash_due_cents')::bigint is distinct from p_total_cents or (quote ->> 'wallet_cents')::bigint is distinct from p_wallet_cents then
    raise exception 'price_changed' using errcode = 'P0001';
  end if;

  perform private.write_order(target.id, target.number, null, customer, target.store_id, address, quote, null, true, null);
  -- the pharmacy has agreed already, so drivers hear of it at once.
  update public.orders as o set status = 'accepted', prep_minutes = target.prep_minutes, accepted_at = now() where o.id = target.id;
  update public.prescription_requests as r set status = 'accepted', order_id = target.id, closed_at = now() where r.id = target.id;
  return target.id;
end;
$$;

comment on function public.accept_prescription_quote(uuid, timestamptz, uuid, integer, text, integer) is
  'a customer accepts the quote they saw, for the cash that they saw and what they saw come out of their wallet. the order has the id and the number of the request, and is being prepared at once.';

create function public.decline_prescription_quote(p_id uuid, p_quoted_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.prescription_requests := private.my_prescription(p_id);
begin
  if target.status = 'declined' then
    return;
  end if;
  perform private.check_quote(target, p_quoted_at);
  update public.prescription_requests as r set status = 'declined', closed_at = now() where r.id = target.id;
end;
$$;

comment on function public.decline_prescription_quote(uuid, timestamptz) is 'a customer turns down the quote they saw. nothing is paid.';

-- quotes that nobody answers

create function private.expire_prescriptions()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.prescription_requests as r set status = 'expired', closed_at = r.expires_at
  where r.status = 'quoted' and r.expires_at <= now();
$$;

comment on function private.expire_prescriptions() is 'ends quotes whose time is over, so that the lists say so. accepting looks at the time itself.';

select cron.schedule('expire-prescriptions', '*/5 * * * *', 'select private.expire_prescriptions()');

grant execute on function public.request_prescription(uuid, uuid, uuid, text[], text) to authenticated;
grant execute on function public.cancel_prescription(uuid) to authenticated;
grant execute on function public.reject_prescription(uuid, text) to authenticated;
grant execute on function public.quote_prescription(uuid, jsonb, integer, text, timestamptz) to authenticated;
grant execute on function public.price_prescription(uuid, uuid, text, boolean) to authenticated;
grant execute on function public.accept_prescription_quote(uuid, timestamptz, uuid, integer, text, integer) to authenticated;
grant execute on function public.decline_prescription_quote(uuid, timestamptz) to authenticated;

-- a change goes to those who may read the request: the customer, the pharmacy and admins.
alter publication supabase_realtime add table public.prescription_requests;
