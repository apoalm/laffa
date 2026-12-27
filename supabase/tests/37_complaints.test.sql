-- an admin answers a complaint, and settles it: with the customer, with the driver whom a store did not repay, and with the store.
begin;
create extension if not exists pgtap with schema extensions;
-- tells how a row is locked. one session cannot race with itself, so the tests look for the lock that makes another one wait.
create extension if not exists pgrowlocks with schema extensions;
select plan(73);

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.order_id(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;

-- 1 is a customer, 2 an admin, 3 owns a restaurant, 4 a supermarket, 5 and 6 are drivers without fees.
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 6) as n;
update public.profiles as p
set full_name = 'Person ' || t.n, role = t.role::public.app_role, status = 'active'
from (values (1, 'customer'), (2, 'admin'), (3, 'merchant'), (4, 'merchant'), (5, 'driver'), (6, 'driver')) as t (n, role)
where p.id = pg_temp.person(t.n);
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', t.n)::uuid, pg_temp.person(t.n), s.id, z.center_id, z.id, t.name, '01012345678', 'شارع الجيش'
from (values (3, 'restaurants', 'مشويات'), (4, 'supermarket', 'سوبر ماركت')) as t (n, section, name)
join public.sections as s on s.slug = t.section
cross join public.zones as z where z.name_en = 'test-zone';
insert into public.drivers (profile_id, center_id, is_available, free_until)
select pg_temp.person(n), c.id, true, '2100-01-01 00:00+00' from unnest(array[5, 6]) as n cross join public.centers as c where c.slug = 'el-qusiya';
insert into public.coupons (id, code, discount_type, amount_cents, max_uses_per_customer) overriding system value values (1001, 'TEST40', 'amount', 4000, 100);

-- an order of 200 pounds and 15 for the delivery, by driver 5, with what laffa takes off it.
create function pg_temp.add_order(n integer, store integer, last_status public.order_status, coupon integer default 0, wallet integer default 0)
returns void language plpgsql as $$
begin
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
    zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
  )
  select pg_temp.order_id(n), pg_temp.person(1), s.id, s.center_id, s.zone_id, 'منى علي', s.name, s.phone, s.address,
    'منطقة', 'Area', sec.is_returnable, 20000, 20000, 1500
  from public.stores as s join public.sections as sec on sec.id = s.section_id where s.merchant_id = pg_temp.person(store);
  insert into public.order_payments (order_id, gross_cents, coupon_id, coupon_discount_cents, wallet_cents, cash_due_cents)
  values (pg_temp.order_id(n), 21500, case when coupon > 0 then 1001 end, coupon, wallet, 21500 - coupon - wallet);
  update public.orders set status = 'accepted', prep_minutes = 20, accepted_at = now() where id = pg_temp.order_id(n);
  update public.orders
  set status = 'driver_assigned', driver_id = pg_temp.person(5), driver_name = 'Driver', driver_phone = '+201000000005' where id = pg_temp.order_id(n);
  update public.orders set status = 'picked_up' where id = pg_temp.order_id(n);
  if last_status = 'delivered' then update public.orders set status = 'delivered', delivered_at = now() where id = pg_temp.order_id(n); end if;
  if last_status = 'failed' then update public.orders set status = 'failed', failure = 'refused' where id = pg_temp.order_id(n); end if;
end;
$$;
create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(n)), true) $$;
create function pg_temp.complain(n integer) returns uuid language plpgsql as $$
begin
  perform pg_temp.sign_in(1);
  return public.open_complaint(pg_temp.order_id(n), 'missing_item', 'ليمون بالنعناع مجاش', '{}');
end;
$$;
create function pg_temp.report(n integer, who integer default 5, what text default 'المحل مش راضي يرجّع الفلوس') returns uuid language plpgsql as $$
begin
  perform pg_temp.sign_in(who);
  return public.report_unpaid_return(pg_temp.order_id(n), what);
end;
$$;
-- the complaint about an order that waits for an answer, or the last one that was answered: its row is the newest.
create function pg_temp.complaint_of(n integer) returns uuid language sql stable as $$
  select id from public.complaints where order_id = pg_temp.order_id(n) order by status = 'open' desc, ctid desc limit 1 $$;
create function pg_temp.answer(n integer, refund integer default 0, charge boolean default false, accept boolean default true, words text default 'عندك حق', who integer default 2)
returns void language plpgsql as $$
begin
  perform pg_temp.sign_in(who);
  perform public.resolve_complaint(pg_temp.complaint_of(n), accept, words, refund, charge);
end;
$$;
create function pg_temp.state_of(n integer) returns text language sql stable as $$
  select format('%s %s by %s', status, resolution, right(resolved_by::text, 1)) from public.complaints where id = pg_temp.complaint_of(n) $$;
-- what complaints about an order wrote: who, what, how much.
create function pg_temp.entries(n integer) returns text language sql stable as $$
  select coalesce(string_agg(format('%s %s %s', right(e.profile_id::text, 1), e.type, e.amount_cents), ', ' order by e.id), 'nothing')
  from public.wallet_entries as e where e.order_id = pg_temp.order_id(n) and e.complaint_id is not null $$;
create function pg_temp.returned(n integer) returns text language sql stable as $$
  select format('%s %s', returned_at is not null, coalesce(driver_phone, 'no phone')) from public.orders where id = pg_temp.order_id(n) $$;
create function pg_temp.is_locked(which regclass, wanted uuid) returns boolean language plpgsql as $$
declare
  found_it boolean;
begin
  execute format(
    'select coalesce(bool_or(''For Update'' = any (l.modes)), false) from extensions.pgrowlocks(%L) as l join %s as t on t.ctid = l.locked_row where t.id = $1', which, which
  ) into found_it using wanted;
  return found_it;
end;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.add_order(n, 4, 'delivered') from unnest(array[1, 2, 3, 7]) as n;
select pg_temp.add_order(4, 4, 'delivered', 4000, 3000);
select pg_temp.add_order(n, 4, 'failed') from unnest(array[11, 12, 13, 14, 15]) as n;
select pg_temp.add_order(20, 3, 'failed');

-- a customer

select pg_temp.complain(1);
select lives_ok('select pg_temp.answer(1)', 'an answer without money');
select is(pg_temp.state_of(1), 'resolved عندك حق by 2', 'says who gave it');
select is(pg_temp.entries(1), 'nothing', 'and moves nothing');

select pg_temp.complain(2);
select lives_ok('select pg_temp.answer(2, 2500)', 'an answer with money');
select is(pg_temp.entries(2), '1 refund 2500', 'which laffa pays');
select lives_ok('select pg_temp.answer(2, 2500)', 'the same answer again');
select is(pg_temp.entries(2), '1 refund 2500', 'pays once');
select throws_ok('select pg_temp.answer(2, 2400)', 'P0001', 'complaint_changed', 'another amount is another answer');
select throws_ok('select pg_temp.answer(2, 2500, true)', 'P0001', 'complaint_changed', 'so is who pays it');
select throws_ok($$select pg_temp.answer(2, 2500, words => 'لأ')$$, 'P0001', 'complaint_changed', 'and what it says');
select throws_ok('select pg_temp.answer(2, accept => false)', 'P0001', 'complaint_changed', 'and a refusal');

select pg_temp.sign_in(4);
create temp table sold as select * from public.my_sales();
select pg_temp.complain(3);
insert into public.complaints (reporter_id, order_id, kind, description) values (pg_temp.person(1), pg_temp.order_id(7), 'delay', 'اتأخر');
select lives_ok('select pg_temp.answer(7, 2500, true)', 'the store pays');
select is(pg_temp.entries(7), '1 refund 2500, 4 store_refund -2500', 'what the customer gets');
select ok(pg_temp.is_locked('public.orders', pg_temp.order_id(7)), 'two answers about an order wait for each other');
select ok(pg_temp.is_locked('public.profiles', pg_temp.person(4)), 'and so does whoever sends the store its money');
select is(private.wallet_balance(pg_temp.person(4)), -2500::bigint, 'a store may owe it');
select pg_temp.sign_in(4);
select results_eq('select * from public.my_sales()', 'select * from sold', 'and its commission stays');

select throws_ok('select pg_temp.answer(3, 21501)', 'P0001', 'refund_too_big', 'never more than the customer paid');
select throws_ok('select pg_temp.answer(3, -1)', 'P0001', 'amount_invalid', 'nor less than nothing');
select throws_ok('select pg_temp.answer(3, null)', 'P0001', 'amount_invalid', 'nor something unclear');
select throws_ok('select pg_temp.answer(3, 100, accept => false)', 'P0001', 'amount_invalid', 'a refusal gives no money');
select throws_ok($$select pg_temp.answer(3, words => ' لا ')$$, 'P0001', 'answer_invalid', 'two letters are no answer');
select throws_ok('select pg_temp.answer(3, words => null)', 'P0001', 'answer_invalid', 'nor is nothing');
select throws_ok($$select pg_temp.answer(3, words => repeat('ا', 1001))$$, 'P0001', 'answer_invalid', 'nor a book');
select throws_ok('select pg_temp.answer(3, accept => null)', 'P0001', 'choice_required', 'an admin says yes or no');
select lives_ok('select pg_temp.answer(3, charge => true)', 'without money there is nothing to take from the store');
select is(pg_temp.entries(3), 'nothing', 'so nothing is taken');
select lives_ok('select pg_temp.answer(3, charge => true)', 'also the second time');

-- 145 in cash, 30 from the wallet, and a coupon of 40 that the customer never had.
select pg_temp.complain(4);
select throws_ok('select pg_temp.answer(4, 17501)', 'P0001', 'refund_too_big', 'a coupon is not paid out');
select lives_ok('select pg_temp.answer(4, 10000)', 'a part of what they paid');
select pg_temp.complain(4);
select throws_ok('select pg_temp.answer(4, 7501)', 'P0001', 'refund_too_big', 'a second complaint gets the rest at most');
select lives_ok('select pg_temp.answer(4, 7500)', 'and no less');
select is(pg_temp.entries(4), '1 refund 10000, 1 refund 7500', 'all of it');
select pg_temp.complain(4);
select throws_ok('select pg_temp.answer(4, 1)', 'P0001', 'refund_too_big', 'then there is nothing left');
select lives_ok('select pg_temp.answer(4, accept => false)', 'a refusal');
select is(
  (select string_agg(status::text, ', ' order by status) from public.complaints where order_id = pg_temp.order_id(4)), 'resolved, resolved, rejected', 'closes it too'
);

-- a driver whom the store did not repay

select throws_ok('select pg_temp.report(20)', 'P0001', 'order_changed', 'a restaurant takes nothing back: laffa has paid already');
select throws_ok('select pg_temp.report(1)', 'P0001', 'order_changed', 'nor is there a return after a delivery');
select throws_ok('select pg_temp.report(11, 6)', 'P0001', 'order_not_found', 'an order of another driver');
select throws_ok('select pg_temp.report(11, 1)', 'P0001', 'not_allowed', 'a customer reports in their own way');
select throws_ok($$select pg_temp.report(11, what => ' لا ')$$, 'P0001', 'description_invalid', 'two letters say nothing');
select throws_ok('select pg_temp.report(11, what => null)', 'P0001', 'description_invalid', 'nor does an empty field');
select lives_ok('select pg_temp.report(11)', 'the driver of the order');
select is(
  (select format('%s %s %s', kind, status, reporter_id = pg_temp.person(5)) from public.complaints where order_id = pg_temp.order_id(11)), 'refund_refused open t',
  'it waits for an admin'
);
select throws_ok('select pg_temp.report(11)', 'P0001', 'complaint_exists', 'one at a time');

select throws_ok('select pg_temp.answer(11, 10000)', 'P0001', 'amount_invalid', 'the driver gets what they paid, or nothing');
select throws_ok('select pg_temp.answer(11, 21500)', 'P0001', 'amount_invalid', 'which is without the delivery');
select lives_ok('select pg_temp.answer(11)', 'an answer without money');
select is(pg_temp.returned(11), 'f +201000000005', 'leaves the order open: the store still has to pay');
select lives_ok('select pg_temp.report(11)', 'so the driver may write again');
select lives_ok('select pg_temp.answer(11, 20000)', 'and gets the money');
select is(pg_temp.entries(11), '5 failed_order_compensation 20000', 'from laffa');
select is(pg_temp.returned(11), 't no phone', 'and the order is closed for them');
select lives_ok('select pg_temp.answer(11, 20000)', 'the same answer again');
select is(pg_temp.entries(11), '5 failed_order_compensation 20000', 'pays once');
select throws_ok('select pg_temp.report(11)', 'P0001', 'order_changed', 'there is nothing more to report');
select pg_temp.sign_in(4);
select lives_ok($$select public.confirm_return(pg_temp.order_id(11))$$, 'the store may still say that it has the items');

select pg_temp.report(12);
select lives_ok('select pg_temp.answer(12, 20000, true)', 'the store pays the driver through laffa');
select is(pg_temp.entries(12), '5 failed_order_compensation 20000, 4 store_refund -20000', 'the same amount');

-- the store paid while an admin was writing.
select pg_temp.report(13);
select pg_temp.sign_in(4);
select public.confirm_return(pg_temp.order_id(13));
select throws_ok('select pg_temp.answer(13, 20000)', 'P0001', 'order_changed', 'a driver who was repaid is not paid twice');
select is(pg_temp.entries(13), 'nothing', 'so nothing moves');
select lives_ok('select pg_temp.answer(13)', 'but still gets an answer');
select pg_temp.sign_in(4);
select public.confirm_return(pg_temp.order_id(14));
select throws_ok('select pg_temp.report(14)', 'P0001', 'order_changed', 'nor does one report it after that');

-- who reads and does what

select pg_temp.report(15);
select throws_ok('select pg_temp.answer(15, who => 1)', 'P0001', 'not_allowed', 'a customer answers nothing');
select throws_ok('select pg_temp.answer(15, who => 4)', 'P0001', 'not_allowed', 'nor does a store');
select throws_ok('select pg_temp.answer(15, 20000, who => 5)', 'P0001', 'not_allowed', 'nor does a driver pay themselves');
select pg_temp.sign_in(2);
select throws_ok(
  $$select public.resolve_complaint('00000000-0000-4000-f100-000000000009', true, 'عندك حق')$$, 'P0001', 'complaint_not_found', 'a complaint that is not there'
);
set local role authenticated;
select pg_temp.sign_in(4);
select is((select count(*) from public.complaints), 0::bigint, 'a store never reads a complaint');
select is(
  (select string_agg(format('%s %s %s', e.type, e.amount_cents, e.reason is null), ', ' order by e.id) from public.wallet_entries as e),
  'store_refund -2500 t, store_refund -20000 t', 'only what it paid, and for which order'
);
select pg_temp.sign_in(5);
select is((select count(*) from public.complaints), 5::bigint, 'a driver reads their own, with the answers');
select throws_ok(
  $$insert into public.complaints (reporter_id, order_id, kind, description) values (pg_temp.person(5), pg_temp.order_id(15), 'refund_refused', 'مباشرة')$$,
  '42501', null, 'and writes them through the function only'
);
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$select public.report_unpaid_return(pg_temp.order_id(15), 'المحل مرجّعش')$$, '42501', null, 'a guest reports nothing');
select throws_ok($$select public.resolve_complaint(pg_temp.order_id(15), true, 'عندك حق')$$, '42501', null, 'and answers nothing');
reset role;

select * from finish();
rollback;
