begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- 1 is a merchant, 2 an admin.
insert into auth.users (id, phone) values
  ('00000000-0000-4000-8000-000000000001', '201000000001'),
  ('00000000-0000-4000-8000-000000000002', '201000000002');
update public.profiles set full_name = 'Merchant', role = 'merchant', status = 'active' where id = '00000000-0000-4000-8000-000000000001';
update public.profiles set full_name = 'Admin', role = 'admin', status = 'active' where id = '00000000-0000-4000-8000-000000000002';

insert into public.governorates (slug, name_ar, name_en) values ('test-gov', 'محافظة', 'Governorate');
insert into public.centers (governorate_id, slug, name_ar, name_en, status)
select g.id, c.slug, 'مركز', 'Center', c.status::public.center_status
from public.governorates as g, (values ('test-active', 'hidden'), ('test-hidden', 'hidden')) as c (slug, status)
where g.slug = 'test-gov';
-- a center opens after it has a zone.
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'Zone', 1500 from public.centers where slug = 'test-active';
update public.centers set status = 'active' where slug = 'test-active';
insert into public.sections (slug, name_ar, name_en, kind, icon, color, is_returnable, is_active) values
  ('test-on', 'شغال', 'On', 'products', 'pill', 'teal', true, true),
  ('test-off', 'مقفول', 'Off', 'products', 'pill', 'teal', true, false);
insert into public.center_sections (center_id, section_id)
select c.id, s.id from public.centers as c, public.sections as s where c.slug like 'test-%' and s.slug like 'test-%';
insert into public.trades (slug, name_ar, name_en, icon, is_active) values
  ('test-on', 'شغالة', 'On', 'hammer', true), ('test-off', 'مقفولة', 'Off', 'hammer', false);

-- the four links as the owner sees them, so the guest is tested without a join that would filter by itself.
create temp table test_links as
select cs.center_id, cs.section_id
from public.center_sections as cs
join public.sections as s on s.id = cs.section_id
where s.slug like 'test-%';
grant select on test_links to anon;

-- rules

select throws_ok(
  $$insert into public.sections (slug, name_ar, name_en, kind, icon, color, is_returnable) values ('test-x', 'أ', 'a', 'service', 'pill', 'teal', true)$$,
  '23514', null, 'a service section has no return rule'
);
select throws_ok(
  $$insert into public.sections (slug, name_ar, name_en, kind, icon, color) values ('test-x', 'أ', 'a', 'products', 'pill', 'teal')$$,
  '23514', null, 'a product section needs a return rule'
);
select throws_ok(
  $$insert into public.sections (slug, name_ar, name_en, kind, icon, color, is_returnable) values ('test-x', 'أ', 'a', 'products', 'pill', 'navy', true)$$,
  '23514', null, 'navy is not a section color'
);
select throws_ok(
  $$insert into public.center_sections (center_id, section_id) select center_id, section_id from public.center_sections limit 1$$,
  '23505', null, 'a section is enabled once in a center'
);

-- guest

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  $$select slug from public.sections where slug like 'test-%'$$, array['test-on'], 'a guest sees active sections'
);
select results_eq(
  $$select slug from public.trades where slug like 'test-%'$$, array['test-on'], 'a guest sees active trades'
);
select is(
  (select count(*) from public.center_sections where (center_id, section_id) in (select * from test_links)),
  1::bigint, 'a guest sees an enabled section, unless it is closed or its center is hidden'
);
select throws_ok(
  $$insert into public.trades (slug, name_ar, name_en, icon) values ('test-x', 'أ', 'a', 'x')$$, '42501', null, 'a guest cannot add a trade'
);
reset role;

-- merchant

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is_empty(
  $$update public.sections set name_en = 'Mine' where slug = 'test-on' returning id$$, 'a merchant cannot change a section'
);
select is_empty('delete from public.center_sections returning center_id', 'a merchant cannot disable a section');
select throws_ok(
  $$insert into public.center_sections (center_id, section_id)
    select c.id, s.id from public.centers as c, public.sections as s where c.slug = 'manfalut' limit 1$$,
  '42501', null, 'a merchant cannot enable a section'
);

-- admin

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select is((select count(*) from public.sections where slug like 'test-%'), 2::bigint, 'an admin sees closed sections');
select lives_ok(
  $$insert into public.trades (slug, name_ar, name_en, icon) values ('test-new', 'جديدة', 'New', 'hammer')$$, 'an admin adds a trade'
);
select results_eq(
  $$update public.sections set name_en = 'Renamed', color = 'purple' where slug = 'test-on' returning name_en, color::text$$,
  $$values ('Renamed', 'purple')$$, 'an admin changes a section'
);
select isnt_empty(
  $$delete from public.center_sections where center_id = (select id from public.centers where slug = 'test-active') returning center_id$$,
  'an admin disables sections in a center'
);
reset role;

select * from finish();
rollback;
