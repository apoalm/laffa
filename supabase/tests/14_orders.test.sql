begin;
create extension if not exists pgtap with schema extensions;
select plan(46);

-- 1 and 2 are customers, 3 and 4 own stores 3 and 4, 5 and 6 are drivers, 7 an admin.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 7) as n;
update public.profiles as p
set full_name = 'Test', status = 'active', role = t.role::public.app_role
from (values
  (1, 'customer'), (2, 'customer'), (3, 'merchant'), (4, 'merchant'), (5, 'driver'), (6, 'driver'), (7, 'admin')
) as t (n, role)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'الحمراء', 'test-' || slug, 1500 from public.centers where slug in ('el-qusiya', 'manfalut');
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', n)::uuid, format('00000000-0000-4000-8000-00000000000%s', n)::uuid,
  s.id, z.center_id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
from generate_series(3, 4) as n, public.sections as s, public.zones as z
where s.slug = 'restaurants' and z.name_en = 'test-el-qusiya';
insert into public.store_categories (id, store_id, name) values
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-9000-000000000003', 'فئة');
insert into public.products (id, store_id, category_id, name, price_cents) values
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-9000-000000000003',
   '00000000-0000-4000-a000-000000000003', 'كفتة', 10000);

-- an order of customer 1 from store 3, as place_order will write it.
create function pg_temp.add_order(n integer) returns uuid language plpgsql as $$
declare
  new_id constant uuid := format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid;
begin
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
    zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_discount_cents, offer_discount_cents,
    items_total_cents, delivery_fee_cents
  )
  select new_id, '00000000-0000-4000-8000-000000000001', s.id, s.center_id, s.zone_id, 'منى علي', s.name, s.phone, s.address,
    z.name_ar, z.name_en, false, 25000, 3000, 2000, 20000, 1500
  from public.stores as s join public.zones as z on z.id = s.zone_id
  where s.id = '00000000-0000-4000-9000-000000000003';
  insert into public.order_payments (order_id, gross_cents, coupon_discount_cents, wallet_cents, cash_due_cents)
  values (new_id, 21500, 0, 3000, 18500);
  insert into public.order_contacts (order_id, phone, address_label, street)
  values (new_id, '+201000000001', 'البيت', 'شارع الجيش');
  insert into public.order_items (
    order_id, product_id, name, sale_unit, pieces, unit_original_cents, unit_price_cents, line_total_cents
  ) values (new_id, '00000000-0000-4000-b000-000000000003', 'كفتة', 'piece', 2, 12500, 11000, 22000);
  return new_id;
end;
$$;

create function pg_temp.move_order(order_id uuid, target text) returns void language sql as $$
  update public.orders set
    status = target::public.order_status,
    status_reason = target || ' reason',
    prep_minutes = 20,
    driver_id = case
      when target in ('pending', 'accepted', 'rejected') then null
      when target = 'cancelled' then driver_id
      else '00000000-0000-4000-8000-000000000005'::uuid
    end,
    failure = case when target = 'failed' then 'no_answer'::public.delivery_failure end,
    delivered_at = case when target = 'delivered' then now() end
  where id = order_id;
$$;

-- transitions

create temp table paths (status text primary key, steps text[]);
insert into paths values
  ('pending', '{}'), ('accepted', '{accepted}'), ('driver_assigned', '{accepted,driver_assigned}'),
  ('picked_up', '{accepted,driver_assigned,picked_up}'), ('delivered', '{accepted,driver_assigned,picked_up,delivered}'),
  ('failed', '{accepted,driver_assigned,picked_up,failed}'), ('rejected', '{rejected}'), ('cancelled', '{cancelled}');

create function pg_temp.try_transition(origin text, target text) returns text language plpgsql as $$
declare
  order_id uuid;
  step text;
begin
  order_id := pg_temp.add_order(900);
  foreach step in array (select p.steps from paths as p where p.status = origin) loop
    perform pg_temp.move_order(order_id, step);
  end loop;
  begin
    perform pg_temp.move_order(order_id, target);
  exception when sqlstate 'P0001' then
    raise exception using errcode = 'TS001', message = sqlerrm;
  end;
  raise exception using errcode = 'TS001', message = 'moved';
exception when sqlstate 'TS001' then
  return sqlerrm;
end;
$$;
create temp table transitions as
select a.status as origin, b.status as target, pg_temp.try_transition(a.status, b.status) as result
from paths as a join paths as b on b.status <> a.status;

select results_eq(
  $$select origin || ' > ' || target from transitions where result = 'moved' order by 1$$,
  array[
    'accepted > cancelled', 'accepted > driver_assigned',
    'driver_assigned > accepted', 'driver_assigned > cancelled', 'driver_assigned > picked_up',
    'pending > accepted', 'pending > cancelled', 'pending > rejected',
    'picked_up > delivered', 'picked_up > failed'
  ], 'an order moves only along these ten steps'
);
select results_eq(
  $$select result, count(*) from transitions where result <> 'moved' group by result$$,
  $$values ('invalid_status_transition', 46::bigint)$$, 'every other step is refused'
);

-- rules

select pg_temp.add_order(1);
select throws_ok(
  $$update public.orders set items_total_cents = 19999 where id = '00000000-0000-4000-c000-000000000001'$$,
  '23514', null, 'the total is the items minus their discounts'
);
select throws_ok(
  $$update public.order_payments set cash_due_cents = 0 where order_id = '00000000-0000-4000-c000-000000000001'$$,
  '23514', null, 'the cash is the gross minus coupon and wallet'
);
select throws_ok(
  $$update public.orders set driver_id = '00000000-0000-4000-8000-000000000005' where id = '00000000-0000-4000-c000-000000000001'$$,
  '23514', null, 'a pending order has no driver'
);
select throws_ok(
  $$update public.orders set status = 'accepted' where id = '00000000-0000-4000-c000-000000000001'$$,
  '23514', null, 'an accepted order has a preparation time'
);
select throws_ok(
  $$update public.orders set failure = 'absent' where id = '00000000-0000-4000-c000-000000000001'$$,
  '23514', null, 'only a failed order has a reason of failure'
);
select throws_ok(
  $$insert into public.order_items (order_id, name, sale_unit, grams, unit_original_cents, unit_price_cents, line_total_cents)
    values ('00000000-0000-4000-c000-000000000001', 'طماطم', 'kg', 300, 2000, 2000, 600)$$,
  '23514', null, 'weight goes in quarters of a kilo'
);
select throws_ok(
  $$insert into public.order_items (order_id, name, sale_unit, unit_original_cents, unit_price_cents, line_total_cents)
    values ('00000000-0000-4000-c000-000000000001', 'طماطم', 'kg', 2000, 2000, 600)$$,
  '23514', null, 'a weighed item has a weight'
);

select throws_ok(
  $$update public.orders set delivered_at = now() where id = '00000000-0000-4000-c000-000000000001'$$,
  '23514', null, 'only a delivered order has a time of delivery'
);
select throws_ok(
  $$update public.orders set returned_at = now() where id = '00000000-0000-4000-c000-000000000001'$$,
  '23514', null, 'only a failed order comes back to the store'
);
select throws_ok(
  $$update public.orders set driver_phone = '+201000000005' where id = '00000000-0000-4000-c000-000000000001'$$,
  '23514', null, 'an order without a driver has no phone of one'
);
select throws_ok(
  $$update public.orders set zone_id = (select id from public.zones where name_en = 'test-manfalut')
    where id = '00000000-0000-4000-c000-000000000001'$$,
  '23503', null, 'an order goes to a zone of its center'
);
select lives_ok(
  $$update public.order_payments set gross_cents = 0, wallet_cents = 0, cash_due_cents = 0
    where order_id = '00000000-0000-4000-c000-000000000001';
    update public.order_payments set gross_cents = 21500, wallet_cents = 3000, cash_due_cents = 18500
    where order_id = '00000000-0000-4000-c000-000000000001'$$,
  'an order may cost nothing'
);

-- history

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select pg_temp.move_order('00000000-0000-4000-c000-000000000001', 'accepted');
select results_eq(
  $$select from_status::text, to_status::text, actor_id, reason from public.order_status_history
    where order_id = '00000000-0000-4000-c000-000000000001' order by id$$,
  $$values (null::text, 'pending', null::uuid, null::text),
    ('pending', 'accepted', '00000000-0000-4000-8000-000000000003', 'accepted reason')$$,
  'every status is recorded with who and why'
);
set local request.jwt.claims = '';
select throws_ok($$update public.order_status_history set reason = 'other'$$, 'P0001', 'row_is_final', 'history cannot be changed');
select throws_ok(
  $$update public.order_status_history set reason = null, to_status = 'rejected'$$, 'P0001', 'row_is_final', 'not even together with its reason'
);
select throws_ok('delete from public.order_status_history', 'P0001', 'row_is_final', 'history cannot be deleted');

-- who reads what

create function pg_temp.visible() returns text language sql as $$
  select row(
    (select count(*) from public.orders where id = '00000000-0000-4000-c000-000000000001'),
    (select count(*) from public.order_items where order_id = '00000000-0000-4000-c000-000000000001'),
    (select count(*) from public.order_status_history where order_id = '00000000-0000-4000-c000-000000000001') > 0,
    (select count(*) from public.order_payments where order_id = '00000000-0000-4000-c000-000000000001'),
    (select count(*) from public.order_contacts where order_id = '00000000-0000-4000-c000-000000000001')
  )::text;
$$;
grant execute on function pg_temp.visible() to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(pg_temp.visible(), '(1,1,t,1,1)', 'a customer reads the whole order');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select is(pg_temp.visible(), '(0,0,f,0,0)', 'another customer reads nothing');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is(
  pg_temp.visible(), '(1,1,t,0,0)', 'the merchant reads the order and items, not the payment, phone or address'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select is(pg_temp.visible(), '(0,0,f,0,0)', 'another merchant reads nothing');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.visible(), '(0,0,f,0,0)', 'a driver reads nothing before accepting');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';
select is(pg_temp.visible(), '(1,1,t,1,1)', 'an admin reads the whole order');
select throws_ok('update public.orders set note = null', '42501', null, 'an admin does not write to orders directly');
select throws_ok('update public.order_payments set wallet_cents = 0', '42501', null, 'nor to payments');
reset role;

set local request.jwt.claims = '';
select pg_temp.move_order('00000000-0000-4000-c000-000000000001', 'driver_assigned');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.visible(), '(1,1,t,1,1)', 'the driver of the order reads the phone and address');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000006", "role": "authenticated"}';
select is(pg_temp.visible(), '(0,0,f,0,0)', 'another driver reads nothing');
reset role;

set local request.jwt.claims = '';
update public.profiles set status = 'suspended' where id = '00000000-0000-4000-8000-000000000005';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.visible(), '(0,0,f,0,0)', 'a suspended driver loses the order');
reset role;
set local request.jwt.claims = '';
update public.profiles set status = 'active' where id = '00000000-0000-4000-8000-000000000005';

select pg_temp.move_order('00000000-0000-4000-c000-000000000001', 'picked_up');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.visible(), '(1,1,t,1,1)', 'the driver reads the address on the way');
reset role;
set local request.jwt.claims = '';
select pg_temp.move_order('00000000-0000-4000-c000-000000000001', 'delivered');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.visible(), '(1,1,t,1,0)', 'after delivery the driver keeps the amounts and loses the phone and address');
reset role;

-- after a failure or a cancellation too, and who had the order is remembered

select pg_temp.add_order(2);
select pg_temp.move_order('00000000-0000-4000-c000-000000000002', 'accepted');
select pg_temp.move_order('00000000-0000-4000-c000-000000000002', 'driver_assigned');
select pg_temp.move_order('00000000-0000-4000-c000-000000000002', 'accepted');
select results_eq(
  $$select to_status::text, driver_id from public.order_status_history
    where order_id = '00000000-0000-4000-c000-000000000002' order by id$$,
  $$values ('pending', null::uuid), ('accepted', null), ('driver_assigned', '00000000-0000-4000-8000-000000000005'),
    ('accepted', '00000000-0000-4000-8000-000000000005')$$,
  'history names the driver, also the one an admin released'
);
select pg_temp.move_order('00000000-0000-4000-c000-000000000002', 'driver_assigned');
select pg_temp.move_order('00000000-0000-4000-c000-000000000002', 'cancelled');
select pg_temp.add_order(3);
select pg_temp.move_order('00000000-0000-4000-c000-000000000003', 'accepted');
select pg_temp.move_order('00000000-0000-4000-c000-000000000003', 'driver_assigned');
select pg_temp.move_order('00000000-0000-4000-c000-000000000003', 'picked_up');
select pg_temp.move_order('00000000-0000-4000-c000-000000000003', 'failed');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select results_eq(
  $$select status::text, (select count(*) from public.order_contacts as c where c.order_id = o.id)
    from public.orders as o where status in ('failed', 'cancelled') order by 1$$,
  $$values ('cancelled', 0::bigint), ('failed', 0)$$, 'the driver of a failed or cancelled order loses the phone and address'
);
reset role;

-- a deleted account may have been named in a reason

set local request.jwt.claims = '';
select lives_ok('update public.order_status_history set reason = null', 'the reason of a final row can be cleared');

-- things that change after the order

set local request.jwt.claims = '';
update public.profiles set status = 'suspended' where id = '00000000-0000-4000-8000-000000000003';
update public.centers set status = 'hidden' where slug = 'el-qusiya';
delete from public.products where id = '00000000-0000-4000-b000-000000000003';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  $$select o.store_name, o.zone_name_ar, i.name, i.unit_price_cents, i.product_id
    from public.orders as o join public.order_items as i on i.order_id = o.id
    where o.id = '00000000-0000-4000-c000-000000000001'$$,
  $$values ('مشويات', 'الحمراء', 'كفتة', 11000, null::uuid)$$,
  'an old order stays readable after the center, the store and the product are gone'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is(pg_temp.visible(), '(0,0,f,0,0)', 'a suspended merchant reads no orders');
reset role;
set local request.jwt.claims = '';
update public.centers set status = 'active' where slug = 'el-qusiya';

select ok(
  (select min(number) from public.orders) >= 1001, 'order numbers start at 1001'
);
select throws_ok(
  $$insert into public.orders
    select (jsonb_populate_record(o, '{"id": "00000000-0000-4000-c000-000000000004", "status": "delivered"}')).*
    from public.orders as o where o.id = '00000000-0000-4000-c000-000000000001'$$,
  'P0001', 'invalid_status_transition', 'a new order starts as pending'
);

-- addresses

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$insert into public.customer_addresses (label, zone_id, street, phone, latitude, longitude)
    select 'البيت', id, 'شارع الجيش', '+201012345678', 27.44, 30.82 from public.zones where name_en = 'test-el-qusiya'$$,
  'a customer adds an address'
);
select throws_ok(
  $$insert into public.customer_addresses (customer_id, label, zone_id, street, phone)
    select '00000000-0000-4000-8000-000000000002', 'البيت', id, 'شارع', '+201012345678' from public.zones where name_en = 'test-el-qusiya'$$,
  '42501', null, 'a customer cannot add an address for somebody else'
);
select throws_ok(
  $$insert into public.customer_addresses (label, zone_id, street, phone)
    select 'البيت', id, 'شارع', '+201012345678' from public.zones where name_en = 'test-manfalut'$$,
  '42501', null, 'an address is in a center that is open'
);
select throws_ok(
  'update public.customer_addresses set longitude = null', '23514', null, 'a location has both coordinates'
);
select throws_ok(
  $$update public.customer_addresses set phone = '0101234'$$, '23514', null, 'the phone of an address is a mobile number'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select is_empty('select id from public.customer_addresses', 'another customer sees no address');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';
select is_empty('select id from public.customer_addresses', 'an admin does not see saved addresses');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select throws_ok(
  $$insert into public.customer_addresses (label, zone_id, street, phone)
    select 'المحل', id, 'شارع', '+201012345678' from public.zones where name_en = 'test-el-qusiya'$$,
  '42501', null, 'a merchant has no addresses'
);
reset role;

select * from finish();
rollback;
