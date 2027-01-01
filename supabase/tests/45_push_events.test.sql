-- what each role is told, and who is not. everybody here has one device, which is named after them.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists pgrowlocks with schema extensions;
select plan(73);

-- 1 and 20 are customers, 2 an admin, 3 owns a restaurant, 4 a pharmacy.
-- drivers: 5 and 6 are ready, 7 is off, 8 has two orders, 9 has no money for the fee, 10 is suspended, 11 is from another center.
-- craftsmen: 12 and 13 are plumbers, 14 a painter, 15 has no subscription, 16 is off, 17 is a plumber of another center.
create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.id(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 20) as n;
update public.profiles as p
set full_name = 'Person ' || t.n, role = t.role::public.app_role, status = 'active', locale = 'ar'
from (
  select n, case when n in (1, 20) then 'customer' when n = 2 then 'admin' when n in (3, 4) then 'merchant' when n <= 11 then 'driver' else 'craftsman' end as role
  from generate_series(1, 20) as n where n not in (18, 19)
) as t
where p.id = pg_temp.person(t.n);
insert into auth.sessions (id, user_id) select pg_temp.person(n), pg_temp.person(n) from generate_series(1, 20) as n;
insert into private.push_devices (profile_id, session_id, endpoint, p256dh, auth)
select pg_temp.person(n), pg_temp.person(n), 'https://fcm.googleapis.com/' || n, 'key', 'secret' from generate_series(1, 20) as n;

update public.centers set max_open_orders_per_driver = 2, max_open_now_jobs = 1, max_order_cents = 100000 where slug = 'el-qusiya';
update public.platform_settings set driver_fee_cents = 300, subscription_cents = 10000, quote_minutes = 120;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, name_en, phone, address)
select pg_temp.person(t.n), pg_temp.person(t.n), s.id, z.center_id, z.id, t.name, t.name_en, '01012345678', 'شارع الجيش'
from (values (3, 'restaurants', 'مشويات التجربة', 'Tagreba Grills'), (4, 'pharmacies', 'صيدلية د. منى', null)) as t (n, section, name, name_en)
join public.sections as s on s.slug = t.section
cross join public.zones as z where z.name_en = 'test-zone';
insert into public.store_hours (store_id, weekday, opens_at, closes_at)
select pg_temp.person(n), d, '00:00', '00:00' from generate_series(3, 4) as n, generate_series(0, 6) as d;
insert into public.store_categories (id, store_id, name) values (pg_temp.id(900), pg_temp.person(4), 'أصناف');
insert into public.products (store_id, category_id, name, sale_unit, price_cents) values (pg_temp.person(4), pg_temp.id(900), 'صنف', 'piece', 4800);
insert into public.drivers (profile_id, center_id, is_available, free_until)
select pg_temp.person(n), c.id, n <> 7, case when n <> 9 then now() + interval '1 year' end
from generate_series(5, 11) as n join public.centers as c on c.slug = case when n = 11 then 'manfalut' else 'el-qusiya' end;
insert into public.craftsmen (profile_id, center_id, is_available)
select pg_temp.person(n), c.id, n <> 16 from generate_series(12, 17) as n join public.centers as c on c.slug = case when n = 17 then 'manfalut' else 'el-qusiya' end;
insert into public.craftsman_trades (craftsman_id, trade_id)
select pg_temp.person(n), t.id from generate_series(12, 17) as n join public.trades as t on t.slug = case when n = 14 then 'painter' else 'plumber' end;
insert into public.craftsman_subscriptions (craftsman_id, status, ends_at)
select pg_temp.person(n), case when n = 15 then 'expired' else 'trial' end::public.subscription_status, now() + interval '20 days' from generate_series(12, 17) as n;
update public.profiles set status = 'suspended' where id = pg_temp.person(10);
insert into public.customer_addresses (id, customer_id, label, zone_id, street, phone)
select pg_temp.id(n), pg_temp.person(n), 'البيت', z.id, 'شارع المدارس', '+201000000001' from unnest(array[1, 20]) as n, public.zones as z where z.name_en = 'test-zone';
insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at) values ('prescription/rx.webp', 'prescription', pg_temp.person(1), 'image/webp', 1, now());

create function pg_temp.act(who integer, call text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.person(who), 'role', 'authenticated', 'session_id', pg_temp.person(who))::text, true);
  perform set_config('role', 'authenticated', true);
  execute call;
  perform set_config('role', 'postgres', true);
end;
$$;
-- who hears what: "order_new 3, order_offer 5 6".
create function pg_temp.heard() returns text language sql as $$
  select coalesce(string_agg(k.kind || ' ' || k.people, ', ' order by k.kind), 'nobody')
  from (
    select t.kind, string_agg(substring(t.endpoint from '[0-9]+$'), ' ' order by substring(t.endpoint from '[0-9]+$')::integer) as people
    from public.take_push_messages() as t group by t.kind
  ) as k $$;
create function pg_temp.details(wanted text) returns jsonb language sql as $$
  select distinct t.details || jsonb_build_object('about_id', t.subject_id) from public.take_push_messages() as t where t.kind = wanted $$;

-- an order of customer 1 at the restaurant, as far as the store.
create function pg_temp.order(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.person(1), 'role', 'authenticated')::text, true);
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_name_en, store_phone, store_address,
    zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
  )
  select pg_temp.id(n), pg_temp.person(1), s.id, s.center_id, s.zone_id, 'منى علي', s.name, s.name_en, s.phone, s.address, 'الحمراء', 'El Hamra', false, 25200, 25200, 1500
  from public.stores as s where s.id = pg_temp.person(3);
  insert into public.order_payments (order_id, gross_cents, cash_due_cents) values (pg_temp.id(n), 26700, 26700);
  insert into public.order_contacts (order_id, phone, address_label, street) values (pg_temp.id(n), '+201000000001', 'البيت', 'شارع المدارس');
end;
$$;
create function pg_temp.store_accepts(n integer) returns void language sql as $$
  select pg_temp.act(3, format('select public.accept_order(%L, 20)', pg_temp.id(n))) $$;
create function pg_temp.driver(who integer, step text, n integer) returns void language sql as $$
  select pg_temp.act(who, format('select public.%I(%L)', step, pg_temp.id(n))) $$;
create function pg_temp.assign(n integer, driver integer, was_with integer default null) returns void language sql as $$
  select pg_temp.act(2, format('select public.assign_order(%L, %L, %L)', pg_temp.id(n), pg_temp.person(driver), pg_temp.person(was_with))) $$;

-- driver 8 has as many orders as allowed.
select pg_temp.order(n), pg_temp.store_accepts(n), pg_temp.assign(n, 8) from generate_series(81, 82) as n;
select pg_temp.heard();

-- an order, from the store to the door

select pg_temp.order(1);
select is(
  (select count(*)::integer from extensions.pgrowlocks('public.profiles') as l join public.profiles as p on p.ctid = l.locked_row where p.id = pg_temp.person(3)), 0,
  'an order does not lock the profile of its merchant'
);
select is(pg_temp.heard(), 'order_new 3', 'merchant: a new order, and nobody else hears of it');
select pg_temp.store_accepts(1);
select is(
  pg_temp.heard(), 'order_accepted 1, order_offer 5 6',
  'the customer, and the drivers who can take it: not who is off, full, without money, suspended, or from another center'
);
select pg_temp.driver(5, 'claim_order', 1);
select is(pg_temp.heard(), 'nobody', 'the driver took it, and nobody has to do anything');
select pg_temp.driver(5, 'mark_picked_up', 1);
select is(pg_temp.heard(), 'order_on_way 1', 'customer: it is on the way');
select pg_temp.driver(5, 'mark_delivered', 1);
select is(pg_temp.heard(), 'order_delivered 1', 'customer: it arrived');

select pg_temp.order(2);
select is(
  pg_temp.details('order_new'),
  jsonb_build_object('number', (select number from public.orders where id = pg_temp.id(2)), 'price_cents', 25200, 'about_id', pg_temp.id(2)),
  'merchant: its number and what it comes to'
);
select pg_temp.store_accepts(2);
select is(
  pg_temp.details('order_offer'),
  jsonb_build_object('store', 'مشويات التجربة', 'store_en', 'Tagreba Grills', 'zone_ar', 'الحمراء', 'zone_en', 'El Hamra', 'price_cents', 1500, 'about_id', pg_temp.id(2)),
  'driver: from where to where, and what they earn. no number: it is not theirs yet'
);
select pg_temp.assign(2, 7);
select is(pg_temp.heard(), 'order_given 7', 'driver: an order that Laffa gives them, also while they are off');
select pg_temp.assign(2, 5, 7);
select is(pg_temp.heard(), 'order_given 5, order_gone 7', 'moved to another driver: both hear, and the order is not offered to all on its way');
select pg_temp.act(2, format('select public.release_order(%L, %L)', pg_temp.id(2), pg_temp.person(5)));
select is(pg_temp.heard(), 'order_gone 5, order_offer 6', 'given back to all: whoever had it does not need the offer');
select pg_temp.driver(6, 'claim_order', 2);
select pg_temp.act(2, format($$select public.admin_cancel_order(%L, 'المحل قفل', 'driver_assigned', %L)$$, pg_temp.id(2), pg_temp.person(6)));
select is(pg_temp.heard(), 'order_called_off 3, order_cancelled 1, order_gone 6', 'Laffa calls it off: the store, the customer and the driver hear');

select pg_temp.order(3);
select pg_temp.heard();
select pg_temp.act(3, format($$select public.reject_order(%L, 'خلصنا')$$, pg_temp.id(3)));
select is(pg_temp.heard(), 'order_rejected 1', 'customer: the store could not take it');
select pg_temp.order(4);
select pg_temp.heard();
select pg_temp.act(1, format('select public.cancel_order(%L)', pg_temp.id(4)));
select is(pg_temp.heard(), 'nobody', 'a customer who cancels knows it, and the store had not begun');
select pg_temp.order(5), pg_temp.store_accepts(5), pg_temp.driver(5, 'claim_order', 5), pg_temp.driver(5, 'mark_picked_up', 5);
select is(pg_temp.heard(), 'order_on_way 1', 'all of it happened before anything was sent: only what is true now is told');
select pg_temp.act(5, format($$select public.mark_failed(%L, 'absent')$$, pg_temp.id(5)));
select is(pg_temp.heard(), 'order_failed 1', 'customer: it was not delivered');

select pg_temp.order(6);
select pg_temp.act(1, format('select public.cancel_order(%L)', pg_temp.id(6)));
select is(pg_temp.heard(), 'nobody', 'an order that is gone already rings at no store');
select pg_temp.order(7), pg_temp.store_accepts(7), pg_temp.driver(6, 'claim_order', 7);
select is(pg_temp.heard(), 'order_accepted 1', 'an order that somebody took is offered to nobody. the customer still learns that it was accepted');
select pg_temp.assign(7, 5, 6);
select pg_temp.assign(7, 6, 5);
select is(pg_temp.heard(), 'order_given 6, order_gone 5', 'moved away and back: nobody is told that they lost what they have');

select pg_temp.order(12), pg_temp.store_accepts(12);
update public.order_offers set created_at = now() + interval '1 minute' where order_id = pg_temp.id(12);
select is(pg_temp.heard(), 'order_accepted 1', 'an offer that was taken back and made again has a message of its own, and the old one is silent');
select pg_temp.act(2, format($$select public.admin_cancel_order(%L, 'تجربة', 'accepted', null)$$, pg_temp.id(12))), pg_temp.heard();

-- suspended

update public.profiles set status = 'suspended' where id = pg_temp.person(3);
select pg_temp.order(8);
select is(pg_temp.heard(), 'nobody', 'a suspended merchant hears nothing');
update public.profiles set status = 'active' where id = pg_temp.person(3);
select pg_temp.order(9), pg_temp.heard();
update public.profiles set status = 'suspended' where id = pg_temp.person(1);
select pg_temp.store_accepts(9);
select is(pg_temp.heard(), 'order_offer 5 6', 'nor does a suspended customer');
update public.profiles set status = 'active' where id = pg_temp.person(1);
select pg_temp.assign(9, 5);
update public.profiles set status = 'suspended' where id = pg_temp.person(5);
select is(pg_temp.heard(), 'nobody', 'nor a driver who was suspended with an order');
update public.profiles set status = 'active' where id = pg_temp.person(5);
select pg_temp.act(2, format($$select public.admin_cancel_order(%L, 'تجربة', 'driver_assigned', %L)$$, pg_temp.id(9), pg_temp.person(5)));
select pg_temp.driver(6, 'mark_picked_up', 7), pg_temp.driver(6, 'mark_delivered', 7), pg_temp.heard();

-- a prescription

create function pg_temp.rx(n integer) returns void language sql as $$
  select pg_temp.act(1, format('select public.request_prescription(%L, %L, %L, %L)', pg_temp.id(n), pg_temp.person(4), pg_temp.id(1), '{prescription/rx.webp}')) $$;
create function pg_temp.r(n integer) returns public.prescription_requests language sql stable as $$ select r from public.prescription_requests as r where r.request_id = pg_temp.id(n) $$;
-- the clock of a test may stand still between two messages, and then they would be one.
create function pg_temp.say(who integer, n integer, message integer) returns void language sql as $$
  select pg_sleep(0.003);
  select pg_temp.act(who, format('select public.send_prescription_message(%L, %L, %L, null, clock_timestamp())', (pg_temp.r(n)).id, pg_temp.id(message), 'أهلا')) $$;
create function pg_temp.look(who integer, n integer) returns void language sql as $$
  select pg_temp.act(who, format('select public.read_prescription_messages(%L, clock_timestamp())', (pg_temp.r(n)).id)) $$;
create function pg_temp.price(n integer, cents integer) returns void language sql as $$
  select pg_sleep(0.003);
  select pg_temp.act(4, format(
    'select public.quote_prescription(%L, %L, 20, null, %L)', (pg_temp.r(n)).id, jsonb_build_array(jsonb_build_object('name', 'Augmentin', 'pieces', 1, 'price_cents', cents)), (pg_temp.r(n)).quoted_at
  )) $$;

select pg_temp.rx(101);
select is(pg_temp.heard(), 'rx_new 4', 'pharmacy: a new prescription');
select pg_temp.say(1, 101, 201), pg_temp.say(1, 101, 202), pg_temp.say(1, 101, 203);
select is(pg_temp.heard(), 'rx_message 4', 'pharmacy: three messages are one notification');
select pg_temp.say(1, 101, 204);
select is(pg_temp.heard(), 'nobody', 'and there is no other until they have looked');
select pg_temp.look(4, 101);
select pg_temp.say(1, 101, 205);
select is(pg_temp.heard(), 'rx_message 4', 'after that there is');
select pg_temp.say(1, 101, 206), pg_temp.look(4, 101), pg_temp.say(1, 101, 207), pg_temp.look(4, 101);
select is(pg_temp.heard(), 'nobody', 'a message that was read before it was sent is no news');
select pg_temp.say(4, 101, 211), pg_temp.say(4, 101, 212);
select is(pg_temp.heard(), 'rx_reply 1', 'customer: the pharmacy wrote, once');
select pg_temp.price(101, 18500);
select is(pg_temp.heard(), 'rx_quote 1', 'customer: a price is told, whatever else is unread');
select pg_temp.price(101, 15000), pg_temp.price(101, 16000);
select is(pg_temp.heard(), 'rx_quote 1', 'customer: a price that was corrected twice is told once');
select pg_temp.act(1, format(
  'select public.accept_prescription_quote(%L, %L, %L, 17500)', (pg_temp.r(101)).id, (pg_temp.r(101)).quoted_at, pg_temp.id(1)
));
select is(
  pg_temp.heard(), 'order_offer 5 6, rx_accepted 4', 'the pharmacy has to prepare it, and the drivers may take it. the customer did it, and there is no "new order"'
);
select pg_temp.rx(102), pg_temp.heard();
select pg_temp.act(4, format($$select public.reject_prescription(%L, 'مش متوفر')$$, (pg_temp.r(102)).id));
select is(pg_temp.heard(), 'rx_rejected 1', 'customer: the pharmacy could not take it');
select pg_temp.rx(105);
select pg_temp.act(4, format($$select public.reject_prescription(%L, 'مش متوفر')$$, (pg_temp.r(105)).id));
select is(pg_temp.heard(), 'rx_rejected 1', 'pharmacy: a prescription that it has turned down already is not new');
select pg_temp.rx(106), pg_temp.price(106, 18500);
select pg_temp.act(1, format('select public.accept_prescription_quote(%L, %L, %L, 20000)', (pg_temp.r(106)).id, (pg_temp.r(106)).quoted_at, pg_temp.id(1)));
select pg_temp.act(2, format($$select public.admin_cancel_order(%L, 'تجربة', 'accepted', null)$$, (pg_temp.r(106)).id));
select is(pg_temp.heard(), 'order_called_off 4, order_cancelled 1', 'pharmacy: not "prepare it" and "do not prepare it" at the same time');
select pg_temp.rx(103);
select is(
  pg_temp.details('rx_new'), jsonb_build_object('number', (pg_temp.r(103)).number, 'about_id', (pg_temp.r(103)).id), 'pharmacy: the number of a prescription and nothing else'
);

-- a craftsman

create function pg_temp.ask(n integer, who integer default 1, day integer default null, period text default null, trade text default 'plumber') returns void language sql as $$
  select pg_temp.act(who, format(
    'select public.request_service(%L, %s, %L, %L, %L, %L, %L, %L)', pg_temp.id(n), (select t.id from public.trades as t where t.slug = trade), 'حنفية المطبخ بتنقط', '{}', pg_temp.id(who),
    case when day is null then 'now' else 'scheduled' end, private.cairo_day(now()) + day, period
  )) $$;
create function pg_temp.s(n integer) returns public.service_requests language sql stable as $$ select r from public.service_requests as r where r.attempt_id = pg_temp.id(n) $$;
create function pg_temp.craft(who integer, step text, n integer, more text default '') returns void language sql as $$
  select pg_sleep(0.003);
  select pg_temp.act(who, format('select public.%I(%L%s)', step, (pg_temp.s(n)).id, more)) $$;

select pg_temp.ask(301);
select is(
  pg_temp.heard(), 'job_offer 12 13', 'craftsmen: a new request, for those of the trade and the town who are there and whose subscription runs'
);
select pg_temp.craft(12, 'claim_service', 301);
select is(pg_temp.heard(), 'job_accepted 1', 'customer: somebody accepted');
select pg_temp.ask(302, 20);
select is(pg_temp.heard(), 'job_offer 13', 'who is busy now hears of no other request for now');
select pg_temp.ask(303, 20, 2, 'evening');
select is(pg_temp.heard(), 'job_offer 12 13', 'but of one for another day');
select pg_temp.craft(12, 'claim_service', 303), pg_temp.heard();
select pg_temp.ask(304, 1, 2, 'evening');
select is(pg_temp.heard(), 'job_offer 13', 'and not of another one for the same hours');
select pg_temp.craft(12, 'quote_service', 301, $$, 350000, 'تغيير المحبس'$$);
select is(pg_temp.heard(), 'job_price 1', 'customer: a price');
select pg_temp.craft(12, 'quote_service', 301, format($$, 35000, 'تغيير المحبس', %L$$, (pg_temp.s(301)).quoted_at));
select is(pg_temp.heard(), 'job_price 1', 'customer: another price');
select pg_temp.craft(1, 'approve_service_quote', 301, format(', %L', (pg_temp.s(301)).quoted_at));
select is(pg_temp.heard(), 'price_agreed 12', 'craftsman: they may begin');
select pg_temp.craft(12, 'complete_service', 301);
select is(pg_temp.heard(), 'nobody', 'the job is done, and the craftsman still stands there');

select pg_temp.craft(13, 'claim_service', 302), pg_temp.craft(13, 'quote_service', 302, $$, 20000, 'تغيير الجلدة'$$);
select is(pg_temp.heard(), 'job_price 20', 'accepted and priced before anything was sent: the price says both');
select pg_temp.craft(20, 'decline_service_quote', 302, format(', %L', (pg_temp.s(302)).quoted_at));
select is(pg_temp.heard(), 'price_declined 13', 'craftsman: the customer does not want it');

select pg_temp.craft(20, 'cancel_service', 303);
select is(pg_temp.heard(), 'job_gone 12', 'craftsman: the customer called it off, so nobody goes there');
select pg_temp.craft(2, 'assign_service', 304, format(', %L', pg_temp.person(16)));
select is(pg_temp.heard(), 'job_accepted 1, job_given 16', 'craftsman: a request that Laffa gives them, also while they are off');
select pg_temp.craft(2, 'assign_service', 304, format(', %L, %L', pg_temp.person(13), pg_temp.person(16)));
select is(pg_temp.heard(), 'job_accepted 1, job_given 13, job_gone 16', 'moved: it is offered to nobody else, and the customer does not hear that we search again');
select pg_temp.craft(2, 'release_service', 304, format(', %L', pg_temp.person(13)));
select is(pg_temp.heard(), 'job_again 1, job_gone 13, job_offer 12', 'given back: the customer waits for nobody, and the others may take it');
select pg_temp.craft(12, 'claim_service', 304), pg_temp.heard();
select pg_temp.craft(2, 'admin_cancel_service', 304, format($$, 'العميل مبيردش', 'accepted', %L$$, pg_temp.person(12)));
select is(pg_temp.heard(), 'job_cancelled 1, job_gone 12', 'Laffa calls it off: both hear');
select pg_temp.ask(305, 1, 3, 'morning');
select is(
  pg_temp.details('job_offer'),
  jsonb_build_object(
    'trade_ar', (select name_ar from public.trades where slug = 'plumber'), 'trade_en', (select name_en from public.trades where slug = 'plumber'),
    'zone_ar', 'الحمراء', 'zone_en', 'test-zone', 'timing', 'scheduled', 'on', private.cairo_day(now()) + 3, 'period', 'morning', 'about_id', (pg_temp.s(305)).id
  ),
  'craftsman: what, where and when. not the words of the customer'
);
select pg_temp.craft(1, 'cancel_service', 305);
select is(pg_temp.heard(), 'nobody', 'a request that is gone is offered to nobody');

update public.profiles set status = 'suspended' where id = pg_temp.person(13);
select pg_temp.ask(306, 20, 4, 'morning');
select is(pg_temp.heard(), 'job_offer 12', 'a suspended craftsman is offered nothing');
update public.profiles set status = 'active', deleted_at = now() where id = pg_temp.person(13);
select pg_temp.ask(307, 20, 4, 'morning');
select is(pg_temp.heard(), 'job_offer 12', 'nor is a deleted one');
update public.profiles set deleted_at = null where id = pg_temp.person(13);
select pg_temp.craft(20, 'cancel_service', 306), pg_temp.craft(20, 'cancel_service', 307);
select pg_temp.ask(308, 20, 4, 'morning');
update public.service_request_offers set expires_at = now() - interval '1 second' where request_id = (pg_temp.s(308)).id;
select is(pg_temp.heard(), 'nobody', 'nor is anybody offered a request whose time has passed');
select pg_temp.craft(20, 'cancel_service', 308);
select pg_temp.ask(309, 20, 5, 'morning');
update public.service_request_offers set created_at = now() + interval '1 minute' where request_id = (pg_temp.s(309)).id;
select is(pg_temp.heard(), 'nobody', 'nor one that was taken back and offered again by an old message');
select pg_temp.craft(12, 'claim_service', 309), pg_temp.craft(12, 'quote_service', 309, $$, 20000, 'تغيير الجلدة'$$);
select pg_temp.craft(12, 'quote_service', 309, format($$, 30000, 'تغيير الجلدة', %L$$, (pg_temp.s(309)).quoted_at));
select is((select count(*)::integer from public.take_push_messages() where kind = 'job_price'), 1, 'customer: of two prices only the last one is told');
select pg_temp.craft(20, 'approve_service_quote', 309, format(', %L', (pg_temp.s(309)).quoted_at)), pg_temp.craft(12, 'complete_service', 309);
select is(pg_temp.heard(), 'nobody', 'craftsman: "you can start" is no news once it is done');

-- money and answers

insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at)
select format('topup_receipt/%s.webp', n), 'topup_receipt', pg_temp.person(n), 'image/webp', 1, now() from unnest(array[3, 5, 12]) as n;
create function pg_temp.topup(who integer) returns uuid language sql stable as $$ select t.id from public.topup_requests as t where t.profile_id = pg_temp.person(who) $$;
select pg_temp.act(n, format('select public.request_topup(20000, %L, %L)', 'instapay', format('topup_receipt/%s.webp', n))) from unnest(array[3, 5, 12]) as n;
select is(pg_temp.heard(), 'nobody', 'money that was sent shows in the dashboard of the admins, and no notification');
select pg_temp.act(2, format('select public.review_topup(%L, %L, %L)', pg_temp.topup(n), n <> 12, case when n = 12 then 'الصورة مش واضحة' end)) from unnest(array[3, 5, 12]) as n;
select is(pg_temp.heard(), 'topup_approved 3 5, topup_rejected 12', 'partners: what came of their money');
select pg_temp.act(2, format('select public.review_topup(%L, true)', pg_temp.topup(5)));
select is(pg_temp.heard(), 'nobody', 'an answer that got lost and was sent again is told once');

select pg_temp.act(1, format($$select public.open_complaint(%L, 'missing_item', 'الليمون مجاش', '{}')$$, pg_temp.id(1)));
insert into public.complaints (reporter_id, order_id, kind, description) values (pg_temp.person(5), pg_temp.id(5), 'refund_refused', 'المحل مرجّعش الفلوس');
insert into public.complaints (reporter_id, service_request_id, kind, description) values (pg_temp.person(12), (pg_temp.s(301)).id, 'not_paid', 'العميل مدفعش');
select is(pg_temp.heard(), 'nobody', 'nor does a complaint notify the admins');
select pg_temp.act(2, format($$select public.resolve_complaint(%L, false, 'راجعنا الطلب')$$, c.id)) from public.complaints as c;
select results_eq(
  $$select substring(endpoint from '[0-9]+$')::integer, kind collate "default", subject_id collate "default", details from public.take_push_messages() order by 1$$,
  $$values
    (1, 'complaint_answered'::text, pg_temp.id(1)::text, jsonb_build_object('number', (select number from public.orders where id = pg_temp.id(1)), 'about', 'order')),
    (5, 'complaint_answered', pg_temp.id(5)::text, jsonb_build_object('number', (select number from public.orders where id = pg_temp.id(5)), 'about', 'order')),
    (12, 'complaint_answered', (pg_temp.s(301)).id::text, jsonb_build_object('number', (pg_temp.s(301)).number, 'about', 'service'))$$,
  'whoever complained hears that there is an answer, and which order to open. not the answer'
);

insert into public.reward_rules (kind, orders_count, reward_cents, min_order_cents) values ('lifetime_orders', 1, 10000, 0);
select pg_temp.order(10), pg_temp.store_accepts(10), pg_temp.driver(6, 'claim_order', 10), pg_temp.driver(6, 'mark_picked_up', 10), pg_temp.heard();
select pg_temp.driver(6, 'mark_delivered', 10);
select results_eq(
  $$select kind collate "default", substring(endpoint from '[0-9]+$')::integer, (details ->> 'price_cents')::integer from public.take_push_messages() order by 1$$,
  $$values ('order_delivered'::text, 1, null::integer), ('reward', 1, 10000)$$, 'customer: a reward and how much it is, with the order that brought it'
);

-- a subscription stops in the night, and nobody wants to hear it then

update public.craftsman_subscriptions set status = 'expired' where craftsman_id in (pg_temp.person(13), pg_temp.person(14));
select results_eq(
  $$select distinct send_after from private.push_messages where kind = 'subscription_stopped'$$,
  $$select greatest(now(), (private.cairo_day(now()) + time '10:00') at time zone 'Africa/Cairo')$$, 'craftsman: not before ten in the morning'
);
update private.push_messages set send_after = now() where kind = 'subscription_stopped';
update public.craftsman_subscriptions set status = 'active' where craftsman_id = pg_temp.person(14);
select is(pg_temp.heard(), 'subscription_stopped 13', 'and not if it runs again by then');

-- how long a notification is worth sending

select results_eq(
  $$select kind::text, max(expires_at - send_after) from private.push_messages
    where kind in ('order_offer', 'order_new', 'job_offer', 'order_given', 'rx_message', 'order_on_way', 'job_price', 'reward', 'complaint_answered') group by kind order by 1$$,
  $$values ('complaint_answered'::text, interval '3 days'), ('job_offer', '30 minutes'), ('job_price', '4 hours'), ('order_given', '2 hours'), ('order_new', '30 minutes'),
    ('order_offer', '10 minutes'), ('order_on_way', '4 hours'), ('reward', '3 days'), ('rx_message', '2 hours')$$,
  'a phone that was off for a day does not ring for an order that was taken long ago'
);
select pg_temp.rx(104), pg_temp.price(104, 18500);
select is(
  (select m.expires_at from private.push_messages as m where m.kind = 'rx_quote' order by m.id desc limit 1), (pg_temp.r(104)).expires_at, 'nor for a price that is over'
);

-- whatever breaks, the work goes on: first the line of messages, and then whatever writes into it

create function pg_temp.whole_day(n integer) returns text language plpgsql as $$
begin
  perform pg_temp.order(n), pg_temp.store_accepts(n), pg_temp.driver(6, 'claim_order', n), pg_temp.driver(6, 'mark_picked_up', n), pg_temp.driver(6, 'mark_delivered', n);
  perform pg_temp.rx(n + 100), pg_temp.say(1, n + 100, n + 200), pg_temp.price(n + 100, 18500);
  perform pg_temp.ask(n + 300, 20, n - 498, 'morning');
  perform pg_temp.craft(12, 'claim_service', n + 300), pg_temp.craft(12, 'quote_service', n + 300, $q$, 20000, 'تغيير الجلدة'$q$);
  return concat_ws(' ', (select o.status from public.orders as o where o.id = pg_temp.id(n)), (pg_temp.r(n + 100)).status, (pg_temp.s(n + 300)).status);
end;
$$;
update public.prescription_requests set status = 'expired', closed_at = now() where status in ('pending', 'quoted');
alter table private.push_messages add constraint broken check (false) not valid;
select is(pg_temp.whole_day(501), 'delivered quoted quoted', 'without a line for the messages, orders, prescriptions and requests go on');
alter table private.push_messages drop constraint broken;
create or replace function private.tell(
  p_kind private.push_kind, p_profile_id uuid, p_subject_id text, p_key text, p_valid interval, p_except_id uuid default null, p_send_after timestamptz default now()
) returns void language plpgsql as $$ begin raise exception 'broken'; end $$;
select is(pg_temp.whole_day(502), 'delivered quoted quoted', 'and so they do if nothing can be written at all');
alter table public.prescription_requests rename to somewhere_else;
select pg_temp.order(503), pg_temp.store_accepts(503);
select is((select status::text from public.orders where id = pg_temp.id(503)), 'accepted', 'and if a trigger cannot even look up what it needs');

select * from finish();
rollback;
