begin;
create extension if not exists pgtap with schema extensions;
select plan(61);

-- 1 registers as a customer, 2 to 4 as partners, 5 asks for admin, 6 tries bad names and codes.
insert into auth.users (id, phone, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000001', '201000000001',
   '{"role": "admin", "status": "active", "full_name": "Mallory", "locale": "ar"}');
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(2, 16) as n
where n <> 14;
insert into auth.users (id) values ('00000000-0000-4000-8000-000000000014');

-- 7 is a valid inviter. 8 to 11 own codes that must not work.
update public.profiles set invite_code = 'ABC234', status = 'active', full_name = 'Inviter' where id = '00000000-0000-4000-8000-000000000007';
update public.profiles set invite_code = 'MERCH2', role = 'merchant', status = 'active', full_name = 'Merchant' where id = '00000000-0000-4000-8000-000000000008';
update public.profiles set invite_code = 'SUSPN2', status = 'suspended', full_name = 'Suspended' where id = '00000000-0000-4000-8000-000000000009';
update public.profiles set invite_code = 'NCMPT2' where id = '00000000-0000-4000-8000-000000000010';
update public.profiles set invite_code = 'ADMNN2', role = 'admin', status = 'active', full_name = 'Admin' where id = '00000000-0000-4000-8000-000000000011';
update public.profiles set invite_code = 'WNCDE2' where id = '00000000-0000-4000-8000-000000000006';

-- 15 was an inviter, and its login is gone. 14 has no phone.
update public.profiles set invite_code = 'DEAD22', status = 'active', full_name = 'Deleted' where id = '00000000-0000-4000-8000-000000000015';
delete from auth.users where id = '00000000-0000-4000-8000-000000000015';

-- who can call what

create temp view private_functions_open_to_service_role as
select p.proname::text collate "default" as name
from pg_proc as p
where p.pronamespace = 'private'::regnamespace
  and has_function_privilege('service_role', p.oid, 'execute');
select results_eq(
  'select name from private_functions_open_to_service_role', array['has_login'], 'service_role executes only has_login in private'
);
select ok(
  not has_function_privilege('anon', 'private.has_login(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.has_login(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.trim_whitespace(text)', 'execute'),
  'anon and authenticated cannot execute the helpers'
);

select ok(
  not has_function_privilege('service_role', 'public.complete_registration(text, public.app_role, public.app_locale, text)', 'execute'),
  'service_role cannot execute complete_registration'
);

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok(
  $$select public.complete_registration('Guest', 'customer', 'ar')$$, '42501', null, 'anon cannot call complete_registration'
);
select throws_ok($$select public.grant_admin('+201000000001')$$, '42501', null, 'anon cannot call grant_admin');
reset role;

set local role authenticated;
set local request.jwt.claims = '';
select throws_ok(
  $$select public.complete_registration('Nobody', 'customer', 'ar')$$, 'P0001', 'not_authenticated', 'no session is refused'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000099", "role": "authenticated"}';
select throws_ok(
  $$select public.complete_registration('Nobody', 'customer', 'ar')$$,
  'P0001', 'not_authenticated', 'a session without a profile is refused'
);

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000014", "role": "authenticated"}';
select throws_ok(
  $$select public.complete_registration('No Phone', 'customer', 'ar')$$,
  'P0001', 'invalid_phone', 'an account without a phone is refused'
);
select results_eq(
  'select status::text, full_name from public.profiles',
  $$values ('incomplete', null::text)$$, 'the account without a phone stays incomplete'
);

-- customer

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  $$select id, role::text, status::text, full_name, locale::text, invited_by
    from public.complete_registration(E' \t منى علي \n', 'customer', 'en')$$,
  $$values ('00000000-0000-4000-8000-000000000001'::uuid, 'customer', 'active', 'منى علي', 'en', null::uuid)$$,
  'a customer becomes active, with a trimmed name, and user metadata is ignored'
);
select results_eq(
  'select role::text, status::text, full_name, locale::text from public.profiles',
  $$values ('customer', 'active', 'منى علي', 'en')$$, 'the customer profile is stored'
);
select throws_ok(
  $$select public.complete_registration('Second', 'merchant', 'ar')$$, 'P0001', 'already_registered', 'registering twice is refused'
);
select results_eq(
  'select role::text, status::text, full_name, locale::text from public.profiles',
  $$values ('customer', 'active', 'منى علي', 'en')$$, 'the second attempt changes nothing'
);
select throws_ok($$select public.grant_admin('+201000000001')$$, '42501', null, 'authenticated cannot call grant_admin');

-- partners

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq(
  $$select role::text, status::text, full_name, locale::text, invited_by
    from public.complete_registration('Shop Owner', 'merchant', 'ar', 'ABC234')$$,
  $$values ('merchant', 'pending', 'Shop Owner', 'ar', null::uuid)$$, 'a merchant is pending, and a valid invite code is ignored'
);
select throws_ok(
  $$select public.complete_registration('Shop Owner', 'customer', 'ar')$$,
  'P0001', 'already_registered', 'a pending partner cannot register again as a customer'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq(
  $$select role::text, status::text, invited_by from public.complete_registration('Driver', 'driver', 'ar', 'ZZZZZZ')$$,
  $$values ('driver', 'pending', null::uuid)$$, 'a driver is pending, and a wrong invite code is ignored'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select results_eq(
  $$select role::text, status::text from public.complete_registration('Craftsman', 'craftsman', 'ar')$$,
  $$values ('craftsman', 'pending')$$, 'a craftsman is pending'
);

-- roles nobody can pick

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select throws_ok(
  $$select public.complete_registration('Mallory', 'admin', 'en')$$, 'P0001', 'role_not_allowed', 'the admin role is refused'
);
select throws_ok(
  $$select public.complete_registration('Mallory', null, 'en')$$, 'P0001', 'role_not_allowed', 'a null role is refused'
);
select results_eq(
  'select role::text, status::text, full_name, locale::text from public.profiles',
  $$values ('customer', 'incomplete', null::text, null::text)$$, 'a refused role changes nothing'
);

-- names

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000006", "role": "authenticated"}';
select throws_ok($$select public.complete_registration('    ', 'customer', 'ar')$$, 'P0001', 'name_invalid', 'a name of spaces is refused');
select throws_ok($$select public.complete_registration(E'\t\n\t', 'customer', 'ar')$$, 'P0001', 'name_invalid', 'a name of tabs and line breaks is refused');
select throws_ok(
  $$select public.complete_registration(E'\u00A0\u00A0', 'customer', 'ar')$$, 'P0001', 'name_invalid', 'a name of no-break spaces is refused'
);
select throws_ok($$select public.complete_registration(' a ', 'customer', 'ar')$$, 'P0001', 'name_invalid', 'a one letter name is refused');
select throws_ok($$select public.complete_registration(null, 'customer', 'ar')$$, 'P0001', 'name_invalid', 'a null name is refused');
select throws_ok(
  $$select public.complete_registration(repeat('a', 81), 'customer', 'ar')$$, 'P0001', 'name_invalid', 'an 81 letter name is refused'
);

-- invite codes

select throws_ok(
  $$select public.complete_registration('Invited', 'customer', 'ar', 'ZZZZZZ')$$,
  'P0001', 'invite_code_not_found', 'an unknown code is refused'
);
select throws_ok(
  $$select public.complete_registration('Invited', 'customer', 'ar', 'MERCH2')$$,
  'P0001', 'invite_code_not_found', 'the code of a merchant is refused'
);
select throws_ok(
  $$select public.complete_registration('Invited', 'customer', 'ar', 'ADMNN2')$$,
  'P0001', 'invite_code_not_found', 'the code of an admin is refused'
);
select throws_ok(
  $$select public.complete_registration('Invited', 'customer', 'ar', 'SUSPN2')$$,
  'P0001', 'invite_code_not_found', 'the code of a suspended customer is refused'
);
select throws_ok(
  $$select public.complete_registration('Invited', 'customer', 'ar', 'NCMPT2')$$,
  'P0001', 'invite_code_not_found', 'the code of an incomplete account is refused'
);
select throws_ok(
  $$select public.complete_registration('Invited', 'customer', 'ar', 'WNCDE2')$$,
  'P0001', 'invite_code_not_found', 'the caller''s own code is refused, because an incomplete account cannot invite'
);
select throws_ok(
  $$select public.complete_registration('Invited', 'customer', 'ar', 'DEAD22')$$,
  'P0001', 'invite_code_not_found', 'the code of an account without a login is refused'
);
select results_eq(
  'select status::text, full_name, invited_by from public.profiles',
  $$values ('incomplete', null::text, null::uuid)$$, 'refused names and codes leave the account incomplete'
);
select results_eq(
  $$select status::text, char_length(full_name), invited_by
    from public.complete_registration(' ' || repeat('a', 80) || ' ', 'customer', 'ar', E'\u00A0 abc234 ')$$,
  $$values ('active', 80, '00000000-0000-4000-8000-000000000007'::uuid)$$,
  'after the errors, a lower case code with spaces works, and so does an 80 letter name'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000012", "role": "authenticated"}';
select results_eq(
  $$select status::text, invited_by from public.complete_registration('No Code', 'customer', 'ar', '')$$,
  $$values ('active', null::uuid)$$, 'an empty code counts as no code'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000013", "role": "authenticated"}';
select results_eq(
  $$select status::text, invited_by from public.complete_registration('Blank Code', 'customer', 'ar', '   ')$$,
  $$values ('active', null::uuid)$$, 'a code of spaces counts as no code'
);

-- locale

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000016", "role": "authenticated"}';
update public.profiles set locale = 'en';
select results_eq(
  $$select status::text, locale::text from public.complete_registration('Has Locale', 'customer', null)$$,
  $$values ('active', 'en')$$, 'a null locale keeps the saved one'
);

-- closed accounts

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000009", "role": "authenticated"}';
select throws_ok(
  $$select public.complete_registration('Back Again', 'customer', 'ar')$$,
  'P0001', 'already_registered', 'a suspended account cannot register its way back'
);
reset role;
update public.profiles set status = 'rejected' where id = '00000000-0000-4000-8000-000000000004';
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select throws_ok(
  $$select public.complete_registration('Back Again', 'customer', 'ar')$$,
  'P0001', 'already_registered', 'a rejected partner cannot register again'
);
reset role;

-- grant_admin

set local role service_role;
set local request.jwt.claims = '{"role": "service_role"}';
select lives_ok($$select public.grant_admin('+201000000001')$$, 'service_role grants admin to an active account');
select results_eq(
  $$select role::text, status::text, full_name from public.profiles where id = '00000000-0000-4000-8000-000000000001'$$,
  $$values ('admin', 'active', 'منى علي')$$, 'the account is an active admin and keeps its name'
);
select lives_ok($$select public.grant_admin('+201000000002')$$, 'service_role grants admin to a pending account');
select results_eq(
  $$select role::text, status::text from public.profiles where id = '00000000-0000-4000-8000-000000000002'$$,
  $$values ('admin', 'active')$$, 'the pending account becomes an active admin'
);
select lives_ok($$select public.grant_admin('+201000000001')$$, 'granting admin again is harmless');
select results_eq(
  $$select id from public.profiles where role = 'admin' and id::text like '00000000-0000-4000-8000-%' order by id$$,
  array[
    '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000011'
  ]::uuid[], 'no other account became an admin'
);
select lives_ok($$select public.grant_admin('+201000000009')$$, 'service_role grants admin to a suspended account');
select results_eq(
  $$select role::text, status::text from public.profiles where id = '00000000-0000-4000-8000-000000000009'$$,
  $$values ('admin', 'active')$$, 'the suspended account becomes an active admin'
);
select throws_ok($$select public.grant_admin('+201099999999')$$, 'P0001', 'profile_not_found', 'an unknown phone is refused');
select throws_ok(
  $$select public.grant_admin('+201000000015')$$, 'P0001', 'profile_not_found', 'an account without a login is refused'
);
select throws_ok($$select public.grant_admin('123')$$, 'P0001', 'invalid_phone', 'a malformed phone is refused');
select throws_ok($$select public.grant_admin('201000000001')$$, 'P0001', 'invalid_phone', 'a phone without a plus is refused');
select throws_ok('select public.grant_admin(null)', 'P0001', 'invalid_phone', 'a null phone is refused');
select throws_ok(
  $$select public.grant_admin('+201000000005')$$, 'P0001', 'registration_incomplete', 'an incomplete account is refused'
);
update public.profiles set full_name = 'Named' where id = '00000000-0000-4000-8000-000000000005';
select throws_ok(
  $$select public.grant_admin('+201000000005')$$,
  'P0001', 'registration_incomplete', 'an incomplete account is refused even when it has a name'
);
select results_eq(
  $$select role::text, status::text from public.profiles where id = '00000000-0000-4000-8000-000000000005'$$,
  $$values ('customer', 'incomplete')$$, 'the refused account is unchanged'
);
reset role;

-- trimming

select is(
  private.trim_whitespace(blank || 'a' || blank || 'b' || blank), 'a' || blank || 'b',
  'every character that javascript trims is removed from both ends only'
)
from (
  select string_agg(chr(n), '' order by n) as blank
  from (
    select generate_series(9, 13) union all select generate_series(8192, 8202)
    union all select unnest(array[32, 160, 5760, 8232, 8233, 8239, 8287, 12288, 65279])
  ) as javascript_whitespace (n)
) as sample;
select is(private.trim_whitespace(E'\u200Bab\u200B'), E'\u200Bab\u200B', 'a character that javascript keeps is kept');
select is(private.trim_whitespace(null), null, 'null stays null');

-- a new admin works at once

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select is(private.has_role('admin'), true, 'the granted admin passes has_role');
reset role;

select * from finish();
rollback;
