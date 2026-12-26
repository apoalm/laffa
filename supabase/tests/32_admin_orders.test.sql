-- an admin steps in when an order is stuck.
begin;
create extension if not exists pgtap with schema extensions;
select plan(60);

-- 1 is a customer, 2 an admin, 3 owns store 3 (a restaurant), 4 store 4 (a supermarket).
-- 5 and 6 are drivers, 7 is a driver of another center, 8 a suspended driver, 9 a suspended admin.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 9) as n;
update public.profiles as p
set full_name = 'Test ' || t.n, role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'customer', 'active'), (2, 'admin', 'active'), (3, 'merchant', 'active'), (4, 'merchant', 'active'),
  (5, 'driver', 'active'), (6, 'driver', 'active'), (7, 'driver', 'active'), (8, 'driver', 'suspended'), (9, 'admin', 'suspended')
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

-- 1 to 9 are from the restaurant. 1 waits for the store, 2 was accepted 40 minutes ago, 3, 4, 7 and 8 just now.
-- 5 is with driver 5, 6 is on its way with driver 5. 9 was cancelled by the customer.
-- 21 and 22 fill the hands of driver 6.
select pg_temp.add_order(n, 3) from generate_series(1, 9) as n;
select pg_temp.add_order(n, 4) from generate_series(21, 22) as n;
select pg_temp.accept(2, 40);
select pg_temp.accept(n) from unnest(array[3, 4, 5, 6, 7, 8, 21, 22]) as n;
select pg_temp.hand_over(5, 5);
select pg_temp.hand_over(6, 5, true);
select pg_temp.hand_over(21, 6);
select pg_temp.hand_over(22, 6);
update public.orders set status = 'cancelled' where id = pg_temp.order_id(9);
update public.drivers set is_available = false where profile_id = pg_temp.person(6);

create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-4000-8000-00000000000%s", "role": "authenticated"}', n), true) $$;
create function pg_temp.assign(n integer, driver integer, was_with integer default null) returns void language sql as $$
  select public.assign_order(pg_temp.order_id(n), pg_temp.person(driver), case when was_with is not null then pg_temp.person(was_with) end) $$;
create function pg_temp.release(n integer, driver integer) returns void language sql as $$
  select public.release_order(pg_temp.order_id(n), pg_temp.person(driver)) $$;
-- the admin saw the order as it is, or as the test says.
create function pg_temp.cancel(n integer, reason text default 'مفيش مندوب متاح', saw public.order_status default null, saw_driver integer default null)
returns void language sql as $$
  select public.admin_cancel_order(
    pg_temp.order_id(n), reason,
    coalesce(saw, (select o.status from public.orders as o where o.id = pg_temp.order_id(n))),
    case
      when saw is null then (select o.driver_id from public.orders as o where o.id = pg_temp.order_id(n))
      when saw_driver is not null then pg_temp.person(saw_driver)
    end
  ) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
-- how many orders and contacts of an order somebody reads.
create function pg_temp.reads(who integer, n integer) returns text language plpgsql as $$
declare
  target constant uuid := pg_temp.order_id(n);
  answer text;
begin
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  select format('orders %s, contacts %s', (select count(*) from public.orders where id = target), (select count(*) from public.order_contacts where order_id = target))
  into answer;
  perform set_config('role', 'postgres', true);
  return answer;
end;
$$;
create function pg_temp.reads_reason(who integer, n integer) returns bigint language plpgsql as $$
declare
  answer bigint;
begin
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  select count(*) into answer from public.order_cancel_reasons where order_id = pg_temp.order_id(n);
  perform set_config('role', 'postgres', true);
  return answer;
end;
$$;

-- giving an order to a driver

set local role authenticated;
select pg_temp.sign_in(2);
select lives_ok('select pg_temp.assign(3, 6)', 'an admin gives an order to a driver who is not available and has two already');
select results_eq(
  'select status::text, driver_id, driver_name, driver_phone from public.orders where id = pg_temp.order_id(3)',
  $$values ('driver_assigned'::text, pg_temp.person(6), 'Test 6'::text, '+201000000006'::text)$$, 'with the name and the phone of the driver'
);
select is_empty('select 1 from public.order_offers where order_id = pg_temp.order_id(3)', 'nobody else is offered it');
select lives_ok('select pg_temp.assign(3, 6)', 'pressing again is no error');
select results_eq(
  'select to_status::text, driver_id, actor_id from public.order_status_history where order_id = pg_temp.order_id(3) order by id offset 2',
  $$values ('driver_assigned'::text, pg_temp.person(6), pg_temp.person(2))$$, 'the history names the driver and the admin, once'
);
select throws_ok('select pg_temp.assign(4, 8)', 'P0001', 'driver_not_available', 'not to a suspended driver');
select throws_ok('select pg_temp.assign(4, 7)', 'P0001', 'driver_not_available', 'nor to one of another center');
select throws_ok('select pg_temp.assign(4, 3)', 'P0001', 'driver_not_available', 'nor to a merchant');
select throws_ok('select pg_temp.assign(4, 99)', 'P0001', 'driver_not_available', 'nor to nobody');
select throws_ok('select pg_temp.assign(1, 6)', 'P0001', 'order_changed', 'not before the store accepts');
select throws_ok('select pg_temp.assign(6, 6, 5)', 'P0001', 'order_changed', 'not after the store was paid');
select throws_ok('select pg_temp.assign(99, 6)', 'P0001', 'order_not_found', 'an order that does not exist');

-- from one driver to another

select throws_ok('select pg_temp.assign(5, 6)', 'P0001', 'order_changed', 'a driver took it while the admin was still calling another one');
select is((select driver_id from public.orders where id = pg_temp.order_id(5)), pg_temp.person(5), 'and keeps it');
select lives_ok('select pg_temp.assign(5, 6, 5)', 'an admin who knows who has it moves it');
select results_eq(
  'select to_status::text, driver_id, actor_id from public.order_status_history where order_id = pg_temp.order_id(5) order by id offset 3',
  $$values ('accepted'::text, pg_temp.person(5), pg_temp.person(2)), ('driver_assigned', pg_temp.person(6), pg_temp.person(2))$$,
  'the history has both steps'
);
reset role;
select is_empty('select 1 from public.order_offers where order_id = pg_temp.order_id(5)', 'it is not offered in between');
select is(pg_temp.reads(5, 5), 'orders 0, contacts 0', 'the first driver reads nothing of it any more');
select is(pg_temp.reads(6, 5), 'orders 1, contacts 1', 'the second one reads all of it');

-- back to the list

select pg_temp.hand_over(2, 5);
set local role authenticated;
select pg_temp.sign_in(2);
select throws_ok('select pg_temp.release(2, 6)', 'P0001', 'order_changed', 'not from a driver who does not have it');
select lives_ok('select pg_temp.release(2, 5)', 'an admin takes an order back');
select results_eq(
  'select status::text, driver_id, driver_name, driver_phone from public.orders where id = pg_temp.order_id(2)',
  $$values ('accepted'::text, null::uuid, null::text, null::text)$$, 'nobody has it'
);
select is(
  (select ready_at from public.order_offers where order_id = pg_temp.order_id(2)), now() - interval '20 minutes',
  'it is offered again, and the time of the store does not start again'
);
select is((select created_at from public.order_offers where order_id = pg_temp.order_id(2)), now(), 'the time of the drivers does');
select lives_ok('select pg_temp.release(2, 5)', 'pressing again is no error');
select throws_ok('select pg_temp.release(6, 5)', 'P0001', 'order_changed', 'not after the store was paid');
select throws_ok('select pg_temp.release(1, 5)', 'P0001', 'order_changed', 'nor before the store accepts');
select throws_ok('select pg_temp.release(99, 5)', 'P0001', 'order_not_found', 'an order that does not exist');

-- calling it off

select throws_ok($$select pg_temp.cancel(1, ' لا ')$$, 'P0001', 'reason_invalid', 'a reason of two letters');
select throws_ok('select pg_temp.cancel(1, null)', 'P0001', 'reason_invalid', 'no reason');
select throws_ok($$select pg_temp.cancel(1, repeat('ا', 301))$$, 'P0001', 'reason_invalid', 'a reason that is too long');
select lives_ok($$select pg_temp.cancel(1, '  المحل مبيردش ')$$, 'before the store answers');
select results_eq(
  'select o.status::text, r.reason from public.orders as o join public.order_cancel_reasons as r on r.order_id = o.id where o.id = pg_temp.order_id(1)',
  $$values ('cancelled'::text, 'المحل مبيردش'::text)$$, 'the reason is stored without the spaces'
);
select lives_ok($$select pg_temp.cancel(1, 'المحل مبيردش')$$, 'pressing again is no error');
select throws_ok('select pg_temp.cancel(1)', 'P0001', 'order_changed', 'the reason does not change');
select throws_ok($$select pg_temp.cancel(4, 'المحل مبيردش', 'pending')$$, 'P0001', 'order_changed', 'the store accepted while the admin was still writing');
select lives_ok('select pg_temp.cancel(4)', 'while it waits for a driver');
select is_empty('select 1 from public.order_offers where order_id = pg_temp.order_id(4)', 'nobody is offered it any more');
reset role;
select pg_temp.hand_over(7, 5);
set local role authenticated;
select throws_ok($$select pg_temp.cancel(7, 'مفيش مندوب متاح', 'accepted')$$, 'P0001', 'order_changed', 'a driver took it in the meantime');
select throws_ok($$select pg_temp.cancel(7, 'مفيش مندوب متاح', 'driver_assigned', 6)$$, 'P0001', 'order_changed', 'or another one than the admin knows');
select is((select status::text from public.orders where id = pg_temp.order_id(7)), 'driver_assigned', 'and keeps it');
select lives_ok('select pg_temp.cancel(7)', 'and while the driver is on the way to the store');
select throws_ok('select pg_temp.cancel(6)', 'P0001', 'order_changed', 'not after the driver paid');
select throws_ok('select pg_temp.cancel(9)', 'P0001', 'order_changed', 'the customer was faster');
select throws_ok('select pg_temp.cancel(99)', 'P0001', 'order_not_found', 'an order that does not exist');
reset role;
select is(pg_temp.reads(5, 7), 'orders 1, contacts 0', 'the driver sees that it is cancelled, and no phone or address');
-- the customer and the driver read the order and its history, and the reason may be about one of them.
select results_eq(
  'select o.status_reason, h.actor_id, h.reason from public.orders as o join public.order_status_history as h on h.order_id = o.id where o.id = pg_temp.order_id(7) order by h.id desc limit 1',
  $$values (null::text, pg_temp.person(2), null::text)$$, 'the history says who, and not why'
);
select is(pg_temp.reads_reason(3, 7), 1::bigint, 'the store reads why');
select is(pg_temp.reads_reason(2, 7), 1::bigint, 'and an admin');
select is(pg_temp.reads_reason(1, 7), 0::bigint, 'the customer does not');
select is(pg_temp.reads_reason(5, 7), 0::bigint, 'nor the driver');
select is(pg_temp.reads_reason(4, 7), 0::bigint, 'nor another store');
set local role authenticated;
select pg_temp.sign_in(2);
select throws_ok($$insert into public.order_cancel_reasons (order_id, reason) values (pg_temp.order_id(8), 'لأ')$$, '42501', null, 'nobody writes a reason past the function');
reset role;

-- who

create function pg_temp.try_all(who integer) returns text[] language plpgsql as $$
declare
  answers text[] := '{}';
  statement text;
begin
  perform pg_temp.sign_in(who);
  foreach statement in array array['assign(8, 6)', 'release(3, 6)', 'cancel(8)'] loop
    begin
      execute 'select pg_temp.' || statement;
      answers := answers || 'done'::text;
    exception when others then
      answers := answers || sqlerrm;
    end;
  end loop;
  return answers;
end;
$$;
grant execute on function pg_temp.try_all(integer) to authenticated;
set local role authenticated;
select is(pg_temp.try_all(1), array['not_allowed', 'not_allowed', 'not_allowed'], 'not the customer');
select is(pg_temp.try_all(3), array['not_allowed', 'not_allowed', 'not_allowed'], 'not the store');
select is(pg_temp.try_all(6), array['not_allowed', 'not_allowed', 'not_allowed'], 'not the driver');
select is(pg_temp.try_all(9), array['not_allowed', 'not_allowed', 'not_allowed'], 'not a suspended admin');
set local role anon;
select throws_ok('select pg_temp.assign(8, 6)', '42501', null, 'guests assign nothing');
select throws_ok('select pg_temp.release(3, 6)', '42501', null, 'nor take back');
select throws_ok($$select public.admin_cancel_order(pg_temp.order_id(8), 'سبب', 'accepted')$$, '42501', null, 'nor cancel');
reset role;

select * from finish();
rollback;
