-- a customer pays with a coupon and with the balance of their wallet. laffa pays the driver what they take off: private.settle_order.

-- the codes that customers typed: the wrong ones of the last hour, so that nobody guesses, and the right ones of the last day.
create table private.coupon_tries (
  customer_id uuid not null references public.profiles (id) on delete cascade,
  code text not null,
  -- there is such a coupon, whether or not this customer may use it.
  is_found boolean not null,
  tried_at timestamptz not null,
  primary key (customer_id, code)
);
alter table private.coupon_tries enable row level security;

create function private.coupon_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(upper(private.trim_whitespace(p_code)), '');
$$;

comment on function private.coupon_code(text) is 'a code as coupons have it, whatever way somebody typed it. null if there is none.';

create function private.coupon_cents(p_coupon public.coupons, p_items_cents bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select least(
    case p_coupon.discount_type
      -- customers pay cash, so a percent ends on a quarter of a pound.
      when 'percent' then round(p_items_cents * p_coupon.percent / 2500.0)::bigint * 25
      else p_coupon.amount_cents
    end,
    p_coupon.max_discount_cents,
    p_items_cents
  );
$$;

comment on function private.coupon_cents(public.coupons, bigint) is
  'what a coupon takes off the items, after the offers of the store. the delivery is not a part of it.';

create function private.has_found_coupon(p_customer_id uuid, p_code text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from private.coupon_tries as t where t.customer_id = p_customer_id and t.code = private.coupon_code(p_code) and t.is_found
  );
$$;

comment on function private.has_found_coupon(uuid, text) is 'whether quote_order told this customer about the coupon.';

create function private.check_coupon(
  p_code text,
  p_customer_id uuid,
  p_store_id uuid,
  p_items_cents bigint,
  p_is_order boolean,
  p_at timestamptz
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  max_tries constant integer := 10;
  clean_code constant text := private.coupon_code(p_code);
  coupon public.coupons;
  problem text;
begin
  if clean_code is null then
    return null;
  end if;

  -- many guesses at once wait for each other. place_order has the lock already.
  perform 1 from public.profiles as p where p.id = p_customer_id for no key update;
  delete from private.coupon_tries as t
  where t.customer_id = p_customer_id and t.tried_at <= p_at - case when t.is_found then interval '1 day' else interval '1 hour' end;

  if (select count(*) from private.coupon_tries as t where t.customer_id = p_customer_id and not t.is_found) >= max_tries then
    problem := 'too_many';
  elsif p_is_order and not private.has_found_coupon(p_customer_id, clean_code) then
    -- an order that is refused undoes the guess, and its price would tell what the code is worth. the cart asks quote_order first.
    problem := 'not_found';
  else
    select c.* into coupon from public.coupons as c where c.code = clean_code and c.is_active and c.starts_at <= p_at;
    if not found then
      problem := 'not_found';
    end if;
    -- something that cannot be a code is no guess. a cart that asks for the same wrong one again does not make the hour longer.
    if clean_code ~ '^[A-Z0-9]{3,20}$' then
      insert into private.coupon_tries as t (customer_id, code, is_found, tried_at)
      values (p_customer_id, clean_code, problem is null, p_at)
      on conflict (customer_id, code) do update set is_found = excluded.is_found, tried_at = excluded.tried_at
      where t.is_found or excluded.is_found;
    end if;

    if problem is not null then
      null;
    elsif coupon.ends_at <= p_at then
      problem := 'ended';
    elsif (
      select count(*) from public.coupon_redemptions as r where r.coupon_id = coupon.id and r.released_at is null
    ) >= coupon.max_uses then
      problem := 'used_up';
    elsif not exists (
      select 1 from public.stores as s
      where s.id = p_store_id
        and (coupon.center_id is null or s.center_id = coupon.center_id)
        and (coupon.section_id is null or s.section_id = coupon.section_id)
    ) then
      problem := 'place';
    elsif (
      select count(*) from public.coupon_redemptions as r
      where r.coupon_id = coupon.id and r.customer_id = p_customer_id and r.released_at is null
    ) >= coupon.max_uses_per_customer then
      problem := 'used';
    elsif coupon.first_order_only and exists (
      select 1 from public.orders as o where o.customer_id = p_customer_id and o.status not in ('cancelled', 'rejected')
    ) then
      problem := 'first_only';
    elsif p_items_cents < coupon.min_order_cents then
      problem := 'min';
    end if;
  end if;

  return jsonb_build_object(
    'code', clean_code,
    'problem', problem,
    'discount_cents', case when problem is null then private.coupon_cents(coupon, p_items_cents) else 0 end,
    'min_order_cents', coalesce(coupon.min_order_cents, 0),
    'missing_cents', case when problem = 'min' then coupon.min_order_cents - p_items_cents else 0 end
  );
end;
$$;

comment on function private.check_coupon(text, uuid, uuid, bigint, boolean, timestamptz) is
  'the only place that says if a customer may use a coupon: too_many, not_found, ended, used_up, place, used, first_only, min, or null. it writes down the codes. an order may only use one that quote_order found for the same customer.';

create function private.price_order(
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
language plpgsql
set search_path = ''
as $$
declare
  cart constant jsonb := private.price_cart(p_store_id, p_items, p_zone_id, p_at);
  coupon constant jsonb := private.check_coupon(p_code, p_customer_id, p_store_id, (cart ->> 'items_total_cents')::bigint, p_is_order, p_at);
  balance_cents constant bigint := private.wallet_balance(p_customer_id);
  left_cents constant bigint := (cart ->> 'total_cents')::bigint - coalesce((coupon ->> 'discount_cents')::bigint, 0);
  wallet_cents constant bigint := case when p_use_wallet then greatest(least(balance_cents, left_cents), 0) else 0 end;
begin
  return cart || jsonb_build_object(
    'coupon', coupon,
    'wallet_balance_cents', balance_cents,
    'wallet_cents', wallet_cents,
    'cash_due_cents', left_cents - wallet_cents
  );
end;
$$;

comment on function private.price_order(uuid, uuid, jsonb, bigint, text, boolean, boolean, timestamptz) is
  'private.price_cart, and what laffa takes off it: first the coupon, then the wallet. a coupon with a problem takes nothing off.';

create function public.quote_order(
  p_store_id uuid,
  p_items jsonb,
  p_zone_id bigint default null,
  p_coupon_code text default null,
  p_use_wallet boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.has_role('customer')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return private.price_order((select auth.uid()), p_store_id, p_items, p_zone_id, p_coupon_code, p_use_wallet, false, now());
end;
$$;

comment on function public.quote_order(uuid, jsonb, bigint, text, boolean) is
  'quote_cart for a customer, with their coupon and their balance. place_order wants to hear its cash_due_cents and its wallet_cents.';

drop function public.place_order(uuid, uuid, jsonb, uuid, text, integer);

create function public.place_order(
  p_request_id uuid,
  p_store_id uuid,
  p_items jsonb,
  p_address_id uuid,
  p_note text,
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
  max_pending constant integer := 3;
  clean_note constant text := nullif(private.trim_whitespace(p_note), '');
  customer public.profiles;
  address public.customer_addresses;
  quote jsonb;
  used_coupon_id bigint;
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

  -- a coupon that gives nothing is not used up.
  if (quote -> 'coupon' ->> 'discount_cents')::integer > 0 then
    select c.id into used_coupon_id from public.coupons as c where c.code = quote -> 'coupon' ->> 'code';
  end if;

  begin
    insert into public.orders (
      customer_id, request_id, store_id, center_id, zone_id, customer_name, store_name, store_name_en, store_phone, store_address,
      zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_discount_cents, offer_id, offer_discount_cents,
      items_total_cents, delivery_fee_cents, delivery_minutes, note
    )
    select
      customer.id, p_request_id, s.id, s.center_id, z.id, customer.full_name, s.name, s.name_en, s.phone, s.address,
      z.name_ar, z.name_en, sec.is_returnable, (quote ->> 'items_original_cents')::integer, (quote ->> 'items_discount_cents')::integer,
      (quote ->> 'order_offer_id')::uuid, (quote ->> 'offer_discount_cents')::integer,
      (quote ->> 'items_total_cents')::integer, (quote ->> 'delivery_fee_cents')::integer, z.delivery_minutes, clean_note
    from public.stores as s
    join public.sections as sec on sec.id = s.section_id
    join public.zones as z on z.id = address.zone_id
    where s.id = p_store_id
    returning id into new_id;

    insert into public.order_payments (order_id, gross_cents, coupon_id, coupon_discount_cents, wallet_cents, cash_due_cents)
    values (
      new_id, (quote ->> 'total_cents')::integer, used_coupon_id, coalesce((quote -> 'coupon' ->> 'discount_cents')::integer, 0),
      p_wallet_cents, p_total_cents
    );
    if used_coupon_id is not null then
      insert into public.coupon_redemptions (coupon_id, customer_id, order_id) values (used_coupon_id, customer.id, new_id);
    end if;
    if p_wallet_cents > 0 then
      insert into public.wallet_entries (profile_id, type, amount_cents, order_id) values (customer.id, 'order_payment', -p_wallet_cents, new_id);
    end if;

    insert into public.order_contacts (order_id, phone, address_label, street, landmark, floor, latitude, longitude)
    values (
      new_id, address.phone, address.label, address.street, address.landmark, address.floor, address.latitude, address.longitude
    );

    insert into public.order_items (
      order_id, product_id, name, name_en, sale_unit, pieces, grams, unit_original_cents, unit_price_cents, options, offer_id,
      line_total_cents, position
    )
    select
      new_id, l.product_id, l.name, l.name_en, l.sale_unit, l.pieces, l.grams, l.unit_original_cents, l.unit_price_cents, l.options, l.offer_id,
      l.total_cents, l.position
    from rows from (
      jsonb_to_recordset(quote -> 'lines') as (
        product_id uuid, name text, name_en text, sale_unit public.sale_unit, pieces integer, grams integer, unit_original_cents integer,
        unit_price_cents integer, options jsonb, offer_id uuid, total_cents integer
      )
    ) with ordinality as l (
      product_id, name, name_en, sale_unit, pieces, grams, unit_original_cents, unit_price_cents, options, offer_id, total_cents, position
    );
  exception
    -- the merchant deleted an item or an offer since the price was worked out.
    when foreign_key_violation then
      raise exception 'cart_changed' using errcode = 'P0001';
  end;

  return new_id;
end;
$$;

comment on function public.place_order(uuid, uuid, jsonb, uuid, text, integer, text, integer) is
  'a customer orders a cart: the items as in quote_order, one of their addresses, the cash that they saw, and what they saw come out of their wallet: nothing if they did not turn it on. prices come from private.price_order only. sending the same request id again returns the same order.';

-- for admins

create function public.coupon_stats()
returns table (coupon_id bigint, uses integer, cost_cents bigint, sales_cents bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return query
    select
      r.coupon_id,
      count(*)::integer,
      coalesce(sum(p.coupon_discount_cents) filter (where o.status = 'delivered'), 0)::bigint,
      coalesce(sum(o.items_total_cents) filter (where o.status = 'delivered'), 0)::bigint
    from public.coupon_redemptions as r
    join public.orders as o on o.id = r.order_id
    join public.order_payments as p on p.order_id = r.order_id
    where r.released_at is null
    group by r.coupon_id;
end;
$$;

comment on function public.coupon_stats() is
  'coupons that somebody used. laffa pays for an order when it is delivered, so only those have a cost and sales.';

create function private.guard_coupon()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.coupon_redemptions as r where r.coupon_id = old.id) then
    raise exception 'coupon_used' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger guard_code before update of code on public.coupons
for each row when (new.code is distinct from old.code) execute function private.guard_coupon();

grant execute on function public.quote_order(uuid, jsonb, bigint, text, boolean) to authenticated;
grant execute on function public.place_order(uuid, uuid, jsonb, uuid, text, integer, text, integer) to authenticated;
grant execute on function public.coupon_stats() to authenticated;
