-- what a month of a store costs, once the month is over.
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

-- 1 is a customer, 2 an admin, 7 a driver. 3 to 6 own the stores 3 to 6: the usual commission, 7%, none at all, and no orders.
-- 8 owns store 8, and is suspended.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 8) as n;
update public.profiles as p
set full_name = 'Test ' || t.n, role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'customer', 'active'), (2, 'admin', 'active'), (3, 'merchant', 'active'), (4, 'merchant', 'active'),
  (5, 'merchant', 'active'), (6, 'merchant', 'active'), (7, 'driver', 'active'), (8, 'merchant', 'suspended')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', n)::uuid, format('00000000-0000-4000-8000-00000000000%s', n)::uuid,
  s.id, z.center_id, z.id, 'Store ' || n, '01012345678', 'شارع الجيش'
from unnest(array[3, 4, 5, 6, 8]) as n
cross join public.sections as s cross join public.zones as z
where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.drivers (profile_id, center_id, is_available, free_until)
select '00000000-0000-4000-8000-000000000007', id, true, '2100-01-01 00:00+00' from public.centers where slug = 'el-qusiya';
update public.platform_settings set default_commission_bps = 1000;
insert into public.store_categories (id, store_id, name)
values ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-9000-000000000003', 'فئة');
insert into public.products (store_id, category_id, name, sale_unit, price_cents)
values ('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-a000-000000000003', 'كفتة', 'piece', 12000);
insert into public.store_terms (store_id, commission_bps) values
  ('00000000-0000-4000-9000-000000000004', 700), ('00000000-0000-4000-9000-000000000005', 0);
insert into public.coupons (id, code, discount_type, amount_cents, max_uses_per_customer) overriding system value
values (1001, 'TEST40', 'amount', 4000, 100);

create function pg_temp.person(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.store_id(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-9000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-4000-8000-00000000000%s", "role": "authenticated"}', n), true) $$;

-- an order that went as far as this. what the store sold is after its offer.
create function pg_temp.add_order(store integer, cents integer, last_status public.order_status, at timestamptz default now(), offer integer default 0, laffa integer default 0)
returns void language plpgsql as $$
declare
  id_ uuid := gen_random_uuid();
begin
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
    zone_name_ar, zone_name_en, is_returnable, items_original_cents, offer_discount_cents, items_total_cents, delivery_fee_cents
  )
  select id_, pg_temp.person(1), s.id, s.center_id, s.zone_id, 'منى علي', s.name, s.phone, s.address, 'منطقة', 'Area', false,
    cents + offer, offer, cents, 1500
  from public.stores as s where s.id = pg_temp.store_id(store);
  insert into public.order_payments (order_id, gross_cents, coupon_id, coupon_discount_cents, wallet_cents, cash_due_cents)
  values (id_, cents + 1500, case when laffa > 0 then 1001 end, laffa, laffa, cents + 1500 - 2 * laffa);
  if last_status = 'pending' then return; end if;
  if last_status in ('cancelled', 'rejected') then
    update public.orders set status = last_status where id = id_;
    return;
  end if;
  update public.orders set status = 'accepted', prep_minutes = 20, accepted_at = at where id = id_;
  if last_status = 'accepted' then return; end if;
  update public.orders set status = 'driver_assigned', driver_id = pg_temp.person(7) where id = id_;
  update public.orders set status = 'picked_up' where id = id_;
  if last_status = 'delivered' then update public.orders set status = 'delivered', delivered_at = at where id = id_; end if;
  if last_status = 'failed' then update public.orders set status = 'failed', failure = 'absent' where id = id_; end if;
end;
$$;
create function pg_temp.statements(store integer) returns text language sql stable as $$
  select coalesce(string_agg(format('%s: %s orders, %s at %s = %s', s.month, s.orders_count, s.sales_cents, s.commission_bps, s.commission_cents), '; ' order by s.month), 'none')
  from public.commission_statements as s where s.store_id = pg_temp.store_id(store) $$;
create function pg_temp.balance(who integer) returns bigint language sql stable as $$ select private.wallet_balance(pg_temp.person(who)) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- months are those of cairo, also in summer

select is(private.cairo_month('2027-01-31 21:59:59+00'), '2027-01-01'::date, 'a second before midnight in winter');
select is(private.cairo_month('2027-01-31 22:00:00+00'), '2027-02-01'::date, 'midnight in winter');
select is(private.cairo_month('2027-06-30 20:59:59+00'), '2027-06-01'::date, 'a second before midnight in summer');
select is(private.cairo_month('2027-06-30 21:00:00+00'), '2027-07-01'::date, 'midnight in summer');

-- november and december of a year that is over

select pg_temp.add_order(3, 20000, 'delivered', '2025-11-03 12:00+00');
select pg_temp.add_order(3, 14000, 'delivered', '2025-11-30 21:59:59+00', 6000);
select pg_temp.add_order(3, 10000, 'delivered', '2025-11-30 22:00:00+00', 0, 4000);
select pg_temp.add_order(3, 50000, s::public.order_status) from unnest(array['pending', 'accepted', 'picked_up', 'cancelled', 'rejected', 'failed']) as s;
select pg_temp.add_order(4, 10050, 'delivered', '2025-11-10 12:00+00');
select pg_temp.add_order(5, 10000, 'delivered', '2025-11-10 12:00+00');

select is(private.issue_statements('2025-11-30 21:59:59+00'), 0, 'november is not over yet');
select is(private.issue_statements('2025-11-30 22:00:00+00'), 3, 'a moment later it is, for each store that sold something');
select is(
  pg_temp.statements(3), '2025-11-01: 2 orders, 34000 at 1000 = 3400',
  'what was delivered counts, after the offers of the store, without the delivery fee and without what did not arrive'
);
select is(pg_temp.statements(4), '2025-11-01: 1 orders, 10050 at 700 = 704', 'a store with a rate of its own, to the nearest piaster');
select is(pg_temp.statements(5), '2025-11-01: 1 orders, 10000 at 0 = 0', 'a store that pays nothing still has its statement');
select is(pg_temp.statements(6), 'none', 'a store that sold nothing has none');
select results_eq(
  $$select e.type::text, e.amount_cents, s.month from public.wallet_entries as e join public.commission_statements as s on s.id = e.statement_id
    where e.profile_id = pg_temp.person(3)$$,
  $$values ('commission'::text, -3400, '2025-11-01'::date)$$, 'the commission leaves the wallet of the merchant'
);
select is(pg_temp.balance(3), -3400::bigint, 'which may go below zero');
select ok(
  '00000000-0000-4000-9000-000000000003' in (select private.public_store_ids()), 'and the store stays open to customers'
);
select is((select count(*) from public.wallet_entries where profile_id = pg_temp.person(5)), 0::bigint, 'nothing is written for nothing');
select is(private.issue_statements('2025-12-01 00:00+00'), 0, 'a month is charged once');
select is(pg_temp.balance(3), -3400::bigint, 'and only once');

-- the job did not run for two months

update public.platform_settings set default_commission_bps = 1200;
select pg_temp.add_order(3, 10000, 'delivered', '2026-01-15 12:00+00');
select is(private.issue_statements('2026-02-03 00:00+00'), 2, 'it catches up');
select is(
  pg_temp.statements(3),
  '2025-11-01: 2 orders, 34000 at 1000 = 3400; 2025-12-01: 1 orders, 10000 at 1200 = 1200; 2026-01-01: 1 orders, 10000 at 1200 = 1200',
  'each month by itself, at the rate of the day it is issued. a coupon and a wallet do not make it less, and an old one stays'
);

-- this month, so far

select pg_temp.add_order(3, 30000, 'delivered');
select pg_temp.add_order(4, 5000, 'delivered');
select is(private.issue_statements(), 0, 'the month that runs has no statement');
set local role authenticated;
select pg_temp.sign_in(3);
select results_eq(
  'select orders_count, sales_cents, commission_bps, commission_cents from public.my_sales()',
  'values (1, 30000::bigint, 1200, 3600::bigint)', 'a merchant sees where it is going'
);
select is((select count(*) from public.commission_statements), 3::bigint, 'and their own statements only');
select pg_temp.sign_in(6);
select results_eq(
  'select orders_count, sales_cents, commission_bps, commission_cents from public.my_sales()',
  'values (0, 0::bigint, 1200, 0::bigint)', 'also before the first order'
);
select pg_temp.sign_in(8);
select throws_ok('select * from public.my_sales()', 'P0001', 'not_allowed', 'a suspended merchant does not');
select pg_temp.sign_in(1);
select throws_ok('select * from public.my_sales()', 'P0001', 'not_allowed', 'nor a customer');

-- the admin

select throws_ok($$select * from public.commission_month('2025-11-01')$$, 'P0001', 'not_allowed', 'a customer does not see what stores pay');
select pg_temp.sign_in(3);
select throws_ok($$select * from public.commission_month('2025-11-01')$$, 'P0001', 'not_allowed', 'nor does a merchant');
select pg_temp.sign_in(2);
select results_eq(
  $$select merchant_id, name, orders_count, sales_cents, commission_bps, commission_cents, balance_cents from public.commission_month('2025-11-20')$$,
  $$values
    (pg_temp.person(3), 'Store 3'::text, 2, 34000::bigint, 1000, 3400::bigint, -5800::bigint),
    (pg_temp.person(4), 'Store 4', 1, 10050, 700, 704, -704),
    (pg_temp.person(5), 'Store 5', 1, 10000, 0, 0, 0)$$,
  'an admin sees every store of a month, the biggest commission first, and what each has now'
);
select is_empty($$select * from public.commission_month('2024-01-01')$$, 'and nothing for a month before the first');
select throws_ok('select private.issue_statements()', '42501', null, 'not even an admin issues them by hand');
reset role;

-- a month of summer ends an hour earlier in utc, and a suspended merchant still pays for what they sold

select pg_temp.add_order(8, 10000, 'delivered', '2025-06-30 20:59:59+00');
select pg_temp.add_order(8, 20000, 'delivered', '2025-06-30 21:00:00+00');
select is(private.issue_statements('2025-06-30 20:59:59+00'), 0, 'june is not over in cairo');
select is(private.issue_statements('2025-06-30 21:00:00+00'), 1, 'a second later it is');
select is(pg_temp.statements(8), '2025-06-01: 1 orders, 10000 at 1200 = 1200', 'with what was delivered before midnight');
select is(pg_temp.balance(8), -1200::bigint, 'the suspended merchant owes it');

-- this month starts at midnight in cairo as well

create temp table edge as select private.cairo_month(now())::timestamp at time zone 'Africa/Cairo' as at;
select pg_temp.add_order(6, 10000, 'delivered', edge.at - interval '1 microsecond') from edge;
select pg_temp.add_order(6, 20000, 'delivered', edge.at) from edge;
set local role authenticated;
select pg_temp.sign_in(6);
select results_eq('select orders_count, sales_cents from public.my_sales()', 'values (1, 20000::bigint)', 'what came a moment before belongs to the last month');
reset role;

-- the function of test-months.sql. half past midnight on the first is still the day before in utc.

select pg_temp.add_order(4, 7000, 'delivered', edge.at + interval '30 minutes') from edge;
select is(public.close_test_month('+201000000004') > 0, true, 'a test month is closed');
select is(
  (
    select format('%s orders, %s', s.orders_count, s.sales_cents) from public.commission_statements as s, edge
    where s.store_id = pg_temp.store_id(4) and s.month = (private.cairo_month(now()) - interval '1 month')::date
  ),
  '2 orders, 12000', 'everything of this month is in the last one'
);
select pg_temp.add_order(4, 9000, 'delivered');
select throws_ok($$select public.close_test_month('+201000000004')$$, 'P0001', 'month_is_closed', 'a second time would leave orders that nobody is charged for');

set local role anon;
select throws_ok('select * from public.my_sales()', '42501', null, 'guests see no sales');
select throws_ok($$select * from public.commission_month('2025-11-01')$$, '42501', null, 'nor commissions');
reset role;

select results_eq(
  $$select schedule, command from cron.job where jobname = 'issue-statements'$$,
  $$values ('5 0,21,22 * * *'::text, 'select private.issue_statements()'::text)$$, 'it runs five minutes after midnight in cairo, in summer and in winter, and once more later'
);

select * from finish();
rollback;
