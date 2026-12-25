-- a customer places an order, and cancels it before the store accepts.

alter table public.orders add column request_id uuid;
create unique index orders_customer_id_request_id_idx on public.orders (customer_id, request_id) where request_id is not null;

comment on column public.orders.request_id is
  'the name that the app gave to the order. sending it again finds the order in the place of making another one.';
comment on column public.order_items.options is
  'chosen options: [{"id": uuid, "group": text, "group_en": text or null, "name": text, "name_en": text or null, "price_cents": integer}]. orders of the first tests have no id.';

create function public.place_order(
  p_request_id uuid,
  p_store_id uuid,
  p_items jsonb,
  p_address_id uuid,
  p_note text,
  p_total_cents integer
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

  -- it refuses a store that is not public, and an area that is closed or of another town.
  quote := private.price_cart(p_store_id, p_items, address.zone_id, now());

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
  -- the customer pays what they saw, or is asked again.
  if (quote ->> 'total_cents')::bigint is distinct from p_total_cents then
    raise exception 'price_changed' using errcode = 'P0001';
  end if;
  if char_length(clean_note) > 500 then
    raise exception 'text_too_long' using errcode = 'P0001';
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

    insert into public.order_payments (order_id, gross_cents, cash_due_cents) values (new_id, p_total_cents, p_total_cents);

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

comment on function public.place_order(uuid, uuid, jsonb, uuid, text, integer) is
  'a customer orders a cart: the items as in quote_cart, one of their addresses, and the total that they saw. prices come from private.price_cart only. sending the same request id again returns the same order.';

create function public.cancel_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.orders;
begin
  if not (select private.has_role('customer')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- a store that accepts at the same moment waits for this one, or this one for the store.
  select o.* into target from public.orders as o where o.id = p_order_id and o.customer_id = (select auth.uid()) for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  if target.status = 'cancelled' then
    return;
  end if;
  if target.status <> 'pending' then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;

  update public.orders as o set status = 'cancelled' where o.id = target.id;
end;
$$;

comment on function public.cancel_order(uuid) is
  'a customer cancels an order that the store did not accept yet. giving back the coupon and the wallet comes with the settlements.';

grant execute on function public.place_order(uuid, uuid, jsonb, uuid, text, integer) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
