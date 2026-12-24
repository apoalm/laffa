begin;
create extension if not exists pgtap with schema extensions;
select plan(63);

-- 1 is a merchant, 2 a driver, 3 a craftsman, 4 a merchant who tries bad data, 5 a craftsman who does.
-- 6 to 10 may not apply: a customer, an admin, an active, a suspended and an unfinished driver. 11 has a deleted account.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 11) as n;
update public.profiles as p
set full_name = 'Test', role = t.role::public.app_role, status = t.status::public.account_status,
  deleted_at = case when t.n = 11 then now() end
from (values
  (1, 'merchant', 'pending'), (2, 'driver', 'pending'), (3, 'craftsman', 'pending'), (4, 'merchant', 'pending'),
  (5, 'craftsman', 'pending'), (6, 'customer', 'active'), (7, 'admin', 'active'), (8, 'driver', 'active'),
  (9, 'driver', 'suspended'), (10, 'driver', 'incomplete'), (11, 'driver', 'pending')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;

insert into public.governorates (slug, name_ar, name_en) values ('test-gov', 'محافظة', 'Governorate');
insert into public.centers (governorate_id, slug, name_ar, name_en, status)
select g.id, c.slug, 'مركز', 'Center', c.status::public.center_status
from public.governorates as g, (values ('test-soon', 'coming_soon'), ('test-hidden', 'hidden')) as c (slug, status)
where g.slug = 'test-gov';
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, is_active)
select c.id, z.name, z.name, 1500, z.is_active
from public.centers as c
join (values
  ('el-qusiya', 'test-open', true), ('el-qusiya', 'test-closed', false), ('test-soon', 'test-soon-zone', true),
  ('test-hidden', 'test-hidden-zone', true)
) as z (center, name, is_active) on z.center = c.slug;
insert into public.sections (slug, name_ar, name_en, kind, icon, color, is_returnable, is_active) values
  ('test-off', 'مقفول', 'Off', 'products', 'pill', 'teal', true, false),
  ('test-elsewhere', 'بعيد', 'Elsewhere', 'products', 'pill', 'teal', true, true);
insert into public.center_sections (center_id, section_id)
select c.id, s.id from public.centers as c, public.sections as s
where (c.slug, s.slug) in (('el-qusiya', 'test-off'), ('test-soon', 'restaurants'));
insert into public.trades (slug, name_ar, name_en, icon, is_active) values ('test-closed-trade', 'مقفولة', 'Closed', 'x', false);

-- callers do not see hidden rows, so the ids are collected first.
create temp table ids as
select 'center:' || slug as key, id from public.centers
union all select 'section:' || slug, id from public.sections
union all select 'trade:' || slug, id from public.trades
union all select 'zone:' || name_en, id from public.zones;
grant select on ids to authenticated;

-- files of 1 to 5: id cards, a selfie and a public photo each. 2 has one that never arrived.
insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at)
select format('%s/%s%s.webp', m.kind, n, m.suffix), m.kind::public.media_kind,
  format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, 'image/webp', 1, now()
from generate_series(1, 5) as n,
  (values ('id_card', '-front'), ('id_card', '-back'), ('selfie', ''), ('craftsman_photo', '')) as m (kind, suffix);
insert into public.media (path, kind, owner_id, content_type, size_bytes)
values ('id_card/2-missing.webp', 'id_card', '00000000-0000-4000-8000-000000000002', 'image/webp', 1);

-- short forms of the three applications. each test changes one thing.
create function pg_temp.id(wanted text) returns bigint language sql as $$ select id from ids where key = wanted $$;
create function pg_temp.merchant_applies(
  center text default 'el-qusiya', section text default 'restaurants', zone text default 'test-open',
  store_name text default 'مشويات', phone text default '0882345678', address text default 'شارع الجيش'
) returns void language sql as $$
  select public.submit_partner_application(
    p_center_id => pg_temp.id('center:' || center), p_section_id => pg_temp.id('section:' || section),
    p_zone_id => pg_temp.id('zone:' || zone), p_store_name => store_name, p_store_phone => phone, p_store_address => address
  );
$$;
create function pg_temp.driver_applies(
  front text default 'id_card/2-front.webp', back text default 'id_card/2-back.webp', selfie text default 'selfie/2.webp',
  center text default 'el-qusiya'
) returns void language sql as $$
  select public.submit_partner_application(
    p_center_id => pg_temp.id('center:' || center),
    p_id_card_front_path => front, p_id_card_back_path => back, p_selfie_path => selfie
  );
$$;
create function pg_temp.craftsman_applies(
  n integer, trades text[] default array['plumber'], photo text default 'own', center text default 'el-qusiya'
) returns void language sql as $$
  select public.submit_partner_application(
    p_center_id => pg_temp.id('center:' || center),
    p_trade_ids => array(select pg_temp.id('trade:' || t) from unnest(trades) as t),
    p_id_card_front_path => 'id_card/' || n || '-front.webp', p_id_card_back_path => 'id_card/' || n || '-back.webp',
    p_selfie_path => 'selfie/' || n || '.webp',
    p_photo_path => case when photo = 'own' then 'craftsman_photo/' || n || '.webp' else photo end
  );
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- who may apply

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select public.submit_partner_application(1)', '42501', null, 'a guest cannot apply');
select throws_ok('select * from public.my_partner_application()', '42501', null, 'a guest has no application');
select throws_ok($$select public.change_partner_role('driver')$$, '42501', null, 'a guest cannot change a role');
reset role;

set local role authenticated;
set local request.jwt.claims = '';
select throws_ok('select pg_temp.driver_applies()', 'P0001', 'not_authenticated', 'no session is refused');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000011", "role": "authenticated"}';
select throws_ok('select pg_temp.driver_applies()', 'P0001', 'not_authenticated', 'a deleted account cannot apply');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000006", "role": "authenticated"}';
select throws_ok('select pg_temp.driver_applies()', 'P0001', 'not_allowed', 'a customer cannot apply');
select throws_ok($$select public.change_partner_role('driver')$$, 'P0001', 'not_allowed', 'a customer cannot become a driver');
select is_empty('select * from public.my_partner_application()', 'a customer has no application');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';
select throws_ok('select pg_temp.driver_applies()', 'P0001', 'not_allowed', 'an admin cannot apply');
select throws_ok($$select public.change_partner_role('driver')$$, 'P0001', 'not_allowed', 'an admin cannot become a driver');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000008", "role": "authenticated"}';
select throws_ok('select pg_temp.driver_applies()', 'P0001', 'not_allowed', 'an active driver cannot apply again');
select throws_ok($$select public.change_partner_role('merchant')$$, 'P0001', 'not_allowed', 'an active driver keeps the role');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok('select pg_temp.driver_applies()', 'P0001', 'not_allowed', 'a suspended driver cannot apply');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000010", "role": "authenticated"}';
select throws_ok('select pg_temp.driver_applies()', 'P0001', 'not_allowed', 'an unfinished account cannot apply');

-- changing the role before the first application

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok($$select public.change_partner_role('admin')$$, 'P0001', 'role_not_allowed', 'nobody can pick admin');
select throws_ok($$select public.change_partner_role('customer')$$, 'P0001', 'role_not_allowed', 'a partner cannot become a customer');
select throws_ok('select public.change_partner_role(null)', 'P0001', 'role_not_allowed', 'a role is needed');
select lives_ok($$select public.change_partner_role('driver')$$, 'a merchant who chose wrong becomes a driver');
select results_eq(
  'select role::text, status::text from public.profiles', $$values ('driver', 'pending')$$, 'the new role still waits for approval'
);
select lives_ok($$select public.change_partner_role('merchant')$$, 'and changes back');

-- merchant

select is_empty('select * from public.my_partner_application()', 'nothing was sent yet');
select lives_ok(
  $$select public.submit_partner_application(
    p_center_id => pg_temp.id('center:el-qusiya'), p_section_id => pg_temp.id('section:restaurants'),
    p_zone_id => pg_temp.id('zone:test-open'), p_store_name => E' مشويات \u00A0', p_store_phone => '0882345678',
    p_store_address => ' شارع الجيش ', p_id_card_front_path => 'id_card/1-front.webp', p_selfie_path => 'selfie/1.webp'
  )$$, 'a merchant applies'
);
select throws_ok('select pg_temp.merchant_applies()', 'P0001', 'application_under_review', 'a second time has to wait');
select throws_ok($$select public.change_partner_role('driver')$$, 'P0001', 'not_allowed', 'the role is fixed after applying');
select results_eq(
  $$select center_id, section_id, zone_id, store_name, store_phone, store_address, trade_ids, id_card_front_path,
      selfie_path, photo_path, submitted_at, reviewed_at, rejection_reason
    from public.my_partner_application()$$,
  $$values (pg_temp.id('center:el-qusiya'), pg_temp.id('section:restaurants'), pg_temp.id('zone:test-open'), 'مشويات',
      '0882345678', 'شارع الجيش', '{}'::bigint[], null::text, null::text, null::text, now(), null::timestamptz, null::text)$$,
  'a merchant reads the application back: trimmed texts, and no photos'
);
select is_empty(
  $$select id from public.stores where merchant_id = '00000000-0000-4000-8000-000000000001'$$,
  'the store itself stays closed to a merchant under review'
);
reset role;
select results_eq(
  $$select p.status::text, s.is_paused, s.min_order_cents, a.id_card_front_path, a.selfie_path
    from public.profiles as p join public.stores as s on s.merchant_id = p.id
    join public.partner_applications as a on a.profile_id = p.id
    where p.id = '00000000-0000-4000-8000-000000000001'$$,
  $$values ('pending', false, 0, null::text, null::text)$$, 'the store exists, and the photos of a merchant are not kept'
);

-- bad data of a merchant

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select throws_ok($$select pg_temp.merchant_applies(center => 'test-hidden')$$, 'P0001', 'center_not_available', 'a hidden center');
select throws_ok($$select pg_temp.merchant_applies(center => 'nowhere')$$, 'P0001', 'center_not_available', 'no center');
select throws_ok($$select pg_temp.merchant_applies(section => 'home-services')$$, 'P0001', 'section_not_available', 'a service');
select throws_ok($$select pg_temp.merchant_applies(section => 'test-off')$$, 'P0001', 'section_not_available', 'a closed section');
select throws_ok(
  $$select pg_temp.merchant_applies(section => 'test-elsewhere')$$, 'P0001', 'section_not_available', 'a section that is not in the center'
);
select throws_ok($$select pg_temp.merchant_applies(section => 'none')$$, 'P0001', 'section_not_available', 'no section');
select throws_ok($$select pg_temp.merchant_applies(zone => 'test-closed')$$, 'P0001', 'zone_not_available', 'a closed zone');
select throws_ok(
  $$select pg_temp.merchant_applies(zone => 'test-soon-zone')$$, 'P0001', 'zone_not_available', 'the zone of another center'
);
select throws_ok($$select pg_temp.merchant_applies(zone => 'none')$$, 'P0001', 'zone_not_available', 'no zone');
select throws_ok(
  $$select pg_temp.merchant_applies(store_name => E' \u00A0أ ')$$, 'P0001', 'store_name_invalid', 'a name of one letter'
);
select throws_ok($$select pg_temp.merchant_applies(store_name => repeat('a', 81))$$, 'P0001', 'store_name_invalid', 'a long name');
select throws_ok($$select pg_temp.merchant_applies(store_name => null)$$, 'P0001', 'store_name_invalid', 'no name');
select throws_ok($$select pg_temp.merchant_applies(phone => '010-1234')$$, 'P0001', 'store_phone_invalid', 'a phone with a dash');
select throws_ok($$select pg_temp.merchant_applies(phone => null)$$, 'P0001', 'store_phone_invalid', 'no phone');
select throws_ok($$select pg_temp.merchant_applies(address => ' أب ')$$, 'P0001', 'store_address_invalid', 'a short address');
select is_empty('select * from public.my_partner_application()', 'a refused application leaves nothing');
select lives_ok(
  $$select pg_temp.merchant_applies(center => 'test-soon', zone => 'test-soon-zone')$$, 'a merchant applies in a center that opens soon'
);

-- driver

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok($$select pg_temp.driver_applies(back => null)$$, 'P0001', 'photos_missing', 'a driver sends both sides of the card');
select throws_ok($$select pg_temp.driver_applies(selfie => null)$$, 'P0001', 'photos_missing', 'and a selfie');
select throws_ok(
  $$select pg_temp.driver_applies(front => 'id_card/3-front.webp')$$, 'P0001', 'media_not_allowed', 'the card of another account'
);
select throws_ok(
  $$select pg_temp.driver_applies(front => 'selfie/2.webp')$$, 'P0001', 'media_not_allowed', 'a selfie in the place of a card'
);
select throws_ok(
  $$select pg_temp.driver_applies(front => 'id_card/2-missing.webp')$$, 'P0001', 'media_not_allowed', 'a card that never arrived'
);
select is_empty('select * from public.my_partner_application()', 'refused photos leave nothing either');
select lives_ok('select pg_temp.driver_applies()', 'a driver applies');
reset role;
select results_eq(
  $$select d.is_available, d.free_until, a.id_card_front_path, a.id_card_back_path, a.selfie_path
    from public.drivers as d join public.partner_applications as a using (profile_id)
    where d.profile_id = '00000000-0000-4000-8000-000000000002'$$,
  $$values (false, null::timestamptz, 'id_card/2-front.webp', 'id_card/2-back.webp', 'selfie/2.webp')$$,
  'the driver is not available, and has no free period before the approval'
);

-- craftsman

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select throws_ok($$select pg_temp.craftsman_applies(5, '{}')$$, 'P0001', 'trades_missing', 'a craftsman needs a trade');
select throws_ok(
  $$select pg_temp.craftsman_applies(5, array['plumber', 'test-closed-trade'])$$, 'P0001', 'trades_missing', 'a closed trade'
);
select throws_ok($$select pg_temp.craftsman_applies(5, array['none'])$$, 'P0001', 'trades_missing', 'a trade that does not exist');
select throws_ok($$select pg_temp.craftsman_applies(5, photo => null)$$, 'P0001', 'photos_missing', 'a photo for customers');

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select lives_ok($$select pg_temp.craftsman_applies(3, array['plumber', 'painter', 'plumber'])$$, 'a craftsman applies');
reset role;
select results_eq(
  $$select c.photo_path, c.is_available, (select count(*) from public.craftsman_trades where craftsman_id = c.profile_id),
      (select count(*) from public.craftsman_subscriptions where craftsman_id = c.profile_id)
    from public.craftsmen as c where c.profile_id = '00000000-0000-4000-8000-000000000003'$$,
  $$values ('craftsman_photo/3.webp', false, 2::bigint, 0::bigint)$$,
  'the craftsman has a photo, each trade once, and no subscription before the approval'
);

-- applying again after a rejection

update public.profiles set status = 'rejected'
where id in ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003');
update public.partner_applications
set reviewed_at = now(), reviewed_by = '00000000-0000-4000-8000-000000000007', rejection_reason = 'الصورة مش واضحة',
  submitted_at = now() - interval '1 day'
where profile_id in ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003');

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq(
  'select rejection_reason, cardinality(trade_ids), photo_path from public.my_partner_application()',
  $$values ('الصورة مش واضحة', 2, 'craftsman_photo/3.webp')$$, 'a rejected craftsman sees the reason and what was sent'
);
select lives_ok(
  $$select pg_temp.craftsman_applies(3, array['carpenter'], center => 'test-soon')$$, 'a rejected craftsman applies again'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select pg_temp.merchant_applies(section => 'supermarket', store_name => 'سوبر ماركت');
reset role;
select results_eq(
  $$select p.status::text, a.submitted_at, a.reviewed_at, a.reviewed_by, a.rejection_reason
    from public.profiles as p join public.partner_applications as a on a.profile_id = p.id
    where p.id in ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003')$$,
  $$values ('pending', now(), null::timestamptz, null::uuid, null::text), ('pending', now(), null, null, null)$$,
  'both wait again, without the old review'
);
select results_eq(
  $$select c.center_id, array(select t.trade_id from public.craftsman_trades as t where t.craftsman_id = c.profile_id)
    from public.craftsmen as c where c.profile_id = '00000000-0000-4000-8000-000000000003'$$,
  $$values (pg_temp.id('center:test-soon'), array[pg_temp.id('trade:carpenter')])$$, 'with the new center and only the new trade'
);
select results_eq(
  $$select section_id, name from public.stores where merchant_id = '00000000-0000-4000-8000-000000000001'$$,
  $$values (pg_temp.id('section:supermarket'), 'سوبر ماركت')$$, 'and the one store has the new details'
);

select * from finish();
rollback;
