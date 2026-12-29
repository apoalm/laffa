-- a customer sends a prescription, the pharmacy answers with a quote, and an accepted quote is an order with the same number.
begin;
create extension if not exists pgtap with schema extensions;
select plan(144);

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.store(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-9000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.request(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.address(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-f000-%s', lpad(n::text, 12, '0'))::uuid $$;

-- 1 and 2 are customers, 3 and 4 own pharmacies, 5 and 6 are drivers, 7 is an admin, 8 owns a restaurant, 9 a pharmacy that never opens.
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 9) as n;
update public.profiles as p
set full_name = 'Person ' || t.n, status = 'active', role = t.role::public.app_role
from (values
  (1, 'customer'), (2, 'customer'), (3, 'merchant'), (4, 'merchant'), (5, 'driver'), (6, 'driver'), (7, 'admin'), (8, 'merchant'), (9, 'merchant')
) as t (n, role)
where p.id = pg_temp.person(t.n);
update public.centers set max_order_cents = 100000 where slug = 'el-qusiya';
update public.platform_settings set driver_fee_cents = 300, default_commission_bps = 1000, quote_minutes = 120;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, delivery_minutes, is_active)
select c.id, 'منطقة', t.name, t.fee, 20, t.is_on
from (values ('near', 1500, true, 'el-qusiya'), ('far', 2500, true, 'el-qusiya'), ('shut', 1000, false, 'el-qusiya'), ('elsewhere', 1000, true, 'manfalut'))
  as t (name, fee, is_on, center)
join public.centers as c on c.slug = t.center;
insert into public.drivers (profile_id, center_id, is_available, free_until)
select pg_temp.person(n), c.id, true, now() + interval '1 month' from generate_series(5, 6) as n, public.centers as c where c.slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address, min_order_cents)
select pg_temp.store(t.n), pg_temp.person(t.n), s.id, z.center_id, z.id, 'صيدلية ' || t.n, '01012345678', 'شارع الجيش', 5000000
from (values (3, 'pharmacies'), (4, 'pharmacies'), (8, 'restaurants'), (9, 'pharmacies')) as t (n, section)
join public.sections as s on s.slug = t.section, public.zones as z where z.name_en = 'near';
insert into public.store_hours (store_id, weekday, opens_at, closes_at)
select pg_temp.store(n), d, '00:00', '00:00' from unnest(array[3, 4, 8]) as n, generate_series(0, 6) as d;
-- customers see a store once it has something to sell.
insert into public.store_categories (id, store_id, name)
select format('00000000-0000-4000-a000-%s', lpad(n::text, 12, '0'))::uuid, pg_temp.store(n), 'أصناف' from unnest(array[3, 4, 8, 9]) as n;
insert into public.products (store_id, category_id, name, sale_unit, price_cents)
select c.store_id, c.id, 'صنف', 'piece', 4800 from public.store_categories as c;
-- the prices of a quote are final: this offer may not touch them.
insert into public.offers (store_id, target, discount_type, percent, starts_at, ends_at)
values (pg_temp.store(3), 'store', 'percent', 50, now() - interval '1 day', now() + interval '1 day');
insert into public.customer_addresses (id, customer_id, label, zone_id, street, phone)
select pg_temp.address(t.n), pg_temp.person(t.owner), 'البيت', z.id, 'شارع ' || t.n, '+201012345678'
from (values (1, 1, 'near'), (2, 2, 'near'), (3, 1, 'far'), (4, 1, 'shut'), (5, 1, 'elsewhere')) as t (n, owner, zone)
join public.zones as z on z.name_en = t.zone;
insert into public.media (path, kind, owner_id, content_type, size_bytes, created_at, uploaded_at)
select t.path, split_part(t.path, '/', 1)::public.media_kind, pg_temp.person(t.owner), 'image/webp', 1, now() - t.age, case when t.arrived then now() end
from (values
  ('prescription/a.webp', 1, interval '8 days', true), ('prescription/b.webp', 1, '1 minute', true), ('prescription/c.webp', 1, '1 minute', true),
  ('prescription/d.webp', 1, '1 minute', true), ('prescription/half.webp', 1, '1 minute', false), ('prescription/other.webp', 2, '1 minute', true),
  ('complaint_photo/a.webp', 1, '1 minute', true)
) as t (path, owner, age, arrived);
insert into public.coupons (code, discount_type, amount_cents, min_order_cents, starts_at, max_uses_per_customer, is_active)
values
  ('TENOFF', 'amount', 1000, 0, now() - interval '1 day', 1, true),
  -- nobody asks for the price with it first.
  ('UNSEEN', 'amount', 1000, 0, now() - interval '1 day', 1, true);
insert into public.wallet_entries (profile_id, type, amount_cents, reason) values (pg_temp.person(1), 'gift', 3000, 'test');

create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(n)), true) $$;
create function pg_temp.send(
  request integer, photos text[] default '{prescription/b.webp}', store integer default 3, address integer default 1, note text default null
) returns uuid language sql as $$
  select public.request_prescription(pg_temp.request(request), pg_temp.store(store), pg_temp.address(address), photos, note) $$;
create function pg_temp.sent(request integer) returns public.prescription_requests language sql security definer as $$
  select r from public.prescription_requests as r where r.request_id = pg_temp.request(request) $$;
create function pg_temp.id_of(request integer) returns uuid language sql as $$ select (pg_temp.sent(request)).id $$;
-- 185 + 2 * 48 = 281 pounds, and one that the pharmacy does not have.
create function pg_temp.items() returns jsonb language sql immutable as $$
  select '[{"name": " Augmentin 1g ", "pieces": 1, "price_cents": 18500}, {"name": "Panadol", "pieces": 2, "price_cents": 4800}, {"name": "Brufen 400"}]'::jsonb $$;
create function pg_temp.offer(
  request integer, items jsonb default pg_temp.items(), minutes integer default 20, note text default null, seen timestamptz default null
) returns void language sql as $$
  select public.quote_prescription(pg_temp.id_of(request), items, minutes, note, seen) $$;
create function pg_temp.accept(
  request integer, cash integer default 29600, address integer default 1, code text default null, wallet integer default 0, seen timestamptz default null
) returns uuid language sql as $$
  select public.accept_prescription_quote(
    pg_temp.id_of(request), coalesce(seen, (pg_temp.sent(request)).quoted_at), pg_temp.address(address), cash, code, wallet
  ) $$;
-- what a call says, or "done". a call that works is undone as well.
create function pg_temp.says(call text) returns text language plpgsql as $$
begin
  execute call;
  raise exception 'done';
exception when others then
  return sqlerrm;
end;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- sending

set local role authenticated;
select pg_temp.sign_in(1);
select is(pg_temp.says(format('select pg_temp.send(90, %s)', t.photos)), t.said, t.what)
from (values
  ($$null$$, 'prescription_required', 'a request needs a photo'),
  ($$'{}'$$, 'prescription_required', 'and not an empty list'),
  ($$'{null}'$$, 'prescription_required', 'or a list of nothing'),
  ($$'{prescription/a.webp,prescription/b.webp,prescription/c.webp,prescription/d.webp}'$$, 'too_many_photos', 'three photos are the most'),
  ($$'{prescription/b.webp,prescription/other.webp}'$$, 'prescription_missing', 'the photo of somebody else is none'),
  ($$'{prescription/half.webp}'$$, 'prescription_missing', 'nor is one that did not arrive'),
  ($$'{complaint_photo/a.webp}'$$, 'prescription_missing', 'nor one of another kind'),
  ($$'{prescription/nowhere.webp}'$$, 'prescription_missing', 'nor one that is not there'),
  ($$'{prescription/b.webp,prescription/c.webp,prescription/a.webp}'$$, 'done', 'three photos are fine')
) as t (photos, said, what);
select is(pg_temp.says(format('select pg_temp.send(90, store => %s)', t.store)), t.said, t.what)
from (values
  (8, 'store_not_available', 'a restaurant takes no prescription'), (99, 'store_not_available', 'nor does a store that is not there'),
  (9, 'store_closed', 'a pharmacy has to be open')
) as t (store, said, what);
select is(pg_temp.says(format('select pg_temp.send(90, address => %s)', t.address)), t.said, t.what)
from (values
  (2, 'address_not_found', 'the address of somebody else is none'), (4, 'zone_not_available', 'an area that is closed is refused'),
  (5, 'zone_not_available', 'and one of another town')
) as t (address, said, what);
select is(pg_temp.says($$select pg_temp.send(90, note => repeat('a', 501))$$), 'text_too_long', 'a note has its limit');
select is(
  pg_temp.says('select public.request_prescription(null, pg_temp.store(3), pg_temp.address(1), array[''prescription/b.webp''])'), 'cart_invalid',
  'a request has a name, so that a second press finds it'
);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values ('first', pg_temp.send(1, '{prescription/b.webp,prescription/a.webp,prescription/b.webp}', note => '  علبة واحدة بس  '));
select is(pg_temp.send(1, '{prescription/c.webp}'), (select id from ids where name = 'first'), 'a second press finds the first request');
select results_eq(
  $$select r.status::text, r.customer_name, r.store_name, r.zone_name_en, r.customer_note, r.delivery_fee_cents, r.address_id
    from public.prescription_requests as r$$,
  $$values ('pending', 'Person 1', 'صيدلية 3', 'near', 'علبة واحدة بس', 1500, pg_temp.address(1))$$,
  'the request has its copies, and there is one'
);
select results_eq(
  'select image_path from public.prescription_images order by position',
  $$values ('prescription/b.webp'), ('prescription/a.webp')$$, 'the photos stay in their order, each once'
);
select pg_temp.send(2);
select pg_temp.send(3);
select is(pg_temp.says('select pg_temp.send(4)'), 'too_many_prescriptions', 'three that wait are the most');
select pg_temp.sign_in(2);
select is(pg_temp.says($$select pg_temp.send(4, '{prescription/other.webp}', address => 2)$$), 'done', 'somebody else has their own three');
select is(pg_temp.says('select public.cancel_prescription(pg_temp.id_of(1))'), 'prescription_not_found', 'nobody cancels for another customer');
select pg_temp.sign_in(3);
select is(pg_temp.says('select pg_temp.send(90)'), 'not_allowed', 'a pharmacy sends none');
select is(pg_temp.says('select public.cancel_prescription(pg_temp.id_of(1))'), 'not_allowed', 'and cancels none');

-- cancelling, and turning down

select pg_temp.sign_in(1);
select lives_ok('select public.cancel_prescription(pg_temp.id_of(2))', 'a customer cancels before the quote');
select lives_ok('select public.cancel_prescription(pg_temp.id_of(2))', 'and pressing again is fine');
select ok((pg_temp.sent(2)).status = 'cancelled' and (pg_temp.sent(2)).closed_at is not null, 'the request is over');
select is(pg_temp.says('select pg_temp.send(4)'), 'done', 'which makes room for another one');
select is(pg_temp.says($$select public.reject_prescription(pg_temp.id_of(3), 'مش متوفر')$$), 'not_allowed', 'a customer does not answer for the pharmacy');
select pg_temp.sign_in(4);
select is(pg_temp.says($$select public.reject_prescription(pg_temp.id_of(3), 'مش متوفر')$$), 'prescription_not_found', 'nor does another pharmacy');
select pg_temp.sign_in(3);
select is(pg_temp.says($$select public.reject_prescription(pg_temp.id_of(3), ' x ')$$), 'reason_invalid', 'the customer has to hear why');
select is(pg_temp.says($$select public.reject_prescription(pg_temp.id_of(2), 'مش متوفر')$$), 'prescription_changed', 'a request that was cancelled is over');
select lives_ok($$select public.reject_prescription(pg_temp.id_of(3), ' الصورة مش واضحة ')$$, 'a pharmacy turns a request down');
select lives_ok($$select public.reject_prescription(pg_temp.id_of(3), 'الصورة مش واضحة')$$, 'and pressing again is fine');
select is((pg_temp.sent(3)).status || ': ' || (pg_temp.sent(3)).status_reason, 'rejected: الصورة مش واضحة', 'with the reason');
select is(pg_temp.says('select pg_temp.offer(3)'), 'prescription_changed', 'no quote comes after that');

-- the quote

select is(pg_temp.says(format('select pg_temp.offer(1, %L)', t.items)), t.said, t.what)
from (values
  (null, 'quote_invalid', 'a quote has items'), ('{}', 'quote_invalid', 'in a list'), ('[]', 'quote_invalid', 'that is not empty'),
  ('[7]', 'quote_invalid', 'of things with a name'),
  ('[{"name": "  ", "pieces": 1, "price_cents": 100}]', 'quote_invalid', 'which is not blank'),
  (format('[{"name": "%s", "pieces": 1, "price_cents": 100}]', repeat('a', 101)), 'quote_invalid', 'or too long'),
  ('[{"name": "A", "pieces": 0, "price_cents": 100}]', 'quote_invalid', 'there is at least one piece'),
  ('[{"name": "A", "pieces": 100, "price_cents": 100}]', 'quote_invalid', 'and 99 at the most'),
  ('[{"name": "A", "pieces": 1.5, "price_cents": 100}]', 'quote_invalid', 'and no half of one'),
  ('[{"name": "A", "price_cents": 100}]', 'quote_invalid', 'something with a price has an amount'),
  ('[{"name": "A", "pieces": 1, "price_cents": 0}]', 'quote_invalid', 'nothing is for free'),
  ('[{"name": "A", "pieces": 1}]', 'quote_invalid', 'at least one item is available'),
  ((select jsonb_agg(jsonb_build_object('name', 'A', 'pieces', 1, 'price_cents', 100)) from generate_series(1, 51))::text, 'quote_invalid', '50 lines are the most'),
  ('[{"name": "A", "pieces": 1, "price_cents": 100001}]', 'order_too_big', 'a quote over the limit of the town is not sent'),
  ('[{"name": "A", "pieces": 99, "price_cents": 2000000000}]', 'order_too_big', 'however large it is'),
  ('[{"name": "A", "pieces": 1, "price_cents": 100000}]', 'done', 'one that is just within it is')
) as t (items, said, what);
select is(pg_temp.says('select pg_temp.offer(1, minutes => 4)'), 'prep_time_invalid', 'the time to prepare is that of an order');
select is(pg_temp.says('select pg_temp.offer(1, minutes => null)'), 'prep_time_invalid', 'and has to be there');
select is(pg_temp.says($$select pg_temp.offer(1, note => repeat('a', 501))$$), 'text_too_long', 'the note has its limit');
select pg_temp.sign_in(4);
select is(pg_temp.says('select pg_temp.offer(1)'), 'prescription_not_found', 'another pharmacy quotes nothing');
select pg_temp.sign_in(1);
select is(pg_temp.says('select pg_temp.offer(1)'), 'not_allowed', 'nor does the customer');
select is(pg_temp.says('select pg_temp.accept(1)'), 'prescription_changed', 'there is nothing to accept yet');
select pg_temp.sign_in(3);
select lives_ok($$select pg_temp.offer(1, note => ' اسأل دكتورك ')$$, 'the pharmacy sends its quote');
select results_eq(
  'select name, pieces, is_available, unit_price_cents from public.prescription_quote_items order by position',
  $$values ('Augmentin 1g', 1, true, 18500), ('Panadol', 2, true, 4800), ('Brufen 400', 1, false, null)$$,
  'with what it has, and what it has not'
);
select ok(
  (r).status = 'quoted' and (r).prep_minutes = 20 and (r).pharmacist_note = 'اسأل دكتورك' and (r).expires_at = (r).quoted_at + interval '2 hours',
  'it is valid for as long as the admin says'
) from (select pg_temp.sent(1) as r) as t;

-- a quote is corrected until the customer answers

create temp table quotes as select 1 as n, (pg_temp.sent(1)).quoted_at as at;
grant all on quotes to authenticated;
select pg_temp.offer(1, note => 'اسأل دكتورك');
select is((pg_temp.sent(1)).quoted_at, (select at from quotes), 'the same quote again is a second press, and stays the same quote');
select pg_temp.offer(1, note => 'اسأل دكتورك', seen => (select at from quotes));
select ok((pg_temp.sent(1)).quoted_at > (select at from quotes), 'somebody who has seen it and sends it again gives the customer more time');
update quotes set at = (pg_temp.sent(1)).quoted_at;
select is(
  pg_temp.says('select pg_temp.offer(1, minutes => 30)'), 'prescription_changed', 'another device that has not seen the quote does not write over it'
);
select lives_ok(
  $$select pg_temp.offer(1, '[{"name": "Augmentin 1g", "pieces": 1, "price_cents": 18500}, {"name": "Panadol", "pieces": 2, "price_cents": 4800}]', seen => (select at from quotes))$$,
  'the pharmacy corrects its quote'
);
select ok((pg_temp.sent(1)).quoted_at > (select at from quotes), 'and its time starts again');
select is((select count(*) from public.prescription_quote_items), 2::bigint, 'the new items take the place of the old ones');
select is(pg_temp.says($$select public.reject_prescription(pg_temp.id_of(1), 'مش متوفر')$$), 'done', 'the pharmacy may take a quote back until it is accepted');

-- the price

select pg_temp.sign_in(1);
select is(pg_temp.says('select public.cancel_prescription(pg_temp.id_of(1))'), 'prescription_changed', 'a quote is turned down, and not cancelled');
create function pg_temp.price(address integer, code text default null, use_wallet boolean default false) returns text language sql as $$
  select concat_ws(' ', q ->> 'state', q ->> 'items_total_cents', q ->> 'delivery_fee_cents', q -> 'coupon' ->> 'discount_cents', q ->> 'wallet_cents', q ->> 'cash_due_cents')
  from public.price_prescription(pg_temp.id_of(1), pg_temp.address(address), code, use_wallet) as q $$;
grant execute on function pg_temp.price(integer, text, boolean) to authenticated;
select is(pg_temp.price(1), 'open 28100 1500 0 29600', 'the customer pays the prices of the pharmacist: no offer of the store counts');
select is(pg_temp.price(3), 'open 28100 2500 0 30600', 'another area has its own fee');
select is(pg_temp.price(1, 'tenoff', true), 'open 28100 1500 1000 3000 25600', 'a coupon and the balance count as in a cart');
select is(pg_temp.says('select pg_temp.price(2)'), 'address_not_found', 'it goes to an address of theirs');
select is(pg_temp.says('select pg_temp.price(4)'), 'zone_not_available', 'in an area that is open');
select pg_temp.sign_in(2);
select is(pg_temp.says('select pg_temp.price(2)'), 'prescription_not_found', 'nobody else asks for the price');
reset role;
update public.zones set delivery_fee_cents = 1900 where name_en = 'near';
set local role authenticated;
select pg_temp.sign_in(1);
select is(pg_temp.price(1), 'open 28100 1500 0 29600', 'the fee is the one from when it was sent');

-- accepting

select is(pg_temp.says(format('select pg_temp.accept(1, %s)', t.args)), t.said, t.what)
from (values
  ('29600, seen => (select at from quotes)', 'quote_changed', 'a quote that was corrected is shown again first'),
  ('29500', 'price_changed', 'nobody pays what they did not see'), ('30600, 3', 'done', 'the fee follows another address'),
  ('29600, 3', 'price_changed', 'and is seen first'), ('29600, 2', 'address_not_found', 'the address is theirs'),
  ('29600, 4', 'zone_not_available', 'and its area open'),
  ('28600, code => ''UNSEEN''', 'price_changed', 'a coupon that they did not try first does not count, or its price would tell that it exists'), ('26600, wallet => 2000', 'price_changed', 'the balance is what they saw')
) as t (args, said, what);
select pg_temp.sign_in(2);
select is(pg_temp.says('select pg_temp.accept(1, address => 2)'), 'prescription_not_found', 'nobody accepts for another customer');
reset role;
update public.stores set is_paused = true where id = pg_temp.store(3);
set local role authenticated;
select pg_temp.sign_in(1);
select is(pg_temp.says('select pg_temp.accept(1)'), 'store_closed', 'a pharmacy that closed prepares nothing');
reset role;
update public.stores set is_paused = false where id = pg_temp.store(3);
update public.profiles set status = 'suspended' where id = pg_temp.person(3);
set local role authenticated;
select is(pg_temp.says('select pg_temp.accept(1)'), 'store_not_available', 'nor does one that was suspended');
select is(pg_temp.says('select pg_temp.price(1)'), 'store_not_available', 'whose quote has no price any more');
select is(pg_temp.says('select pg_temp.send(90)'), 'store_not_available', 'and which gets no other prescription');
reset role;
update public.profiles set status = 'active' where id = pg_temp.person(3);
update public.prescription_requests set expires_at = now(), closes_at = now() where id = pg_temp.id_of(1);
set local role authenticated;
select is(pg_temp.says('select pg_temp.accept(1)'), 'quote_expired', 'a quote whose time is over is not accepted, also before the job has come by');
select is(pg_temp.says('select pg_temp.price(1)'), 'quote_expired', 'nor priced');
select is(
  pg_temp.says('select public.decline_prescription_quote(pg_temp.id_of(1), (pg_temp.sent(1)).quoted_at)'), 'quote_expired', 'nor turned down'
);
reset role;
update public.prescription_requests set expires_at = now() + interval '1 hour', closes_at = now() + interval '1 hour' where id = pg_temp.id_of(1);
set local role authenticated;

insert into ids values ('order', pg_temp.accept(1, 25600, code => 'TENOFF', wallet => 3000));
select is((select id from ids where name = 'order'), pg_temp.id_of(1), 'the order has the id of the request, so its link goes on');
select is(pg_temp.accept(1, 1), pg_temp.id_of(1), 'a second press finds the order');
select results_eq(
  $$select o.number, o.status::text, o.prep_minutes::integer, o.accepted_at is not null, o.items_original_cents, o.items_total_cents, o.delivery_fee_cents,
      o.has_prescription, o.note, o.delivery_minutes::integer
    from public.orders as o$$,
  $$select (pg_temp.sent(1)).number, 'accepted', 20, true, 28100, 28100, 1500, true, null::text, 20$$,
  'and its number, and is being prepared at once'
);
select results_eq(
  'select name, pieces, unit_original_cents, unit_price_cents, line_total_cents, product_id, prescription_path from public.order_items order by position',
  $$values ('Augmentin 1g', 1, 18500, 18500, 18500, null::uuid, null::text), ('Panadol', 2, 4800, 4800, 9600, null, null)$$, 'with the items of the quote'
);
select results_eq(
  'select gross_cents, coupon_discount_cents, wallet_cents, cash_due_cents from public.order_payments', 'values (29600, 1000, 3000, 25600)',
  'the coupon and the balance'
);
select is((select street from public.order_contacts), 'شارع 1', 'and the address');
select is(
  (select string_agg(h.to_status::text, ' ' order by h.id) from public.order_status_history as h), 'pending accepted', 'its history has both steps'
);
select ok((r).status = 'accepted' and (r).order_id = (r).id and (r).closed_at is not null, 'the request says what became of it')
from (select pg_temp.sent(1) as r) as t;
select is(
  pg_temp.says('select public.decline_prescription_quote(pg_temp.id_of(1), (pg_temp.sent(1)).quoted_at)'), 'prescription_changed',
  'it is not turned down any more'
);
select pg_temp.sign_in(3);
select is(
  pg_temp.says('select pg_temp.offer(1, minutes => 45, seen => (pg_temp.sent(1)).quoted_at)'), 'prescription_changed', 'nor is its quote corrected'
);
reset role;
select is((select sum(amount_cents) from public.wallet_entries where profile_id = pg_temp.person(1)), 0::bigint, 'the balance is spent once');
select is((select count(*) from public.coupon_redemptions where order_id = pg_temp.id_of(1)), 1::bigint, 'and the coupon used once');

-- who learns of it. the driver takes the order first.

set local role authenticated;
select pg_temp.sign_in(5);
select is((select pay_store_cents || ' ' || collect_cents from public.order_offers), '28100 25600', 'drivers are offered it, with the amounts');
select public.claim_order(pg_temp.id_of(1));
create function pg_temp.sees() returns text language sql as $$
  select concat_ws(' ',
    (select count(*) from public.prescription_requests where id = pg_temp.id_of(1)),
    (select count(*) from public.prescription_images where request_id = pg_temp.id_of(1)),
    (select count(*) from public.prescription_quote_items where request_id = pg_temp.id_of(1)),
    (select count(*) from public.order_items where order_id = pg_temp.id_of(1)),
    public.can_read_media('prescription/b.webp')
  ) $$;
grant execute on function pg_temp.sees() to authenticated;
create function pg_temp.sees_as(n integer) returns text language plpgsql as $$
begin
  perform pg_temp.sign_in(n);
  return pg_temp.sees();
end;
$$;
grant execute on function pg_temp.sees_as(integer) to authenticated;
select is(pg_temp.sees_as(t.n), t.sees, t.what)
from (values
  (1, '1 2 2 2 t', 'the customer sees their prescription, its quote and its photos'), (2, '0 0 0 0 f', 'another customer sees nothing'),
  (3, '1 2 2 2 t', 'the pharmacy sees them'), (4, '0 0 0 0 f', 'another pharmacy sees nothing'),
  (5, '0 0 0 0 f', 'the driver of the order sees nothing, and not what is in the bag'), (6, '0 0 0 0 f', 'nor does another driver'),
  (7, '1 2 2 2 t', 'an admin sees them')
) as t (n, sees, what);
reset role;
update public.profiles set status = 'suspended' where id = pg_temp.person(3);
set local role authenticated;
select is(pg_temp.sees_as(3), '0 0 0 0 f', 'a pharmacy that was suspended sees nothing any more');
reset role;
update public.profiles set status = 'active' where id = pg_temp.person(3);
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok(format('select * from public.%I', t.name), '42501', null, format('a guest cannot read %s', t.name))
from (values ('prescription_requests'), ('prescription_images'), ('prescription_quote_items')) as t (name);
reset role;

-- turning a quote down, and one that nobody answers

set local role authenticated;
select pg_temp.sign_in(1);
select pg_temp.send(5);
select pg_temp.send(6);
select pg_temp.send(7);
select pg_temp.sign_in(3);
select pg_temp.offer(n) from generate_series(5, 6) as n;
select pg_temp.sign_in(1);
select is(pg_temp.says('select public.decline_prescription_quote(pg_temp.id_of(5), now() - interval ''1 day'')'), 'quote_changed', 'a corrected quote is seen before it is turned down');
select lives_ok('select public.decline_prescription_quote(pg_temp.id_of(5), (pg_temp.sent(5)).quoted_at)', 'a customer turns a quote down');
select lives_ok('select public.decline_prescription_quote(pg_temp.id_of(5), (pg_temp.sent(5)).quoted_at)', 'and pressing again is fine');
select is(pg_temp.says('select pg_temp.accept(5)'), 'prescription_changed', 'there is no way back');
reset role;
update public.prescription_requests set expires_at = now() - interval '1 minute', closes_at = now() - interval '1 minute' where id = pg_temp.id_of(6);
set local role authenticated;
select pg_temp.send(8);
select is(pg_temp.says('select pg_temp.send(9)'), 'done', 'a quote whose time is over takes no place among the three');
reset role;
select private.expire_prescriptions();
select results_eq(
  $$select status::text from public.prescription_requests order by request_id$$,
  $$values ('accepted'), ('cancelled'), ('rejected'), ('declined'), ('expired'), ('pending'), ('pending')$$,
  'the job ends the quotes whose time is over, and nothing else'
);
select is((pg_temp.sent(6)).closed_at, (pg_temp.sent(6)).expires_at, 'at the time that the customer was told');
select is((select schedule from cron.job where jobname = 'expire-prescriptions'), '*/5 * * * *', 'it runs every five minutes');

-- photos that were sent stay

set local role service_role;
select is_empty('select path from public.take_unused_media()', 'the photo of a request stays, however old it is');
reset role;
select ok(
  pg_get_functiondef('public.request_prescription(uuid, uuid, uuid, text[], text)'::regprocedure) ~ 'for key share', 'a request holds its photos until it is written'
);
-- one session cannot race with itself, and holds these rows since it sent the request. so this looks for the locks that make another one wait.
select ok(pg_get_functiondef(t.name::regprocedure) ~ t.lock, t.what)
from (values
  ('public.accept_prescription_quote(uuid, timestamptz, uuid, integer, text, integer)', 'from public\.profiles as p where p\.id = [^;]* for update', 'accepting holds the customer, for their balance'),
  ('public.accept_prescription_quote(uuid, timestamptz, uuid, integer, text, integer)', 'from public\.coupons as c[^;]*for update', 'and the coupon, for its last use'),
  ('private.my_prescription(uuid)', 'for update', 'whatever a customer answers holds the request'),
  ('private.prescription_of_my_store(uuid)', 'for update', 'as does what the pharmacy answers')
) as t (name, lock, what);
-- how long a quote is valid is for admins to say

set local role authenticated;
select pg_temp.sign_in(7);
select lives_ok('update public.platform_settings set quote_minutes = 1440', 'an admin says how long a quote is valid');
select is((select quote_minutes from public.platform_settings), 1440::smallint, 'and reads it');
select throws_ok(format('update public.platform_settings set quote_minutes = %s', t.minutes), '23514', null, format('but not %s minutes', t.minutes))
from (values (9), (1441)) as t (minutes);
select pg_temp.sign_in(3);
update public.platform_settings set quote_minutes = 60;
select is_empty('select quote_minutes from public.platform_settings', 'a pharmacy does not see it');
reset role;
select is((select quote_minutes from public.platform_settings), 1440::smallint, 'and does not change it');

select ok(
  not has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute'), format('guests cannot call %s', p.proname)
)
from pg_proc as p
where p.pronamespace = 'public'::regnamespace and p.proname in (
  'request_prescription', 'cancel_prescription', 'reject_prescription', 'quote_prescription', 'price_prescription', 'accept_prescription_quote',
  'decline_prescription_quote'
)
order by p.proname;

select * from finish();
rollback;
