-- after a delivery: a customer rates the order, or reports a problem with it.
begin;
create extension if not exists pgtap with schema extensions;
-- tells how a row is locked. one session cannot race with itself, so the tests look for the lock that makes another one wait.
create extension if not exists pgrowlocks with schema extensions;
select plan(64);

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.order_id(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;

-- 1 and 2 are customers, 3 owns store 3, 4 is a driver, 5 an admin, 6 a suspended customer, 7 a customer with a name of two words.
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 7) as n;
update public.profiles as p
set full_name = 'Test', role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'customer', 'active'), (2, 'customer', 'active'), (3, 'merchant', 'active'), (4, 'driver', 'active'), (5, 'admin', 'active'),
  (6, 'customer', 'suspended'), (7, 'customer', 'active')
) as t (n, role, status)
where p.id = pg_temp.person(t.n);
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select '00000000-0000-4000-9000-000000000003', pg_temp.person(3), s.id, z.center_id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
from public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.store_categories (id, store_id, name)
values ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-9000-000000000003', 'فئة');
insert into public.products (store_id, category_id, name, price_cents)
values ('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-a000-000000000003', 'صنف', 1000);

-- orders 1 to 6 are delivered: 1 and 5 just now, 2 to 4 a while ago, 6 is of customer 7. 7 is on its way and 8 still waits. 9 is of customer 6.
-- 10 was delivered a day and a second ago, and 11 a day and a half.
insert into public.orders (
  id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
  zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
)
select pg_temp.order_id(n), pg_temp.person(case n when 6 then 7 when 9 then 6 else 1 end), s.id, s.center_id, s.zone_id,
  case n when 6 then 'عبد الرحمن محمد' else '  سارة   محمد' end, s.name, s.phone, s.address, 'الحمراء', 'El Hamra', false, 20000, 20000, 1500
from generate_series(1, 11) as n, public.stores as s;
-- what drivers are offered counts the payment.
insert into public.order_payments (order_id, gross_cents, cash_due_cents) select pg_temp.order_id(n), 21500, 21500 from generate_series(1, 11) as n;
update public.orders set status = 'accepted', prep_minutes = 10 where id <> pg_temp.order_id(8);
update public.orders set status = 'driver_assigned', driver_id = pg_temp.person(4) where status = 'accepted';
update public.orders set status = 'picked_up' where status = 'driver_assigned';
update public.orders as o set status = 'delivered', delivered_at = now() - t.ago
from (values
  (1, interval '1 minute'), (2, interval '7 days'), (3, interval '7 days 1 second'), (4, interval '24 hours'), (5, interval '1 minute'),
  (6, interval '1 minute'), (9, interval '1 minute'), (10, interval '1 day 1 second'), (11, interval '36 hours')
) as t (n, ago) where o.id = pg_temp.order_id(t.n);

insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at)
select t.path, t.kind::public.media_kind, pg_temp.person(t.owner), 'image/webp', 1, t.uploaded
from (values
  ('complaint_photo/1.webp', 'complaint_photo', 1, now()), ('complaint_photo/2.webp', 'complaint_photo', 1, now()),
  ('complaint_photo/3.webp', 'complaint_photo', 1, now()), ('complaint_photo/4.webp', 'complaint_photo', 1, now()),
  ('complaint_photo/other.webp', 'complaint_photo', 2, now()), ('complaint_photo/lost.webp', 'complaint_photo', 1, null),
  ('prescription/1.webp', 'prescription', 1, now())
) as t (path, kind, owner, uploaded);

create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(n)), true) $$;
create function pg_temp.rate(n integer, stars integer default 5, comment text default null, driver integer default null) returns void
language sql as $$ select public.review_order(pg_temp.order_id(n), stars, comment, driver) $$;
create function pg_temp.report(
  n integer, photos text[] default '{}', what text default 'ليمون بالنعناع مجاش', kind public.complaint_kind default 'missing_item'
) returns uuid language sql as $$ select public.open_complaint(pg_temp.order_id(n), kind, what, photos) $$;
create function pg_temp.is_order_locked(wanted uuid) returns boolean language sql as $$
  select coalesce(bool_or('For Update' = any (l.modes)), false)
  from extensions.pgrowlocks('public.orders') as l join public.orders as o on o.ctid = l.locked_row where o.id = wanted $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select is(private.first_name('سارة' || chr(160) || 'محمد'), 'سارة', 'a space that does not break is a space too');
select is(private.first_name('عبد'), 'عبد', 'and half a name is better than none');

-- rating

set local role authenticated;
select pg_temp.sign_in(1);
select lives_ok($$select pg_temp.rate(1, 5, '  الكفتة ممتازة ', 4)$$, 'a customer rates the store and the driver');
select results_eq(
  'select store_id, reviewer_name, stars::integer, comment from public.store_reviews',
  $$values ('00000000-0000-4000-9000-000000000003'::uuid, 'سارة'::text, 5, 'الكفتة ممتازة'::text)$$, 'under the first name only'
);
select is_empty('select * from public.driver_reviews', 'what they said of the driver goes to the admins only');
reset role;
select results_eq(
  'select order_id, driver_id, stars::integer, comment from public.driver_reviews',
  'values (pg_temp.order_id(1), pg_temp.person(4), 4, null::text)', 'where it is kept'
);
select results_eq(
  'select rating_count, rating_avg from public.stores', 'values (1, 5.0)', 'the store has its average'
);
set local role authenticated;
select throws_ok('select pg_temp.rate(1, 1)', 'P0001', 'already_reviewed', 'an order is rated once');
select lives_ok($$select pg_temp.rate(2, 3, '   ')$$, 'on the last moment of the seventh day, and without the driver');
select results_eq(
  'select stars::integer, comment from public.store_reviews where order_id = pg_temp.order_id(2)', 'values (3, null::text)', 'spaces are no comment'
);
reset role;
select is((select count(*)::integer from public.driver_reviews), 1, 'stars of the driver are not made up');
select results_eq(
  'select pg_temp.is_order_locked(pg_temp.order_id(2)), pg_temp.is_order_locked(pg_temp.order_id(5))', 'values (true, false)',
  'a second press waits, and only for its own order'
);
set local role authenticated;
select pg_temp.sign_in(1);
select throws_ok('select pg_temp.rate(3)', 'P0001', 'review_closed', 'a second after the seventh day');
select throws_ok('select pg_temp.rate(7)', 'P0001', 'review_closed', 'an order that is still on its way');
select throws_ok('select pg_temp.rate(5, null)', 'P0001', 'stars_required', 'no stars');
select throws_ok('select pg_temp.rate(5, 6)', 'P0001', 'stars_required', 'six stars');
select throws_ok('select pg_temp.rate(5, 0)', 'P0001', 'stars_required', 'zero stars');
select throws_ok('select pg_temp.rate(5, 5, null, 6)', 'P0001', 'stars_required', 'six stars for the driver');
select throws_ok($$select pg_temp.rate(5, 5, repeat('ا', 1001))$$, 'P0001', 'text_too_long', 'a comment that is too long');
select throws_ok('select pg_temp.rate(6)', 'P0001', 'order_not_found', 'the order of somebody else');
select throws_ok('select pg_temp.rate(99)', 'P0001', 'order_not_found', 'an order that does not exist');
select pg_temp.sign_in(7);
select lives_ok('select pg_temp.rate(6)', 'somebody with a first name of two words');
select is(
  (select reviewer_name from public.store_reviews where order_id = pg_temp.order_id(6)), 'عبد الرحمن', 'is not called by half of it'
);

-- what can be done with an order

select pg_temp.sign_in(1);
select results_eq(
  $$select n, a.can_review, a.can_complain
    from generate_series(1, 8) as n cross join lateral public.order_actions(pg_temp.order_id(n)) as a order by n$$,
  $$values (1, false, true), (2, false, false), (3, false, false), (4, true, true), (5, true, true), (7, false, false), (8, false, false)$$,
  'the page asks what is left to do, and hears nothing about the orders of others'
);
select results_eq(
  'select can_review, can_complain from public.order_actions(pg_temp.order_id(11))', 'values (true, false)', 'a day and a half later only the stars are left'
);

-- reporting a problem

select lives_ok(
  $$select pg_temp.report(1, array['complaint_photo/1.webp', 'complaint_photo/2.webp', 'complaint_photo/3.webp'], '  ليمون بالنعناع مجاش  ')$$,
  'a customer reports a problem with three photos'
);
select results_eq(
  'select reporter_id, order_id, kind::text, description, status::text from public.complaints',
  $$values (pg_temp.person(1), pg_temp.order_id(1), 'missing_item'::text, 'ليمون بالنعناع مجاش'::text, 'open'::text)$$, 'and reads it'
);
select is((select count(*)::integer from public.complaint_photos), 3, 'with its photos');
select throws_ok('select pg_temp.report(1)', 'P0001', 'complaint_exists', 'one at a time');
select is((select can_complain from public.order_actions(pg_temp.order_id(1))), false, 'and the page knows');
select lives_ok('select pg_temp.report(4, null)', 'at the last moment of the day after, and without photos');
select throws_ok('select pg_temp.report(2)', 'P0001', 'complaint_closed', 'a week later');
select throws_ok('select pg_temp.report(10)', 'P0001', 'complaint_closed', 'a second too late');
select throws_ok('select pg_temp.report(7)', 'P0001', 'complaint_closed', 'before it arrived');
select throws_ok($$select pg_temp.report(5, what => '    ')$$, 'P0001', 'description_invalid', 'no words');
select throws_ok($$select pg_temp.report(5, what => ' لا ')$$, 'P0001', 'description_invalid', 'two letters');
select throws_ok($$select pg_temp.report(5, what => repeat('ا', 1001))$$, 'P0001', 'description_invalid', 'too many words');
select throws_ok('select pg_temp.report(5, kind => null)', 'P0001', 'choice_required', 'no kind');
select throws_ok($$select pg_temp.report(5, kind => 'refund_refused')$$, 'P0001', 'choice_required', 'a kind that is for drivers');
select throws_ok($$select pg_temp.report(1, kind => 'overcharged')$$, 'P0001', 'choice_required', 'nor what is about craftsmen');
select throws_ok(
  $$select pg_temp.report(5, array['complaint_photo/1.webp', 'complaint_photo/2.webp', 'complaint_photo/3.webp', 'complaint_photo/4.webp'])$$,
  'P0001', 'too_many_photos', 'four photos'
);
select throws_ok($$select pg_temp.report(5, array['complaint_photo/other.webp'])$$, 'P0001', 'media_not_allowed', 'a photo of somebody else');
select throws_ok($$select pg_temp.report(5, array['prescription/1.webp'])$$, 'P0001', 'media_not_allowed', 'a prescription is no photo of a problem');
select throws_ok($$select pg_temp.report(5, array['complaint_photo/lost.webp'])$$, 'P0001', 'media_not_allowed', 'a photo that never arrived');
select throws_ok('select pg_temp.report(6)', 'P0001', 'order_not_found', 'the order of somebody else');
reset role;
select is(pg_temp.is_order_locked(pg_temp.order_id(4)), true, 'a second report waits for the first one');
set local role authenticated;
select lives_ok(
  $$select pg_temp.report(5, array['complaint_photo/4.webp', 'complaint_photo/4.webp', null])$$, 'the same photo twice is one photo'
);
reset role;
update public.complaints set status = 'resolved', resolution = 'آسفين', resolved_at = now() where order_id = pg_temp.order_id(1);
set local role authenticated;
select lives_ok('select pg_temp.report(1)', 'after an answer there can be another one');

-- the times come from the settings

reset role;
update public.platform_settings set review_days = 8, complaint_hours = 200;
set local role authenticated;
select results_eq(
  'select can_review, can_complain from public.order_actions(pg_temp.order_id(3))', 'values (true, true)', 'an admin can give more time'
);
select lives_ok('select pg_temp.rate(3, 4)', 'for the stars');
select lives_ok('select pg_temp.report(3)', 'and for a problem');

-- who reads and who writes

select pg_temp.sign_in(3);
select is(
  (select count(*)::integer from public.complaints) + (select count(*)::integer from public.complaint_photos), 0, 'the merchant does not hear of it'
);
select throws_ok('select pg_temp.rate(5)', 'P0001', 'not_allowed', 'a merchant does not rate');
select throws_ok('select pg_temp.report(5)', 'P0001', 'not_allowed', 'nor report');
select is_empty('select * from public.order_actions(pg_temp.order_id(5))', 'and has nothing to do here');
select pg_temp.sign_in(4);
select is(
  (select count(*)::integer from public.complaints) + (select count(*)::integer from public.complaint_photos), 0, 'neither does the driver'
);
select throws_ok('select pg_temp.rate(5)', 'P0001', 'not_allowed', 'who does not rate');
select pg_temp.sign_in(5);
select throws_ok('select pg_temp.report(5)', 'P0001', 'not_allowed', 'an admin does not report');
select pg_temp.sign_in(6);
select throws_ok('select pg_temp.rate(9)', 'P0001', 'not_allowed', 'a suspended customer does not rate');
select throws_ok('select pg_temp.report(9)', 'P0001', 'not_allowed', 'nor report');
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select pg_temp.rate(5)', '42501', null, 'a guest cannot rate');
select throws_ok('select pg_temp.report(5)', '42501', null, 'nor report');
select throws_ok('select * from public.order_actions(pg_temp.order_id(5))', '42501', null, 'nor ask');
select results_eq(
  'select reviewer_name, stars::integer from public.store_reviews order by stars desc, reviewer_name',
  $$values ('سارة'::text, 5), ('عبد الرحمن', 5), ('سارة', 4), ('سارة', 3)$$, 'but reads the ratings'
);

select * from finish();
rollback;
