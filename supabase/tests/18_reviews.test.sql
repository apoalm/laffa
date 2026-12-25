-- reviews and complaints.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- 1, 2 are customers, 3 and 4 own stores 3 and 4, 5 is a driver, 6 an admin, 7 and 8 craftsmen.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 8) as n;
update public.profiles as p
set full_name = 'Test', status = 'active', role = t.role::public.app_role
from (values
  (1, 'customer'), (2, 'customer'), (3, 'merchant'), (4, 'merchant'), (5, 'driver'), (6, 'admin'), (7, 'craftsman'), (8, 'craftsman')
) as t (n, role)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', n)::uuid, format('00000000-0000-4000-8000-00000000000%s', n)::uuid,
  s.id, z.center_id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
from generate_series(3, 4) as n, public.sections as s, public.zones as z
where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.store_categories (id, store_id, name)
select format('00000000-0000-4000-a000-00000000000%s', n)::uuid, format('00000000-0000-4000-9000-00000000000%s', n)::uuid, 'فئة'
from generate_series(3, 4) as n;
insert into public.products (store_id, category_id, name, price_cents)
select c.store_id, c.id, 'صنف', 1000 from public.store_categories as c;
insert into public.orders (
  id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
  zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
)
select format('00000000-0000-4000-c000-00000000000%s', n)::uuid,
  (case when n = 3 then '00000000-0000-4000-8000-000000000002' else '00000000-0000-4000-8000-000000000001' end)::uuid,
  s.id, s.center_id, s.zone_id, 'منى علي', s.name, s.phone, s.address, 'الحمراء', 'El Hamra', false, 20000, 20000, 1500
from generate_series(1, 4) as n, public.stores as s where s.id = '00000000-0000-4000-9000-000000000003';
insert into public.craftsmen (profile_id, center_id)
select format('00000000-0000-4000-8000-00000000000%s', n)::uuid, c.id
from generate_series(7, 8) as n, public.centers as c where c.slug = 'el-qusiya';
insert into public.service_requests (
  id, customer_id, center_id, zone_id, trade_id, customer_name, zone_name_ar, zone_name_en,
  trade_name_ar, trade_name_en, description, timing
)
select format('00000000-0000-4000-d000-00000000000%s', n)::uuid, format('00000000-0000-4000-8000-00000000000%s', n)::uuid,
  z.center_id, z.id, t.id, 'منى علي', z.name_ar, z.name_en, t.name_ar, t.name_en, 'حنفية بتنقط', 'now'
from generate_series(1, 2) as n, public.zones as z, public.trades as t where z.name_en = 'test-zone' and t.slug = 'plumber';
update public.service_requests set status = 'accepted', craftsman_id = '00000000-0000-4000-8000-000000000007';

-- ratings

select results_eq(
  $$select rating_count, rating_avg from public.stores where id = '00000000-0000-4000-9000-000000000003'$$,
  'values (0, null::numeric)', 'a store starts without a rating'
);
insert into public.store_reviews (order_id, store_id, reviewer_name, stars, comment) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-9000-000000000003', 'منى', 5, 'ممتاز'),
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-9000-000000000003', 'منى', 4, 'كلام مسيء'),
  ('00000000-0000-4000-c000-000000000003', '00000000-0000-4000-9000-000000000003', 'أحمد', 4, null);
select results_eq(
  $$select rating_count, rating_avg from public.stores where id = '00000000-0000-4000-9000-000000000003'$$,
  'values (3, 4.3)', 'reviews make the average'
);
select results_eq(
  $$select rating_count, rating_avg from public.stores where id = '00000000-0000-4000-9000-000000000004'$$,
  'values (0, null::numeric)', 'of their own store only'
);
select throws_ok(
  $$insert into public.store_reviews (order_id, store_id, reviewer_name, stars) values
    ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-9000-000000000003', 'منى', 1)$$,
  '23505', null, 'an order is reviewed once'
);
select throws_ok(
  $$insert into public.store_reviews (order_id, store_id, reviewer_name, stars) values
    ('00000000-0000-4000-c000-000000000004', '00000000-0000-4000-9000-000000000003', 'منى', 6)$$,
  '23514', null, 'a review has one to five stars'
);
update public.store_reviews set is_hidden = true where order_id = '00000000-0000-4000-c000-000000000002';
select is(
  (select rating_avg from public.stores where id = '00000000-0000-4000-9000-000000000003'), 4.3, 'the stars of a hidden review still count'
);
insert into public.craftsman_reviews (request_id, craftsman_id, reviewer_name, stars) values
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-8000-000000000007', 'منى', 3),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-8000-000000000007', 'أحمد', 4);
update public.craftsman_reviews set is_hidden = true where request_id = '00000000-0000-4000-d000-000000000001';
select results_eq(
  $$select rating_count, rating_avg from public.craftsmen where profile_id = '00000000-0000-4000-8000-000000000007'$$,
  'values (2, 3.5)', 'reviews make the average of a craftsman too'
);
insert into public.driver_reviews (order_id, driver_id, stars) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-8000-000000000005', 2);

-- complaints

select throws_ok(
  $$insert into public.complaints (reporter_id, kind, description) values
    ('00000000-0000-4000-8000-000000000001', 'delay', 'اتأخر')$$,
  '23514', null, 'a complaint is about something'
);
select throws_ok(
  $$insert into public.complaints (reporter_id, order_id, service_request_id, kind, description) values
    ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-d000-000000000001', 'delay', 'اتأخر')$$,
  '23514', null, 'and about one thing'
);
insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at) values
  ('complaint_photo/1.webp', 'complaint_photo', '00000000-0000-4000-8000-000000000001', 'image/webp', 1, now());
insert into public.complaints (id, reporter_id, order_id, kind, description) values
  ('00000000-0000-4000-f100-000000000001', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-c000-000000000001', 'missing_item', 'ناقص صنف');
insert into public.complaint_photos (complaint_id, photo_path) values ('00000000-0000-4000-f100-000000000001', 'complaint_photo/1.webp');
select throws_ok(
  $$update public.complaints set status = 'resolved'$$, '23514', null, 'a resolved complaint has its time'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, complaint_id) values
    ('00000000-0000-4000-8000-000000000001', 'refund', 100, '00000000-0000-4000-f100-000000000009')$$,
  '23503', null, 'a refund points to a real complaint'
);

-- who reads what: reviews of the store, the driver and the craftsman, complaints, their photos.

create function pg_temp.visible() returns text language sql as $$
  select row(
    (select count(*) from public.store_reviews), (select count(*) from public.driver_reviews),
    (select count(*) from public.craftsman_reviews), (select count(*) from public.complaints),
    (select count(*) from public.complaint_photos)
  )::text;
$$;
grant execute on function pg_temp.visible() to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(pg_temp.visible(), '(3,0,2,1,1)', 'a customer reads shown reviews, their own hidden ones, and their complaint');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select is(pg_temp.visible(), '(2,0,1,0,0)', 'another customer does not read hidden reviews or the complaint');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is(pg_temp.visible(), '(3,0,0,0,0)', 'the merchant reads every review of the store, and not the complaint');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select is(pg_temp.visible(), '(2,0,0,0,0)', 'another merchant reads what everybody reads');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.visible(), '(2,0,0,0,0)', 'the driver does not know about the review');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';
select is(pg_temp.visible(), '(2,0,2,0,0)', 'the craftsman reads their own reviews');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000008", "role": "authenticated"}';
select is(pg_temp.visible(), '(2,0,0,0,0)', 'another craftsman does not');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000006", "role": "authenticated"}';
select is(pg_temp.visible(), '(3,1,2,1,1)', 'an admin reads everything');

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select throws_ok('update public.store_reviews set stars = 5', '42501', null, 'a merchant cannot change a review');
select throws_ok('delete from public.store_reviews', '42501', null, 'a merchant cannot delete a review');
reset role;

set local request.jwt.claims = '';
insert into public.complaints (reporter_id, order_id, kind, description) values
  ('00000000-0000-4000-8000-000000000005', '00000000-0000-4000-c000-000000000001', 'refund_refused', 'المحل مرجعش الفلوس');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select results_eq('select kind::text from public.complaints', array['refund_refused'], 'a driver reads their own complaint, not the one of the customer');
reset role;

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  'select reviewer_name, stars::integer, comment from public.store_reviews order by stars desc',
  $$values ('منى', 5, 'ممتاز'), ('أحمد', 4, null)$$, 'a guest reads shown reviews'
);
select throws_ok('select stars from public.craftsman_reviews', '42501', null, 'a guest reads no reviews of craftsmen');
select throws_ok('select stars from public.driver_reviews', '42501', null, 'a guest reads no reviews of drivers');
reset role;

select * from finish();
rollback;
