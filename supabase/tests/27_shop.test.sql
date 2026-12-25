-- what a customer finds in a town: stores that have something to sell, their items, and whether they are open.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- 1 owns store 1 in el-qusiya, 2 is suspended and owns store 2 there, 3 owns store 3 in another open town.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 3) as n;
update public.profiles as p
set full_name = 'Test', role = 'merchant', status = (case t.n when 2 then 'suspended' else 'active' end)::public.account_status
from generate_series(1, 3) as t (n)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;

insert into public.governorates (slug, name_ar, name_en) values ('test-gov', 'محافظة', 'Governorate');
insert into public.centers (governorate_id, slug, name_ar, name_en, status)
select id, 'test-other', 'مركز', 'Center', 'hidden' from public.governorates where slug = 'test-gov';
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-' || slug, 1500 from public.centers where slug in ('el-qusiya', 'test-other');
insert into public.center_sections (center_id, section_id)
select c.id, s.id from public.centers as c, public.sections as s where c.slug = 'test-other' and s.slug = 'restaurants';
update public.centers set status = 'active' where slug = 'test-other';

insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', t.n)::uuid, format('00000000-0000-4000-8000-00000000000%s', t.n)::uuid,
  s.id, c.id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
from (values (1, 'el-qusiya'), (2, 'el-qusiya'), (3, 'test-other')) as t (n, center)
join public.centers as c on c.slug = t.center
join public.zones as z on z.name_en = 'test-' || t.center
join public.sections as s on s.slug = 'restaurants';
insert into public.store_categories (id, store_id, name, is_hidden)
select format('00000000-0000-4000-a000-00000000000%s', t.n)::uuid, format('00000000-0000-4000-9000-00000000000%s', t.store)::uuid, 'فئة', t.hidden
from (values (1, 1, false), (2, 2, false), (3, 3, false), (4, 1, true)) as t (n, store, hidden);
insert into public.products (id, store_id, category_id, name, name_en, price_cents, is_available)
select format('00000000-0000-4000-b000-00000000000%s', t.n)::uuid, format('00000000-0000-4000-9000-00000000000%s', t.store)::uuid,
  format('00000000-0000-4000-a000-00000000000%s', t.category)::uuid, t.name, t.name_en, 10000, t.available
from (values
  (1, 1, 1, 'كُفتة', 'Kofta', true),
  (2, 1, 1, 'كفتة خلصت', null, false),
  (3, 2, 2, 'كفتة الموقوف', null, true),
  (4, 3, 3, 'كفتة بعيدة', null, true),
  (5, 1, 4, 'كفتة مخفية', null, true),
  (6, 1, 1, 'خصم 50% _ كبير', null, true)
) as t (n, store, category, name, name_en, available);

-- item 1 is shown and item 5 is in a hidden category. each has a choice and an offer, and so has each category.
insert into public.product_option_groups (id, store_id, product_id, name)
select format('00000000-0000-4000-c000-00000000000%s', n)::uuid, '00000000-0000-4000-9000-000000000001',
  format('00000000-0000-4000-b000-00000000000%s', n)::uuid, 'إضافات'
from unnest(array[1, 5]) as n;
insert into public.product_options (store_id, group_id, name)
select g.store_id, g.id, 'جبنة' from public.product_option_groups as g where g.store_id = '00000000-0000-4000-9000-000000000001';
insert into public.offers (id, store_id, target, product_id, category_id, discount_type, percent, starts_at, ends_at)
select format('00000000-0000-4000-e000-00000000000%s', t.n)::uuid, '00000000-0000-4000-9000-000000000001', t.target::public.offer_target,
  case when t.product is not null then format('00000000-0000-4000-b000-00000000000%s', t.product)::uuid end,
  case when t.category is not null then format('00000000-0000-4000-a000-00000000000%s', t.category)::uuid end,
  'percent', 10, now() - interval '1 day', now() + interval '1 day'
from (values (1, 'product', 1, null), (2, 'product', 5, null), (3, 'category', null, 1), (4, 'category', null, 4), (5, 'store', null, null))
  as t (n, target, product, category);

create function pg_temp.town(wanted text) returns bigint language sql as $$ select id from public.centers where slug = wanted $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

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

-- a store needs something to sell

select is(pg_temp.guest_sees_after('select 1'), true, 'a guest sees a store with an item');
select is(
  pg_temp.guest_sees_after($$update public.products set is_available = false$$), false, 'not when everything is sold out'
);
select is(
  pg_temp.guest_sees_after(
    $$update public.products set is_available = false where id <> '00000000-0000-4000-b000-000000000005'$$
  ), false, 'nor when what is left is in a hidden category'
);
select is(
  pg_temp.guest_sees_after(
    $$update public.products set is_available = (id = '00000000-0000-4000-b000-000000000002')$$
  ), true, 'one item that is back brings the store back'
);

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  $$select id from public.products where store_id = '00000000-0000-4000-9000-000000000001' order by id$$,
  $$values ('00000000-0000-4000-b000-000000000001'::uuid), ('00000000-0000-4000-b000-000000000002'),
    ('00000000-0000-4000-b000-000000000006')$$,
  'a guest reads the items of shown categories, sold out ones too'
);
select results_eq(
  'select product_id from public.product_option_groups', $$values ('00000000-0000-4000-b000-000000000001'::uuid)$$,
  'and their choices only'
);
select results_eq(
  'select group_id from public.product_options', $$values ('00000000-0000-4000-c000-000000000001'::uuid)$$, 'with what is in them'
);
select results_eq(
  $$select right(id::text, 1) from public.offers order by id$$, array['1', '3', '5'], 'and no offer on something hidden'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(
  (select count(*) from public.products where store_id = '00000000-0000-4000-9000-000000000001'), 4::bigint,
  'the merchant reads the items of a hidden category as well'
);
select results_eq(
  $$select (select count(*) from public.product_option_groups), (select count(*) from public.product_options),
    (select count(*) from public.offers)$$,
  'values (2::bigint, 2::bigint, 5::bigint)', 'with their choices and offers'
);

-- searching

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  $$select name from public.search_products(pg_temp.town('el-qusiya'), ' كفته ')$$,
  array['كُفتة', 'كفتة خلصت'],
  'a search ignores marks and letter forms, puts what is available first, and leaves out hidden categories, suspended stores and other towns'
);
select results_eq(
  $$select name from public.search_products(pg_temp.town('el-qusiya'), 'KOF')$$, array['كُفتة'], 'it reads the english name'
);
select results_eq(
  $$select name from public.search_products(pg_temp.town('test-other'), 'كفتة')$$, array['كفتة بعيدة'], 'each town has its own'
);
select results_eq(
  $$select name from public.search_products(pg_temp.town('el-qusiya'), '0% _')$$, array['خصم 50% _ كبير'], 'signs are only text'
);
select is_empty($$select name from public.search_products(pg_temp.town('el-qusiya'), '%%')$$, 'and never match everything');
select is_empty($$select name from public.search_products(pg_temp.town('el-qusiya'), '\\')$$, 'nor does a backslash');
select is_empty($$select name from public.search_products(pg_temp.town('el-qusiya'), ' ك ')$$, 'one letter is too short');
select is_empty($$select name from public.search_products(pg_temp.town('el-qusiya'), repeat('ك', 61))$$, '61 letters are too long');
select is_empty($$select name from public.search_products(pg_temp.town('el-qusiya'), null)$$, 'nothing finds nothing');
reset role;
set local request.jwt.claims = '';

-- hours. packages/shared has the same cases for storeStatus. 24 december 2026 is a thursday.

insert into public.store_hours (store_id, weekday, opens_at, closes_at) values
  ('00000000-0000-4000-9000-000000000001', 4, '13:00', '02:00'), ('00000000-0000-4000-9000-000000000001', 6, '18:00', '23:00'),
  ('00000000-0000-4000-9000-000000000003', 4, '08:00', '08:00');
create function pg_temp.is_open(store integer, clock text) returns boolean language sql as $$
  select private.store_is_open(format('00000000-0000-4000-9000-00000000000%s', store)::uuid, (clock || '+02')::timestamptz) $$;
select is(pg_temp.is_open(1, '2026-12-24 12:59'), false, 'closed before it opens');
select is(pg_temp.is_open(1, '2026-12-24 13:00'), true, 'open from its first minute');
select is(pg_temp.is_open(1, '2026-12-24 23:00'), true, 'open before midnight');
select is(pg_temp.is_open(1, '2026-12-25 01:30'), true, 'still open after midnight');
select is(pg_temp.is_open(1, '2026-12-25 02:00'), false, 'closed when it closes');
select is(pg_temp.is_open(1, '2026-12-25 15:00'), false, 'closed on a day off');
select is(pg_temp.is_open(3, '2026-12-25 07:59'), true, 'equal times are a whole day');
select is(pg_temp.is_open(3, '2026-12-25 08:00'), false, 'and no longer');
select is(pg_temp.is_open(2, '2026-12-24 13:00'), false, 'a store without hours is closed');
update public.stores set is_paused = true where id = '00000000-0000-4000-9000-000000000001';
select is(pg_temp.is_open(1, '2026-12-24 23:00'), false, 'a paused store is closed whatever its hours say');

-- offers. packages/shared has the same cases for offerRunsAt.

create function pg_temp.runs(
  clock text, days smallint[] default null, hours_from time default null, hours_to time default null,
  active boolean default true, stopped timestamptz default null
) returns boolean language plpgsql as $$
declare
  offer public.offers;
begin
  insert into public.offers (store_id, target, discount_type, percent, starts_at, ends_at, weekdays, daily_from, daily_to, is_active, stopped_at)
  values (
    '00000000-0000-4000-9000-000000000001', 'store', 'percent', 10, '2026-12-01 00:00+00', '2026-12-31 22:00+00',
    days, hours_from, hours_to, active, stopped
  ) returning * into offer;
  return private.offer_runs(offer, (clock || '+02')::timestamptz);
end;
$$;
select is(pg_temp.runs('2026-12-24 16:00'), true, 'an offer runs all the time');
select is(pg_temp.runs('2026-12-01 01:59'), false, 'not before it starts');
select is(pg_temp.runs('2027-01-01 00:00'), false, 'nor when it ends');
select is(pg_temp.runs('2026-12-24 16:00', active => false), false, 'nor while it is off');
select is(pg_temp.runs('2026-12-24 16:00', stopped => '2026-12-20'), false, 'nor after an admin stopped it');
select is(pg_temp.runs('2026-12-24 15:00', hours_from => '15:00', hours_to => '18:00'), true, 'it starts with its hours');
select is(pg_temp.runs('2026-12-24 18:00', hours_from => '15:00', hours_to => '18:00'), false, 'and ends with them');
select is(pg_temp.runs('2026-12-24 16:00', array[4]::smallint[]), true, 'on its day');
select is(pg_temp.runs('2026-12-24 16:00', array[5, 6]::smallint[]), false, 'not on another');
select is(pg_temp.runs('2026-12-24 23:00', array[4]::smallint[], '22:00', '02:00'), true, 'before midnight');
select is(pg_temp.runs('2026-12-25 01:00', array[4]::smallint[], '22:00', '02:00'), true, 'after midnight it belongs to the evening before');
select is(pg_temp.runs('2026-12-24 01:00', array[4]::smallint[], '22:00', '02:00'), false, 'not to the evening that comes');

select * from finish();
rollback;
