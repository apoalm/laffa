begin;
create extension if not exists pgtap with schema extensions;
select plan(81);

-- 1 is a merchant, 2 and 3 drivers, 4 a craftsman, 5 a second merchant, 6 a customer, 7 an admin,
-- 8 a suspended admin, 9 a driver who has sent nothing, 10 another admin, 11 a second craftsman.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 11) as n;
update public.profiles as p
set full_name = 'Test', role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'merchant', 'pending'), (2, 'driver', 'pending'), (3, 'driver', 'pending'), (4, 'craftsman', 'pending'),
  (5, 'merchant', 'pending'), (6, 'customer', 'active'), (7, 'admin', 'active'), (8, 'admin', 'suspended'),
  (9, 'driver', 'pending'), (10, 'admin', 'active'), (11, 'craftsman', 'pending')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;

insert into public.governorates (slug, name_ar, name_en) values ('test-gov', 'محافظة', 'Governorate');
insert into public.centers (governorate_id, slug, name_ar, name_en, status)
select id, 'test-other', 'مركز', 'Center', 'hidden' from public.governorates where slug = 'test-gov';
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select c.id, z.name, z.name, 1500
from public.centers as c
join (values ('el-qusiya', 'test-one'), ('el-qusiya', 'test-two'), ('test-other', 'test-far')) as z (center, name)
  on z.center = c.slug;
insert into public.center_sections (center_id, section_id)
select c.id, s.id from public.centers as c, public.sections as s where c.slug = 'test-other' and s.slug = 'restaurants';

create temp table ids as
select 'center:' || slug as key, id from public.centers union all select 'zone:' || name_en, id from public.zones;
grant select on ids to anon, authenticated;
create function pg_temp.id(wanted text) returns bigint language sql as $$ select id from ids where key = wanted $$;
create function pg_temp.person(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid;
$$;

insert into public.stores (merchant_id, section_id, center_id, zone_id, name, phone, address)
select pg_temp.person(t.n), s.id, pg_temp.id('center:el-qusiya'), pg_temp.id('zone:test-one'), 'محل', '0882345678', 'شارع الجيش'
from (values (1, 'restaurants'), (5, 'supermarket')) as t (n, section) join public.sections as s on s.slug = t.section;
insert into public.store_categories (store_id, name) select s.id, 'فئة' from public.stores as s where s.name = 'محل';
insert into public.products (store_id, category_id, name, price_cents)
select c.store_id, c.id, 'صنف', 1000 from public.store_categories as c where c.name = 'فئة';
insert into public.drivers (profile_id, center_id)
select pg_temp.person(n), pg_temp.id('center:el-qusiya') from unnest(array[2, 3]) as n;
insert into public.craftsmen (profile_id, center_id)
select pg_temp.person(n), pg_temp.id('center:el-qusiya') from unnest(array[4, 11]) as n;
insert into public.partner_applications (profile_id, submitted_at)
select pg_temp.person(n), '2026-12-20 10:00:00.123456+00' from unnest(array[1, 2, 3, 4, 5, 11]) as n;

create function pg_temp.review(n integer, approve boolean, reason text default null, sent text default '2026-12-20 10:00:00.123456+00')
returns void language sql as $$ select public.review_partner(pg_temp.person(n), sent::timestamptz, approve, reason) $$;
create function pg_temp.set_terms(
  n integer, center text default 'el-qusiya', zone text default null, commission integer default null, free timestamptz default null
) returns void language sql as $$
  select public.set_partner_terms(pg_temp.person(n), pg_temp.id('center:' || center), pg_temp.id('zone:' || zone), commission, free);
$$;
create function pg_temp.set_status(n integer, status text) returns void language sql as $$
  select public.set_account_status(pg_temp.person(n), status::public.account_status);
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- who may decide

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select pg_temp.review(1, true)', '42501', null, 'a guest cannot review');
select throws_ok('select pg_temp.set_terms(1)', '42501', null, 'a guest cannot set terms');
select throws_ok($$select pg_temp.set_status(1, 'suspended')$$, '42501', null, 'a guest cannot suspend');
reset role;
set local role authenticated;
set local request.jwt.claims = '';
select throws_ok('select pg_temp.review(1, true)', 'P0001', 'not_allowed', 'no session cannot review');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok('select pg_temp.review(1, true)', 'P0001', 'not_allowed', 'a merchant cannot approve the own account');
select throws_ok('select pg_temp.set_terms(1)', 'P0001', 'not_allowed', 'a merchant cannot set the own terms');
select throws_ok($$select pg_temp.set_status(1, 'active')$$, 'P0001', 'not_allowed', 'a merchant cannot activate the own account');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000006", "role": "authenticated"}';
select throws_ok('select pg_temp.review(1, true)', 'P0001', 'not_allowed', 'a customer cannot review');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000008", "role": "authenticated"}';
select throws_ok('select pg_temp.review(1, true)', 'P0001', 'not_allowed', 'a suspended admin cannot review');
select throws_ok('select pg_temp.set_terms(1)', 'P0001', 'not_allowed', 'a suspended admin cannot set terms');
select throws_ok($$select pg_temp.set_status(6, 'suspended')$$, 'P0001', 'not_allowed', 'a suspended admin cannot suspend');

-- approving

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';
select throws_ok(
  $$select pg_temp.review(2, true, sent => '2026-12-20 10:00:00.123+00')$$,
  'P0001', 'application_changed', 'an application that was sent again is not approved by mistake'
);
select throws_ok('select pg_temp.review(2, true, sent => null)', 'P0001', 'application_changed', 'the time that the admin saw is needed');
select throws_ok('select pg_temp.review(2, null)', 'P0001', 'application_changed', 'a decision is needed');
select throws_ok('select pg_temp.review(9, true)', 'P0001', 'partner_not_found', 'a driver who has sent nothing');
select throws_ok('select pg_temp.review(6, true)', 'P0001', 'partner_not_found', 'a customer is no partner');
select throws_ok('select pg_temp.review(99, true)', 'P0001', 'partner_not_found', 'an account that does not exist');

select lives_ok('select pg_temp.review(2, true)', 'an admin approves a driver');
select results_eq(
  $$select p.status::text, a.reviewed_at, a.reviewed_by, a.rejection_reason
    from public.profiles as p join public.partner_applications as a on a.profile_id = p.id where p.id = pg_temp.person(2)$$,
  $$values ('active', now(), pg_temp.person(7), null::text)$$, 'the driver is active, and the review is recorded'
);
select results_eq(
  $$select (free_until at time zone 'Africa/Cairo')::time, ((free_until - interval '1 second') at time zone 'Africa/Cairo')::date
    from public.drivers where profile_id = pg_temp.person(2)$$,
  $$values ('00:00'::time, ((now() at time zone 'Africa/Cairo')::date + interval '2 months')::date)$$,
  'the free period ends with the day, two months from today in cairo'
);
select throws_ok('select pg_temp.review(2, true)', 'P0001', 'application_changed', 'approving twice does not start a new free period');
select throws_ok($$select pg_temp.review(2, false, 'سبب')$$, 'P0001', 'application_changed', 'an approved partner cannot be rejected');

select lives_ok('select pg_temp.review(4, true)', 'an admin approves a craftsman');
select results_eq(
  'select status::text, ends_at from public.craftsman_subscriptions where craftsman_id = pg_temp.person(4)',
  $$select 'trial', free_until from public.drivers where profile_id = pg_temp.person(2)$$,
  'the craftsman has a trial of the same length'
);

set local role anon;
select is_empty($$select id from public.stores where name = 'محل'$$, 'guests do not see the store before the approval');
set local role authenticated;
select lives_ok('select pg_temp.review(1, true)', 'an admin approves a merchant');
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select isnt_empty($$select id from public.stores where name = 'محل'$$, 'guests see the store of an approved merchant');
reset role;

update public.platform_settings set free_months = 0;
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';

-- rejecting

select throws_ok('select pg_temp.review(3, false)', 'P0001', 'reason_invalid', 'a rejection needs a reason');
select throws_ok($$select pg_temp.review(3, false, E' \u00A0ab ')$$, 'P0001', 'reason_invalid', 'spaces are no reason');
select throws_ok($$select pg_temp.review(3, false, repeat('a', 301))$$, 'P0001', 'reason_invalid', 'a reason has a limit');
select lives_ok($$select pg_temp.review(3, false, ' الصورة مش واضحة ')$$, 'an admin rejects a driver');
select results_eq(
  $$select p.status::text, a.reviewed_at, a.reviewed_by, a.rejection_reason, d.free_until
    from public.profiles as p join public.partner_applications as a on a.profile_id = p.id
    join public.drivers as d on d.profile_id = p.id where p.id = pg_temp.person(3)$$,
  $$values ('rejected', now(), pg_temp.person(7), 'الصورة مش واضحة', null::timestamptz)$$,
  'the driver is rejected with the reason, and has no free period'
);
select throws_ok('select pg_temp.review(3, true)', 'P0001', 'application_changed', 'a rejected partner has to send again first');
reset role;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
set local role authenticated;
select results_eq(
  'select rejection_reason from public.my_partner_application()', array['الصورة مش واضحة'], 'the driver reads the reason'
);
reset role;

-- without a free period

update public.profiles set status = 'pending' where id = pg_temp.person(3);
update public.partner_applications set reviewed_at = null, rejection_reason = null where profile_id = pg_temp.person(3);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is_empty('select * from public.my_partner_application()', 'an approved partner has no application to fill in any more');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}', true);
select lives_ok('select pg_temp.review(11, true)', 'an admin approves a craftsman while there is no free period');
select is(
  (select ends_at from public.craftsman_subscriptions where craftsman_id = pg_temp.person(11)), now(), 'whose trial is over at once'
);
select lives_ok('select pg_temp.review(3, true)', 'an admin approves a driver while there is no free period');
select is((select free_until from public.drivers where profile_id = pg_temp.person(3)), null, 'the driver pays from the first order');

-- terms

select throws_ok('select pg_temp.set_terms(5)', 'P0001', 'partner_not_found', 'a partner under review has no terms');
select throws_ok('select pg_temp.set_terms(6)', 'P0001', 'partner_not_found', 'a customer has no terms');
select lives_ok($$select pg_temp.set_terms(1, zone => 'test-one', commission => 1250)$$, 'a store gets its own commission');
select is(
  (select t.commission_bps from public.store_terms as t join public.stores as s on s.id = t.store_id where s.merchant_id = pg_temp.person(1)),
  1250, 'the commission is stored'
);
select lives_ok($$select pg_temp.set_terms(1, zone => 'test-one', commission => 0)$$, 'a store may pay nothing');
select is(
  (select t.commission_bps from public.store_terms as t join public.stores as s on s.id = t.store_id where s.merchant_id = pg_temp.person(1)),
  0, 'and nothing is not the default'
);
select throws_ok(
  $$select pg_temp.set_terms(1, zone => 'test-one', commission => 10001)$$, 'P0001', 'commission_invalid', 'over 100%'
);
select throws_ok(
  $$select pg_temp.set_terms(1, zone => 'test-one', commission => -1)$$, 'P0001', 'commission_invalid', 'below zero'
);
select lives_ok($$select pg_temp.set_terms(1, zone => 'test-two')$$, 'a store moves to another zone and the default commission');
select is_empty(
  $$select t.store_id from public.store_terms as t join public.stores as s on s.id = t.store_id where s.merchant_id = pg_temp.person(1)$$,
  'the default commission is no row'
);
select throws_ok($$select pg_temp.set_terms(1, zone => 'test-far')$$, 'P0001', 'zone_not_available', 'the zone of another center');
select throws_ok('select pg_temp.set_terms(1)', 'P0001', 'zone_not_available', 'a store needs a zone');
select throws_ok($$select pg_temp.set_terms(1, center => 'nowhere')$$, 'P0001', 'center_not_available', 'a center that does not exist');
select lives_ok(
  $$select pg_temp.set_terms(1, center => 'test-other', zone => 'test-far')$$, 'an admin prepares a store in a hidden center'
);
select results_eq(
  'select center_id, zone_id from public.stores where merchant_id = pg_temp.person(1)',
  $$values (pg_temp.id('center:test-other'), pg_temp.id('zone:test-far'))$$, 'the store has moved'
);
select lives_ok('select pg_temp.review(5, true)', 'the second merchant is approved');
select throws_ok(
  $$select pg_temp.set_terms(5, center => 'test-other', zone => 'test-far')$$,
  'P0001', 'section_not_available', 'a store cannot move where its section is closed'
);
update public.zones set is_active = false where name_en = 'test-one';
select lives_ok($$select pg_temp.set_terms(5, zone => 'test-one')$$, 'saving keeps a zone that has closed since');
select throws_ok($$select pg_temp.set_terms(1, zone => 'test-one')$$, 'P0001', 'zone_not_available', 'but nobody moves into it');

select lives_ok($$select pg_temp.set_terms(2, free => '2027-02-24 22:00+00')$$, 'an admin sets the free period of a driver');
select is(
  (select free_until from public.drivers where profile_id = pg_temp.person(2)), '2027-02-24 22:00+00'::timestamptz, 'it is stored'
);
select lives_ok($$select pg_temp.set_terms(2, center => 'test-other')$$, 'a driver moves, and the free period ends');
select results_eq(
  'select center_id, free_until from public.drivers where profile_id = pg_temp.person(2)',
  $$values (pg_temp.id('center:test-other'), null::timestamptz)$$, 'both are stored'
);
select throws_ok('select pg_temp.set_terms(4)', 'P0001', 'date_invalid', 'a trial needs an end');
select lives_ok($$select pg_temp.set_terms(4, center => 'test-other', free => '2027-03-01 22:00+00')$$, 'an admin moves a craftsman, and extends the trial');
select results_eq(
  $$select c.center_id, s.ends_at from public.craftsmen as c join public.craftsman_subscriptions as s on s.craftsman_id = c.profile_id
    where c.profile_id = pg_temp.person(4)$$,
  $$values (pg_temp.id('center:test-other'), '2027-03-01 22:00+00'::timestamptz)$$, 'both are stored'
);
reset role;
update public.craftsman_subscriptions set status = 'active' where craftsman_id = pg_temp.person(4);
set local role authenticated;
select throws_ok(
  $$select pg_temp.set_terms(4, free => '2030-01-01 22:00+00')$$, 'P0001', 'date_invalid', 'a paid month is no free period'
);

-- suspending

select throws_ok($$select pg_temp.set_status(9, 'suspended')$$, 'P0001', 'not_allowed', 'a partner under review is rejected, not suspended');
select throws_ok($$select pg_temp.set_status(9, 'active')$$, 'P0001', 'not_allowed', 'and nobody starts to work around the review');
select throws_ok($$select pg_temp.set_status(2, 'rejected')$$, 'P0001', 'not_allowed', 'only suspended and active');
select throws_ok($$select pg_temp.set_status(10, 'suspended')$$, 'P0001', 'not_allowed', 'an admin cannot suspend another');
select throws_ok($$select pg_temp.set_status(7, 'suspended')$$, 'P0001', 'not_allowed', 'nor the own account');
select throws_ok($$select pg_temp.set_status(99, 'suspended')$$, 'P0001', 'partner_not_found', 'an account that does not exist');
select lives_ok($$select pg_temp.set_status(6, 'suspended')$$, 'an admin suspends a customer');
select is((select status::text from public.profiles where id = pg_temp.person(6)), 'suspended', 'the customer is suspended');
select lives_ok($$select pg_temp.set_status(6, 'suspended')$$, 'doing it again changes nothing');
select is((select status::text from public.profiles where id = pg_temp.person(6)), 'suspended', 'the customer still is');
set local role anon;
select isnt_empty($$select id from public.stores where merchant_id = pg_temp.person(5)$$, 'guests see the store of the second merchant');
set local role authenticated;
select lives_ok($$select pg_temp.set_status(5, 'suspended')$$, 'an admin suspends the merchant');
set local role anon;
select is_empty($$select id from public.stores where merchant_id = pg_temp.person(5)$$, 'and the store is gone at once');
set local role authenticated;
reset role;
update public.drivers set is_available = true where profile_id = pg_temp.person(2);
update public.craftsmen set is_available = true where profile_id = pg_temp.person(4);
set local role authenticated;
select pg_temp.set_status(2, 'suspended');
select pg_temp.set_status(4, 'suspended');
select results_eq(
  $$select p.status::text, coalesce(d.is_available, c.is_available) from public.profiles as p
    left join public.drivers as d on d.profile_id = p.id left join public.craftsmen as c on c.profile_id = p.id
    where p.id in (pg_temp.person(2), pg_temp.person(4))$$,
  $$values ('suspended', false), ('suspended', false)$$, 'a suspended driver and craftsman are not available'
);
select pg_temp.set_status(2, 'active');
select results_eq(
  $$select p.status::text, d.is_available from public.profiles as p join public.drivers as d on d.profile_id = p.id
    where p.id = pg_temp.person(2)$$,
  $$values ('active', false)$$, 'a driver who comes back is not available until they say so'
);

select * from finish();
rollback;
