-- what the end of an order writes in the wallets, and how money comes in and goes out by hand.
begin;
create extension if not exists pgtap with schema extensions;
select plan(114);

-- 1 and 9 are customers, 2 an admin, 3 owns store 3 (a restaurant), 4 store 4 (a supermarket).
-- 5 and 6 are drivers, 7 a craftsman, 8 a suspended driver.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 9) as n;
update public.profiles as p
set full_name = t.name, role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'منى علي', 'customer', 'active'), (2, 'Admin', 'admin', 'active'), (3, 'Owner 3', 'merchant', 'active'),
  (4, 'Owner 4', 'merchant', 'active'), (5, 'أحمد سيد', 'driver', 'active'), (6, 'Driver 6', 'driver', 'active'),
  (7, 'Craftsman', 'craftsman', 'active'), (8, 'Driver 8', 'driver', 'suspended'), (9, 'Customer 9', 'customer', 'active')
) as t (n, name, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', t.n)::uuid, format('00000000-0000-4000-8000-00000000000%s', t.n)::uuid,
  s.id, z.center_id, z.id, t.name, '01012345678', 'شارع الجيش'
from (values (3, 'restaurants', 'مشويات التجربة'), (4, 'supermarket', 'سوبر ماركت النور')) as t (n, section, name)
join public.sections as s on s.slug = t.section
cross join public.zones as z where z.name_en = 'test-zone';
-- their free period is over.
insert into public.drivers (profile_id, center_id, is_available, free_until)
select format('00000000-0000-4000-8000-00000000000%s', n)::uuid, c.id, true, now() - interval '1 day'
from unnest(array[5, 6, 8]) as n cross join public.centers as c where c.slug = 'el-qusiya';
update public.platform_settings set driver_fee_cents = 300;
insert into public.coupons (id, code, discount_type, amount_cents, max_uses_per_customer) overriding system value
values (1001, 'TEST40', 'amount', 4000, 100);

create function pg_temp.person(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.order_id(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.request(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-a000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-4000-8000-00000000000%s", "role": "authenticated"}', n), true) $$;

-- an order of 200 pounds and 15 for the delivery, with what laffa takes off it. nobody has it yet.
create function pg_temp.add_order(n integer, store integer, wallet integer default 0, coupon integer default 0) returns void language sql as $$
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
    zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
  )
  select pg_temp.order_id(n), pg_temp.person(1), s.id, s.center_id, s.zone_id, 'منى علي', s.name, s.phone, s.address,
    'منطقة', 'Area', sec.is_returnable, 20000, 20000, 1500
  from public.stores as s join public.sections as sec on sec.id = s.section_id
  where s.id = format('00000000-0000-4000-9000-00000000000%s', store)::uuid;
  insert into public.order_payments (order_id, gross_cents, coupon_id, coupon_discount_cents, wallet_cents, cash_due_cents)
  values (pg_temp.order_id(n), 21500, case when coupon > 0 then 1001 end, coupon, wallet, 21500 - coupon - wallet);
  insert into public.coupon_redemptions (coupon_id, customer_id, order_id)
  select 1001, pg_temp.person(1), pg_temp.order_id(n) where coupon > 0;
$$;
create function pg_temp.accept(n integer) returns void language sql as $$
  update public.orders set status = 'accepted', prep_minutes = 20, accepted_at = now() where id = pg_temp.order_id(n);
$$;
create function pg_temp.hand_over(n integer, driver integer) returns void language sql as $$
  update public.orders
  set status = 'driver_assigned', driver_id = pg_temp.person(driver), driver_name = 'Driver', driver_phone = '+201000000005'
  where id = pg_temp.order_id(n);
$$;
create function pg_temp.pick_up(n integer) returns void language sql as $$
  update public.orders set status = 'picked_up' where id = pg_temp.order_id(n);
$$;
-- everything that an order wrote: who, what, how much.
create function pg_temp.entries(n integer) returns text language sql stable as $$
  select coalesce(string_agg(format('%s %s %s', right(e.profile_id::text, 1), e.type, e.amount_cents), ', ' order by e.profile_id, e.type), 'nothing')
  from public.wallet_entries as e where e.order_id = pg_temp.order_id(n);
$$;
-- for a balance that an order did not make.
create function pg_temp.put_in(who integer, cents integer) returns void language sql as $$
  insert into public.wallet_entries (profile_id, type, amount_cents, reason, created_by)
  values (pg_temp.person(who), 'adjustment', cents, 'test', pg_temp.person(2));
$$;
create function pg_temp.balance(who integer) returns bigint language sql stable as $$
  select private.wallet_balance(pg_temp.person(who)) $$;
create function pg_temp.state_of(who integer) returns text language sql stable as $$
  select private.driver_state(pg_temp.person(who))::text $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- runs something as somebody, undoes it, and says "done" or the code of the error.
create function pg_temp.try_as(who integer, what text) returns text language plpgsql as $$
begin
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  execute what;
  raise exception 'done' using errcode = 'TS001';
exception when sqlstate 'TS001' or sqlstate 'P0001' then
  return sqlerrm;
end;
$$;

-- a delivery

select pg_temp.add_order(n, 3) from generate_series(1, 4) as n;
select pg_temp.add_order(5, 3, 3000);
select pg_temp.add_order(6, 3, 3000, 4000);
select pg_temp.add_order(7, 3, 17500, 4000);
select pg_temp.accept(n), pg_temp.hand_over(n, 5), pg_temp.pick_up(n) from generate_series(1, 7) as n;

set local role authenticated;
select pg_temp.sign_in(5);
select public.mark_delivered(pg_temp.order_id(1));
reset role;
select is(pg_temp.entries(1), '5 order_fee -300', 'after the free period a delivery costs the fee');
set local role authenticated;
select public.mark_delivered(pg_temp.order_id(1));
reset role;
select is(pg_temp.entries(1), '5 order_fee -300', 'and only once');

update public.drivers set free_until = now() + interval '1 second' where profile_id = pg_temp.person(5);
set local role authenticated;
select public.mark_delivered(pg_temp.order_id(2));
reset role;
select is(pg_temp.entries(2), 'nothing', 'nothing is taken on the last second of the free period');
update public.drivers set free_until = now() where profile_id = pg_temp.person(5);
set local role authenticated;
select public.mark_delivered(pg_temp.order_id(3));
reset role;
select is(pg_temp.entries(3), '5 order_fee -300', 'the fee starts when the free period ends');
update public.platform_settings set driver_fee_cents = 0;
set local role authenticated;
select public.mark_delivered(pg_temp.order_id(4));
reset role;
select is(pg_temp.entries(4), 'nothing', 'a fee of nothing writes nothing');
update public.platform_settings set driver_fee_cents = 300;

-- no free period at all
select pg_temp.add_order(9, 3);
select pg_temp.accept(9), pg_temp.hand_over(9, 6), pg_temp.pick_up(9);
update public.drivers set free_until = null where profile_id = pg_temp.person(6);
update public.orders set status = 'delivered', delivered_at = now() where id = pg_temp.order_id(9);
select is(pg_temp.entries(9), '6 order_fee -300', 'a driver without a free period pays from the first order');

set local role authenticated;
select public.mark_delivered(pg_temp.order_id(5));
reset role;
select is(pg_temp.entries(5), '5 order_fee -300, 5 discount_compensation 3000', 'laffa gives the driver what the customer did not pay');
select is(
  (
    select p.cash_due_cents - o.items_total_cents + (select sum(e.amount_cents) from public.wallet_entries as e where e.order_id = o.id)
    from public.orders as o join public.order_payments as p on p.order_id = o.id where o.id = pg_temp.order_id(5)
  ),
  1200::bigint, 'so the driver keeps the delivery fee without the fee of laffa: the example of the architecture'
);
set local role authenticated;
select pg_temp.sign_in(2);
select public.mark_delivered(pg_temp.order_id(6));
select public.mark_delivered(pg_temp.order_id(7));
reset role;
select is(
  pg_temp.entries(6), '5 order_fee -300, 5 discount_compensation 7000', 'a coupon and a wallet together, and the driver gets it when an admin closes the order'
);
select is(pg_temp.entries(7), '5 order_fee -300, 5 discount_compensation 21500', 'also when the customer paid nothing at all');
select is(
  (select count(*) from public.coupon_redemptions where released_at is not null), 0::bigint, 'a coupon of a delivered order stays used'
);

-- an order that changed hands pays the one who brought it

select pg_temp.add_order(8, 3, 3000);
select pg_temp.accept(8), pg_temp.hand_over(8, 5);
update public.orders set status = 'accepted', driver_id = null, driver_name = null, driver_phone = null where id = pg_temp.order_id(8);
select pg_temp.hand_over(8, 6), pg_temp.pick_up(8);
select is(pg_temp.entries(8), 'nothing', 'nothing is written on the way');
update public.orders set status = 'delivered', delivered_at = now() where id = pg_temp.order_id(8);
select is(pg_temp.entries(8), '6 order_fee -300, 6 discount_compensation 3000', 'the last driver is the one who is settled');

-- an order that ends without a delivery

select pg_temp.add_order(n, 3, 3000, 4000) from generate_series(11, 14) as n;
select pg_temp.add_order(15, 4, 3000, 4000);
select pg_temp.add_order(16, 3);
set local role authenticated;
select pg_temp.sign_in(1);
select public.cancel_order(pg_temp.order_id(11));
select pg_temp.sign_in(3);
select public.reject_order(pg_temp.order_id(12), 'مفيش أصناف');
reset role;
select pg_temp.accept(13), pg_temp.hand_over(13, 5);
set local role authenticated;
select pg_temp.sign_in(2);
select public.admin_cancel_order(pg_temp.order_id(13), 'مفيش مندوب', 'driver_assigned', pg_temp.person(5));
reset role;
select is(pg_temp.entries(11), '1 order_payment_return 3000', 'a customer who cancels has the balance back');
select is(pg_temp.entries(12), '1 order_payment_return 3000', 'so has one whose order the store rejects');
select is(pg_temp.entries(13), '1 order_payment_return 3000', 'and one whose order laffa cancels, which costs the driver nothing');
select results_eq(
  $$select order_id, released_at is not null from public.coupon_redemptions
    where order_id in (select pg_temp.order_id(n) from generate_series(11, 13) as n) order by order_id$$,
  $$values (pg_temp.order_id(11), true), (pg_temp.order_id(12), true), (pg_temp.order_id(13), true)$$, 'their coupons are free again'
);
update public.orders set status = 'cancelled' where id = pg_temp.order_id(16);
select is(pg_temp.entries(16), 'nothing', 'an order paid in cash gives nothing back');

select pg_temp.accept(n), pg_temp.hand_over(n, 5), pg_temp.pick_up(n) from generate_series(14, 15) as n;
set local role authenticated;
select pg_temp.sign_in(5);
select public.mark_failed(pg_temp.order_id(14), 'absent');
select public.mark_failed(pg_temp.order_id(14), 'absent');
select public.mark_failed(pg_temp.order_id(15), 'refused');
reset role;
select is(
  pg_temp.entries(14), '1 order_payment_return 3000, 5 failed_order_compensation 20000',
  'food that nobody took: the driver has the price of the items back, without a fee, and the customer the balance'
);
select is(pg_temp.entries(15), '1 order_payment_return 3000', 'a supermarket repays the driver itself');
select pg_temp.add_order(17, 3);
select pg_temp.accept(17), pg_temp.hand_over(17, 5), pg_temp.pick_up(17);
set local role authenticated;
select pg_temp.sign_in(2);
select public.mark_failed(pg_temp.order_id(17), 'no_answer');
reset role;
select is(pg_temp.entries(17), '5 failed_order_compensation 20000', 'an admin who closes it writes to the driver, and not to themselves');
select is(
  (select count(*) from public.coupon_redemptions where released_at is null and order_id in (pg_temp.order_id(14), pg_temp.order_id(15))),
  2::bigint, 'the coupon of an order that the customer did not take is used'
);

-- the balance has to cover the fee of every order that a driver has

select is(pg_temp.state_of(6), 'ready', 'a driver with money and no orders is ready');
select pg_temp.put_in(6, 300 - pg_temp.balance(6)::integer);
select is(pg_temp.state_of(6), 'ready', 'one fee is enough for the first order');
select pg_temp.add_order(21, 3), pg_temp.add_order(22, 3);
select pg_temp.accept(21), pg_temp.hand_over(21, 6), pg_temp.accept(22);
select is(pg_temp.state_of(6), 'low_balance', 'but not for a second one');
select pg_temp.put_in(6, 299);
select is(pg_temp.state_of(6), 'low_balance', 'nor is a piaster less than two fees');
select is(pg_temp.try_as(6, 'select public.claim_order(pg_temp.order_id(22))'), 'driver_low_balance', 'and taking the second one is refused');
select pg_temp.put_in(6, 1);
select is(pg_temp.state_of(6), 'ready', 'two fees are');
select is(pg_temp.try_as(6, 'select public.claim_order(pg_temp.order_id(22))'), 'done', 'and then it is taken');

-- money in: a partner sends a receipt

insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at)
select format('topup_receipt/%s-%s.webp', who, n), 'topup_receipt', pg_temp.person(who), 'image/webp', 1, now()
from unnest(array[3, 5, 6, 7, 8]) as who cross join generate_series(1, 4) as n;

create function pg_temp.topup(receipt text, cents integer default 5000) returns uuid language sql as $$
  select public.request_topup(cents, 'instapay', 'topup_receipt/' || receipt || '.webp') $$;
create function pg_temp.sent(receipt text) returns uuid language sql stable as $$
  select t.id from public.topup_requests as t where t.receipt_path = 'topup_receipt/' || receipt || '.webp' $$;
grant execute on function pg_temp.topup(text, integer), pg_temp.sent(text) to anon, authenticated;

select is(pg_temp.try_as(5, $$select pg_temp.topup('5-1')$$), 'done', 'a driver asks');
select is(pg_temp.try_as(3, $$select pg_temp.topup('3-1')$$), 'done', 'so does a merchant');
select is(pg_temp.try_as(7, $$select pg_temp.topup('7-1')$$), 'done', 'and a craftsman');
select is(pg_temp.try_as(1, $$select pg_temp.topup('5-1')$$), 'not_allowed', 'a customer does not');
select is(pg_temp.try_as(2, $$select pg_temp.topup('5-1')$$), 'not_allowed', 'nor an admin');
select is(pg_temp.try_as(8, $$select pg_temp.topup('8-1')$$), 'not_allowed', 'nor somebody who is suspended');
select is(pg_temp.try_as(5, $$select pg_temp.topup('5-1', 99)$$), 'amount_invalid', 'less than a pound');
select is(pg_temp.try_as(5, $$select pg_temp.topup('5-1', 100)$$), 'done', 'a pound');
select is(pg_temp.try_as(5, $$select pg_temp.topup('5-1', 5000000)$$), 'done', 'fifty thousand');
select is(pg_temp.try_as(5, $$select pg_temp.topup('5-1', 5000001)$$), 'amount_invalid', 'more than that');
select is(pg_temp.try_as(5, $$select pg_temp.topup('5-1', null)$$), 'amount_invalid', 'no amount');
select is(pg_temp.try_as(5, $$select public.request_topup(5000, null, 'topup_receipt/5-1.webp')$$), 'choice_required', 'no method');
select is(pg_temp.try_as(5, $$select public.request_topup(5000, 'instapay', null)$$), 'receipt_missing', 'no receipt');
select is(pg_temp.try_as(5, $$select pg_temp.topup('6-1')$$), 'media_not_allowed', 'the receipt of somebody else');

set local role authenticated;
select pg_temp.sign_in(5);
select pg_temp.topup('5-1', 5000);
select is(pg_temp.topup('5-1', 9000), pg_temp.sent('5-1'), 'sending the same receipt again finds the first request');
select results_eq(
  'select profile_id, amount_cents, method::text, status::text from public.topup_requests',
  $$values (pg_temp.person(5), 5000, 'instapay'::text, 'pending'::text)$$, 'which stays as it was'
);
select is((select count(*) from public.wallet_entries where type = 'topup'), 0::bigint, 'nothing is in the wallet yet');
select pg_temp.topup('5-2'), pg_temp.topup('5-3');
select throws_ok($$select pg_temp.topup('5-4')$$, 'P0001', 'too_many_topups', 'three wait for an answer at most');
select is(pg_temp.topup('5-3'), pg_temp.topup('5-3'), 'a lost answer to the third is no fourth');
reset role;

-- the admin answers

select is(pg_temp.try_as(5, $$select public.review_topup(pg_temp.sent('5-1'), true)$$), 'not_allowed', 'nobody approves their own');
select is(pg_temp.try_as(2, 'select public.review_topup(pg_temp.request(99), true)'), 'topup_not_found', 'a request that does not exist');
select is(pg_temp.try_as(2, $$select public.review_topup(pg_temp.sent('5-1'), null)$$), 'choice_required', 'yes or no');
select is(pg_temp.try_as(2, $$select public.review_topup(pg_temp.sent('5-1'), false)$$), 'reason_invalid', 'a no has a reason');
select is(pg_temp.try_as(2, $$select public.review_topup(pg_temp.sent('5-1'), false, ' xy ')$$), 'reason_invalid', 'a real one');
create temp table before_topup as select pg_temp.balance(5) as cents;
set local role authenticated;
select pg_temp.sign_in(2);
select lives_ok($$select public.review_topup(pg_temp.sent('5-1'), true)$$, 'the money arrived');
select lives_ok($$select public.review_topup(pg_temp.sent('5-1'), true)$$, 'pressing again is no error');
select throws_ok($$select public.review_topup(pg_temp.sent('5-1'), false, 'سبب تاني')$$, 'P0001', 'topup_changed', 'the answer does not change');
reset role;
select is(pg_temp.balance(5) - (select cents from before_topup), 5000::bigint, 'the money is in the wallet once');
select results_eq(
  $$select status::text, reviewed_by, reviewed_at is not null from public.topup_requests where id = pg_temp.sent('5-1')$$,
  $$values ('approved'::text, pg_temp.person(2), true)$$, 'with who said so'
);
set local role authenticated;
select pg_temp.sign_in(2);
select public.review_topup(pg_temp.sent('5-2'), false, ' المبلغ مش زي الصورة ');
select lives_ok($$select public.review_topup(pg_temp.sent('5-2'), false, 'المبلغ مش زي الصورة')$$, 'the same no again is no error');
select throws_ok($$select public.review_topup(pg_temp.sent('5-2'), true)$$, 'P0001', 'topup_changed', 'a no does not become a yes');
select pg_temp.sign_in(5);
select results_eq(
  $$select status::text, rejection_reason from public.topup_requests where id = pg_temp.sent('5-2')$$,
  $$values ('rejected'::text, 'المبلغ مش زي الصورة'::text)$$, 'the partner reads why'
);
reset role;
select is(pg_temp.balance(5) - (select cents from before_topup), 5000::bigint, 'and gets nothing for it');

-- where to send it

update public.platform_settings set instapay_address = 'laffa@instapay', vodafone_cash_number = '01000000009';
set local role authenticated;
select pg_temp.sign_in(5);
select results_eq(
  'select instapay, vodafone_cash from public.topup_accounts()', $$values ('laffa@instapay'::text, '01000000009'::text)$$, 'a partner reads the accounts'
);
reset role;
select is(pg_temp.try_as(1, 'select * from public.topup_accounts()'), 'not_allowed', 'a customer does not');
select is(pg_temp.try_as(8, 'select * from public.topup_accounts()'), 'not_allowed', 'nor a suspended partner');
select throws_ok(
  $$update public.platform_settings set vodafone_cash_number = '0100'$$, '23514', null, 'a number that is none'
);
set local role authenticated;
select pg_temp.sign_in(2);
select lives_ok('update public.platform_settings set instapay_address = null, vodafone_cash_number = null', 'an admin clears them');
reset role;

-- money out: an admin sent a partner their balance

select pg_temp.put_in(5, 8000 - pg_temp.balance(5)::integer);
create function pg_temp.pay(n integer, who integer, cents integer) returns void language sql as $$
  select public.record_payout(pg_temp.request(n), pg_temp.person(who), cents, 'instapay') $$;
create function pg_temp.adjust(n integer, who integer, cents integer, why text default 'سبب واضح') returns void language sql as $$
  select public.adjust_wallet(pg_temp.request(n), pg_temp.person(who), cents, why) $$;
grant execute on function pg_temp.pay(integer, integer, integer), pg_temp.adjust(integer, integer, integer, text) to anon, authenticated;

select is(pg_temp.try_as(2, 'select pg_temp.pay(1, 5, 8001)'), 'balance_too_low', 'not more than the balance');
select is(pg_temp.try_as(2, 'select pg_temp.pay(1, 5, 8000)'), 'done', 'all of it');
select is(pg_temp.try_as(2, 'select pg_temp.pay(1, 5, 0)'), 'amount_invalid', 'not nothing');
select is(pg_temp.try_as(2, 'select pg_temp.pay(1, 5, -100)'), 'amount_invalid', 'nor less');
select is(
  pg_temp.try_as(2, 'select public.record_payout(pg_temp.request(1), pg_temp.person(5), 100, null)'), 'choice_required', 'how it was sent'
);
select is(pg_temp.try_as(2, 'select pg_temp.pay(1, 1, 100)'), 'not_allowed', 'the balance of a customer is no cash');
select is(pg_temp.try_as(2, 'select pg_temp.pay(1, 2, 100)'), 'wallet_not_found', 'an admin has no wallet');
select pg_temp.put_in(8, 1000);
select is(pg_temp.try_as(2, 'select pg_temp.pay(1, 8, 1000)'), 'done', 'a suspended partner still gets their money');
select is(pg_temp.try_as(5, 'select pg_temp.pay(1, 5, 100)'), 'not_allowed', 'nobody pays themselves');
set local role authenticated;
select pg_temp.sign_in(2);
select pg_temp.pay(1, 5, 5000);
select lives_ok('select pg_temp.pay(1, 5, 5000)', 'the answer got lost and the admin pressed again');
reset role;
select results_eq(
  $$select amount_cents, payout_method::text, created_by from public.wallet_entries where type = 'payout'$$,
  $$values (-5000, 'instapay'::text, pg_temp.person(2))$$, 'it is written once, with who and how'
);
select is(pg_temp.balance(5), 3000::bigint, 'and the rest stays');
select is(pg_temp.try_as(2, 'select pg_temp.pay(1, 5, 2000)'), 'entry_exists', 'another amount under the same name is not lost without a word');
select is(pg_temp.try_as(2, 'select pg_temp.pay(1, 8, 1000)'), 'entry_exists', 'nor another wallet');
select is(pg_temp.try_as(2, 'select pg_temp.adjust(1, 5, -5000)'), 'entry_exists', 'nor another kind of entry');

-- by hand

select is(pg_temp.try_as(2, 'select pg_temp.adjust(2, 5, 0)'), 'amount_invalid', 'an entry moves money');
select is(pg_temp.try_as(2, 'select pg_temp.adjust(2, 5, 5000001)'), 'amount_invalid', 'not too much at once');
select is(pg_temp.try_as(2, $$select pg_temp.adjust(2, 5, 100, 'xy')$$), 'reason_invalid', 'why');
select is(pg_temp.try_as(2, 'select pg_temp.adjust(2, 99, 100)'), 'wallet_not_found', 'an account that does not exist');
select is(pg_temp.try_as(3, 'select pg_temp.adjust(2, 3, 100)'), 'not_allowed', 'only an admin');
set local role authenticated;
select pg_temp.sign_in(2);
select pg_temp.adjust(2, 9, 5000);
select pg_temp.adjust(2, 9, 5000);
select pg_temp.adjust(3, 4, -3000);
reset role;
select results_eq(
  $$select type::text, amount_cents, reason, created_by from public.wallet_entries where profile_id = pg_temp.person(9)$$,
  $$values ('gift'::text, 5000, 'سبب واضح'::text, pg_temp.person(2))$$, 'what a customer is given is a gift, once'
);
select is(pg_temp.try_as(2, $$select pg_temp.adjust(2, 9, 5000, 'سبب تاني')$$), 'entry_exists', 'nor another reason');
select results_eq(
  $$select type::text, amount_cents from public.wallet_entries where profile_id = pg_temp.person(4)$$,
  $$values ('adjustment'::text, -3000)$$, 'a partner can owe laffa'
);
select is(pg_temp.try_as(2, 'select pg_temp.adjust(4, 9, -5001)'), 'balance_too_low', 'a customer cannot');
select is(pg_temp.try_as(2, 'select pg_temp.adjust(4, 9, -5000)'), 'done', 'down to nothing');
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, created_by) values (pg_temp.person(5), 'payout', -100, pg_temp.person(2))$$,
  '23514', null, 'a payout says how it was sent'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, payout_method, created_by)
    values (pg_temp.person(5), 'payout', 100, 'cash', pg_temp.person(2))$$,
  '23514', null, 'and takes money out'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, order_id, created_by)
    values (pg_temp.person(3), 'store_refund', -100, pg_temp.order_id(1), pg_temp.person(2))$$,
  '23514', null, 'a refund of a store names its complaint'
);

-- the wallets that an admin looks for. 3 owes 5000 and 4 owes 3000.

select pg_temp.put_in(3, -5000);
select pg_temp.put_in(1, -pg_temp.balance(1)::integer);
create function pg_temp.found(side text, words text default '') returns text language sql as $$
  select coalesce(string_agg(format('%s %s', w.name, w.balance_cents), ', ' order by w.place), 'nobody')
  from public.list_wallets(side, words) with ordinality as w (profile_id, name, role, phone, center_ar, center_en, balance_cents, last_topup_at, place)
$$;
grant execute on function pg_temp.found(text, text) to anon, authenticated;
set local role authenticated;
select pg_temp.sign_in(2);
select is(pg_temp.found('owing'), 'مشويات التجربة -5000, سوبر ماركت النور -3000', 'who owes the most is first, under the name of the store');
select is(pg_temp.found('credit'), 'أحمد سيد 3000, Driver 8 1000, Driver 6 600', 'partners with money, and no customers');
select is(pg_temp.found('all', 'النور'), 'سوبر ماركت النور -3000', 'by a part of the name');
select is(pg_temp.found('all', 'احمد'), 'أحمد سيد 3000', 'however it is written');
select is(pg_temp.found('all', '0009'), 'Customer 9 5000', 'or by the end of the phone');
select is(pg_temp.found('all', 'Admin'), 'nobody', 'admins have none');
select is(pg_temp.found('owing', '%'), 'nobody', 'what is typed is text');
select results_eq(
  $$select role::text, phone, center_en, last_topup_at is not null from public.list_wallets('credit', 'أحمد')$$,
  $$values ('driver'::text, '+201000000005'::text, 'El Qusiya'::text, true)$$, 'with where they work and when they last paid in'
);
reset role;
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text from generate_series(101, 151) as n;
update public.profiles set full_name = 'Page ' || right(id::text, 3), role = 'customer', status = 'active'
where id in (select pg_temp.person(n) from generate_series(101, 151) as n);
set local role authenticated;
select results_eq(
  $$select count(*), min(name), max(name) from public.list_wallets('all', 'Page')$$, $$values (50::bigint, 'Page 101'::text, 'Page 150'::text)$$, 'fifty at a time'
);
select results_eq($$select name from public.list_wallets('all', 'Page', 50)$$, $$values ('Page 151'::text)$$, 'and the rest after them');
select throws_ok($$select * from public.list_wallets('sideways', '')$$, 'P0001', 'choice_required', 'one of the three lists');
reset role;
select is(pg_temp.try_as(5, $$select * from public.list_wallets('all', '')$$), 'not_allowed', 'a driver looks for nobody');
select is(pg_temp.try_as(1, $$select * from public.list_wallets('all', '')$$), 'not_allowed', 'nor does a customer');

-- guests

set local role anon;
select throws_ok($$select pg_temp.topup('5-1')$$, '42501', null, 'guests send no money');
select throws_ok('select public.review_topup(pg_temp.request(1), true)', '42501', null, 'nor approve it');
select throws_ok('select pg_temp.pay(9, 5, 100)', '42501', null, 'nor take it out');
select throws_ok('select pg_temp.adjust(9, 5, 100)', '42501', null, 'nor move it');
select throws_ok('select * from public.topup_accounts()', '42501', null, 'nor read the accounts');
select throws_ok($$select * from public.list_wallets('all', '')$$, '42501', null, 'nor the wallets');
reset role;

select * from finish();
rollback;
