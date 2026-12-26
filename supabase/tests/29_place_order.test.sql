-- a customer places an order and cancels it. 28_cart_prices has the prices themselves.
begin;
create extension if not exists pgtap with schema extensions;
-- tells how a row is locked. one session cannot race with itself, so the tests look for the lock that makes another one wait.
create extension if not exists pgrowlocks with schema extensions;
select plan(70);

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.store(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-9000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.category(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-a000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.product(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-b000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.opt(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-d000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.offer_id(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-e000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.address(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-f000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.request(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;

-- 1 and 2 are customers, 3 owns store 3, 4 is a driver, 5 an admin, 6 a suspended customer.
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 6) as n;
update public.profiles as p
set full_name = t.name, role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'منى علي', 'customer', 'active'), (2, 'سارة', 'customer', 'active'), (3, 'تاجر', 'merchant', 'active'),
  (4, 'مندوب', 'driver', 'active'), (5, 'أدمن', 'admin', 'active'), (6, 'موقوف', 'customer', 'suspended')
) as t (n, name, role, status)
where p.id = pg_temp.person(t.n);
update public.centers set max_order_cents = 100000 where slug = 'el-qusiya';
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, delivery_minutes, is_active)
select c.id, 'الحمراء', t.name, 1500, 20, t.open
from (values ('el-qusiya', 'test-zone', true), ('el-qusiya', 'test-closed', false), ('manfalut', 'test-far', true)) as t (center, name, open)
join public.centers as c on c.slug = t.center;
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, name_en, phone, address)
select pg_temp.store(3), pg_temp.person(3), s.id, z.center_id, z.id, 'مشويات', 'Grills', '01012345678', 'شارع الجيش'
from public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.store_hours (store_id, weekday, opens_at, closes_at) select pg_temp.store(3), d, '00:00', '00:00' from generate_series(0, 6) as d;
insert into public.store_categories (id, store_id, name) values
  (pg_temp.category(1), pg_temp.store(3), 'مشويات'), (pg_temp.category(2), pg_temp.store(3), 'الباقي');
insert into public.products (id, store_id, category_id, name, name_en, sale_unit, price_cents) values
  (pg_temp.product(1), pg_temp.store(3), pg_temp.category(1), 'كفتة', 'Kofta', 'piece', 12000),
  (pg_temp.product(2), pg_temp.store(3), pg_temp.category(2), 'حواوشي', null, 'piece', 4500),
  (pg_temp.product(3), pg_temp.store(3), pg_temp.category(2), 'ليمون', null, 'piece', 2500),
  (pg_temp.product(4), pg_temp.store(3), pg_temp.category(2), 'طماطم', null, 'kg', 3550);
insert into public.product_option_groups (id, store_id, product_id, name, name_en, min_select, max_select)
values (pg_temp.category(9), pg_temp.store(3), pg_temp.product(1), 'إضافات', 'Extras', 0, 2);
insert into public.product_options (id, store_id, group_id, name, name_en, price_cents)
values (pg_temp.opt(1), pg_temp.store(3), pg_temp.category(9), 'جبنة', 'Cheese', 1500);
insert into public.offers (id, store_id, target, category_id, discount_type, percent, amount_cents, min_order_cents, starts_at, ends_at) values
  (pg_temp.offer_id(1), pg_temp.store(3), 'category', pg_temp.category(1), 'percent', 20, null, null, now() - interval '1 day', now() + interval '1 day'),
  (pg_temp.offer_id(2), pg_temp.store(3), 'order', null, 'amount', null, 2000, 20000, now() - interval '1 day', now() + interval '1 day');
insert into public.customer_addresses (id, customer_id, label, zone_id, street, landmark, floor, phone, latitude, longitude)
select pg_temp.address(t.n), pg_temp.person(t.customer), 'البيت', z.id, 'شارع الجيش بيت 14', 'جنب الصيدلية', 'الدور التالت', '+201012345678', 27.44, 30.81
from (values (1, 1, 'test-zone'), (2, 2, 'test-zone'), (3, 1, 'test-closed'), (4, 1, 'test-far'), (6, 6, 'test-zone')) as t (n, customer, zone)
join public.zones as z on z.name_en = t.zone;

create function pg_temp.item(product integer, amount integer default 1, options integer[] default '{}', kilo boolean default false)
returns jsonb language sql as $$
  select jsonb_build_object(
    'product_id', pg_temp.product(product),
    'option_ids', (select coalesce(jsonb_agg(pg_temp.opt(o)), '[]') from unnest(options) as o),
    case when kilo then 'grams' else 'pieces' end, amount
  ) $$;
-- 235 pounds of items: 24 off the kofta, 20 off the order, and 15 for the delivery. 206 to pay.
create function pg_temp.place(
  request integer default 1, total integer default 20600, address integer default 1, items jsonb default null, store integer default 3,
  note text default null
) returns uuid language sql as $$
  select public.place_order(
    pg_temp.request(request), pg_temp.store(store),
    coalesce(items, jsonb_build_array(pg_temp.item(1), pg_temp.item(2, 2), pg_temp.item(3))), pg_temp.address(address), note, total
  ) $$;
create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(n)), true) $$;
create function pg_temp.order_of(request integer, customer integer default 1) returns uuid language sql as $$
  select id from public.orders where request_id = pg_temp.request(request) and customer_id = pg_temp.person(customer) $$;
-- what a call answers after a change: "placed", or the code of the refusal. both are undone.
create function pg_temp.answer(call text, change text default 'select 1', who integer default 1) returns text language plpgsql as $$
begin
  execute change;
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  execute call;
  raise exception 'placed';
exception when others then
  return sqlerrm;
end;
$$;
create function pg_temp.is_profile_locked(n integer) returns boolean language sql as $$
  select coalesce(bool_or('For Update' = any (l.modes)), false)
  from extensions.pgrowlocks('public.profiles') as l join public.profiles as p on p.ctid = l.locked_row where p.id = pg_temp.person(n) $$;
create function pg_temp.is_order_locked(wanted uuid) returns boolean language sql as $$
  select coalesce(bool_or('For Update' = any (l.modes)), false)
  from extensions.pgrowlocks('public.orders') as l join public.orders as o on o.ctid = l.locked_row where o.id = wanted $$;
-- the merchant deletes something at the worst moment: after the price was worked out, and before the lines are written.
create function pg_temp.delete_kofta() returns trigger language plpgsql as $$
begin
  delete from public.products where id = '00000000-0000-4000-b000-000000000001';
  return null;
end;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- what is written

select is(pg_temp.is_profile_locked(1), false, 'nobody waits yet');

set local role authenticated;
select pg_temp.sign_in(1);
select lives_ok($$select pg_temp.place(note => '  من غير شطة  ')$$, 'a customer places an order');
reset role;
select is(pg_temp.is_profile_locked(1), true, 'a second press, or a second device, waits for the first one');
select results_eq(
  $$select customer_id, store_id, zone_id, status::text, customer_name, store_name, store_name_en, store_phone, store_address, zone_name_ar, zone_name_en,
      is_returnable, delivery_minutes::integer, note
    from public.orders$$,
  $$select pg_temp.person(1), pg_temp.store(3), z.id, 'pending'::text, 'منى علي'::text, 'مشويات'::text, 'Grills'::text, '01012345678'::text,
      'شارع الجيش'::text, 'الحمراء'::text, 'test-zone'::text, false, 20, 'من غير شطة'::text
    from public.zones as z where z.name_en = 'test-zone'$$,
  'the order keeps its own copy of who and where'
);
select results_eq(
  $$select items_original_cents, items_discount_cents, offer_discount_cents, items_total_cents, delivery_fee_cents, offer_id from public.orders$$,
  $$values (23500, 2400, 2000, 19100, 1500, pg_temp.offer_id(2))$$, 'the numbers are those of the cart'
);
select ok(
  (select o.center_id = c.id and o.number > 1000 from public.orders as o, public.centers as c where c.slug = 'el-qusiya'),
  'it has a number, and the town of the store'
);
select results_eq(
  'select gross_cents, coupon_id, coupon_discount_cents, wallet_cents, cash_due_cents from public.order_payments',
  'values (20600, null::bigint, 0, 0, 20600)', 'the customer pays all of it in cash'
);
select results_eq(
  'select phone, address_label, street, landmark, floor, latitude, longitude from public.order_contacts',
  $$values ('+201012345678'::text, 'البيت'::text, 'شارع الجيش بيت 14'::text, 'جنب الصيدلية'::text, 'الدور التالت'::text, 27.440000, 30.810000)$$,
  'the address is copied'
);
select results_eq(
  $$select product_id, name, name_en, sale_unit::text, pieces, grams, unit_original_cents, unit_price_cents, options, offer_id, line_total_cents
    from public.order_items order by position$$,
  $$values
    (pg_temp.product(1), 'كفتة'::text, 'Kofta'::text, 'piece'::text, 1, null::integer, 12000, 9600, '[]'::jsonb, pg_temp.offer_id(1), 9600),
    (pg_temp.product(2), 'حواوشي', null, 'piece', 2, null, 4500, 4500, '[]', null, 9000),
    (pg_temp.product(3), 'ليمون', null, 'piece', 1, null, 2500, 2500, '[]', null, 2500)$$,
  'and so is every line, in its place'
);
select results_eq(
  'select from_status::text, to_status::text, actor_id from public.order_status_history',
  $$values (null::text, 'pending'::text, pg_temp.person(1))$$, 'the history names the customer'
);

-- the same order again: the answer got lost, or the button was pressed twice

set local role authenticated;
select is(pg_temp.place(), pg_temp.order_of(1), 'the same request is the same order');
select is(
  pg_temp.place(items => jsonb_build_array(pg_temp.item(3)), total => 4000), pg_temp.order_of(1), 'whatever is in the cart by now'
);
select is(pg_temp.place(total => 1), pg_temp.order_of(1), 'and whatever it costs');
reset role;
select is(
  pg_temp.answer('select pg_temp.place()', $$update public.stores set is_paused = true$$), 'placed', 'also when the store closed since'
);
select results_eq(
  'select (select count(*) from public.orders), (select count(*) from public.order_items), (select count(*) from public.order_contacts),
    (select count(*) from public.order_payments)',
  'values (1::bigint, 3::bigint, 1::bigint, 1::bigint)', 'nothing is written twice'
);
select throws_ok(
  $$insert into public.orders (
      customer_id, request_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address, zone_name_ar, zone_name_en,
      is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
    )
    select customer_id, request_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address, zone_name_ar, zone_name_en,
      is_returnable, 100, 100, 0
    from public.orders$$,
  '23505', null, 'the table itself refuses a request that is there'
);
set local role authenticated;
select pg_temp.sign_in(2);
select isnt(pg_temp.place(address => 2), pg_temp.order_of(1), 'the request of somebody else is another order');

-- an item with a choice, and one by weight

select pg_temp.sign_in(1);
select lives_ok(
  $$select pg_temp.place(2, 13500, items => jsonb_build_array(pg_temp.item(1, 1, array[1]), pg_temp.item(4, 250, kilo => true)))$$,
  'a second order'
);
select results_eq(
  $$select grams, unit_original_cents, unit_price_cents, options, line_total_cents
    from public.order_items where order_id = pg_temp.order_of(2) order by position$$,
  $$values
    (null::integer, 13500, 11100, jsonb_build_array(jsonb_build_object(
      'id', pg_temp.opt(1), 'group', 'إضافات', 'group_en', 'Extras', 'name', 'جبنة', 'name_en', 'Cheese', 'price_cents', 1500
    )), 11100),
    (250, 3550, 3550, '[]'::jsonb, 900)$$,
  'the choice keeps its id, so that the order can be made again'
);

-- what is refused

reset role;
create function pg_temp.refused(expected text, call text, what text, change text default 'select 1', who integer default 1)
returns text language sql as $$ select is(pg_temp.answer(call, change, who), expected, what) $$;
select pg_temp.refused('not_allowed', 'select pg_temp.place(9)', 'a merchant', who => 3);
select pg_temp.refused('not_allowed', 'select pg_temp.place(9)', 'a driver', who => 4);
select pg_temp.refused('not_allowed', 'select pg_temp.place(9)', 'an admin', who => 5);
select pg_temp.refused('not_allowed', 'select pg_temp.place(9, address => 6)', 'a suspended customer', who => 6);
select pg_temp.refused('cart_invalid', 'select pg_temp.place(null)', 'an order without a name of its own');
select pg_temp.refused('address_not_found', 'select pg_temp.place(9, address => 2)', 'the address of somebody else');
select pg_temp.refused('address_not_found', 'select pg_temp.place(9, address => 99)', 'no address');
select pg_temp.refused('store_not_available', 'select pg_temp.place(9, store => 99)', 'no store');
select pg_temp.refused(
  'store_not_available', 'select pg_temp.place(9)', 'a store that was suspended',
  format('update public.profiles set status = ''suspended'' where id = %L', pg_temp.person(3))
);
select pg_temp.refused('zone_not_available', 'select pg_temp.place(9, address => 3)', 'an area that is closed');
select pg_temp.refused('zone_not_available', 'select pg_temp.place(9, address => 4)', 'an area of another town');
select pg_temp.refused('store_closed', 'select pg_temp.place(9)', 'a store outside its hours', 'delete from public.store_hours');
select pg_temp.refused('store_closed', 'select pg_temp.place(9)', 'a store that paused', 'update public.stores set is_paused = true');
select pg_temp.refused('cart_empty', $$select pg_temp.place(9, items => '[]')$$, 'an empty cart');
select pg_temp.refused('cart_invalid', $$select pg_temp.place(9, items => '[1]')$$, 'something that is no cart');
select pg_temp.refused(
  'cart_changed', 'select pg_temp.place(9)', 'an item that sold out',
  format('update public.products set is_available = false where id = %L', pg_temp.product(2))
);
select pg_temp.refused(
  'cart_changed', 'select pg_temp.place(9)', 'an item whose category was hidden',
  format('update public.store_categories set is_hidden = true where id = %L', pg_temp.category(2))
);
select pg_temp.refused('order_too_small', 'select pg_temp.place(9)', 'less than the minimum', 'update public.stores set min_order_cents = 21101');
select pg_temp.refused('placed', 'select pg_temp.place(9)', 'exactly the minimum is enough', 'update public.stores set min_order_cents = 21100');
select pg_temp.refused('order_too_big', 'select pg_temp.place(9)', 'more than the maximum', 'update public.centers set max_order_cents = 19099');
select pg_temp.refused('placed', 'select pg_temp.place(9)', 'exactly the maximum is allowed', 'update public.centers set max_order_cents = 19100');
select pg_temp.refused('price_changed', 'select pg_temp.place(9, 20599)', 'a total that is not the price');
select pg_temp.refused('price_changed', 'select pg_temp.place(9, null)', 'no total');
select pg_temp.refused(
  'price_changed', 'select pg_temp.place(9)', 'a price that the merchant changed',
  format('update public.products set price_cents = 4600 where id = %L', pg_temp.product(2))
);
select pg_temp.refused(
  'price_changed', 'select pg_temp.place(9)', 'an offer that ended since',
  format('update public.offers set ends_at = now() - interval ''1 minute'' where id = %L', pg_temp.offer_id(2))
);
select pg_temp.refused('price_changed', 'select pg_temp.place(9)', 'a delivery fee that went up', 'update public.zones set delivery_fee_cents = 2000');
select pg_temp.refused(
  'cart_changed', 'select pg_temp.place(9)', 'an item that is deleted while the order is written',
  'create trigger too_late after insert on public.orders for each row execute function pg_temp.delete_kofta()'
);
select pg_temp.refused('text_too_long', $$select pg_temp.place(9, note => repeat('ا', 501))$$, 'a note that is too long');
select pg_temp.refused('placed', $$select pg_temp.place(9, note => repeat('ا', 500) || '  ')$$, 'spaces around it do not count');
select is((select count(*)::integer from public.orders where request_id = pg_temp.request(9)), 0, 'and no trace of any of them');
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select pg_temp.place(9)', '42501', null, 'a guest cannot order');
select throws_ok('select public.cancel_order(gen_random_uuid())', '42501', null, 'nor cancel');

-- three orders may wait for an answer

set local role authenticated;
select pg_temp.sign_in(1);
select lives_ok('select pg_temp.place(3)', 'a third order');
select throws_ok('select pg_temp.place(4)', 'P0001', 'too_many_pending_orders', 'but not a fourth');
select is(pg_temp.place(3), pg_temp.order_of(3), 'the third is still found when it is sent again');

-- who reads what

select pg_temp.sign_in(2);
select is_empty(
  $$select 1 from public.orders where customer_id = pg_temp.person(1)
    union all select 1 from public.order_items as i where i.order_id not in (select id from public.orders)
    union all select 1 from public.order_contacts as c where c.order_id not in (select id from public.orders)
    union all select 1 from public.order_payments as p where p.order_id not in (select id from public.orders)$$,
  'another customer reads nothing of them'
);
select is(
  (select count(*)::integer from public.order_items) + (select count(*)::integer from public.order_contacts), 4, 'only their own'
);
select pg_temp.sign_in(3);
select is(
  (select string_agg(distinct customer_name || ' ' || zone_name_en, ', ' order by customer_name || ' ' || zone_name_en) from public.orders),
  'سارة test-zone, منى علي test-zone', 'the merchant reads the names and the areas'
);
select is(
  (select count(*)::integer from public.order_contacts) + (select count(*)::integer from public.order_payments), 0,
  'and no address, phone or payment'
);

-- the merchant answers

select lives_ok($$select public.accept_order((select id from public.orders where request_id = pg_temp.request(1) and customer_name = 'منى علي'), 20)$$, 'the merchant accepts it');
reset role;
select results_eq(
  'select pay_store_cents, collect_cents, earn_cents from public.order_offers', 'values (19100, 20600, 1500)', 'drivers are offered the right amounts'
);
set local role authenticated;
select pg_temp.sign_in(1);
select lives_ok('select pg_temp.place(4)', 'and there is room for a fourth');

-- the copy outlives the address

update public.customer_addresses set street = 'شارع تاني' where id = pg_temp.address(1);
delete from public.customer_addresses where id = pg_temp.address(1);
select is(
  (select street from public.order_contacts where order_id = pg_temp.order_of(1)), 'شارع الجيش بيت 14', 'an address that is gone stays on its orders'
);

-- cancelling

select lives_ok('select public.cancel_order(pg_temp.order_of(2))', 'a customer cancels an order that nobody accepted');
select results_eq(
  $$select to_status::text, actor_id from public.order_status_history where order_id = pg_temp.order_of(2) order by id$$,
  $$values ('pending'::text, pg_temp.person(1)), ('cancelled', pg_temp.person(1))$$, 'and the history says who'
);
select lives_ok('select public.cancel_order(pg_temp.order_of(2))', 'pressing again is no error');
select throws_ok('select public.cancel_order(pg_temp.order_of(1))', 'P0001', 'order_changed', 'an accepted order goes on');
select throws_ok('select public.cancel_order(gen_random_uuid())', 'P0001', 'order_not_found', 'an order that does not exist');
reset role;
select is(pg_temp.is_order_locked(pg_temp.order_of(2)), true, 'a store that accepts at the same moment waits');
select is(
  pg_temp.answer(format('select public.cancel_order(%L)', pg_temp.order_of(3)), who => 2), 'order_not_found', 'nor one of somebody else'
);
select is(pg_temp.answer(format('select public.cancel_order(%L)', pg_temp.order_of(3)), who => 3), 'not_allowed', 'a merchant rejects, and does not cancel');

select * from finish();
rollback;
