begin;
create extension if not exists pgtap with schema extensions;
select plan(58);

-- 1 owns a restaurant, 2 another one, 3 a pharmacy. 4 is a customer, 5 a driver, 6 a suspended merchant,
-- 7 a merchant who waits, 8 somebody who has not finished registering.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 8) as n;
update public.profiles as p
set full_name = 'Test', role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'merchant', 'active'), (2, 'merchant', 'active'), (3, 'merchant', 'active'), (4, 'customer', 'active'),
  (5, 'driver', 'active'), (6, 'merchant', 'suspended'), (7, 'merchant', 'pending')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';

create function pg_temp.person(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.store(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-9000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.category(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-a000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.product(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-b000-%s', lpad(n::text, 12, '0'))::uuid $$;

insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select pg_temp.store(t.n), pg_temp.person(t.n), s.id, z.center_id, z.id, 'محل', '01012345678', 'شارع الجيش'
from (values (1, 'restaurants'), (2, 'restaurants'), (3, 'pharmacies'), (6, 'restaurants'), (7, 'restaurants')) as t (n, section)
join public.sections as s on s.slug = t.section
cross join public.zones as z
where z.name_en = 'test-zone';
-- 1 and 11 belong to store 1, 2 to store 2, 3 to store 3.
insert into public.store_categories (id, store_id, name, position) values
  (pg_temp.category(1), pg_temp.store(1), 'مشويات', 1), (pg_temp.category(11), pg_temp.store(1), 'سندوتشات', 2),
  (pg_temp.category(2), pg_temp.store(2), 'فئة', 7), (pg_temp.category(3), pg_temp.store(3), 'أدوية', 1);
insert into public.products (id, store_id, category_id, name, price_cents, position) values
  (pg_temp.product(1), pg_temp.store(1), pg_temp.category(1), 'كفتة', 12000, 4),
  (pg_temp.product(11), pg_temp.store(1), pg_temp.category(11), 'حواوشي', 4500, 9),
  (pg_temp.product(2), pg_temp.store(2), pg_temp.category(2), 'صنف محل تاني', 1000, 1);

create function pg_temp.option(name text, price integer default 0, id uuid default null) returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('id', id, 'name', name, 'price_cents', price, 'is_available', true)) $$;
create function pg_temp.options_group(name text, options jsonb, max integer default 1, min integer default 0, id uuid default null)
returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('id', id, 'name', name, 'min_select', min, 'max_select', max, 'options', options)) $$;
-- a form that is fine. each test changes one thing.
create function pg_temp.save(
  product uuid default null, category uuid default pg_temp.category(1), name text default 'كباب', price integer default 9000,
  groups jsonb default '[]', prescription boolean default false, name_en text default null, description text default null, seen timestamptz default null
) returns uuid language sql as $$
  select public.save_product(
    product, coalesce(seen, (select p.updated_at from public.products as p where p.id = product)), category, name, name_en, description, null, 'piece', price, true, prescription, groups
  ) $$;
create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(n)), true) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
create temp table saved (key text primary key, id uuid);
grant all on saved to authenticated;

-- a new item

set local role authenticated;
select pg_temp.sign_in(1);
select lives_ok(
  $$insert into saved select 'new', pg_temp.save(name => '  كباب  ', name_en => ' ', groups => jsonb_build_array(
    pg_temp.options_group('الحجم', jsonb_build_array(pg_temp.option('صغير'), pg_temp.option('كبير', 2000)), min => 1),
    pg_temp.options_group('إضافات', jsonb_build_array(pg_temp.option('طحينة', 500), pg_temp.option('سلطة', 1000)), max => 2)
  ))$$,
  'a merchant adds an item with its options'
);
select results_eq(
  $$select name, name_en, store_id, price_cents, position from public.products where id = (select id from saved where key = 'new')$$,
  $$values ('كباب'::text, null::text, pg_temp.store(1), 9000, 5)$$, 'the item is the last of its category'
);
select results_eq(
  $$select g.name, g.min_select::integer, g.max_select::integer, o.name, o.price_cents
    from public.product_option_groups as g join public.product_options as o on o.group_id = g.id
    where g.product_id = (select id from saved where key = 'new') order by g.position, o.position$$,
  $$values ('الحجم'::text, 1, 1, 'صغير'::text, 0), ('الحجم', 1, 1, 'كبير', 2000), ('إضافات', 0, 2, 'طحينة', 500), ('إضافات', 0, 2, 'سلطة', 1000)$$,
  'groups and options keep the order of the form'
);

-- changing it

insert into saved
select o.name, o.id from public.product_options as o
where o.group_id in (select g.id from public.product_option_groups as g where g.product_id = (select id from saved where key = 'new'));
insert into saved
select g.name, g.id from public.product_option_groups as g where g.product_id = (select id from saved where key = 'new');
create function pg_temp.saved(wanted text) returns uuid language sql as $$ select id from saved where key = wanted $$;

select is(
  pg_temp.save(product => pg_temp.saved('new'), price => 9500, groups => jsonb_build_array(
    pg_temp.options_group('الحجم', id => pg_temp.saved('الحجم'), min => 1, options => jsonb_build_array(
      pg_temp.option('وسط', 1000), pg_temp.option('كبير', 2500, pg_temp.saved('كبير'))
    ))
  )),
  pg_temp.saved('new'), 'saving again keeps the item'
);
select results_eq(
  $$select o.name, o.price_cents, o.id = pg_temp.saved('كبير')
    from public.product_options as o join public.product_option_groups as g on g.id = o.group_id
    where g.product_id = pg_temp.saved('new') order by g.position, o.position$$,
  $$values ('وسط'::text, 1000, false), ('كبير', 2500, true)$$,
  'an option that stays keeps its id, and what is not in the form is gone'
);
select is(
  (select position from public.products where id = pg_temp.saved('new')), 5, 'an item that stays in its category keeps its place'
);
select throws_ok(
  $$select pg_temp.save(product => pg_temp.saved('new'), price => 1, name => 'غلط', groups => jsonb_build_array(
    pg_temp.options_group('الحجم', id => pg_temp.saved('الحجم'), options => jsonb_build_array(pg_temp.option('وسط'))),
    pg_temp.options_group('فاضية', '[]')
  ))$$,
  'P0001', 'options_missing', 'one wrong group stops everything'
);
select results_eq(
  $$select p.name, p.price_cents, (select count(*)::integer from public.product_options as o join public.product_option_groups as g on g.id = o.group_id where g.product_id = p.id)
    from public.products as p where p.id = pg_temp.saved('new')$$,
  $$values ('كباب'::text, 9500, 2)$$, 'and nothing of it was saved'
);
select lives_ok(
  $$select pg_temp.save(product => pg_temp.saved('new'), category => pg_temp.category(11))$$, 'an item moves to another category'
);
select is((select position from public.products where id = pg_temp.saved('new')), 10, 'and is the last one there');

select throws_ok(
  $$select pg_temp.save(product => pg_temp.saved('new'), seen => '2026-01-01 00:00+00')$$,
  'P0001', 'item_changed', 'another device changed it after this form was opened'
);
select throws_ok(
  $$select pg_temp.save(product => pg_temp.saved('new'), groups => null)$$, 'P0001', 'item_changed', 'a form without its options deletes none'
);

-- what does not belong together

select throws_ok(
  $$select pg_temp.save(product => pg_temp.product(1), groups => jsonb_build_array(
    pg_temp.options_group('الحجم', id => gen_random_uuid(), options => jsonb_build_array(pg_temp.option('وسط')))
  ))$$,
  'P0001', 'item_changed', 'a group that is gone'
);
insert into public.product_option_groups (id, store_id, product_id, name)
values ('00000000-0000-4000-c000-000000000001', pg_temp.store(1), pg_temp.product(11), 'مجموعة');
insert into public.product_options (id, store_id, group_id, name)
values ('00000000-0000-4000-d000-000000000001', pg_temp.store(1), '00000000-0000-4000-c000-000000000001', 'اختيار');
select throws_ok(
  $$select pg_temp.save(product => pg_temp.product(1), groups => jsonb_build_array(
    pg_temp.options_group('الحجم', id => '00000000-0000-4000-c000-000000000001', options => jsonb_build_array(pg_temp.option('وسط')))
  ))$$,
  'P0001', 'item_changed', 'a group of another item'
);
select throws_ok(
  $$select pg_temp.save(product => pg_temp.product(1), groups => jsonb_build_array(
    pg_temp.options_group('الحجم', jsonb_build_array(pg_temp.option('وسط', id => '00000000-0000-4000-d000-000000000001')))
  ))$$,
  'P0001', 'item_changed', 'an option of another item'
);
select throws_ok($$select pg_temp.save(product => gen_random_uuid(), seen => now())$$, 'P0001', 'item_changed', 'an item that is gone');
select throws_ok('select pg_temp.save(product => pg_temp.product(2))', 'P0001', 'not_allowed', 'an item of another store');
select throws_ok('select pg_temp.save(category => pg_temp.category(2))', 'P0001', 'choice_required', 'a category of another store');
reset role;
select results_eq(
  'select name, price_cents from public.products where store_id = pg_temp.store(2)',
  $$values ('صنف محل تاني'::text, 1000)$$, 'the other store is as it was'
);
set local role authenticated;

-- values

select throws_ok($$select pg_temp.save(name => '   ')$$, 'P0001', 'item_name_invalid', 'a name of spaces');
select throws_ok($$select pg_temp.save(name => repeat('ا', 101))$$, 'P0001', 'item_name_invalid', 'a name that is too long');
select throws_ok($$select pg_temp.save(description => repeat('ا', 501))$$, 'P0001', 'text_too_long', 'a description that is too long');
select throws_ok('select pg_temp.save(price => 0)', 'P0001', 'price_invalid', 'no price');
select throws_ok(
  $$select pg_temp.save(groups => jsonb_build_array(pg_temp.options_group('م', jsonb_build_array(pg_temp.option('أ', -1)))))$$,
  'P0001', 'price_invalid', 'an option that lowers the price'
);
select throws_ok(
  $$select pg_temp.save(groups => jsonb_build_array(pg_temp.options_group(' ', jsonb_build_array(pg_temp.option('أ')))))$$,
  'P0001', 'label_invalid', 'a group without a name'
);
select throws_ok(
  $$select pg_temp.save(groups => jsonb_build_array(pg_temp.options_group('م', jsonb_build_array(pg_temp.option('')))))$$,
  'P0001', 'label_invalid', 'an option without a name'
);
select throws_ok(
  $$select pg_temp.save(groups => jsonb_build_array(pg_temp.options_group('م', max => 4, options =>
    jsonb_build_array(pg_temp.option('أ'), pg_temp.option('ب'), pg_temp.option('ج')))))$$,
  'P0001', 'options_limit_invalid', 'more choices than there are'
);
select throws_ok(
  $$select pg_temp.save(groups => jsonb_build_array(pg_temp.options_group('م', min => 2, options =>
    jsonb_build_array(pg_temp.option('أ'), pg_temp.option('ب')))))$$,
  'P0001', 'options_limit_invalid', 'more needed than allowed'
);
select throws_ok(
  $$select pg_temp.save(groups => (select jsonb_agg(pg_temp.options_group('م', jsonb_build_array(pg_temp.option('أ')))) from generate_series(1, 11)))$$,
  'P0001', 'too_many_options', 'eleven groups'
);
select throws_ok(
  $$select pg_temp.save(groups => jsonb_build_array(pg_temp.options_group('م', (select jsonb_agg(pg_temp.option('أ')) from generate_series(1, 31)))))$$,
  'P0001', 'too_many_options', 'thirty-one options'
);

-- prescriptions

select throws_ok('select pg_temp.save(prescription => true)', 'P0001', 'prescription_not_allowed', 'not in a restaurant');
select throws_ok(
  'update public.products set requires_prescription = true where id = pg_temp.product(1)',
  'P0001', 'prescription_not_allowed', 'nor by a direct write'
);
select pg_temp.sign_in(3);
select lives_ok('select pg_temp.save(category => pg_temp.category(3), prescription => true)', 'but in a pharmacy');

-- order

select pg_temp.sign_in(1);
select lives_ok(
  $$select public.reorder_menu('categories', array[pg_temp.category(11), pg_temp.category(2), pg_temp.category(1)])$$,
  'a merchant orders the categories'
);
select results_eq(
  'select id, position from public.store_categories where store_id = pg_temp.store(1) order by position',
  'values (pg_temp.category(11), 1), (pg_temp.category(1), 3)', 'they are in the new order'
);
select lives_ok(
  $$select public.reorder_menu('products', array[pg_temp.saved('new'), pg_temp.product(11)])$$, 'and the items of a category'
);
select results_eq(
  'select id from public.products where category_id = pg_temp.category(11) order by position',
  $$values (pg_temp.saved('new')), (pg_temp.product(11))$$, 'they are in the new order too'
);
reset role;
select is((select position from public.store_categories where id = pg_temp.category(2)), 7, 'another store keeps its order');
set local role authenticated;

-- hours

create function pg_temp.hours(days integer[], opens text default '13:00', closes text default '02:00') returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('weekday', d, 'opens_at', opens, 'closes_at', closes)), '[]') from unnest(days) as d $$;
select lives_ok('select public.save_store_hours(pg_temp.hours(array[0, 1, 2, 3, 4, 6]))', 'a merchant sets the hours of six days');
select lives_ok(
  $$select public.save_store_hours(pg_temp.hours(array[0, 1, 2, 3], '00:00', '00:00') || pg_temp.hours(array[4]))$$,
  'and then of five, some of them all day'
);
select results_eq(
  'select weekday::integer, opens_at, closes_at from public.store_hours where store_id = pg_temp.store(1) and weekday >= 3 order by weekday',
  $$values (3, '00:00'::time, '00:00'::time), (4, '13:00', '02:00')$$, 'only the days of the last form are open'
);
select throws_ok('select public.save_store_hours(pg_temp.hours(array[1, 1]))', 'P0001', 'hours_invalid', 'a day twice');
select throws_ok('select public.save_store_hours(pg_temp.hours(array[7]))', 'P0001', 'hours_invalid', 'an eighth day');
select throws_ok('select public.save_store_hours(pg_temp.hours(array[1], null))', 'P0001', 'hours_invalid', 'no opening time');
select throws_ok($$select public.save_store_hours(pg_temp.hours(array[1], '25:00'))$$, 'P0001', 'hours_invalid', 'a time that does not exist');
select throws_ok('select public.save_store_hours(null)', 'P0001', 'hours_invalid', 'nothing at all');
select lives_ok(
  $t$do $do$ begin
    begin perform public.save_store_hours('[{"weekday": 9, "opens_at": "10:00", "closes_at": "11:00"}]'); exception when others then null; end;
  end $do$ $t$,
  'a caller that goes on after the error'
);
select is(
  (select count(*)::integer from public.store_hours where store_id = pg_temp.store(1)), 5, 'wrong hours leave the old ones'
);

-- who

create function pg_temp.try_all(n integer) returns text[] language plpgsql as $$
declare
  answers text[] := '{}';
  statement text;
begin
  perform pg_temp.sign_in(n);
  foreach statement in array array[
    'select pg_temp.save()', $q$select public.reorder_menu('categories', '{}')$q$, $q$select public.save_store_hours('[]')$q$
  ] loop
    begin
      execute statement;
      answers := answers || 'done'::text;
    exception when others then
      answers := answers || sqlerrm;
    end;
  end loop;
  return answers;
end;
$$;
grant execute on function pg_temp.try_all(integer) to authenticated;
select is(
  (select array_agg(distinct answer) from unnest(array[4, 5, 6, 7, 8]) as n, unnest(pg_temp.try_all(n)) as answer),
  array['not_allowed'], 'nobody but an active merchant'
);

-- names of accounts

select pg_temp.sign_in(1);
select lives_ok(
  $$update public.profiles set full_name = 'اسم جديد' where id = pg_temp.person(1)$$, 'an active merchant changes the name of the account'
);
select pg_temp.sign_in(7);
select throws_ok(
  $$update public.profiles set full_name = 'اسم جديد' where id = pg_temp.person(7)$$, 'P0001', 'not_allowed', 'not while an admin looks at it'
);
select lives_ok($$update public.profiles set locale = 'en' where id = pg_temp.person(7)$$, 'the language is free');
reset role;
update public.profiles set status = 'rejected' where id = pg_temp.person(7);
set local role authenticated;
select throws_ok(
  $$update public.profiles set full_name = 'اسم جديد' where id = pg_temp.person(7)$$, 'P0001', 'not_allowed', 'nor after a rejection'
);
select pg_temp.sign_in(6);
select throws_ok(
  $$update public.profiles set full_name = 'اسم جديد' where id = pg_temp.person(6)$$, 'P0001', 'not_allowed', 'nor while suspended'
);
reset role;
set local request.jwt.claims = '';
select lives_ok(
  $$update public.profiles set full_name = 'اسم جديد' where id = pg_temp.person(7)$$, 'the server itself may'
);
set local role anon;
select throws_ok('select pg_temp.save()', '42501', null, 'guests do not save items');
select throws_ok($$select public.reorder_menu('categories', '{}')$$, '42501', null, 'nor order a menu');
select throws_ok($$select public.save_store_hours('[]')$$, '42501', null, 'nor set hours');

select * from finish();
rollback;
