begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- 1 and 2 own stores 1 and 2, 3 is a customer, 4 an admin.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 4) as n;
update public.profiles as p
set full_name = 'Test', status = 'active', role = t.role::public.app_role
from (values (1, 'merchant'), (2, 'merchant'), (3, 'customer'), (4, 'admin')) as t (n, role)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', n)::uuid, format('00000000-0000-4000-8000-00000000000%s', n)::uuid,
  s.id, z.center_id, z.id, 'محل', '01012345678', 'شارع الجيش'
from generate_series(1, 2) as n, public.sections as s, public.zones as z
where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.store_categories (id, store_id, name)
select format('00000000-0000-4000-a000-00000000000%s', n)::uuid, format('00000000-0000-4000-9000-00000000000%s', n)::uuid, 'فئة'
from generate_series(1, 2) as n;
insert into public.products (id, store_id, category_id, name, price_cents)
select format('00000000-0000-4000-b000-00000000000%s', n)::uuid, format('00000000-0000-4000-9000-00000000000%s', n)::uuid,
  format('00000000-0000-4000-a000-00000000000%s', n)::uuid, 'صنف', 10000
from generate_series(1, 2) as n;

-- offers of a merchant

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$insert into public.offers (store_id, target, product_id, discount_type, amount_cents, starts_at, ends_at) values
    ('00000000-0000-4000-9000-000000000001', 'product', '00000000-0000-4000-b000-000000000001', 'amount', 3000, now(), now() + interval '1 day')$$,
  'an amount off one product'
);
select lives_ok(
  $$insert into public.offers (store_id, target, category_id, discount_type, percent, starts_at, ends_at, weekdays, daily_from, daily_to) values
    ('00000000-0000-4000-9000-000000000001', 'category', '00000000-0000-4000-a000-000000000001', 'percent', 20,
     now(), now() + interval '1 day', array[0, 6], '15:00', '18:00')$$,
  'a percent off a category, on some days and hours'
);
select lives_ok(
  $$insert into public.offers (store_id, target, discount_type, amount_cents, min_order_cents, starts_at, ends_at) values
    ('00000000-0000-4000-9000-000000000001', 'order', 'amount', 2000, 20000, now(), now() + interval '1 day')$$,
  'an amount off an order over a minimum'
);
select throws_ok(
  $$insert into public.offers (store_id, target, discount_type, amount_cents, starts_at, ends_at) values
    ('00000000-0000-4000-9000-000000000001', 'store', 'amount', 2000, now(), now() + interval '1 day')$$,
  '23514', null, 'an offer on the whole store is a percent'
);
select throws_ok(
  $$insert into public.offers (store_id, target, discount_type, amount_cents, starts_at, ends_at) values
    ('00000000-0000-4000-9000-000000000001', 'order', 'amount', 2000, now(), now() + interval '1 day')$$,
  '23514', null, 'an offer on the order needs a minimum'
);
select throws_ok(
  $$insert into public.offers (store_id, target, discount_type, percent, starts_at, ends_at) values
    ('00000000-0000-4000-9000-000000000001', 'store', 'percent', 101, now(), now() + interval '1 day')$$,
  'P0001', 'discount_invalid', 'a discount is less than 100 percent'
);
select throws_ok(
  $$insert into public.offers (store_id, target, product_id, discount_type, percent, amount_cents, starts_at, ends_at) values
    ('00000000-0000-4000-9000-000000000001', 'product', '00000000-0000-4000-b000-000000000001', 'percent', 10, 100, now(), now() + interval '1 day')$$,
  '23514', null, 'an offer is a percent or an amount, not both'
);
select throws_ok(
  $$insert into public.offers (store_id, target, discount_type, percent, starts_at, ends_at) values
    ('00000000-0000-4000-9000-000000000001', 'store', 'percent', 10, now(), now() - interval '1 day')$$,
  '23514', null, 'an offer ends after it starts'
);
select throws_ok(
  $$insert into public.offers (store_id, target, product_id, discount_type, percent, starts_at, ends_at) values
    ('00000000-0000-4000-9000-000000000001', 'product', '00000000-0000-4000-b000-000000000002', 'percent', 10, now(), now() + interval '1 day')$$,
  '23503', null, 'an offer cannot be on a product of another store'
);
select throws_ok(
  $$insert into public.offers (store_id, target, discount_type, percent, starts_at, ends_at) values
    ('00000000-0000-4000-9000-000000000002', 'store', 'percent', 10, now(), now() + interval '1 day')$$,
  '42501', null, 'a merchant cannot add an offer to another store'
);
select throws_ok('update public.offers set stopped_at = null', '42501', null, 'a merchant cannot undo the stop of an admin');
select throws_ok(
  $$insert into public.offers (store_id, target, discount_type, percent, starts_at, ends_at, stopped_at) values
    ('00000000-0000-4000-9000-000000000001', 'store', 'percent', 10, now(), now() + interval '1 day', null)$$,
  '42501', null, 'a merchant cannot write stopped_at in a new offer either'
);
reset role;

-- what a guest sees of offers

set local request.jwt.claims = '';
delete from public.offers;
insert into public.offers (store_id, target, discount_type, percent, starts_at, ends_at, is_active, stopped_at, daily_from, daily_to) values
  ('00000000-0000-4000-9000-000000000001', 'store', 'percent', 11, now() - interval '1 day', now() + interval '1 day', true, null, null, null),
  ('00000000-0000-4000-9000-000000000001', 'store', 'percent', 12, now() - interval '2 days', now() - interval '1 day', true, null, null, null),
  ('00000000-0000-4000-9000-000000000001', 'store', 'percent', 13, now() + interval '1 day', now() + interval '2 days', true, null, null, null),
  ('00000000-0000-4000-9000-000000000001', 'store', 'percent', 14, now() - interval '1 day', now() + interval '1 day', false, null, null, null),
  ('00000000-0000-4000-9000-000000000001', 'store', 'percent', 15, now() - interval '1 day', now() + interval '1 day', true, now(), null, null),
  ('00000000-0000-4000-9000-000000000001', 'store', 'percent', 16, now() - interval '1 day', now() + interval '1 day', true, null,
   (now() at time zone 'Africa/Cairo' + interval '2 hours')::time, (now() at time zone 'Africa/Cairo' + interval '3 hours')::time);
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  'select percent::integer from public.offers order by percent', array[11, 16],
  'a guest sees offers that are running, even outside their hours'
);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is((select count(*) from public.offers), 6::bigint, 'a merchant sees all offers of the store');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select is((select count(*) from public.offers), 2::bigint, 'another merchant sees only the running ones');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select is((select count(*) from public.offers), 6::bigint, 'an admin sees every offer');
reset role;

-- coupons

set local role authenticated;
select lives_ok(
  $$insert into public.coupons (id, code, discount_type, percent, max_discount_cents, starts_at, first_order_only)
    overriding system value values
    (1001, 'LAFFA20', 'percent', 20, 4000, now(), true), (1002, 'SECRET', 'percent', 50, null, now(), false), (1003, 'OLDBANNER', 'percent', 5, null, now(), false)$$,
  'an admin adds coupons'
);
select throws_ok(
  $$insert into public.coupons (code, discount_type, percent, starts_at) values ('laffa', 'percent', 20, now())$$,
  '23514', null, 'a code has capital letters and digits only'
);
select throws_ok(
  $$insert into public.coupons (code, discount_type, percent, starts_at) values ('LAFFA20', 'percent', 20, now())$$,
  '23505', null, 'a code is used once'
);
select throws_ok(
  $$insert into public.coupons (code, discount_type, percent, amount_cents, starts_at) values ('BOTH', 'percent', 20, 100, now())$$,
  '23514', null, 'a coupon is a percent or an amount, not both'
);

-- banners

select throws_ok(
  $$insert into public.banners (title_ar, title_en, color, target, starts_at) values ('أ', 'a', 'yellow', 'store', now())$$,
  '23514', null, 'a store banner needs a store'
);
select throws_ok(
  $$insert into public.banners (title_ar, title_en, color, target, store_id, coupon_id, starts_at) values
    ('أ', 'a', 'yellow', 'store', '00000000-0000-4000-9000-000000000001', 1001, now())$$,
  '23514', null, 'a banner opens one thing'
);
select throws_ok(
  $$insert into public.banners (title_ar, title_en, badge_ar, color, target, coupon_id, starts_at) values
    ('أ', 'a', 'كوبون', 'navy', 'coupon', 1001, now())$$,
  '23514', null, 'a text of a banner is in both languages'
);
select lives_ok(
  $$insert into public.banners (title_ar, title_en, color, target, store_id, coupon_id, center_id, starts_at, ends_at, is_active) values
    ('كوبون', 'coupon', 'navy', 'coupon', null, 1001, null, now(), null, true),
    ('منتهي', 'ended', 'navy', 'coupon', null, 1003, null, now() - interval '2 days', now() - interval '1 day', true),
    ('مقفول', 'off', 'yellow', 'store', '00000000-0000-4000-9000-000000000001', null, null, now(), null, false),
    ('محل', 'store', 'yellow', 'store', '00000000-0000-4000-9000-000000000001', null,
     (select id from public.centers where slug = 'el-qusiya'), now(), null, true)$$,
  'an admin adds banners'
);
select is((select count(*) from public.banners), 4::bigint, 'an admin sees every banner');
reset role;

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  'select title_en from public.banners order by title_en', array['coupon', 'store'], 'a guest sees running banners'
);
select results_eq(
  'select code from public.coupons', array['LAFFA20'], 'a guest sees only the coupon of a running banner'
);
select throws_ok(
  $$insert into public.banners (title_ar, title_en, color, target, coupon_id, starts_at) values ('أ', 'a', 'navy', 'coupon', 1001, now())$$,
  '42501', null, 'a guest cannot add a banner'
);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq(
  'select code from public.coupons', array['LAFFA20'], 'a customer sees only the coupon of a running banner'
);
select throws_ok(
  $$insert into public.coupons (code, discount_type, percent, starts_at) values ('MINE', 'percent', 100, now())$$,
  '42501', null, 'a customer cannot add a coupon'
);
select is_empty('update public.coupons set percent = 100 returning id', 'a customer cannot change a coupon');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok(
  $$insert into public.banners (title_ar, title_en, color, target, store_id, starts_at) values
    ('أ', 'a', 'yellow', 'store', '00000000-0000-4000-9000-000000000001', now())$$,
  '42501', null, 'a merchant cannot add a banner'
);
select is_empty('delete from public.banners returning id', 'a merchant cannot delete a banner');
reset role;

-- a suspended merchant

set local request.jwt.claims = '';
update public.profiles set status = 'suspended' where id = '00000000-0000-4000-8000-000000000001';
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  'select title_en from public.banners', array['coupon'], 'the banner of a store that is not public is not shown'
);
select is_empty('select id from public.offers', 'neither are its offers');
reset role;

-- offers follow their product

set local request.jwt.claims = '';
insert into public.offers (store_id, target, product_id, discount_type, percent, starts_at, ends_at) values
  ('00000000-0000-4000-9000-000000000002', 'product', '00000000-0000-4000-b000-000000000002', 'percent', 99, now(), now() + interval '1 day');
delete from public.products where id = '00000000-0000-4000-b000-000000000002';
select is_empty('select id from public.offers where percent = 99', 'the offer of a deleted product goes with it');

select * from finish();
rollback;
