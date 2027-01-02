-- what stands under the bell: a line of their own for everybody who was told something.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- 1 is a customer, 2 a merchant, 3 a driver, 4 a craftsman, 5 and 6 admins, 7 a suspended admin, 8 another customer, 9 an admin who left.
create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.id(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 9) as n;
update public.profiles as p
set full_name = 'Person ' || t.n, status = case when t.n = 7 then 'suspended' else 'active' end::public.account_status,
  role = case when t.n in (1, 8) then 'customer' when t.n = 2 then 'merchant' when t.n = 3 then 'driver' when t.n = 4 then 'craftsman' else 'admin' end::public.app_role,
  deleted_at = case when t.n = 9 then now() end
from generate_series(1, 9) as t (n) where p.id = pg_temp.person(t.n);
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents) select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select pg_temp.person(2), pg_temp.person(2), s.id, z.center_id, z.id, 'محل', '01012345678', 'شارع الجيش'
from public.sections as s cross join public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';

create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.person(n), 'role', 'authenticated')::text, true) $$;
-- the code of an error, or "fine".
create function pg_temp.try(command text) returns text language plpgsql as $$
begin
  execute command;
  return 'fine';
exception when others then
  return case when sqlstate = 'P0001' then sqlerrm else sqlstate end;
end;
$$;
-- what somebody sees, the new ones with a star.
create function pg_temp.sees(n integer) returns text language plpgsql as $$
declare
  seen text;
begin
  perform pg_temp.sign_in(n);
  perform set_config('role', 'authenticated', true);
  select coalesce(string_agg(v.kind || case when v.read_at is null then '*' else '' end, ' ' order by v.id), 'nothing') into seen from public.notifications as v;
  perform set_config('role', 'postgres', true);
  return seen;
end;
$$;
create function pg_temp.read(n integer, arguments text) returns text language plpgsql as $$
declare
  answer text;
begin
  perform pg_temp.sign_in(n);
  perform set_config('role', 'authenticated', true);
  answer := pg_temp.try(format('select public.read_notifications(%s)', arguments));
  perform set_config('role', 'postgres', true);
  return answer;
end;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- every kind, once

-- a reward has a number, and everything else a uuid. what waits too long is for every admin.
create function pg_temp.tell(kind private.push_kind, n integer, key text) returns void language sql as $$
  select private.tell(kind, case when kind::text not like 'stuck%' then pg_temp.person(n) end, case when kind = 'reward' then '1' else pg_temp.id(1)::text end, key, interval '1 hour') $$;
select pg_temp.tell(k, 1, 'a') from unnest(enum_range(null::private.push_kind)) as k;
select is(
  (select string_agg(k::text, ' ' order by k) from unnest(enum_range(null::private.push_kind)) as k where k::text not in (select kind from public.notifications)),
  'order_offer job_offer account_rejected', 'an offer has a list of its own, and who is turned down has no bell. everything else is kept'
);
select is(
  (select count(*)::integer from public.notifications where kind not like 'stuck%'), cardinality(enum_range(null::private.push_kind)) - 3 - 4, 'one line for each'
);
select is(
  (select string_agg(distinct profile_id::text, ' ') from public.notifications where kind not like 'stuck%'), pg_temp.person(1)::text, 'for the one whom it is about'
);
select results_eq(
  $$select kind, array_agg(profile_id order by profile_id) from public.notifications where kind like 'stuck%' group by kind order by kind$$,
  $$select k, array[pg_temp.person(5), pg_temp.person(6)] from unnest(array['stuck_answer', 'stuck_craftsman', 'stuck_driver', 'stuck_time']) as k$$,
  'and one for every admin who works, where somebody waits'
);
select pg_temp.tell(k, 1, 'a') from unnest(enum_range(null::private.push_kind)) as k;
select is((select count(*)::integer from public.notifications), cardinality(enum_range(null::private.push_kind)) - 3 - 4 + 8, 'the same event is kept once');

delete from public.notifications;
select private.tell('order_new', null, pg_temp.id(1)::text, 'nobody', interval '1 hour');
select is((select count(*)::integer from public.notifications), 0, 'only what waits is for the admins: anything else without a person is for nobody');
select private.tell('subscription_stopped', pg_temp.person(4), null, 'night', interval '3 days', p_send_after => now() + interval '9 hours');
select is(pg_temp.sees(4), 'subscription_stopped*', 'the bell makes no noise, so it does not wait for the morning');

-- who reads what

delete from public.notifications;
select pg_temp.tell('order_on_way', 1, 'b'), pg_temp.tell('order_new', 2, 'b'), pg_temp.tell('order_given', 3, 'b'), pg_temp.tell('job_given', 4, 'b'), pg_temp.tell('stuck_driver', 5, 'b');
select pg_temp.tell('topup_approved', 7, 'b');
select is(pg_temp.sees(n), expected, format('person %s reads their own and nothing else', n))
from (values (1, 'order_on_way*'), (2, 'order_new*'), (3, 'order_given*'), (4, 'job_given*'), (5, 'stuck_driver*'), (6, 'stuck_driver*'), (8, 'nothing')) as t (n, expected);
select is(pg_temp.sees(7), 'nothing', 'a suspended account reads nothing');
update public.profiles set status = 'active' where id = pg_temp.person(7);
select is(pg_temp.sees(7), 'topup_approved*', 'and finds it once it is back');

set local role anon;
select is(pg_temp.try('select count(*) from public.notifications'), '42501', 'a guest has no list');
select is(pg_temp.try('select public.read_notifications(1)'), '42501', 'and nothing to read');
set local role authenticated;
select pg_temp.sign_in(1);
select is(pg_temp.try($$insert into public.notifications (profile_id, kind) values (pg_temp.person(1), 'reward')$$), '42501', 'nobody tells themselves something');
select is(pg_temp.try('update public.notifications set read_at = now()'), '42501', 'nor changes a line');
select is(pg_temp.try('delete from public.notifications'), '42501', 'nor takes one away');
reset role;

-- what it says

select set_config('request.jwt.claims', '', true);
create function pg_temp.order(n integer) returns void language sql as $$
  insert into public.orders (
    id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address, zone_name_ar, zone_name_en,
    is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
  )
  select pg_temp.id(n), pg_temp.person(1), s.id, s.center_id, s.zone_id, 'منى', s.name, s.phone, s.address, 'الحمراء', 'El Hamra', false, 25200, 25200, 1500
  from public.stores as s where s.id = pg_temp.person(2);
  insert into public.order_payments (order_id, gross_cents, cash_due_cents) values (pg_temp.id(n), 26700, 26700);
$$;
delete from public.notifications;
select pg_temp.order(11);
select is(
  (select to_jsonb(v) - 'id' - 'created_at' from public.notifications as v),
  (select jsonb_build_object(
    'profile_id', pg_temp.person(2), 'kind', 'order_new', 'subject_id', o.id, 'details', jsonb_build_object('number', o.number, 'price_cents', 25200), 'read_at', null
  ) from public.orders as o where o.id = pg_temp.id(11)),
  'the store has the number and the price of a new order, as they were'
);

-- what was read

delete from public.notifications;
select pg_temp.tell('order_accepted', 1, 'c'), pg_temp.tell('order_on_way', 1, 'c'), pg_temp.tell('complaint_answered', 1, 'c'), pg_temp.tell('order_new', 2, 'c'), pg_temp.tell('order_delivered', 1, 'c');
create function pg_temp.line(name text) returns bigint language sql as $$ select v.id from public.notifications as v where v.kind = name $$;
select is(pg_temp.read(1, ''), 'not_allowed', 'a call says what was read');
select is(pg_temp.sees(1), 'order_accepted* order_on_way* complaint_answered* order_delivered*', 'and without it nothing changes');
select is(pg_temp.read(1, format('p_ids => array[%s, %s]::bigint[]', pg_temp.line('order_on_way'), pg_temp.line('order_new'))), 'fine', 'some lines');
select is(pg_temp.sees(1), 'order_accepted* order_on_way complaint_answered* order_delivered*', 'are those lines');
select is(pg_temp.sees(2), 'order_new*', 'and never that of somebody else');
update public.notifications set read_at = now() - interval '1 day' where kind = 'order_on_way';
select is(pg_temp.read(1, pg_temp.line('complaint_answered')::text), 'fine', 'everything up to a line');
select is(pg_temp.sees(1), 'order_accepted order_on_way complaint_answered order_delivered*', 'is not what came after it');
select is(pg_temp.read(1, '9223372036854775807'), 'fine', 'everything there is');
select is(pg_temp.sees(1) || ', ' || pg_temp.sees(2), 'order_accepted order_on_way complaint_answered order_delivered, order_new*', 'is still only their own');
select is((select read_at from public.notifications where kind = 'order_on_way'), now() - interval '1 day', 'what was read before keeps its time');
update public.profiles set status = 'suspended' where id = pg_temp.person(2);
select is(pg_temp.read(2, '9223372036854775807'), 'not_allowed', 'a suspended account reads nothing, here neither');
update public.profiles set status = 'active' where id = pg_temp.person(2);

-- what is old leaves

delete from public.notifications;
insert into public.notifications (profile_id, kind, created_at)
values (pg_temp.person(1), 'month', now() - interval '31 days'), (pg_temp.person(1), 'weeks', now() - interval '29 days'), (pg_temp.person(9), 'left', now()), (pg_temp.person(99), 'nobody', now());
select private.forget_notifications();
select is((select string_agg(kind, ' ') from public.notifications), 'weeks', 'the bell remembers a month, and nobody who is gone');
select is((select schedule || ' ' || command from cron.job where jobname = 'forget-notifications'), '30 1 * * * select private.forget_notifications()', 'every night, in a job of its own');

-- whatever breaks, the work goes on

select is_empty(
  $$select conname from pg_constraint where conrelid = 'public.notifications'::regclass and contype = 'f'$$,
  'no foreign key: it would lock the profile of a store inside the order of a customer'
);
delete from public.notifications;
delete from private.push_messages;
-- the id of a reward is a number.
select private.tell('reward', pg_temp.person(1), 'none', 'broken', interval '1 hour');
select is((select count(*)::integer from private.push_messages), 1, 'a line whose words cannot be read does not take the notification with it');
delete from private.push_messages;
alter table public.notifications add constraint broken check (false) not valid;
select pg_temp.sign_in(2);
set local role authenticated;
select is(pg_temp.try(format('select public.accept_order(%L, 20)', pg_temp.id(11))), 'fine', 'a store accepts while the bell is broken');
reset role;
select is((select status::text from public.orders where id = pg_temp.id(11)), 'accepted', 'the order goes on');
select is((select string_agg(kind::text, ' ' order by kind) from private.push_messages), 'order_offer order_accepted', 'and so do the notifications of the devices');
select is((select count(*)::integer from public.notifications), 0, 'only the bell does not know');

select * from finish();
rollback;
