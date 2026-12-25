begin;
create extension if not exists pgtap with schema extensions;
select plan(23);

-- 1 owns a store, 2 is an admin.
insert into auth.users (id, phone) values
  ('00000000-0000-4000-8000-000000000001', '201000000001'), ('00000000-0000-4000-8000-000000000002', '201000000002');
update public.profiles set full_name = 'Merchant', role = 'merchant', status = 'active' where id = '00000000-0000-4000-8000-000000000001';
update public.profiles set full_name = 'Admin', role = 'admin', status = 'active' where id = '00000000-0000-4000-8000-000000000002';
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'منطقة', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';

create function pg_temp.add_file(name text, kind text, age interval, uploaded boolean default true) returns void language sql as $$
  insert into public.media (path, kind, owner_id, content_type, size_bytes, created_at, uploaded_at)
  values (name, kind::public.media_kind, '00000000-0000-4000-8000-000000000001', 'image/webp', 1, now() - age, case when uploaded then now() - age end)
$$;
select pg_temp.add_file('old', 'product_image', '8 days');
select pg_temp.add_file('old-private', 'id_card', '9 days');
select pg_temp.add_file('never-arrived', 'product_image', '8 days', false);
select pg_temp.add_file('new', 'product_image', '6 days');
select pg_temp.add_file('used-logo', 'store_logo', '1 year');
select pg_temp.add_file('used-cover', 'store_cover', '1 year');
select pg_temp.add_file('used-product', 'product_image', '1 year');
select pg_temp.add_file('used-card', 'id_card', '1 year');
select pg_temp.add_file('used-later', 'product_image', '1 year');

insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address, logo_path, cover_path)
select '00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-000000000001', s.id, z.center_id, z.id, 'محل', '01012345678',
  'شارع الجيش', 'used-logo', 'used-cover'
from public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.store_categories (id, store_id, name)
values ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-9000-000000000001', 'فئة');
insert into public.products (store_id, category_id, name, price_cents, image_path)
values ('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-a000-000000000001', 'صنف', 1000, 'used-product');
insert into public.partner_applications (profile_id, submitted_at, id_card_front_path)
values ('00000000-0000-4000-8000-000000000001', now(), 'used-card');
-- a table of a later phase.
create table public.cleanup_probe (photo_path text references public.media (path));
insert into public.cleanup_probe values ('used-later');

-- who

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000002", "role": "authenticated"}';
select throws_ok('select public.take_unused_media()', '42501', null, 'not even an admin takes files');
select throws_ok($$select public.finish_media_deletions('{}')$$, '42501', null, 'nor finishes');
select throws_ok($$select public.configure_media_cleanup('https://a.test', repeat('a', 32))$$, '42501', null, 'nor sends the job elsewhere');
select throws_ok('select private.start_media_cleanup()', '42501', null, 'nor starts it');
set local role anon;
select throws_ok('select public.take_unused_media()', '42501', null, 'nor do guests');
select throws_ok($$select public.configure_media_cleanup('https://a.test', repeat('a', 32))$$, '42501', null, 'in any way');

-- what goes and what stays

set local role service_role;
select results_eq(
  'select path, is_private from public.take_unused_media() order by path',
  $$values ('never-arrived'::text, false), ('old', false), ('old-private', true)$$, 'files that nothing uses, after seven days'
);
reset role;
select results_eq(
  $$select path from public.media where path in ('new', 'used-logo', 'used-cover', 'used-product', 'used-card', 'used-later') order by path$$,
  array['new', 'used-card', 'used-cover', 'used-later', 'used-logo', 'used-product'],
  'a new file stays, and one that is used, also in a table that did not exist before'
);
select is_empty($$select path from public.media where path in ('old', 'old-private', 'never-arrived')$$, 'the database forgot the others');
set local role service_role;
select is((select count(*)::integer from public.take_unused_media()), 3, 'they stay on the list until bunny.net deleted them');
select is((select count(*)::integer from public.take_unused_media(2)), 2, 'a call can take fewer');
select ok(
  exists (select 1 from public.take_unused_media(1) as t where t.path = 'old-private'), 'those that failed more often wait behind the others'
);
select lives_ok($$select public.finish_media_deletions(array['old', 'old-private'])$$, 'two of them are gone');
select results_eq('select path from public.take_unused_media()', array['never-arrived'], 'the third one is still to be done');
reset role;
update public.products set image_path = null;
select results_eq(
  'select path from public.take_unused_media() order by path', array['never-arrived', 'used-product'], 'a photo that was taken off an item goes too'
);
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-4000-8000-000000000001", "role": "authenticated"}';
select throws_ok(
  $$update public.products set image_path = 'used-product'$$, 'P0001', 'media_not_allowed', 'and cannot be used again'
);
reset role;

-- the daily job

select lives_ok('select private.start_media_cleanup()', 'without a configuration it does nothing');
set local role service_role;
select throws_ok(
  $$select public.configure_media_cleanup('http://a.test', repeat('a', 32))$$, 'P0001', 'invalid_configuration', 'the secret does not cross a network in the clear'
);
select throws_ok($$select public.configure_media_cleanup('https://a.test', 'short')$$, 'P0001', 'invalid_configuration', 'nor is it easy to guess');
select lives_ok(
  $$select public.configure_media_cleanup('https://' || t.host, repeat('a', 32)) from (values ('a.test'), ('b.test')) as t (host)$$,
  'it can be configured, and again'
);
reset role;
select results_eq(
  $$select decrypted_secret collate "default" from vault.decrypted_secrets where name = 'media_cleanup_url'$$, array['https://b.test'], 'the last one counts'
);
select private.start_media_cleanup();
select results_eq(
  $$select url collate "default", headers ->> 'x-cleanup-secret' from net.http_request_queue where url like '%/delete-unused-media'$$,
  $$values ('https://b.test/functions/v1/delete-unused-media'::text, repeat('a', 32))$$, 'and the job calls the function there'
);
select results_eq(
  $$select schedule, command from cron.job where jobname = 'delete-unused-media'$$,
  $$values ('0 2 * * *'::text, 'select private.start_media_cleanup()'::text)$$, 'it runs every night'
);

select * from finish();
rollback;
