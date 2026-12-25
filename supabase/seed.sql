-- WARNING: data for trying things out, on laffa-dev and in CI only. never run it on laffa-prod.
-- it runs with `supabase db push --include-seed`, and may run again without repeating anything.

-- example zones from the design of the cart. the real ones are added from the admin dashboard.
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, position)
select c.id, z.name_ar, z.name_en, z.fee, z.position
from public.centers as c
cross join (values
  ('الحمراء', 'El Hamra', 1500, 1),
  ('حي الجمهورية', 'El Gomhoreya', 1500, 2),
  ('الشرقية', 'El Sharqeya', 1500, 3),
  ('المحطة', 'El Mahatta', 2000, 4),
  ('الغربية', 'El Gharbeya', 2000, 5),
  ('نزلة الشيخ', 'Nazlet El Sheikh', 2500, 6)
) as z (name_ar, name_en, fee, position)
where c.slug = 'el-qusiya'
  and not exists (
    select 1 from public.zones as existing
    where existing.center_id = c.id and existing.name_en = z.name_en
  );

-- orders for trying out the dashboard of a merchant before customers can order. `pnpm order:test` calls these.
-- they are here and not in a migration, so they never exist on laffa-prod.

create or replace function public.create_test_order(p_merchant_phone text, p_customer_phone text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  store public.stores;
  customer public.profiles;
  zone public.zones;
  new_order public.orders;
  items jsonb;
  total integer;
begin
  select s.* into store
  from public.stores as s join public.profiles as p on p.id = s.merchant_id
  where p.phone = p_merchant_phone;
  if not found then
    raise exception 'store_not_found' using errcode = 'P0001';
  end if;
  select p.* into customer from public.profiles as p where p.phone = p_customer_phone and p.full_name is not null;
  if not found then
    raise exception 'customer_not_found' using errcode = 'P0001';
  end if;
  select z.* into zone from public.zones as z where z.center_id = store.center_id and z.is_active order by random() limit 1;

  -- up to three items, each with the first option of every group that needs one.
  select jsonb_agg(to_jsonb(chosen_items)) into items
  from (
    select
      p.id, p.name, p.name_en, p.sale_unit,
      case when p.sale_unit = 'piece' then 1 + floor(random() * 3)::integer end as pieces,
      case when p.sale_unit = 'kg' then 250 * (1 + floor(random() * 6)::integer) end as grams,
      p.price_cents + coalesce(chosen.price_cents, 0) as unit_cents,
      coalesce(chosen.options, '[]') as options
    from public.products as p
    left join lateral (
      select
        sum(o.price_cents)::integer as price_cents,
        jsonb_agg(jsonb_build_object(
          'group', g.name, 'group_en', g.name_en, 'name', o.name, 'name_en', o.name_en, 'price_cents', o.price_cents
        ) order by g.position) as options
      from public.product_option_groups as g
      cross join lateral (
        select first.* from public.product_options as first
        where first.group_id = g.id and first.is_available order by first.position limit 1
      ) as o
      where g.product_id = p.id and g.min_select > 0
    ) as chosen on true
    where p.store_id = store.id and p.is_available and not p.requires_prescription
    order by random()
    limit 3
  ) as chosen_items;

  select sum(case when i.sale_unit = 'piece' then i.unit_cents * i.pieces else i.unit_cents * i.grams / 1000 end) into total
  from jsonb_to_recordset(items) as i (sale_unit public.sale_unit, pieces integer, grams integer, unit_cents integer);
  if total is null then
    raise exception 'store_has_no_items' using errcode = 'P0001';
  end if;

  insert into public.orders (
    customer_id, store_id, center_id, zone_id, customer_name, store_name, store_name_en, store_phone, store_address,
    zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents, delivery_minutes, note
  )
  select
    customer.id, store.id, store.center_id, zone.id, customer.full_name, store.name, store.name_en, store.phone, store.address,
    zone.name_ar, zone.name_en, sec.is_returnable, total, total, zone.delivery_fee_cents, zone.delivery_minutes, 'أوردر تجربة'
  from public.sections as sec where sec.id = store.section_id
  returning * into new_order;
  insert into public.order_payments (order_id, gross_cents, cash_due_cents)
  values (new_order.id, total + zone.delivery_fee_cents, total + zone.delivery_fee_cents);
  insert into public.order_contacts (order_id, phone, address_label, street)
  values (new_order.id, customer.phone, 'البيت', 'شارع التجربة');
  insert into public.order_items (
    order_id, product_id, name, name_en, sale_unit, pieces, grams, unit_original_cents, unit_price_cents, options, line_total_cents, position
  )
  select
    new_order.id, i.id, i.name, i.name_en, i.sale_unit, i.pieces, i.grams, i.unit_cents, i.unit_cents, i.options,
    case when i.sale_unit = 'piece' then i.unit_cents * i.pieces else i.unit_cents * i.grams / 1000 end,
    row_number() over ()
  from jsonb_to_recordset(items) as i (
    id uuid, name text, name_en text, sale_unit public.sale_unit, pieces integer, grams integer, unit_cents integer, options jsonb
  );
  return new_order.number;
end;
$$;

-- what a driver, the customer or an admin will do. one step at a time, as in real life.
create or replace function public.move_test_order(p_number bigint, p_status public.order_status, p_driver_phone text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  driver public.profiles;
begin
  if p_driver_phone is not null then
    select p.* into driver from public.profiles as p where p.phone = p_driver_phone and p.role = 'driver';
    if not found then
      raise exception 'driver_not_found' using errcode = 'P0001';
    end if;
  end if;

  update public.orders as o
  set
    status = p_status,
    prep_minutes = coalesce(o.prep_minutes, case when p_status = 'accepted' then 15 end),
    -- back to accepted: an admin gave the order back to the list.
    driver_id = case when p_status <> 'accepted' then coalesce(driver.id, o.driver_id) end,
    driver_name = case when p_status <> 'accepted' then coalesce(driver.full_name, o.driver_name) end,
    driver_phone = case when p_status <> 'accepted' then coalesce(driver.phone, o.driver_phone) end,
    delivered_at = case when p_status = 'delivered' then now() end,
    failure = case when p_status = 'failed' then 'absent'::public.delivery_failure end
  where o.number = p_number;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;
end;
$$;

revoke execute on function public.create_test_order(text, text) from public, anon, authenticated;
revoke execute on function public.move_test_order(bigint, public.order_status, text) from public, anon, authenticated;
grant execute on function public.create_test_order(text, text) to service_role;
grant execute on function public.move_test_order(bigint, public.order_status, text) to service_role;
