-- what a coupon and the balance of a customer take off an order. 29_place_order has the order itself, and 33_wallets how it is settled.
begin;
create extension if not exists pgtap with schema extensions;
-- tells how a row is locked. one session cannot race with itself, so the tests look for the lock that makes another one wait.
create extension if not exists pgrowlocks with schema extensions;
select plan(113);

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.product(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-b000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.address(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-f000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.request(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.store() returns uuid language sql immutable as $$ select '00000000-0000-4000-9000-000000000003'::uuid $$;

-- 1, 2, 6, 7 and 8 are customers, 3 owns the store, 4 is a driver whose free period is over, 5 an admin.
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 8) as n;
update public.profiles as p
set full_name = 'Person', role = t.role::public.app_role, status = 'active'
from (values
  (1, 'customer'), (2, 'customer'), (3, 'merchant'), (4, 'driver'), (5, 'admin'), (6, 'customer'), (7, 'customer'), (8, 'customer')
) as t (n, role)
where p.id = pg_temp.person(t.n);
update public.centers set max_order_cents = 100000 where slug = 'el-qusiya';
update public.platform_settings set driver_fee_cents = 300, default_commission_bps = 1000;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, delivery_minutes, is_active)
select id, 'الحمراء', 'test-zone', 1500, 20, true from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select pg_temp.store(), pg_temp.person(3), s.id, z.center_id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
from public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.store_hours (store_id, weekday, opens_at, closes_at) select pg_temp.store(), d, '00:00', '00:00' from generate_series(0, 6) as d;
insert into public.drivers (profile_id, center_id, is_available, free_until)
select pg_temp.person(4), id, true, now() - interval '1 day' from public.centers where slug = 'el-qusiya';
insert into public.store_categories (id, store_id, name) values ('00000000-0000-4000-a000-000000000001', pg_temp.store(), 'مشويات');
-- 1 is the usual cart: 200 pounds, and 15 for the delivery. 4 gets 20 pounds off from the store.
insert into public.products (id, store_id, category_id, name, sale_unit, price_cents)
select pg_temp.product(t.n), pg_temp.store(), '00000000-0000-4000-a000-000000000001', 'صنف', 'piece', t.cents
from (values (1, 20000), (2, 20150), (3, 4000), (4, 25000), (5, 1000)) as t (n, cents);
insert into public.offers (store_id, target, discount_type, amount_cents, min_order_cents, starts_at, ends_at)
values (pg_temp.store(), 'order', 'amount', 2000, 22000, now() - interval '1 day', now() + interval '1 day');
insert into public.customer_addresses (id, customer_id, label, zone_id, street, phone)
select pg_temp.address(n), pg_temp.person(n), 'البيت', z.id, 'شارع الجيش بيت 14', '+201012345678'
from unnest(array[1, 2, 6, 7, 8]) as n, public.zones as z where z.name_en = 'test-zone';

insert into public.coupons (code, discount_type, percent, amount_cents, max_discount_cents, min_order_cents, starts_at, ends_at, max_uses,
  max_uses_per_customer, first_order_only, center_id, section_id, is_active)
select t.code, case when t.percent is null then 'amount' else 'percent' end::public.discount_type, t.percent, t.cents, t.cap, t.least,
  now() + t.starts, now() + t.ends, t.uses, t.each, t.first, c.id, s.id, t.is_on
from (values
  ('PCT20', 20, null, 4000, 0, interval '-2 days', null::interval, null, 1, false, null, null, true),
  ('OPEN20', 20, null, null, 0, '-2 days', null, null, 100, false, null, null, true),
  ('ONE', 1, null, null, 0, '-2 days', null, null, 1, false, null, null, true),
  ('WHOLE', 100, null, null, 0, '-2 days', null, null, 100, false, null, null, true),
  ('FIVE', null, 5000, null, 0, '-2 days', null, null, 100, false, null, null, true),
  ('MANY', null, 4000, null, 0, '-2 days', '1 day', null, 100, false, 'el-qusiya', 'restaurants', true),
  ('LATER', null, 4000, null, 0, '1 minute', null, null, 100, false, null, null, true),
  ('SWITCHEDOFF', null, 4000, null, 0, '-2 days', null, null, 100, false, null, null, false),
  ('ENDED', null, 4000, null, 0, '-2 days', '0 seconds', null, 100, false, null, null, true),
  ('LAST', null, 4000, null, 0, '-2 days', null, 1, 100, false, null, null, true),
  ('OTHERTOWN', null, 4000, null, 0, '-2 days', null, null, 100, false, 'manfalut', null, true),
  ('OTHERSECTION', null, 4000, null, 0, '-2 days', null, null, 100, false, null, 'supermarket', true),
  ('FIRST', null, 1000, null, 0, '-2 days', null, null, 100, true, null, null, true),
  ('MIN250', null, 1000, null, 25000, '-2 days', null, null, 100, false, null, null, true),
  ('MIN200', null, 1000, null, 20000, '-2 days', null, null, 100, false, null, null, true)
) as t (code, percent, cents, cap, least, starts, ends, uses, each, first, center, section, is_on)
left join public.centers as c on c.slug = t.center
left join public.sections as s on s.slug = t.section;

create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(n)), true) $$;
create function pg_temp.cart(product integer) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('product_id', pg_temp.product(product), 'option_ids', '[]'::jsonb, 'pieces', 1)) $$;
create function pg_temp.quote(who integer, code text default null, wallet boolean default false, product integer default 1)
returns jsonb language plpgsql as $$
begin
  perform pg_temp.sign_in(who);
  return public.quote_order(pg_temp.store(), pg_temp.cart(product), (select z.id from public.zones as z where z.name_en = 'test-zone'), code, wallet);
end;
$$;
-- the problem of a coupon, or "ok", and what it takes off.
create function pg_temp.coupon(code text, who integer default 1, product integer default 1) returns text language sql as $$
  select coalesce(q -> 'coupon' ->> 'problem', 'ok') || ' ' || (q -> 'coupon' ->> 'discount_cents')
  from pg_temp.quote(who, code, false, product) as q $$;
-- the balance, what it pays, and what is left for the driver to collect.
create function pg_temp.pays(who integer, code text default null, wallet boolean default true) returns text language sql as $$
  select format('%s: %s of %s, cash %s', q ->> 'wallet_balance_cents', q ->> 'wallet_cents', q ->> 'total_cents', q ->> 'cash_due_cents')
  from pg_temp.quote(who, code, wallet) as q $$;
-- `total` is the cash that the customer saw, and `wallet` what comes out of their balance.
create function pg_temp.send(who integer, request integer, total integer, code text default null, wallet integer default 0, product integer default 1)
returns uuid language plpgsql as $$
begin
  perform pg_temp.sign_in(who);
  return public.place_order(
    p_request_id => pg_temp.request(request), p_store_id => pg_temp.store(), p_items => pg_temp.cart(product), p_address_id => pg_temp.address(who),
    p_note => null, p_total_cents => total, p_coupon_code => code, p_wallet_cents => wallet
  );
end;
$$;
-- the app asks for the price before it sends an order.
create function pg_temp.place(who integer, request integer, total integer, code text default null, wallet integer default 0, product integer default 1)
returns uuid language plpgsql as $$
begin
  perform pg_temp.quote(who, code, wallet > 0, product);
  return pg_temp.send(who, request, total, code, wallet, product);
end;
$$;
create function pg_temp.order_of(request integer) returns uuid language sql stable as $$
  select id from public.orders where request_id = pg_temp.request(request) $$;
-- what placing answers when something changed after the customer saw the price: "placed", or the code of the refusal. both are undone.
create function pg_temp.answer(
  who integer, total integer, code text default null, wallet integer default 0, change text default 'select 1'
) returns text language plpgsql as $$
begin
  perform pg_temp.quote(who, code, wallet > 0);
  execute change;
  perform pg_temp.send(who, 99, total, code, wallet);
  raise exception 'placed';
exception when others then
  return sqlerrm;
end;
$$;
create function pg_temp.cancel(who integer, request integer) returns void language plpgsql as $$
begin
  perform pg_temp.sign_in(who);
  perform public.cancel_order(pg_temp.order_of(request));
end;
$$;
create function pg_temp.pick_up(request integer) returns void language plpgsql as $$
begin
  update public.orders set status = 'accepted', prep_minutes = 20, accepted_at = now() where id = pg_temp.order_of(request);
  update public.orders
  set status = 'driver_assigned', driver_id = pg_temp.person(4), driver_name = 'Driver', driver_phone = '+201000000004'
  where id = pg_temp.order_of(request);
  update public.orders set status = 'picked_up' where id = pg_temp.order_of(request);
end;
$$;
create function pg_temp.fail(request integer) returns void language plpgsql as $$
begin
  perform pg_temp.pick_up(request);
  perform pg_temp.sign_in(4);
  perform public.mark_failed(pg_temp.order_of(request), 'refused');
end;
$$;
create function pg_temp.put_in(who integer, cents integer) returns void language sql as $$
  insert into public.wallet_entries (profile_id, type, amount_cents, reason, created_by)
  values (pg_temp.person(who), 'adjustment', cents, 'test', pg_temp.person(5)) $$;
create function pg_temp.balance(who integer) returns bigint language sql stable as $$ select private.wallet_balance(pg_temp.person(who)) $$;
create function pg_temp.entries(request integer) returns text language sql stable as $$
  select coalesce(string_agg(format('%s %s %s', right(e.profile_id::text, 1), e.type, e.amount_cents), ', ' order by e.id), 'nothing')
  from public.wallet_entries as e where e.order_id = pg_temp.order_of(request) $$;
create function pg_temp.is_coupon_locked(wanted text) returns boolean language sql as $$
  select coalesce(bool_or('For Update' = any (l.modes)), false)
  from extensions.pgrowlocks('public.coupons') as l join public.coupons as c on c.ctid = l.locked_row where c.code = wanted $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- how much a coupon takes off

select is(pg_temp.coupon('PCT20'), 'ok 4000', 'a fifth of 200 pounds');
select is(pg_temp.coupon('PCT20', product => 4), 'ok 4000', 'and never more than its limit');
select is(pg_temp.coupon('OPEN20', product => 2), 'ok 4025', 'a percent is rounded to a quarter of a pound');
select is(pg_temp.coupon('FIVE', product => 3), 'ok 4000', 'an amount is never more than the items cost');
select is(pg_temp.coupon('WHOLE', product => 2), 'ok 20150', 'neither is a percent, and the delivery is still paid');
select is(pg_temp.coupon('OPEN20', product => 4), 'ok 4600', 'it is a percent of what is left after the offer of the store');
select is(pg_temp.coupon('  many '), 'ok 4000', 'small letters and spaces are the same code');
select is(pg_temp.quote(1) -> 'coupon', 'null'::jsonb, 'without a code there is no coupon');
select is(pg_temp.quote(1, '   ') -> 'coupon', 'null'::jsonb, 'and spaces are no code');
select is(
  pg_temp.quote(1, 'many') -> 'coupon',
  '{"code": "MANY", "problem": null, "discount_cents": 4000, "min_order_cents": 0, "missing_cents": 0}'::jsonb,
  'the app reads the code as it is written, and not the id of the coupon'
);
select is(
  (pg_temp.quote(1, 'MANY') ->> 'total_cents') || ' ' || (pg_temp.quote(1, 'MANY') ->> 'cash_due_cents'), '21500 17500',
  'the total of the cart stays as it is, and there is less to pay'
);

-- what the balance pays

select is(pg_temp.pays(1), '0: 0 of 21500, cash 21500', 'an empty wallet pays nothing');
select pg_temp.put_in(1, 3000), pg_temp.put_in(2, 50000), pg_temp.put_in(6, -1000);
select is(pg_temp.pays(1, wallet => false), '3000: 0 of 21500, cash 21500', 'a balance that is not used is only shown');
select is(pg_temp.pays(1), '3000: 3000 of 21500, cash 18500', 'a small balance goes first, and the rest is cash');
select is(pg_temp.pays(1, 'MANY'), '3000: 3000 of 21500, cash 14500', 'it comes after the coupon');
select is(pg_temp.pays(2), '50000: 21500 of 21500, cash 0', 'a big one pays the delivery too');
select is(pg_temp.pays(2, 'MANY'), '50000: 17500 of 21500, cash 0', 'and no more than what is left after the coupon');
select is(pg_temp.pays(6), '-1000: 0 of 21500, cash 21500', 'a debt is not added to an order');

-- every problem of a coupon

select is(pg_temp.coupon('NOTHING'), 'not_found 0', 'a code that does not exist');
select is(pg_temp.coupon('LATER'), 'not_found 0', 'one that did not start says nothing about it');
select is(pg_temp.coupon('SWITCHEDOFF'), 'not_found 0', 'nor does one that is switched off');
select is(pg_temp.coupon('ab'), 'not_found 0', 'something that is no code');
select is(pg_temp.coupon('ENDED'), 'ended 0', 'one that ended this moment');
select is(pg_temp.coupon('OTHERTOWN'), 'place 0', 'one of another town');
select is(pg_temp.coupon('OTHERSECTION'), 'place 0', 'one of another section');
select is(
  pg_temp.quote(1, 'MIN250') -> 'coupon',
  '{"code": "MIN250", "problem": "min", "discount_cents": 0, "min_order_cents": 25000, "missing_cents": 5000}'::jsonb,
  'a cart below the minimum says how much is missing'
);
select is(pg_temp.coupon('MIN200'), 'ok 1000', 'exactly the minimum is enough');
select is(
  pg_temp.quote(1, 'MIN250', product => 4) -> 'coupon' ->> 'missing_cents', '2000', 'the minimum is counted after the offer of the store'
);
select is(pg_temp.quote(1, 'NOTHING') ->> 'cash_due_cents', '21500', 'a coupon with a problem takes nothing off');

-- an order with both

select is(pg_temp.is_coupon_locked('MANY'), false, 'nobody waits yet');
select lives_ok($$select pg_temp.place(1, 1, 14500, 'many', 3000)$$, 'a customer pays with a coupon and the balance');
select is(pg_temp.is_coupon_locked('MANY'), true, 'somebody else who takes the same coupon waits');
select results_eq(
  $$select p.gross_cents, c.code, p.coupon_discount_cents, p.wallet_cents, p.cash_due_cents
    from public.order_payments as p left join public.coupons as c on c.id = p.coupon_id where p.order_id = pg_temp.order_of(1)$$,
  $$values (21500, 'MANY'::text, 4000, 3000, 14500)$$, 'the payment says who pays what'
);
select results_eq(
  'select items_total_cents, offer_discount_cents, delivery_fee_cents from public.orders where id = pg_temp.order_of(1)',
  'values (20000, 0, 1500)', 'the order that the store reads says nothing of it'
);
select is(pg_temp.entries(1), '1 order_payment -3000', 'the balance is taken');
select is(pg_temp.balance(1), 0::bigint, 'and is gone');
select results_eq(
  $$select c.code, r.customer_id, r.released_at is null from public.coupon_redemptions as r join public.coupons as c on c.id = r.coupon_id
    where r.order_id = pg_temp.order_of(1)$$,
  $$values ('MANY'::text, pg_temp.person(1), true)$$, 'and the coupon is used'
);
select is(pg_temp.place(1, 1, 14500, 'many', 3000), pg_temp.order_of(1), 'the same request is the same order');
select is(pg_temp.place(1, 1, 21500), pg_temp.order_of(1), 'also without the coupon');
select is(
  (select count(*) from public.wallet_entries where order_id = pg_temp.order_of(1))
    + (select count(*) from public.coupon_redemptions where order_id = pg_temp.order_of(1)),
  2::bigint, 'and nothing is taken twice'
);
set local role authenticated;
select pg_temp.sign_in(3);
select is(
  (select count(*) from public.order_payments) + (select count(*) from public.coupon_redemptions)
    + (select count(*) from public.wallet_entries) + (select count(*) from public.coupons),
  0::bigint, 'the merchant reads nothing of a coupon or a balance'
);
reset role;
select pg_temp.cancel(1, 1);
select is(pg_temp.balance(1), 3000::bigint, 'an order that is cancelled gives the balance back');

-- somebody whose balance pays for everything

select lives_ok($$select pg_temp.place(2, 2, 0, null, 21500)$$, 'an order without cash');
select results_eq(
  'select gross_cents, coupon_id, wallet_cents, cash_due_cents from public.order_payments where order_id = pg_temp.order_of(2)',
  'values (21500, null::bigint, 21500, 0)', 'the driver collects nothing'
);
select is(pg_temp.balance(2), 28500::bigint, 'and the rest of the balance stays');

-- a price that is not the one they saw

select is(pg_temp.answer(1, 14500, 'MANY', 3000), 'placed', 'the price that they saw');
select is(pg_temp.answer(1, 21500, 'MANY', 3000), 'price_changed', 'the total is what they pay, and not what the cart costs');
select is(
  pg_temp.answer(1, 14500, 'MANY', 3000, 'select pg_temp.put_in(1, -1000)'), 'price_changed', 'a balance that was spent on another device'
);
select is(
  pg_temp.answer(1, 14500, 'MANY', 3000, 'select pg_temp.put_in(1, 1000)'), 'price_changed', 'or that grew'
);
select is(
  pg_temp.answer(1, 17500, 'MANY', 0, $$update public.coupons set is_active = false where code = 'MANY'$$), 'price_changed',
  'a coupon that was switched off'
);
select is(
  pg_temp.answer(1, 17500, 'MANY', 0, $$update public.coupons set amount_cents = 3000 where code = 'MANY'$$), 'price_changed',
  'or that gives less now'
);
-- there is no cash to compare when the balance pays for all of it. customer 2 has 285 pounds.
select is(pg_temp.answer(2, 0, 'MANY', 17500), 'placed', 'an order that the balance pays');
select is(
  pg_temp.answer(2, 0, 'MANY', 17500, format('update public.products set price_cents = 24000 where id = %L', pg_temp.product(1))), 'price_changed',
  'a store that asks for more does not get it from the balance in silence'
);
select is(
  pg_temp.answer(2, 0, 'MANY', 17500, $$update public.coupons set is_active = false where code = 'MANY'$$), 'price_changed',
  'nor does a coupon that ended'
);
select is(pg_temp.answer(2, 17500, 'MANY', 0), 'placed', 'a balance that they did not turn on stays');
select is(pg_temp.answer(2, 0, 'MANY', null), 'price_changed', 'and nobody pays an amount that is not said');
select is(pg_temp.answer(1, 21500, 'NOTHING'), 'placed', 'a wrong code does not stop an order at its full price');
select is(pg_temp.answer(1, 17500, 'NOTHING'), 'price_changed', 'and is never a discount');
select is((select count(*) from public.orders where request_id = pg_temp.request(99)), 0::bigint, 'no trace of any of them');

-- a discount of nothing

select is(pg_temp.coupon('ONE', product => 5), 'ok 0', 'a hundredth of ten pounds is less than a quarter');
select pg_temp.place(6, 20, 2500, 'ONE', product => 5);
select results_eq(
  'select coupon_id, coupon_discount_cents, cash_due_cents from public.order_payments where order_id = pg_temp.order_of(20)', 'values (null::bigint, 0, 2500)',
  'it is an order without a coupon'
);
select is(pg_temp.coupon('ONE', 6), 'ok 200', 'and the coupon is still there');

-- the last use

select is(pg_temp.coupon('LAST', 1) || ', ' || pg_temp.coupon('LAST', 2), 'ok 4000, ok 4000', 'two customers see the last use of a coupon');
select pg_temp.place(2, 3, 17500, 'LAST');
select is(pg_temp.answer(1, 17500, 'LAST'), 'price_changed', 'one of them gets it, and the other is asked again');
select is(pg_temp.answer(1, 21500, 'LAST'), 'placed', 'and may order without it');
select is(pg_temp.coupon('LAST', 1), 'used_up 0', 'it is used up');
select pg_temp.cancel(2, 3);
select is(pg_temp.coupon('LAST', 1), 'ok 4000', 'until that order is cancelled');

-- once for a customer

select pg_temp.place(1, 4, 17500, 'PCT20');
select is(pg_temp.coupon('PCT20'), 'used 0', 'a coupon that a customer used');
select is(pg_temp.coupon('PCT20', 2), 'ok 4000', 'is still there for others');
select pg_temp.cancel(1, 4);
select is(pg_temp.coupon('PCT20'), 'ok 4000', 'an order that is cancelled gives it back');
select pg_temp.place(1, 5, 17500, 'PCT20');
select pg_temp.fail(5);
select is(pg_temp.coupon('PCT20'), 'used 0', 'one that the customer did not take does not');

-- the first order only

select is(pg_temp.coupon('FIRST', 7), 'ok 1000', 'somebody without orders');
select pg_temp.place(7, 6, 20500, 'FIRST');
select is(pg_temp.coupon('FIRST', 7), 'first_only 0', 'an open order is a first order');
select pg_temp.cancel(7, 6);
select is(pg_temp.coupon('FIRST', 7), 'ok 1000', 'a cancelled one is not');
select pg_temp.place(7, 7, 20500, 'FIRST');
select pg_temp.sign_in(3);
select public.reject_order(pg_temp.order_of(7), 'مفيش أصناف');
select is(pg_temp.coupon('FIRST', 7), 'ok 1000', 'nor one that the store rejected');
select pg_temp.place(7, 8, 21500);
select pg_temp.fail(8);
select is(pg_temp.coupon('FIRST', 7), 'first_only 0', 'one that failed is, also without the coupon');

-- guessing

create function pg_temp.guesses() returns bigint language sql stable as $$
  select count(*) from private.coupon_tries where customer_id = pg_temp.person(8) and not is_found $$;
select pg_temp.coupon('GUESS', 8) from generate_series(1, 20);
select is(pg_temp.guesses(), 1::bigint, 'the same wrong code counts once');
select pg_temp.coupon('ENDED', 8), pg_temp.coupon('MIN250', 8), pg_temp.coupon('ab', 8);
select is(
  pg_temp.guesses(), 1::bigint,
  'a coupon that is there is no guess, and neither is something that cannot be a code'
);
select pg_temp.coupon('GUESS' || n, 8) from generate_series(1, 8) as n;
select is(pg_temp.coupon('MANY', 8), 'ok 4000', 'nine wrong codes are allowed');
select is(pg_temp.coupon('GUESS9', 8), 'not_found 0', 'and a tenth');
select is(pg_temp.coupon('MANY', 8), 'too_many 0', 'after which no code is looked at');
select is(pg_temp.coupon('GUESS9', 8), 'too_many 0', 'right or wrong');
select is(pg_temp.answer(8, 17500, 'MANY'), 'price_changed', 'placing an order is no way around it');
select is(pg_temp.answer(8, 21500, 'MANY'), 'placed', 'and still works without the coupon');
select is(pg_temp.coupon('MANY', 2), 'ok 4000', 'other customers go on');
-- an order that is refused writes nothing down, so what it says must not depend on the code.
select throws_ok(
  format(
    $$select pg_temp.sign_in(1), public.place_order(pg_temp.request(98), pg_temp.store(), pg_temp.cart(1), pg_temp.address(1), repeat('a', 501), 21500, %L)$$, code
  ),
  'P0001', 'text_too_long', 'a note that is too long says nothing about the code ' || code
) from unnest(array['MANY', 'NOTHING']) as code;
update private.coupon_tries set tried_at = now() - interval '59 minutes' where customer_id = pg_temp.person(8);
select is(pg_temp.coupon('MANY', 8), 'too_many 0', 'it lasts for an hour');
update private.coupon_tries set tried_at = now() - interval '1 hour' where customer_id = pg_temp.person(8);
select is(pg_temp.coupon('MANY', 8), 'ok 4000', 'and no longer');
select pg_temp.coupon('GUESS', 8);
select is(pg_temp.guesses(), 1::bigint, 'the old ones are not kept');
update private.coupon_tries set tried_at = now() - interval '30 minutes' where customer_id = pg_temp.person(8);
select pg_temp.coupon('GUESS', 8);
select is(
  (select tried_at from private.coupon_tries where customer_id = pg_temp.person(8) and code = 'GUESS'), now() - interval '30 minutes',
  'a cart that asks again and again does not make the hour longer'
);

-- an order that is refused undoes what it wrote, so it must not answer for a code that quote_order was not asked about

create function pg_temp.probe(code text, total integer) returns text language plpgsql as $$
begin
  perform pg_temp.send(7, 98, total, code);
  raise exception 'placed';
exception when others then
  return sqlerrm;
end;
$$;
select is(pg_temp.probe('MIN200', 20500), 'price_changed', 'a coupon that exists, with its right price');
select is(pg_temp.probe('NOTHING', 20500), 'price_changed', 'answers like one that does not');
select is(pg_temp.probe('MIN200', 21500) || ' ' || pg_temp.probe('NOTHING', 21500), 'placed placed', 'also at the full price');
select is(pg_temp.coupon('MIN200', 7), 'ok 1000', 'once the cart asked');
select is(pg_temp.probe('MIN200', 20500), 'placed', 'it is worth what it says');
update private.coupon_tries set tried_at = now() - interval '1 day' where customer_id = pg_temp.person(7);
select is(pg_temp.probe('MIN200', 20500), 'price_changed', 'for a day');

-- until the door

select pg_temp.place(1, 10, 14500, 'MANY', 3000);
select pg_temp.pick_up(10);
select pg_temp.sign_in(4);
select public.mark_delivered(pg_temp.order_of(10));
select is(
  (select string_agg(e.type::text || ' ' || e.amount_cents, ', ' order by e.amount_cents) from public.wallet_entries as e
    where e.order_id = pg_temp.order_of(10) and e.profile_id = pg_temp.person(4)),
  'order_fee -300, discount_compensation 7000', 'the driver gets what the coupon and the balance took off'
);
select private.issue_statements(now() + interval '1 month');
select results_eq(
  'select sales_cents, commission_cents from public.commission_statements where store_id = pg_temp.store()', 'values (20000::bigint, 2000::bigint)',
  'and the store pays its commission as if there was no discount'
);

-- what a coupon cost

set local role authenticated;
select pg_temp.sign_in(5);
select results_eq(
  $$select c.code, s.uses, s.cost_cents, s.sales_cents from public.coupon_stats() as s join public.coupons as c on c.id = s.coupon_id
    where c.code in ('MANY', 'PCT20', 'LAST') order by c.code$$,
  $$values ('MANY'::text, 1, 4000::bigint, 20000::bigint), ('PCT20', 1, 0, 0)$$,
  'an order that failed is a use that cost nothing, and one that was cancelled is no use'
);
select throws_ok(
  $$update public.coupons set code = 'ANOTHER' where code = 'MANY'$$, 'P0001', 'coupon_used', 'a code that somebody used stays as it is'
);
select throws_ok(
  $$update public.coupons set code = 'ANOTHER' where code = 'LAST'$$, 'P0001', 'coupon_used', 'also when the order was cancelled'
);
select lives_ok($$update public.coupons set amount_cents = 3000 where code = 'MANY'$$, 'what it gives may change');
select lives_ok($$update public.coupons set code = 'WELCOME' where code = 'LATER'$$, 'and so may a code that nobody used');
select results_eq(
  'select coupon_discount_cents from public.order_payments where order_id = pg_temp.order_of(10)', 'values (4000)', 'old orders keep their discount'
);

-- who may ask

select throws_ok('select pg_temp.quote(5)', 'P0001', 'not_allowed', 'an admin does not order');
select throws_ok('select pg_temp.quote(3)', 'P0001', 'not_allowed', 'nor does a merchant');
select throws_ok('select pg_temp.quote(4)', 'P0001', 'not_allowed', 'nor a driver');
select pg_temp.sign_in(1);
select throws_ok('select * from public.coupon_stats()', 'P0001', 'not_allowed', 'a customer does not read what coupons cost');
select throws_ok('select * from private.coupon_tries', '42501', null, 'nor the codes that others typed');
select pg_temp.sign_in(3);
select throws_ok('select * from public.coupon_stats()', 'P0001', 'not_allowed', 'a merchant neither');
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$select public.quote_order(pg_temp.store(), pg_temp.cart(1))$$, '42501', null, 'a guest asks for the price of a cart only');
select throws_ok('select * from public.coupon_stats()', '42501', null, 'and for nothing about coupons');

select * from finish();
rollback;
