begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

-- 1 is a customer, 2 a driver, 3 owns store 3, 4 an admin, 5 a suspended driver. 6, 7, 8 are another customer, driver and merchant.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 8) as n;
update public.profiles as p
set full_name = 'Test', role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'customer', 'active'), (2, 'driver', 'active'), (3, 'merchant', 'active'), (4, 'admin', 'active'), (5, 'driver', 'suspended'),
  (6, 'customer', 'active'), (7, 'driver', 'active'), (8, 'merchant', 'active')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select '00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-000000000003',
  s.id, z.center_id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
from public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.orders (
  id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
  zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
)
select '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-8000-000000000001', s.id, s.center_id, s.zone_id,
  'منى علي', s.name, s.phone, s.address, 'الحمراء', 'El Hamra', false, 20000, 20000, 1500
from public.stores as s where s.id = '00000000-0000-4000-9000-000000000003';
insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at) values
  ('topup_receipt/1.webp', 'topup_receipt', '00000000-0000-4000-8000-000000000002', 'image/webp', 1, now());
insert into public.topup_requests (id, profile_id, amount_cents, method, receipt_path) values
  ('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-8000-000000000002', 5000, 'instapay', 'topup_receipt/1.webp');

-- the ledger

insert into public.wallet_entries (profile_id, type, amount_cents, topup_id) values
  ('00000000-0000-4000-8000-000000000002', 'topup', 5000, '00000000-0000-4000-f000-000000000001');
insert into public.wallet_entries (profile_id, type, amount_cents, order_id) values
  ('00000000-0000-4000-8000-000000000002', 'order_fee', -300, '00000000-0000-4000-c000-000000000001');
select is(private.wallet_balance('00000000-0000-4000-8000-000000000002'), 4700::bigint, 'the balance is the sum of the entries');
select is(
  (select balance_cents from public.wallet_balances where profile_id = '00000000-0000-4000-8000-000000000002'),
  4700::bigint, 'the view agrees'
);
select is(private.wallet_balance('00000000-0000-4000-8000-000000000001'), 0::bigint, 'a wallet without entries is empty');
insert into public.wallet_entries (profile_id, type, amount_cents, order_id) values
  ('00000000-0000-4000-8000-000000000002', 'discount_compensation', 3000, '00000000-0000-4000-c000-000000000001');
select is(
  (select sum(amount_cents) from public.wallet_entries where order_id = '00000000-0000-4000-c000-000000000001'),
  2700::bigint, 'an order gives the driver the discount back, minus the fee'
);

select throws_ok('update public.wallet_entries set amount_cents = 1', 'P0001', 'row_is_final', 'an entry cannot be changed');
select throws_ok('delete from public.wallet_entries', 'P0001', 'row_is_final', 'an entry cannot be deleted');
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, reason) values
    ('00000000-0000-4000-8000-000000000002', 'adjustment', 0, 'nothing')$$,
  '23514', null, 'an entry moves money'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, order_id) values
    ('00000000-0000-4000-8000-000000000001', 'order_fee', 300, '00000000-0000-4000-c000-000000000001')$$,
  '23514', null, 'a fee takes money'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents) values
    ('00000000-0000-4000-8000-000000000002', 'gift', -300)$$,
  '23514', null, 'a gift gives money'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents) values
    ('00000000-0000-4000-8000-000000000002', 'adjustment', 300)$$,
  '23514', null, 'an adjustment has a reason'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents) values
    ('00000000-0000-4000-8000-000000000002', 'order_fee', -300)$$,
  '23514', null, 'an entry of an order names the order'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, order_id) values
    ('00000000-0000-4000-8000-000000000002', 'order_fee', -300, '00000000-0000-4000-c000-000000000001')$$,
  '23505', null, 'an order takes its fee once'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, topup_id) values
    ('00000000-0000-4000-8000-000000000002', 'topup', 5000, '00000000-0000-4000-f000-000000000001')$$,
  '23505', null, 'a top-up is paid in once'
);

select throws_ok(
  $$insert into public.topup_requests (profile_id, amount_cents, method, receipt_path) values
    ('00000000-0000-4000-8000-000000000002', 5000, 'instapay', 'topup_receipt/1.webp')$$,
  '23505', null, 'a receipt is sent once'
);
insert into public.wallet_entries (profile_id, type, amount_cents, period_starts_on) values
  ('00000000-0000-4000-8000-000000000007', 'subscription', -100, '2026-12-05');
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, period_starts_on) values
    ('00000000-0000-4000-8000-000000000007', 'subscription', -100, '2026-12-05')$$,
  '23505', null, 'a period is paid once'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents) values ('00000000-0000-4000-8000-000000000007', 'subscription', -100)$$,
  '23514', null, 'a subscription names its period'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents) values ('00000000-0000-4000-8000-000000000001', 'refund', 100)$$,
  '23514', null, 'a refund says what it is for'
);
select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, reason) values ('00000000-0000-4000-8000-000000000001', 'adjustment', 100, 'x')$$,
  '23514', null, 'an adjustment names the admin'
);
select throws_ok(
  $$update public.wallet_entries set reason = 'deleted', amount_cents = amount_cents + 1$$, 'P0001', 'row_is_final', 'clearing a reason moves no money'
);

-- rewards, commissions and coupons

-- the rules that laffa starts with are in 36_rewards.
delete from public.reward_rules;
insert into public.reward_rules (id, kind, orders_count, reward_cents, min_order_cents, starts_at, ends_at, is_active)
overriding system value values
  (1001, 'monthly_orders', 10, 10000, 5000, now() - interval '1 day', null, true),
  (1002, 'lifetime_orders', 100, 50000, 5000, now() - interval '1 day', null, false),
  (1003, 'referral', 1, 1000, 5000, now() - interval '2 days', now() - interval '1 day', true);
insert into public.reward_grants (rule_id, customer_id, order_id, achievement, amount_cents) values
  (1001, '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-c000-000000000001', '2026-12', 10000);
select throws_ok(
  $$insert into public.reward_grants (rule_id, customer_id, order_id, achievement, amount_cents) values
    (1001, '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-c000-000000000001', '2026-12', 10000)$$,
  '23505', null, 'an achievement is rewarded once'
);
insert into public.commission_statements (store_id, month, orders_count, sales_cents, commission_bps, commission_cents) values
  ('00000000-0000-4000-9000-000000000003', '2026-12-01', 1, 20000, 1000, 2000);
select throws_ok(
  $$insert into public.commission_statements (store_id, month, orders_count, sales_cents, commission_bps, commission_cents) values
    ('00000000-0000-4000-9000-000000000003', '2026-12-01', 1, 20000, 1000, 2000)$$,
  '23505', null, 'a month is charged once'
);
select throws_ok(
  $$insert into public.commission_statements (store_id, month, orders_count, sales_cents, commission_bps, commission_cents) values
    ('00000000-0000-4000-9000-000000000003', '2026-12-02', 1, 20000, 1000, 2000)$$,
  '23514', null, 'a statement is for a whole month'
);
insert into public.coupons (id, code, discount_type, percent) overriding system value values (1001, 'TEST20', 'percent', 20);
insert into public.coupon_redemptions (coupon_id, customer_id, order_id) values
  (1001, '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-c000-000000000001');
insert into public.wallet_entries (profile_id, type, amount_cents, reason, created_by) values
  ('00000000-0000-4000-8000-000000000001', 'adjustment', 700, 'test', '00000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000003', 'adjustment', -900, 'test', '00000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-000000000005', 'adjustment', 100, 'test', '00000000-0000-4000-8000-000000000004');
select lives_ok($$update public.wallet_entries set reason = 'deleted' where reason is not null$$, 'the reason of an entry can be cleared');
select is(
  (select count(*) from public.wallet_entries where reason = 'deleted'), 3::bigint, 'on every entry that has one'
);

-- who reads what: entries, balance, top-ups, statements, redemptions, grants, rules.

create function pg_temp.visible() returns text language sql as $$
  select row(
    (select count(*) from public.wallet_entries), (select sum(balance_cents) from public.wallet_balances),
    (select count(*) from public.topup_requests), (select count(*) from public.commission_statements),
    (select count(*) from public.coupon_redemptions), (select count(*) from public.reward_grants),
    (select count(*) from public.reward_rules)
  )::text;
$$;
grant execute on function pg_temp.visible() to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(pg_temp.visible(), '(1,700,0,0,1,0,1)', 'a customer reads their own wallet and the running rule');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select is(pg_temp.visible(), '(3,7700,1,0,0,0,0)', 'a driver reads their own wallet and top-ups');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select is(pg_temp.visible(), '(1,-900,0,1,0,0,0)', 'a merchant reads their own wallet and statements');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select is(pg_temp.visible(), '(0,,0,0,0,0,0)', 'a suspended driver reads no wallet');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select is(pg_temp.visible(), '(7,7500,1,1,1,1,3)', 'an admin reads everything');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000006", "role": "authenticated"}';
select is(pg_temp.visible(), '(0,,0,0,0,0,1)', 'another customer reads only the running rule');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000007", "role": "authenticated"}';
select is(pg_temp.visible(), '(1,-100,0,0,0,0,0)', 'another driver reads only their own wallet');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000008", "role": "authenticated"}';
select is(pg_temp.visible(), '(0,,0,0,0,0,0)', 'another merchant reads nothing');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';

select throws_ok(
  $$insert into public.wallet_entries (profile_id, type, amount_cents, reason) values
    ('00000000-0000-4000-8000-000000000004', 'adjustment', 100, 'mine')$$,
  '42501', null, 'not even an admin writes to the ledger directly'
);
select throws_ok('update public.topup_requests set status = status', '42501', null, 'nor to top-ups');
select lives_ok('update public.reward_rules set reward_cents = 12000 where id = 1001', 'an admin changes a rule');
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is_empty('update public.reward_rules set reward_cents = 1 returning id', 'a customer cannot change a rule');
reset role;

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select id from public.wallet_entries', '42501', null, 'a guest reads no entries');
select throws_ok('select profile_id from public.wallet_balances', '42501', null, 'a guest reads no balances');
select throws_ok('select id from public.reward_rules', '42501', null, 'a guest reads no rules');
reset role;

select * from finish();
rollback;
