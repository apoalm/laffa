-- what nobody does, and time brings: somebody waits too long, and a subscription ends.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

-- 1 is a customer, 2 and 3 admins, 4 a suspended admin, 5 owns a restaurant, 6 a pharmacy, 7 is a driver. 11 to 17 are craftsmen.
create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.id(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 17) as n where n not between 8 and 10;
update public.profiles as p
set full_name = 'Person ' || t.n, locale = 'ar', status = case when t.n = 4 then 'suspended' else 'active' end::public.account_status,
  role = case when t.n = 1 then 'customer' when t.n <= 4 then 'admin' when t.n <= 6 then 'merchant' when t.n = 7 then 'driver' else 'craftsman' end::public.app_role
from generate_series(1, 17) as t (n) where p.id = pg_temp.person(t.n);
insert into auth.sessions (id, user_id) select u.id, u.id from auth.users as u where u.id in (select pg_temp.person(n) from generate_series(1, 17) as n);
insert into private.push_devices (profile_id, session_id, endpoint, p256dh, auth)
select pg_temp.person(n), pg_temp.person(n), 'https://fcm.googleapis.com/' || n, 'key', 'secret' from generate_series(1, 17) as n where n not between 8 and 10;
update public.platform_settings set merchant_response_minutes = 10, driver_accept_minutes = 10, craftsman_accept_minutes = 30, subscription_cents = 10000;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents) select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select pg_temp.person(t.n), pg_temp.person(t.n), s.id, z.center_id, z.id, 'محل', '01012345678', 'شارع الجيش'
from (values (5, 'restaurants'), (6, 'pharmacies')) as t (n, section)
join public.sections as s on s.slug = t.section cross join public.zones as z where z.name_en = 'test-zone';
insert into public.drivers (profile_id, center_id, is_available, free_until) select pg_temp.person(7), id, true, now() + interval '1 year' from public.centers where slug = 'el-qusiya';

create function pg_temp.heard() returns text language sql as $$
  select coalesce(string_agg(k.kind || ' ' || k.people, ', ' order by k.kind), 'nobody')
  from (
    select t.kind, string_agg(t.person::text, ' ' order by t.person) as people
    from (select distinct m.kind, substring(m.endpoint from '[0-9]+$')::integer as person from public.take_push_messages() as m) as t group by t.kind
  ) as k $$;
-- an order of the restaurant that came so long ago.
create function pg_temp.order(n integer, age interval) returns void language plpgsql as $$
begin
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address, zone_name_ar, zone_name_en,
    is_returnable, items_original_cents, items_total_cents, delivery_fee_cents, created_at
  )
  select pg_temp.id(n), pg_temp.person(1), s.id, s.center_id, s.zone_id, 'منى', s.name, s.phone, s.address, 'الحمراء', 'El Hamra', false, 20000, 20000, 1500, now() - age
  from public.stores as s where s.id = pg_temp.person(5);
  insert into public.order_payments (order_id, gross_cents, cash_due_cents) values (pg_temp.id(n), 21500, 21500);
end;
$$;
-- and one that drivers were offered so long ago.
create function pg_temp.offer(n integer, age interval) returns void language plpgsql as $$
begin
  perform pg_temp.order(n, interval '5 hours');
  update public.orders set status = 'accepted', prep_minutes = 20, accepted_at = now() where id = pg_temp.id(n);
  update public.order_offers set created_at = now() - age where order_id = pg_temp.id(n);
end;
$$;
create function pg_temp.ask(n integer, age interval, day integer default null) returns void language sql as $$
  insert into public.service_requests (id, customer_id, center_id, zone_id, trade_id, zone_name_ar, zone_name_en, trade_name_ar, trade_name_en, description, timing, scheduled_on, scheduled_period, created_at)
  select pg_temp.id(n), pg_temp.person(1), z.center_id, z.id, t.id, 'الحمراء', 'El Hamra', t.name_ar, t.name_en, 'حنفية بتنقط',
    case when day is null then 'now' else 'scheduled' end::public.service_timing, private.cairo_day(now()) + day, case when day is not null then 'evening' end::public.day_period, now() - age
  from public.zones as z, public.trades as t where z.name_en = 'test-zone' and t.slug = 'plumber';
  update public.service_request_offers set created_at = now() - age where request_id = pg_temp.id(n);
$$;
create function pg_temp.stuck() returns text language sql as $$
  select coalesce(string_agg(format('%s %s', w.kind, right(w.subject_id, 3)::integer), ', ' order by w.kind, w.subject_id), 'nothing') from private.stuck_work() as w $$;

-- who waits too long. the limits are those of packages/shared/src/order-alerts.ts.

select pg_temp.order(1, interval '9 minutes 59 seconds');
select is(pg_temp.stuck(), 'nothing', 'a store has ten minutes');
select pg_temp.order(2, interval '10 minutes');
select is(pg_temp.stuck(), 'stuck_answer 2', 'and then somebody has to call');
select pg_temp.offer(3, interval '9 minutes 59 seconds');
select is(pg_temp.stuck(), 'stuck_answer 2', 'a driver has ten minutes from the offer, however old the order is');
select pg_temp.offer(4, interval '10 minutes');
select is(pg_temp.stuck(), 'stuck_answer 2, stuck_driver 4', 'and not more');
select pg_temp.ask(5, interval '29 minutes'), pg_temp.ask(6, interval '30 minutes'), pg_temp.ask(7, interval '30 minutes', 2);
select is(pg_temp.stuck(), 'stuck_answer 2, stuck_driver 4, stuck_craftsman 6, stuck_craftsman 7', 'a craftsman has thirty, also for another day');
select pg_temp.ask(8, interval '2 days', -1);
-- an hour ago, at whatever time of the day this runs. yesterday evening is more than a day ago from ten at night.
update public.service_request_offers set expires_at = now() - interval '1 hour' where request_id = pg_temp.id(8);
select is(pg_temp.stuck(), 'stuck_answer 2, stuck_driver 4, stuck_craftsman 6, stuck_craftsman 7, stuck_time 8', 'the time has passed, which says more than that nobody took it');
insert into public.prescription_requests (id, customer_id, store_id, zone_id, customer_name, store_name, zone_name_ar, zone_name_en, delivery_fee_cents, waiting_since)
select pg_temp.id(t.n), pg_temp.person(1), pg_temp.person(6), z.id, 'منى', 'صيدلية', 'الحمراء', 'El Hamra', 1500, now() - t.age
from (values (10, interval '9 minutes 59 seconds'), (11, interval '10 minutes'), (12, null)) as t (n, age), public.zones as z where z.name_en = 'test-zone';
select is(pg_temp.stuck(), 'stuck_answer 2, stuck_answer 11, stuck_driver 4, stuck_craftsman 6, stuck_craftsman 7, stuck_time 8', 'a pharmacy has as long as a store, and nothing waits while it is up to the customer');
delete from public.order_offers where order_id = pg_temp.id(4);
select is(pg_temp.stuck(), 'stuck_answer 2, stuck_answer 11, stuck_craftsman 6, stuck_craftsman 7, stuck_time 8', 'an order that is not offered to anybody waits for nobody');

-- the admins

delete from private.push_messages;
select private.watch_pushes();
select is(pg_temp.heard(), 'stuck_answer 2 3, stuck_craftsman 2 3, stuck_time 2 3', 'both admins hear of it, and nobody else');
select private.watch_pushes() from generate_series(1, 5);
select is(pg_temp.heard(), 'nobody', 'the job looks every minute, and tells once');
select is((select count(*)::integer from private.push_messages), 5, 'one message for each of the five');
select pg_temp.offer(13, interval '12 minutes');
delete from private.push_messages;
select private.watch_pushes();
select results_eq(
  $$select distinct details, subject_id collate "default" from public.take_push_messages() where kind = 'stuck_driver'$$,
  $$select jsonb_build_object('number', number, 'count', 12), id::text from public.orders where id = pg_temp.id(13)$$, 'which order it is, and for how long'
);
update public.order_offers set created_at = now() - interval '11 minutes' where order_id = pg_temp.id(13);
select private.watch_pushes();
select is(pg_temp.heard(), 'stuck_driver 2 3', 'an order that was given back and waits again is told again');
update public.order_offers set created_at = now() - interval '10 minutes' where order_id = pg_temp.id(13);
select private.watch_pushes();
update public.orders set status = 'driver_assigned', driver_id = pg_temp.person(7) where id = pg_temp.id(13);
delete from private.push_messages where kind <> 'stuck_driver';
select is(pg_temp.heard(), 'nobody', 'somebody took it in the last moment');
select pg_temp.order(14, interval '25 hours');
delete from private.push_messages;
select private.watch_pushes();
select is((select count(*)::integer from private.push_messages where subject_id = pg_temp.id(14)::text), 0, 'what has waited since yesterday is known, and does not ring every week');

-- the edge function missed a call

select public.configure_push('https://push.test', repeat('a', 32));
delete from private.push_messages;
update public.orders set created_at = now() where status = 'pending';
update public.prescription_requests set waiting_since = null;
delete from public.service_request_offers;
select private.watch_pushes();
select is((select count(*)::integer from net.http_request_queue where url like '%/send-push'), 0, 'nothing waits, so nobody is called');
select set_config('laffa.push_called', 'yes', true);
select private.tell('reward', pg_temp.person(1), '1', 'missed', interval '1 hour');
select set_config('laffa.push_called', '', true);
select private.watch_pushes();
select is((select count(*)::integer from net.http_request_queue where url like '%/send-push'), 0, 'a message of this moment has its own call');
update private.push_messages set send_after = now() - interval '31 seconds';
select private.watch_pushes();
select is((select count(*)::integer from net.http_request_queue where url like '%/send-push'), 1, 'one that still waits after half a minute is sent after all');
select set_config('laffa.push_called', '', true);
update private.push_messages set expires_at = now() - interval '1 second';
select private.watch_pushes();
select is((select count(*)::integer from net.http_request_queue where url like '%/send-push'), 1, 'and not once it is old');

-- subscriptions

create function pg_temp.craftsman(n integer, days integer, cents integer, renews boolean default true) returns void language sql as $$
  insert into public.craftsmen (profile_id, center_id, is_available) select pg_temp.person(n), c.id, true from public.centers as c where c.slug = 'el-qusiya';
  insert into public.craftsman_subscriptions (craftsman_id, status, ends_at, renews)
  values (pg_temp.person(n), 'active', private.cairo_midnight(private.cairo_day(now()) + days), renews);
  insert into public.wallet_entries (profile_id, type, amount_cents, created_by, reason) select pg_temp.person(n), 'adjustment', cents, pg_temp.person(2), 'تجربة' where cents > 0;
$$;
delete from private.push_messages;
select pg_temp.craftsman(11, 3, 10000), pg_temp.craftsman(12, 3, 9999), pg_temp.craftsman(13, 2, 20000, false), pg_temp.craftsman(14, 4, 0), pg_temp.craftsman(15, 1, 10000);
update public.profiles set status = 'suspended' where id = pg_temp.person(15);
select private.daily_pushes();
select is(
  (select string_agg(format('%s %s %s', t.kind, substring(t.endpoint from '[0-9]+$'), t.details), ', ' order by t.endpoint) from public.take_push_messages() as t),
  'subscription_ending 11 {"count": 3, "price_cents": 10000}, subscription_short 12 {"count": 3}, subscription_short 13 {"count": 2}',
  'craftsmen: it renews or it stops in three days or less. not who has four, nor who cannot work'
);
create function pg_temp.noon(days integer) returns timestamptz language sql stable as $$ select private.cairo_midnight(private.cairo_day(now()) + days) + interval '12 hours' $$;
select private.daily_pushes(pg_temp.noon(1));
select is(pg_temp.heard(), 'subscription_short 14', 'the next day only those who have not heard it');
update public.craftsman_subscriptions set ends_at = private.cairo_midnight(private.cairo_day(ends_at) + 28) where craftsman_id = pg_temp.person(11);
select private.daily_pushes(pg_temp.noon(28));
select ok(pg_temp.heard() like 'subscription_ending 11%', 'and again with the next month');
delete from private.push_messages;
update public.platform_settings set subscription_cents = null;
select private.daily_pushes();
select is(pg_temp.heard(), 'nobody', 'nothing ends while there is no price');

-- what is old leaves

select private.tell('reward', pg_temp.person(1), '1', key, interval '1 hour') from unnest(array['old', 'new']) as key;
update private.push_messages set created_at = now() - interval '8 days' where key like '%old';
delete from public.notifications;
insert into public.notifications (profile_id, kind, created_at)
values (pg_temp.person(1), 'month', now() - interval '31 days'), (pg_temp.person(1), 'weeks', now() - interval '29 days'), (pg_temp.person(12), 'left', now()), (pg_temp.person(99), 'nobody', now());
update public.profiles set deleted_at = now() where id = pg_temp.person(12);
delete from auth.sessions where id = pg_temp.person(5);
update auth.sessions set not_after = now() - interval '1 minute' where id = pg_temp.person(6);
select private.daily_pushes();
select is((select string_agg(key, ' ') from private.push_messages), 'reward:' || pg_temp.person(1) || ':new', 'messages stay for a week');
select is((select string_agg(kind, ' ') from public.notifications), 'weeks', 'the bell remembers a month, and nobody who is gone');
select is(
  (select string_agg(substring(endpoint from '[0-9]+$'), ' ' order by substring(endpoint from '[0-9]+$')::integer) from private.push_devices), '1 2 3 4 7 11 12 13 14 15 16 17',
  'and devices as long as somebody is signed in on them'
);

-- who may start it

select results_eq(
  $$select jobname collate "default", schedule, command from cron.job where jobname in ('watch-pushes', 'daily-pushes') order by 1$$,
  $$values ('daily-pushes'::text, '0 8 * * *'::text, 'select private.daily_pushes()'::text), ('watch-pushes', '* * * * *', 'select private.watch_pushes()')$$,
  'one runs every minute, and the other one in the morning of cairo'
);
select is(has_function_privilege(role, name, 'execute'), false, role || ' does not call ' || name)
from unnest(array['authenticated', 'service_role']) as role, unnest(array['private.watch_pushes(timestamptz)', 'private.daily_pushes(timestamptz)', 'private.stuck_work(timestamptz)']) as name;

select * from finish();
rollback;
