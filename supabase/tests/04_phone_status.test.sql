begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 6) as n;
update public.profiles set status = 'active', full_name = 'Active' where id = '00000000-0000-4000-8000-000000000002';
update public.profiles set status = 'suspended', full_name = 'Suspended' where id = '00000000-0000-4000-8000-000000000003';
update public.profiles set role = 'driver', status = 'pending', full_name = 'Pending' where id = '00000000-0000-4000-8000-000000000004';
update public.profiles set role = 'driver', status = 'rejected', full_name = 'Rejected' where id = '00000000-0000-4000-8000-000000000005';
update public.profiles set status = 'active', full_name = 'Deleted' where id = '00000000-0000-4000-8000-000000000006';
delete from auth.users where id = '00000000-0000-4000-8000-000000000006';

-- who can touch what

create temp view api_roles as
select unnest(array['anon', 'authenticated', 'service_role']) as role;

select is_empty(
  $$select role from api_roles
    where has_table_privilege(role, 'private.phone_status_requests', 'select, insert, update, delete, truncate, references, trigger')
      or has_any_column_privilege(role, 'private.phone_status_requests', 'select, insert, update, references')$$,
  'no api role can touch the request log'
);
select is_empty(
  $$select role from api_roles
    where has_function_privilege(role, 'private.request_ip()', 'execute')
      or has_function_privilege(role, 'private.phone_status_count(inet, timestamptz)', 'execute')$$,
  'no api role can call the helpers of phone_status'
);
select results_eq(
  $$select role from api_roles
    where has_function_privilege(role, 'public.phone_status(text)', 'execute') order by role$$,
  array['anon', 'authenticated'], 'anon and authenticated can call phone_status'
);

-- answers, as a guest. nothing here sends a header.

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is(public.phone_status('+201099999999'), 'new', 'an unknown phone is new');
select is(public.phone_status('+201000000001'), 'new', 'an incomplete account is new');
select is(public.phone_status('+201000000002'), 'registered', 'an active account is registered');
select is(public.phone_status('+201000000003'), 'registered', 'a suspended account is registered');
select is(public.phone_status('+201000000004'), 'registered', 'a pending account is registered');
select is(public.phone_status('+201000000005'), 'registered', 'a rejected account is registered');
select is(public.phone_status('+201000000006'), 'new', 'the phone of a deleted login is new');

select throws_ok($$select public.phone_status('123')$$, 'P0001', 'invalid_phone', 'a short phone is refused');
select throws_ok('select public.phone_status(null)', 'P0001', 'invalid_phone', 'a null phone is refused');
select throws_ok($$select public.phone_status('')$$, 'P0001', 'invalid_phone', 'an empty phone is refused');
select throws_ok($$select public.phone_status('201000000002')$$, 'P0001', 'invalid_phone', 'a phone without a plus is refused');
select throws_ok($$select public.phone_status('+201300000002')$$, 'P0001', 'invalid_phone', 'an unknown operator is refused');
select throws_ok($$select public.phone_status('+2010000000021')$$, 'P0001', 'invalid_phone', 'an extra digit is refused');
select throws_ok(
  $$select public.phone_status(E'+201000000002\n')$$, 'P0001', 'invalid_phone', 'a line break after the phone is refused'
);
select throws_ok($$select public.phone_status('+14155550123')$$, 'P0001', 'invalid_phone', 'a foreign phone is refused');

-- the data api lets a caller cast the result. a cast that fails after the call would uncount it.

select throws_ok(
  $$select public.phone_status('+201000000002')::integer$$, '42846', null, 'casting the answer is refused before the function runs'
);

-- the limit, for one ipv4

set local request.headers = '{"cf-connecting-ip": "203.0.113.7"}';
select is(
  (select count(public.phone_status('+201000000002')) from generate_series(1, 60)), 60::bigint, '60 calls from one ip are allowed'
);
select throws_ok(
  $$select public.phone_status('+201000000002')$$, 'P0001', 'too_many_requests', 'the 61st call is refused'
);
select throws_ok(
  $$select public.phone_status('+201099999999')$$, 'P0001', 'too_many_requests', 'another phone does not avoid the limit'
);
set local role authenticated;
select throws_ok(
  $$select public.phone_status('+201000000002')$$, 'P0001', 'too_many_requests', 'signing in does not avoid the limit'
);
set local role anon;
set local request.headers = '{"cf-connecting-ip": "203.0.113.8"}';
select is(public.phone_status('+201000000002'), 'registered', 'another ip has its own limit');

-- the limit, for one ipv6 network

set local request.headers = '{"cf-connecting-ip": "2001:db8:1:2::1"}';
select is(
  (select count(public.phone_status('+201000000002')) from generate_series(1, 60)), 60::bigint, '60 calls from one ipv6 are allowed'
);
set local request.headers = '{"cf-connecting-ip": "2001:db8:1:2:ffff::9"}';
select throws_ok(
  $$select public.phone_status('+201000000002')$$, 'P0001', 'too_many_requests', 'the same /64 shares the limit'
);
set local request.headers = '{"cf-connecting-ip": "2001:db8:1:3::1"}';
select is(public.phone_status('+201000000002'), 'registered', 'another /64 has its own limit');
reset role;

select results_eq(
  'select ip, count(*) from private.phone_status_requests group by ip order by ip',
  $$values
    ('203.0.113.7'::inet, 60::bigint), ('203.0.113.8'::inet, 1::bigint),
    ('2001:db8:1:2::/64'::inet, 60::bigint), ('2001:db8:1:3::/64'::inet, 1::bigint)$$,
  'allowed calls are counted by ipv4 address and ipv6 network, refused calls are not'
);

-- the window

update private.phone_status_requests set requested_at = now() - interval '9 minutes 59 seconds' where ip = '203.0.113.7';
set local role anon;
set local request.headers = '{"cf-connecting-ip": "203.0.113.7"}';
select throws_ok(
  $$select public.phone_status('+201000000002')$$, 'P0001', 'too_many_requests', 'calls under 10 minutes old still count'
);
reset role;
update private.phone_status_requests set requested_at = now() - interval '10 minutes';
set local role anon;
select is(public.phone_status('+201000000002'), 'registered', 'calls 10 minutes old do not count');
reset role;
select is(
  (select count(*) from private.phone_status_requests), 23::bigint,
  'one call removes at most 100 of the 122 expired rows'
);
set local role anon;
set local request.headers = '';
select is(public.phone_status('+201000000002'), 'registered', 'a call without an ip is answered');
reset role;
select results_eq(
  'select ip, count(*) from private.phone_status_requests group by ip',
  $$values ('203.0.113.7'::inet, 1::bigint)$$, 'expired rows of every ip are removed, and rows in the window stay'
);

-- without a usable ip there is no limit and no error

delete from private.phone_status_requests;
set local role anon;
set local request.headers = '';
select is(
  (select count(public.phone_status('+201000000002')) from generate_series(1, 61)), 61::bigint, 'no headers: no limit'
);
set local request.headers = '{"x-forwarded-for": "203.0.113.7", "x-real-ip": "203.0.113.7"}';
select is(
  (select count(public.phone_status('+201000000002')) from generate_series(1, 61)), 61::bigint, 'no cf-connecting-ip: no limit'
);
set local request.headers = '{"cf-connecting-ip": ""}';
select is(
  (select count(public.phone_status('+201000000002')) from generate_series(1, 61)), 61::bigint, 'an empty ip: no limit'
);
set local request.headers = '{"cf-connecting-ip": "not an ip"}';
select is(
  (select count(public.phone_status('+201000000002')) from generate_series(1, 61)), 61::bigint, 'a malformed ip: no limit'
);
set local request.headers = '{"cf-connecting-ip": null}';
select is(public.phone_status('+201000000002'), 'registered', 'a null ip is not an error');
set local request.headers = '{"cf-connecting-ip": "203.0.113.7, 203.0.113.8"}';
select is(public.phone_status('+201000000002'), 'registered', 'a list of ips is not an error');
set local request.headers = '{"cf-connecting-ip": "203.0.113.7\u0000"}';
select is(public.phone_status('+201000000002'), 'registered', 'a null character is not an error');
set local request.headers = 'not json';
select is(public.phone_status('+201000000002'), 'registered', 'headers that are not json are not an error');
set local request.headers = '["cf-connecting-ip"]';
select is(public.phone_status('+201000000002'), 'registered', 'headers that are not an object are not an error');
reset role;
select is_empty('select ip from private.phone_status_requests', 'calls without a usable ip are not counted');

-- a bad phone is refused before the limit

set local role anon;
set local request.headers = '{"cf-connecting-ip": "203.0.113.7"}';
select throws_ok($$select public.phone_status('123')$$, 'P0001', 'invalid_phone', 'a bad phone with an ip is still invalid_phone');
reset role;

do $$
declare answer text;
begin
  raise warning 'PROBE json path: %', to_jsonb('registered'::public.phone_state) ->> 0;
  begin
    select (to_jsonb(public.phone_status('+201000000002')) ->> 0)::integer::text into answer;
    raise warning 'PROBE cast: %', answer;
  exception when others then raise warning 'PROBE cast: % %', sqlstate, sqlerrm;
  end;
  begin
    select (to_jsonb(public.phone_status('+201000000001')) ->> 0 like 'ne\')::text into answer;
    raise warning 'PROBE like new: %', answer;
  exception when others then raise warning 'PROBE like new: % %', sqlstate, sqlerrm;
  end;
  begin
    select (to_jsonb(public.phone_status('+201000000002')) ->> 0 like 'ne\')::text into answer;
    raise warning 'PROBE like registered: %', answer;
  exception when others then raise warning 'PROBE like registered: % %', sqlstate, sqlerrm;
  end;
end;
$$;

select * from finish();
rollback;
