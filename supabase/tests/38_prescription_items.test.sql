-- items that need a prescription: no order without its photo, and nobody but the customer, their pharmacy and admins learns of it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(49);

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.store(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-9000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.product(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-b000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.request(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;

-- 1 and 2 are customers, 3 and 4 own pharmacies, 5 and 6 are drivers, 7 is an admin.
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 7) as n;
update public.profiles as p
set full_name = 'Test', status = 'active', role = t.role::public.app_role
from (values
  (1, 'customer'), (2, 'customer'), (3, 'merchant'), (4, 'merchant'), (5, 'driver'), (6, 'driver'), (7, 'admin')
) as t (n, role)
where p.id = pg_temp.person(t.n);
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.drivers (profile_id, center_id, is_available, free_until)
select pg_temp.person(n), c.id, true, now() + interval '1 month' from generate_series(5, 6) as n, public.centers as c where c.slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select pg_temp.store(n), pg_temp.person(n), s.id, z.center_id, z.id, 'صيدلية', '01012345678', 'شارع الجيش'
from generate_series(3, 4) as n, public.sections as s, public.zones as z where s.slug = 'pharmacies' and z.name_en = 'test-zone';
insert into public.store_hours (store_id, weekday, opens_at, closes_at)
select pg_temp.store(n), d, '00:00', '00:00' from generate_series(3, 4) as n, generate_series(0, 6) as d;
insert into public.store_categories (id, store_id, name) values ('00000000-0000-4000-a000-000000000001', pg_temp.store(3), 'أدوية');
insert into public.products (id, store_id, category_id, name, sale_unit, price_cents, requires_prescription)
select pg_temp.product(t.n), pg_temp.store(3), '00000000-0000-4000-a000-000000000001', t.name, 'piece', t.cents, t.rx
from (values (1, 'Augmentin', 18500, true), (2, 'Panadol', 4800, false), (3, 'Concor', 6000, true), (4, 'Vitamin C', 3000, false)) as t (n, name, cents, rx);
insert into public.customer_addresses (id, customer_id, label, zone_id, street, phone)
select '00000000-0000-4000-f000-000000000001', pg_temp.person(1), 'البيت', z.id, 'شارع الجيش بيت 14', '+201012345678'
from public.zones as z where z.name_en = 'test-zone';

insert into public.media (path, kind, owner_id, content_type, size_bytes, created_at, uploaded_at)
select t.path, split_part(t.path, '/', 1)::public.media_kind, pg_temp.person(t.owner), 'image/webp', 1, now() - t.age, case when t.arrived then now() - t.age end
from (values
  ('prescription/own.webp', 1, interval '8 days', true), ('prescription/second.webp', 1, interval '1 minute', true),
  ('prescription/unused.webp', 1, interval '8 days', true), ('prescription/young.webp', 1, interval '6 days', true),
  ('prescription/other.webp', 2, interval '1 minute', true), ('prescription/half.webp', 1, interval '1 minute', false),
  ('complaint_photo/own.webp', 1, interval '1 minute', true)
) as t (path, owner, age, arrived);

create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(n)), true) $$;
create function pg_temp.items(variadic products integer[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('product_id', pg_temp.product(n), 'pieces', 1) order by i) from unnest(products) with ordinality as t (n, i) $$;
create function pg_temp.place(request integer, items jsonb, total integer, photo text default null, note text default null)
returns uuid language sql as $$
  select public.place_order(
    pg_temp.request(request), pg_temp.store(3), items, '00000000-0000-4000-f000-000000000001', note, total, p_prescription_path => photo
  ) $$;
create function pg_temp.order_of(request integer) returns uuid language sql as $$
  select id from public.orders where request_id = pg_temp.request(request) $$;
-- what the order says with this photo. it is undone.
create function pg_temp.answer(photo text) returns text language plpgsql as $$
begin
  perform pg_temp.place(90, pg_temp.items(1, 2), 24800, photo);
  raise exception 'placed';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- no order without the photo

set local role authenticated;
select pg_temp.sign_in(1);
select is(pg_temp.answer(null), 'prescription_required', 'an item that needs a prescription is not ordered without one');
select is(pg_temp.answer('  '), 'prescription_required', 'nor with an empty one');
select is(pg_temp.answer('prescription/nothing.webp'), 'prescription_missing', 'nor with a photo that is not there any more');
select is(pg_temp.answer('prescription/other.webp'), 'prescription_missing', 'nor with the prescription of somebody else');
select is(pg_temp.answer('complaint_photo/own.webp'), 'prescription_missing', 'nor with a photo of something else');
select is(pg_temp.answer('prescription/half.webp'), 'prescription_missing', 'nor with one that never arrived');
select is(pg_temp.answer('prescription/own.webp'), 'placed', 'but with their own');
select throws_ok(
  $$select pg_temp.place(91, pg_temp.items(1, 2), 1, 'prescription/nothing.webp')$$, 'P0001', 'prescription_missing',
  'the photo comes before the price: an order that is refused after its price tells what a coupon is worth'
);
select throws_ok(
  $$select pg_temp.place(91, pg_temp.items(1, 2), 1, 'prescription/own.webp')$$, 'P0001', 'price_changed', 'and the price still counts'
);

-- what is written

select lives_ok(
  $$select pg_temp.place(1, pg_temp.items(1, 2, 3), 30800, 'prescription/own.webp', '  للأطفال  ')$$, 'a cart with two of them takes one photo'
);
select is(pg_temp.place(1, pg_temp.items(1, 2, 3), 30800), pg_temp.order_of(1), 'a second press finds the order, whatever it brings');
select lives_ok($$select pg_temp.place(2, pg_temp.items(2, 4), 9300, 'prescription/second.webp', 'بسرعة')$$, 'other items need none');
reset role;
select results_eq(
  $$select name, prescription_path from public.order_items where order_id = pg_temp.order_of(1) order by position$$,
  $$values ('Augmentin', 'prescription/own.webp'), ('Panadol', null), ('Concor', 'prescription/own.webp')$$, 'it is on the items that need it'
);
select results_eq(
  $$select o.has_prescription, o.note, n.note from public.orders as o left join public.order_private_notes as n on n.order_id = o.id
    where o.id = pg_temp.order_of(1)$$,
  $$values (true, null, 'للأطفال')$$, 'the note is kept apart, because a driver reads the order'
);
select results_eq(
  $$select o.has_prescription, o.note, n.note, (select count(*) from public.order_items as i where i.order_id = o.id and i.prescription_path is not null)
    from public.orders as o left join public.order_private_notes as n on n.order_id = o.id where o.id = pg_temp.order_of(2)$$,
  $$values (false, 'بسرعة', null::text, 0::bigint)$$, 'an order that needs no prescription keeps its note, and forgets a photo that came along'
);
update public.products set requires_prescription = true where id = pg_temp.product(4);
set local role authenticated;
select throws_ok(
  $$select pg_temp.place(3, pg_temp.items(4), 4500)$$, 'P0001', 'prescription_required', 'the pharmacy marked the item while it was in a cart'
);
select lives_ok($$select pg_temp.place(4, pg_temp.items(1), 20000, 'prescription/second.webp')$$, 'an order without a note');
reset role;
select is_empty($$select 1 from public.order_private_notes where order_id = pg_temp.order_of(4)$$, 'has no private one either');

-- who learns of it. 5 is the driver of both orders.

update public.orders set status = 'accepted', prep_minutes = 10, accepted_at = now() where id in (pg_temp.order_of(1), pg_temp.order_of(2));
update public.orders set status = 'driver_assigned', driver_id = pg_temp.person(5) where id in (pg_temp.order_of(1), pg_temp.order_of(2));
create temp table wanted as select 'rx' as name, pg_temp.order_of(1) as id union all select 'other', pg_temp.order_of(2);
grant select on wanted to anon, authenticated;

-- the order, its items, its private note, and whether they may open the photo.
create function pg_temp.sees(who integer, which text) returns text language plpgsql as $$
declare
  answer text;
  wanted_id constant uuid := (select w.id from wanted as w where w.name = which);
begin
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  select format(
    '%s %s %s %s',
    (select count(*) from public.orders as o where o.id = wanted_id),
    (select count(*) from public.order_items as i where i.order_id = wanted_id),
    (select count(*) from public.order_private_notes as n where n.order_id = wanted_id),
    public.can_read_media('prescription/own.webp')
  ) into answer;
  perform set_config('role', 'postgres', true);
  return answer;
end;
$$;

select is(pg_temp.sees(1, 'rx'), '1 3 1 t', 'the customer sees all of it');
select is(pg_temp.sees(3, 'rx'), '1 3 1 t', 'so does the pharmacy');
select is(pg_temp.sees(7, 'rx'), '1 3 1 t', 'and an admin');
select is(pg_temp.sees(5, 'rx'), '1 0 0 f', 'the driver has the order, and learns neither the medicines nor the note nor the photo');
select is(pg_temp.sees(2, 'rx'), '0 0 0 f', 'another customer sees nothing');
select is(pg_temp.sees(4, 'rx'), '0 0 0 f', 'nor does another pharmacy');
select is(pg_temp.sees(6, 'rx'), '0 0 0 f', 'nor does another driver');
select is(pg_temp.sees(5, 'other'), '1 2 0 f', 'an order without a prescription shows the driver its items as before');
select is(pg_temp.sees(3, 'other'), '1 2 0 t', 'and the pharmacy');

select pg_temp.sign_in(5);
set local role authenticated;
select results_eq(
  $$select note, has_prescription from public.orders where id = (select id from wanted where name = 'rx')$$, $$values (null::text, true)$$,
  'the driver only learns that the bag is closed'
);
select is_empty($$select 1 from public.order_items where prescription_path is not null$$, 'and finds no path anywhere');
reset role;
update public.orders set status = 'picked_up' where id = pg_temp.order_of(1);
select is(pg_temp.sees(5, 'rx'), '1 0 0 f', 'nor with the bag in their hands');
update public.orders set status = 'delivered', delivered_at = now() where id = pg_temp.order_of(1);
select is(pg_temp.sees(5, 'rx'), '1 0 0 f', 'nor after the delivery');
select is(pg_temp.sees(3, 'rx'), '1 3 1 t', 'the pharmacy still does');
update public.profiles set status = 'suspended' where id = pg_temp.person(3);
select is(pg_temp.sees(3, 'rx'), '0 0 0 f', 'until it is suspended');
update public.profiles set status = 'active' where id = pg_temp.person(3);

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select 1 from public.order_private_notes', '42501', null, 'a guest reads no notes');
select throws_ok('select 1 from public.order_items', '42501', null, 'and no items');

-- nobody writes past the function

create function pg_temp.writes(who integer) returns text[] language plpgsql as $$
declare
  statement text;
  answers text[] := '{}';
begin
  foreach statement in array array[
    'insert into public.order_private_notes (order_id, note) select id, ''x'' from wanted',
    'update public.order_private_notes set note = ''x''', 'delete from public.order_private_notes',
    'update public.orders set has_prescription = false', 'update public.order_items set prescription_path = null'
  ] loop
    begin
      perform pg_temp.sign_in(who);
      perform set_config('role', 'authenticated', true);
      execute statement;
      answers := answers || 'done'::text;
    exception when others then
      answers := answers || sqlstate::text;
    end;
  end loop;
  perform set_config('role', 'postgres', true);
  return answers;
end;
$$;
reset role;
select is(pg_temp.writes(n), array_fill('42501'::text, array[5]), format('%s cannot write any of it', who))
from (values (1, 'a customer'), (3, 'a pharmacy'), (5, 'a driver'), (7, 'an admin')) as t (n, who);

-- the photos that nobody needs any more

select set_config('request.jwt.claims', '', true);
set local role service_role;
select results_eq(
  'select path, is_private from public.take_unused_media()', $$values ('prescription/unused.webp', true)$$,
  'after a week the photo of a cart that was never ordered goes, and the one of an order stays'
);
reset role;
select is(
  (select count(*) from public.media where path in ('prescription/own.webp', 'prescription/young.webp')), 2::bigint, 'as does one of this week'
);
select pg_temp.sign_in(1);
set local role authenticated;
select throws_ok(
  $$select pg_temp.place(5, pg_temp.items(1), 20000, 'prescription/unused.webp')$$, 'P0001', 'prescription_missing',
  'a cart that waited longer has to bring its photo again'
);
reset role;

-- while an order is written, the nightly job has to leave its photo alone.
select ok(
  pg_get_functiondef('public.place_order(uuid, uuid, jsonb, uuid, text, integer, text, integer, text)'::regprocedure) ~ 'for key share',
  'an order holds its photo until it is written'
);

-- the prices tell which items need one, to guests too

create function pg_temp.needs(variadic products integer[]) returns text language sql as $$
  select string_agg(coalesce(l ->> 'needs_prescription', 'null') || coalesce(' ' || (l ->> 'problem'), ''), ', ' order by i)
  from jsonb_array_elements(public.quote_cart(pg_temp.store(3), pg_temp.items(variadic products)) -> 'lines') with ordinality as t (l, i) $$;
grant execute on function pg_temp.needs(integer[]) to anon, authenticated;
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is(pg_temp.needs(1, 2), 'true, false', 'a guest learns which items need a prescription, and both have a price');
select is(pg_temp.needs(1, 99), 'true, false gone', 'an item that is gone needs none');
select is(
  (public.quote_cart(pg_temp.store(3), pg_temp.items(1, 2)) ->> 'items_total_cents')::integer, 23300, 'an item that needs one is in the total'
);
reset role;
update public.products set is_available = false where id = pg_temp.product(1);
set local role anon;
select is(pg_temp.needs(1), 'true sold_out', 'one that is sold out says so first');
reset role;

-- the old way in is closed

select is(
  (select count(*) from pg_proc as p join pg_namespace as n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'place_order'),
  1::bigint, 'there is one place_order, and it asks for the prescription'
);
select ok(
  not has_function_privilege('anon', 'public.place_order(uuid, uuid, jsonb, uuid, text, integer, text, integer, text)', 'execute'),
  'which guests cannot call'
);

select * from finish();
rollback;
