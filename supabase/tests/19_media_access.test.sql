-- who may open a private file. signed-media-url asks can_read_media with the token of the user.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- 1 and 2 are customers, 3 and 4 own pharmacies 3 and 4, 5 is a driver, 6 an admin, 7 and 9 plumbers, 8 a painter.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 9) as n;
update public.profiles as p
set full_name = 'Test', status = 'active', role = t.role::public.app_role
from (values
  (1, 'customer'), (2, 'customer'), (3, 'merchant'), (4, 'merchant'), (5, 'driver'), (6, 'admin'),
  (7, 'craftsman'), (8, 'craftsman'), (9, 'craftsman')
) as t (n, role)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', n)::uuid, format('00000000-0000-4000-8000-00000000000%s', n)::uuid,
  s.id, z.center_id, z.id, 'صيدلية', '01012345678', 'شارع الجيش'
from generate_series(3, 4) as n, public.sections as s, public.zones as z
where s.slug = 'pharmacies' and z.name_en = 'test-zone';
insert into public.craftsmen (profile_id, center_id, is_available)
select format('00000000-0000-4000-8000-00000000000%s', n)::uuid, c.id, true
from generate_series(7, 9) as n, public.centers as c where c.slug = 'el-qusiya';
insert into public.craftsman_subscriptions (craftsman_id, ends_at) select profile_id, now() + interval '1 month' from public.craftsmen;
insert into public.craftsman_trades (craftsman_id, trade_id)
select format('00000000-0000-4000-8000-00000000000%s', c.n)::uuid, t.id
from (values (7, 'plumber'), (8, 'painter'), (9, 'plumber')) as c (n, trade) join public.trades as t on t.slug = c.trade;

insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at)
select m.path, split_part(m.path, '/', 1)::public.media_kind,
  format('00000000-0000-4000-8000-00000000000%s', m.owner)::uuid, 'image/webp', 1, m.uploaded_at
from (values
  ('id_card/driver.webp', 5, now()), ('prescription/request.webp', 1, now()), ('prescription/item.webp', 1, now()),
  ('prescription/missing.webp', 1, null), ('service_photo/1.webp', 1, now()),
  ('complaint_photo/1.webp', 1, now()), ('topup_receipt/1.webp', 5, now())
) as m (path, owner, uploaded_at);

insert into public.orders (
  id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
  zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
)
select '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-8000-000000000001', s.id, s.center_id, s.zone_id,
  'منى علي', s.name, s.phone, s.address, 'الحمراء', 'El Hamra', true, 18500, 18500, 1500
from public.stores as s where s.id = '00000000-0000-4000-9000-000000000003';
insert into public.order_payments (order_id, gross_cents, cash_due_cents) values ('00000000-0000-4000-c000-000000000001', 20000, 20000);
insert into public.order_items (
  order_id, name, sale_unit, pieces, unit_original_cents, unit_price_cents, line_total_cents, prescription_path
) values ('00000000-0000-4000-c000-000000000001', 'Augmentin 1g', 'piece', 1, 18500, 18500, 18500, 'prescription/item.webp');
update public.orders set status = 'accepted', prep_minutes = 10;
update public.orders set status = 'driver_assigned', driver_id = '00000000-0000-4000-8000-000000000005';

insert into public.prescription_requests (
  id, customer_id, store_id, zone_id, customer_name, store_name, zone_name_ar, zone_name_en, delivery_fee_cents
)
select '00000000-0000-4000-e000-000000000001', '00000000-0000-4000-8000-000000000001', s.id, s.zone_id,
  'منى علي', s.name, 'الحمراء', 'El Hamra', 1500
from public.stores as s where s.id = '00000000-0000-4000-9000-000000000003';
insert into public.prescription_images (request_id, image_path) values
  ('00000000-0000-4000-e000-000000000001', 'prescription/request.webp');

insert into public.service_requests (
  id, customer_id, center_id, zone_id, trade_id, customer_name, zone_name_ar, zone_name_en,
  trade_name_ar, trade_name_en, description, timing
)
select '00000000-0000-4000-d000-000000000001', '00000000-0000-4000-8000-000000000001',
  z.center_id, z.id, t.id, 'منى علي', z.name_ar, z.name_en, t.name_ar, t.name_en, 'حنفية بتنقط', 'now'
from public.zones as z, public.trades as t where z.name_en = 'test-zone' and t.slug = 'plumber';
insert into public.service_request_photos (request_id, photo_path) values ('00000000-0000-4000-d000-000000000001', 'service_photo/1.webp');
insert into public.complaints (id, reporter_id, order_id, kind, description) values
  ('00000000-0000-4000-f100-000000000001', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-c000-000000000001', 'quality', 'مفتوح');
insert into public.complaint_photos (complaint_id, photo_path) values ('00000000-0000-4000-f100-000000000001', 'complaint_photo/1.webp');

-- the numbers of the profiles that may open a file.
create function pg_temp.readers(file text) returns text language plpgsql as $$
declare
  found_readers text := '';
  allowed boolean;
begin
  for n in 1..9 loop
    perform set_config('request.jwt.claims', format('{"sub": "00000000-0000-4000-8000-00000000000%s", "role": "authenticated"}', n), true);
    perform set_config('role', 'authenticated', true);
    allowed := public.can_read_media(file);
    perform set_config('role', 'postgres', true);
    if allowed then
      found_readers := found_readers || n;
    end if;
  end loop;
  perform set_config('request.jwt.claims', '', true);
  return found_readers;
end;
$$;

select is(pg_temp.readers('id_card/driver.webp'), '56', 'an id card: its owner and the admin');
select is(pg_temp.readers('topup_receipt/1.webp'), '56', 'a receipt: its owner and the admin');
select is(pg_temp.readers('complaint_photo/1.webp'), '16', 'a photo of a complaint: not the store it is about');
select is(pg_temp.readers('prescription/request.webp'), '136', 'a prescription: the customer, the pharmacy and the admin');
select is(pg_temp.readers('prescription/item.webp'), '136', 'a prescription of an item: not the driver of the order either');
select is(pg_temp.readers('service_photo/1.webp'), '1679', 'a photo of an open job: every craftsman of the trade');
update public.service_requests set status = 'accepted', craftsman_id = '00000000-0000-4000-8000-000000000007';
select is(pg_temp.readers('service_photo/1.webp'), '167', 'after somebody accepts: only that craftsman');
select is(pg_temp.readers('prescription/missing.webp'), '', 'a file that never arrived: nobody');
select is(pg_temp.readers('prescription/nothing.webp'), '', 'an unknown path: nobody');
update public.profiles set status = 'suspended' where id = '00000000-0000-4000-8000-000000000003';
select is(pg_temp.readers('prescription/request.webp'), '16', 'a suspended pharmacy cannot open it any more');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok(
  $$select public.can_read_media('prescription/request.webp')$$, '42501', null, 'a guest cannot ask'
);
reset role;

-- every column that shows a file accepts one kind only

select results_eq(
  $$select format('%s %s', t.tgrelid::regclass, replace(rtrim(encode(t.tgargs, 'escape'), '\0'), '\000', ' ')) collate "default"
    from pg_trigger as t
    where t.tgfoid = 'private.check_media()'::regprocedure
    order by 1$$,
  array[
    'banners image_path banner_image', 'complaint_photos photo_path complaint_photo',
    'craftsmen photo_path craftsman_photo', 'order_items prescription_path prescription',
    'partner_applications id_card_back_path id_card', 'partner_applications id_card_front_path id_card',
    'partner_applications selfie_path selfie', 'prescription_images image_path prescription',
    'prescription_messages photo_path prescription', 'products image_path product_image', 'sections image_path section_image',
    'service_request_photos photo_path service_photo', 'stores cover_path store_cover',
    'stores logo_path store_logo', 'topup_requests receipt_path topup_receipt', 'trades image_path trade_image'
  ], 'each column of a file is tied to its kind'
);

select * from finish();
rollback;
