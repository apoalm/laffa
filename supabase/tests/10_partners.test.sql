begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- 1 and 2 are drivers, 3 and 4 craftsmen, 5 a driver under review, 6 a customer, 7 an admin, 8 a suspended driver.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 8) as n;
update public.profiles as p
set full_name = 'Test', role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'driver', 'active'), (2, 'driver', 'active'), (3, 'craftsman', 'active'), (4, 'craftsman', 'active'),
  (5, 'driver', 'pending'), (6, 'customer', 'active'), (7, 'admin', 'active'), (8, 'driver', 'suspended')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;

insert into public.drivers (profile_id, center_id)
select p.id, c.id from public.profiles as p, public.centers as c
where p.role = 'driver' and p.id::text like '00000000-0000-4000-8000-%' and c.slug = 'el-qusiya';
insert into public.craftsmen (profile_id, center_id)
select p.id, c.id from public.profiles as p, public.centers as c
where p.role = 'craftsman' and p.id::text like '00000000-0000-4000-8000-%' and c.slug = 'el-qusiya';
insert into public.craftsman_trades (craftsman_id, trade_id)
select c.profile_id, t.id from public.craftsmen as c, public.trades as t where t.slug = 'plumber';
insert into public.craftsman_subscriptions (craftsman_id, ends_at)
select profile_id, now() + interval '2 months' from public.craftsmen;
insert into public.partner_applications (profile_id) values
  ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000005');

-- driver

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  'select profile_id, is_available from public.drivers',
  $$values ('00000000-0000-4000-8000-000000000001'::uuid, false)$$, 'a driver sees only their own row, and starts unavailable'
);
select results_eq(
  'update public.drivers set is_available = true returning profile_id',
  array['00000000-0000-4000-8000-000000000001'::uuid], 'a driver becomes available, and nobody else does'
);
select throws_ok(
  $$update public.drivers set free_until = now() + interval '10 years'$$, '42501', null, 'a driver cannot extend the free period'
);
select throws_ok('update public.drivers set center_id = center_id', '42501', null, 'a driver cannot change center');
select throws_ok('delete from public.drivers', '42501', null, 'a driver cannot delete the row');

-- partners who may not work

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select results_eq(
  'select profile_id from public.partner_applications',
  array['00000000-0000-4000-8000-000000000005'::uuid], 'a driver under review sees only their own application'
);
select throws_ok(
  'update public.partner_applications set reviewed_at = now()', '42501', null, 'a driver under review cannot change the review'
);
select is_empty('update public.drivers set is_available = true returning profile_id', 'a driver under review cannot become available');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000008", "role": "authenticated"}';
select is_empty('update public.drivers set is_available = true returning profile_id', 'a suspended driver cannot become available');

-- craftsman

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq(
  'select profile_id, rating_count, rating_avg, completed_jobs from public.craftsmen',
  $$values ('00000000-0000-4000-8000-000000000003'::uuid, 0, null::numeric, 0)$$,
  'a craftsman sees only their own row, without a rating yet'
);
select results_eq(
  'update public.craftsmen set is_available = true returning profile_id',
  array['00000000-0000-4000-8000-000000000003'::uuid], 'a craftsman becomes available, and nobody else does'
);
select throws_ok('update public.craftsmen set rating_sum = 5', '42501', null, 'a craftsman cannot change the rating');
select results_eq(
  $$select t.craftsman_id, s.craftsman_id, s.status::text
    from public.craftsman_trades as t cross join public.craftsman_subscriptions as s$$,
  $$values ('00000000-0000-4000-8000-000000000003'::uuid, '00000000-0000-4000-8000-000000000003'::uuid, 'trial')$$,
  'a craftsman sees only their own trades and subscription'
);
select throws_ok(
  $$update public.craftsman_subscriptions set ends_at = now() + interval '10 years'$$, '42501', null, 'a craftsman cannot extend the subscription'
);
select throws_ok(
  $$insert into public.craftsman_trades (craftsman_id, trade_id)
    select '00000000-0000-4000-8000-000000000003', id from public.trades where slug = 'painter'$$,
  '42501', null, 'a craftsman cannot add a trade'
);

-- customer

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000006", "role": "authenticated"}';
select is(
  (
    select (select count(*) from public.drivers) + (select count(*) from public.craftsmen)
      + (select count(*) from public.craftsman_trades) + (select count(*) from public.craftsman_subscriptions)
      + (select count(*) from public.partner_applications)
  ), 0::bigint, 'a customer sees no partner'
);

-- admin

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';
select is(
  (
    select row(
      (select count(*) from public.drivers), (select count(*) from public.craftsmen),
      (select count(*) from public.craftsman_trades), (select count(*) from public.craftsman_subscriptions),
      (select count(*) from public.partner_applications)
    )::text
  ), '(4,2,2,2,2)', 'an admin sees every partner'
);
reset role;

-- guest

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select profile_id from public.craftsmen', '42501', null, 'a guest cannot read craftsmen');
reset role;

select * from finish();
rollback;
