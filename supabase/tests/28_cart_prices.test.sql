-- what a cart costs. packages/shared has the cases of single lines too: the menu must show what an order will cost.
begin;
create extension if not exists pgtap with schema extensions;
select plan(59);

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.store(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-9000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.category(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-a000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.product(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-b000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.opt(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-d000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.grp(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.offer_id(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-e000-%s', lpad(n::text, 12, '0'))::uuid $$;

-- store 1 has the menu, 2 two offers on one item, 3 a minimum and an offer on the order, 4 expensive things, 5 no session of a merchant.
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 5) as n;
update public.profiles set full_name = 'Test', role = 'merchant', status = 'active' where id in (select pg_temp.person(n) from generate_series(1, 4) as n);
update public.profiles set full_name = 'Test', role = 'merchant', status = 'suspended' where id = pg_temp.person(5);
update public.sections set allows_prescription = true where slug = 'restaurants';
update public.centers set max_order_cents = 100000 where slug = 'el-qusiya';
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, is_active)
select c.id, 'منطقة', t.name, 1500, t.open
from (values ('el-qusiya', 'test-zone', true), ('el-qusiya', 'test-closed', false), ('manfalut', 'test-far', true)) as t (center, name, open)
join public.centers as c on c.slug = t.center;
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address, min_order_cents)
select pg_temp.store(n), pg_temp.person(n), s.id, z.center_id, z.id, 'محل', '01012345678', 'شارع الجيش', case n when 3 then 5000 else 0 end
from generate_series(1, 5) as n, public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.store_hours (store_id, weekday, opens_at, closes_at)
select pg_temp.store(n), d, '00:00', '00:00' from generate_series(1, 5) as n, generate_series(0, 6) as d;

-- category n belongs to store n. 10 and 11 are more of store 1, and 11 is hidden.
insert into public.store_categories (id, store_id, name, is_hidden)
select pg_temp.category(n), pg_temp.store(n), 'فئة', false from generate_series(1, 5) as n
union all select pg_temp.category(10), pg_temp.store(1), 'مشويات', false
union all select pg_temp.category(11), pg_temp.store(1), 'مخفية', true;
insert into public.products (id, store_id, category_id, name, name_en, sale_unit, price_cents, is_available, requires_prescription)
select pg_temp.product(t.n), pg_temp.store(t.store), pg_temp.category(t.category), t.name, t.name_en, t.unit::public.sale_unit, t.cents, t.available, t.rx
from (values
  (1, 1, 10, 'كفتة', 'Kofta', 'piece', 12000, true, false), (2, 1, 1, 'حواوشي', null, 'piece', 4500, true, false),
  (3, 1, 1, 'ليمون', null, 'piece', 2500, true, false), (4, 1, 1, 'طماطم', null, 'kg', 3550, true, false),
  (5, 1, 1, 'بطاطس', null, 'kg', 2000, true, false), (6, 1, 1, 'خيار', null, 'kg', 3333, true, false),
  (7, 1, 1, 'لحمة', null, 'kg', 10000, true, false), (8, 1, 1, 'خلص', null, 'piece', 1000, false, false),
  (9, 1, 1, 'دوا', null, 'piece', 1000, true, true), (10, 1, 11, 'مخفي', null, 'piece', 1000, true, false),
  (11, 1, 1, 'طاجن', null, 'piece', 5500, true, false), (12, 1, 1, 'اختياراته خلصت', null, 'piece', 5500, true, false),
  (20, 2, 2, 'عرضين', null, 'piece', 10000, true, false), (30, 3, 3, 'صنف', null, 'piece', 6000, true, false),
  (31, 3, 3, 'أصغر', null, 'piece', 4900, true, false),
  (40, 4, 4, 'غالي', null, 'piece', 50500, true, false), (41, 4, 4, 'على الحد', null, 'piece', 50000, true, false),
  (42, 4, 4, 'أغلى حاجة', null, 'piece', 2000000000, true, false), (50, 5, 5, 'موقوف', null, 'piece', 1000, true, false)
) as t (n, store, category, name, name_en, unit, cents, available, rx);
insert into public.product_option_groups (id, store_id, product_id, name, name_en, min_select, max_select, position) values
  (pg_temp.grp(1), pg_temp.store(1), pg_temp.product(1), 'إضافات', 'Extras', 0, 2, 1),
  (pg_temp.grp(2), pg_temp.store(1), pg_temp.product(11), 'الحجم', null, 1, 1, 1),
  (pg_temp.grp(3), pg_temp.store(1), pg_temp.product(12), 'الحجم', null, 1, 1, 1),
  (pg_temp.grp(4), pg_temp.store(1), pg_temp.product(7), 'التقطيع', null, 0, 1, 1);
insert into public.product_options (id, store_id, group_id, name, name_en, price_cents, is_available, position) values
  (pg_temp.opt(1), pg_temp.store(1), pg_temp.grp(1), 'جبنة', 'Cheese', 1500, true, 1),
  (pg_temp.opt(2), pg_temp.store(1), pg_temp.grp(1), 'طحينة', null, 500, true, 2),
  (pg_temp.opt(3), pg_temp.store(1), pg_temp.grp(1), 'سلطة', null, 500, true, 3),
  (pg_temp.opt(4), pg_temp.store(1), pg_temp.grp(1), 'خلصت', null, 500, false, 4),
  (pg_temp.opt(5), pg_temp.store(1), pg_temp.grp(2), 'وسط', null, 1000, true, 1),
  (pg_temp.opt(6), pg_temp.store(1), pg_temp.grp(3), 'خلص', null, 0, false, 1),
  (pg_temp.opt(7), pg_temp.store(1), pg_temp.grp(4), 'فرم', null, 1000, true, 1);
insert into public.offers (id, store_id, target, product_id, category_id, discount_type, percent, amount_cents, min_order_cents, starts_at, ends_at)
select pg_temp.offer_id(t.n), pg_temp.store(t.store), t.target::public.offer_target, pg_temp.product(t.product), pg_temp.category(t.category),
  t.type::public.discount_type, t.percent, t.amount, t.minimum, now() - interval '1 day', now() + interval '1 day'
from (values
  (1, 1, 'category', null, 10, 'percent', 20, null, null), (2, 1, 'order', null, null, 'amount', null, 2000, 20000),
  (3, 2, 'store', null, null, 'percent', 10, null, null), (4, 2, 'product', 20, null, 'amount', null, 1500, null),
  (5, 3, 'order', null, null, 'amount', null, 2000, 6000)
) as t (n, store, target, product, category, type, percent, amount, minimum);

create function pg_temp.item(product integer, amount integer default 1, options integer[] default '{}', kilo boolean default false)
returns jsonb language sql as $$
  select jsonb_build_object(
    'product_id', pg_temp.product(product),
    'option_ids', (select coalesce(jsonb_agg(pg_temp.opt(o)), '[]') from unnest(options) as o),
    case when kilo then 'grams' else 'pieces' end, amount
  ) $$;
create function pg_temp.cart(store integer, variadic items jsonb[]) returns jsonb language sql as $$
  select private.price_cart(
    pg_temp.store(store), to_jsonb(items), (select id from public.zones where name_en = 'test-zone'), now()
  ) $$;
create function pg_temp.line(item jsonb) returns jsonb language sql as $$ select pg_temp.cart(1, item) -> 'lines' -> 0 $$;
create function pg_temp.numbers(quote jsonb) returns integer[] language sql as $$
  select array[
    (quote ->> 'items_original_cents')::integer, (quote ->> 'items_discount_cents')::integer, (quote ->> 'offer_discount_cents')::integer,
    (quote ->> 'items_total_cents')::integer, (quote ->> 'delivery_fee_cents')::integer, (quote ->> 'total_cents')::integer
  ] $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- the whole cart: items, their discounts, the discount on the order, what the store gets, delivery, total

select is(
  pg_temp.numbers(pg_temp.cart(1, pg_temp.item(1), pg_temp.item(2, 2), pg_temp.item(3))),
  array[23500, 2400, 2000, 19100, 1500, 20600], 'the best offer on each item, then the offer on the order, then delivery'
);
select is(
  pg_temp.cart(1, pg_temp.item(1), pg_temp.item(2, 2), pg_temp.item(3)) ->> 'order_offer_id', pg_temp.offer_id(2)::text,
  'it names the offer on the order'
);
select is(
  pg_temp.numbers(pg_temp.cart(1, pg_temp.item(1), pg_temp.item(2), pg_temp.item(3))),
  array[19000, 2400, 0, 16600, 1500, 18100], 'an offer on the order waits for its minimum'
);
select is(
  pg_temp.cart(1, pg_temp.item(1), pg_temp.item(2), pg_temp.item(3)) -> 'next_offer',
  '{"missing_cents": 3400, "min_order_cents": 20000, "percent": null, "amount_cents": 2000}'::jsonb, 'and says how much is missing'
);
select is(
  pg_temp.cart(1, pg_temp.item(1), pg_temp.item(2, 2), pg_temp.item(3)) -> 'next_offer', 'null'::jsonb, 'there is no next one after the last'
);
select is(
  private.price_cart(pg_temp.store(1), jsonb_build_array(pg_temp.item(3)), null, now()) - 'lines',
  jsonb_build_object(
    'state', 'open', 'items_original_cents', 2500, 'items_discount_cents', 0, 'order_offer_id', null, 'offer_discount_cents', 0,
    'items_total_cents', 2500, 'delivery_fee_cents', null, 'total_cents', 2500, 'min_order_cents', 0, 'max_order_cents', 100000,
    'is_below_min', false, 'is_over_max', false,
    'next_offer', jsonb_build_object('missing_cents', 17500, 'min_order_cents', 20000, 'percent', null, 'amount_cents', 2000)
  ), 'without an area there is no delivery fee yet'
);

-- one line

select is(
  pg_temp.line(pg_temp.item(1, 2, array[1])),
  jsonb_build_object(
    'product_id', pg_temp.product(1), 'problem', null, 'needs_prescription', false, 'name', 'كفتة', 'name_en', 'Kofta', 'sale_unit', 'piece', 'pieces', 2, 'grams', null,
    'options', jsonb_build_array(jsonb_build_object(
      'id', pg_temp.opt(1), 'group', 'إضافات', 'group_en', 'Extras', 'name', 'جبنة', 'name_en', 'Cheese', 'price_cents', 1500
    )),
    'offer_id', pg_temp.offer_id(1), 'unit_original_cents', 13500, 'unit_price_cents', 11100, 'original_cents', 27000, 'total_cents', 22200
  ), 'the discount is on the item, and its extras keep their price'
);
select is(pg_temp.line(pg_temp.item(4, 250, kilo => true)) ->> 'total_cents', '900', 'a quarter of a kilo ends on a quarter of a pound');
select is(pg_temp.line(pg_temp.item(5, 750, kilo => true)) ->> 'total_cents', '1500', 'three quarters of a kilo');
select is(pg_temp.line(pg_temp.item(6, 1250, kilo => true)) ->> 'total_cents', '4175', 'a kilo and a quarter');
select is(pg_temp.line(pg_temp.item(7, 2000, array[7], true)) ->> 'total_cents', '22000', 'an option of an item by weight is per kilo');
select results_eq(
  $$select (l ->> 'total_cents')::integer, l ->> 'offer_id' from (select pg_temp.cart(2, pg_temp.item(20)) -> 'lines' -> 0) as t (l)$$,
  $$values (8500, pg_temp.offer_id(4)::text)$$, 'an item gets its best offer only'
);

-- limits of the store and the town

select results_eq(
  $$select q ->> 'is_below_min', q ->> 'items_total_cents' from (select pg_temp.cart(3, pg_temp.item(30))) as t (q)$$,
  $$values ('false', '4000')$$, 'the discount on the order does not push it below the minimum'
);
select is(pg_temp.cart(3, pg_temp.item(31)) ->> 'is_below_min', 'true', 'the items are below the minimum');
select is(pg_temp.cart(4, pg_temp.item(40, 2)) ->> 'is_over_max', 'true', 'over the largest order of the town');
select is(pg_temp.cart(4, pg_temp.item(41, 2)) ->> 'is_over_max', 'false', 'exactly the largest order');
select results_eq(
  $$select q ->> 'is_over_max', q ->> 'items_total_cents' from (select pg_temp.cart(4, pg_temp.item(42, 3))) as t (q)$$,
  $$values ('true', '6000000000')$$, 'sums do not overflow'
);

-- lines with a problem stay in their place, and cost nothing

select results_eq(
  $$select l ->> 'problem', l ->> 'total_cents' from jsonb_array_elements(
      pg_temp.cart(1, pg_temp.item(2), pg_temp.item(8), pg_temp.item(3)) -> 'lines'
    ) as l$$,
  $$values (null, '4500'), ('sold_out', null), (null, '2500')$$, 'a sold out item is marked in its place'
);
select is(
  (pg_temp.cart(1, pg_temp.item(2), pg_temp.item(8), pg_temp.item(3)) ->> 'items_total_cents')::integer, 7000, 'and is not in the total'
);
select is(pg_temp.line(pg_temp.item(8)) ->> 'name', 'خلص', 'its name is still there');
select is(pg_temp.line(pg_temp.item(99)) ->> 'problem', 'gone', 'an item that was deleted');
select is(pg_temp.line(pg_temp.item(20)) ->> 'problem', 'gone', 'an item of another store');
select is(pg_temp.line(pg_temp.item(20)) ->> 'name', null, 'whose name is not told');
select is(pg_temp.line(pg_temp.item(10)) ->> 'problem', 'gone', 'an item of a hidden category');
select results_eq(
  $$select l ->> 'problem', l ->> 'needs_prescription', l ->> 'total_cents' from pg_temp.line(pg_temp.item(9)) as l$$,
  $$values (null, 'true', '1000')$$, 'an item that needs a prescription has a price, and says so'
);
select is(pg_temp.line(pg_temp.item(2)) ->> 'needs_prescription', 'false', 'others say that they need none');
select is(pg_temp.line(pg_temp.item(1, 1, array[5])) ->> 'problem', 'options', 'an option of another item');
select is(pg_temp.line(pg_temp.item(1, 1, array[1, 1])) ->> 'problem', 'options', 'the same option twice');
select is(pg_temp.line(pg_temp.item(1, 1, array[1, 2, 3])) ->> 'problem', 'options', 'more options than allowed');
select is(pg_temp.line(pg_temp.item(1, 1, array[4])) ->> 'problem', 'options', 'an option that is sold out');
select is(pg_temp.line(pg_temp.item(11)) ->> 'problem', 'options', 'a required choice that is missing');
select is(pg_temp.line(pg_temp.item(11, 1, array[5])) ->> 'total_cents', '6500', 'and one that was made');
select is(pg_temp.line(pg_temp.item(12)) ->> 'problem', 'options', 'a required choice with nothing left to choose');
select is(pg_temp.line(pg_temp.item(5, 1)) ->> 'problem', 'quantity', 'pieces of an item by weight');
select is(pg_temp.line(pg_temp.item(2, 250, kilo => true)) ->> 'problem', 'quantity', 'a weight of an item by the piece');
select is(pg_temp.line(pg_temp.item(5, 300, kilo => true)) ->> 'problem', 'quantity', 'weights go in quarters');
select is(pg_temp.line(pg_temp.item(2, 0)) ->> 'problem', 'quantity', 'no pieces');
select is(pg_temp.line(pg_temp.item(2, 99)) ->> 'problem', null, '99 pieces');
select is(pg_temp.line(pg_temp.item(2, 100)) ->> 'problem', 'quantity', '100 pieces');
select is(pg_temp.line(pg_temp.item(5, 50000, kilo => true)) ->> 'problem', null, '50 kilos');
select is(pg_temp.line(pg_temp.item(5, 50250, kilo => true)) ->> 'problem', 'quantity', 'more than 50 kilos');

-- a cart that is none

create function pg_temp.raw(items text) returns jsonb language sql as $$ select public.quote_cart(pg_temp.store(1), items::jsonb) $$;
grant execute on function pg_temp.raw(text) to anon, authenticated;
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$select pg_temp.raw('[]')$$, 'P0001', 'cart_empty', 'an empty cart');
select throws_ok('select pg_temp.raw(null)', 'P0001', 'cart_invalid', 'no cart at all');
select throws_ok($$select pg_temp.raw('{}')$$, 'P0001', 'cart_invalid', 'not a list');
select throws_ok($$select pg_temp.raw('[1]')$$, 'P0001', 'cart_invalid', 'not a list of items');
select throws_ok($$select pg_temp.raw('[{"product_id": "1", "pieces": 1}]')$$, 'P0001', 'cart_invalid', 'not an id');
select throws_ok($$select pg_temp.raw('[{"pieces": 1.5}]')$$, 'P0001', 'cart_invalid', 'half a piece');
select throws_ok(
  $$select public.quote_cart(pg_temp.store(1), (select jsonb_agg(pg_temp.item(2)) from generate_series(1, 51)))$$,
  'P0001', 'cart_invalid', '51 lines'
);
select lives_ok(
  $$select public.quote_cart(pg_temp.store(1), (select jsonb_agg(pg_temp.item(2)) from generate_series(1, 50)))$$, '50 lines'
);
select is(pg_temp.raw('[{"product_id": null, "pieces": 1}]') -> 'lines' -> 0 ->> 'problem', 'gone', 'an item without an id is gone');

-- who asks, and about which store

select is(
  (public.quote_cart(pg_temp.store(1), jsonb_build_array(pg_temp.item(3))) ->> 'total_cents')::integer, 2500, 'a guest gets a price'
);
select throws_ok(
  $$select public.quote_cart(pg_temp.store(5), jsonb_build_array(pg_temp.item(50)))$$, 'P0001', 'store_not_available', 'a store that is not public'
);
select throws_ok(
  $$select public.quote_cart(gen_random_uuid(), jsonb_build_array(pg_temp.item(50)))$$, 'P0001', 'store_not_available', 'a store that does not exist'
);
reset role;
create function pg_temp.to_zone(zone text) returns jsonb language sql security definer as $$
  select public.quote_cart(pg_temp.store(1), jsonb_build_array(pg_temp.item(3)), (select id from public.zones where name_en = zone)) $$;
select is((pg_temp.to_zone('test-zone') ->> 'delivery_fee_cents')::integer, 1500, 'an area of the town');
select throws_ok($$select pg_temp.to_zone('test-far')$$, 'P0001', 'zone_not_available', 'an area of another town');
select throws_ok($$select pg_temp.to_zone('test-closed')$$, 'P0001', 'zone_not_available', 'an area that is closed');

set local request.jwt.claims = '';
delete from public.store_hours where store_id = pg_temp.store(1);
select results_eq(
  $$select q ->> 'state', q ->> 'total_cents' from (select pg_temp.cart(1, pg_temp.item(3))) as t (q)$$,
  $$values ('closed', '4000')$$, 'a closed store still has prices'
);
update public.stores set is_paused = true where id = pg_temp.store(1);
select is(pg_temp.cart(1, pg_temp.item(3)) ->> 'state', 'paused', 'a paused store says so');
select ok(
  not has_function_privilege('anon', 'private.price_cart(uuid, jsonb, bigint, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.price_cart(uuid, jsonb, bigint, timestamptz)', 'execute'),
  'only other functions choose the moment'
);

select * from finish();
rollback;
