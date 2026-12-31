begin;
create extension if not exists pgtap with schema extensions;
select plan(46);

-- 1 is a customer, 2 an admin, 3 owns store 3 (a restaurant), 4 store 4 (a supermarket), 5 is a driver,
-- 6 a suspended merchant with store 6.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 6) as n;
update public.profiles as p
set full_name = 'Test', role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'customer', 'active'), (2, 'admin', 'active'), (3, 'merchant', 'active'), (4, 'merchant', 'active'),
  (5, 'driver', 'active'), (6, 'merchant', 'suspended')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', t.n)::uuid, format('00000000-0000-4000-8000-00000000000%s', t.n)::uuid,
  s.id, z.center_id, z.id, 'محل', '01012345678', 'شارع الجيش'
from (values (3, 'restaurants'), (4, 'supermarket'), (6, 'restaurants')) as t (n, section)
join public.sections as s on s.slug = t.section
cross join public.zones as z where z.name_en = 'test-zone';

create function pg_temp.order_id(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.add_order(n integer, store integer) returns void language sql as $$
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
    zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
  )
  select pg_temp.order_id(n), '00000000-0000-4000-8000-000000000001', s.id, s.center_id, s.zone_id, 'منى علي', s.name, s.phone, s.address,
    'منطقة', 'Area', sec.is_returnable, 20000, 20000, 1500
  from public.stores as s join public.sections as sec on sec.id = s.section_id
  where s.id = format('00000000-0000-4000-9000-00000000000%s', store)::uuid;
  insert into public.order_payments (order_id, gross_cents, cash_due_cents) values (pg_temp.order_id(n), 21500, 21500);
  insert into public.order_contacts (order_id, phone, address_label, street)
  values (pg_temp.order_id(n), '+201000000001', 'البيت', 'شارع الجيش');
$$;
-- to a failed delivery.
create function pg_temp.fail_order(n integer) returns void language plpgsql as $$
begin
  update public.orders set status = 'accepted', prep_minutes = 10 where id = pg_temp.order_id(n);
  update public.orders set status = 'driver_assigned', driver_id = '00000000-0000-4000-8000-000000000005' where id = pg_temp.order_id(n);
  update public.orders set status = 'picked_up' where id = pg_temp.order_id(n);
  update public.orders set status = 'failed', failure = 'absent' where id = pg_temp.order_id(n);
end;
$$;
select pg_temp.add_order(n, 3) from generate_series(1, 5) as n;
select pg_temp.add_order(n, 4) from generate_series(11, 13) as n;
select pg_temp.add_order(21, 6);
update public.orders set status = 'cancelled' where id = pg_temp.order_id(3);
select pg_temp.fail_order(5);
select pg_temp.fail_order(12);
update public.orders set status = 'accepted', prep_minutes = 10 where id = pg_temp.order_id(13);
update public.orders set status = 'driver_assigned', driver_id = '00000000-0000-4000-8000-000000000005' where id = pg_temp.order_id(13);
update public.orders set status = 'picked_up' where id = pg_temp.order_id(13);

create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-4000-8000-00000000000%s", "role": "authenticated"}', n), true) $$;
create function pg_temp.accept(n integer, minutes integer default 20) returns void language sql as $$
  select public.accept_order(pg_temp.order_id(n), minutes) $$;
create function pg_temp.reject(n integer, reason text default 'الأصناف خلصت') returns void language sql as $$
  select public.reject_order(pg_temp.order_id(n), reason) $$;
create function pg_temp.back(n integer) returns void language sql as $$ select public.confirm_return(pg_temp.order_id(n)) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- accepting

set local role authenticated;
select pg_temp.sign_in(3);
select throws_ok('select pg_temp.accept(1, 4)', 'P0001', 'prep_time_invalid', 'four minutes are too few');
select throws_ok('select pg_temp.accept(1, 181)', 'P0001', 'prep_time_invalid', 'more than three hours are too many');
select throws_ok('select pg_temp.accept(1, null)', 'P0001', 'prep_time_invalid', 'a time is needed');
select lives_ok('select pg_temp.accept(1)', 'a merchant accepts an order');
select results_eq(
  'select status::text, prep_minutes::integer, accepted_at is not null from public.orders where id = pg_temp.order_id(1)',
  $$values ('accepted'::text, 20, true)$$, 'with the time it takes'
);
select lives_ok('select pg_temp.accept(1)', 'pressing again is no error');
select results_eq(
  $$select to_status::text, actor_id from public.order_status_history where order_id = pg_temp.order_id(1) order by id$$,
  $$values ('pending'::text, null::uuid), ('accepted', '00000000-0000-4000-8000-000000000003')$$,
  'the history names the merchant, once'
);
select throws_ok('select pg_temp.accept(1, 30)', 'P0001', 'order_changed', 'but the time does not change');
select throws_ok('select pg_temp.reject(1)', 'P0001', 'order_changed', 'nor is an accepted order rejected');
select throws_ok('select pg_temp.accept(3)', 'P0001', 'order_changed', 'the customer cancelled it');
select throws_ok('select pg_temp.accept(11)', 'P0001', 'order_not_found', 'an order of another store');
select throws_ok('select pg_temp.accept(99)', 'P0001', 'order_not_found', 'an order that does not exist');

-- rejecting

select throws_ok($$select pg_temp.reject(2, '  أ  ')$$, 'P0001', 'reason_invalid', 'a reason of one letter');
select throws_ok($$select pg_temp.reject(2, null)$$, 'P0001', 'reason_invalid', 'no reason');
select throws_ok($$select pg_temp.reject(2, repeat('ا', 301))$$, 'P0001', 'reason_invalid', 'a reason that is too long');
select lives_ok($$select pg_temp.reject(2, '  الأصناف خلصت ')$$, 'a merchant rejects an order');
select results_eq(
  'select status::text, status_reason from public.orders where id = pg_temp.order_id(2)',
  $$values ('rejected'::text, 'الأصناف خلصت'::text)$$, 'the reason is stored without the spaces'
);
select lives_ok('select pg_temp.reject(2)', 'pressing again is no error');
select throws_ok('select pg_temp.accept(2)', 'P0001', 'order_changed', 'a rejected order is final');
select throws_ok('select pg_temp.reject(11)', 'P0001', 'order_not_found', 'nor an order of another store');

-- what a merchant sees

select is_empty('select * from public.order_contacts', 'no phone or address of a customer');
select is_empty('select * from public.order_payments', 'no coupon and no wallet');
select is(
  (select count(*)::integer from public.orders where store_id <> '00000000-0000-4000-9000-000000000003'), 0, 'no orders of other stores'
);

-- returns

select throws_ok('select pg_temp.back(5)', 'P0001', 'order_changed', 'nothing comes back to a restaurant');
select throws_ok('select pg_temp.back(12)', 'P0001', 'order_not_found', 'nor from another store');
select pg_temp.sign_in(4);
select throws_ok('select pg_temp.back(13)', 'P0001', 'order_changed', 'an order that is still on its way');
select lives_ok('select pg_temp.back(12)', 'a supermarket has the items back');
select ok((select returned_at is not null from public.orders where id = pg_temp.order_id(12)), 'and says when');
reset role;
update public.orders set returned_at = '2026-12-01 10:00+00' where id = pg_temp.order_id(12);
set local role authenticated;
select lives_ok('select pg_temp.back(12)', 'pressing again is no error');
select is((select returned_at from public.orders where id = pg_temp.order_id(12)), '2026-12-01 10:00+00'::timestamptz, 'and keeps the time');
reset role;
select results_eq(
  'select status::text from public.orders where id in (pg_temp.order_id(4), pg_temp.order_id(11)) order by id',
  array['pending', 'pending'], 'nobody touched the other orders'
);
select results_eq(
  'select prep_minutes::integer, pay_store_cents from public.order_offers where order_id = pg_temp.order_id(1)',
  'values (20, 20000)', 'drivers see the accepted order'
);

-- who

create function pg_temp.try_all(who integer, n integer) returns text[] language plpgsql as $$
declare
  answers text[] := '{}';
  statement text;
begin
  perform pg_temp.sign_in(who);
  foreach statement in array array['accept', 'reject', 'back'] loop
    begin
      execute format('select pg_temp.%s(%s)', statement, n);
      answers := answers || 'done'::text;
    exception when others then
      answers := answers || sqlerrm;
    end;
  end loop;
  return answers;
end;
$$;
grant execute on function pg_temp.try_all(integer, integer) to authenticated;
set local role authenticated;
select is(pg_temp.try_all(6, 21), array['not_allowed', 'not_allowed', 'not_allowed'], 'not a suspended merchant');
select is(pg_temp.try_all(1, 4), array['not_allowed', 'not_allowed', 'not_allowed'], 'not the customer');
select is(pg_temp.try_all(5, 4), array['not_allowed', 'not_allowed', 'not_allowed'], 'not a driver');
select is(pg_temp.try_all(2, 4), array['not_allowed', 'not_allowed', 'not_allowed'], 'not an admin: they have their own functions');
set local role anon;
select throws_ok('select pg_temp.accept(4)', '42501', null, 'guests accept nothing');
select throws_ok('select pg_temp.reject(4)', '42501', null, 'nor reject');
select throws_ok('select pg_temp.back(4)', '42501', null, 'nor confirm');
reset role;

-- a driver takes it before the merchant presses again

update public.orders set status = 'driver_assigned', driver_id = '00000000-0000-4000-8000-000000000005' where id = pg_temp.order_id(1);
set local role authenticated;
select pg_temp.sign_in(3);
select lives_ok('select pg_temp.accept(1)', 'the answer to the first press got lost, and it had worked');
select is((select status::text from public.orders where id = pg_temp.order_id(1)), 'driver_assigned', 'the driver stays');
reset role;

-- realtime

select results_eq(
  $$select format('%s.%s', schemaname, tablename) collate "default" from pg_publication_tables where pubname = 'supabase_realtime' order by 1$$,
  array['public.order_offers', 'public.orders', 'public.prescription_requests', 'public.service_request_offers', 'public.service_requests'],
  'realtime sends changes of orders, prescriptions, requests for craftsmen and offers only'
);

-- the functions of test-orders.sql and test-months.sql

select ok(
  not has_function_privilege('authenticated', 'public.close_test_month(text)', 'execute')
  and not has_function_privilege('anon', 'public.close_test_month(text)', 'execute')
  and not has_function_privilege('authenticated', 'public.create_test_order(text, text)', 'execute')
  and not has_function_privilege('anon', 'public.create_test_order(text, text)', 'execute'),
  'users cannot make test orders, nor end a month'
);
select ok(
  not has_function_privilege('authenticated', 'public.move_test_order(bigint, public.order_status, text)', 'execute')
  and not has_function_privilege('anon', 'public.move_test_order(bigint, public.order_status, text)', 'execute'),
  'nor move them'
);
insert into public.store_categories (id, store_id, name)
values ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-9000-000000000003', 'فئة');
insert into public.products (store_id, category_id, name, sale_unit, price_cents) values
  ('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-a000-000000000003', 'كفتة', 'piece', 12000),
  ('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-a000-000000000003', 'كباب', 'kg', 48000);
set local role service_role;
select lives_ok(
  $$select public.create_test_order('+201000000003', '+201000000001')$$, 'the script makes an order out of the items of the store'
);
select throws_ok(
  $$select public.create_test_order('+201000000004', '+201000000001')$$, 'P0001', 'store_has_no_items', 'a store without items gets none'
);

select * from finish();
rollback;
