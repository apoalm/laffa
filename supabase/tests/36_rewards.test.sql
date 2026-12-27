-- what a customer gets for orders that were delivered, and for the people they invited.
begin;
create extension if not exists pgtap with schema extensions;
-- tells how a row is locked. one session cannot race with itself, so the tests look for the lock that makes another one wait.
create extension if not exists pgrowlocks with schema extensions;
select plan(80);

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;

-- 1 to 60 are customers, 61 owns the store, 62 is a driver, 63 an admin.
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 63) as n;
update public.profiles as p
set full_name = 'Person ' || n, status = 'active',
  role = case n when 61 then 'merchant' when 62 then 'driver' when 63 then 'admin' else 'customer' end::public.app_role
from generate_series(1, 63) as n
where p.id = pg_temp.person(n);
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select '00000000-0000-4000-9000-000000000061', pg_temp.person(61), s.id, z.center_id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
from public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.drivers (profile_id, center_id, is_available, free_until)
select pg_temp.person(62), id, true, '2100-01-01 00:00+00' from public.centers where slug = 'el-qusiya';

-- orders of a customer that went as far as this, each with items for `cents`. one arrives after the other, like in life: now() stands still.
create function pg_temp.orders(
  who integer, times integer default 1, cents integer default 12000, last_status public.order_status default 'delivered', at timestamptz default null
) returns void language plpgsql as $$
declare
  id_ uuid;
begin
  for i in 1..times loop
    id_ := gen_random_uuid();
    insert into public.orders (
      id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
      zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
    )
    select id_, pg_temp.person(who), s.id, s.center_id, s.zone_id, 'منى علي', s.name, s.phone, s.address, 'الحمراء', 'El Hamra', false, cents, cents, 1500
    from public.stores as s where s.merchant_id = pg_temp.person(61);
    insert into public.order_payments (order_id, gross_cents, cash_due_cents) values (id_, cents + 1500, cents + 1500);
    continue when last_status = 'pending';
    if last_status in ('cancelled', 'rejected') then
      update public.orders set status = last_status where id = id_;
      continue;
    end if;
    update public.orders set status = 'accepted', prep_minutes = 20, accepted_at = now() where id = id_;
    update public.orders set status = 'driver_assigned', driver_id = pg_temp.person(62) where id = id_;
    update public.orders set status = 'picked_up' where id = id_;
    if last_status = 'delivered' then update public.orders set status = 'delivered', delivered_at = coalesce(at, clock_timestamp()) where id = id_; end if;
    if last_status = 'failed' then update public.orders set status = 'failed', failure = 'absent' where id = id_; end if;
  end loop;
end;
$$;
-- what somebody got: the entries of their wallet, and what each of them was for.
create function pg_temp.rewards(who integer) returns text language sql stable as $$
  select coalesce(string_agg(format('%s %s %s', e.type, case when r.kind = 'referral' then 'person' else g.achievement end, e.amount_cents), '; ' order by e.id), 'none')
  from public.wallet_entries as e
  left join public.reward_grants as g on g.id = e.reward_grant_id and g.customer_id = e.profile_id and g.amount_cents = e.amount_cents
  left join public.reward_rules as r on r.id = g.rule_id
  where e.profile_id = pg_temp.person(who) $$;
create function pg_temp.count_rewards(who integer) returns text language sql stable as $$
  select format('%s = %s', count(*), coalesce(sum(e.amount_cents), 0)) from public.wallet_entries as e where e.profile_id = pg_temp.person(who) $$;
create function pg_temp.invite(who integer, by_whom integer) returns void language sql as $$
  update public.profiles set invited_by = pg_temp.person(by_whom) where id = pg_temp.person(who) $$;
create function pg_temp.is_locked(n integer) returns boolean language sql as $$
  select coalesce(bool_or('For No Key Update' = any (l.modes)), false)
  from extensions.pgrowlocks('public.profiles') as l join public.profiles as p on p.ctid = l.locked_row where p.id = pg_temp.person(n) $$;
create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(n)), true) $$;
-- what the page of a customer says.
create function pg_temp.progress(who integer) returns text language plpgsql as $$
begin
  perform pg_temp.sign_in(who);
  return (
    select string_agg(format('%s %s/%s%s', r ->> 'kind', r ->> 'done', r ->> 'orders_count', case when (r ->> 'reached')::boolean then ' reached' end), '; ' order by n)
    from jsonb_array_elements(public.my_rewards()) with ordinality as x (r, n)
  );
end;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- the rules that laffa starts with

select is(
  (select string_agg(format('%s %s %s %s %s %s', kind, orders_count, reward_cents, min_order_cents, coalesce(monthly_limit::text, '-'), is_active), '; ' order by kind)
   from public.reward_rules),
  'monthly_orders 10 10000 12000 - t; lifetime_orders 100 50000 12000 - t; referral 1 1000 5000 10 t', 'the rules of the architecture'
);

-- orders in a month

select pg_temp.orders(1, 9, at => '2027-01-10 12:00+00');
select is(pg_temp.rewards(1), 'none', 'nine orders are not ten');
select pg_temp.orders(1, at => '2027-01-11 12:00+00');
select is(pg_temp.rewards(1), 'order_reward 2027-01 10000', 'the tenth one brings the reward');
-- it cannot show that the lock comes before the count, which matters as much: see private.grant_rewards.
select ok(pg_temp.is_locked(1), 'two orders that are delivered at the same time wait for each other');
select pg_temp.orders(1, at => '2027-01-12 12:00+00');
select is(pg_temp.rewards(1), 'order_reward 2027-01 10000', 'the eleventh one brings nothing');

select pg_temp.orders(2, 9, at => '2027-01-10 12:00+00');
select pg_temp.orders(2, cents => 11999, at => '2027-01-10 12:00+00');
select is(pg_temp.rewards(2), 'none', 'an order below the minimum does not count');
select pg_temp.orders(2, at => '2027-01-10 12:00+00');
select is(pg_temp.rewards(2), 'order_reward 2027-01 10000', 'one of exactly the minimum does');

select pg_temp.orders(3, 9, at => '2027-01-10 12:00+00');
select pg_temp.orders(3, at => '2027-01-31 21:59:59+00');
select is(pg_temp.rewards(3), 'order_reward 2027-01 10000', 'a second before midnight in cairo is still january');
select pg_temp.orders(3, 9, at => '2027-01-31 22:00:00+00');
select is(pg_temp.rewards(3), 'order_reward 2027-01 10000', 'and midnight starts from nothing');
select pg_temp.orders(3, at => '2027-02-10 12:00+00');
select is(pg_temp.rewards(3), 'order_reward 2027-01 10000; order_reward 2027-02 10000', 'every month has its reward');

select pg_temp.orders(4, 9);
select pg_temp.orders(4, 2, last_status => s::public.order_status) from unnest(array['pending', 'cancelled', 'rejected', 'failed']) as s;
select is(pg_temp.rewards(4), 'none', 'only what was delivered counts');

-- a customer who is suspended

select pg_temp.orders(5, 9);
update public.profiles set status = 'suspended' where id = pg_temp.person(5);
select pg_temp.orders(5);
select is(pg_temp.rewards(5), 'none', 'a suspended customer gets nothing');
update public.profiles set status = 'active' where id = pg_temp.person(5);
select pg_temp.orders(5);
select is(pg_temp.count_rewards(5), '1 = 10000', 'the next order after they are back does');

-- a rule that does not run

update public.reward_rules set is_active = false where kind = 'monthly_orders';
select pg_temp.orders(6, 12);
select is(pg_temp.rewards(6), 'none', 'a rule that is off pays nothing');
update public.reward_rules set is_active = true where kind = 'monthly_orders';
select is(pg_temp.rewards(6), 'none', 'nor when it is switched on');
select pg_temp.orders(6);
select is(pg_temp.count_rewards(6), '1 = 10000', 'the next order brings it, with the older ones in the count');
select pg_temp.orders(6);
select is(pg_temp.count_rewards(6), '1 = 10000', 'once');

update public.reward_rules set starts_at = now() - interval '1 day', ends_at = now() where kind = 'monthly_orders';
select pg_temp.orders(7, 10);
select is(pg_temp.rewards(7), 'none', 'a rule that ended pays nothing');
update public.reward_rules set starts_at = now() + interval '1 second', ends_at = null where kind = 'monthly_orders';
select pg_temp.orders(7);
select is(pg_temp.rewards(7), 'none', 'nor one that did not start');
update public.reward_rules set starts_at = now(), ends_at = now() + interval '1 second' where kind = 'monthly_orders';
select pg_temp.orders(7);
select is(pg_temp.count_rewards(7), '1 = 10000', 'it runs from its start until its end');
update public.reward_rules set ends_at = null where kind = 'monthly_orders';

-- two rules of a kind, and a rule that changed

insert into public.reward_rules (kind, orders_count, reward_cents, min_order_cents) values ('monthly_orders', 20, 15000, 12000);
select pg_temp.orders(8, 10);
select is(pg_temp.count_rewards(8), '1 = 10000', 'ten orders are for the first rule');
select pg_temp.orders(8, 10);
select is(pg_temp.count_rewards(8), '2 = 25000', 'and twenty for the second one');
update public.reward_rules set is_active = false where orders_count = 20;
update public.reward_rules set orders_count = 5, reward_cents = 7000 where kind = 'monthly_orders' and orders_count = 10;
select pg_temp.orders(8);
select is(pg_temp.count_rewards(8), '2 = 25000', 'a month that was paid is not paid again when its rule changes');
select pg_temp.orders(9, 5);
select is(pg_temp.count_rewards(9), '1 = 7000', 'a new number is the one that counts from then on');
update public.reward_rules set orders_count = 10, reward_cents = 10000 where kind = 'monthly_orders' and orders_count = 5;

-- every hundred orders

update public.reward_rules set is_active = false where kind = 'monthly_orders';
select pg_temp.orders(10, 50, at => now() - interval '40 days');
select pg_temp.orders(10, 49);
select pg_temp.orders(10, 3, cents => 11999);
select is(pg_temp.rewards(10), 'none', '99 orders that count are not a hundred');
select pg_temp.orders(10);
select is(pg_temp.rewards(10), 'order_reward 1 50000', 'the hundredth one is, whatever its month');
select pg_temp.orders(10, 99);
select is(pg_temp.rewards(10), 'order_reward 1 50000', 'nothing in between');
select pg_temp.orders(10, 2);
select is(pg_temp.rewards(10), 'order_reward 1 50000; order_reward 2 50000', 'and the two hundredth brings it again');

-- the same when an admin changes the rule while customers are on their way. four orders are enough to see it.
update public.reward_rules set orders_count = 4 where kind = 'lifetime_orders';
select pg_temp.orders(12, 2);
select pg_temp.orders(12, 2, cents => 20000);
select is(pg_temp.count_rewards(12), '1 = 50000', 'four orders');
update public.reward_rules set min_order_cents = 20000 where kind = 'lifetime_orders';
select pg_temp.orders(12);
select pg_temp.orders(12, 3, cents => 20000);
select is(pg_temp.progress(12), 'lifetime_orders 3/4; referral 0/1', 'the next four are counted from the last reward');
select is(pg_temp.count_rewards(12), '1 = 50000', 'and are not there yet');
select pg_temp.orders(12, cents => 20000);
select is(pg_temp.count_rewards(12), '2 = 100000', 'what the page promised is paid, though fewer of the old orders count now');
select pg_temp.orders(13, 6);
update public.reward_rules set min_order_cents = 12000 where kind = 'lifetime_orders';
select is(pg_temp.progress(13), 'lifetime_orders 3/4; referral 0/1', 'when more orders count than are needed, the next one pays');
select pg_temp.orders(13);
select is(pg_temp.count_rewards(13), '1 = 50000', 'once');
select is(pg_temp.progress(13), 'lifetime_orders 0/4; referral 0/1', 'and the count starts again');
update public.reward_rules set orders_count = 100 where kind = 'lifetime_orders';

select pg_temp.orders(11, 99);
update public.reward_rules set is_active = true where kind = 'monthly_orders' and orders_count = 10;
select pg_temp.orders(11);
select is(pg_temp.count_rewards(11), '2 = 60000', 'one order can finish two rules');

-- invitations. 20 invited 21 to 34.

select pg_temp.invite(n, 20) from generate_series(21, 34) as n;
select is(pg_temp.rewards(20), 'none', 'nothing for an account that somebody made');
select pg_temp.orders(21, cents => 5000);
select is(pg_temp.rewards(20), 'referral_reward person 1000', 'the first order of the new customer pays the one who invited them');
select is(pg_temp.rewards(21), 'none', 'and not the new one');
select is(
  (select g.achievement from public.reward_grants as g where g.customer_id = pg_temp.person(20)), pg_temp.person(21)::text, 'it says who came'
);
select is(
  (select e.order_id from public.wallet_entries as e where e.profile_id = pg_temp.person(20)), null, 'the wallet does not name the order of somebody else'
);
select ok(pg_temp.is_locked(20), 'two friends who get their orders at the same time wait for each other');
select pg_temp.orders(21, 2, cents => 5000);
select is(pg_temp.count_rewards(20), '1 = 1000', 'their next orders pay nothing');
select pg_temp.orders(22, cents => 4999);
select is(pg_temp.count_rewards(20), '1 = 1000', 'a first order below the minimum does not count');
select pg_temp.orders(22, cents => 5000);
select is(pg_temp.count_rewards(20), '2 = 2000', 'the one after it does');
select pg_temp.orders(23, last_status => 'failed');
select is(pg_temp.count_rewards(20), '2 = 2000', 'an order that was not delivered does not');

select pg_temp.orders(n, cents => 5000) from generate_series(23, 30) as n;
select is(pg_temp.count_rewards(20), '10 = 10000', 'ten friends in a month');
select pg_temp.orders(31, cents => 5000);
select is(pg_temp.count_rewards(20), '10 = 10000', 'the eleventh is over the limit');
update public.reward_grants set created_at = private.cairo_month(now())::timestamp at time zone 'Africa/Cairo' - interval '1 second'
where customer_id = pg_temp.person(20);
select pg_temp.orders(31, cents => 5000);
select is(pg_temp.count_rewards(20), '10 = 10000', 'and stays so in the next month');
select pg_temp.orders(32, cents => 5000);
select is(pg_temp.count_rewards(20), '11 = 11000', 'which has a limit of its own');

update public.profiles set status = 'suspended' where id = pg_temp.person(20);
select pg_temp.orders(33, cents => 5000);
select is(pg_temp.count_rewards(20), '11 = 11000', 'a suspended customer is not paid for a friend');
update public.profiles set status = 'active' where id = pg_temp.person(20);
select pg_temp.orders(33, cents => 5000);
select is(pg_temp.count_rewards(20), '11 = 11000', 'nor later');
update public.profiles set status = 'suspended' where id = pg_temp.person(34);
select pg_temp.orders(34, cents => 5000);
select is(pg_temp.count_rewards(20), '12 = 12000', 'the friend being suspended changes nothing: the order was delivered');

-- what a customer sees

select pg_temp.orders(40, 7);
select pg_temp.orders(40, 2, cents => 11999);
select pg_temp.orders(40, 3, at => now() - interval '40 days');
select is(
  pg_temp.progress(40), 'monthly_orders 7/10; lifetime_orders 10/100; referral 0/1', 'the count of the month, and the one of the account'
);
select is(
  (select public.my_rewards() -> 0) - 'rule_id',
  '{"kind": "monthly_orders", "orders_count": 10, "reward_cents": 10000, "min_order_cents": 12000, "monthly_limit": null, "done": 7, "reached": false}'::jsonb,
  'with what it is worth and what counts'
);
select pg_temp.orders(40, 3);
select is(pg_temp.progress(40), 'monthly_orders 10/10 reached; lifetime_orders 13/100; referral 0/1', 'a reward that they got');
select pg_temp.orders(40, 2);
select is(pg_temp.progress(40), 'monthly_orders 10/10 reached; lifetime_orders 15/100; referral 0/1', 'does not go over its number');
select is(pg_temp.progress(10), 'monthly_orders 9/10; lifetime_orders 1/100; referral 0/1', 'the count to a hundred starts again');
select is(pg_temp.progress(20), 'monthly_orders 0/10; lifetime_orders 0/100; referral 2/1', 'friends that paid this month');
update public.reward_rules set monthly_limit = 2 where kind = 'referral';
select is(pg_temp.progress(20), 'monthly_orders 0/10; lifetime_orders 0/100; referral 2/1 reached', 'and no more this month');
update public.reward_rules set is_active = false where kind <> 'lifetime_orders';
select pg_temp.orders(41, 12);
select is(pg_temp.progress(41), 'lifetime_orders 12/100', 'a rule that is off is not there');
update public.reward_rules set is_active = true where kind = 'monthly_orders' and orders_count = 10;
select is(pg_temp.progress(41), 'monthly_orders 9/10; lifetime_orders 12/100', 'the next order is the one that pays');
update public.reward_rules set is_active = false;
select is(pg_temp.progress(41), null, 'no rules, nothing to show');

select pg_temp.sign_in(61);
select throws_ok('select public.my_rewards()', 'P0001', 'not_allowed', 'a merchant has no rewards');
select pg_temp.sign_in(34);
select throws_ok('select public.my_rewards()', 'P0001', 'not_allowed', 'nor a suspended customer');

-- the report of a month

insert into public.reward_grants (rule_id, customer_id, order_id, achievement, amount_cents, created_at)
select r.id, pg_temp.person(40 + n), (select o.id from public.orders as o limit 1), 'test', n * 100,
  case n when 12 then '2026-04-30 20:59:59+00' when 11 then '2026-04-30 21:00:00+00' else '2026-05-31 20:59:59+00' end::timestamptz
from generate_series(1, 12) as n
join public.reward_rules as r on r.kind = case when n % 2 = 0 then 'lifetime_orders' else 'referral' end::public.reward_kind;
insert into public.reward_grants (rule_id, customer_id, order_id, achievement, amount_cents, created_at)
select r.id, pg_temp.person(41), (select o.id from public.orders as o limit 1), 'test', 5000, '2026-05-10 12:00+00'
from public.reward_rules as r where r.kind = 'lifetime_orders';
select pg_temp.sign_in(63);
select is(
  (select string_agg(format('%s %s %s', r ->> 'kind', r ->> 'count', r ->> 'cents'), '; ' order by n)
   from jsonb_array_elements(public.reward_report('2026-05-20') -> 'rules') with ordinality as x (r, n)),
  'lifetime_orders 6 8000; referral 6 3600', 'what each rule paid in a month of cairo'
);
select is(
  (select string_agg(format('%s %s', t ->> 'name', t ->> 'cents'), '; ' order by n)
   from jsonb_array_elements(public.reward_report('2026-05-01') -> 'top') with ordinality as x (t, n)),
  'Person 41 5100; Person 51 1100; Person 50 1000; Person 49 900; Person 48 800; Person 47 700; Person 46 600; Person 45 500; Person 44 400; Person 43 300',
  'and the ten customers who got the most'
);
select is(
  (public.reward_report('2026-05-01') -> 'rules' -> 0 ->> 'rule_id')::bigint, (select id from public.reward_rules where kind = 'lifetime_orders'),
  'a line names its rule'
);
select is(
  (public.reward_report('2026-05-01') -> 'top' -> 0 ->> 'customer_id')::uuid, pg_temp.person(41), 'and its customer'
);
select is(public.reward_report('2020-01-01'), '{"rules": [], "top": []}'::jsonb, 'a month without rewards');
select pg_temp.sign_in(1);
select throws_ok($$select public.reward_report('2026-05-01')$$, 'P0001', 'not_allowed', 'a customer reads no report');
select pg_temp.sign_in(61);
select throws_ok($$select public.reward_report('2026-05-01')$$, 'P0001', 'not_allowed', 'nor a merchant');

-- rules are changed, and never deleted

set local role authenticated;
select pg_temp.sign_in(63);
select lives_ok(
  $$update public.reward_rules set orders_count = 12, reward_cents = 9000, min_order_cents = 10000, starts_at = now(), ends_at = null, is_active = true
    where kind = 'monthly_orders' and orders_count = 10$$, 'an admin changes a rule'
);
select lives_ok(
  $$insert into public.reward_rules (kind, orders_count, reward_cents, min_order_cents, monthly_limit) values ('referral', 1, 500, 0, 3)$$,
  'and adds one'
);
select throws_ok($$update public.reward_rules set kind = 'referral' where kind = 'lifetime_orders'$$, '42501', null, 'its kind stays');
select throws_ok('delete from public.reward_rules', '42501', null, 'and what was paid keeps its rule');
select pg_temp.sign_in(20);
select is_empty('select id from public.reward_grants', 'a customer does not read which friend ordered what');
select pg_temp.sign_in(1);
select throws_ok(
  $$insert into public.reward_rules (kind, orders_count, reward_cents, min_order_cents) values ('monthly_orders', 1, 100000, 0)$$,
  '42501', null, 'a customer adds none'
);
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select public.my_rewards()', '42501', null, 'a guest has no rewards');
select throws_ok($$select public.reward_report('2026-05-01')$$, '42501', null, 'and reads no report');
reset role;

select * from finish();
rollback;
