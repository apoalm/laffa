-- requests for craftsmen, and orders that start from a prescription.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

-- 1 and 2 are customers, 3 and 4 own pharmacies 3 and 4, 5 and 6 are craftsmen, 7 an admin, 8 a driver.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 8) as n;
update public.profiles as p
set full_name = 'Test', status = 'active', role = t.role::public.app_role
from (values
  (1, 'customer'), (2, 'customer'), (3, 'merchant'), (4, 'merchant'),
  (5, 'craftsman'), (6, 'craftsman'), (7, 'admin'), (8, 'driver')
) as t (n, role)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', n)::uuid, format('00000000-0000-4000-8000-00000000000%s', n)::uuid,
  s.id, z.center_id, z.id, 'صيدلية', '01012345678', 'شارع الجيش'
from generate_series(3, 4) as n, public.sections as s, public.zones as z
where s.slug = 'pharmacies' and z.name_en = 'test-zone';
insert into public.craftsmen (profile_id, center_id)
select format('00000000-0000-4000-8000-00000000000%s', n)::uuid, c.id
from generate_series(5, 6) as n, public.centers as c where c.slug = 'el-qusiya';
insert into public.craftsman_subscriptions (craftsman_id, ends_at)
select profile_id, now() + interval '2 months' from public.craftsmen;
insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at) values
  ('service_photo/1.webp', 'service_photo', '00000000-0000-4000-8000-000000000001', 'image/webp', 1, now()),
  ('prescription/1.webp', 'prescription', '00000000-0000-4000-8000-000000000001', 'image/webp', 1, now());

-- service requests

create function pg_temp.add_service(n integer, timing text default 'scheduled') returns uuid language plpgsql as $$
declare
  new_id constant uuid := format('00000000-0000-4000-d000-%s', lpad(n::text, 12, '0'))::uuid;
begin
  insert into public.service_requests (
    id, customer_id, center_id, zone_id, trade_id, zone_name_ar, zone_name_en,
    trade_name_ar, trade_name_en, description, timing, scheduled_on, scheduled_period
  )
  select new_id, '00000000-0000-4000-8000-000000000001', z.center_id, z.id, t.id, z.name_ar, z.name_en,
    t.name_ar, t.name_en, 'حنفية المطبخ بتنقط', timing::public.service_timing,
    case when timing = 'scheduled' then date '2027-01-10' end,
    case when timing = 'scheduled' then 'afternoon'::public.day_period end
  from public.zones as z, public.trades as t where z.name_en = 'test-zone' and t.slug = 'plumber';
  insert into public.service_request_contacts (request_id, customer_name, phone, address_label, street)
  values (new_id, 'منى علي', '+201000000001', 'البيت', 'شارع الجيش');
  return new_id;
end;
$$;

create function pg_temp.move_service(request_id uuid, target text) returns void language sql as $$
  update public.service_requests set
    status = target::public.service_status,
    craftsman_id = case
      when target = 'pending' then null
      when target = 'cancelled' then craftsman_id
      else coalesce(craftsman_id, '00000000-0000-4000-8000-000000000005'::uuid)
    end,
    quote_cents = case
      when target in ('pending', 'accepted') then null
      when target = 'cancelled' then quote_cents
      else 35000
    end,
    completed_at = case when target = 'completed' then now() end
  where id = request_id;
$$;

create temp table service_paths (status text primary key, steps text[]);
insert into service_paths values
  ('pending', '{}'), ('accepted', '{accepted}'), ('quoted', '{accepted,quoted}'), ('approved', '{accepted,quoted,approved}'),
  ('completed', '{accepted,quoted,approved,completed}'), ('rejected_after_quote', '{accepted,quoted,rejected_after_quote}'),
  ('cancelled', '{cancelled}');

create function pg_temp.try_service(origin text, target text) returns text language plpgsql as $$
declare
  request_id uuid;
  step text;
begin
  request_id := pg_temp.add_service(900);
  foreach step in array (select p.steps from service_paths as p where p.status = origin) loop
    perform pg_temp.move_service(request_id, step);
  end loop;
  begin
    perform pg_temp.move_service(request_id, target);
  exception when sqlstate 'P0001' then
    raise exception using errcode = 'TS001', message = sqlerrm;
  end;
  raise exception using errcode = 'TS001', message = 'moved';
exception when sqlstate 'TS001' then
  return sqlerrm;
end;
$$;
create temp table service_transitions as
select a.status as origin, b.status as target, pg_temp.try_service(a.status, b.status) as result
from service_paths as a join service_paths as b on b.status <> a.status;

select results_eq(
  $$select origin || ' > ' || target from service_transitions where result = 'moved' order by 1$$,
  array[
    'accepted > cancelled', 'accepted > pending', 'accepted > quoted',
    'approved > cancelled', 'approved > completed',
    'pending > accepted', 'pending > cancelled',
    'quoted > approved', 'quoted > cancelled', 'quoted > rejected_after_quote'
  ], 'a service request moves only along these ten steps'
);
select results_eq(
  $$select result, count(*) from service_transitions where result <> 'moved' group by result$$,
  $$values ('invalid_status_transition', 32::bigint)$$, 'every other step of a service request is refused'
);

select pg_temp.add_service(1);
insert into public.service_request_photos (request_id, photo_path) values
  ('00000000-0000-4000-d000-000000000001', 'service_photo/1.webp');
select throws_ok(
  $$update public.service_requests set scheduled_period = null where id = '00000000-0000-4000-d000-000000000001'$$,
  '23514', null, 'a scheduled request has a day and a period'
);
select throws_ok(
  $$update public.service_requests set timing = 'now' where id = '00000000-0000-4000-d000-000000000001'$$,
  '23514', null, 'a request for now has no day'
);
select pg_temp.move_service('00000000-0000-4000-d000-000000000001', 'accepted');
select throws_ok(
  $$update public.service_requests set status = 'quoted' where id = '00000000-0000-4000-d000-000000000001'$$,
  '23514', null, 'a quote has a price'
);

select pg_temp.add_service(2);
select throws_ok(
  $$select pg_temp.move_service('00000000-0000-4000-d000-000000000002', 'accepted')$$,
  '23505', null, 'a craftsman takes one request for the same day and period'
);
select pg_temp.move_service('00000000-0000-4000-d000-000000000001', 'cancelled');
select is(
  (select cancelled_from::text from public.service_requests where id = '00000000-0000-4000-d000-000000000001'),
  'accepted', 'a cancelled request remembers how far it went'
);
select lives_ok(
  $$select pg_temp.move_service('00000000-0000-4000-d000-000000000002', 'accepted')$$, 'the period is free again after the first one ends'
);
select throws_ok(
  'delete from public.service_request_status_history', 'P0001', 'row_is_final', 'the history of a request cannot be deleted'
);

-- who reads what of request 3, which has a photo

select pg_temp.add_service(3, 'now');
insert into public.service_request_photos (request_id, photo_path) values
  ('00000000-0000-4000-d000-000000000003', 'service_photo/1.webp');
create function pg_temp.sees_service() returns text language sql as $$
  select row(
    (select count(*) from public.service_requests where id = '00000000-0000-4000-d000-000000000003'),
    (select count(*) from public.service_request_status_history where request_id = '00000000-0000-4000-d000-000000000003') > 0,
    (select count(*) from public.service_request_photos where request_id = '00000000-0000-4000-d000-000000000003'),
    (select count(*) from public.service_request_contacts where request_id = '00000000-0000-4000-d000-000000000003')
  )::text;
$$;
grant execute on function pg_temp.sees_service() to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(pg_temp.sees_service(), '(1,t,1,1)', 'a customer reads their whole request');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select is(pg_temp.sees_service(), '(0,f,0,0)', 'another customer reads nothing');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';
select is(pg_temp.sees_service(), '(1,t,1,1)', 'an admin reads the whole request');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(
  (select count(*) from public.service_requests where id = '00000000-0000-4000-d000-000000000003'),
  0::bigint, 'a craftsman does not read a request before accepting it'
);
reset role;

set local request.jwt.claims = '';
select pg_temp.move_service('00000000-0000-4000-d000-000000000003', 'accepted');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.sees_service(), '(1,t,1,1)', 'the craftsman of the request reads the phone and address');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000006", "role": "authenticated"}';
select is(pg_temp.sees_service(), '(0,f,0,0)', 'another craftsman reads nothing');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  'select profile_id from public.craftsmen', array['00000000-0000-4000-8000-000000000005'::uuid],
  'a customer sees the craftsman who accepted, and no other'
);
select is_empty('select craftsman_id from public.craftsman_subscriptions', 'a customer does not see the subscription');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select is_empty('select profile_id from public.craftsmen', 'a customer without a request sees no craftsman');
reset role;

set local request.jwt.claims = '';
select pg_temp.move_service('00000000-0000-4000-d000-000000000003', 'quoted');
select pg_temp.move_service('00000000-0000-4000-d000-000000000003', 'approved');
select pg_temp.move_service('00000000-0000-4000-d000-000000000003', 'completed');
select is(
  (select completed_jobs from public.craftsmen where profile_id = '00000000-0000-4000-8000-000000000005'), 1,
  'a completed request counts for the craftsman'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.sees_service(), '(1,t,0,0)', 'after the job the craftsman loses the photos, the name, the phone and the address');
select throws_ok('update public.service_requests set quote_cents = 1', '42501', null, 'a craftsman does not write to requests directly');
reset role;

-- the craftsman of a request that ended another way, or who was suspended

set local request.jwt.claims = '';
select pg_temp.add_service(4, 'now');
select pg_temp.move_service('00000000-0000-4000-d000-000000000004', 'accepted');
select pg_temp.add_service(5, 'now');
select pg_temp.move_service('00000000-0000-4000-d000-000000000005', 'accepted');
select pg_temp.move_service('00000000-0000-4000-d000-000000000005', 'quoted');
select pg_temp.move_service('00000000-0000-4000-d000-000000000005', 'rejected_after_quote');
create function pg_temp.contacts() returns text language sql as $$
  select string_agg(right(r.id::text, 1) || ':' || (select count(*) from public.service_request_contacts as c where c.request_id = r.id), ' ' order by r.id)
  from public.service_requests as r where right(r.id::text, 1) in ('1', '4', '5');
$$;
grant execute on function pg_temp.contacts() to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.contacts(), '1:0 4:1 5:0', 'a cancelled or refused request hides the phone and address, an open one shows them');
reset role;
set local request.jwt.claims = '';
update public.profiles set status = 'suspended' where id = '00000000-0000-4000-8000-000000000005';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.contacts(), null, 'a suspended craftsman loses the open request');
reset role;
set local request.jwt.claims = '';
select throws_ok(
  $$update public.service_requests set completed_at = now() where id = '00000000-0000-4000-d000-000000000004'$$,
  '23514', null, 'only a completed request has a time of completion'
);
update public.trades set is_active = false where slug = 'plumber';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(
  (select trade_name_en from public.service_requests where id = '00000000-0000-4000-d000-000000000004'), 'Plumber',
  'a request keeps the name of a trade that was turned off'
);
reset role;

-- prescriptions

set local request.jwt.claims = '';
create function pg_temp.add_prescription(n integer) returns uuid language sql as $$
  insert into public.prescription_requests (
    id, customer_id, store_id, zone_id, customer_name, store_name, zone_name_ar, zone_name_en, delivery_fee_cents
  )
  select format('00000000-0000-4000-e000-%s', lpad(n::text, 12, '0'))::uuid, '00000000-0000-4000-8000-000000000001',
    s.id, s.zone_id, 'منى علي', s.name, 'الحمراء', 'El Hamra', 1500
  from public.stores as s where s.id = '00000000-0000-4000-9000-000000000003'
  returning id;
$$;
insert into public.orders (
  id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
  zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
)
select '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-8000-000000000001', s.id, s.center_id, s.zone_id,
  'منى علي', s.name, s.phone, s.address, 'الحمراء', 'El Hamra', true, 32300, 32300, 1500
from public.stores as s where s.id = '00000000-0000-4000-9000-000000000003';

create function pg_temp.move_prescription(request_id uuid, target text) returns void language sql as $$
  update public.prescription_requests set
    status = target::public.prescription_status,
    prep_minutes = case when target in ('quoted', 'accepted') then 15 end,
    order_id = case when target = 'accepted' then '00000000-0000-4000-c000-000000000001'::uuid end
  where id = move_prescription.request_id;
$$;

create temp table prescription_paths (status text primary key, steps text[]);
insert into prescription_paths values
  ('pending', '{}'), ('quoted', '{quoted}'), ('accepted', '{quoted,accepted}'),
  ('declined', '{quoted,declined}'), ('expired', '{quoted,expired}'), ('rejected', '{rejected}'), ('cancelled', '{cancelled}');
create function pg_temp.try_prescription(origin text, target text) returns text language plpgsql as $$
declare
  request_id uuid;
  step text;
begin
  request_id := pg_temp.add_prescription(900);
  foreach step in array (select p.steps from prescription_paths as p where p.status = origin) loop
    perform pg_temp.move_prescription(request_id, step);
  end loop;
  begin
    perform pg_temp.move_prescription(request_id, target);
  exception when sqlstate 'P0001' then
    raise exception using errcode = 'TS001', message = sqlerrm;
  end;
  raise exception using errcode = 'TS001', message = 'moved';
exception when sqlstate 'TS001' then
  return sqlerrm;
end;
$$;
create temp table prescription_transitions as
select a.status as origin, b.status as target, pg_temp.try_prescription(a.status, b.status) as result
from prescription_paths as a join prescription_paths as b on b.status <> a.status;

select results_eq(
  $$select origin || ' > ' || target from prescription_transitions where result = 'moved' order by 1$$,
  array[
    'pending > cancelled', 'pending > expired', 'pending > quoted', 'pending > rejected',
    'quoted > accepted', 'quoted > declined', 'quoted > expired', 'quoted > rejected'
  ],
  'a prescription moves only along these eight steps'
);
select results_eq(
  $$select result, count(*) from prescription_transitions where result <> 'moved' group by result$$,
  $$values ('invalid_status_transition', 34::bigint)$$, 'every other step of a prescription is refused'
);

select pg_temp.add_prescription(1);
insert into public.prescription_images (request_id, image_path) values ('00000000-0000-4000-e000-000000000001', 'prescription/1.webp');
insert into public.prescription_quote_items (request_id, name, pieces, unit_price_cents) values
  ('00000000-0000-4000-e000-000000000001', 'Augmentin 1g', 1, 18500);
select throws_ok(
  $$insert into public.prescription_quote_items (request_id, name, pieces) values
    ('00000000-0000-4000-e000-000000000001', 'Panadol', 1)$$,
  '23514', null, 'an available item has a price'
);
select lives_ok(
  $$insert into public.prescription_quote_items (request_id, name, pieces, is_available) values
    ('00000000-0000-4000-e000-000000000001', 'Brufen 400', 1, false)$$,
  'an item that is not available has none'
);
select throws_ok(
  $$update public.prescription_requests set status = 'quoted' where id = '00000000-0000-4000-e000-000000000001'$$,
  '23514', null, 'a quote has a preparation time, because an accepted one starts at once'
);
select pg_temp.move_prescription('00000000-0000-4000-e000-000000000001', 'quoted');
select throws_ok(
  $$update public.prescription_requests set status = 'accepted' where id = '00000000-0000-4000-e000-000000000001'$$,
  '23514', null, 'an accepted prescription has its order'
);
select is(
  (
    select count(distinct number) from (
      select number from public.orders union all select number from public.service_requests
      union all select number from public.prescription_requests
    ) as numbers
  ), 7::bigint, 'orders, service requests and prescriptions never share a number'
);

create function pg_temp.sees_prescription() returns text language sql as $$
  select row(
    (select count(*) from public.prescription_requests where id = '00000000-0000-4000-e000-000000000001'),
    (select count(*) from public.prescription_images where request_id = '00000000-0000-4000-e000-000000000001'),
    (select count(*) from public.prescription_quote_items where request_id = '00000000-0000-4000-e000-000000000001')
  )::text;
$$;
grant execute on function pg_temp.sees_prescription() to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(pg_temp.sees_prescription(), '(1,1,2)', 'a customer reads their prescription and its quote');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select is(pg_temp.sees_prescription(), '(0,0,0)', 'another customer reads nothing of it');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is(pg_temp.sees_prescription(), '(1,1,2)', 'the pharmacy reads it');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select is(pg_temp.sees_prescription(), '(0,0,0)', 'another pharmacy reads nothing of it');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000008", "role": "authenticated"}';
select is(pg_temp.sees_prescription(), '(0,0,0)', 'a driver reads nothing of it');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';
select is(pg_temp.sees_prescription(), '(1,1,2)', 'an admin reads it');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select throws_ok(
  'update public.prescription_quote_items set unit_price_cents = 1', '42501', null, 'a pharmacy does not write quotes directly'
);
reset role;

select * from finish();
rollback;
