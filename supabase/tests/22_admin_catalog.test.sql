begin;
create extension if not exists pgtap with schema extensions;
-- tells how a row is locked.
create extension if not exists pgrowlocks with schema extensions;
select plan(37);

-- 1 is an admin, 2 a merchant.
insert into auth.users (id, phone) values
  ('00000000-0000-4000-8000-000000000001', '201000000001'), ('00000000-0000-4000-8000-000000000002', '201000000002');
update public.profiles set full_name = 'Admin', role = 'admin', status = 'active' where id = '00000000-0000-4000-8000-000000000001';
update public.profiles set full_name = 'Merchant', role = 'merchant', status = 'active' where id = '00000000-0000-4000-8000-000000000002';

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';

-- slugs

select results_eq(
  $$insert into public.governorates (name_ar, name_en) values ('جديدة', '  Test  New! ') returning slug$$,
  array['test-new'], 'a governorate gets a slug from its english name'
);
create temp view gov as select id from public.governorates where slug = 'test-new';
select results_eq(
  $$insert into public.centers (governorate_id, name_ar, name_en) select id, 'مركز', 'Test Center' from gov returning slug$$,
  array['test-center'], 'a center too'
);
select results_eq(
  $$insert into public.centers (governorate_id, name_ar, name_en) select id, 'مركز', 'Test center' from gov returning slug$$,
  array['test-center-2'], 'the same name gets a number'
);
select results_eq(
  $$insert into public.centers (governorate_id, name_ar, name_en) select id, 'مركز', 'TEST CENTER' from gov returning slug$$,
  array['test-center-3'], 'and the next one the next number'
);
select results_eq(
  $$insert into public.centers (governorate_id, name_ar, name_en) select id, 'مركز', 'مركز' from gov returning slug$$,
  array['item'], 'a name without latin letters still works'
);
select results_eq(
  $$insert into public.centers (governorate_id, slug, name_ar, name_en) select id, 'test-own', 'مركز', 'Name' from gov returning slug$$,
  array['test-own'], 'a slug that is given stays'
);
select results_eq(
  $$insert into public.sections (name_ar, name_en, kind, icon, color, is_returnable)
    values ('كتب', 'Test Books & More', 'products', 'book-open', 'teal', true) returning slug$$,
  array['test-books-more'], 'a section gets a slug'
);
select results_eq(
  $$insert into public.trades (name_ar, name_en, icon) values ('جنايني', 'Test Gardener', 'leaf') returning slug$$,
  array['test-gardener'], 'a trade gets a slug'
);

-- an open center has an open zone

select throws_ok(
  $$update public.centers set status = 'active' where slug = 'test-center'$$, 'P0001', 'center_needs_zone', 'a center without zones cannot open'
);
select lives_ok(
  $$update public.centers set status = 'coming_soon' where slug = 'test-center'$$, 'but it can be announced'
);
select throws_ok(
  $$insert into public.centers (governorate_id, name_ar, name_en, status) select id, 'مركز', 'X', 'active' from gov$$,
  'P0001', 'center_needs_zone', 'a new center cannot start open'
);
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, is_active)
select c.id, z.name, z.name, 1500, z.is_active
from public.centers as c, (values ('test-a', false), ('test-b', false)) as z (name, is_active) where c.slug = 'test-center';
select throws_ok(
  $$update public.centers set status = 'active' where slug = 'test-center'$$, 'P0001', 'center_needs_zone', 'closed zones do not count'
);
select lives_ok($$update public.zones set is_active = true where name_en in ('test-a', 'test-b')$$, 'an admin opens the zones');
select lives_ok($$update public.centers set status = 'active' where slug = 'test-center'$$, 'and then the center');
select throws_ok(
  $$update public.zones set is_active = false where name_en in ('test-a', 'test-b')$$,
  'P0001', 'center_needs_zone', 'closing every zone at once is refused'
);
select lives_ok($$update public.zones set is_active = false where name_en = 'test-a'$$, 'one of two zones can close');
select throws_ok(
  $$update public.zones set is_active = false where name_en = 'test-b'$$, 'P0001', 'center_needs_zone', 'the last one cannot'
);
select throws_ok(
  $$delete from public.zones where name_en = 'test-b'$$, 'P0001', 'center_needs_zone', 'nor be deleted'
);
select throws_ok(
  $$update public.zones set center_id = (select id from public.centers where slug = 'test-own') where name_en = 'test-b'$$,
  'P0001', 'center_needs_zone', 'nor move away'
);
select lives_ok(
  $$update public.zones set delivery_fee_cents = 2000, is_active = true where name_en = 'test-b'$$, 'its fee can change'
);
select lives_ok($$update public.centers set max_order_cents = 50000 where slug = 'test-center'$$, 'and the limits of the center');
select lives_ok($$delete from public.zones where name_en = 'test-a'$$, 'a closed zone can be deleted');
select lives_ok($$update public.centers set status = 'coming_soon' where slug = 'test-center'$$, 'the center closes');
select lives_ok($$update public.zones set is_active = false where name_en = 'test-b'$$, 'and then its last zone can');
reset role;
-- one session cannot race with itself, so this looks for the lock that makes another admin wait. without it,
-- the center could open at the moment when its last zone closes.
create function pg_temp.is_locked(center text) returns boolean language sql as $$
  select coalesce(bool_or('For No Key Update' = any (l.modes)), false)
  from extensions.pgrowlocks('public.centers') as l join public.centers as c on c.ctid = l.locked_row where c.slug = center;
$$;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'test-c', 'test-c', 1500 from public.centers where slug = 'test-center-3';
select is(pg_temp.is_locked('test-center-3'), false, 'adding a zone does not lock its center');
update public.zones set is_active = false where name_en = 'test-c';
select is(pg_temp.is_locked('test-center-3'), true, 'closing one does, even if the center is not open yet');
set local role authenticated;

-- sections

select throws_ok(
  $$update public.sections set kind = 'service', is_returnable = null where slug = 'test-books-more'$$,
  '42501', null, 'the kind of a section stays'
);
select throws_ok($$update public.sections set slug = 'x' where slug = 'test-books-more'$$, '42501', null, 'and its slug');
select results_eq(
  $$update public.sections set name_ar = 'مكتبات', name_en = 'Bookshops', icon = 'book', color = 'orange', is_returnable = false,
      is_active = false where slug = 'test-books-more' returning color::text$$,
  array['orange'], 'everything else can change'
);

-- order

insert into public.trades (name_ar, name_en, icon, position) values
  ('أ', 'Test One', 'x', 7), ('ب', 'Test Two', 'x', 8), ('ج', 'Test Three', 'x', 9);
create function pg_temp.trades(names text[]) returns bigint[] language sql as $$
  select array(select t.id from unnest(names) with ordinality as n (name, i) join public.trades as t on t.name_en = n.name order by i);
$$;
select lives_ok(
  $$select public.reorder('trades', pg_temp.trades(array['Test Three', 'Test One', 'Test Two']) || 0::bigint)$$,
  'an admin saves an order, and an id that is gone does not matter'
);
select results_eq(
  $$select name_en from public.trades where name_en in ('Test One', 'Test Two', 'Test Three') order by position$$,
  array['Test Three', 'Test One', 'Test Two'], 'the trades have it'
);
select lives_ok(
  $$select public.reorder('sections', array(select id from public.sections order by position desc, id))$$, 'an admin turns the sections around'
);
select is(
  (select slug from public.sections where position = (select max(position) from public.sections)), 'test-books-more',
  'the first section is the last'
);
insert into public.banners (title_ar, title_en, color, icon, target, section_id, position)
select t.name, t.name, 'yellow', 'gift', 'section', s.id, 5
from public.sections as s, (values ('test-first'), ('test-second')) as t (name) where s.slug = 'restaurants';
select public.reorder('banners', array(select id from public.banners where title_en like 'test-%' order by title_en desc));
select results_eq(
  $$select title_en from public.banners where title_en like 'test-%' order by position$$,
  array['test-second', 'test-first'], 'banners have an order too'
);

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok($$select public.reorder('trades', array[1])$$, 'P0001', 'not_allowed', 'a merchant cannot change an order');
reset role;
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$select public.reorder('trades', array[1])$$, '42501', null, 'nor a guest');
reset role;
select ok(
  not has_function_privilege('service_role', 'public.reorder(public.ordered_list, bigint[])', 'execute'),
  'nor service_role'
);

select * from finish();
rollback;
