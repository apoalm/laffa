begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- 1 is a customer, 2 a merchant, 3 an admin, 4 a suspended admin.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 4) as n;
update public.profiles as p
set full_name = 'Test', role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'customer', 'active'), (2, 'merchant', 'active'), (3, 'admin', 'active'), (4, 'admin', 'suspended')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;

insert into public.governorates (slug, name_ar, name_en) values
  ('test-open', 'مفتوحة', 'Open'), ('test-closed', 'مقفولة', 'Closed');
insert into public.centers (governorate_id, slug, name_ar, name_en, status)
select g.id, c.slug, 'مركز', 'Center', c.status::public.center_status
from (values
  ('test-open', 'test-active', 'hidden'), ('test-open', 'test-soon', 'coming_soon'),
  ('test-open', 'test-hidden', 'hidden'), ('test-closed', 'test-lonely', 'hidden')
) as c (governorate, slug, status)
join public.governorates as g on g.slug = c.governorate;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, is_active)
select c.id, z.name, z.name, 1500, z.is_active
from (values
  ('test-active', 'zone-on', true), ('test-active', 'zone-off', false), ('test-hidden', 'zone-hidden', true)
) as z (center, name, is_active)
join public.centers as c on c.slug = z.center;
-- a center opens after it has a zone.
update public.centers set status = 'active' where slug = 'test-active';

select is(
  (
    select row(status, max_order_cents, max_open_orders_per_driver, max_open_now_jobs)::text
    from public.centers where slug = 'test-hidden'
  ),
  '(hidden,100000,2,1)', 'a center has its default limits'
);
select throws_ok(
  $$insert into public.centers (governorate_id, slug, name_ar, name_en)
    select id, 'Bad Slug', 'أ', 'a' from public.governorates where slug = 'test-open'$$,
  '23514', null, 'a slug has only small letters, digits and dashes'
);
select throws_ok(
  $$update public.zones set delivery_fee_cents = -1 where name_en = 'zone-on'$$, '23514', null, 'a delivery fee is not negative'
);
select throws_ok(
  $$delete from public.centers where slug = 'test-active'$$, '23503', null, 'a center with zones cannot be deleted'
);
select throws_ok('insert into public.platform_settings default values', '23505', null, 'platform settings are one row');

-- guest

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  $$select slug from public.centers where slug like 'test-%' order by slug$$,
  array['test-active', 'test-soon'], 'a guest sees active and coming soon centers'
);
select results_eq(
  $$select slug from public.governorates where slug like 'test-%'$$,
  array['test-open'], 'a guest does not see a governorate whose centers are all hidden'
);
select results_eq(
  $$select name_en from public.zones where name_en like 'zone-%'$$,
  array['zone-on'], 'a guest sees active zones of visible centers'
);
select throws_ok('select driver_fee_cents from public.platform_settings', '42501', null, 'a guest cannot read platform settings');
reset role;

-- customer and merchant

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is_empty(
  $$update public.centers set status = 'active' where slug = 'test-soon' returning id$$, 'a customer cannot open a center'
);
select throws_ok(
  $$insert into public.governorates (slug, name_ar, name_en) values ('test-mine', 'أ', 'a')$$,
  '42501', null, 'a customer cannot add a governorate'
);
select is_empty('select id from public.platform_settings', 'a customer sees no platform settings');
select is_empty('update public.platform_settings set driver_fee_cents = 0 returning id', 'a customer cannot change platform settings');

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq(
  $$select slug from public.centers where slug like 'test-%' order by slug$$,
  array['test-active', 'test-soon'], 'a merchant sees the same centers as a guest'
);
select is_empty(
  $$update public.zones set delivery_fee_cents = 0 where name_en = 'zone-on' returning id$$, 'a merchant cannot change a delivery fee'
);
select throws_ok(
  $$insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
    select id, 'أ', 'a', 0 from public.centers where slug = 'test-active'$$,
  '42501', null, 'a merchant cannot add a zone'
);

-- suspended admin

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select is_empty(
  $$update public.centers set status = 'active' where slug = 'test-soon' returning id$$, 'a suspended admin cannot open a center'
);

-- admin

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is(
  (select count(*) from public.centers where slug like 'test-%'), 4::bigint, 'an admin sees hidden centers'
);
select is(
  (select count(*) from public.zones where name_en like 'zone-%'), 3::bigint, 'an admin sees every zone'
);
select lives_ok(
  $$with g as (
      insert into public.governorates (slug, name_ar, name_en) values ('test-new', 'جديدة', 'New') returning id
    )
    insert into public.centers (governorate_id, slug, name_ar, name_en) select id, 'test-new-center', 'جديد', 'New' from g$$,
  'an admin adds a governorate and a center'
);
select lives_ok(
  $$insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, delivery_minutes)
    select id, 'جديدة', 'zone-new', 2000, 15 from public.centers where slug = 'test-new-center'$$,
  'an admin adds a zone'
);
select results_eq(
  $$update public.centers set status = 'active' where slug = 'test-new-center' returning status::text$$,
  array['active'], 'an admin opens a center'
);
select results_eq(
  'update public.platform_settings set driver_fee_cents = 250 returning driver_fee_cents, default_commission_bps, subscription_cents',
  'values (250, 1000, null::integer)', 'an admin changes platform settings'
);
reset role;

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq(
  $$select name_en from public.zones where name_en = 'zone-new'$$, array['zone-new'], 'a guest sees the opened center'
);
reset role;

select * from finish();
rollback;
