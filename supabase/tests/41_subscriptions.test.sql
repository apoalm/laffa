-- what a craftsman pays laffa each month, and what an admin decides about it.
begin;
create extension if not exists pgtap with schema extensions;
-- tells how a row is locked. one session cannot race with itself, so the tests look for the lock that makes another one wait.
create extension if not exists pgrowlocks with schema extensions;
select plan(94);

-- 1 is a customer, 2 an admin, 3 a merchant, 4 a driver, 5 to 7 craftsmen, 8 a suspended craftsman, 9 asks to be one.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 9) as n;
update public.profiles as p
set full_name = 'Test ' || t.n, role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'customer', 'active'), (2, 'admin', 'active'), (3, 'merchant', 'active'), (4, 'driver', 'active'), (5, 'craftsman', 'active'),
  (6, 'craftsman', 'active'), (7, 'craftsman', 'active'), (8, 'craftsman', 'suspended'), (9, 'craftsman', 'pending')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;

create function pg_temp.person(n integer) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "00000000-0000-4000-8000-00000000000%s", "role": "authenticated"}', n), true) $$;
create function pg_temp.today() returns date language sql stable as $$ select (now() at time zone 'Africa/Cairo')::date $$;
-- the moment at which a day begins in cairo, some days from today.
create function pg_temp.midnight(days integer) returns timestamptz language sql stable as $$
  select (pg_temp.today() + days)::timestamp at time zone 'Africa/Cairo' $$;

insert into public.craftsmen (profile_id, center_id, is_available)
select pg_temp.person(n), c.id, true from generate_series(5, 9) as n, public.centers as c where c.slug = 'el-qusiya';
insert into public.craftsman_trades (craftsman_id, trade_id)
select pg_temp.person(n), t.id from generate_series(5, 9) as n, public.trades as t where t.slug = 'plumber';
insert into public.craftsman_subscriptions (craftsman_id, ends_at)
select pg_temp.person(n), pg_temp.midnight(40) from generate_series(5, 8) as n;

create function pg_temp.pay(n integer, cents integer) returns void language sql as $$
  insert into public.wallet_entries (profile_id, type, amount_cents, reason, created_by)
  values (pg_temp.person(n), 'adjustment', cents, 'test', pg_temp.person(2)) $$;

-- what is left of a subscription after a change, which is then undone: its status, its end, the balance, and how often it was paid.
-- days is how far away the end was before, and 0 is over since this morning.
create function pg_temp.after(price integer, status text, days integer, balance integer, renews boolean, change text, n integer default 5)
returns text language plpgsql as $$
begin
  update public.platform_settings set subscription_cents = price;
  -- money must not start anything before the rest is in its place.
  update public.craftsman_subscriptions as s set status = 'trial', ends_at = pg_temp.midnight(200) where s.craftsman_id = pg_temp.person(n);
  if balance <> 0 then perform pg_temp.pay(n, balance); end if;
  update public.craftsman_subscriptions as s
  set status = after.status::public.subscription_status, ends_at = pg_temp.midnight(days), renews = after.renews
  where s.craftsman_id = pg_temp.person(n);
  execute change;
  perform set_config('role', 'postgres', true);
  raise exception using errcode = 'TS001', message = (
    select format(
      '%s, %s, %s, paid %s', s.status,
      case
        when s.ends_at = (pg_temp.today() + interval '1 month') at time zone 'Africa/Cairo' then 'a month'
        else (s.ends_at at time zone 'Africa/Cairo')::date - pg_temp.today() || ' days'
      end,
      private.wallet_balance(s.craftsman_id),
      (select count(*) from public.wallet_entries as e where e.profile_id = s.craftsman_id and e.type = 'subscription')
    )
    from public.craftsman_subscriptions as s where s.craftsman_id = pg_temp.person(n)
  );
exception when sqlstate 'TS001' or sqlstate 'P0001' then
  return sqlerrm;
end;
$$;
create function pg_temp.by(n integer, call text) returns text language sql as $$
  select format('select pg_temp.sign_in(%s); set local role authenticated; %s; reset role', n, call) $$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- the daily job

select has_column('public', 'craftsman_subscriptions', 'renews', 'a craftsman can say no to the next month');
select is(
  pg_temp.after(10000, 'trial', 1, 20000, true, 'select private.renew_subscriptions()'), 'trial, 1 days, 20000, paid 0', 'nothing is taken before the end'
);
select is(
  pg_temp.after(10000, 'trial', 0, 10000, true, 'select private.renew_subscriptions()'), 'active, a month, 0, paid 1',
  'the day after the free period, exactly enough pays for a month'
);
select is(
  pg_temp.after(10000, 'active', 0, 25000, true, 'select private.renew_subscriptions()'), 'active, a month, 15000, paid 1', 'and so does the day after a paid month'
);
select is(
  pg_temp.after(10000, 'trial', 0, 9999, true, 'select private.renew_subscriptions()'), 'expired, 0 days, 9999, paid 0', 'one piaster less stops it, and stays in the wallet'
);
select is(
  pg_temp.after(10000, 'trial', 0, 10000, true, 'select private.renew_subscriptions(); select private.renew_subscriptions()'),
  'active, a month, 0, paid 1', 'the job twice takes it once'
);
select is(
  pg_temp.after(15000, 'active', 0, 20000, true, 'select private.renew_subscriptions()'), 'active, a month, 5000, paid 1', 'the price is the one of the day'
);
select is(
  pg_temp.after(10000, 'active', 0, 20000, false, 'select private.renew_subscriptions()'), 'expired, 0 days, 20000, paid 0', 'who turned renewal off pays nothing, and stops'
);
select is(
  pg_temp.after(10000, 'active', -4, 20000, true, 'select private.renew_subscriptions()'), 'active, a month, 10000, paid 1',
  'if the job did not run for days, the month starts today'
);
select is(
  pg_temp.after(10000, 'active', 0, 20000, true, 'select private.renew_subscriptions()', 8), 'active, 0 days, 20000, paid 0', 'a suspended craftsman does not pay'
);
select is(
  pg_temp.after(10000, 'active', 0, 0, true, 'select pg_temp.pay(8, 50000)', 8), 'active, 0 days, 50000, paid 0', 'not even when money arrives'
);
select results_eq(
  $$select jobname collate "default", schedule collate "default" from cron.job where command = 'select private.renew_subscriptions()'$$,
  $$values ('renew-subscriptions', '7 0,21,22 * * *')$$, 'the job runs after midnight in cairo, in summer and in winter'
);

-- without a price

select is(
  pg_temp.after(null, 'trial', -30, 0, true, 'select private.renew_subscriptions()'), 'trial, -30 days, 0, paid 0', 'without a price nobody stops'
);
select is(
  pg_temp.after(null, 'trial', -30, 0, false, 'select private.renew_subscriptions()'), 'trial, -30 days, 0, paid 0', 'whatever they said about renewal'
);
select is(
  pg_temp.after(null, 'expired', -30, 0, true, 'select private.renew_subscriptions()'), 'trial, -30 days, 0, paid 0',
  'and who had stopped works for free again after the price is taken away'
);
select is(
  pg_temp.after(null, 'trial', -30, 50000, true, 'update public.platform_settings set subscription_cents = 10000; select private.renew_subscriptions()'),
  'trial, 8 days, 50000, paid 0', 'the first price leaves seven days before anybody pays'
);
select is(
  pg_temp.after(null, 'trial', 3, 0, true, 'update public.platform_settings set subscription_cents = 10000'), 'trial, 8 days, 0, paid 0', 'also to somebody with three left'
);
select is(
  pg_temp.after(null, 'trial', 40, 0, true, 'update public.platform_settings set subscription_cents = 10000'), 'trial, 40 days, 0, paid 0', 'a longer period stays as it is'
);
select is(
  pg_temp.after(10000, 'trial', 3, 0, true, 'update public.platform_settings set subscription_cents = 12000'), 'trial, 3 days, 0, paid 0', 'and so does everything when a price only changes'
);
select is(
  pg_temp.after(null, 'expired', -30, 0, false, 'update public.platform_settings set subscription_cents = 10000'), 'expired, -30 days, 0, paid 0', 'a stopped one stays stopped'
);

-- money that arrives

select is(
  pg_temp.after(10000, 'expired', -10, 4000, true, 'select pg_temp.pay(5, 6000)'), 'active, a month, 0, paid 1', 'enough money starts a stopped subscription, from today'
);
select is(
  pg_temp.after(10000, 'expired', -10, 4000, true, 'select pg_temp.pay(5, 5999)'), 'expired, -10 days, 9999, paid 0', 'too little does not'
);
select is(
  pg_temp.after(10000, 'expired', -10, 0, false, 'select pg_temp.pay(5, 50000)'), 'expired, -10 days, 50000, paid 0', 'nor does it for somebody who turned renewal off'
);
select is(
  pg_temp.after(10000, 'active', 5, 0, true, 'select pg_temp.pay(5, 50000)'), 'active, 5 days, 50000, paid 0', 'a running one is not paid early'
);
select is(
  pg_temp.after(10000, 'expired', -10, 0, true, 'select pg_temp.pay(5, 10000); select private.renew_subscriptions()'), 'active, a month, 0, paid 1',
  'money and the job on the same day take it once'
);
insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at) values
  ('topup_receipt/1.webp', 'topup_receipt', pg_temp.person(5), 'image/webp', 1, now());
insert into public.topup_requests (id, profile_id, amount_cents, method, receipt_path) values
  ('00000000-0000-4000-e000-000000000001', pg_temp.person(5), 10000, 'instapay', 'topup_receipt/1.webp');
select is(
  pg_temp.after(10000, 'expired', -10, 0, true, pg_temp.by(2, $$select public.review_topup('00000000-0000-4000-e000-000000000001', true)$$)),
  'active, a month, 0, paid 1', 'a top-up starts it as soon as an admin approves'
);
select lives_ok('select pg_temp.pay(4, 5000)', 'money for somebody without a subscription is only money');
select is(
  pg_temp.after(10000, 'active', -4, 20000, true, pg_temp.by(2, $$select public.set_account_status(pg_temp.person(8), 'active')$$), 8),
  'active, a month, 10000, paid 1', 'a craftsman who comes back pays from that day'
);

-- the first price, for real

create function pg_temp.first_price() returns text language plpgsql as $$
begin
  update public.platform_settings set subscription_cents = null;
  update public.craftsman_subscriptions set ends_at = pg_temp.midnight(-30) where craftsman_id = pg_temp.person(5);
  update public.platform_settings set subscription_cents = 10000;
  raise exception using errcode = 'TS001', message = (
    select format('%s from %s to %s', kind, starts_on - pg_temp.today(), ends_on - pg_temp.today()) from public.subscription_periods where craftsman_id = pg_temp.person(5) order by id desc limit 1
  );
exception when sqlstate 'TS001' then
  return sqlerrm;
end;
$$;
select is(pg_temp.first_price(), 'free from -30 to 7', 'all the days that were free are written down');

-- what is written

update public.platform_settings set subscription_cents = 10000;
select pg_temp.pay(6, 10000);
update public.craftsman_subscriptions set ends_at = pg_temp.midnight(0) where craftsman_id = pg_temp.person(6);
select is(private.renew_subscriptions(), 1, 'the job says how many paid');
select ok(
  (select coalesce(bool_or('For Update' = any (l.modes)), false) from extensions.pgrowlocks('public.profiles') as l join public.profiles as p on p.ctid = l.locked_row where p.id = pg_temp.person(6)),
  'a top-up that is approved at the same moment waits for it'
);
select results_eq(
  $$select amount_cents, period_starts_on, created_by from public.wallet_entries where profile_id = pg_temp.person(6) and type = 'subscription'$$,
  $$values (-10000, pg_temp.today(), null::uuid)$$, 'the wallet says which month it was for'
);
select results_eq(
  'select kind::text, starts_on, ends_on, amount_cents from public.subscription_periods where craftsman_id = pg_temp.person(6) order by id',
  $$values ('free'::text, pg_temp.today(), pg_temp.today() + 39, null::integer),
    ('paid', pg_temp.today(), ((pg_temp.today() + interval '1 month')::date - 1), 10000)$$, 'the periods are kept, each with its last day'
);
select throws_ok('delete from public.subscription_periods', 'P0001', 'row_is_final', 'and nobody changes them');
select throws_ok(
  $$insert into public.subscription_periods (craftsman_id, kind, starts_on, ends_on, amount_cents) values (pg_temp.person(6), 'paid', pg_temp.today(), pg_temp.today() + 5, 1)$$,
  '23505', null, 'a day is not paid for twice'
);

-- who receives requests

create function pg_temp.runs(price integer, status text, days integer) returns boolean language plpgsql as $$
declare answer boolean;
begin
  update public.platform_settings set subscription_cents = price;
  update public.craftsman_subscriptions as s set status = runs.status::public.subscription_status, ends_at = pg_temp.midnight(days)
  where s.craftsman_id = pg_temp.person(5);
  return private.subscription_runs(pg_temp.person(5));
end;
$$;
select ok(pg_temp.runs(10000, 'trial', 1), 'a free period runs');
select ok(pg_temp.runs(10000, 'active', 1), 'a paid month runs');
select ok(not pg_temp.runs(10000, 'active', 0), 'a month that is over does not, even before the job');
select ok(pg_temp.runs(null, 'trial', 0), 'without a price it goes on');
select ok(not pg_temp.runs(10000, 'expired', 0), 'a stopped one does not run');
select ok(not private.subscription_runs(pg_temp.person(4)), 'nor does one that is not there');

-- the switch of the craftsman

select is(
  pg_temp.after(10000, 'active', 5, 20000, true, pg_temp.by(5, 'select public.set_subscription_renewal(false)') || '; select private.renew_subscriptions(now() + interval ''6 days'')'),
  'expired, 5 days, 20000, paid 0', 'a craftsman turns renewal off, and it stops at the end'
);
select is(
  pg_temp.after(10000, 'expired', -5, 20000, false, pg_temp.by(5, 'select public.set_subscription_renewal(true, 10000)')), 'active, a month, 10000, paid 1',
  'turning it on while stopped pays at once'
);
select is(
  pg_temp.after(15000, 'expired', -5, 20000, false, pg_temp.by(5, 'select public.set_subscription_renewal(true, 10000)')), 'price_changed', 'but only the price that they saw'
);
select is(
  pg_temp.after(10000, 'expired', -5, 20000, false, pg_temp.by(5, 'select public.set_subscription_renewal(true)')), 'price_changed', 'and never without having seen one'
);
select is(
  pg_temp.after(15000, 'active', 5, 20000, false, pg_temp.by(5, 'select public.set_subscription_renewal(true, 10000)')), 'active, 5 days, 20000, paid 0', 'before the end there is nothing to pay, so nothing to compare'
);
select is(
  pg_temp.after(10000, 'expired', -5, 0, false, pg_temp.by(5, 'select public.set_subscription_renewal(true)')), 'expired, -5 days, 0, paid 0', 'if there is enough'
);
select is(
  pg_temp.after(10000, 'active', 5, 20000, false, pg_temp.by(5, 'select public.set_subscription_renewal(true)')), 'active, 5 days, 20000, paid 0', 'and before the end it pays nothing'
);
select is(pg_temp.after(10000, 'active', 5, 0, true, pg_temp.by(5, 'select public.set_subscription_renewal(null)')), 'choice_required', 'it is yes or no');
select is(pg_temp.after(10000, 'active', 5, 0, true, pg_temp.by(4, 'select public.set_subscription_renewal(false)')), 'not_allowed', 'a driver has none');
select is(pg_temp.after(10000, 'active', 5, 0, true, pg_temp.by(8, 'select public.set_subscription_renewal(false)')), 'not_allowed', 'a suspended craftsman does nothing');
set local role authenticated;
select pg_temp.sign_in(5);
select throws_ok(
  $$update public.craftsman_subscriptions set ends_at = '2100-01-01'$$, '42501', null, 'nobody writes to the table'
);
reset role;

-- an admin extends it

create function pg_temp.extend(days integer, who integer default 2, n integer default 5) returns text language sql stable as $$
  select pg_temp.by(who, format('select public.extend_subscription(pg_temp.person(%s), pg_temp.midnight(%s))', n, days)) $$;
select is(pg_temp.after(10000, 'active', 3, 4000, true, pg_temp.extend(45)), 'active, 45 days, 4000, paid 0', 'an admin extends a paid month, and takes nothing');
select is(pg_temp.after(10000, 'trial', 3, 0, true, pg_temp.extend(33)), 'trial, 33 days, 0, paid 0', 'and a free period');
select is(pg_temp.after(10000, 'expired', -20, 0, false, pg_temp.extend(10)), 'trial, 10 days, 0, paid 0', 'a stopped one runs again, for free');
select is(
  pg_temp.after(10000, 'active', 0, 10000, true, 'select private.renew_subscriptions(); update public.craftsman_subscriptions set status = ''expired'', ends_at = now() - interval ''5 days'' where craftsman_id = pg_temp.person(5);' || pg_temp.extend(45)),
  'active, 45 days, 0, paid 1', 'and is no free period for somebody who has paid before'
);
select is(pg_temp.after(10000, 'active', 10, 0, true, pg_temp.extend(9)), 'date_invalid', 'it never gets shorter');
select is(pg_temp.after(10000, 'expired', -20, 0, true, pg_temp.extend(0)), 'date_invalid', 'nor ends in the past');
select is(pg_temp.after(10000, 'active', 10, 0, true, pg_temp.extend(400)), 'date_invalid', 'nor more than a year from now');
select is(
  pg_temp.after(10000, 'active', 3, 0, true, pg_temp.extend(33) || ';' || pg_temp.extend(33)), 'active, 33 days, 0, paid 0', 'the answer to the first press got lost'
);
select is(pg_temp.after(10000, 'active', 3, 0, true, pg_temp.extend(33, 2, 4)), 'partner_not_found', 'a driver has no subscription');
select is(pg_temp.after(10000, 'active', 3, 0, true, pg_temp.extend(33, 5)), 'not_allowed', 'a craftsman does not extend it');
select pg_temp.sign_in(2);
set local role authenticated;
select public.extend_subscription(pg_temp.person(7), pg_temp.midnight(50));
-- a second press changes nothing, so the row still shows how it was read.
select public.extend_subscription(pg_temp.person(7), pg_temp.midnight(50));
reset role;
create function pg_temp.is_wallet_locked(n integer) returns boolean language sql as $$
  select coalesce(bool_or('For Update' = any (l.modes)), false) from extensions.pgrowlocks('public.profiles') as l join public.profiles as p on p.ctid = l.locked_row where p.id = pg_temp.person(n) $$;
select ok(pg_temp.is_wallet_locked(7), 'the daily job waits for an admin who extends it');
select pg_temp.sign_in(5);
set local role authenticated;
select public.set_subscription_renewal(true);
reset role;
select ok(pg_temp.is_wallet_locked(5), 'and for a craftsman who turns the switch');
select results_eq(
  'select kind::text, starts_on, ends_on, created_by from public.subscription_periods where craftsman_id = pg_temp.person(7) order by id offset 1',
  $$values ('extended'::text, pg_temp.today() + 40, pg_temp.today() + 49, pg_temp.person(2))$$, 'it is known who extended it'
);

-- the page of the admin

create function pg_temp.groups_of(price integer, status text, days integer, balance integer, renews boolean) returns text language plpgsql as $$
begin
  update public.platform_settings set subscription_cents = price;
  update public.craftsman_subscriptions set ends_at = pg_temp.midnight(200), status = 'trial';
  if balance <> 0 then perform pg_temp.pay(5, balance); end if;
  update public.craftsman_subscriptions as s
  set status = groups_of.status::public.subscription_status, ends_at = pg_temp.midnight(days), renews = groups_of.renews
  where s.craftsman_id = pg_temp.person(5);
  perform pg_temp.sign_in(2);
  raise exception using errcode = 'TS001', message = (
    select coalesce(string_agg(g::text, ' ' order by g), 'none') from unnest(enum_range(null::public.subscription_group)) as g
    where exists (select 1 from public.list_subscriptions(g) as l where l.craftsman_id = pg_temp.person(5))
  );
exception when sqlstate 'TS001' then
  return sqlerrm;
end;
$$;
select is(pg_temp.groups_of(10000, 'active', 20, 0, true), 'running', 'a month with weeks left');
select is(pg_temp.groups_of(10000, 'active', 3, 4000, true), 'follow running', 'three days left and too little money');
select is(pg_temp.groups_of(10000, 'active', 4, 4000, true), 'running', 'four days left');
select is(pg_temp.groups_of(10000, 'active', 3, 10000, true), 'running', 'three days left and enough money');
select is(pg_temp.groups_of(10000, 'active', 3, 4000, false), 'running', 'who turned renewal off wants it to end');
select is(pg_temp.groups_of(10000, 'trial', 3, 0, true), 'follow free', 'the free period too');
select is(pg_temp.groups_of(null, 'trial', 3, 0, true), 'follow free', 'a free period that ends while there is no price');
select is(pg_temp.groups_of(null, 'trial', -60, 0, true), 'follow free', 'or that ended long ago');
select is(pg_temp.groups_of(10000, 'expired', -7, 0, true), 'follow stopped', 'stopped a week ago');
select is(pg_temp.groups_of(10000, 'expired', -8, 0, true), 'stopped', 'stopped before that');

update public.platform_settings set subscription_cents = 10000;
update public.craftsman_subscriptions set status = 'trial', ends_at = pg_temp.midnight(40);
update public.craftsman_subscriptions set status = 'expired', ends_at = pg_temp.midnight(-2) where craftsman_id = pg_temp.person(5);
select pg_temp.pay(5, 4000);
set local role authenticated;
select pg_temp.sign_in(2);
select results_eq(
  $$select name, phone, center_en, trades, status::text, renews, balance_cents from public.list_subscriptions('stopped')$$,
  $$values ('Test 5'::text, '+201000000005'::text, (select name_en from public.centers where slug = 'el-qusiya'),
    (select jsonb_build_array(jsonb_build_object('name_ar', name_ar, 'name_en', name_en)) from public.trades where slug = 'plumber'), 'expired'::text, true, 4000::bigint)$$,
  'an admin reads who it is and what they have'
);
select results_eq(
  'select * from public.subscription_counts()', 'values (1, 0, 2, 1, 0)', 'and how many there are, without those who are suspended'
);
select is_empty($$select 1 from public.list_subscriptions('stopped', 1)$$, 'the list goes on from a number');
reset role;
update public.platform_settings set subscription_cents = null;
update public.craftsman_subscriptions set ends_at = pg_temp.midnight(2) where craftsman_id = pg_temp.person(6);
set local role authenticated;
select is((select unpriced from public.subscription_counts()), 1, 'and for how many the price is urgent');

-- the center and the trades

create function pg_temp.terms(center text, wanted text[], n integer default 7) returns void language sql as $$
  select public.set_craftsman_terms(
    pg_temp.person(n), (select id from public.centers where slug = center), array(select id from public.trades where slug = any (wanted))
  ) $$;
select lives_ok($$select pg_temp.terms('manfalut', '{electrician,plumber,plumber}')$$, 'an admin changes the center and the trades of a craftsman');
select results_eq(
  $$select c.slug, array_agg(t.slug order by t.slug) from public.craftsmen as m join public.centers as c on c.id = m.center_id
    join public.craftsman_trades as mt on mt.craftsman_id = m.profile_id join public.trades as t on t.id = mt.trade_id
    where m.profile_id = pg_temp.person(7) group by c.slug$$,
  $$values ('manfalut', array['electrician', 'plumber'])$$, 'both are stored'
);
select lives_ok($$select pg_temp.terms('manfalut', '{plumber}', 8)$$, 'also of one who is suspended');
select throws_ok($$select pg_temp.terms('manfalut', '{}')$$, 'P0001', 'trades_missing', 'somebody without a trade gets no requests');
select throws_ok($$select pg_temp.terms('nowhere', '{plumber}')$$, 'P0001', 'center_not_available', 'a center that does not exist');
select throws_ok($$select pg_temp.terms('manfalut', '{plumber}', 4)$$, 'P0001', 'partner_not_found', 'a driver has no trades');
select throws_ok($$select pg_temp.terms('manfalut', '{plumber}', 9)$$, 'P0001', 'partner_not_found', 'nor somebody under review');
reset role;
update public.trades set is_active = false where slug in ('electrician', 'painter');
set local role authenticated;
select lives_ok($$select pg_temp.terms('manfalut', '{electrician}')$$, 'a trade that was hidden since stays');
select throws_ok($$select pg_temp.terms('manfalut', '{painter}')$$, 'P0001', 'trades_missing', 'but nobody starts one');

-- who reads and does what

select is((select count(*) from public.subscription_periods where craftsman_id = pg_temp.person(6)), 2::bigint, 'an admin reads the periods');
select pg_temp.sign_in(6);
select is((select count(*) from public.subscription_periods), 2::bigint, 'a craftsman reads the own periods');
select pg_temp.sign_in(1);
select is((select count(*) from public.subscription_periods), 0::bigint, 'a customer reads none');
reset role;
select is(
  (select string_agg(pg_temp.after(10000, 'active', 5, 0, true, pg_temp.by(who, call)), ' ')
   from (values (1), (3), (4), (5)) as w (who),
     (values ($$select * from public.list_subscriptions('follow')$$), ('select * from public.subscription_counts()'),
       ($$select pg_temp.terms('manfalut', '{plumber}')$$)) as c (call)),
  (select string_agg('not_allowed', ' ') from generate_series(1, 12)), 'only an admin lists them or changes a craftsman'
);

-- the function of test-crafts.sql

select ok(
  not has_function_privilege('authenticated', 'public.end_test_subscription(text, integer)', 'execute')
  and not has_function_privilege('anon', 'public.end_test_subscription(text, integer)', 'execute')
  and has_function_privilege('service_role', 'public.end_test_subscription(text, integer)', 'execute'),
  'only the script ends a subscription for a test'
);
create function pg_temp.ends(days integer, phone text default '+201000000005') returns text language sql as $$
  select format('set local role service_role; select public.end_test_subscription(%L, %s); reset role', phone, days) $$;
-- 4000 is in the wallet since the tests above.
select results_eq(
  $$select case_name, left_over from (values
    (1, 'soon', pg_temp.after(10000, 'trial', 40, 0, true, pg_temp.ends(3))),
    (2, 'today, with money', pg_temp.after(10000, 'active', 40, 15000, true, pg_temp.ends(0))),
    (3, 'today, without money', pg_temp.after(10000, 'active', 40, 0, true, pg_temp.ends(0))),
    (4, 'today, without a price', pg_temp.after(null, 'trial', 40, 0, true, pg_temp.ends(0))),
    (5, 'one that has stopped', pg_temp.after(10000, 'expired', -4, 0, true, pg_temp.ends(5))),
    (6, 'twice on a day', pg_temp.after(10000, 'active', 40, 50000, true, pg_temp.ends(0) || ';' || pg_temp.ends(0))),
    (7, 'a customer', pg_temp.after(10000, 'active', 40, 0, true, pg_temp.ends(3, '+201000000001'))),
    (8, 'the past', pg_temp.after(10000, 'active', 40, 0, true, pg_temp.ends(-1)))
  ) as c (n, case_name, left_over) order by n$$,
  $$values ('soon', 'trial, 3 days, 4000, paid 0'), ('today, with money', 'active, a month, 9000, paid 1'), ('today, without money', 'expired, 0 days, 4000, paid 0'),
    ('today, without a price', 'trial, 0 days, 4000, paid 0'), ('one that has stopped', 'trial, 5 days, 4000, paid 0'), ('twice on a day', 'month_is_paid'),
    ('a customer', 'craftsman_not_found'), ('the past', 'days_invalid')$$,
  'the script ends a subscription in some days, or renews it now'
);

select * from finish();
rollback;
