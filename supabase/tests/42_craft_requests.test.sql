-- a request for a craftsman, from asking to done, and who sees what of it on the way.
begin;
create extension if not exists pgtap with schema extensions;
-- tells how a row is locked. one session cannot race with itself, so the tests look for the lock that makes another one wait.
create extension if not exists pgrowlocks with schema extensions;
select plan(175);

-- 1 and 2 are customers, 3 an admin, 4 a merchant, 5 a driver. 6 and 7 are plumbers, 8 a painter, 9 a plumber of another center.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 9) as n;
update public.profiles as p
set full_name = t.name, role = t.role::public.app_role, status = 'active'
from (values
  (1, 'منى علي', 'customer'), (2, 'كريم عادل', 'customer'), (3, 'Admin', 'admin'), (4, 'Merchant', 'merchant'), (5, 'Driver', 'driver'),
  (6, 'محمد عبد الرحيم', 'craftsman'), (7, 'سيد حسن', 'craftsman'), (8, 'Painter', 'craftsman'), (9, 'Far', 'craftsman')
) as t (n, name, role)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-4000-8000-00000000000%s", "role": "authenticated"}', n), true) $$;
create function pg_temp.today() returns date language sql stable as $$ select (now() at time zone 'Africa/Cairo')::date $$;

insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select c.id, z.ar, z.en, 1500 from public.centers as c
join (values ('el-qusiya', 'الحمراء', 'test-zone'), ('el-qusiya', 'مقفولة', 'test-closed'), ('manfalut', 'بعيد', 'test-far')) as z (center, ar, en) on z.center = c.slug;
insert into public.customer_addresses (id, customer_id, label, zone_id, street, landmark, floor, phone, latitude, longitude)
select format('00000000-0000-4000-a000-00000000000%s', t.n)::uuid, pg_temp.person(t.who), 'البيت', z.id, 'شارع المدارس عمارة 12', 'قدام الصيدلية', 'التالت',
  '+201000000001', 27.44, 30.81
from (values (1, 1, 'test-zone'), (2, 2, 'test-zone'), (3, 1, 'test-closed'), (4, 1, 'test-far')) as t (n, who, zone)
join public.zones as z on z.name_en = t.zone;
update public.zones set is_active = false where name_en = 'test-closed';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select '00000000-0000-4000-9000-000000000004', pg_temp.person(4), s.id, z.center_id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
from public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.drivers (profile_id, center_id, is_available, free_until)
select pg_temp.person(5), id, true, now() + interval '1 month' from public.centers where slug = 'el-qusiya';
insert into public.craftsmen (profile_id, center_id, is_available)
select pg_temp.person(t.n), c.id, true from (values (6, 'el-qusiya'), (7, 'el-qusiya'), (8, 'el-qusiya'), (9, 'manfalut')) as t (n, center)
join public.centers as c on c.slug = t.center;
insert into public.craftsman_trades (craftsman_id, trade_id)
select pg_temp.person(c.n), t.id from (values (6, 'plumber'), (7, 'plumber'), (7, 'ac-repair'), (8, 'painter'), (9, 'plumber')) as c (n, trade)
join public.trades as t on t.slug = c.trade;
update public.platform_settings set subscription_cents = 10000;
insert into public.craftsman_subscriptions (craftsman_id, ends_at) select profile_id, now() + interval '20 days' from public.craftsmen;
insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at)
select format('service_photo/%s.webp', n), 'service_photo', pg_temp.person(case when n = 5 then 2 else 1 end), 'image/webp', 1, now() from generate_series(1, 5) as n;

create function pg_temp.is_locked(which regclass, wanted uuid, mode text default 'For Update') returns boolean language plpgsql as $$
declare
  found_it boolean;
begin
  execute format(
    'select coalesce(bool_or($2 = any (l.modes)), false) from extensions.pgrowlocks(%L) as l join %s as t on t.ctid = l.locked_row where t.id = $1', which, which
  ) into found_it using wanted, mode;
  return found_it;
end;
$$;

-- the hours

select results_eq(
  $$select p::text, private.period_start('2027-01-10', p), private.period_end('2027-01-10', p) from unnest(enum_range(null::public.day_period)) as p$$,
  $$values ('morning'::text, '2027-01-10 07:00+00'::timestamptz, '2027-01-10 10:00+00'::timestamptz),
    ('afternoon', '2027-01-10 10:00+00', '2027-01-10 15:00+00'), ('evening', '2027-01-10 15:00+00', '2027-01-10 20:00+00')$$,
  'nine to twelve, twelve to five and five to ten, in cairo'
);
select is(private.period_start('2027-07-10', 'morning'), '2027-07-10 06:00+00'::timestamptz, 'also in summer');

create temp table times as
select d::date as day, p as period, private.period_start(d::date, p) as starts
from generate_series(pg_temp.today() - 2, pg_temp.today() + 6, interval '1 day') as d, unnest(enum_range(null::public.day_period)) as p;
grant select on times to authenticated, anon;
-- the period that runs now or ran last, and the two that come next.
create function pg_temp.started() returns times language sql stable as $$ select t from times as t where t.starts <= now() order by t.starts desc limit 1 $$;
create function pg_temp.next(n integer default 1) returns times language sql stable as $$ select t from times as t where t.starts > now() order by t.starts offset n - 1 limit 1 $$;

create function pg_temp.id(n integer) returns uuid language sql immutable as $$ select format('00000000-0000-4000-b000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.request(n integer) returns uuid language sql stable security definer as $$ select id from public.service_requests where attempt_id = pg_temp.id(n) $$;

-- customer 1 asks for a plumber, unless something else is said. n names the attempt.
create function pg_temp.ask(
  n integer, trade text default 'plumber', what text default 'حنفية المطبخ بتنقط على طول', photos text[] default '{}', address integer default 1,
  timing text default 'now', day date default null, period text default null
) returns uuid language sql as $$
  select public.request_service(
    pg_temp.id(n), (select id from public.trades where slug = trade), what, photos, format('00000000-0000-4000-a000-00000000000%s', address)::uuid,
    timing::public.service_timing, day, period::public.day_period
  ) $$;
create function pg_temp.status(n integer) returns text language sql stable security definer as $$ select status::text from public.service_requests where attempt_id = pg_temp.id(n) $$;
create function pg_temp.quoted_at(n integer) returns timestamptz language sql stable security definer as $$ select quoted_at from public.service_requests where attempt_id = pg_temp.id(n) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- what comes of a call by somebody after a change: the code of the error, or the status of request n. then it is undone.
create function pg_temp.try(who integer, call text, n integer default 1, change text default 'select 1') returns text language plpgsql as $$
begin
  execute change;
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  execute call;
  perform set_config('role', 'postgres', true);
  raise exception using errcode = 'TS001', message = coalesce(pg_temp.status(n), 'none');
exception when sqlstate 'TS001' or sqlstate 'P0001' then
  return sqlerrm;
end;
$$;
-- the same, and it stays.
create function pg_temp.act(who integer, call text) returns void language plpgsql as $$
begin
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  execute call;
  perform set_config('role', 'postgres', true);
end;
$$;

-- which trades a town has

create function pg_temp.trades_after(change text default 'select 1', center text default 'el-qusiya') returns text language plpgsql as $$
begin
  execute change;
  perform set_config('role', 'anon', true);
  raise exception using errcode = 'TS001', message = coalesce((
    select string_agg(t.slug, ' ' order by t.slug) from public.town_trades((select id from public.centers where slug = center)) as x join public.trades as t on t.id = x.trade_id
  ), 'none');
exception when sqlstate 'TS001' then
  return sqlerrm;
end;
$$;
select is(pg_temp.trades_after(), 'ac-repair painter plumber', 'a guest reads the trades that somebody in the town offers');
select is(pg_temp.trades_after('update public.craftsmen set is_available = false'), 'ac-repair painter plumber', 'also while all of them are off');
select is(pg_temp.trades_after($$update public.craftsman_subscriptions set status = 'expired' where craftsman_id = pg_temp.person(7)$$), 'painter plumber', 'not those of a stopped subscription');
select is(pg_temp.trades_after($$update public.profiles set status = 'suspended' where id = pg_temp.person(8)$$), 'ac-repair plumber', 'nor of somebody suspended');
select is(pg_temp.trades_after($$update public.trades set is_active = false where slug = 'painter'$$), 'ac-repair plumber', 'nor a hidden trade');
select is(pg_temp.trades_after(center => 'manfalut'), 'none', 'a center that is not open yet has none');
select is(pg_temp.trades_after($$delete from public.center_sections where section_id = (select id from public.sections where kind = 'service')$$), 'none', 'nor one where the section is closed');
select is(pg_temp.trades_after($$update public.sections set is_active = false where kind = 'service'$$), 'none', 'nor any while the section is hidden');

-- asking

select is(pg_temp.try(1, 'select pg_temp.ask(1)'), 'pending', 'a customer asks for a plumber now');
select is(pg_temp.try(1, $$select pg_temp.ask(1, timing => 'scheduled', day => (pg_temp.next()).day, period => (pg_temp.next()).period::text)$$), 'pending', 'or for the next free period');
select is(pg_temp.try(1, $$select pg_temp.ask(1, timing => 'scheduled', day => pg_temp.today() + 6, period => 'evening')$$), 'pending', 'or six days from now');
select is(pg_temp.try(1, $$select pg_temp.ask(1, timing => 'scheduled', day => pg_temp.today() + 7, period => 'morning')$$), 'time_passed', 'but no later');
select is(pg_temp.try(1, $$select pg_temp.ask(1, timing => 'scheduled', day => (pg_temp.started()).day, period => (pg_temp.started()).period::text)$$), 'time_passed', 'nor in a period that has begun');
select is(pg_temp.try(1, $$select pg_temp.ask(1, timing => 'scheduled', day => pg_temp.today() + 1)$$), 'choice_required', 'a day without a period');
select is(pg_temp.try(1, 'select pg_temp.ask(1, timing => null)'), 'choice_required', 'neither now nor later');
select is(pg_temp.try(1, $$select pg_temp.ask(1, what => ' ab ')$$), 'description_invalid', 'two letters say nothing');
select is(pg_temp.try(1, $$select pg_temp.ask(1, what => repeat('x', 1001))$$), 'description_invalid', 'nor do more than a thousand');
select is(pg_temp.try(1, $$select pg_temp.ask(1, what => 'حنفية بتنقط، كلمني 0101 234 5678')$$), 'contact_not_allowed', 'every plumber reads it, so no phone number');
select is(pg_temp.try(1, $$select pg_temp.ask(1, what => 'الصور على wa.me/20')$$), 'contact_not_allowed', 'and no link');
select is(pg_temp.try(1, $$select pg_temp.ask(1, photos => array['service_photo/1.webp', 'service_photo/2.webp', 'service_photo/3.webp', 'service_photo/3.webp'])$$), 'pending', 'three photos, one of them twice');
select is(
  pg_temp.try(1, $$select pg_temp.ask(1, photos => array['service_photo/1.webp', 'service_photo/2.webp', 'service_photo/3.webp', 'service_photo/4.webp'])$$), 'too_many_photos', 'four'
);
select is(pg_temp.try(1, $$select pg_temp.ask(1, photos => array['service_photo/5.webp'])$$), 'media_not_allowed', 'the photo of somebody else');
select is(pg_temp.try(1, 'select pg_temp.ask(1, address => 2)'), 'address_not_found', 'the address of somebody else');
select is(pg_temp.try(1, 'select pg_temp.ask(1, address => 3)'), 'zone_not_available', 'an area that is closed');
select is(pg_temp.try(1, 'select pg_temp.ask(1, address => 4)'), 'zone_not_available', 'a center that is not open yet');
select is(pg_temp.try(1, $$select pg_temp.ask(1, trade => 'carpenter')$$), 'trade_not_available', 'a trade that nobody has here');
select is(pg_temp.try(4, 'select pg_temp.ask(1)'), 'not_allowed', 'a merchant asks for nobody');
select is(pg_temp.try(1, 'select pg_temp.ask(1)', change => $$update public.profiles set status = 'suspended' where id = pg_temp.person(1)$$), 'not_allowed', 'nor a suspended customer');
select is(pg_temp.try(1, 'select pg_temp.ask(1); select pg_temp.ask(2); select pg_temp.ask(3)', 3), 'pending', 'three wait at the same time');
select is(pg_temp.try(1, 'select pg_temp.ask(1); select pg_temp.ask(2); select pg_temp.ask(3); select pg_temp.ask(4)'), 'too_many_services', 'and not four');
select is(
  pg_temp.try(1, 'select pg_temp.ask(1); select pg_temp.ask(2); select pg_temp.ask(3); select pg_temp.ask(3)', 3), 'pending', 'the answer got lost: the same request once more is no fourth one'
);
select is(pg_temp.try(1, $$select public.request_service(null, 1, 'xxx', '{}', null, 'now', null, null)$$), 'not_allowed', 'an attempt has a name');

select pg_temp.act(1, $$select pg_temp.ask(1, photos => array['service_photo/1.webp', 'service_photo/2.webp'], timing => 'scheduled', day => (pg_temp.next(2)).day, period => (pg_temp.next(2)).period::text)$$);
select results_eq(
  $$select r.status::text, r.customer_id, r.trade_name_en, r.zone_name_en, r.description, r.timing::text, r.scheduled_on, r.scheduled_period, r.number > 1000,
      c.customer_name, c.phone, c.address_label, c.street, c.landmark, c.floor, c.latitude
    from public.service_requests as r join public.service_request_contacts as c on c.request_id = r.id$$,
  $$select 'pending'::text, pg_temp.person(1), 'Plumber'::text, 'test-zone'::text, 'حنفية المطبخ بتنقط على طول'::text, 'scheduled'::text, (pg_temp.next(2)).day, (pg_temp.next(2)).period, true,
      'منى علي'::text, '+201000000001'::text, 'البيت'::text, 'شارع المدارس عمارة 12'::text, 'قدام الصيدلية'::text, 'التالت'::text, 27.44::numeric(9, 6)$$,
  'the request keeps its own copy, and the person is in a table of their own'
);
select pg_temp.act(1, 'select pg_temp.ask(1)');
select is((select count(*) from public.service_requests), 1::bigint, 'asking again under the same name finds it');
select ok(pg_temp.is_locked('public.profiles', pg_temp.person(1)), 'two presses of one customer wait for each other');
select hasnt_column('public', 'service_requests', 'customer_name', 'a request does not name the customer');
select is(
  (select expires_at from public.service_request_offers), private.period_end((pg_temp.next(2)).day, (pg_temp.next(2)).period), 'an offer is good until its time is over'
);

-- who may take it

create function pg_temp.claim(n integer) returns void language sql as $$ select public.claim_service(pg_temp.request(n)) $$;
grant execute on function pg_temp.claim(integer) to authenticated;
create function pg_temp.offers(who integer, change text default 'select 1') returns text language plpgsql as $$
begin
  execute change;
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  raise exception using errcode = 'TS001', message = (select count(*) from public.service_request_offers);
exception when sqlstate 'TS001' then
  return sqlerrm;
end;
$$;
create function pg_temp.hand(n integer, who integer) returns void language sql as $$
  update public.service_requests set status = 'accepted', craftsman_id = pg_temp.person(who), craftsman_name = 'x', craftsman_phone = 'y' where attempt_id = pg_temp.id(n) $$;

select is(pg_temp.try(6, 'select pg_temp.claim(1)'), 'accepted', 'an available plumber of the center takes it');
select is(pg_temp.try(6, 'select pg_temp.claim(1); select pg_temp.claim(1)'), 'accepted', 'the answer to the first press got lost, and it had worked');
select is(pg_temp.try(7, 'select pg_temp.claim(1)', change => 'select pg_temp.hand(1, 6)'), 'request_taken', 'the second one is too late');
select is(pg_temp.try(6, 'select pg_temp.claim(1)', change => $$update public.service_requests set status = 'cancelled'$$), 'request_taken', 'the customer was faster');
select is(pg_temp.try(6, 'select pg_temp.claim(1)', change => 'update public.craftsmen set is_available = false'), 'craftsman_off', 'somebody who is off');
select is(pg_temp.try(6, 'select pg_temp.claim(1)', change => $$update public.craftsman_subscriptions set status = 'expired'$$), 'subscription_expired', 'a stopped subscription');
select is(pg_temp.try(6, 'select pg_temp.claim(1)', change => 'update public.craftsman_subscriptions set ends_at = now()'), 'subscription_expired', 'even before the job says so');
select is(
  pg_temp.try(6, 'select pg_temp.claim(1)', change => 'update public.platform_settings set subscription_cents = null; update public.craftsman_subscriptions set ends_at = now()'),
  'accepted', 'without a price the free period goes on'
);
select is(pg_temp.try(8, 'select pg_temp.claim(1)'), 'request_not_found', 'a painter');
select is(pg_temp.try(9, 'select pg_temp.claim(1)'), 'request_not_found', 'a plumber of another center');
select is(pg_temp.try(5, 'select pg_temp.claim(1)'), 'not_allowed', 'a driver');
select is(pg_temp.try(1, 'select pg_temp.claim(1)'), 'not_allowed', 'the customer');
select is(pg_temp.try(6, 'select pg_temp.claim(1)', change => $$update public.profiles set status = 'suspended' where id = pg_temp.person(6)$$), 'not_allowed', 'somebody suspended');
select is(pg_temp.try(6, 'select pg_temp.claim(99)'), 'request_not_found', 'a request that does not exist');
select is(
  pg_temp.try(6, 'select pg_temp.claim(1)', change => 'update public.service_requests set scheduled_on = pg_temp.today() - 1'), 'time_passed', 'a time that is over'
);
select is(pg_temp.offers(6), '1', 'the offer shows');
select is(pg_temp.offers(6, 'update public.service_request_offers set expires_at = now()'), '0', 'until its time is over');
select is(pg_temp.offers(3, 'update public.service_request_offers set expires_at = now()'), '1', 'an admin still sees it');

-- the limits: 2 is for the same time as 1, 3 and 4 are for now.
select pg_temp.act(2, $$select pg_temp.ask(2, address => 2, timing => 'scheduled', day => (pg_temp.next(2)).day, period => (pg_temp.next(2)).period::text)$$);
select pg_temp.act(2, 'select pg_temp.ask(3, address => 2)');
select pg_temp.act(2, 'select pg_temp.ask(4, address => 2)');
select is(pg_temp.offers(6), '4', 'all four show');
select is(pg_temp.try(6, 'select pg_temp.claim(2)', 2, 'select pg_temp.hand(1, 6)'), 'craftsman_busy', 'nobody is in two places at the same time');
select is(pg_temp.offers(6, 'select pg_temp.hand(1, 6)'), '2', 'so the other one does not show');
select is(pg_temp.try(6, 'select pg_temp.claim(3)', 3, 'select pg_temp.hand(1, 6)'), 'accepted', 'but one for now fits beside a time later on');
select is(pg_temp.try(6, 'select pg_temp.claim(4)', 4, 'select pg_temp.hand(3, 6)'), 'craftsman_busy', 'one for now at a time');
select is(pg_temp.offers(6, 'select pg_temp.hand(3, 6)'), '2', 'and only times later on show');
select is(pg_temp.try(6, 'select pg_temp.claim(4)', 4, 'select pg_temp.hand(3, 6); update public.centers set max_open_now_jobs = 2'), 'accepted', 'unless the center allows two');
select is(
  pg_temp.try(6, 'select pg_temp.claim(2)', 2, $$select pg_temp.hand(1, 6); update public.service_requests set status = 'cancelled' where attempt_id = pg_temp.id(1)$$), 'accepted',
  'the time is free again when the first one ends'
);

create function pg_temp.crafting(change text default 'select 1') returns jsonb language plpgsql as $$
declare answer jsonb;
begin
  execute change;
  perform pg_temp.sign_in(6);
  perform set_config('role', 'authenticated', true);
  answer := public.my_crafting();
  raise exception using errcode = 'TS001', message = answer::text;
exception when sqlstate 'TS001' then
  return sqlerrm::jsonb;
end;
$$;
select results_eq(
  $$select c ->> 'state', c -> 'has_now_room', c -> 'center' ->> 'name_en', c -> 'trades' -> 0 ->> 'name_en', c -> 'subscription' ->> 'status', c -> 'subscription' -> 'renews', c -> 'subscription' -> 'price_cents'
    from pg_temp.crafting() as c$$,
  $$select 'ready', 'true'::jsonb, name_en, 'Plumber', 'trial', 'true'::jsonb, '10000'::jsonb from public.centers where slug = 'el-qusiya'$$, 'the page of a craftsman knows why something shows or not'
);
select is(pg_temp.crafting('update public.craftsmen set is_available = false') ->> 'state', 'off', 'off');
select is(pg_temp.crafting('update public.craftsman_subscriptions set ends_at = now()') ->> 'state', 'expired', 'a subscription that is over');
select is(pg_temp.crafting('update public.craftsman_subscriptions set ends_at = now(); update public.craftsmen set is_available = false') ->> 'state', 'expired', 'which matters more than the switch');
select is(pg_temp.crafting('select pg_temp.hand(3, 6)') -> 'has_now_room', 'false'::jsonb, 'no room for another one now');
select is(pg_temp.try(5, 'select public.my_crafting()'), 'not_allowed', 'only craftsmen ask');

-- taking it for real

select pg_temp.act(6, 'select pg_temp.claim(1)');
select results_eq(
  'select status::text, craftsman_id, craftsman_name, craftsman_phone, accepted_at is not null from public.service_requests where attempt_id = pg_temp.id(1)',
  $$values ('accepted'::text, pg_temp.person(6), 'محمد عبد الرحيم'::text, '+201000000006'::text, true)$$, 'with the name and the phone of the account'
);
select ok(pg_temp.is_locked('public.profiles', pg_temp.person(6), 'For No Key Update'), 'two presses of one craftsman wait for each other');
-- a second press changes nothing, so the row still shows how it was read.
select pg_temp.act(6, 'select pg_temp.claim(1)');
select ok(pg_temp.is_locked('public.service_requests', pg_temp.request(1)), 'and two craftsmen who take the same request wait for each other');
select throws_ok(
  $$update public.service_requests set status = 'accepted', craftsman_id = pg_temp.person(7) where attempt_id = pg_temp.id(1)$$, 'P0001', 'invalid_status_transition',
  'whatever a function forgets, a request that somebody has does not pass to another one'
);

-- the price

create function pg_temp.quote(n integer, cents integer, work text default 'تغيير الخلاط كله، والخامات عليا', seen timestamptz default null) returns void language sql as $$
  select public.quote_service(pg_temp.request(n), cents, work, seen) $$;
grant execute on function pg_temp.quote(integer, integer, text, timestamptz) to authenticated;
select is(pg_temp.try(6, 'select pg_temp.quote(1, 35000)'), 'quoted', 'the craftsman writes a price');
select is(
  pg_temp.try(6, 'select pg_temp.quote(1, 35000)', change => $$update public.craftsman_subscriptions set status = 'expired', ends_at = now() - interval '1 day'; update public.craftsmen set is_available = false$$),
  'quoted', 'also after the subscription stopped: who has a request finishes it'
);
select is(pg_temp.try(6, 'select pg_temp.quote(1, 35000); select pg_temp.quote(1, 35000)'), 'quoted', 'the answer got lost');
select is(pg_temp.try(6, 'select pg_temp.quote(1, 99)'), 'amount_invalid', 'less than a pound');
select is(pg_temp.try(6, 'select pg_temp.quote(1, null)'), 'amount_invalid', 'no price');
select is(pg_temp.try(6, 'select pg_temp.quote(1, 5000000)'), 'quoted', 'fifty thousand');
select is(pg_temp.try(6, 'select pg_temp.quote(1, 5000001)'), 'amount_invalid', 'and not more');
select is(pg_temp.try(6, $$select pg_temp.quote(1, 35000, 'ab')$$), 'work_invalid', 'two letters do not say what they will do');
select is(pg_temp.try(6, 'select pg_temp.quote(1, 35000, null)'), 'work_invalid', 'nor does nothing');
select is(pg_temp.try(6, $$select pg_temp.quote(1, 35000, repeat('x', 501))$$), 'work_invalid', 'nor more than five hundred');
select is(pg_temp.try(7, 'select pg_temp.quote(1, 35000)'), 'request_not_found', 'another craftsman');
select is(pg_temp.try(6, 'select pg_temp.quote(1, 35000, seen => now())'), 'request_changed', 'there is no price to change yet');

select pg_temp.act(6, 'select pg_temp.quote(1, 350000)');
create temp table seen as select pg_temp.quoted_at(1) as first;
grant select on seen to authenticated;
select pg_temp.act(6, 'select pg_temp.quote(1, 350000)');
select ok(pg_temp.is_locked('public.service_requests', pg_temp.request(1)), 'a customer who answers while a price is written waits');
select is(pg_temp.try(6, 'select pg_temp.quote(1, 35000)'), 'service_quote_changed', 'a second device that does not know the first price');
select pg_temp.act(6, 'select pg_temp.quote(1, 35000, seen => (select first from seen))');
select results_eq(
  'select quote_cents, note from public.service_quotes order by id',
  $$values (350000, 'تغيير الخلاط كله، والخامات عليا'::text), (35000, 'تغيير الخلاط كله، والخامات عليا')$$, 'both prices are kept'
);
select results_eq(
  'select status::text, quote_cents, quoted_at > (select first from seen) from public.service_requests where attempt_id = pg_temp.id(1)', $$values ('quoted'::text, 35000, true)$$, 'and the last one counts'
);

-- the answer

create function pg_temp.answer(n integer, yes boolean, at timestamptz) returns void language plpgsql as $$
begin
  if yes then perform public.approve_service_quote(pg_temp.request(n), at); else perform public.decline_service_quote(pg_temp.request(n), at); end if;
end;
$$;
grant execute on function pg_temp.answer(integer, boolean, timestamptz) to authenticated;
select is(pg_temp.try(1, 'select pg_temp.answer(1, true, (select first from seen))'), 'service_quote_changed', 'nobody agrees to a price that they did not see');
select is(pg_temp.try(1, 'select pg_temp.answer(1, true, null)'), 'service_quote_changed', 'nor to none');
select is(pg_temp.try(1, 'select pg_temp.answer(1, true, pg_temp.quoted_at(1))'), 'approved', 'a customer agrees');
select is(pg_temp.try(1, 'select pg_temp.answer(1, true, pg_temp.quoted_at(1)); select pg_temp.answer(1, true, pg_temp.quoted_at(1))'), 'approved', 'twice is once');
select is(pg_temp.try(1, 'select pg_temp.answer(1, false, (select first from seen))'), 'service_quote_changed', 'nobody declines a price that they did not see');
select is(pg_temp.try(1, 'select pg_temp.answer(1, false, pg_temp.quoted_at(1))'), 'rejected_after_quote', 'or declines');
select is(pg_temp.try(1, 'select pg_temp.answer(1, false, pg_temp.quoted_at(1)); select pg_temp.answer(1, false, pg_temp.quoted_at(1))'), 'rejected_after_quote', 'twice is once');
select is(pg_temp.try(1, 'select pg_temp.answer(1, false, pg_temp.quoted_at(1)); select pg_temp.answer(1, true, pg_temp.quoted_at(1))'), 'request_changed', 'no is no');
select is(pg_temp.try(2, 'select pg_temp.answer(1, true, pg_temp.quoted_at(1))'), 'request_not_found', 'another customer');
select is(pg_temp.try(6, 'select pg_temp.answer(1, true, pg_temp.quoted_at(1))'), 'not_allowed', 'the craftsman does not agree in their place');

-- calling it off

create function pg_temp.cancel(n integer) returns void language sql as $$ select public.cancel_service(pg_temp.request(n)) $$;
grant execute on function pg_temp.cancel(integer) to authenticated;
select is(pg_temp.try(2, 'select pg_temp.cancel(3)', 3), 'cancelled', 'a customer cancels while nobody has it');
select is(pg_temp.try(2, 'select pg_temp.cancel(3); select pg_temp.cancel(3)', 3), 'cancelled', 'twice is once');
select is(pg_temp.try(2, 'select pg_temp.cancel(3)', 3, 'select pg_temp.hand(3, 7)'), 'cancelled', 'and while a craftsman is on the way');
select is(pg_temp.try(1, 'select pg_temp.cancel(1)'), 'request_changed', 'but not once there is a price');
select is(pg_temp.try(1, 'select pg_temp.cancel(1)', change => $$update public.service_requests set status = 'approved' where attempt_id = pg_temp.id(1)$$), 'request_changed', 'nor during the work');
select is(pg_temp.try(1, 'select pg_temp.cancel(3)', 3), 'request_not_found', 'nor the request of somebody else');

-- the end

create function pg_temp.complete(n integer) returns void language sql as $$ select public.complete_service(pg_temp.request(n)) $$;
grant execute on function pg_temp.complete(integer) to authenticated;
select is(pg_temp.try(6, 'select pg_temp.complete(1)'), 'request_changed', 'nobody finishes before the customer agrees');
select pg_temp.act(1, 'select pg_temp.answer(1, true, pg_temp.quoted_at(1))');
select pg_temp.act(1, 'select pg_temp.answer(1, true, pg_temp.quoted_at(1))');
select ok(pg_temp.is_locked('public.service_requests', pg_temp.request(1)), 'a craftsman who changes the price while the customer agrees waits');
select is(pg_temp.try(6, 'select pg_temp.quote(1, 90000, seen => pg_temp.quoted_at(1))'), 'request_changed', 'after that the price is fixed');
select is(
  pg_temp.try(6, 'select pg_temp.complete(1)', change => $$update public.craftsman_subscriptions set status = 'expired', ends_at = now() - interval '1 day'$$), 'completed',
  'a craftsman whose subscription stopped still finishes'
);
select ok(
  (select min(tgname collate "C") filter (where tgname = 'log_status') < min(tgname collate "C") filter (where tgfoid = 'private.count_completed_job()'::regprocedure)
   from pg_trigger where tgrelid = 'public.service_requests'::regclass),
  'the history, which holds the account, is written before the craftsman is counted: everybody takes the two in this order'
);
select is(pg_temp.try(6, 'select pg_temp.complete(1); select pg_temp.complete(1)'), 'completed', 'the craftsman finishes, twice is once');
select is(pg_temp.try(7, 'select pg_temp.complete(1)'), 'request_not_found', 'another craftsman does not');
select is(pg_temp.try(1, 'select pg_temp.complete(1)'), 'not_allowed', 'nor the customer');
select is(pg_temp.try(3, 'select pg_temp.complete(1)'), 'completed', 'an admin does it in their place');

-- who reads what. each part is counted, or - if they may not even ask.

create function pg_temp.count_of(what text) returns text language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from ' || what into n;
  return n;
exception when insufficient_privilege then
  return '-';
end;
$$;
grant execute on function pg_temp.count_of(text) to authenticated, anon;
create function pg_temp.reads(who integer, n integer) returns text language plpgsql as $$
declare
  target constant uuid := pg_temp.request(n);
  answer text;
begin
  perform set_config('request.jwt.claims', case when who = 0 then '{"role": "anon"}' else format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(who)) end, true);
  perform set_config('role', case when who = 0 then 'anon' else 'authenticated' end, true);
  answer := format(
    'offer %s, request %s, person %s, photos %s, steps %s, prices %s, file %s',
    pg_temp.count_of(format('public.service_request_offers where request_id = %L', target)), pg_temp.count_of(format('public.service_requests where id = %L', target)),
    pg_temp.count_of(format('public.service_request_contacts where request_id = %L', target)), pg_temp.count_of(format('public.service_request_photos where request_id = %L', target)),
    pg_temp.count_of(format('public.service_request_status_history where request_id = %L', target)), pg_temp.count_of(format('public.service_quotes where request_id = %L', target)),
    pg_temp.count_of($q$(select 1 where public.can_read_media('service_photo/1.webp')) as x$q$)
  );
  raise exception using errcode = 'TS001', message = answer;
exception when sqlstate 'TS001' then
  return sqlerrm;
end;
$$;
create function pg_temp.reads_after(who integer, change text) returns text language plpgsql as $$
begin
  execute change;
  raise exception using errcode = 'TS002', message = pg_temp.reads(who, 1);
exception when sqlstate 'TS002' then
  return sqlerrm;
end;
$$;
create temp table nobody as select 'offer 0, request 0, person 0, photos 0, steps 0, prices 0, file 0'::text as sees, 'offer -, request -, person -, photos -, steps -, prices -, file -'::text as guest_sees;
grant select on nobody to authenticated, anon;

-- 3 still waits. here it has the photo, and nothing else does.
create function pg_temp.waiting() returns text language sql as $$
  select format('update public.service_requests set status = ''cancelled'' where attempt_id = pg_temp.id(1);
    delete from public.service_request_photos; insert into public.service_request_photos (request_id, photo_path) values (%L, ''service_photo/1.webp'')', pg_temp.request(3)) $$;
create function pg_temp.reads_waiting(who integer) returns text language plpgsql as $$
begin
  execute pg_temp.waiting();
  raise exception using errcode = 'TS002', message = pg_temp.reads(who, 3);
exception when sqlstate 'TS002' then
  return sqlerrm;
end;
$$;
select is(pg_temp.reads_waiting(2), 'offer 0, request 1, person 1, photos 1, steps 1, prices 0, file 1', 'while it waits, the customer reads the request');
select is(pg_temp.reads_waiting(6), 'offer 1, request 0, person 0, photos 1, steps 0, prices 0, file 1', 'a plumber reads the offer and its photos, and not whose it is');
select is(pg_temp.reads_waiting(8), (select sees from nobody), 'a painter reads nothing');
select is(pg_temp.reads_waiting(9), (select sees from nobody), 'nor a plumber of another center');
select is(pg_temp.reads_waiting(4), (select sees from nobody), 'nor a merchant');
select is(pg_temp.reads_waiting(5), (select sees from nobody), 'nor a driver');
select is(pg_temp.reads_waiting(0), (select guest_sees from nobody), 'nor a guest');
select is(pg_temp.reads_waiting(3), 'offer 1, request 1, person 1, photos 1, steps 1, prices 0, file 1', 'an admin reads all of it');

-- 1 is taken by plumber 6, and the work goes on.
select is(pg_temp.reads(1, 1), 'offer 0, request 1, person 1, photos 2, steps 4, prices 2, file 1', 'while it is open, the customer reads everything');
select is(pg_temp.reads(6, 1), 'offer 0, request 1, person 1, photos 2, steps 4, prices 2, file 1', 'and so does the craftsman who has it');
select is(pg_temp.reads(7, 1), (select sees from nobody), 'another plumber reads nothing any more');
select is(pg_temp.reads(8, 1), (select sees from nobody), 'nor a painter');
select is(pg_temp.reads(9, 1), (select sees from nobody), 'nor a plumber of another center');
select is(pg_temp.reads(2, 1), (select sees from nobody), 'nor another customer');
select is(pg_temp.reads(4, 1), (select sees from nobody), 'nor a merchant');
select is(pg_temp.reads(5, 1), (select sees from nobody), 'nor a driver');
select is(pg_temp.reads(0, 1), (select guest_sees from nobody), 'nor a guest');
select is(pg_temp.reads(3, 1), 'offer 0, request 1, person 1, photos 2, steps 4, prices 2, file 1', 'an admin reads all of it');
select is(
  pg_temp.reads_after(6, $$update public.profiles set status = 'suspended' where id = pg_temp.person(6)$$), (select sees from nobody), 'a craftsman who is suspended loses it'
);

select is(
  pg_temp.reads_after(6, $$update public.service_requests set status = 'cancelled' where attempt_id = pg_temp.id(1)$$),
  'offer 0, request 1, person 0, photos 0, steps 5, prices 2, file 0', 'once it is called off, the craftsman loses the name, the phone, the address and the photos'
);
create function pg_temp.declined() returns text language plpgsql as $$
begin
  perform pg_temp.hand(3, 6);
  delete from public.service_request_photos;
  insert into public.service_request_photos (request_id, photo_path) values (pg_temp.request(3), 'service_photo/1.webp');
  update public.service_requests set status = 'quoted', quote_cents = 100 where attempt_id = pg_temp.id(3);
  update public.service_requests set status = 'rejected_after_quote' where attempt_id = pg_temp.id(3);
  raise exception using errcode = 'TS002', message = pg_temp.reads(6, 3) || ', phone ' || (select coalesce(craftsman_phone, 'gone') from public.service_requests where attempt_id = pg_temp.id(3));
exception when sqlstate 'TS002' then
  return sqlerrm;
end;
$$;
select is(
  pg_temp.declined(), 'offer 0, request 1, person 0, photos 0, steps 4, prices 0, file 0, phone gone', 'and once the price is declined, while the customer loses the phone of the craftsman'
);
select pg_temp.act(6, 'select pg_temp.complete(1)');
select results_eq(
  'select status::text, completed_at is not null, closed_at is not null, craftsman_phone from public.service_requests where attempt_id = pg_temp.id(1)',
  $$values ('completed'::text, true, true, '+201000000006'::text)$$, 'the customer keeps the phone of the craftsman after the job'
);
select is((select completed_jobs from public.craftsmen where profile_id = pg_temp.person(6)), 1, 'and it counts');
select pg_temp.act(6, 'select pg_temp.complete(1)');
select ok(pg_temp.is_locked('public.service_requests', pg_temp.request(1)), 'an admin who closes it at the same moment waits');
select is(pg_temp.reads(6, 1), 'offer 0, request 1, person 0, photos 0, steps 5, prices 2, file 0', 'once it is over, the craftsman loses the name, the phone, the address and the photos');
select is(pg_temp.reads(1, 1), 'offer 0, request 1, person 1, photos 2, steps 5, prices 2, file 1', 'the customer keeps all of it');
select is(pg_temp.reads(7, 1), (select sees from nobody), 'another plumber still reads nothing');
select is(pg_temp.reads(4, 1) || pg_temp.reads(5, 1) || pg_temp.reads(2, 1), (select sees || sees || sees from nobody), 'nor a merchant, a driver or another customer');
select is(
  (select count(*) from public.wallet_entries) + (select count(*) from public.reward_grants) + (select count(*) from public.coupon_redemptions), 0::bigint,
  'it moved no money, and brought no reward'
);

-- an admin steps in. 2 and 3 still wait.

create function pg_temp.assign(n integer, who integer, from_who integer default null) returns void language sql as $$
  select public.assign_service(pg_temp.request(n), pg_temp.person(who), pg_temp.person(from_who)) $$;
create function pg_temp.release(n integer, from_who integer) returns void language sql as $$
  select public.release_service(pg_temp.request(n), pg_temp.person(from_who)) $$;
create function pg_temp.call_off(n integer, seen text, from_who integer default null, why text default 'مفيش صنايعي متاح') returns void language sql as $$
  select public.admin_cancel_service(pg_temp.request(n), why, seen::public.service_status, pg_temp.person(from_who)) $$;
grant execute on all functions in schema pg_temp to authenticated;
select is(pg_temp.try(3, 'select pg_temp.assign(3, 6)', 3), 'accepted', 'an admin gives it to a plumber');
select is(pg_temp.try(3, 'select pg_temp.assign(3, 6); select pg_temp.assign(3, 6)', 3), 'accepted', 'twice is once');
select is(pg_temp.try(3, 'select pg_temp.assign(3, 6)', 3, 'update public.craftsmen set is_available = false; select pg_temp.hand(4, 6)'), 'accepted', 'also to one who is off, or has another one now');
select is(pg_temp.try(3, 'select pg_temp.assign(3, 8)', 3), 'craftsman_not_available', 'not to a painter');
select is(pg_temp.try(3, 'select pg_temp.assign(3, 9)', 3), 'craftsman_not_available', 'nor to another center');
select is(pg_temp.try(3, 'select pg_temp.assign(3, 5)', 3), 'craftsman_not_available', 'nor to a driver');
select is(pg_temp.try(3, 'select pg_temp.assign(3, 6)', 3, $$update public.profiles set status = 'suspended' where id = pg_temp.person(6)$$), 'craftsman_not_available', 'nor to somebody suspended');
select is(pg_temp.try(3, 'select pg_temp.assign(3, 6)', 3, $$update public.craftsman_subscriptions set status = 'expired'$$), 'craftsman_not_available', 'nor to a stopped subscription');
select is(
  pg_temp.try(3, 'select pg_temp.assign(2, 7)', 2, $$insert into public.service_requests (customer_id, center_id, zone_id, trade_id, zone_name_ar, zone_name_en, trade_name_ar, trade_name_en, description, timing, scheduled_on, scheduled_period, attempt_id)
    select customer_id, center_id, zone_id, trade_id, 'x', 'x', 'x', 'x', 'xxx', timing, scheduled_on, scheduled_period, pg_temp.id(9) from public.service_requests where attempt_id = pg_temp.id(2); select pg_temp.hand(9, 7)$$),
  'craftsman_not_available', 'nor to one who is elsewhere at that time'
);
select is(pg_temp.try(3, 'select pg_temp.assign(3, 6)', 3, 'select pg_temp.hand(3, 7)'), 'request_changed', 'somebody took it while the admin was on the phone');
select is(pg_temp.try(3, 'select pg_temp.assign(3, 6, 7)', 3, 'select pg_temp.hand(3, 7)'), 'accepted', 'an admin who knows that moves it');
create function pg_temp.moved() returns text language plpgsql as $$
begin
  perform pg_temp.hand(3, 7);
  perform pg_temp.act(3, 'select pg_temp.assign(3, 6, 7)');
  raise exception using errcode = 'TS002', message = (
    select string_agg(format('%s %s', h.to_status, right(h.craftsman_id::text, 1)), ', ' order by h.id) from public.service_request_status_history as h where h.request_id = pg_temp.request(3)
  );
exception when sqlstate 'TS002' then
  return sqlerrm;
end;
$$;
select is(pg_temp.moved(), 'pending , accepted 7, pending 7, accepted 6', 'and the history has both of them');
select is(
  pg_temp.try(3, 'select pg_temp.assign(3, 6, 7)', 3, $$select pg_temp.hand(3, 7); update public.service_requests set status = 'quoted', quote_cents = 100 where attempt_id = pg_temp.id(3)$$),
  'request_changed', 'but not once there is a price'
);
select is(pg_temp.try(3, 'select pg_temp.release(3, 7)', 3, 'select pg_temp.hand(3, 7)'), 'pending', 'or gives it back to all of them');
select is(pg_temp.try(3, 'select pg_temp.release(3, 6)', 3, 'select pg_temp.hand(3, 7)'), 'request_changed', 'if it is still with whom they think');
select is(
  pg_temp.try(3, 'select pg_temp.release(3, 7)', 3, $$select pg_temp.hand(3, 7); update public.service_requests set status = 'quoted', quote_cents = 100 where attempt_id = pg_temp.id(3)$$),
  'request_changed', 'and has no price yet'
);
select is(pg_temp.try(3, $$select pg_temp.call_off(3, 'pending')$$, 3), 'cancelled', 'or calls it off');
select is(pg_temp.try(3, $$select pg_temp.call_off(3, 'pending'); select pg_temp.call_off(3, 'pending')$$, 3), 'cancelled', 'twice is once');
select is(pg_temp.try(3, $$select pg_temp.call_off(3, 'pending')$$, 3, 'select pg_temp.hand(3, 7)'), 'request_changed', 'if it is still as they saw it');
select is(
  pg_temp.try(3, $$select pg_temp.call_off(3, 'approved', 7)$$, 3, $$select pg_temp.hand(3, 7); update public.service_requests set status = 'quoted', quote_cents = 100 where attempt_id = pg_temp.id(3);
    update public.service_requests set status = 'approved' where attempt_id = pg_temp.id(3)$$), 'cancelled', 'also during the work'
);
select is(pg_temp.try(3, $$select pg_temp.call_off(1, 'completed', 6)$$), 'request_changed', 'but not after it');
select is(pg_temp.try(3, $$select pg_temp.call_off(3, 'pending', why => 'ab')$$, 3), 'reason_invalid', 'a reason says something');
select is(
  pg_temp.try(6, 'select pg_temp.assign(3, 6)', 3) || pg_temp.try(6, 'select pg_temp.release(3, 6)', 3) || pg_temp.try(2, $$select pg_temp.call_off(3, 'pending')$$, 3),
  'not_allowednot_allowednot_allowed', 'nobody else does any of it'
);

select pg_temp.act(3, 'select pg_temp.assign(3, 7)');
select pg_temp.act(3, 'select pg_temp.assign(3, 7)');
select ok(
  pg_temp.is_locked('public.service_requests', pg_temp.request(3)) and pg_temp.is_locked('public.profiles', pg_temp.person(7), 'For No Key Update'),
  'a craftsman who takes it at the same moment waits, and so does an admin who suspends them'
);
select pg_temp.act(3, 'select pg_temp.release(3, 7)');
select results_eq(
  'select status::text, craftsman_id, craftsman_name, craftsman_phone, accepted_at from public.service_requests where attempt_id = pg_temp.id(3)',
  $$values ('pending'::text, null::uuid, null::text, null::text, null::timestamptz)$$, 'a request that came back has nothing of the craftsman left'
);
select is(pg_temp.reads(7, 3), 'offer 1, request 0, person 0, photos 0, steps 0, prices 0, file 0', 'who loses it, and is offered it like the others');
select pg_temp.act(3, 'select pg_temp.assign(3, 7)');
select pg_temp.act(3, $$select pg_temp.call_off(3, 'accepted', 7)$$);
select results_eq(
  $$select r.status::text, r.cancelled_from::text, r.craftsman_phone, r.status_reason, c.reason, (select count(*) from public.service_request_status_history as h where h.reason is not null)
    from public.service_requests as r join public.service_cancel_reasons as c on c.request_id = r.id$$,
  $$values ('cancelled'::text, 'accepted'::text, null::text, null::text, 'مفيش صنايعي متاح'::text, 0::bigint)$$, 'a cancelled request keeps no phone, and the reason stands apart'
);
create function pg_temp.reasons(who integer) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  select count(*) into n from public.service_cancel_reasons;
  perform set_config('role', 'postgres', true);
  return n;
end;
$$;
-- 4 was called off before anybody took it.
select pg_temp.act(3, $$select pg_temp.call_off(4, 'pending')$$);
select is(array[pg_temp.reasons(2), pg_temp.reasons(7), pg_temp.reasons(3)], array[0, 0, 2]::bigint[], 'only admins read why');

set local role authenticated;
select pg_temp.sign_in(6);
select throws_ok('update public.service_requests set quote_cents = 1', '42501', null, 'nobody writes to a request directly');
select throws_ok($$insert into public.service_quotes (request_id, quote_cents, note) values (pg_temp.request(1), 1, 'xxx')$$, '42501', null, 'nor to its prices');
reset role;

select * from finish();
rollback;
