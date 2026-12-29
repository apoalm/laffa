begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

-- 1 and 6 are customers, 2 is a merchant, 3 a driver under review, 4 a merchant under review, 5 an admin.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 6) as n;
update public.profiles as p
set full_name = 'Test', role = t.role::public.app_role, status = t.status::public.account_status
from (values
  (1, 'customer', 'active'), (2, 'merchant', 'active'), (3, 'driver', 'pending'),
  (4, 'merchant', 'pending'), (5, 'admin', 'active'), (6, 'customer', 'active')
) as t (n, role, status)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;

-- who can call what

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok(
  $$select public.create_media('prescription', 'image/webp', 1000)$$, '42501', null, 'a guest cannot upload'
);
select throws_ok('select path from public.media', '42501', null, 'a guest cannot read media');
reset role;

-- customer

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select results_eq(
  $$select path ~ '^prescription/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp$', kind::text, is_private,
      owner_id, content_type, size_bytes, uploaded_at
    from public.create_media('prescription', 'image/webp', 1048576)$$,
  $$values (true, 'prescription', true, '00000000-0000-4000-8000-000000000001'::uuid, 'image/webp', 1048576, null::timestamptz)$$,
  'a customer reserves a private prescription file that is not uploaded yet'
);
select throws_ok(
  $$select public.create_media('store_logo', 'image/webp', 1000)$$,
  'P0001', 'media_not_allowed', 'a customer cannot upload a store logo'
);
select throws_ok(
  $$select public.create_media(null, 'image/webp', 1000)$$, 'P0001', 'media_not_allowed', 'a file needs a kind'
);
select throws_ok(
  $$select public.create_media('prescription', 'application/pdf', 1000)$$,
  'P0001', 'file_type_not_supported', 'a pdf is refused'
);
select throws_ok(
  $$select public.create_media('prescription', null, 1000)$$,
  'P0001', 'file_type_not_supported', 'a missing type is refused'
);
select lives_ok(
  $$select public.create_media('prescription', 'image/jpeg', 5242880)$$, 'a file of 5 MB is accepted'
);
select throws_ok(
  $$select public.create_media('prescription', 'image/jpeg', 0)$$,
  'P0001', 'file_type_not_supported', 'an empty file is refused'
);
select throws_ok(
  $$select public.create_media('prescription', 'image/jpeg', 5242881)$$,
  'P0001', 'file_too_large', 'a file over 5 MB is refused'
);
select throws_ok(
  $$select public.confirm_media('prescription/x.webp')$$, '42501', null, 'a user cannot confirm an upload'
);
select throws_ok(
  $$insert into public.media (path, kind, owner_id, content_type, size_bytes)
    values ('store_logo/x.webp', 'store_logo', '00000000-0000-4000-8000-000000000001', 'image/webp', 1)$$,
  '42501', null, 'a user cannot insert media'
);
select throws_ok('update public.media set uploaded_at = now()', '42501', null, 'a user cannot update media');
select throws_ok('delete from public.media', '42501', null, 'a user cannot delete media');

-- partners

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select results_eq(
  $$select is_private from public.create_media('product_image', 'image/png', 1000)$$,
  array[false], 'a merchant reserves a public product image'
);
select throws_ok(
  $$select public.create_media('banner_image', 'image/png', 1000)$$,
  'P0001', 'media_not_allowed', 'a merchant cannot upload a banner'
);
select is((select count(*) from public.media), 1::bigint, 'a user sees only their own files');
select results_eq(
  $$select is_private from public.create_media('prescription', 'image/webp', 1000)$$, array[true], 'a merchant reserves a private photo for the chat of a prescription'
);

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000003", "role": "authenticated"}';
select lives_ok(
  $$select public.create_media('id_card', 'image/jpeg', 1000)$$, 'a driver under review uploads the id card'
);
select throws_ok(
  $$select public.create_media('prescription', 'image/webp', 1000)$$, 'P0001', 'media_not_allowed', 'a driver has no photos of prescriptions'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000004", "role": "authenticated"}';
select throws_ok(
  $$select public.create_media('product_image', 'image/png', 1000)$$,
  'P0001', 'media_not_allowed', 'a merchant under review cannot upload product images'
);

-- admin

set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select lives_ok($$select public.create_media('banner_image', 'image/png', 1000)$$, 'an admin uploads a banner');
select lives_ok($$select public.create_media('store_logo', 'image/png', 1000)$$, 'an admin uploads a logo for a store');
select is(
  (select count(distinct owner_id) from public.media where owner_id::text like '00000000-0000-4000-8000-%'),
  4::bigint, 'an admin sees the files of everyone'
);
reset role;

-- limit

insert into public.media (path, kind, owner_id, content_type, size_bytes)
select 'prescription/' || n || '.webp', 'prescription', '00000000-0000-4000-8000-000000000006', 'image/webp', 1
from generate_series(1, 299) as n;
insert into public.media (path, kind, owner_id, content_type, size_bytes, created_at)
values ('prescription/old.webp', 'prescription', '00000000-0000-4000-8000-000000000006', 'image/webp', 1, now() - interval '61 minutes');
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000006", "role": "authenticated"}';
select lives_ok($$select public.create_media('prescription', 'image/webp', 1)$$, 'the 300th upload in an hour is accepted');
select throws_ok(
  $$select public.create_media('prescription', 'image/webp', 1)$$, 'P0001', 'too_many_uploads', 'the 301st is refused'
);
reset role;

-- confirming

insert into public.media (path, kind, owner_id, content_type, size_bytes) values
  ('store_logo/own.webp', 'store_logo', '00000000-0000-4000-8000-000000000002', 'image/webp', 1),
  ('store_logo/other.webp', 'store_logo', '00000000-0000-4000-8000-000000000004', 'image/webp', 1),
  ('store_logo/missing.webp', 'store_logo', '00000000-0000-4000-8000-000000000002', 'image/webp', 1),
  ('store_cover/own.webp', 'store_cover', '00000000-0000-4000-8000-000000000002', 'image/webp', 1);
set local role service_role;
select lives_ok($$select public.confirm_media('store_logo/own.webp')$$, 'service_role confirms an upload');
select throws_ok(
  $$select public.confirm_media('store_logo/nothing.webp')$$, 'P0001', 'media_not_found', 'an unknown path is refused'
);
reset role;
select is(
  (select uploaded_at from public.media where path = 'store_logo/own.webp'), now(), 'the confirmed file has its time'
);
update public.media set uploaded_at = '2026-01-01' where path like '%own.webp' or path = 'store_logo/other.webp';
select public.confirm_media('store_logo/own.webp');
select is(
  (select uploaded_at from public.media where path = 'store_logo/own.webp'), '2026-01-01'::timestamptz,
  'confirming again keeps the first time'
);

-- check_media, on a table like the ones that show images

create table public.media_probe (id integer, logo_path text references public.media (path));
grant select, insert, update on public.media_probe to authenticated;
create trigger check_logo before insert or update of logo_path on public.media_probe
for each row execute function private.check_media('logo_path', 'store_logo');
-- check_media trusts a writer without a session, like a migration.
set local request.jwt.claims = '';
insert into public.media_probe values (1, 'store_logo/other.webp');

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select lives_ok(
  $$insert into public.media_probe values (2, 'store_logo/own.webp'), (3, null)$$, 'a row takes an own file, or none'
);
select throws_ok(
  $$insert into public.media_probe values (4, 'store_logo/other.webp')$$,
  'P0001', 'media_not_allowed', 'the file of another account is refused'
);
select throws_ok(
  $$insert into public.media_probe values (4, 'store_cover/own.webp')$$,
  'P0001', 'media_not_allowed', 'a file of another kind is refused'
);
select throws_ok(
  $$insert into public.media_probe values (4, 'store_logo/missing.webp')$$,
  'P0001', 'media_not_allowed', 'a file that never arrived is refused'
);
select throws_ok(
  $$update public.media_probe set logo_path = 'store_logo/other.webp'$$,
  'P0001', 'media_not_allowed', 'changing to the file of another account is refused'
);
select lives_ok(
  $$update public.media_probe set logo_path = logo_path$$, 'saving a row without changing its file is allowed'
);
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000005", "role": "authenticated"}';
select lives_ok(
  $$insert into public.media_probe values (5, 'store_logo/other.webp')$$, 'an admin may use the file of another account'
);
select throws_ok(
  $$insert into public.media_probe values (6, 'store_logo/missing.webp')$$,
  'P0001', 'media_not_allowed', 'an admin cannot use a file that never arrived either'
);
reset role;

select * from finish();
rollback;
