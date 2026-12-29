-- a customer and a pharmacy talk about a prescription until its order is over. admins read it, and nobody else.
begin;
create extension if not exists pgtap with schema extensions;
select plan(187);

-- phone numbers and links

select is(private.has_contact(t.body), true, 'blocked: ' || t.body)
from (values
  ('01012345678'), ('٠١٠١٢٣٤٥٦٧٨'), ('۰۱۰۱۲۳۴۵۶۷۸'), ('رقمي 01012345678 كلمني'), ('010 1234 5678'), ('010-1234-5678'), ('(010) 1234-5678'),
  ('0 1 0 1 2 3 4 5 6 7 8'), ('0.1.0.1.2.3.4.5.6.7.8'), ('010.1234.5678'), ('+20 10 1234 5678'), ('0020 1012345678'), ('1012345678'),
  ('01512345678'), (U&'010\200F1234\200B5678'), ('088 233 1234'), ('088-2331234'), ('02 2345 6789'), ('2331234'),
  ('https://a.b'), ('www.a'), ('wa.me/20'), ('a.com'), ('A.COM'), ('شوف laffa.shop'), ('t.me/mona'), ('@mona_ph'), ('mona@site.net'), ('@123mona'),
  ('010-1234.5678'), ('010.1234 5678'), ('010 . 1234 . 5678'), ('رقمي,010 1234 5678'), ('كلمني.010 1234 5678'), ('20 10 1234 5678'), ('010–1234–5678'),
  (U&'010\20111234\20115678'), (E'010\t1234\t5678'), ('010/1234/5678'), ('010_1234_5678'), ('088 233 12 34'), ('02 23 45 67 89'), ('+20 10 2012 3456'),
  ('010 2012 3456'), ('صلاحية 12/2027 كلمني 010 1234 5678')
) as t (body);
select is(private.has_contact(t.body), false, 'fine: ' || coalesce(t.body, 'nothing'))
from (values
  ('Augmentin 1g, 14 tab'), ('500 مجم مرتين في اليوم لمدة 7 أيام'), ('1,250.50 جنيه'), ('12/2027'), ('29/12/2026'), ('0.5 ml'), ('1.5 بـ 90'),
  ('أوردر #1042'), ('نص @ 5'), ('100 120 150 200'), ('0.5 0.25 100 250'), ('0.1 0.25 100 250'), ('20 10 50 100 200'), (E'185\n90\n48'),
  (E'01\n10\n12\n34\n56\n78'), ('Vit.D3'), ('Panadol 24.48'), ('الصلاحية 01-12-2027 150 جنيه'), ('01-05-2027 - 120 جنيه'), ('01 05 2027 150'), ('صلاحية 03-2027 1250 جنيه'), ('02-2027 - 1200'),
  ('03 2027 1000 mg'), ('2027-01-10 1500 2000'), ('020 500 1000'), ('بنسلين 1200000 وحدة'), ('5000000 IU'), (''), (null)
) as t (body);

create function pg_temp.person(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.store(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-9000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.request(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-c000-%s', lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.message(n integer) returns uuid language sql immutable strict as $$
  select format('00000000-0000-4000-d000-%s', lpad(n::text, 12, '0'))::uuid $$;

-- 1 and 2 are customers, 3 and 4 own pharmacies, 5 is a driver, 7 is an admin.
insert into auth.users (id, phone) select pg_temp.person(n), (201000000000 + n)::text from generate_series(1, 7) as n;
update public.profiles as p
set full_name = 'Person ' || t.n, status = 'active', role = t.role::public.app_role
from (values (1, 'customer'), (2, 'customer'), (3, 'merchant'), (4, 'merchant'), (5, 'driver'), (7, 'admin')) as t (n, role)
where p.id = pg_temp.person(t.n);
update public.centers set max_order_cents = 100000 where slug = 'el-qusiya';
update public.platform_settings set driver_fee_cents = 300, quote_minutes = 120;
insert into public.zones (center_id, name_ar, name_en, delivery_fee_cents, delivery_minutes, is_active)
select c.id, 'منطقة', 'near', 1500, 20, true from public.centers as c where c.slug = 'el-qusiya';
insert into public.drivers (profile_id, center_id, is_available, free_until)
select pg_temp.person(5), c.id, true, now() + interval '1 month' from public.centers as c where c.slug = 'el-qusiya';
insert into public.stores (id, merchant_id, section_id, center_id, zone_id, name, phone, address)
select pg_temp.store(n), pg_temp.person(n), s.id, z.center_id, z.id, 'صيدلية ' || n, '01012345678', 'شارع الجيش'
from generate_series(3, 4) as n, public.sections as s, public.zones as z where s.slug = 'pharmacies' and z.name_en = 'near';
insert into public.store_hours (store_id, weekday, opens_at, closes_at)
select pg_temp.store(n), d, '00:00', '00:00' from generate_series(3, 4) as n, generate_series(0, 6) as d;
insert into public.store_categories (id, store_id, name)
select format('00000000-0000-4000-a000-%s', lpad(n::text, 12, '0'))::uuid, pg_temp.store(n), 'أصناف' from generate_series(3, 4) as n;
insert into public.products (store_id, category_id, name, sale_unit, price_cents) select c.store_id, c.id, 'صنف', 'piece', 4800 from public.store_categories as c;
insert into public.customer_addresses (id, customer_id, label, zone_id, street, phone)
select pg_temp.request(n), pg_temp.person(n), 'البيت', z.id, 'شارع ' || n, '+201012345678' from generate_series(1, 2) as n, public.zones as z where z.name_en = 'near';
insert into public.media (path, kind, owner_id, content_type, size_bytes, created_at, uploaded_at)
select t.path, split_part(t.path, '/', 1)::public.media_kind, pg_temp.person(t.owner), 'image/webp', 1, now() - interval '8 days', case when t.arrived then now() - interval '8 days' end
from (values
  ('prescription/rx.webp', 1, true), ('prescription/two.webp', 2, true), ('prescription/c1.webp', 1, true), ('prescription/c2.webp', 1, true), ('prescription/c3.webp', 1, true),
  ('prescription/c4.webp', 1, true), ('prescription/box.webp', 3, true), ('prescription/half.webp', 1, false), ('complaint_photo/a.webp', 1, true)
) as t (path, owner, arrived);

create function pg_temp.sign_in(n integer) returns void language sql as $$
  select set_config('request.jwt.claims', format('{"sub": "%s", "role": "authenticated"}', pg_temp.person(n)), true) $$;
create function pg_temp.ask(request integer, customer integer default 1, note text default null) returns uuid language sql as $$
  select public.request_prescription(
    pg_temp.request(request), pg_temp.store(3), pg_temp.request(customer), array[case customer when 1 then 'prescription/rx.webp' else 'prescription/two.webp' end], note
  ) $$;
create function pg_temp.r(request integer) returns public.prescription_requests language sql security definer as $$
  select r from public.prescription_requests as r where r.request_id = pg_temp.request(request) $$;
-- a page shows all that there is, unless a test says until when.
create function pg_temp.say(request integer, message integer, body text default 'أهلا', photo text default null, seen timestamptz default clock_timestamp()) returns text language sql as $$
  select public.send_prescription_message((pg_temp.r(request)).id, pg_temp.message(message), body, photo, seen) $$;
create function pg_temp.look(request integer, seen timestamptz default clock_timestamp()) returns void language sql as $$
  select public.read_prescription_messages((pg_temp.r(request)).id, seen) $$;
create function pg_temp.offer(request integer, name text default 'Augmentin 1g', price integer default 18500, note text default null) returns void language sql as $$
  select public.quote_prescription(
    (pg_temp.r(request)).id, jsonb_build_array(jsonb_build_object('name', name, 'pieces', 1, 'price_cents', price)), 20, note, (pg_temp.r(request)).quoted_at
  ) $$;
create function pg_temp.accept(request integer, price integer default 18500) returns uuid language sql as $$
  select public.accept_prescription_quote((pg_temp.r(request)).id, (pg_temp.r(request)).quoted_at, pg_temp.request(1), price + 1500) $$;
-- who waits, and what is unread: "waits 1 0" for a customer without an answer, whose message the pharmacy has not seen.
create function pg_temp.state(request integer) returns text language sql as $$
  select concat_ws(' ', case when (t.r).waiting_since is not null then 'waits' when (t.r).closes_at is not null then 'closes' else '-' end, (t.r).pharmacy_unread, (t.r).customer_unread)
  from (select pg_temp.r(request) as r) as t $$;
create function pg_temp.says(call text) returns text language plpgsql as $$
begin
  execute call;
  raise exception 'done';
exception when others then
  return sqlerrm;
end;
$$;
-- In one column: a result beside another column is lost in the output that CI reads.
create function pg_temp.says_to(n integer, call text) returns text language plpgsql as $$ begin perform pg_temp.sign_in(n); return pg_temp.says(call); end; $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- writing

set local role authenticated;
select pg_temp.sign_in(1);
select is(pg_temp.says($$select pg_temp.ask(90, note => 'كلمني 01012345678')$$), 'contact_not_allowed', 'the note of a prescription has no phone number');
select pg_temp.ask(1);
select is(pg_temp.state(1), 'waits 0 0', 'a customer waits from the moment that they send the prescription');
select is(pg_temp.says(format('select pg_temp.say(1, 90, %s)', t.args)), t.said, t.what)
from (values
  ('null', 'message_empty', 'a message says something'), ($$'  '$$, 'message_empty', 'more than spaces'),
  ($$repeat('a', 1001)$$, 'text_too_long', 'and has its limit'), ($$repeat('a', 1000)$$, 'done', 'of a thousand letters'),
  ($$null, 'prescription/two.webp'$$, 'prescription_missing', 'the photo of somebody else is none'),
  ($$null, 'prescription/half.webp'$$, 'prescription_missing', 'nor is one that did not arrive'),
  ($$null, 'complaint_photo/a.webp'$$, 'prescription_missing', 'nor one of another kind'),
  ($$null, 'prescription/nowhere.webp'$$, 'prescription_missing', 'nor one that is not there')
) as t (args, said, what);
select is(pg_temp.says('select public.send_prescription_message((pg_temp.r(1)).id, null, ''a'')'), 'message_empty', 'a message has a name');
create temp table times as select (pg_temp.r(1)).waiting_since as waiting;
grant all on times to authenticated;
select is(pg_temp.say(1, 1, ' عندك Otrivin؟ '), 'sent', 'the customer writes');
select is(pg_temp.say(1, 1, 'عندك Otrivin؟'), 'sent', 'sending it again finds it');
select results_eq(
  'select author::text, body, photo_path from public.prescription_messages', $$values ('customer', 'عندك Otrivin؟', null::text)$$, 'so it is there once'
);
select is(pg_temp.state(1), 'waits 1 0', 'and counts once');
select is((pg_temp.r(1)).waiting_since, (select waiting from times), 'the customer waits since the oldest one');
select ok((pg_temp.r(1)).last_message_at = (select created_at from public.prescription_messages), 'the request knows of the newest one');

select pg_temp.sign_in(3);
select is(pg_temp.say(1, 2, 'ثانية', seen => now() - interval '1 second'), 'sent', 'the pharmacy writes before it has seen that');
select is(pg_temp.state(1), 'waits 1 1', 'which is no answer to it');
select pg_temp.look(1, now() - interval '1 second');
select is(pg_temp.state(1), 'waits 1 1', 'a page that does not show it has not seen it');
select pg_temp.look(1);
select is(pg_temp.state(1), 'waits 0 1', 'having seen it is no answer either');
select is(pg_temp.say(1, 3, null, 'prescription/box.webp'), 'sent', 'a photo needs no words');
select is(pg_temp.state(1), 'closes 0 2', 'now it is up to the customer');
select ok(
  (r).first_reply_at < (r).last_message_at and (r).closes_at = (r).last_message_at + interval '2 hours', 'the first answer keeps its time, and the chat ends by itself if nobody goes on'
) from (select pg_temp.r(1) as r) as t;
select pg_temp.sign_in(1);
create temp table seen as select (pg_temp.r(1)).updated_at as at;
select pg_temp.look(1, (select created_at from public.prescription_messages where id = pg_temp.message(2)));
select is(pg_temp.state(1), 'closes 0 1', 'the customer has seen the first of them');
select pg_temp.look(1);
select is(pg_temp.state(1), 'closes 0 0', 'and now both');
select is(pg_temp.says('select pg_temp.say(1, 1, ''حاجة تانية'')'), 'prescription_changed', 'other words under the name of a message do not get lost');
reset role;
create function pg_temp.touches() returns trigger language plpgsql as $$ begin raise exception 'touched'; end; $$;
create trigger touches before update on public.prescription_requests for each row execute function pg_temp.touches();
set local role authenticated;
select lives_ok('select pg_temp.look(1)', 'looking again changes nothing');
reset role;
drop trigger touches on public.prescription_requests;
set local role authenticated;

-- a number or a link

select is(pg_temp.say(1, 4, 'رقمي 010 1234 5678'), 'blocked', 'a phone number is not sent');
select is(pg_temp.say(1, 4, 'رقمي 010 1234 5678'), 'blocked', 'also not when the page tries again');
select is(pg_temp.says('select pg_temp.say(1, 4, ''من غير رقم'')'), 'prescription_changed', 'nor under the name of one that was blocked');
select is(pg_temp.state(1), 'closes 0 0', 'and changes nothing');
select is((select count(*) from public.prescription_messages), 3::bigint, 'the other side sees nothing of it');
select is_empty('select * from public.prescription_blocked_messages', 'nor does whoever wrote it');
select pg_temp.sign_in(3);
select is(pg_temp.say(1, 5, 'wa.me/201012345678'), 'blocked', 'the same for the pharmacy');
select is_empty('select * from public.prescription_blocked_messages', 'which does not see the attempts');
select is(pg_temp.says('select pg_temp.offer(1, ''Augmentin 01012345678'')'), 'contact_not_allowed', 'the name of an item is no way around it');
select is(pg_temp.says('select pg_temp.offer(1, note => ''wa.me/20'')'), 'contact_not_allowed', 'nor is the note of a quote');
select is(pg_temp.says('select public.reject_prescription((pg_temp.r(1)).id, ''كلمنا 01012345678'')'), 'contact_not_allowed', 'nor is a reason');
select is(pg_temp.state(1), 'closes 0 0', 'and nothing has changed');
select pg_temp.sign_in(7);
select results_eq(
  'select author::text, body from public.prescription_blocked_messages order by created_at', $$values ('customer', 'رقمي 010 1234 5678'), ('pharmacy', 'wa.me/201012345678')$$,
  'an admin reads each attempt once'
);

-- photos

select pg_temp.sign_in(1);
select is(pg_temp.say(1, 10 + n, null, format('prescription/c%s.webp', n)), 'sent', 'photo ' || n) from generate_series(1, 3) as n;
select is(pg_temp.says('select pg_temp.say(1, 14, null, ''prescription/c4.webp'')'), 'too_many_photos', 'three photos are the most');
select is(pg_temp.say(1, 14, 'نص بس'), 'sent', 'words still go');

-- who reads

create function pg_temp.reads() returns text language sql as $$
  select concat_ws(' ', (select count(*) from public.prescription_messages), (select count(*) from public.prescription_past_quotes),
    (select count(*) from public.prescription_blocked_messages), public.can_read_media('prescription/box.webp'), public.can_read_media('prescription/c1.webp')) $$;
grant execute on function pg_temp.reads() to authenticated;
select pg_temp.sign_in(3);
select pg_temp.look(1);
select pg_temp.offer(1);
select pg_temp.offer(1, price => 17000);
create temp table readers as select * from (values
  (1, '7 1 0 t t', 'the customer reads the chat'), (2, '0 0 0 f f', 'another customer reads nothing'), (3, '7 1 0 t t', 'the pharmacy reads the chat'),
  (4, '0 0 0 f f', 'another pharmacy reads nothing'), (5, '0 0 0 f f', 'a driver reads nothing'), (7, '7 1 2 t t', 'an admin reads all of it')
) as t (n, reads, what);
grant select on readers to authenticated;
create function pg_temp.as_person(n integer) returns text language plpgsql as $$ begin perform pg_temp.sign_in(n); return pg_temp.reads(); end; $$;
grant execute on function pg_temp.as_person(integer) to authenticated;
select is(pg_temp.as_person(n), reads, what) from readers;
select is(pg_temp.says_to(t.n, 'select pg_temp.say(1, 90)'), t.said, t.what)
from (values
  (2, 'prescription_not_found', 'another customer does not write'), (4, 'prescription_not_found', 'nor another pharmacy'),
  (5, 'not_allowed', 'nor a driver'), (7, 'not_allowed', 'nor an admin')
) as t (n, said, what);
select pg_temp.sign_in(7);
select is(pg_temp.says('select pg_temp.look(1)'), 'not_allowed', 'an admin reads without a trace');
select throws_ok($$insert into public.prescription_messages (id, request_id, author, body) values (gen_random_uuid(), (pg_temp.r(1)).id, 'pharmacy', 'a')$$, '42501', null, 'nobody writes past the function');
reset role;
set local role anon;
select throws_ok('select * from public.' || t.name, '42501', null, 'guests cannot read ' || t.name)
from (values ('prescription_messages'), ('prescription_past_quotes'), ('prescription_blocked_messages')) as t (name);
reset role;
update public.profiles set status = 'suspended' where id = pg_temp.person(3);
set local role authenticated;
select is(pg_temp.as_person(3), '0 0 0 t f', 'a suspended pharmacy has no chat, only the photos that it uploaded');
select is(pg_temp.says('select pg_temp.say(1, 90)'), 'not_allowed', 'and does not write');
reset role;
update public.profiles set status = 'active' where id = pg_temp.person(3);

-- quotes

select results_eq(
  'select items, prep_minutes::integer, note from public.prescription_past_quotes',
  $$values ('[{"name": "Augmentin 1g", "pieces": 1, "price_cents": 18500}]'::jsonb, 20, null::text)$$, 'a quote that was replaced is kept'
);
select is((select unit_price_cents from public.prescription_quote_items), 17000, 'and one counts');
select is(pg_temp.state(1), 'closes 0 2', 'a quote is an answer, and news for the customer');
select ok((r).closes_at = (r).expires_at, 'without another word the chat ends with its price') from (select pg_temp.r(1) as r) as t;
set local role authenticated;
select pg_temp.sign_in(1);
select pg_temp.say(1, 20, 'شيل Otrivin');
select is(pg_temp.state(1), 'waits 1 2', 'after a quote the customer asks for something else, and waits again');
select is((pg_temp.r(1)).status::text, 'quoted', 'the quote still stands');
select pg_temp.sign_in(3);
select pg_temp.offer(1, price => 16000);
select is(pg_temp.state(1), 'waits 1 3', 'a quote that crossed a message is no answer to it');
select is((select count(*) from public.prescription_past_quotes), 2::bigint, 'every quote is kept');
reset role;
update public.prescription_requests set expires_at = now() - interval '1 minute' where id = (pg_temp.r(1)).id;
select private.expire_prescriptions();
select is((pg_temp.r(1)).status::text, 'quoted', 'a chat does not end while the customer waits, even if the price has');
set local role authenticated;
select pg_temp.sign_in(1);
select is(pg_temp.says('select pg_temp.accept(1, 16000)'), 'quote_expired', 'a price that ran out is not accepted');
select is(pg_temp.say(1, 21, 'لسه موجود؟'), 'sent', 'but the talk goes on');
select is(pg_temp.says('select public.decline_prescription_quote((pg_temp.r(1)).id, (pg_temp.r(1)).quoted_at)'), 'done', 'and the customer can end it');
select pg_temp.sign_in(3);
select pg_temp.look(1);
select lives_ok('select pg_temp.offer(1, price => 15000)', 'the pharmacy sends a new price');
select is(pg_temp.state(1), 'closes 0 4', 'which is the answer now');
select is(pg_temp.says('select public.reject_prescription((pg_temp.r(1)).id, ''خلص من عندنا'')'), 'done', 'the pharmacy may take it back until it is accepted');

-- an answer to one message, while another one came

select pg_temp.sign_in(1);
create temp table crossed as select pg_temp.say(1, 30, 'سؤال'), (pg_temp.r(1)).last_message_at as at;
grant all on crossed to authenticated;
select pg_temp.say(1, 31, 'وسؤال كمان');
select pg_temp.sign_in(3);
select pg_temp.say(1, 32, 'رد', seen => (select at from crossed));
select is(pg_temp.state(1), 'waits 1 5', 'the second question still waits');
select ok((pg_temp.r(1)).waiting_since > (select at from crossed), 'since it was written');
select pg_temp.say(1, 33, 'رد كمان');
select is(pg_temp.state(1), 'closes 0 6', 'and an answer needs no other call to count');

-- an order

select pg_temp.sign_in(1);
select lives_ok('select pg_temp.accept(1, 15000)', 'the customer accepts');
select is(pg_temp.state(1), '- 0 6', 'nobody waits any more');
select is(pg_temp.say(1, 22, 'شكرا'), 'sent', 'they still talk while it is on its way');
select is(pg_temp.state(1), '- 1 6', 'without a clock');
select pg_temp.sign_in(3);
select is(pg_temp.say(1, 23, 'بجهزه'), 'sent', 'both of them');
select is(pg_temp.state(1), '- 0 7', 'and nothing ends it');
select is(pg_temp.says('select public.reject_prescription((pg_temp.r(1)).id, ''خلص من عندنا'')'), 'prescription_changed', 'the pharmacy cannot take back an order');
select pg_temp.sign_in(5);
select public.claim_order((pg_temp.r(1)).id);
select is(pg_temp.reads(), '0 0 0 f f', 'the driver of the order reads nothing of the chat');
select is(pg_temp.says('select pg_temp.say(1, 90)'), 'not_allowed', 'and does not write in it');
reset role;
create function pg_temp.after(status text) returns text language plpgsql as $$
begin
  update public.orders as o set status = 'picked_up' where o.id = (pg_temp.r(1)).id;
  if after.status <> 'picked_up' then
    update public.orders as o set status = after.status::public.order_status, delivered_at = case when after.status = 'delivered' then now() end, failure = case when after.status = 'failed' then 'absent'::public.delivery_failure end
    where o.id = (pg_temp.r(1)).id;
  end if;
  perform pg_temp.sign_in(1);
  raise exception '%', pg_temp.says('select pg_temp.say(1, 90)');
exception when others then
  return sqlerrm;
end;
$$;
select is(pg_temp.after('picked_up'), 'done', 'the chat is open until the door');
select is(pg_temp.after(s), 'chat_closed', 'it is closed once the order is ' || s) from unnest(array['delivered', 'failed']) as s;

-- the end of a chat without an order

set local role authenticated;
select pg_temp.sign_in(1);
select pg_temp.ask(n) from generate_series(2, 4) as n;
select is(pg_temp.says('select pg_temp.say(2, 1)'), 'prescription_changed', 'the name of a message is not used in another chat');
select public.cancel_prescription((pg_temp.r(2)).id);
select pg_temp.sign_in(3);
select is(pg_temp.says('select pg_temp.say(2, 90)'), 'chat_closed', 'nobody writes after the customer took it back');
select public.reject_prescription((pg_temp.r(3)).id, 'مش متوفر');
select ok((r).first_reply_at is not null and (r).waiting_since is null and (r).customer_unread = 1, 'no is an answer, and news') from (select pg_temp.r(3) as r) as t;
select pg_temp.say(4, 40, 'هشوف وأرد عليك');
select pg_temp.sign_in(1);
select is(pg_temp.says('select pg_temp.say(3, 90)'), 'chat_closed', 'nor after the pharmacy said no');
select pg_temp.ask(5);
select pg_temp.sign_in(3);
select pg_temp.offer(5);
select pg_temp.sign_in(1);
select public.decline_prescription_quote((pg_temp.r(5)).id, (pg_temp.r(5)).quoted_at);
select is(pg_temp.says('select pg_temp.say(5, 90)'), 'chat_closed', 'nor after a quote was turned down');
select pg_temp.ask(6);
select pg_temp.ask(7);
reset role;
update public.prescription_requests set closes_at = now() - interval '1 minute' where id = (pg_temp.r(4)).id;
set local role authenticated;
select is(pg_temp.says('select pg_temp.say(4, 90)'), 'chat_closed', 'nor after its time, also before the job has come by');
select is(pg_temp.says('select pg_temp.ask(8)'), 'done', 'and it takes no place among the three');
select pg_temp.sign_in(3);
select is(pg_temp.says('select pg_temp.offer(4)'), 'prescription_changed', 'a quote comes too late');
select pg_temp.offer(6);
reset role;
update public.prescription_requests set expires_at = now() - interval '1 minute', closes_at = now() - interval '1 minute' where id = (pg_temp.r(6)).id;
update public.prescription_requests set waiting_since = now() - interval '1 day' where id = (pg_temp.r(7)).id;
select private.expire_prescriptions();
select results_eq(
  $$select (pg_temp.r(n)).status::text from generate_series(4, 7) as n$$, $$values ('expired'), ('declined'), ('expired'), ('pending')$$,
  'the job ends the chats that nobody goes on with, with a quote and without, and never one that the pharmacy did not answer'
);
select is((pg_temp.r(4)).closed_at, now() - interval '1 minute', 'at the time that it was over');

-- the limit

insert into public.prescription_messages (id, request_id, author, body) select gen_random_uuid(), (pg_temp.r(7)).id, 'customer', 'a' from generate_series(1, 199);
insert into public.prescription_blocked_messages (id, request_id, author, body) values (gen_random_uuid(), (pg_temp.r(7)).id, 'customer', '01012345678');
set local role authenticated;
select pg_temp.sign_in(1);
select is(pg_temp.says('select pg_temp.say(7, 90)'), 'too_many_messages', 'two hundred are enough for a prescription');
reset role;

-- how the chats of a pharmacy end

set local role authenticated;
select is(pg_temp.says_to(t.n, 'select public.admin_prescription_stats(pg_temp.store(3))'), 'not_allowed', t.what)
from (values (1, 'a customer does not count them'), (3, 'nor does the pharmacy')) as t (n, what);
reset role;
update public.prescription_requests set created_at = now() - interval '31 days' where id = (pg_temp.r(2)).id;
update public.prescription_requests set first_reply_at = null;
update public.prescription_requests set first_reply_at = created_at + interval '4 minutes' where id = (pg_temp.r(3)).id;
update public.prescription_requests set first_reply_at = created_at + interval '6 minutes' where id = (pg_temp.r(4)).id;
set local role authenticated;
select pg_temp.sign_in(7);
select is(public.admin_prescription_stats(pg_temp.store(3)), '{"chats": 6, "orders": 1, "reply_seconds": 300, "attempts": 2}'::jsonb, 'an admin counts thirty days, and each chat once');
select is(public.admin_prescription_stats(pg_temp.store(4)), '{"chats": 0, "orders": 0, "reply_seconds": null, "attempts": 0}'::jsonb, 'a pharmacy without a chat has none');
reset role;

-- photos, locks and guests

set local role service_role;
select is_empty($$select path from public.take_unused_media() as t (path) where path = any (array['prescription/box.webp', 'prescription/c1.webp'])$$, 'the photo of a message stays, however old it is');
reset role;
select ok(pg_get_functiondef('public.send_prescription_message(uuid, uuid, text, text, timestamptz)'::regprocedure) ~ 'for key share', 'a message holds its photo until it is written');
select ok(
  not has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute'), format('guests cannot call %s', p.proname)
)
from pg_proc as p
where p.pronamespace = 'public'::regnamespace and p.proname in ('send_prescription_message', 'read_prescription_messages', 'admin_prescription_stats') order by p.proname;

select * from finish();
rollback;
