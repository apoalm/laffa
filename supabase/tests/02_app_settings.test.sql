begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, phone) values
  ('00000000-0000-4000-8000-000000000001', '201000000001'),
  ('00000000-0000-4000-8000-000000000003', '201000000003'),
  ('00000000-0000-4000-8000-000000000004', '201000000004');
update public.profiles set status = 'active', full_name = 'Customer' where id = '00000000-0000-4000-8000-000000000001';
update public.profiles set role = 'admin', status = 'active', full_name = 'Active Admin' where id = '00000000-0000-4000-8000-000000000003';
update public.profiles set role = 'admin', status = 'suspended', full_name = 'Suspended Admin' where id = '00000000-0000-4000-8000-000000000004';

-- the only row

select results_eq(
  'select id, default_locale::text, support_phone from public.app_settings',
  $$values (true, 'ar', null::text)$$, 'the migration adds one row, in Arabic'
);
select throws_ok('insert into public.app_settings default values', '23505', null, 'a second row is rejected');
select throws_ok('insert into public.app_settings (id) values (false)', '23514', null, 'a row with another id is rejected');

update public.app_settings set updated_at = '2000-01-01';
select is((select updated_at from public.app_settings), now(), 'every update sets updated_at');

select ok(
  has_table_privilege('service_role', 'public.app_settings', 'select')
  and has_table_privilege('service_role', 'public.app_settings', 'update')
  and not has_table_privilege('service_role', 'public.app_settings', 'insert, delete, truncate'),
  'service_role reads and updates settings, nothing more'
);

-- guest

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select results_eq('select default_locale::text from public.app_settings', array['ar'], 'a guest reads settings');
select throws_ok($$update public.app_settings set default_locale = 'en'$$, '42501', null, 'a guest cannot update settings');
reset role;

-- customer

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq('select default_locale::text from public.app_settings', array['ar'], 'a customer reads settings');
select is_empty(
  $$update public.app_settings set default_locale = 'en' returning id$$, 'a customer updates 0 rows'
);

-- suspended admin

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select is_empty(
  $$update public.app_settings set default_locale = 'en' returning id$$, 'a suspended admin updates 0 rows'
);

-- admin

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select results_eq(
  $$update public.app_settings set default_locale = 'en', support_phone = '19000' returning default_locale::text, support_phone$$,
  $$values ('en', '19000')$$, 'an active admin updates settings'
);
select throws_ok('update public.app_settings set id = true', '42501', null, 'an admin cannot change the id');
select throws_ok('update public.app_settings set updated_at = now()', '42501', null, 'an admin cannot set updated_at');
select throws_ok('insert into public.app_settings default values', '42501', null, 'an admin cannot insert settings');
select throws_ok('delete from public.app_settings', '42501', null, 'an admin cannot delete settings');
reset role;

select * from finish();
rollback;
