begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, phone) values ('00000000-0000-4000-8000-000000000001', '201000000001');
update public.profiles set status = 'active', full_name = 'منى علي' where id = '00000000-0000-4000-8000-000000000001';

select throws_ok(
  $$update public.profiles set full_name = null where id = '00000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'a registered account must have a name'
);
select throws_ok(
  $$update public.profiles set full_name = E'\u00A0\u00A0\u00A0' where id = '00000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'a name of no-break spaces is rejected'
);
select throws_ok(
  $$update public.profiles set full_name = E'a\u00A0\u00A0' where id = '00000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'a one letter name padded with no-break spaces is rejected'
);

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select lives_ok($$update public.profiles set full_name = 'منى'$$, 'a user still changes their own name');
select throws_ok('update public.profiles set deleted_at = now()', '42501', null, 'a user cannot set deleted_at');
reset role;

select lives_ok(
  $$update public.profiles set full_name = null, deleted_at = now() where id = '00000000-0000-4000-8000-000000000001'$$,
  'a deleted account may lose its name'
);
set local role authenticated;
select is(private.has_role('customer'), false, 'a deleted account has no role, even while its session lives');
select throws_ok(
  $$select public.create_media('prescription', 'image/webp', 1)$$, 'P0001', 'not_authenticated', 'nor can it upload'
);
select is_empty($$update public.profiles set full_name = 'Back' returning id$$, 'nor write its name back');
reset role;
select throws_ok(
  $$update public.profiles set deleted_at = null where id = '00000000-0000-4000-8000-000000000001'$$,
  '23514', null, 'an account without a name cannot come back'
);

select * from finish();
rollback;
