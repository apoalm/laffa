begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

-- 1 and 2 own stores 1 and 2, 3 is an admin.
insert into auth.users (id, phone) values
  ('00000000-0000-4000-8000-000000000001', '201000000001'), ('00000000-0000-4000-8000-000000000002', '201000000002'),
  ('00000000-0000-4000-8000-000000000003', '201000000003');
update public.profiles set full_name = 'Admin', role = 'admin', status = 'active' where id = '00000000-0000-4000-8000-000000000003';
update public.profiles set full_name = 'Merchant', role = 'merchant', status = 'active'
where id in ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002');
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', n)::uuid, format('00000000-0000-4000-8000-00000000000%s', n)::uuid,
  s.id, z.center_id, z.id, 'محل', '01012345678', 'شارع الجيش'
from generate_series(1, 2) as n, public.sections as s, public.zones as z
where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.store_categories (id, store_id, name) values
  ('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-9000-000000000002', 'فئة محل تاني');
insert into public.products (id, store_id, category_id, name, sale_unit, price_cents) values
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-9000-000000000002',
   '00000000-0000-4000-a000-000000000002', 'صنف محل تاني', 'piece', 1000);

-- a merchant builds the menu

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok(
  $$insert into public.store_categories (id, store_id, name, is_hidden) values
    ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-9000-000000000001', 'مشويات', false),
    ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-9000-000000000001', 'مخفية', true),
    ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-9000-000000000001', 'فاضية', false)$$,
  'a merchant adds categories'
);
select lives_ok(
  $$insert into public.products (id, store_id, category_id, name, name_en, sale_unit, price_cents, is_available) values
    ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-9000-000000000001',
     '00000000-0000-4000-a000-000000000001', 'كفتة', 'Kofta', 'piece', 12000, false)$$,
  'a merchant adds a product'
);
select lives_ok(
  $$insert into public.product_option_groups (id, store_id, product_id, name, min_select, max_select) values
    ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-9000-000000000001',
     '00000000-0000-4000-b000-000000000001', 'الحجم', 1, 1)$$,
  'a merchant adds a group of options'
);
select lives_ok(
  $$insert into public.product_options (store_id, group_id, name, price_cents) values
    ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-c000-000000000001', 'كبير', 2000)$$,
  'a merchant adds an option'
);

-- rules

select throws_ok(
  $$insert into public.products (store_id, name, sale_unit, price_cents) values
    ('00000000-0000-4000-9000-000000000001', 'صنف', 'piece', 1000)$$,
  '23502', null, 'a product needs a category'
);
select throws_ok(
  $$insert into public.products (store_id, category_id, name, sale_unit, price_cents) values
    ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-a000-000000000002', 'صنف', 'piece', 1000)$$,
  '23503', null, 'a product cannot be in a category of another store'
);
select throws_ok('update public.products set price_cents = 0', '23514', null, 'a product is not free');
select throws_ok('update public.product_options set price_cents = -1', '23514', null, 'an option does not lower the price');
select throws_ok(
  'update public.product_option_groups set min_select = 2', '23514', null, 'a group cannot require more options than it allows'
);
select throws_ok(
  $$delete from public.store_categories where id = '00000000-0000-4000-a000-000000000001'$$,
  '23503', null, 'a category with products cannot be deleted'
);
select lives_ok(
  $$delete from public.store_categories where id = '00000000-0000-4000-a000-000000000004'$$, 'an empty category can be deleted'
);

-- another store

select throws_ok(
  $$insert into public.products (store_id, category_id, name, sale_unit, price_cents) values
    ('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-a000-000000000002', 'صنف', 'piece', 1000)$$,
  '42501', null, 'a merchant cannot add a product to another store'
);
select is_empty(
  $$update public.products set price_cents = 1 where id = '00000000-0000-4000-b000-000000000002' returning id$$,
  'a merchant cannot change a product of another store'
);
select is_empty(
  $$delete from public.products where id = '00000000-0000-4000-b000-000000000002' returning id$$,
  'a merchant cannot delete a product of another store'
);
select throws_ok(
  $$update public.products set store_id = '00000000-0000-4000-9000-000000000002',
      category_id = '00000000-0000-4000-a000-000000000002'
    where id = '00000000-0000-4000-b000-000000000001'$$,
  '42501', null, 'a merchant cannot move a product to another store'
);
select results_eq(
  $$select id from public.store_categories where store_id = '00000000-0000-4000-9000-000000000001' order by id$$,
  array['00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000003']::uuid[],
  'a merchant sees their own hidden category'
);
reset role;

-- guest. without this item the store would have nothing to sell, and would not show at all.

insert into public.products (store_id, category_id, name, price_cents) values
  ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-a000-000000000001', 'حواوشي', 4500);
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  $$select id from public.store_categories where store_id = '00000000-0000-4000-9000-000000000001'$$,
  array['00000000-0000-4000-a000-000000000001'::uuid], 'a guest does not see a hidden category'
);
select results_eq(
  $$select p.name, p.is_available, g.name, o.name, o.price_cents
    from public.products as p
    join public.product_option_groups as g on g.product_id = p.id
    join public.product_options as o on o.group_id = g.id
    where p.store_id = '00000000-0000-4000-9000-000000000001'$$,
  $$values ('كفتة', false, 'الحجم', 'كبير', 2000)$$, 'a guest sees a sold out product with its options'
);
select throws_ok('delete from public.products', '42501', null, 'a guest cannot delete products');
reset role;

-- admin

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select lives_ok(
  $$insert into public.store_categories (store_id, name) values ('00000000-0000-4000-9000-000000000002', 'من الأدمن')$$,
  'an admin adds a category to any store'
);
select lives_ok(
  $$insert into public.product_option_groups (id, store_id, product_id, name) values
    ('00000000-0000-4000-c000-000000000009', '00000000-0000-4000-9000-000000000002', '00000000-0000-4000-b000-000000000002', 'إضافات')$$,
  'and a group of options'
);
select lives_ok(
  $$insert into public.product_options (store_id, group_id, name) values
    ('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-c000-000000000009', 'جبنة')$$,
  'and an option'
);
select results_eq(
  $$update public.products set price_cents = 1100 where id = '00000000-0000-4000-b000-000000000002' returning price_cents$$,
  array[1100], 'an admin changes a product of any store'
);
reset role;

-- a suspended merchant

set local request.jwt.claims = '';
update public.profiles set status = 'suspended' where id = '00000000-0000-4000-8000-000000000001';
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is(
  (
    select row(
      (select count(*) from public.store_categories where store_id = '00000000-0000-4000-9000-000000000001'),
      (select count(*) from public.products where store_id = '00000000-0000-4000-9000-000000000001'),
      (select count(*) from public.product_option_groups where store_id = '00000000-0000-4000-9000-000000000001'),
      (select count(*) from public.product_options where store_id = '00000000-0000-4000-9000-000000000001')
    )::text
  ), '(0,0,0,0)', 'the menu of a suspended merchant is gone at once'
);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is_empty('update public.products set price_cents = 1 returning id', 'a suspended merchant cannot change products');
reset role;
set local request.jwt.claims = '';
update public.profiles set status = 'active' where id = '00000000-0000-4000-8000-000000000001';

-- deleting

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  $$delete from public.products where id = '00000000-0000-4000-b000-000000000001' returning id$$,
  array['00000000-0000-4000-b000-000000000001'::uuid], 'a merchant deletes a product'
);
select is(
  (select count(*) from public.product_options where store_id = '00000000-0000-4000-9000-000000000001'),
  0::bigint, 'the options of a deleted product go with it'
);
select is(
  (select search_text from public.products where id = '00000000-0000-4000-b000-000000000002'), 'صنف محل تاني',
  'products have a search text'
);
reset role;

select * from finish();
rollback;
