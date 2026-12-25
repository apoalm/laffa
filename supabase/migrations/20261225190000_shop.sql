-- what customers find in a town, and what a cart costs. the price is worked out in one place, for a cart and for an order.

-- a store shows when it has something to sell

create or replace function private.public_store_ids()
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
    and sec.is_active
    and exists (
      select 1
      from public.products as item
      join public.store_categories as category on category.id = item.category_id
      where item.store_id = s.id and item.is_available and not category.is_hidden
    );
$$;

alter policy "anyone reads products of public stores" on public.products
using (
  store_id in (select private.public_store_ids())
  and exists (select 1 from public.store_categories as c where c.id = category_id and not c.is_hidden)
);

-- the rows of the other tables follow their item or category, which the policies above hide from customers.

alter policy "anyone reads option groups of public stores" on public.product_option_groups
using (
  store_id in (select private.public_store_ids())
  and exists (select 1 from public.products as p where p.id = product_id)
);

alter policy "anyone reads options of public stores" on public.product_options
using (
  store_id in (select private.public_store_ids())
  and exists (select 1 from public.product_option_groups as g where g.id = group_id)
);

alter policy "anyone reads running offers of public stores" on public.offers
using (
  is_active
  and stopped_at is null
  and now() >= starts_at
  and now() < ends_at
  and store_id in (select private.public_store_ids())
  and (product_id is null or exists (select 1 from public.products as p where p.id = product_id))
  and (category_id is null or exists (select 1 from public.store_categories as c where c.id = category_id))
);

create function public.search_products(p_center_id bigint, p_query text)
returns setof public.products
language sql
stable
security definer
set search_path = ''
as $$
  with wanted as (
    select private.normalize_search(private.trim_whitespace(p_query)) as words
  )
  select p.*
  from wanted
  -- what somebody types is text, never a pattern.
  join public.products as p
    on p.search_text like '%' || replace(replace(replace(wanted.words, '\', '\\'), '%', '\%'), '_', '\_') || '%'
  join public.stores as s on s.id = p.store_id
  join public.store_categories as c on c.id = p.category_id
  where char_length(wanted.words) between 2 and 60
    and s.center_id = p_center_id
    and s.id in (select private.public_store_ids())
    and not c.is_hidden
  order by p.is_available desc, extensions.similarity(p.search_text, wanted.words) desc, p.name, p.id
  limit 40;
$$;

comment on function public.search_products(bigint, text) is
  'items of the public stores of a center, by name in either language. a definer, because like cannot use its index under rls: it filters by private.public_store_ids() itself.';

-- the clock. packages/shared does the same in storeStatus and offerRunsAt, and both have the same tests.

create function private.store_is_open(p_store_id uuid, p_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.stores as s
    join public.store_hours as h on h.store_id = s.id
    cross join (
      select
        extract(dow from p_at at time zone 'Africa/Cairo')::integer as weekday,
        (p_at at time zone 'Africa/Cairo')::time as time_of_day
    ) as clock
    where s.id = p_store_id
      and not s.is_paused
      and case
        -- closing at or before the opening time means the next day.
        when h.closes_at <= h.opens_at then
          (h.weekday = clock.weekday and clock.time_of_day >= h.opens_at)
          or (h.weekday = (clock.weekday + 6) % 7 and clock.time_of_day < h.closes_at)
        else h.weekday = clock.weekday and clock.time_of_day >= h.opens_at and clock.time_of_day < h.closes_at
      end
  );
$$;

create function private.offer_runs(p_offer public.offers, p_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select
    p_offer.is_active
    and p_offer.stopped_at is null
    and p_at >= p_offer.starts_at
    and p_at < p_offer.ends_at
    and case
      when p_offer.daily_from is null then clock.is_on_today
      when p_offer.daily_from < p_offer.daily_to then
        clock.is_on_today and clock.time_of_day >= p_offer.daily_from and clock.time_of_day < p_offer.daily_to
      -- hours that pass midnight belong to the day on which they start.
      else (clock.is_on_today and clock.time_of_day >= p_offer.daily_from)
        or (clock.was_on_yesterday and clock.time_of_day < p_offer.daily_to)
    end
  from (
    select
      cairo::time as time_of_day,
      p_offer.weekdays is null or extract(dow from cairo)::smallint = any (p_offer.weekdays) as is_on_today,
      p_offer.weekdays is null
        or extract(dow from cairo - interval '1 day')::smallint = any (p_offer.weekdays) as was_on_yesterday
    from (select p_at at time zone 'Africa/Cairo') as here (cairo)
  ) as clock;
$$;

-- the price

create function private.line_cents(p_unit_cents bigint, p_pieces integer, p_grams integer)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case
    when p_grams is null then p_unit_cents * p_pieces
    -- customers pay cash, so a weight ends on a quarter of a pound.
    else greatest(round(p_unit_cents::numeric * p_grams / 1000 / 25) * 25, 25)::bigint
  end;
$$;

comment on function private.line_cents(bigint, integer, integer) is
  'what a line of a cart costs. the price of a unit is for one piece or one kilo. the app shows the same with lineCents in packages/shared.';

create function private.price_cart(p_store_id uuid, p_items jsonb, p_zone_id bigint, p_at timestamptz)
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
        p.name, p.name_en, p.sale_unit, p.price_cents,
        chosen.options, chosen.cents as options_cents,
        best.offer_id, coalesce(best.cents, p.price_cents) as offer_price_cents,
        case
          when p.id is null then 'gone'
          when not p.is_available then 'sold_out'
          when p.requires_prescription then 'prescription'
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
        'product_id', l.product_id, 'problem', l.problem, 'name', l.name, 'name_en', l.name_en, 'sale_unit', l.sale_unit,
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
  'the only place that prices a cart: [{"product_id", "option_ids", "pieces" or "grams"}]. a line that cannot be ordered has a problem (gone, sold_out, prescription, quantity, options) and is in no sum. prices never come from the client.';

create function public.quote_cart(p_store_id uuid, p_items jsonb, p_zone_id bigint default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.price_cart(p_store_id, p_items, p_zone_id, now());
$$;

comment on function public.quote_cart(uuid, jsonb, bigint) is
  'what a cart costs now, for guests too. it only reads, and shows nothing but the menus of public stores.';

grant execute on function public.quote_cart(uuid, jsonb, bigint) to anon, authenticated;
grant execute on function public.search_products(bigint, text) to anon, authenticated;
