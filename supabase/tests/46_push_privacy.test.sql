-- a notification stands on a locked screen. everything that must never stand there has the word SECRET in it here,
-- and every event of every role happens once.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- 1 is a customer, 2 an admin, 3 owns a restaurant, 4 a pharmacy, 5 and 6 are drivers, 7 and 8 plumbers. 9 and 10 applied as drivers.
create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.id(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
insert into auth.users (id, phone) select pg_temp.person(n), (201555555550 + n)::text from generate_series(1, 10) as n;
update public.profiles as p
set full_name = 'SECRET name ' || t.n, locale = 'ar', status = case when t.n > 8 then 'pending' else 'active' end::public.account_status,
  role = case when t.n = 1 then 'customer' when t.n = 2 then 'admin' when t.n in (3, 4) then 'merchant' when t.n in (7, 8) then 'craftsman' else 'driver' end::public.app_role
from generate_series(1, 10) as t (n) where p.id = pg_temp.person(t.n);
insert into auth.sessions (id, user_id) select pg_temp.person(n), pg_temp.person(n) from generate_series(1, 10) as n;
insert into private.push_devices (profile_id, session_id, endpoint, p256dh, auth)
select pg_temp.person(n), pg_temp.person(n), 'https://fcm.googleapis.com/' || n, 'key', 'auth' from generate_series(1, 10) as n;

update public.centers set max_order_cents = 100000 where slug = 'el-qusiya';
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents) select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select pg_temp.person(t.n), pg_temp.person(t.n), s.id, z.center_id, z.id, t.name, '01512345678', 'SECRET address of a store'
from (values (3, 'restaurants', 'مشويات التجربة'), (4, 'pharmacies', 'PHARMACY')) as t (n, section, name)
join public.sections as s on s.slug = t.section cross join public.zones as z where z.name_en = 'test-zone';
insert into public.store_hours (store_id, weekday, opens_at, closes_at) select pg_temp.person(4), d, '00:00', '00:00' from generate_series(0, 6) as d;
insert into public.store_categories (id, store_id, name) values (pg_temp.id(900), pg_temp.person(4), 'SECRET category');
insert into public.products (store_id, category_id, name, sale_unit, price_cents) values (pg_temp.person(4), pg_temp.id(900), 'SECRET product', 'piece', 4800);
insert into public.drivers (profile_id, center_id, is_available, free_until)
select pg_temp.person(n), c.id, true, now() + interval '1 year' from unnest(array[5, 6, 9, 10]) as n, public.centers as c where c.slug = 'el-qusiya';
insert into public.craftsmen (profile_id, center_id, is_available) select pg_temp.person(n), c.id, true from generate_series(7, 8) as n, public.centers as c where c.slug = 'el-qusiya';
insert into public.craftsman_trades (craftsman_id, trade_id) select pg_temp.person(n), t.id from generate_series(7, 8) as n, public.trades as t where t.slug = 'plumber';
insert into public.craftsman_subscriptions (craftsman_id, ends_at) select pg_temp.person(n), now() + interval '20 days' from generate_series(7, 8) as n;
insert into public.partner_applications (profile_id, submitted_at) select pg_temp.person(n), now() from generate_series(9, 10) as n;
insert into public.customer_addresses (id, customer_id, label, zone_id, street, landmark, floor, phone)
select pg_temp.id(1), pg_temp.person(1), 'SECRET label', z.id, 'SECRET street', 'SECRET landmark', 'SECRET floor', '+201555555551' from public.zones as z where z.name_en = 'test-zone';
insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at)
values ('prescription/SECRET.webp', 'prescription', pg_temp.person(1), 'image/webp', 1, now()), ('topup_receipt/SECRET5.webp', 'topup_receipt', pg_temp.person(5), 'image/webp', 1, now()),
  ('topup_receipt/SECRET7.webp', 'topup_receipt', pg_temp.person(7), 'image/webp', 1, now());
insert into public.reward_rules (kind, orders_count, reward_cents, min_order_cents) values ('lifetime_orders', 1, 10000, 0);

create function pg_temp.act(who integer, call text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.person(who), 'role', 'authenticated', 'session_id', pg_temp.person(who))::text, true);
  perform set_config('role', 'authenticated', true);
  execute call;
  perform set_config('role', 'postgres', true);
end;
$$;
create temp table heard (role text, kind text, said text, keys text[]);
-- what would be sent now.
create function pg_temp.listen() returns void language sql as $$
  insert into heard
  select t.role::text, t.kind, to_jsonb(t)::text, array(select jsonb_object_keys(t.details)) from public.take_push_messages() as t $$;
create function pg_temp.order(n integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.person(1), 'role', 'authenticated')::text, true);
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address, zone_name_ar, zone_name_en,
    is_returnable, items_original_cents, items_total_cents, delivery_fee_cents, note
  )
  select pg_temp.id(n), pg_temp.person(1), s.id, s.center_id, s.zone_id, 'SECRET name 1', s.name, s.phone, s.address, 'الحمراء', 'El Hamra', false, 25200, 25200, 1500, 'SECRET note'
  from public.stores as s where s.id = pg_temp.person(3);
  insert into public.order_payments (order_id, gross_cents, cash_due_cents) values (pg_temp.id(n), 26700, 26700);
  insert into public.order_contacts (order_id, phone, address_label, street, landmark) values (pg_temp.id(n), '+201555555551', 'SECRET label', 'SECRET street', 'SECRET landmark');
  insert into public.order_items (order_id, name, sale_unit, pieces, unit_original_cents, unit_price_cents, line_total_cents) values (pg_temp.id(n), 'SECRET item', 'piece', 1, 25200, 25200, 25200);
end;
$$;
create function pg_temp.r(n integer) returns public.prescription_requests language sql stable as $$ select r from public.prescription_requests as r where r.request_id = pg_temp.id(n) $$;
create function pg_temp.s(n integer) returns public.service_requests language sql stable as $$ select r from public.service_requests as r where r.attempt_id = pg_temp.id(n) $$;

-- orders: to the door, turned down, not received, and called off while a driver is on the way

select pg_temp.order(1), pg_temp.listen();
select pg_temp.act(3, format('select public.accept_order(%L, 20)', pg_temp.id(1))), pg_temp.listen();
select pg_temp.act(2, format('select public.assign_order(%L, %L)', pg_temp.id(1), pg_temp.person(5))), pg_temp.listen();
select pg_temp.act(2, format('select public.assign_order(%L, %L, %L)', pg_temp.id(1), pg_temp.person(6), pg_temp.person(5))), pg_temp.listen();
select pg_temp.act(6, format('select public.mark_picked_up(%L)', pg_temp.id(1))), pg_temp.listen();
select pg_temp.act(6, format('select public.mark_delivered(%L)', pg_temp.id(1))), pg_temp.listen();
select pg_temp.order(2);
select pg_temp.act(3, format($$select public.reject_order(%L, 'SECRET reason of a store')$$, pg_temp.id(2))), pg_temp.listen();
select pg_temp.order(3);
select pg_temp.act(3, format('select public.accept_order(%L, 20)', pg_temp.id(3))), pg_temp.act(5, format('select public.claim_order(%L)', pg_temp.id(3)));
select pg_temp.act(5, format('select public.mark_picked_up(%L)', pg_temp.id(3))), pg_temp.act(5, format($$select public.mark_failed(%L, 'refused')$$, pg_temp.id(3))), pg_temp.listen();
select pg_temp.order(4);
select pg_temp.act(3, format('select public.accept_order(%L, 20)', pg_temp.id(4))), pg_temp.act(5, format('select public.claim_order(%L)', pg_temp.id(4)));
select pg_temp.act(2, format($$select public.admin_cancel_order(%L, 'SECRET reason of Laffa', 'driver_assigned', %L)$$, pg_temp.id(4), pg_temp.person(5))), pg_temp.listen();

-- a prescription: written about, priced and accepted. and one that is turned down

create function pg_temp.say(who integer, message integer) returns void language sql as $$
  select pg_temp.act(who, format($q$select public.send_prescription_message(%L, %L, 'SECRET message', null, clock_timestamp())$q$, (pg_temp.r(101)).id, pg_temp.id(message))) $$;
select pg_temp.act(1, format($$select public.request_prescription(%L, %L, %L, '{prescription/SECRET.webp}', 'SECRET note')$$, pg_temp.id(n), pg_temp.person(4), pg_temp.id(1))) from generate_series(101, 102) as n;
select pg_temp.listen(), pg_temp.say(1, 201), pg_temp.listen(), pg_temp.say(4, 202), pg_temp.listen();
select pg_temp.act(4, format(
  $$select public.quote_prescription(%L, '[{"name": "SECRET medicine", "pieces": 1, "price_cents": 18500}]', 20, 'SECRET note of a pharmacist')$$, (pg_temp.r(101)).id
)), pg_temp.listen();
select pg_temp.act(1, format('select public.accept_prescription_quote(%L, %L, %L, 20000)', (pg_temp.r(101)).id, (pg_temp.r(101)).quoted_at, pg_temp.id(1))), pg_temp.listen();
select pg_temp.act(4, format($$select public.reject_prescription(%L, 'SECRET reason of a pharmacy')$$, (pg_temp.r(102)).id)), pg_temp.listen();

-- requests for a craftsman: done, declined, and given back and called off

create function pg_temp.craft(who integer, step text, n integer, more text default '') returns void language sql as $$
  select pg_temp.act(who, format('select public.%I(%L%s)', step, (pg_temp.s(n)).id, more)) $$;
select pg_temp.act(1, format(
  $$select public.request_service(%L, %s, 'SECRET problem', '{}', %L, 'scheduled', %L, 'evening')$$, pg_temp.id(n), t.id, pg_temp.id(1), private.cairo_day(now()) + n - 299
)) from generate_series(301, 303) as n, public.trades as t where t.slug = 'plumber';
select pg_temp.listen();
select pg_temp.craft(2, 'assign_service', n, format(', %L', pg_temp.person(7))) from generate_series(301, 303) as n;
select pg_temp.listen();
select pg_temp.craft(7, 'quote_service', n, $$, 35000, 'SECRET work'$$) from generate_series(301, 302) as n;
select pg_temp.listen();
select pg_temp.craft(1, 'approve_service_quote', 301, format(', %L', (pg_temp.s(301)).quoted_at)), pg_temp.craft(1, 'decline_service_quote', 302, format(', %L', (pg_temp.s(302)).quoted_at));
select pg_temp.listen(), pg_temp.craft(7, 'complete_service', 301);
select pg_temp.craft(2, 'release_service', 303, format(', %L', pg_temp.person(7))), pg_temp.listen();
select pg_temp.craft(8, 'claim_service', 303);
select pg_temp.craft(2, 'admin_cancel_service', 303, format($$, 'SECRET reason of Laffa', 'accepted', %L$$, pg_temp.person(8))), pg_temp.listen();

-- money, complaints, applications and a subscription

select pg_temp.act(n, format('select public.request_topup(20000, %L, %L)', 'instapay', format('topup_receipt/SECRET%s.webp', n))) from unnest(array[5, 7]) as n;
select pg_temp.act(2, format('select public.review_topup(%L, %L, %L)', t.id, t.profile_id = pg_temp.person(5), case when t.profile_id <> pg_temp.person(5) then 'SECRET reason' end))
from public.topup_requests as t;
insert into public.complaints (reporter_id, order_id, kind, description)
values (pg_temp.person(1), pg_temp.id(1), 'missing_item', 'SECRET complaint'), (pg_temp.person(5), pg_temp.id(3), 'refund_refused', 'SECRET complaint');
insert into public.complaints (reporter_id, service_request_id, kind, description) values (pg_temp.person(7), (pg_temp.s(301)).id, 'not_paid', 'SECRET complaint');
select pg_temp.act(2, format($$select public.resolve_complaint(%L, false, 'SECRET answer')$$, c.id)) from public.complaints as c;
select pg_temp.act(2, format('select public.review_partner(%L, now(), %L, %L)', pg_temp.person(n), n = 9, case when n = 10 then 'SECRET reason' end)) from generate_series(9, 10) as n;
update public.craftsman_subscriptions set status = 'expired' where craftsman_id = pg_temp.person(8);
update private.push_messages set send_after = now() where kind = 'subscription_stopped';
select pg_temp.listen();

-- nothing was forgotten, and nothing came out

select is(
  (select string_agg(k::text, ' ' order by k) from unnest(enum_range(null::private.push_kind)) as k where k::text not in (select kind from heard)),
  'subscription_ending subscription_short stuck_answer stuck_driver stuck_craftsman stuck_time', 'every event happened but those that only time brings'
);
select is(
  (select string_agg(h.kind || ': ' || h.said, E'\n') from heard as h where h.role = r.role and (h.said like '%SECRET%' or h.said ~ '(20)?1[05][0-9]{8}')),
  null, r.role || ': no name, phone, address, medicine, or word that somebody wrote'
) from unnest(array['customer', 'merchant', 'driver', 'craftsman']) as r (role);
select cmp_ok((select count(*) from heard as h where h.role = r.role), '>', 2::bigint, r.role || ' heard something at all')
from unnest(array['customer', 'merchant', 'driver', 'craftsman']) as r (role);
select is((select count(*) from heard where role = 'customer' and said like '%PHARMACY%'), 0::bigint, 'customer: not which pharmacy it is');
select is(
  (select string_agg(distinct k, ' ' order by k) from heard, unnest(heard.keys) as k),
  'about count number on period price_cents store store_en timing trade_ar trade_en zone_ar zone_en', 'these are all the values that a text may use'
);
select is((select count(*) from heard where kind = 'order_offer' and 'number' = any (keys)), 0::bigint, 'driver: an offer has no number, because the order is not theirs');
select is((select count(*) from private.push_messages as m where to_jsonb(m)::text like '%SECRET%'), 0::bigint, 'nor does any of it wait in the line');

-- the bell keeps the same for a month

select is(
  (select string_agg(v.kind || ': ' || v.details, E'\n') from public.notifications as v where to_jsonb(v)::text like '%SECRET%' or v.details::text ~ '(20)?1[05][0-9]{8}'),
  null, 'nor does any of it stand under the bell'
);
select is(
  (select count(*) from public.notifications where profile_id = pg_temp.person(1) and details::text like '%PHARMACY%'), 0::bigint, 'customer: nor which pharmacy it is'
);
select is(
  (select string_agg(distinct h.kind, ' ' order by h.kind) from heard as h where h.kind not in (select kind from public.notifications)),
  'account_rejected job_offer order_offer', 'and everything else that was heard is there'
);

select * from finish();
rollback;
