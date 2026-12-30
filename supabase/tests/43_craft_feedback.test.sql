-- after a job: the customer rates the craftsman, both sides may report a problem, and partners answer their reviews.
begin;
create extension if not exists pgtap with schema extensions;
-- tells how a row is locked. one session cannot race with itself, so the tests look for the lock that makes another one wait.
create extension if not exists pgrowlocks with schema extensions;
select plan(74);

-- 1 and 2 are customers, 3 an admin, 4 and 5 merchants, 6 and 7 craftsmen, 8 a driver.
insert into auth.users (id, phone)
select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid, (201000000000 + n)::text
from generate_series(1, 8) as n;
update public.profiles as p
set full_name = t.name, role = t.role::public.app_role, status = 'active'
from (values
  (1, 'سارة محمد', 'customer'), (2, 'كريم', 'customer'), (3, 'Admin', 'admin'), (4, 'Merchant', 'merchant'), (5, 'Other', 'merchant'),
  (6, 'محمد', 'craftsman'), (7, 'سيد', 'craftsman'), (8, 'Driver', 'driver')
) as t (n, name, role)
where p.id = format('00000000-0000-4000-8000-%s', lpad(t.n::text, 12, '0'))::uuid;
create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.request(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-d000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.order_id(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', case when n = 0 then '{"role": "anon"}' else format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(n)) end, true) $$;

insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents)
select id, 'الحمراء', 'test-zone', 1500 from public.centers where slug = 'el-qusiya';
insert into public.craftsmen (profile_id, center_id) select pg_temp.person(n), c.id from unnest(array[6, 7]) as n, public.centers as c where c.slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select format('00000000-0000-4000-9000-00000000000%s', n)::uuid, pg_temp.person(n), s.id, z.center_id, z.id, 'مشويات', '01012345678', 'شارع الجيش'
from unnest(array[4, 5]) as n, public.sections as s, public.zones as z where s.slug = 'restaurants' and z.name_en = 'test-zone';
insert into public.store_categories (id, store_id, name)
select format('00000000-0000-4000-a000-00000000000%s', n)::uuid, format('00000000-0000-4000-9000-00000000000%s', n)::uuid, 'فئة' from unnest(array[4, 5]) as n;
insert into public.products (store_id, category_id, name, price_cents)
select format('00000000-0000-4000-9000-00000000000%s', n)::uuid, format('00000000-0000-4000-a000-00000000000%s', n)::uuid, 'صنف', 1000 from unnest(array[4, 5]) as n;
insert into public.orders (
  id, customer_id, store_id, center_id, zone_id, customer_name, store_name, store_phone, store_address,
  zone_name_ar, zone_name_en, is_returnable, items_original_cents, items_total_cents, delivery_fee_cents
)
select pg_temp.order_id(n), pg_temp.person(1), s.id, s.center_id, s.zone_id, 'سارة محمد', s.name, s.phone, s.address, 'الحمراء', 'El Hamra', false, 20000, 20000, 1500
from generate_series(1, 2) as n, public.stores as s where s.merchant_id = pg_temp.person(4);
insert into public.store_reviews (order_id, store_id, reviewer_name, stars, comment)
select pg_temp.order_id(n), '00000000-0000-4000-9000-000000000004', 'سارة', case n when 1 then 5 else 2 end, 'تعليق' from generate_series(1, 2) as n;
insert into public.media (path, kind, owner_id, content_type, size_bytes, uploaded_at) values
  ('complaint_photo/1.webp', 'complaint_photo', pg_temp.person(1), 'image/webp', 1, now()), ('complaint_photo/2.webp', 'complaint_photo', pg_temp.person(1), 'image/webp', 1, now());

-- customer 1 asked for all of them but 9, and craftsman 6 took them. each ended as it says, some time ago.
create function pg_temp.job(n integer, last_status text, ago interval default interval '1 minute', who integer default 1, craftsman integer default 6) returns void language plpgsql as $$
begin
  insert into public.service_requests (id, customer_id, center_id, zone_id, trade_id, zone_name_ar, zone_name_en, trade_name_ar, trade_name_en, description, timing)
  select pg_temp.request(n), pg_temp.person(who), z.center_id, z.id, t.id, z.name_ar, z.name_en, t.name_ar, t.name_en, 'حنفية بتنقط', 'now'
  from public.zones as z, public.trades as t where z.name_en = 'test-zone' and t.slug = 'plumber';
  insert into public.service_request_contacts (request_id, customer_name, phone, address_label, street)
  select pg_temp.request(n), p.full_name, p.phone, 'البيت', 'شارع الجيش' from public.profiles as p where p.id = pg_temp.person(who);
  if last_status = 'pending' then return; end if;
  if last_status = 'called_off' then update public.service_requests set status = 'cancelled' where id = pg_temp.request(n); return; end if;
  update public.service_requests set status = 'accepted', craftsman_id = pg_temp.person(craftsman), craftsman_name = 'محمد', craftsman_phone = '+201000000006' where id = pg_temp.request(n);
  if last_status in ('completed', 'rejected_after_quote', 'approved') then
    update public.service_requests set status = 'quoted', quote_cents = 35000, quote_note = 'شغل', quoted_at = now() where id = pg_temp.request(n);
  end if;
  if last_status in ('completed', 'approved') then update public.service_requests set status = 'approved' where id = pg_temp.request(n); end if;
  if last_status in ('completed', 'rejected_after_quote', 'cancelled') then
    update public.service_requests set status = last_status::public.service_status, completed_at = case when last_status = 'completed' then now() - ago end where id = pg_temp.request(n);
    update public.service_requests set closed_at = now() - ago where id = pg_temp.request(n);
  end if;
end;
$$;
select pg_temp.job(1, 'completed');
select pg_temp.job(2, 'completed', interval '7 days');
select pg_temp.job(3, 'completed', interval '7 days 1 second');
select pg_temp.job(4, 'approved');
select pg_temp.job(5, 'rejected_after_quote', interval '24 hours');
select pg_temp.job(6, 'cancelled');
select pg_temp.job(7, 'called_off');
select pg_temp.job(8, 'completed', interval '24 hours 1 second');
select pg_temp.job(9, 'completed', who => 2, craftsman => 7);

create function pg_temp.rate(n integer, stars integer default 5, what text default 'شغله نضيف') returns void language sql as $$ select public.review_service(pg_temp.request(n), stars, what) $$;
create function pg_temp.report(n integer, kind text, what text default 'اتفقنا على 350 وطلب 100 زيادة', photos text[] default '{}') returns void language sql as $$
  select public.open_service_complaint(pg_temp.request(n), kind::public.complaint_kind, what, photos) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
create function pg_temp.try(who integer, call text) returns text language plpgsql as $$
begin
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  execute call;
  raise exception using errcode = 'TS001', message = 'done';
exception when sqlstate 'TS001' or sqlstate 'P0001' then
  return sqlerrm;
end;
$$;
create function pg_temp.act(who integer, call text) returns void language plpgsql as $$
begin
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  execute call;
  perform set_config('role', 'postgres', true);
end;
$$;
create function pg_temp.number_of(who integer, what text) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform pg_temp.sign_in(who);
  perform set_config('role', case when who = 0 then 'anon' else 'authenticated' end, true);
  execute 'select count(*) from ' || what into n;
  perform set_config('role', 'postgres', true);
  return n;
end;
$$;

-- rating

select is(pg_temp.try(1, 'select pg_temp.rate(1)'), 'done', 'a customer rates a job that is done');
select is(pg_temp.try(1, 'select pg_temp.rate(2)'), 'done', 'for seven days');
select is(pg_temp.try(1, 'select pg_temp.rate(3)'), 'review_closed', 'and no longer');
select is(pg_temp.try(1, 'select pg_temp.rate(4)'), 'review_closed', 'not while the work goes on');
select is(pg_temp.try(1, 'select pg_temp.rate(5)'), 'review_closed', 'nor if there was none');
select is(pg_temp.try(2, 'select pg_temp.rate(1)'), 'request_not_found', 'nor for somebody else');
select is(pg_temp.try(6, 'select pg_temp.rate(1)'), 'not_allowed', 'nor the craftsman');
select is(pg_temp.try(1, 'select pg_temp.rate(1, null)'), 'stars_required', 'stars are needed');
select is(pg_temp.try(1, 'select pg_temp.rate(1, 6)'), 'stars_required', 'one to five of them');
select is(pg_temp.try(1, $$select pg_temp.rate(1, 5, repeat('x', 1001))$$), 'text_too_long', 'a thousand letters');
select is(pg_temp.try(1, 'select pg_temp.rate(1); select pg_temp.rate(1)'), 'already_reviewed', 'once');
select pg_temp.act(1, $$select pg_temp.rate(1, 5, '  شغله نضيف ')$$);
select pg_temp.act(1, $$select pg_temp.rate(2, 2, ' ')$$);
select results_eq(
  'select craftsman_id, reviewer_name, stars::integer, comment, is_hidden from public.craftsman_reviews order by stars desc',
  $$values (pg_temp.person(6), 'سارة'::text, 5, 'شغله نضيف'::text, false), (pg_temp.person(6), 'سارة', 2, null, false)$$, 'it is about the craftsman, under a first name'
);
select results_eq(
  'select rating_count, rating_avg from public.craftsmen where profile_id = pg_temp.person(6)', 'values (2, 3.5)', 'and it makes the average'
);

-- who reads it

select is(pg_temp.number_of(1, 'public.craftsman_reviews'), 2::bigint, 'the customer reads the reviews of the craftsman they had');
select is(pg_temp.number_of(2, 'public.craftsman_reviews'), 0::bigint, 'another one does not');
select pg_temp.job(10, 'accepted', who => 2);
select is(pg_temp.number_of(2, 'public.craftsman_reviews'), 2::bigint, 'until the craftsman accepts a request of theirs');
select is(pg_temp.number_of(6, 'public.craftsman_reviews'), 2::bigint, 'the craftsman reads the own ones');
select is(pg_temp.number_of(7, 'public.craftsman_reviews'), 0::bigint, 'and nobody else''s');

-- answering

select is(pg_temp.try(6, $$select public.reply_to_review(pg_temp.request(1), 'تسلمي يا فندم')$$), 'done', 'a craftsman answers');
select is(pg_temp.try(4, $$select public.reply_to_review(pg_temp.order_id(1), 'بالهنا')$$), 'done', 'and so does a store');
select is(pg_temp.try(7, $$select public.reply_to_review(pg_temp.request(1), 'xxx')$$), 'review_not_found', 'not to the review of another craftsman');
select is(pg_temp.try(5, $$select public.reply_to_review(pg_temp.order_id(1), 'xxx')$$), 'review_not_found', 'nor of another store');
select is(pg_temp.try(6, $$select public.reply_to_review(pg_temp.request(8), 'xxx')$$), 'review_not_found', 'nor where there is none');
select is(pg_temp.try(1, $$select public.reply_to_review(pg_temp.request(1), 'xxx')$$), 'not_allowed', 'a customer does not');
select is(pg_temp.try(3, $$select public.reply_to_review(pg_temp.request(1), 'xxx')$$), 'not_allowed', 'nor an admin');
select is(pg_temp.try(6, $$select public.reply_to_review(pg_temp.request(1), ' ab ')$$), 'reply_invalid', 'two letters');
select is(pg_temp.try(6, 'select public.reply_to_review(pg_temp.request(1), null)'), 'reply_invalid', 'nothing');
select is(pg_temp.try(6, $$select public.reply_to_review(pg_temp.request(1), repeat('x', 1001))$$), 'reply_invalid', 'too much');
select is(pg_temp.try(6, $$select public.reply_to_review(pg_temp.request(1), 'xxx'); select public.reply_to_review(pg_temp.request(1), 'yyy')$$), 'reply_exists', 'once');
select is(pg_temp.try(6, $$select public.reply_to_review(pg_temp.request(1), 'xxx'); select public.reply_to_review(pg_temp.request(1), 'xxx ')$$), 'done', 'the answer to the first press got lost');
select pg_temp.act(6, $$select public.reply_to_review(pg_temp.request(1), 'تسلمي يا فندم')$$);
select results_eq(
  'select reply, replied_at from public.craftsman_reviews where request_id = pg_temp.request(1)', $$values ('تسلمي يا فندم'::text, now())$$, 'it stands under the review'
);
select pg_temp.act(6, $$select public.reply_to_review(pg_temp.request(1), 'تسلمي يا فندم')$$);
select ok(
  (select coalesce(bool_or('For Update' = any (l.modes)), false) from extensions.pgrowlocks('public.craftsman_reviews') as l join public.craftsman_reviews as r on r.ctid = l.locked_row where r.request_id = pg_temp.request(1)),
  'two devices that answer it wait for each other'
);
select pg_temp.act(4, $$select public.reply_to_review(pg_temp.order_id(1), 'بالهنا')$$);
select pg_temp.act(4, $$select public.reply_to_review(pg_temp.order_id(1), 'بالهنا')$$);
select ok(
  (select coalesce(bool_or('For Update' = any (l.modes)), false) from extensions.pgrowlocks('public.store_reviews') as l join public.store_reviews as r on r.ctid = l.locked_row where r.order_id = pg_temp.order_id(1)),
  'the same for a store'
);

-- hiding

create function pg_temp.hide(kind text, id uuid, hidden boolean default true) returns void language sql as $$ select public.set_review_hidden(kind::public.review_kind, id, hidden) $$;
grant execute on function pg_temp.hide(text, uuid, boolean) to authenticated;
select is(pg_temp.number_of(0, 'public.store_reviews'), 2::bigint, 'guests read the reviews of a store');
select pg_temp.act(3, $$select pg_temp.hide('store', pg_temp.order_id(2))$$);
select is(pg_temp.number_of(0, 'public.store_reviews'), 1::bigint, 'and not one that an admin hid');
select is(pg_temp.number_of(4, 'public.store_reviews where is_hidden'), 1::bigint, 'the store still sees it, and that it is hidden');
select is((select rating_avg from public.stores where merchant_id = pg_temp.person(4)), 3.5, 'its stars still count');
select pg_temp.act(3, $$select pg_temp.hide('store', pg_temp.order_id(2), false)$$);
select is(pg_temp.number_of(0, 'public.store_reviews'), 2::bigint, 'an admin brings it back');
select pg_temp.act(3, $$select pg_temp.hide('craftsman', pg_temp.request(2))$$);
select is(pg_temp.number_of(2, 'public.craftsman_reviews'), 1::bigint, 'the same for a craftsman');
select is(pg_temp.number_of(6, 'public.craftsman_reviews'), 2::bigint, 'who still sees it');
select is((select rating_avg from public.craftsmen where profile_id = pg_temp.person(6)), 3.5, 'and keeps the average');
select is(pg_temp.try(3, $$select pg_temp.hide('store', pg_temp.request(1))$$), 'review_not_found', 'a review of the other kind');
select is(pg_temp.try(3, $$select pg_temp.hide('store', pg_temp.order_id(1), null)$$), 'choice_required', 'it is yes or no');
select is(pg_temp.try(3, 'select pg_temp.hide(null, pg_temp.order_id(1))'), 'choice_required', 'of one of the two');
select is(
  pg_temp.try(4, $$select pg_temp.hide('store', pg_temp.order_id(1))$$) || pg_temp.try(6, $$select pg_temp.hide('craftsman', pg_temp.request(1))$$),
  'not_allowednot_allowed', 'nobody hides a review about themselves'
);

-- what can still be said

create function pg_temp.actions(who integer, n integer) returns text language plpgsql as $$
declare answer text;
begin
  perform pg_temp.sign_in(who);
  perform set_config('role', 'authenticated', true);
  select format('review %s, complain %s', can_review, can_complain) into answer from public.service_actions(pg_temp.request(n));
  perform set_config('role', 'postgres', true);
  return coalesce(answer, 'nothing');
end;
$$;
select is(pg_temp.actions(1, 8), 'review t, complain f', 'a day after a job it can be rated, and not reported');
select is(pg_temp.actions(1, 1), 'review f, complain t', 'a rated one can be reported');
select is(pg_temp.actions(1, 5), 'review f, complain t', 'so can a price that was too much');
select is(pg_temp.actions(6, 1), 'review f, complain t', 'the craftsman may report it too');
select is(pg_temp.actions(1, 4), 'review f, complain f', 'nothing while the work goes on');
select is(pg_temp.actions(1, 7), 'review f, complain f', 'nor if nobody ever took it');
select is(pg_temp.actions(2, 1), 'nothing', 'nobody else asks');

-- reporting

select is(pg_temp.try(1, $$select pg_temp.report(1, 'overcharged')$$), 'done', 'a customer reports that the craftsman asked for more');
select is(
  (select string_agg(pg_temp.try(1, format('select pg_temp.report(1, %L)', k)), ' ' order by k) from unnest(array['delay', 'other', 'quality']) as k), 'done done done', 'or the work, or the time'
);
select is(
  (select string_agg(pg_temp.try(1, format('select pg_temp.report(1, %L)', k)), ' ' order by k) from unnest(array['missing_item', 'no_show', 'not_paid', 'refund_refused', 'wrong_item']) as k),
  'choice_required choice_required choice_required choice_required choice_required', 'but nothing about a store, or about themselves'
);
select is(
  (select string_agg(pg_temp.try(6, format('select pg_temp.report(1, %L)', k)), ' ' order by k) from unnest(array['no_show', 'not_paid', 'other']) as k), 'done done done',
  'a craftsman reports who did not pay or was not there'
);
select is(
  (select string_agg(pg_temp.try(6, format('select pg_temp.report(1, %L)', k)), ' ' order by k) from unnest(array['overcharged', 'quality']) as k), 'choice_required choice_required', 'and not the own work'
);
select is(pg_temp.try(1, 'select pg_temp.report(1, null)'), 'choice_required', 'it has a kind');
select is(pg_temp.try(1, $$select pg_temp.report(5, 'other')$$), 'done', 'up to a day after the price was declined');
select is(pg_temp.try(1, $$select pg_temp.report(6, 'other')$$), 'done', 'or after a craftsman was on the way for nothing');
select is(pg_temp.try(6, $$select pg_temp.report(6, 'no_show')$$), 'done', 'who may report that as well');
select is(pg_temp.try(1, $$select pg_temp.report(8, 'other')$$), 'complaint_closed', 'and no longer');
select is(pg_temp.try(1, $$select pg_temp.report(4, 'other')$$), 'complaint_closed', 'an open one is for customer service');
select is(pg_temp.try(1, $$select pg_temp.report(7, 'other')$$), 'complaint_closed', 'one that nobody took is about nobody');
select is(pg_temp.try(2, $$select pg_temp.report(1, 'other')$$), 'request_not_found', 'somebody else''s');
select is(pg_temp.try(7, $$select pg_temp.report(1, 'other')$$), 'request_not_found', 'also for a craftsman');
select is(pg_temp.try(8, $$select pg_temp.report(1, 'other')$$), 'not_allowed', 'a driver has no jobs');
select is(pg_temp.try(1, $$select pg_temp.report(1, 'other', 'ab')$$), 'description_invalid', 'two letters');
select is(pg_temp.try(1, $$select pg_temp.report(1, 'other', photos => array['a', 'b', 'c', 'd'])$$), 'too_many_photos', 'four photos');
select pg_temp.act(1, $$select pg_temp.report(1, 'overcharged', photos => array['complaint_photo/1.webp', 'complaint_photo/2.webp'])$$);
select is(pg_temp.try(1, $$select pg_temp.report(1, 'other')$$), 'complaint_exists', 'one at a time');
select pg_temp.act(6, $$select pg_temp.report(1, 'not_paid', 'دفع 200 بس')$$);
select is(
  array[pg_temp.number_of(1, 'public.complaints'), pg_temp.number_of(6, 'public.complaints'), pg_temp.number_of(6, 'public.complaint_photos'), pg_temp.number_of(3, 'public.complaints')],
  array[1, 1, 0, 2]::bigint[], 'each side has one of its own, and does not read the other'
);
select is(pg_temp.actions(1, 1), 'review f, complain f', 'and waits for the answer');

-- the answer

create function pg_temp.resolve(who integer, cents integer default 0) returns void language sql as $$
  select public.resolve_complaint((select id from public.complaints where reporter_id = pg_temp.person(who)), true, 'كلّمنا الطرفين', cents) $$;
grant execute on function pg_temp.resolve(integer, integer) to authenticated;
select is(pg_temp.try(3, 'select pg_temp.resolve(1, 100)'), 'refund_too_big', 'nobody paid through laffa, so there is nothing to give back');
select pg_temp.act(3, 'select pg_temp.resolve(1)');
select pg_temp.act(3, 'select pg_temp.resolve(6)');
select results_eq(
  'select status::text, resolution, (select count(*) from public.wallet_entries) from public.complaints',
  $$values ('resolved'::text, 'كلّمنا الطرفين'::text, 0::bigint), ('resolved', 'كلّمنا الطرفين', 0)$$, 'an admin answers both, and no money moves'
);

select * from finish();
rollback;
