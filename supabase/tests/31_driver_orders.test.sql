-- a driver takes an order, brings it, or says why the customer did not get it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(80);

-- 1 is a customer, 2 an admin, 3 owns store 3 (a restaurant), 4 store 4 (a supermarket).
-- 5 and 6 are drivers, 7 is a driver of another center, 8 a suspended driver.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 8) as n;
update public.profiles as p
set full_name = 'Test ' || t.n, role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'customer', 'active'), (2, 'admin', 'active'), (3, 'merchant', 'active'), (4, 'merchant', 'active'),
  (5, 'driver', 'active'), (6, 'driver', 'active'), (7, 'driver', 'active'), (8, 'driver', 'suspended')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', t.n)::uuid, format('00000000-0000-4000-8000-00000000000%s', t.n)::uuid,
  s.id, z.center_id, z.id, 'محل', '01012345678', 'شارع الجيش'
from (values (3, 'restaurants'), (4, 'supermarket')) as t (n, section)
join public.sections as s on s.slug = t.section
cross join public.zones as z where z.name_en = 'test-zone';
insert into public.drivers (profile_id, center_id, is_available, free_until)
select format('00000000-0000-4000-8000-00000000000%s', t.n)::uuid, c.id, true, '2100-01-01 00:00+00'
from (values (5, 'el-qusiya'), (6, 'el-qusiya'), (7, 'manfalut'), (8, 'el-qusiya')) as t (n, center)
join public.centers as c on c.slug = t.center;

create function pg_temp.order_id(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.person(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.add_order(n integer, store integer, discount integer default 0) returns void language sql as $$
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
    zone_name_ar, zone_name_en, is_returnable, items_original_cents, offer_discount_cents, items_total_cents, delivery_fee_cents
  )
  select pg_temp.order_id(n), pg_temp.person(1), s.id, s.center_id, s.zone_id, 'منى علي', s.name, s.phone, s.address,
    'منطقة', 'Area', sec.is_returnable, 20000, discount, 20000 - discount, 1500
  from public.stores as s join public.sections as sec on sec.id = s.section_id
  where s.id = format('00000000-0000-4000-9000-00000000000%s', store)::uuid;
  insert into public.order_payments (order_id, gross_cents, cash_due_cents)
  values (pg_temp.order_id(n), 21500 - discount, 21500 - discount);
  insert into public.order_contacts (order_id, phone, address_label, street)
  values (pg_temp.order_id(n), '+201000000001', 'البيت', 'شارع الجيش');
$$;
create function pg_temp.accept(n integer, minutes_ago integer default 0) returns void language sql as $$
  update public.orders
  set status = 'accepted', prep_minutes = 20, accepted_at = now() - make_interval(mins => minutes_ago)
  where id = pg_temp.order_id(n);
$$;
-- puts an order in the hands of a driver without asking the functions.
create function pg_temp.hand_over(n integer, driver integer, is_picked_up boolean default false) returns void language plpgsql as $$
begin
  update public.orders
  set status = 'driver_assigned', driver_id = pg_temp.person(driver), driver_name = 'Test ' || driver, driver_phone = '+20100000000' || driver
  where id = pg_temp.order_id(n);
  if is_picked_up then
    update public.orders set status = 'picked_up' where id = pg_temp.order_id(n);
  end if;
end;
$$;

-- 1, 2, 9 and 10 are from the restaurant, 3 from the supermarket. 4 waits for the store and 5 was cancelled.
-- 6 is free to take, 7 was accepted long ago, 8 and 11 are for the admin, 12 cost nothing.
-- 21 to 23 only fill the hands of a driver.
select pg_temp.add_order(n, 3) from generate_series(1, 2) as n;
select pg_temp.add_order(3, 4);
select pg_temp.add_order(n, 3) from generate_series(4, 11) as n;
select pg_temp.add_order(12, 3, 20000);
select pg_temp.add_order(n, 4) from generate_series(21, 23) as n;
update public.orders set status = 'cancelled' where id = pg_temp.order_id(5);
select pg_temp.accept(n) from unnest(array[1, 2, 3, 6, 8, 9, 10, 11, 12, 21, 22, 23]) as n;
select pg_temp.accept(7, 40);

create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-4000-8000-00000000000%s", "role": "authenticated"}', n), true) $$;
create function pg_temp.claim(n integer) returns void language sql as $$ select public.claim_order(pg_temp.order_id(n)) $$;
create function pg_temp.pick_up(n integer) returns void language sql as $$ select public.mark_picked_up(pg_temp.order_id(n)) $$;
create function pg_temp.deliver(n integer) returns void language sql as $$ select public.mark_delivered(pg_temp.order_id(n)) $$;
create function pg_temp.fail(n integer, why public.delivery_failure default 'absent') returns void language sql as $$
  select public.mark_failed(pg_temp.order_id(n), why) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- what somebody gets after a change, which is then undone: "taken" or the code of the error, and the state of the driver.
create function pg_temp.claim_after(who integer, n integer, change text default 'select 1') returns text language plpgsql as $$
declare
  target constant uuid := pg_temp.order_id(n);
begin
  execute change;
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  perform public.claim_order(target);
  raise exception 'taken' using errcode = 'TS001';
exception when sqlstate 'TS001' or sqlstate 'P0001' then
  return sqlerrm;
end;
$$;
create function pg_temp.state_after(who integer, change text default 'select 1') returns text language plpgsql as $$
begin
  execute change;
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  raise exception using errcode = 'TS001', message = public.my_driving() ->> 'state';
exception when sqlstate 'TS001' or sqlstate 'P0001' then
  return sqlerrm;
end;
$$;
create function pg_temp.balance(who integer, cents integer) returns void language sql as $$
  update public.drivers set free_until = now() - interval '1 day' where profile_id = pg_temp.person(who);
  insert into public.wallet_entries (profile_id, type, amount_cents, reason, created_by)
  values (pg_temp.person(who), 'adjustment', cents, 'test', pg_temp.person(2));
$$;

-- taking an order

set local role authenticated;
select pg_temp.sign_in(5);
select lives_ok('select pg_temp.claim(1)', 'an available driver takes an order');
reset role;
select results_eq(
  'select status::text, driver_id, driver_name, driver_phone from public.orders where id = pg_temp.order_id(1)',
  $$values ('driver_assigned'::text, pg_temp.person(5), 'Test 5'::text, '+201000000005'::text)$$, 'with the name and the phone of the account'
);
select is_empty('select 1 from public.order_offers where order_id = pg_temp.order_id(1)', 'nobody else is offered it');
set local role authenticated;
select lives_ok('select pg_temp.claim(1)', 'the answer to the first press got lost, and it had worked');
reset role;
select results_eq(
  'select to_status::text, driver_id, actor_id from public.order_status_history where order_id = pg_temp.order_id(1) order by id offset 2',
  $$values ('driver_assigned'::text, pg_temp.person(5), pg_temp.person(5))$$, 'the history names the driver, once'
);

select is(pg_temp.claim_after(6, 1), 'order_taken', 'the second driver is too late');
select is(pg_temp.claim_after(6, 4), 'order_taken', 'an order that the store did not accept');
select is(pg_temp.claim_after(6, 5), 'order_taken', 'an order that was cancelled');
select is(pg_temp.claim_after(6, 99), 'order_not_found', 'an order that does not exist');
select is(pg_temp.claim_after(7, 6), 'order_not_found', 'an order of another center');
select is(pg_temp.claim_after(6, 6), 'taken', 'one that is free');
select is(
  pg_temp.claim_after(6, 6, 'update public.drivers set is_available = false'), 'driver_off', 'a driver who is not available takes nothing'
);
select is(
  pg_temp.claim_after(6, 6, 'select pg_temp.hand_over(21, 6); select pg_temp.hand_over(22, 6, true)'),
  'driver_full', 'nor one who has as many as the center allows'
);
select is(
  pg_temp.claim_after(6, 6, 'select pg_temp.hand_over(21, 6); select pg_temp.hand_over(22, 6); update public.centers set max_open_orders_per_driver = 3'),
  'taken', 'the admin allows more'
);
select is(
  pg_temp.claim_after(6, 6, $$select pg_temp.hand_over(21, 6); select pg_temp.hand_over(22, 6, true);
    update public.orders set status = 'failed', failure = 'absent' where id = pg_temp.order_id(22)$$),
  'taken', 'an order that goes back to its store does not count'
);
select is(pg_temp.claim_after(6, 6, 'select pg_temp.balance(6, 299)'), 'driver_low_balance', 'after the free period the fee must be in the wallet');
select is(pg_temp.claim_after(6, 6, 'select pg_temp.balance(6, 300)'), 'taken', 'and exactly the fee is enough');
select is(pg_temp.claim_after(1, 6), 'not_allowed', 'not a customer');
select is(pg_temp.claim_after(2, 6), 'not_allowed', 'not an admin');
select is(pg_temp.claim_after(3, 6), 'not_allowed', 'not a merchant');
select is(pg_temp.claim_after(8, 6), 'not_allowed', 'not a suspended driver');

-- what the driver is told about receiving orders

select is(pg_temp.state_after(6), 'ready', 'a driver with room is ready');
select is(pg_temp.state_after(6, 'update public.drivers set is_available = false'), 'off', 'one who left is off');
select is(
  pg_temp.state_after(6, 'select pg_temp.hand_over(21, 6); select pg_temp.hand_over(22, 6)'), 'full', 'one with two orders is full'
);
select is(pg_temp.state_after(6, 'select pg_temp.balance(6, 299)'), 'low_balance', 'one without the fee has to pay first');
select is(
  pg_temp.state_after(6, 'update public.drivers set free_until = null'), 'low_balance', 'no free period at all needs the fee too'
);
select is(pg_temp.state_after(3), 'not_allowed', 'a merchant has no such state');
select is(pg_temp.state_after(8), 'not_allowed', 'nor has a suspended driver');
set local role authenticated;
select is(
  public.my_driving(),
  (
    select jsonb_build_object(
      'state', 'ready', 'open_orders', 1, 'max_open_orders', 2, 'fee_cents', 300, 'free_until', '2100-01-01 00:00+00'::timestamptz,
      'center', jsonb_build_object('id', c.id, 'name_ar', c.name_ar, 'name_en', c.name_en)
    )
    from public.centers as c where c.slug = 'el-qusiya'
  ),
  'with the numbers behind it'
);

-- from the store

select is((select count(*) from public.order_contacts), 1::bigint, 'the driver has the phone and the address now');
select throws_ok('select pg_temp.deliver(1)', 'P0001', 'order_changed', 'nothing is delivered before it is picked up');
select throws_ok('select pg_temp.fail(1)', 'P0001', 'order_changed', 'nor does the delivery fail');
select pg_temp.sign_in(6);
select throws_ok('select pg_temp.pick_up(1)', 'P0001', 'order_not_found', 'the order of another driver');
select pg_temp.sign_in(2);
select throws_ok('select pg_temp.pick_up(1)', 'P0001', 'not_allowed', 'only the driver knows that the store was paid');
select pg_temp.sign_in(5);
select lives_ok('select pg_temp.pick_up(1)', 'the driver paid the store');
select lives_ok('select pg_temp.pick_up(1)', 'pressing again is no error');
select is((select status::text from public.orders where id = pg_temp.order_id(1)), 'picked_up', 'the order is on its way');
select lives_ok('select pg_temp.claim(1)', 'a late answer to the first press changes nothing');
select is((select status::text from public.orders where id = pg_temp.order_id(1)), 'picked_up', 'it stays on its way');

-- to the customer

select pg_temp.sign_in(6);
select throws_ok('select pg_temp.deliver(1)', 'P0001', 'order_not_found', 'another driver delivers nothing');
select pg_temp.sign_in(1);
select throws_ok('select pg_temp.deliver(1)', 'P0001', 'not_allowed', 'nor does the customer say so');
select pg_temp.sign_in(3);
select throws_ok('select pg_temp.deliver(1)', 'P0001', 'not_allowed', 'nor the store');
select pg_temp.sign_in(5);
select lives_ok('select pg_temp.deliver(1)', 'the customer has it');
select results_eq(
  'select status::text, delivered_at is not null, driver_name, driver_phone from public.orders where id = pg_temp.order_id(1)',
  $$values ('delivered'::text, true, 'Test 5'::text, null::text)$$, 'the phone of the driver leaves the order'
);
reset role;
update public.orders set delivered_at = '2026-12-01 10:00+00' where id = pg_temp.order_id(1);
set local role authenticated;
select lives_ok('select pg_temp.deliver(1)', 'pressing again is no error');
select is((select delivered_at from public.orders where id = pg_temp.order_id(1)), '2026-12-01 10:00+00'::timestamptz, 'and keeps the time');
select throws_ok('select pg_temp.fail(1)', 'P0001', 'order_changed', 'a delivered order does not fail');
select is_empty('select 1 from public.order_contacts', 'the driver has no phone and no address any more');
select results_eq(
  'select o.items_total_cents, o.delivery_fee_cents, p.cash_due_cents from public.orders as o join public.order_payments as p on p.order_id = o.id',
  'values (20000, 1500, 21500)', 'but still the amounts'
);
select is_empty('select 1 from public.wallet_entries', 'a delivery in the free period, paid in cash, writes nothing in the wallet');

-- the customer did not take it: food is lost, and laffa repays it

select pg_temp.claim(2);
select pg_temp.pick_up(2);
select throws_ok('select pg_temp.fail(2, null)', 'P0001', 'failure_required', 'why is needed');
select lives_ok('select pg_temp.fail(2)', 'nobody was there');
select results_eq(
  'select status::text, failure::text, driver_phone from public.orders where id = pg_temp.order_id(2)',
  $$values ('failed'::text, 'absent'::text, null::text)$$, 'the order says why'
);
select lives_ok('select pg_temp.fail(2)', 'pressing again is no error');
select throws_ok($$select pg_temp.fail(2, 'refused')$$, 'P0001', 'order_changed', 'the reason does not change');
select results_eq(
  'select profile_id, type::text, amount_cents, order_id from public.wallet_entries',
  $$values (pg_temp.person(5), 'failed_order_compensation'::text, 20000, pg_temp.order_id(2))$$, 'the driver gets the price of the items, once'
);
select is_empty('select 1 from public.order_contacts', 'the contact is gone here too');
select pg_temp.claim(12);
select pg_temp.pick_up(12);
select lives_ok('select pg_temp.fail(12)', 'items that cost nothing');
select is((select count(*) from public.wallet_entries), 1::bigint, 'are not repaid');

-- a supermarket takes its items back

select pg_temp.claim(3);
select pg_temp.pick_up(3);
select lives_ok($$select pg_temp.fail(3, 'refused')$$, 'the customer refused it');
select is((select count(*) from public.wallet_entries), 1::bigint, 'the store repays it, not laffa');
select is(
  (select driver_phone from public.orders where id = pg_temp.order_id(3)), '+201000000005', 'the store may still have to call the driver'
);
select pg_temp.sign_in(4);
select public.confirm_return(pg_temp.order_id(3));
select is((select driver_phone from public.orders where id = pg_temp.order_id(3)), null, 'until the items are back');

-- the admin closes what a driver cannot

reset role;
select pg_temp.hand_over(8, 5, true);
select pg_temp.hand_over(11, 5, true);
select pg_temp.hand_over(9, 5);
update public.profiles set status = 'suspended' where id = pg_temp.person(5);
set local role authenticated;
select pg_temp.sign_in(5);
select throws_ok('select pg_temp.deliver(8)', 'P0001', 'not_allowed', 'a suspended driver delivers nothing');
select pg_temp.sign_in(2);
select throws_ok('select pg_temp.deliver(9)', 'P0001', 'order_changed', 'nor does the admin, before it is picked up');
select throws_ok('select pg_temp.deliver(99)', 'P0001', 'order_not_found', 'an order that does not exist');
select lives_ok('select pg_temp.deliver(8)', 'the admin says that it arrived');
select lives_ok('select pg_temp.fail(11)', 'or that it did not');
select results_eq(
  $$select h.to_status::text, h.driver_id, h.actor_id from public.order_status_history as h
    where h.order_id in (pg_temp.order_id(8), pg_temp.order_id(11)) and h.to_status in ('delivered', 'failed') order by h.to_status$$,
  $$values ('delivered'::text, pg_temp.person(5), pg_temp.person(2)), ('failed', pg_temp.person(5), pg_temp.person(2))$$,
  'the history says who wrote it'
);
select is(
  (select profile_id from public.wallet_entries where order_id = pg_temp.order_id(11)), pg_temp.person(5), 'the driver is the one who is repaid'
);

-- an order that leaves its driver

reset role;
update public.profiles set status = 'active' where id = pg_temp.person(5);
update public.orders set status = 'cancelled' where id = pg_temp.order_id(9);
select is((select driver_phone from public.orders where id = pg_temp.order_id(9)), null, 'a cancelled order has no phone of its driver');
select is(
  (select ready_at from public.order_offers where order_id = pg_temp.order_id(7)), now() - interval '20 minutes', 'an offer says when the items are ready'
);
select pg_temp.hand_over(7, 5);
update public.orders set status = 'accepted', driver_id = null, driver_name = null, driver_phone = null where id = pg_temp.order_id(7);
select is(
  (select ready_at from public.order_offers where order_id = pg_temp.order_id(7)), now() - interval '20 minutes',
  'and the time does not start again when it is offered again'
);
set local role authenticated;
select pg_temp.sign_in(5);
select throws_ok('select pg_temp.pick_up(7)', 'P0001', 'order_not_found', 'the driver must not pay for an order that is gone');
select throws_ok('select pg_temp.pick_up(9)', 'P0001', 'order_changed', 'nor for a cancelled one');

-- guests

set local role anon;
select throws_ok('select pg_temp.claim(6)', '42501', null, 'guests take nothing');
select throws_ok('select pg_temp.pick_up(6)', '42501', null, 'nor pick up');
select throws_ok('select pg_temp.deliver(6)', '42501', null, 'nor deliver');
select throws_ok('select pg_temp.fail(6)', '42501', null, 'nor fail');
select throws_ok('select public.my_driving()', '42501', null, 'nor do they drive');
reset role;

select * from finish();
rollback;
