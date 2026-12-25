begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- 1 owns a store in an active center, 2 another one there, 3 one in a center that opens soon. 4 is an admin, 5 a driver.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 5) as n;
update public.profiles as p
set full_name = 'Test', status = 'active', role = t.role::public.app_role
from (values (1, 'merchant'), (2, 'merchant'), (3, 'merchant'), (4, 'admin'), (5, 'driver')) as t (n, role)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;

insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-' || slug, 1500 from public.centers where slug in ('el-qusiya', 'manfalut');

create function pg_temp.add_store(store_id text, merchant integer, center text, zone_center text default null)
returns void language sql as $$
  insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
  select store_id::uuid, format('00000000-0000-4000-8000-%s', lpad(merchant::text, 12, '0'))::uuid,
    s.id, c.id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
  from public.centers as c, public.sections as s, public.zones as z
  where c.slug = center and s.slug = 'restaurants' and z.name_en = 'test-' || coalesce(zone_center, center);
$$;
select pg_temp.add_store('00000000-0000-4000-9000-000000000001', 1, 'el-qusiya');
select pg_temp.add_store('00000000-0000-4000-9000-000000000002', 2, 'el-qusiya');
select pg_temp.add_store('00000000-0000-4000-9000-000000000003', 3, 'manfalut');

insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at) values
  ('store_logo/1.webp', 'store_logo', '00000000-0000-4000-8000-000000000001', 'image/webp', 1, now()),
  ('store_logo/2.webp', 'store_logo', '00000000-0000-4000-8000-000000000002', 'image/webp', 1, now()),
  ('product_image/1.webp', 'product_image', '00000000-0000-4000-8000-000000000001', 'image/webp', 1, now());

-- guests see a store that has something to sell.
insert into public.store_categories (id, store_id, name)
select format('00000000-0000-4000-a000-00000000000%s', n)::uuid, format('00000000-0000-4000-9000-00000000000%s', n)::uuid, 'فئة'
from unnest(array[1, 3]) as n;
insert into public.products (store_id, category_id, name, price_cents)
select c.store_id, c.id, 'صنف', 1000 from public.store_categories as c;

-- tells whether a guest sees store 1 after a change, then undoes the change.
create function pg_temp.guest_sees_after(change text) returns boolean language plpgsql as $$
begin
  execute change;
  perform set_config('role', 'anon', true);
  raise exception using errcode = 'TS001', message =
    exists (select 1 from public.stores where id = '00000000-0000-4000-9000-000000000001')::text;
exception when sqlstate 'TS001' then
  return sqlerrm::boolean;
end;
$$;

-- search text

select is(
  private.normalize_search('أَحْمَد إلى المكتبـــة KFC'), 'احمد الي المكتبه kfc', 'search text ignores marks, letter forms and case'
);

-- rules

select throws_ok(
  $$select pg_temp.add_store('00000000-0000-4000-9000-000000000009', 1, 'manfalut')$$, '23505', null, 'a merchant has one store'
);
delete from public.stores where id = '00000000-0000-4000-9000-000000000002';
select throws_ok(
  $$select pg_temp.add_store('00000000-0000-4000-9000-000000000002', 2, 'el-qusiya', 'manfalut')$$,
  '23503', null, 'the zone of a store is in its center'
);
select pg_temp.add_store('00000000-0000-4000-9000-000000000002', 2, 'el-qusiya');

-- what a guest sees

select is(pg_temp.guest_sees_after('select 1'), true, 'a guest sees a store of an active merchant');
select is(
  pg_temp.guest_sees_after($$update public.profiles set status = 'suspended' where id = '00000000-0000-4000-8000-000000000001'$$),
  false, 'the store of a suspended merchant is gone at once'
);
select is(
  pg_temp.guest_sees_after($$update public.centers set status = 'coming_soon' where slug = 'el-qusiya'$$),
  false, 'stores of a center that is not open are not shown'
);
select is(
  pg_temp.guest_sees_after($$update public.sections set is_active = false where slug = 'restaurants'$$),
  false, 'stores of a closed section are not shown'
);
select is(
  pg_temp.guest_sees_after(
    $$delete from public.center_sections where center_id = (select id from public.centers where slug = 'el-qusiya')$$
  ), false, 'stores of a section that is disabled in the center are not shown'
);
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is_empty(
  $$select id from public.stores where id = '00000000-0000-4000-9000-000000000003'$$, 'a store of a coming soon center is not shown'
);
select throws_ok('update public.stores set is_paused = true', '42501', null, 'a guest cannot change a store');
reset role;

-- merchant

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq(
  $$update public.stores set name = 'كشري' where id = '00000000-0000-4000-9000-000000000003' returning name$$,
  array['كشري'], 'a merchant prepares a store before the center opens'
);

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  $$update public.stores set is_paused = true, min_order_cents = 5000, logo_path = 'store_logo/1.webp', name_en = 'Grill'
    returning id, search_text$$,
  $$values ('00000000-0000-4000-9000-000000000001'::uuid, 'مشويات grill')$$,
  'a merchant updates their own store and no other, and the search text follows'
);
select throws_ok('update public.stores set center_id = center_id', '42501', null, 'a merchant cannot move the store to another center');
select throws_ok('update public.stores set section_id = section_id', '42501', null, 'a merchant cannot change the section');
select throws_ok('update public.stores set rating_sum = 5', '42501', null, 'a merchant cannot change the rating');
select throws_ok('update public.stores set merchant_id = merchant_id', '42501', null, 'a merchant cannot give the store away');
select throws_ok(
  $$update public.stores set zone_id = (select id from public.zones where name_en = 'test-manfalut')
    where id = '00000000-0000-4000-9000-000000000001'$$,
  '23503', null, 'a merchant cannot pick a zone of another center'
);
select throws_ok(
  $$update public.stores set logo_path = 'store_logo/2.webp' where id = '00000000-0000-4000-9000-000000000001'$$,
  'P0001', 'media_not_allowed', 'the logo of another merchant is refused'
);
select throws_ok(
  $$update public.stores set logo_path = 'product_image/1.webp' where id = '00000000-0000-4000-9000-000000000001'$$,
  'P0001', 'media_not_allowed', 'a product image is not a logo'
);
reset role;

-- hours

insert into public.store_hours (store_id, weekday, opens_at, closes_at) values
  ('00000000-0000-4000-9000-000000000003', 0, '10:00', '22:00');
set local role authenticated;
select lives_ok(
  $$insert into public.store_hours (store_id, weekday, opens_at, closes_at) values
    ('00000000-0000-4000-9000-000000000001', 0, '13:00', '02:00'), ('00000000-0000-4000-9000-000000000001', 1, '00:00', '00:00')$$,
  'a merchant sets hours that pass midnight, or a whole day'
);
select throws_ok(
  $$insert into public.store_hours (store_id, weekday, opens_at, closes_at) values
    ('00000000-0000-4000-9000-000000000001', 7, '13:00', '14:00')$$,
  '23514', null, 'a week has seven days'
);
select throws_ok(
  $$insert into public.store_hours (store_id, weekday, opens_at, closes_at) values
    ('00000000-0000-4000-9000-000000000002', 0, '13:00', '14:00')$$,
  '42501', null, 'a merchant cannot set the hours of another store'
);
select lives_ok('delete from public.store_hours where weekday = 1', 'a merchant removes a day');
reset role;
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  $$select weekday::integer from public.store_hours where store_id = '00000000-0000-4000-9000-000000000001'$$,
  array[0], 'a guest sees the hours of a visible store'
);
select is_empty(
  $$select weekday from public.store_hours where store_id = '00000000-0000-4000-9000-000000000003'$$,
  'a guest does not see the hours of a store that is not public'
);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select isnt_empty(
  $$select weekday from public.store_hours where store_id = '00000000-0000-4000-9000-000000000003'$$, 'its merchant sees them'
);
select throws_ok(
  $$update public.stores set name = E'\u00A0\u00A0' where id = '00000000-0000-4000-9000-000000000003'$$,
  '23514', null, 'a name of invisible spaces is rejected'
);
select throws_ok(
  $$update public.stores set phone = 'call me' where id = '00000000-0000-4000-9000-000000000003'$$,
  '23514', null, 'the phone of a store is a number'
);
reset role;

-- terms

insert into public.store_terms (store_id, commission_bps) values
  ('00000000-0000-4000-9000-000000000001', 800), ('00000000-0000-4000-9000-000000000002', 900);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq('select commission_bps from public.store_terms', array[800], 'a merchant sees only their own commission');
select is_empty('update public.store_terms set commission_bps = 0 returning store_id', 'a merchant cannot change the commission');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is_empty('select store_id from public.store_terms', 'a driver sees no commission');
select is_empty('update public.stores set is_paused = false returning id', 'a driver cannot change a store');

-- admin

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select is(
  (select count(*) from public.stores where id::text like '00000000-0000-4000-9000-%'), 3::bigint, 'an admin sees every store'
);
select results_eq(
  $$update public.stores set is_paused = false where id = '00000000-0000-4000-9000-000000000001' returning is_paused$$,
  array[false], 'an admin updates a store'
);
select results_eq(
  $$update public.store_hours set closes_at = '23:00' where store_id = '00000000-0000-4000-9000-000000000003' returning closes_at$$,
  array['23:00'::time], 'an admin changes hours'
);
select results_eq(
  $$update public.store_terms set commission_bps = 700 where store_id = '00000000-0000-4000-9000-000000000001' returning commission_bps$$,
  array[700], 'an admin changes a commission'
);
reset role;

-- a suspended merchant

update public.profiles set status = 'suspended' where id = '00000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is_empty(
  $$update public.stores set is_paused = false where id = '00000000-0000-4000-9000-000000000001' returning id$$,
  'a suspended merchant cannot change the store'
);
select is_empty('select store_id from public.store_terms', 'a suspended merchant sees no commission');
reset role;

select * from finish();
rollback;
