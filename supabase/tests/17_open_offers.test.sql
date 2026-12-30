-- what drivers and craftsmen see before they accept.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

-- 1 is a customer, 2 an admin, 3 owns store 3, 5 and 6 are drivers, 7 a plumber, 8 a painter.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 8) as n;
update public.profiles as p
set full_name = 'Test', status = 'active', role = t.role::public.app_role
from (values (1, 'customer'), (2, 'admin'), (3, 'merchant'), (5, 'driver'), (6, 'driver'), (7, 'craftsman'), (8, 'craftsman')) as t (n, role)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select c.id, z.name_ar, z.name_en, 1500
from public.centers as c, (values ('الحمراء', 'test-customer-zone'), ('المحطة', 'test-store-zone')) as z (name_ar, name_en)
where c.slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select '00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-000000000003',
  s.id, z.center_id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
from public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-store-zone';
insert into public.drivers (profile_id, center_id, is_available, free_until)
select format('00000000-0000-4000-8000-00000000000%s', n)::uuid, c.id, true, now() + interval '1 month'
from generate_series(5, 6) as n, public.centers as c where c.slug = 'el-qusiya';
insert into public.craftsmen (profile_id, center_id, is_available)
select format('00000000-0000-4000-8000-00000000000%s', n)::uuid, c.id, true
from generate_series(7, 8) as n, public.centers as c where c.slug = 'el-qusiya';
-- without a price no subscription ends.
update public.platform_settings set subscription_cents = 10000;
insert into public.craftsman_subscriptions (craftsman_id, ends_at) select profile_id, now() + interval '1 month' from public.craftsmen;
insert into public.craftsman_trades (craftsman_id, trade_id)
select c.id::uuid, t.id
from (values ('00000000-0000-4000-8000-000000000007', 'plumber'), ('00000000-0000-4000-8000-000000000008', 'painter')) as c (id, trade)
join public.trades as t on t.slug = c.trade;

create function pg_temp.order_id(n integer) returns uuid language sql as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid;
$$;
create function pg_temp.request_id(n integer) returns uuid language sql as $$
  select format('00000000-0000-4000-d000-%s', lpad(n::text, 12, '0'))::uuid;
$$;
create function pg_temp.accepted_order(n integer) returns void language sql as $$
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
    zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
  )
  select pg_temp.order_id(n), '00000000-0000-4000-8000-000000000001', s.id, s.center_id, z.id,
    'منى علي', s.name, s.phone, s.address, z.name_ar, z.name_en, false, 20000, 20000, 1500
  from public.stores as s, public.zones as z
  where s.id = '00000000-0000-4000-9000-000000000003' and z.name_en = 'test-customer-zone';
  insert into public.order_payments (order_id, gross_cents, wallet_cents, cash_due_cents)
  values (pg_temp.order_id(n), 21500, 3000, 18500);
  update public.orders set status = 'accepted', prep_minutes = 20 where id = pg_temp.order_id(n);
$$;
create function pg_temp.assign_order(n integer, driver integer) returns void language sql as $$
  update public.orders
  set status = 'driver_assigned', driver_id = format('00000000-0000-4000-8000-00000000000%s', driver)::uuid
  where id = pg_temp.order_id(n);
$$;
create function pg_temp.add_service(n integer, timing text) returns void language sql as $$
  insert into public.service_requests (
    id, customer_id, center_id, zone_id, trade_id, zone_name_ar, zone_name_en,
    trade_name_ar, trade_name_en, description, timing, scheduled_on, scheduled_period
  )
  select pg_temp.request_id(n), '00000000-0000-4000-8000-000000000001', z.center_id, z.id, t.id,
    z.name_ar, z.name_en, t.name_ar, t.name_en, 'حنفية بتنقط', timing::public.service_timing,
    case when timing = 'scheduled' then (now() at time zone 'Africa/Cairo')::date + 1 + n end,
    case when timing = 'scheduled' then 'morning'::public.day_period end
  from public.zones as z, public.trades as t where z.name_en = 'test-customer-zone' and t.slug = 'plumber';
  insert into public.service_request_photos (request_id, photo_path) values (pg_temp.request_id(n), 'service_photo/1.webp');
$$;
insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at) values
  ('service_photo/1.webp', 'service_photo', '00000000-0000-4000-8000-000000000001', 'image/webp', 1, now());

-- the offers that profile n sees after a change, which is then undone. orders and requests they see are counted too.
create function pg_temp.sees_after(n integer, change text default 'select 1') returns text language plpgsql as $$
begin
  execute change;
  perform set_config('request.jwt.claims', format('{"sub": "00000000-0000-4000-8000-00000000000%s", "role": "authenticated"}', n), true);
  perform set_config('role', 'authenticated', true);
  raise exception using errcode = 'TS001', message = format(
    'offers %s, orders %s, jobs %s, photos %s, requests %s',
    (select count(*) from public.order_offers), (select count(*) from public.orders),
    (select count(*) from public.service_request_offers), (select count(distinct request_id) from public.service_request_photos),
    (select count(*) from public.service_requests)
  );
exception when sqlstate 'TS001' then
  return sqlerrm;
end;
$$;

-- the copies follow the status

select pg_temp.accepted_order(1);
select results_eq(
  'select store_name, store_zone_en, zone_en, pay_store_cents, collect_cents, earn_cents, prep_minutes::integer from public.order_offers',
  $$values ('مشويات', 'test-store-zone', 'test-customer-zone', 20000, 18500, 1500, 20)$$,
  'an accepted order is offered with its places and amounts'
);
select pg_temp.assign_order(1, 6);
select is_empty('select order_id from public.order_offers', 'a taken order is not offered');
update public.orders set status = 'accepted', driver_id = null where id = pg_temp.order_id(1);
select is((select count(*) from public.order_offers), 1::bigint, 'an order that an admin returns is offered again');
update public.orders set status = 'cancelled' where id = pg_temp.order_id(1);
select is_empty('select order_id from public.order_offers', 'a cancelled order is not offered');

select columns_are(
  'public', 'order_offers', array[
    'order_id', 'center_id', 'store_name', 'store_name_en', 'store_zone_ar', 'store_zone_en', 'zone_ar', 'zone_en',
    'pay_store_cents', 'collect_cents', 'earn_cents', 'prep_minutes', 'created_at', 'ready_at'
  ], 'an offer says nothing about the customer but the zone'
);
select columns_are(
  'public', 'service_request_offers', array[
    'request_id', 'center_id', 'trade_id', 'zone_ar', 'zone_en', 'description', 'timing', 'scheduled_on', 'scheduled_period', 'created_at', 'expires_at'
  ], 'an offered job says nothing about the customer but the zone and the problem'
);

-- drivers

select pg_temp.accepted_order(2);
select is(pg_temp.sees_after(5), 'offers 1, orders 0, jobs 0, photos 0, requests 0', 'an available driver sees the offer, not the order');
select is(
  pg_temp.sees_after(5, $$update public.drivers set center_id = (select id from public.centers where slug = 'manfalut')$$),
  'offers 0, orders 0, jobs 0, photos 0, requests 0', 'a driver of another center does not'
);
select is(
  pg_temp.sees_after(5, 'update public.drivers set is_available = false'),
  'offers 0, orders 0, jobs 0, photos 0, requests 0', 'nor one who is not available'
);
select is(
  pg_temp.sees_after(5, $$update public.profiles set status = 'suspended' where role = 'driver'$$),
  'offers 0, orders 0, jobs 0, photos 0, requests 0', 'nor one who is suspended'
);
select is(pg_temp.sees_after(1), 'offers 0, orders 2, jobs 0, photos 0, requests 0', 'a customer sees no offers');
select is(pg_temp.sees_after(3), 'offers 0, orders 2, jobs 0, photos 0, requests 0', 'nor does a merchant');

select pg_temp.accepted_order(3);
select pg_temp.accepted_order(4);
select pg_temp.assign_order(3, 5);
select is(
  pg_temp.sees_after(5), 'offers 2, orders 1, jobs 0, photos 0, requests 0', 'a driver with one open order still sees offers'
);
select is(
  pg_temp.sees_after(5, 'select pg_temp.assign_order(4, 5)'),
  'offers 0, orders 2, jobs 0, photos 0, requests 0', 'a driver with two open orders is full'
);
select is(
  pg_temp.sees_after(5, 'select pg_temp.assign_order(4, 5); update public.centers set max_open_orders_per_driver = 3'),
  'offers 1, orders 2, jobs 0, photos 0, requests 0', 'unless the center allows three'
);

update public.drivers set free_until = now() - interval '1 day' where profile_id = '00000000-0000-4000-8000-000000000005';
insert into public.wallet_entries (profile_id, type, amount_cents, reason, created_by) values
  ('00000000-0000-4000-8000-000000000005', 'adjustment', 599, 'test', '00000000-0000-4000-8000-000000000002');
select is(
  pg_temp.sees_after(5), 'offers 0, orders 1, jobs 0, photos 0, requests 0', 'after the free period the wallet has to cover the order in hand and the next one'
);
select is(
  pg_temp.sees_after(5, $$insert into public.wallet_entries (profile_id, type, amount_cents, reason, created_by) values
    ('00000000-0000-4000-8000-000000000005', 'adjustment', 1, 'test', '00000000-0000-4000-8000-000000000002')$$),
  'offers 2, orders 1, jobs 0, photos 0, requests 0', 'and exactly the two fees are enough'
);
select is(
  pg_temp.sees_after(5, $$insert into public.wallet_entries (profile_id, type, amount_cents, reason, created_by) values
      ('00000000-0000-4000-8000-000000000005', 'adjustment', -5000, 'test', '00000000-0000-4000-8000-000000000002');
    update public.drivers set free_until = now() + interval '1 day'$$),
  'offers 2, orders 1, jobs 0, photos 0, requests 0', 'in the free period the wallet does not matter'
);

-- craftsmen

select pg_temp.add_service(1, 'now');
select pg_temp.add_service(2, 'scheduled');
select is(
  pg_temp.sees_after(7), 'offers 0, orders 0, jobs 2, photos 2, requests 0',
  'an available craftsman sees the jobs of the trade with their photos, not the requests'
);
select is(pg_temp.sees_after(8), 'offers 0, orders 0, jobs 0, photos 0, requests 0', 'a craftsman of another trade does not');
select is(pg_temp.sees_after(2), 'offers 2, orders 4, jobs 2, photos 2, requests 2', 'an admin sees every offer and job');
select is(
  pg_temp.sees_after(7, $$update public.craftsmen set center_id = (select id from public.centers where slug = 'manfalut')$$),
  'offers 0, orders 0, jobs 0, photos 0, requests 0', 'nor one of another center'
);
select is(
  pg_temp.sees_after(7, 'update public.craftsmen set is_available = false'),
  'offers 0, orders 0, jobs 0, photos 0, requests 0', 'nor one who is not available'
);
select is(
  pg_temp.sees_after(7, $$update public.craftsman_subscriptions set status = 'expired'$$),
  'offers 0, orders 0, jobs 0, photos 0, requests 0', 'nor one whose subscription expired'
);
select is(
  pg_temp.sees_after(7, $$update public.craftsman_subscriptions set ends_at = now() - interval '1 minute'$$),
  'offers 0, orders 0, jobs 0, photos 0, requests 0', 'even before the nightly job marks it as expired'
);
select is(
  pg_temp.sees_after(7, $$update public.profiles set status = 'suspended' where role = 'craftsman'$$),
  'offers 0, orders 0, jobs 0, photos 0, requests 0', 'nor one who is suspended'
);
select is(pg_temp.sees_after(5), 'offers 0, orders 1, jobs 0, photos 0, requests 0', 'a driver sees no jobs');
select is(pg_temp.sees_after(3), 'offers 0, orders 4, jobs 0, photos 0, requests 0', 'nor does a merchant see them');

update public.service_requests set status = 'accepted', craftsman_id = '00000000-0000-4000-8000-000000000007'
where id = pg_temp.request_id(1);
select pg_temp.add_service(3, 'now');
select is(
  pg_temp.sees_after(7), 'offers 0, orders 0, jobs 1, photos 2, requests 1',
  'a craftsman with a job for now sees only scheduled ones, and keeps the photos of the accepted one'
);
select is(
  pg_temp.sees_after(7, 'update public.centers set max_open_now_jobs = 2'),
  'offers 0, orders 0, jobs 2, photos 3, requests 1', 'unless the center allows two'
);
insert into public.craftsman_trades (craftsman_id, trade_id)
select '00000000-0000-4000-8000-000000000008', id from public.trades where slug = 'plumber';
select is(
  pg_temp.sees_after(8), 'offers 0, orders 0, jobs 2, photos 2, requests 0',
  'an accepted job and its photos are gone for the other craftsmen'
);
update public.service_requests set status = 'pending', craftsman_id = null where id = pg_temp.request_id(1);
select is(
  pg_temp.sees_after(8), 'offers 0, orders 0, jobs 3, photos 3, requests 0', 'a job that an admin returns is offered again'
);
update public.service_requests set status = 'cancelled' where id = pg_temp.request_id(1);
select is(
  pg_temp.sees_after(8), 'offers 0, orders 0, jobs 2, photos 2, requests 0', 'a cancelled job is not offered'
);

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select throws_ok('delete from public.order_offers', '42501', null, 'a driver cannot remove an offer');
select throws_ok('delete from public.service_request_offers', '42501', null, 'nor a job');
reset role;

select * from finish();
rollback;
