begin;
create extension if not exists pgtap with schema extensions;
select plan(49);

-- 1 and 2 are customers, 3 becomes an active admin, 4 a suspended admin.
insert into auth.users (id, phone, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000001', '201000000001',
   '{"role": "admin", "status": "active", "full_name": "Mallory"}');
insert into auth.users (id, phone) values
  ('00000000-0000-4000-8000-000000000002', '201000000002'),
  ('00000000-0000-4000-8000-000000000003', '201000000003'),
  ('00000000-0000-4000-8000-000000000004', '201000000004');

-- a new login creates a profile

select is(
  (select phone from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  '+201000000001', 'the profile stores the phone with a plus'
);
select is(
  (select role::text from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  'customer', 'role in user metadata is ignored'
);
select is(
  (select status::text from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  'incomplete', 'status in user metadata is ignored'
);
select is(
  (select full_name from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  null, 'name in user metadata is ignored'
);
select matches(
  (select invite_code from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$', 'the invite code has 6 readable characters'
);

-- the same seed repeats the first code, so the second insert has to retry.
select setseed(0.5);
insert into auth.users (id) values ('00000000-0000-4000-8000-000000000005');
select setseed(0.5);
select is(
  (
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::integer, 1), '')
    from generate_series(1, 6)
  ),
  (select invite_code from public.profiles where id = '00000000-0000-4000-8000-000000000005'),
  'the seeded generator starts with a code that is already taken'
);
select setseed(0.5);
select lives_ok(
  $$insert into auth.users (id) values ('00000000-0000-4000-8000-000000000006')$$,
  'a repeated invite code is retried'
);
select isnt(
  (select invite_code from public.profiles where id = '00000000-0000-4000-8000-000000000006'),
  (select invite_code from public.profiles where id = '00000000-0000-4000-8000-000000000005'),
  'the retry gives another invite code'
);

-- the phone follows the login

update auth.users set phone = '201000000011' where id = '00000000-0000-4000-8000-000000000001';
select is(
  (select phone from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  '+201000000011', 'a changed phone reaches the profile'
);
update auth.users set phone = '' where id = '00000000-0000-4000-8000-000000000001';
select is(
  (select phone from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  null, 'an empty phone becomes null'
);
update auth.users set phone = 'q7Zk_scrambled0' where id = '00000000-0000-4000-8000-000000000001';
select is(
  (select phone from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  null, 'a phone scrambled by a soft delete becomes null'
);
update auth.users set phone = '201000000001' where id = '00000000-0000-4000-8000-000000000001';

update public.profiles set updated_at = '2000-01-01' where id = '00000000-0000-4000-8000-000000000001';
select is(
  (select updated_at from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  now(), 'every update sets updated_at'
);

update public.profiles set role = 'admin', status = 'active', full_name = 'Active Admin' where id = '00000000-0000-4000-8000-000000000003';
update public.profiles set role = 'admin', status = 'suspended', full_name = 'Suspended Admin' where id = '00000000-0000-4000-8000-000000000004';

-- who can call what

select ok(not has_schema_privilege('anon', 'private', 'usage'), 'anon cannot use schema private');
select ok(
  not has_function_privilege('anon', 'private.has_role(public.app_role)', 'execute'),
  'anon cannot execute has_role'
);
select ok(
  not has_function_privilege('authenticated', 'private.sync_profile_from_auth_user()', 'execute')
  and not has_function_privilege('authenticated', 'private.set_updated_at()', 'execute'),
  'authenticated cannot execute the trigger functions'
);
select ok(
  has_table_privilege('service_role', 'public.profiles', 'select')
  and not has_table_privilege('service_role', 'public.profiles', 'insert, update, delete, truncate'),
  'service_role reads profiles, with no privilege to write whole rows'
);

-- guest

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select id from public.profiles', '42501', null, 'anon cannot read profiles');
reset role;

-- service_role

set local role service_role;
set local request.jwt.claims = '{"role": "service_role"}';
select lives_ok(
  $$update public.profiles set role = 'merchant', status = 'pending', full_name = 'Shop Owner', locale = 'ar'
    where id = '00000000-0000-4000-8000-000000000002'$$,
  'service_role updates role, status, name and locale'
);
select throws_ok($$update public.profiles set phone = null$$, '42501', null, 'service_role cannot change phone');
select throws_ok($$update public.profiles set invite_code = 'ABCDEF'$$, '42501', null, 'service_role cannot change invite_code');
reset role;

-- customer

set local role authenticated;
set local request.jwt.claims = '';
select is(private.has_role('customer'), false, 'has_role is false, not null, without a session');
select is_empty('select id from public.profiles', 'no session sees no profile');

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  'select id from public.profiles',
  array['00000000-0000-4000-8000-000000000001'::uuid], 'a user sees only their own profile'
);
select is(private.has_role('customer'), false, 'has_role is false while the account is incomplete');
select lives_ok('update public.profiles set full_name = null', 'an incomplete profile may have no name');
select results_eq(
  $$update public.profiles set full_name = 'منى علي', locale = 'en' returning full_name, locale::text$$,
  $$values ('منى علي', 'en')$$, 'a user updates their own name and locale, and no other row'
);
select throws_ok($$update public.profiles set full_name = ' a '$$, '23514', null, 'a one letter name is rejected');
select throws_ok($$update public.profiles set full_name = repeat('a', 81)$$, '23514', null, 'an 81 letter name is rejected');
select is_empty(
  $$update public.profiles set full_name = 'Mallory' where id = '00000000-0000-4000-8000-000000000002' returning id$$,
  'a user cannot update another profile'
);
select throws_ok($$update public.profiles set role = 'admin'$$, '42501', null, 'a user cannot change role');
select throws_ok($$update public.profiles set status = 'active'$$, '42501', null, 'a user cannot change status');
select throws_ok(
  $$update public.profiles set invited_by = '00000000-0000-4000-8000-000000000002'$$,
  '42501', null, 'a user cannot change invited_by'
);
select throws_ok($$update public.profiles set phone = '+201000000099'$$, '42501', null, 'a user cannot change phone');
select throws_ok($$update public.profiles set invite_code = 'ABCDEF'$$, '42501', null, 'a user cannot change invite_code');
select throws_ok(
  $$insert into public.profiles (id, invite_code) values ('00000000-0000-4000-8000-000000000009', 'ABCDEF')$$,
  '42501', null, 'a user cannot insert a profile'
);
select throws_ok('delete from public.profiles', '42501', null, 'a user cannot delete a profile');
reset role;

update public.profiles set status = 'active' where id = '00000000-0000-4000-8000-000000000001';
set local role authenticated;
select is(private.has_role('customer'), true, 'has_role is true for the role of an active account');
select is(private.has_role('admin'), false, 'has_role is false for another role');
select throws_ok(
  'update public.profiles set full_name = null', '23514', null, 'an active account cannot remove its name'
);

-- admins

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq(
  $$select id from public.profiles where id::text like '00000000-0000-4000-8000-%' order by id$$,
  array[
    '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004',
    '00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000006'
  ]::uuid[], 'an active admin sees every profile'
);
select is_empty(
  $$update public.profiles set full_name = 'Admin' where id = '00000000-0000-4000-8000-000000000002' returning id$$,
  'an admin cannot rename another account'
);

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select results_eq(
  'select id from public.profiles',
  array['00000000-0000-4000-8000-000000000004'::uuid], 'a suspended admin sees only their own profile'
);
reset role;

-- deleted accounts

delete from auth.users where id in (
  '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'
);
select is(
  (select phone from public.profiles where id = '00000000-0000-4000-8000-000000000002'),
  '+201000000002', 'deleting the login keeps the profile'
);

select lives_ok(
  $$insert into auth.users (id, phone) values ('00000000-0000-4000-8000-000000000007', '201000000002')$$,
  'a new account can take the phone of a deleted one'
);
select is(
  (select phone from public.profiles where id = '00000000-0000-4000-8000-000000000007'),
  '+201000000002', 'the new account holds the phone'
);
select is(
  (select phone from public.profiles where id = '00000000-0000-4000-8000-000000000002'),
  null, 'the deleted account releases the phone'
);

select lives_ok(
  $$update auth.users set phone = '201000000001' where id = '00000000-0000-4000-8000-000000000007'$$,
  'an existing account can change to the phone of a deleted one'
);
select is(
  (select phone from public.profiles where id = '00000000-0000-4000-8000-000000000007'),
  '+201000000001', 'the existing account holds the changed phone'
);
select is(
  (select phone from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  null, 'the deleted account releases the phone on a change too'
);

select * from finish();
rollback;
