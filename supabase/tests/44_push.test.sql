-- the devices that want notifications, the line of messages, and what an edge function takes from it.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists pgrowlocks with schema extensions;
select plan(60);

-- 1 is a customer, 2 a merchant, 3 an admin, 4 and 5 drivers who applied. 6 left before choosing a name.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 6) as n;
update public.profiles as p
set full_name = t.name, role = t.role::public.app_role, status = t.status::public.account_status, locale = t.locale::public.app_locale
from (values
  (1, 'منى علي', 'customer', 'active', 'ar'), (2, 'Merchant', 'merchant', 'active', 'en'), (3, 'Admin', 'admin', 'active', null),
  (4, 'محمود سيد', 'driver', 'pending', null), (5, 'حسن علي', 'driver', 'pending', 'en')
) as t (n, name, role, status, locale)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
-- each sign-in is a session of its own.
create function pg_temp.session(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-b000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.sign_in(n integer, session integer default null) returns void language plpgsql security definer as $$
begin
  insert into auth.sessions (id, user_id) values (pg_temp.session(coalesce(session, n)), pg_temp.person(n)) on conflict (id) do nothing;
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', pg_temp.person(n), 'role', 'authenticated', 'session_id', pg_temp.session(coalesce(session, n)))::text, true);
end;
$$;
create function pg_temp.endpoint(name text) returns text language sql immutable as $$ select 'https://fcm.googleapis.com/fcm/send/' || name $$;
create function pg_temp.save(name text) returns void language sql as $$
  select public.save_push_device(pg_temp.endpoint(name), repeat('B', 87), repeat('a', 22)) $$;
-- the code of an error, or "fine".
create function pg_temp.try(command text) returns text language plpgsql as $$
begin
  execute command;
  return 'fine';
exception when others then
  return case when sqlstate = 'P0001' then sqlerrm else sqlstate end;
end;
$$;
-- who a message goes to: the ends of the addresses.
create function pg_temp.take() returns text language sql as $$
  select coalesce(string_agg(format('%s %s', t.kind, substring(t.endpoint from '[^/]+$')), ', ' order by t.kind, t.endpoint), 'nothing')
  from public.take_push_messages() as t $$;
create function pg_temp.devices() returns text language sql as $$
  select coalesce(string_agg(substring(d.endpoint from '[^/]+$'), ', ' order by d.endpoint), 'none') from private.push_devices as d $$;

grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

-- who may do what

set local role anon;
select is(pg_temp.try($$select pg_temp.save('guest')$$), '42501', 'a guest has no device');
select is(pg_temp.try($$select public.forget_push_device('x')$$), '42501', 'and none to forget');
set local role authenticated;
select pg_temp.sign_in(3);
select is(pg_temp.try('select * from public.take_push_messages()'), '42501', 'not even an admin takes messages');
select is(pg_temp.try($$select public.forget_push_devices('{}')$$), '42501', 'nor forgets the devices of others');
select is(pg_temp.try($$select public.configure_push('https://a.test', repeat('a', 32))$$), '42501', 'nor sends them elsewhere');
select is(pg_temp.try('select count(*) from private.push_devices'), '42501', 'an address is a secret: nobody reads the devices');
select is(pg_temp.try('select count(*) from private.push_messages'), '42501', 'nor the messages');
select is(pg_temp.try('select count(*) from private.push_deliveries'), '42501', 'nor who got them');
select is(pg_temp.try('select private.start_push()'), '42501', 'nor starts the sending');
select is(
  pg_temp.try($$select private.tell('account_approved', pg_temp.person(1), 'x', 'x', interval '1 hour')$$), '42501', 'nor writes a message'
);

-- a device

select pg_temp.sign_in(1);
select is(pg_temp.try(format('select public.save_push_device(%L, %L, %L)', address, repeat('B', 87), repeat('a', 22))), 'push_device_invalid', address)
from unnest(array[
  'https://evil.test/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x', 'https://fcm.googleapis.com:8443/x',
  'https://me@fcm.googleapis.com/x', 'https://evil.test/https://fcm.googleapis.com/x', 'https://googleapis.com.evil/x'
]) as address;
select is(
  pg_temp.try(format('select public.save_push_device(%L, %L, %L)', pg_temp.endpoint('x'), repeat('B', 86), repeat('a', 22))), 'push_device_invalid', 'a key that is too short'
);
select is(
  pg_temp.try(format('select public.save_push_device(%L, %L, %L)', pg_temp.endpoint('x'), repeat('B', 87), 'a b')), 'push_device_invalid', 'and a secret that is none'
);
select is(pg_temp.try('select public.save_push_device(null, null, null)'), 'push_device_invalid', 'nothing is no device');
select is(pg_temp.try(format('select public.save_push_device(%L, %L, %L)', address, repeat('B', 87), repeat('a', 22))), 'fine', address)
from unnest(array[
  'https://jmt17.google.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/b', 'https://web.push.apple.com/c',
  'https://wns2-by3p.notify.windows.com/w/?token=d'
]) as address;
select public.forget_push_device(address) from unnest(array[
  'https://jmt17.google.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/b', 'https://web.push.apple.com/c',
  'https://wns2-by3p.notify.windows.com/w/?token=d'
]) as address;

select pg_temp.save('phone'), pg_temp.save('phone');
reset role;
select is(pg_temp.devices(), 'phone', 'the same device twice is one, and forgotten ones are gone');
set local role authenticated;
select pg_temp.sign_in(2);
select public.forget_push_device(pg_temp.endpoint('phone'));
reset role;
select is(pg_temp.devices(), 'phone', 'nobody forgets the device of somebody else');
set local role authenticated;
select pg_temp.save('phone');
reset role;
select is((select profile_id from private.push_devices), pg_temp.person(2), 'somebody else signed in on the device, and it is theirs now');
set local role authenticated;
select pg_temp.sign_in(6);
select is(pg_temp.try($$select pg_temp.save('phone')$$), 'not_allowed', 'an account that is not finished has nothing to hear');
select pg_temp.sign_in(1);
select pg_temp.save('d' || lpad(n::text, 2, '0')) from generate_series(1, 10) as n;
reset role;
-- the seventh has not been seen for the longest time.
update private.push_devices set seen_at = now() - case when endpoint like '%d07' then interval '2 days' else interval '1 day' end;
set local role authenticated;
select pg_temp.save('d11');
reset role;
select is(
  (select string_agg(substring(endpoint from '[^/]+$'), ' ' order by endpoint) from private.push_devices where profile_id = pg_temp.person(1)),
  'd01 d02 d03 d04 d05 d06 d08 d09 d10 d11', 'ten devices are enough, and the one that was not seen the longest goes'
);
delete from private.push_devices;
update public.profiles set status = 'suspended' where id = pg_temp.person(1);
set local role authenticated;
select is(pg_temp.try($$select pg_temp.save('phone')$$), 'not_allowed', 'nor has a suspended one');
reset role;
update public.profiles set status = 'active' where id = pg_temp.person(1);

-- messages. an approval is the first thing that is told.

set local role authenticated;
select pg_temp.sign_in(1); select pg_temp.save('mona');
select pg_temp.sign_in(4); select pg_temp.save('mahmoud-phone');
select pg_temp.sign_in(4, 40); select pg_temp.save('mahmoud-laptop');
select pg_temp.sign_in(5); select pg_temp.save('hassan');
reset role;
select is(pg_temp.take(), 'nothing', 'a new device hears nothing old');

insert into public.partner_applications (profile_id, submitted_at) select pg_temp.person(n), now() from generate_series(4, 5) as n;
insert into public.drivers (profile_id, center_id) select pg_temp.person(n), c.id from generate_series(4, 5) as n, public.centers as c where c.slug = 'el-qusiya';

set local role authenticated;
select pg_temp.sign_in(3);
select public.review_partner(pg_temp.person(4), now(), true);
select public.review_partner(pg_temp.person(5), now(), false, 'الصورة مش واضحة');
reset role;
set local role service_role;
select is(
  pg_temp.take(), 'account_approved mahmoud-laptop, account_approved mahmoud-phone, account_rejected hassan',
  'each device of each of them is told, also of whoever was turned down, and nobody else'
);
select is(pg_temp.take(), 'nothing', 'and only once');
reset role;

-- what the edge function gets

select private.tell('account_approved', pg_temp.person(n), 'about', 'details', interval '1 hour') from unnest(array[1, 4]) as n;
set local role service_role;
select results_eq(
  $$select substring(endpoint from '[^/]+$') collate "default", p256dh collate "default", auth collate "default", locale::text, role::text, kind collate "default",
    subject_id collate "default", details, seconds_left from public.take_push_messages() order by 1$$,
  $$values
    ('mahmoud-laptop'::text, repeat('B', 87), repeat('a', 22), 'ar'::text, 'driver'::text, 'account_approved'::text, 'about'::text, '{}'::jsonb, 3600),
    ('mahmoud-phone', repeat('B', 87), repeat('a', 22), 'ar', 'driver', 'account_approved', 'about', '{}', 3600),
    ('mona', repeat('B', 87), repeat('a', 22), 'ar', 'customer', 'account_approved', 'about', '{}', 3600)$$,
  'where to, in which language, for whom, and for how long. who chose no language gets the one of the site'
);
reset role;
update public.app_settings set default_locale = 'en';
select private.tell('account_approved', pg_temp.person(4), 'about', 'english', interval '1 hour');
select results_eq(
  'select distinct locale::text from public.take_push_messages()', array['en'], 'also when an admin changes that one'
);

-- twice, late and early

select private.tell('account_approved', pg_temp.person(1), 'about', 'twice', interval '1 hour') from generate_series(1, 3);
select is(pg_temp.take(), 'account_approved mona', 'an event that is written again is the same event');
select private.tell('account_approved', pg_temp.person(1), 'about', 'twice', interval '1 hour');
select is(pg_temp.take(), 'nothing', 'also after it was sent');
select private.tell('account_approved', pg_temp.person(1), 'about', 'old', interval '-1 second');
select is(pg_temp.take(), 'nothing', 'old news is no news');
select private.tell('account_approved', pg_temp.person(1), 'about', 'early', interval '1 hour', p_send_after => now() + interval '1 minute');
select is(pg_temp.take(), 'nothing', 'something for later waits');
update private.push_messages set send_after = now() where key like '%early';
select is(pg_temp.take(), 'account_approved mona', 'until it is time');

-- who is gone

update private.push_devices set session_id = pg_temp.session(1) where endpoint like '%hassan';
update public.profiles set status = 'active' where id = pg_temp.person(5);
select private.tell('account_approved', pg_temp.person(5), 'about', 'another session', interval '1 hour');
select is(pg_temp.take(), 'nothing', 'the sign-in of somebody else does not count');
update public.profiles set deleted_at = now() where id = pg_temp.person(1);
select private.tell('account_approved', pg_temp.person(1), 'about', 'deleted', interval '1 hour');
select is(pg_temp.take(), 'nothing', 'a deleted account hears nothing');
update public.profiles set deleted_at = null where id = pg_temp.person(1);

select private.tell('account_approved', pg_temp.person(4), 'about', 'signed out', interval '1 hour');
delete from auth.sessions where id = pg_temp.session(40);
select is(pg_temp.take(), 'account_approved mahmoud-phone', 'a device that was signed out hears nothing, whatever it told us');
select private.tell('account_approved', pg_temp.person(4), 'about', 'expired', interval '1 hour');
update auth.sessions set not_after = now() - interval '1 second' where id = pg_temp.session(4);
select is(pg_temp.take(), 'nothing', 'nor one whose session is over');
update auth.sessions set not_after = null where id = pg_temp.session(4);
select private.tell('account_approved', pg_temp.person(4), 'about', 'suspended', interval '1 hour');
update public.profiles set status = 'suspended' where id = pg_temp.person(4);
select is(pg_temp.take(), 'nothing', 'nor a suspended account, whatever happened before');
update public.profiles set status = 'active' where id = pg_temp.person(4);

set local role service_role;
select public.forget_push_devices(array(select device_id from public.take_push_messages()));
reset role;
select is(pg_temp.devices(), 'hassan, mahmoud-laptop, mahmoud-phone, mona', 'nothing is forgotten for nothing');
select public.forget_push_devices(array(select id from private.push_devices where endpoint like '%mona'));
select is(pg_temp.devices(), 'hassan, mahmoud-laptop, mahmoud-phone, mona', 'google may call a new address dead by mistake, so a new one stays');
update private.push_devices set created_at = now() - interval '61 minutes' where endpoint like '%mona';
-- the site saves it again at every visit, which makes it no newer.
set local role authenticated;
select pg_temp.sign_in(1);
select pg_temp.save('mona');
reset role;
select public.forget_push_devices(array(select id from private.push_devices where endpoint like '%mona'));
select is(pg_temp.devices(), 'hassan, mahmoud-laptop, mahmoud-phone', 'a dead address is forgotten');

-- the call

select is((select count(*)::integer from net.http_request_queue where url like '%/send-push'), 0, 'without a configuration nobody is called');
set local role service_role;
select is(pg_temp.try($$select public.configure_push('http://a.test', repeat('a', 32))$$), 'invalid_configuration', 'the secret does not cross a network in the clear');
select is(pg_temp.try($$select public.configure_push('https://a.test', 'short')$$), 'invalid_configuration', 'nor is it easy to guess');
select public.configure_push('https://a.test', repeat('b', 32));
select public.configure_push('https://push.test', repeat('a', 32));
reset role;
select private.tell('account_approved', pg_temp.person(4), 'about', 'later', interval '1 hour', p_send_after => now() + interval '1 hour');
select is((select count(*)::integer from net.http_request_queue where url like '%/send-push'), 0, 'nor for something that has to wait');
select private.tell('account_approved', pg_temp.person(4), 'about', 'call ' || n, interval '1 hour') from generate_series(1, 3) as n;
select results_eq(
  $$select url collate "default", headers ->> 'x-push-secret', convert_from(body, 'utf8') collate "default" from net.http_request_queue where url like '%/send-push'$$,
  $$values ('https://push.test/functions/v1/send-push'::text, repeat('a', 32), '{}'::text)$$,
  'one call for a whole transaction, and it says nothing but that there is something'
);

-- nobody waits for a message, and no message for another one

select is_empty(
  $$select conname from pg_constraint where conrelid = 'private.push_messages'::regclass and contype = 'f'$$,
  'a message points to nobody: a foreign key would lock the profile of a store inside the order of a customer'
);
delete from private.push_messages;
insert into private.push_messages (kind, profile_id, subject_id, key, send_after, expires_at)
values ('order_new', pg_temp.person(4), 'no order', 'broken', now(), now() + interval '1 hour');
select private.tell('account_approved', pg_temp.person(4), 'about', 'after the broken one', interval '1 hour');
select is(pg_temp.take(), 'account_approved mahmoud-phone', 'a message that cannot be read does not stop those behind it');
select is(pg_temp.take(), 'nothing', 'and is not tried for ever');

-- whatever breaks, the work goes on

delete from private.push_messages;
update public.partner_applications set reviewed_at = null, reviewed_by = null, rejection_reason = null;
update public.profiles set status = 'pending' where id in (pg_temp.person(4), pg_temp.person(5));
create or replace function private.start_push() returns void language plpgsql as $$ begin raise exception 'broken'; end $$;
set local role authenticated;
select pg_temp.sign_in(3);
select is(pg_temp.try('select public.review_partner(pg_temp.person(4), now(), true)'), 'fine', 'an approval does not need the edge function');
reset role;
select is((select count(*)::integer from private.push_messages), 1, 'and its message waits for the next try');
alter table private.push_messages add constraint broken check (false) not valid;
set local role authenticated;
select is(pg_temp.try('select public.review_partner(pg_temp.person(5), now(), true)'), 'fine', 'nor the line of messages');
reset role;
select is((select status::text from public.profiles where id = pg_temp.person(5)), 'active', 'the account is approved all the same');

select * from finish();
rollback;
