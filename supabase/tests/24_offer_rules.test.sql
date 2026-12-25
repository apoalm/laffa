begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

-- 1 owns the store, 2 is an admin, 3 a suspended admin, 4 a customer.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 4) as n;
update public.profiles as p
set full_name = 'Test', role = t.role::public.app_role, status = t.status::public.account_status
from (values (1, 'merchant', 'active'), (2, 'admin', 'active'), (3, 'admin', 'suspended'), (4, 'customer', 'active')) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select '00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-000000000001', s.id, z.center_id, z.id, 'محل', '01012345678', 'شارع الجيش'
from public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.store_categories (id, store_id, name)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-9000-000000000001', 'فئة');
insert into public.products (id, store_id, category_id, name, price_cents) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-9000-000000000001', '00000000-0000-4000-a000-000000000001', 'صنف', 10000);

-- the price after a discount. packages/shared has the same cases: a preview must show what an order will cost.

create function pg_temp.percent_off(cents integer, percent integer) returns integer language sql as $$
  select private.discounted_cents(cents, 'percent', percent, null) $$;
create function pg_temp.amount_off(cents integer, amount integer) returns integer language sql as $$
  select private.discounted_cents(cents, 'amount', null, amount) $$;
select is(pg_temp.percent_off(12000, 20), 9600, '20% off 120');
select is(pg_temp.percent_off(4500, 15), 3825, '15% off 45 ends on a quarter');
select is(pg_temp.percent_off(3333, 10), 3000, 'the nearest quarter of a pound');
select is(pg_temp.percent_off(1050, 25), 800, 'half way goes up');
select is(pg_temp.percent_off(1024, 1), 1024, 'never more than the price itself');
select is(pg_temp.percent_off(1000, 99), 25, 'never less than a quarter');
select is(pg_temp.percent_off(20, 50), 20, 'unless the price is less than that');
select is(pg_temp.amount_off(14000, 1500), 12500, '15 off 140');
select is(pg_temp.amount_off(1000, 2000), 25, 'the price fell below the discount');

-- what a merchant may offer

create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-4000-8000-00000000000%s", "role": "authenticated"}', n), true) $$;
create function pg_temp.offer(
  target text, percent integer default null, amount integer default null, minimum integer default null, id uuid default gen_random_uuid()
) returns void language sql as $$
  insert into public.offers (id, store_id, target, product_id, discount_type, percent, amount_cents, min_order_cents, starts_at, ends_at)
  values (
    id, '00000000-0000-4000-9000-000000000001', target::public.offer_target,
    case when target = 'product' then '00000000-0000-4000-b000-000000000001'::uuid end,
    (case when percent is null then 'amount' else 'percent' end)::public.discount_type, percent, amount, minimum,
    now(), now() + interval '1 day'
  ) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

set local role authenticated;
select pg_temp.sign_in(1);
select throws_ok($$select pg_temp.offer('store', percent => 100)$$, 'P0001', 'discount_invalid', 'nothing is free');
select throws_ok($$select pg_temp.offer('store', percent => 0)$$, 'P0001', 'discount_invalid', 'nor is nothing an offer');
select lives_ok($$select pg_temp.offer('store', percent => 99)$$, '99% is the most');
select throws_ok($$select pg_temp.offer('product', amount => 10000)$$, 'P0001', 'discount_too_big', 'the whole price of an item');
select lives_ok(
  $$select pg_temp.offer('product', amount => 9999, id => '00000000-0000-4000-e000-000000000001')$$, 'a little less than the price'
);
select throws_ok(
  $$select pg_temp.offer('order', amount => 5000, minimum => 5000)$$, 'P0001', 'discount_too_big', 'the whole minimum of an order'
);
select lives_ok(
  $$select pg_temp.offer('order', amount => 2000, minimum => 20000, id => '00000000-0000-4000-e000-000000000002')$$, '20 off orders over 200'
);
select throws_ok(
  $$update public.offers set amount_cents = 20000 where id = '00000000-0000-4000-e000-000000000002'$$,
  'P0001', 'discount_too_big', 'a change is checked too'
);
select lives_ok(
  $$update public.products set price_cents = 5000 where id = '00000000-0000-4000-b000-000000000001'$$, 'the price may fall below the discount'
);
select lives_ok(
  $$update public.offers set is_active = false where id = '00000000-0000-4000-e000-000000000001'$$, 'and the offer can still be turned off'
);

-- an admin stops an offer

select throws_ok(
  $$select public.stop_offer('00000000-0000-4000-e000-000000000002', true)$$, 'P0001', 'not_allowed', 'not a merchant'
);
select pg_temp.sign_in(3);
select throws_ok(
  $$select public.stop_offer('00000000-0000-4000-e000-000000000002', true)$$, 'P0001', 'not_allowed', 'not a suspended admin'
);
select pg_temp.sign_in(2);
select throws_ok('select public.stop_offer(gen_random_uuid(), true)', 'P0001', 'offer_not_found', 'an offer that is gone');
select throws_ok($$select public.stop_offer('00000000-0000-4000-e000-000000000002', null)$$, 'P0001', 'not_allowed', 'neither yes nor no');
select lives_ok($$select public.stop_offer('00000000-0000-4000-e000-000000000002', true)$$, 'an admin stops an offer');
select pg_temp.sign_in(4);
select is_empty(
  $$select id from public.offers where id = '00000000-0000-4000-e000-000000000002'$$, 'customers do not see it any more'
);
select pg_temp.sign_in(1);
select throws_ok(
  $$update public.offers set is_active = true where id = '00000000-0000-4000-e000-000000000002'$$,
  'P0001', 'offer_stopped', 'the merchant cannot turn it on'
);
select throws_ok(
  $$update public.offers set ends_at = ends_at + interval '1 day' where id = '00000000-0000-4000-e000-000000000002'$$,
  'P0001', 'offer_stopped', 'nor change it'
);
select pg_temp.sign_in(2);
select lives_ok($$select public.stop_offer('00000000-0000-4000-e000-000000000002', false)$$, 'an admin brings it back');
select pg_temp.sign_in(4);
select isnt_empty(
  $$select id from public.offers where id = '00000000-0000-4000-e000-000000000002'$$, 'customers see it again'
);
select pg_temp.sign_in(2);
select public.stop_offer('00000000-0000-4000-e000-000000000002', true);
select pg_temp.sign_in(1);
select throws_ok(
  $$delete from public.offers where id = '00000000-0000-4000-e000-000000000002'$$,
  'P0001', 'offer_stopped', 'a merchant cannot delete it, to make it again'
);
select results_eq(
  $$delete from public.offers where id = '00000000-0000-4000-e000-000000000001' returning id$$,
  array['00000000-0000-4000-e000-000000000001'::uuid], 'but any other offer'
);
select pg_temp.offer('product', percent => 10, id => '00000000-0000-4000-e000-000000000003');
select pg_temp.sign_in(2);
select public.stop_offer('00000000-0000-4000-e000-000000000003', true);
select pg_temp.sign_in(1);
select lives_ok(
  $$delete from public.products where id = '00000000-0000-4000-b000-000000000001'$$, 'an item with a stopped offer can still be deleted'
);
select is_empty($$select id from public.offers where id = '00000000-0000-4000-e000-000000000003'$$, 'and its offer goes with it');

set local role anon;
select throws_ok('select public.stop_offer(gen_random_uuid(), true)', '42501', null, 'guests stop nothing');
reset role;
select ok(
  not has_function_privilege('anon', 'private.discounted_cents(integer, public.discount_type, integer, integer)', 'execute'),
  'only other functions work out prices'
);

select * from finish();
rollback;
