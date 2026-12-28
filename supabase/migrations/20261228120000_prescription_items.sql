-- customers order items that need a prescription, with its photo. what a prescription says about somebody is for them, the pharmacy
-- and admins: a driver gets a closed bag.

alter table public.orders add column has_prescription boolean not null default false;
comment on column public.orders.has_prescription is
  'an item of it needed a prescription. its driver may not read the items, and its note is in order_private_notes.';

create table public.order_private_notes (
  order_id uuid primary key references public.orders (id),
  note text not null check (char_length(note) between 1 and 500),
  created_at timestamptz not null default now()
);

comment on table public.order_private_notes is
  'the note of an order with a prescription. not in orders.note: the driver reads that row, and the note may say what somebody has.';

alter table public.order_private_notes enable row level security;
grant select on public.order_private_notes to authenticated;

create policy "customer and pharmacy read the note, admin all"
on public.order_private_notes for select
to authenticated
using (
  exists (
    select 1 from public.orders as o
    where o.id = order_id
      and (o.customer_id = (select auth.uid()) or o.store_id = (select private.my_store_id()))
  )
  or (select private.has_role('admin'))
);

drop policy "read the items of the orders you read" on public.order_items;

-- the subquery follows the policy of orders.
create policy "read the items of the orders you read, but not of a prescription that you deliver"
on public.order_items for select
to authenticated
using (
  exists (
    select 1 from public.orders as o
    where o.id = order_id
      and (not o.has_prescription or o.driver_id is distinct from (select auth.uid()))
  )
);

-- the price

create or replace function private.price_cart(p_store_id uuid, p_items jsonb, p_zone_id bigint, p_at timestamptz)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  max_lines constant integer := 50;
  max_pieces constant integer := 99;
  max_grams constant integer := 50000;
  -- amounts of an order are 4-byte integers.
  max_cents constant bigint := 2000000000;
  shop record;
  fee_cents integer;
  priced_lines jsonb;
  before_cents bigint;
  after_cents bigint;
  order_offer_id uuid;
  order_offer_cents bigint := 0;
  next_offer jsonb;
begin
  select s.min_order_cents, s.is_paused, s.center_id, c.max_order_cents into shop
  from public.stores as s
  join public.centers as c on c.id = s.center_id
  where s.id = p_store_id and s.id in (select private.public_store_ids());
  if not found then
    raise exception 'store_not_available' using errcode = 'P0001';
  end if;

  if p_zone_id is not null then
    select z.delivery_fee_cents into fee_cents
    from public.zones as z
    where z.id = p_zone_id and z.center_id = shop.center_id and z.is_active;
    if not found then
      raise exception 'zone_not_available' using errcode = 'P0001';
    end if;
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'cart_invalid' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'cart_empty' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_items) > max_lines then
    raise exception 'cart_invalid' using errcode = 'P0001';
  end if;

  begin
    with wanted as (
      select i.line, i.product_id, coalesce(i.option_ids, '{}') as option_ids, i.pieces, i.grams
      from rows from (
        jsonb_to_recordset(p_items) as (product_id uuid, option_ids uuid[], pieces integer, grams integer)
      ) with ordinality as i (product_id, option_ids, pieces, grams, line)
    ),
    checked as (
      select
        w.line, w.product_id, w.pieces, w.grams,
        p.name, p.name_en, p.sale_unit, p.price_cents, coalesce(p.requires_prescription, false) as needs_prescription,
        chosen.options, chosen.cents as options_cents,
        best.offer_id, coalesce(best.cents, p.price_cents) as offer_price_cents,
        case
          when p.id is null then 'gone'
          when not p.is_available then 'sold_out'
          when not coalesce(
            case p.sale_unit
              when 'piece' then w.grams is null and w.pieces between 1 and max_pieces
              when 'kg' then w.pieces is null and w.grams between 250 and max_grams and w.grams % 250 = 0
            end, false
          ) then 'quantity'
          -- an option that is not of this item, or that is there twice, is missing from the count.
          when chosen.available <> cardinality(w.option_ids) then 'options'
          when exists (
            select 1
            from public.product_option_groups as g
            where g.product_id = p.id
              and (
                select count(*) from public.product_options as o where o.group_id = g.id and o.id = any (w.option_ids)
              ) not between g.min_select and g.max_select
          ) then 'options'
        end as problem
      from wanted as w
      left join (
        select item.*
        from public.products as item
        join public.store_categories as category on category.id = item.category_id
        where not category.is_hidden
      ) as p on p.id = w.product_id and p.store_id = p_store_id
      cross join lateral (
        select
          coalesce(jsonb_agg(jsonb_build_object(
            'id', o.id, 'group', g.name, 'group_en', g.name_en, 'name', o.name, 'name_en', o.name_en, 'price_cents', o.price_cents
          ) order by g.position, g.id, o.position, o.id), '[]') as options,
          coalesce(sum(o.price_cents), 0)::bigint as cents,
          count(*) filter (where o.is_available) as available
        from public.product_options as o
        join public.product_option_groups as g on g.id = o.group_id
        where g.product_id = p.id and o.id = any (w.option_ids)
      ) as chosen
      left join lateral (
        -- one offer only, and it is on the item: the extras keep their price.
        select f.id as offer_id, price.cents
        from public.offers as f
        cross join lateral (
          select private.discounted_cents(p.price_cents, f.discount_type, f.percent, f.amount_cents) as cents
        ) as price
        where f.store_id = p_store_id
          and (f.target = 'store' or f.product_id = p.id or f.category_id = p.category_id)
          and private.offer_runs(f, p_at)
          and price.cents < p.price_cents
        order by price.cents, f.id
        limit 1
      ) as best on true
    ),
    priced as (
      select
        c.*,
        c.price_cents + c.options_cents as unit_original_cents,
        c.offer_price_cents + c.options_cents as unit_price_cents,
        case when c.problem is null then
          private.line_cents(c.price_cents + c.options_cents, c.pieces, c.grams)
        end as original_cents,
        case when c.problem is null then
          private.line_cents(c.offer_price_cents + c.options_cents, c.pieces, c.grams)
        end as total_cents
      from checked as c
    )
    select
      jsonb_agg(jsonb_build_object(
        'product_id', l.product_id, 'problem', l.problem, 'needs_prescription', l.needs_prescription, 'name', l.name, 'name_en', l.name_en, 'sale_unit', l.sale_unit,
        'pieces', l.pieces, 'grams', l.grams, 'options', l.options, 'offer_id', l.offer_id,
        'unit_original_cents', l.unit_original_cents, 'unit_price_cents', l.unit_price_cents,
        'original_cents', l.original_cents, 'total_cents', l.total_cents
      ) order by l.line),
      coalesce(sum(l.original_cents), 0)::bigint,
      coalesce(sum(l.total_cents), 0)::bigint
    into priced_lines, before_cents, after_cents
    from priced as l;
  exception
    -- items that are no objects, an id that is none, and half a piece.
    when data_exception then
      raise exception 'cart_invalid' using errcode = 'P0001';
  end;

  if after_cents between 1 and max_cents then
    select f.id, after_cents - private.discounted_cents(after_cents::integer, f.discount_type, f.percent, f.amount_cents) as cents
    into order_offer_id, order_offer_cents
    from public.offers as f
    where f.store_id = p_store_id
      and f.target = 'order'
      and f.min_order_cents <= after_cents
      and private.offer_runs(f, p_at)
    order by cents desc, f.id
    limit 1;
    order_offer_cents := coalesce(order_offer_cents, 0);

    -- the nearest one that is worth more than what the cart already gets.
    select jsonb_build_object(
      'missing_cents', f.min_order_cents - after_cents, 'min_order_cents', f.min_order_cents,
      'percent', f.percent, 'amount_cents', f.amount_cents
    )
    into next_offer
    from public.offers as f
    where f.store_id = p_store_id
      and f.target = 'order'
      and f.min_order_cents > after_cents
      and private.offer_runs(f, p_at)
      and f.min_order_cents - private.discounted_cents(f.min_order_cents, f.discount_type, f.percent, f.amount_cents)
        > order_offer_cents
    order by f.min_order_cents, f.id
    limit 1;
  end if;

  return jsonb_build_object(
    'state', case
      when shop.is_paused then 'paused'
      when private.store_is_open(p_store_id, p_at) then 'open'
      else 'closed'
    end,
    'lines', priced_lines,
    'items_original_cents', before_cents,
    'items_discount_cents', before_cents - after_cents,
    'order_offer_id', order_offer_id,
    'offer_discount_cents', order_offer_cents,
    'items_total_cents', after_cents - order_offer_cents,
    'delivery_fee_cents', fee_cents,
    'total_cents', after_cents - order_offer_cents + coalesce(fee_cents, 0),
    'min_order_cents', shop.min_order_cents,
    'max_order_cents', shop.max_order_cents,
    -- before the offer on the order, or adding an item could push the cart below the minimum.
    'is_below_min', after_cents < shop.min_order_cents,
    'is_over_max', after_cents - order_offer_cents > shop.max_order_cents or before_cents > max_cents,
    'next_offer', next_offer
  );
end;
$$;

comment on function private.price_cart(uuid, jsonb, bigint, timestamptz) is
  'the only place that prices a cart: [{"product_id", "option_ids", "pieces" or "grams"}]. a line that cannot be ordered has a problem (gone, sold_out, quantity, options) and is in no sum. needs_prescription says that place_order will ask for a photo. prices never come from the client.';

-- the order

drop function public.place_order(uuid, uuid, jsonb, uuid, text, integer, text, integer);

create function public.place_order(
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

  -- a coupon that gives nothing is not used up.
  if (quote -> 'coupon' ->> 'discount_cents')::integer > 0 then
    select c.id into used_coupon_id from public.coupons as c where c.code = quote -> 'coupon' ->> 'code';
  end if;

  begin
    insert into public.orders (
      customer_id, request_id, store_id, center_id, zone_id, customer_name, store_name, store_name_en, store_phone, store_address,
      zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_discount_cents, offer_id, offer_discount_cents,
      items_total_cents, delivery_fee_cents, delivery_minutes, note, has_prescription
    )
    select
      customer.id, p_request_id, s.id, s.center_id, z.id, customer.full_name, s.name, s.name_en, s.phone, s.address,
      z.name_ar, z.name_en, sec.is_returnable, (quote ->> 'items_original_cents')::integer, (quote ->> 'items_discount_cents')::integer,
      (quote ->> 'order_offer_id')::uuid, (quote ->> 'offer_discount_cents')::integer,
      (quote ->> 'items_total_cents')::integer, (quote ->> 'delivery_fee_cents')::integer, z.delivery_minutes,
      case when not needs_photo then clean_note end, needs_photo
    from public.stores as s
    join public.sections as sec on sec.id = s.section_id
    join public.zones as z on z.id = address.zone_id
    where s.id = p_store_id
    returning id into new_id;

    if needs_photo and clean_note is not null then
      insert into public.order_private_notes (order_id, note) values (new_id, clean_note);
    end if;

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
      line_total_cents, prescription_path, position
    )
    select
      new_id, l.product_id, l.name, l.name_en, l.sale_unit, l.pieces, l.grams, l.unit_original_cents, l.unit_price_cents, l.options, l.offer_id,
      l.total_cents, case when l.needs_prescription then photo_path end, l.position
    from rows from (
      jsonb_to_recordset(quote -> 'lines') as (
        product_id uuid, name text, name_en text, sale_unit public.sale_unit, pieces integer, grams integer, unit_original_cents integer,
        unit_price_cents integer, options jsonb, offer_id uuid, total_cents integer, needs_prescription boolean
      )
    ) with ordinality as l (
      product_id, name, name_en, sale_unit, pieces, grams, unit_original_cents, unit_price_cents, options, offer_id, total_cents, needs_prescription,
      position
    );
  exception
    -- the merchant deleted an item or an offer since the price was worked out.
    when foreign_key_violation then
      raise exception 'cart_changed' using errcode = 'P0001';
  end;

  return new_id;
end;
$$;

comment on function public.place_order(uuid, uuid, jsonb, uuid, text, integer, text, integer, text) is
  'a customer orders a cart: the items as in quote_order, one of their addresses, the cash that they saw, what they saw come out of their wallet (nothing if they did not turn it on), and the photo of their prescription if an item needs one. prices come from private.price_order only. sending the same request id again returns the same order.';

grant execute on function public.place_order(uuid, uuid, jsonb, uuid, text, integer, text, integer, text) to authenticated;
