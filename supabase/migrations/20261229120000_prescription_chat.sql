-- a customer and a pharmacy talk about a prescription, and its quote is a part of that chat. admins read all of it.

create type public.chat_author as enum ('customer', 'pharmacy');

create table public.prescription_messages (
  id uuid primary key,
  request_id uuid not null references public.prescription_requests (id),
  author public.chat_author not null,
  body text check (private.trim_whitespace(body) <> '' and char_length(body) <= 1000),
  photo_path text references public.media (path),
  created_at timestamptz not null default now(),
  constraint prescription_messages_says_something check (num_nonnulls(body, photo_path) > 0)
);
create index prescription_messages_request_id_created_at_idx on public.prescription_messages (request_id, created_at);
create index prescription_messages_photo_path_idx on public.prescription_messages (photo_path);

comment on table public.prescription_messages is
  'what was said after the prescription was sent. its photos and note are the first message, and stay with the request.';
comment on column public.prescription_messages.id is 'from the page, so that sending it again finds it.';

create table public.prescription_past_quotes (
  request_id uuid not null references public.prescription_requests (id),
  quoted_at timestamptz not null,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  prep_minutes smallint not null,
  note text,
  created_at timestamptz not null default now(),
  primary key (request_id, quoted_at)
);
comment on table public.prescription_past_quotes is 'quotes that the pharmacy replaced: [{"name", "pieces", "price_cents"}]. the one that counts is in prescription_quote_items.';

create table public.prescription_blocked_messages (
  id uuid primary key,
  request_id uuid not null references public.prescription_requests (id),
  author public.chat_author not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index prescription_blocked_messages_request_id_idx on public.prescription_blocked_messages (request_id);
comment on table public.prescription_blocked_messages is 'messages with a phone number or a link. they were not sent. for admins only.';

alter table public.prescription_requests
  add column waiting_since timestamptz default now(),
  add column first_reply_at timestamptz,
  add column last_message_at timestamptz not null default now(),
  add column closes_at timestamptz,
  add column customer_unread integer not null default 0 check (customer_unread >= 0),
  add column pharmacy_unread integer not null default 0 check (pharmacy_unread >= 0);
update public.prescription_requests as r
set waiting_since = case when r.status = 'pending' then r.created_at end,
  first_reply_at = coalesce(r.quoted_at, case when r.status = 'rejected' then r.closed_at end),
  last_message_at = coalesce(r.quoted_at, r.created_at),
  closes_at = case when r.status = 'quoted' then r.expires_at end;
-- the job looks at closes_at now.
drop index public.prescription_requests_expires_at_idx;
create index prescription_requests_closes_at_idx on public.prescription_requests (closes_at) where status in ('pending', 'quoted');
create index prescription_requests_store_id_created_at_idx on public.prescription_requests (store_id, created_at desc);

comment on column public.prescription_requests.waiting_since is
  'since when the customer waits for an answer of the pharmacy: the oldest message without one. null after the answer, and once there is an order or an end.';
comment on column public.prescription_requests.closes_at is
  'when the chat ends by itself. null while the pharmacy owes an answer: that is never the end. the price of a quote ends at expires_at, which may be earlier.';
comment on column public.prescription_requests.customer_unread is 'what the pharmacy sent since the customer looked.';
comment on column public.prescription_requests.pharmacy_unread is 'what the customer sent since the pharmacy looked, without the prescription itself.';

alter table public.prescription_messages enable row level security;
alter table public.prescription_past_quotes enable row level security;
alter table public.prescription_blocked_messages enable row level security;
create trigger check_photo before insert or update of photo_path on public.prescription_messages
for each row execute function private.check_media('photo_path', 'prescription');

-- everything is written by functions.
grant select on public.prescription_messages, public.prescription_past_quotes, public.prescription_blocked_messages to authenticated;

-- the subqueries follow the policy of prescription_requests, which has a request_id of its own.
create policy "read the messages of the requests you read"
on public.prescription_messages for select
to authenticated
using (exists (select 1 from public.prescription_requests as r where r.id = prescription_messages.request_id));

create policy "read the past quotes of the requests you read"
on public.prescription_past_quotes for select
to authenticated
using (exists (select 1 from public.prescription_requests as r where r.id = prescription_past_quotes.request_id));

create policy "admins read what was not sent"
on public.prescription_blocked_messages for select
to authenticated
using ((select private.has_role('admin')));

-- phone numbers and links

create function private.has_contact(p_text text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  plain text;
begin
  if p_text is null then
    return false;
  end if;
  -- arabic and persian digits, every kind of space and dash, and without the marks that nobody sees.
  plain := lower(translate(
    p_text,
    '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹' || chr(9) || chr(160) || chr(8199) || chr(8201) || chr(8239) || chr(1600) || chr(8208) || chr(8209) || chr(8210) || chr(8211)
      || chr(8212) || chr(8722) || chr(8203) || chr(8204) || chr(8205) || chr(8206) || chr(8207) || chr(8288) || chr(65279),
    '01234567890123456789     -------'
  ));
  -- a date, such as when a medicine expires, and a dose like 1200000 are no numbers to call. +20 is no day.
  plain := regexp_replace(plain, '(?<![0-9+])(?<!20[ ./-])([0-9]{1,2}[ ./-]{1,3}){1,2}20[0-9]{2}(?![0-9])', '~', 'g');
  plain := regexp_replace(plain, '(?<![0-9])20[0-9]{2}([./-][0-9]{1,2}){1,2}(?![0-9])', '~', 'g');
  plain := regexp_replace(plain, '(?<![0-9])[1-9][0-9]{0,2}0{5,}(?![0-9])', '~', 'g');
  return plain ~ '[0-9]{7}'
    -- 010 1234 5678, however it is taken apart.
    or plain ~ '(?<![0-9])01[0125]([ ._()/-]*[0-9]){8}(?![0-9])'
    -- 0 1 0 1 2 ..., where a list of doses such as 0.1 0.25 has dots.
    or plain ~ '(?<![0-9.,])0[ ()-]*1[ ()-]*[0125]([ ()-]*[0-9]){8}(?![0-9])'
    or plain ~ '(?<![0-9])0[.]+1[.]*[0125]([.]*[0-9]){8}(?![0-9])'
    -- +20 10 1234 5678, and without the plus only in the groups of a phone, as 20 10 50 100 200 are prices.
    or plain ~ '([+]|(?<![0-9])00)[ .()-]*2[ .()-]*0[ .()-]*0?[ .()-]*1[ .()-]*[0125]([ ._()/-]*[0-9]){8}(?![0-9])'
    or plain ~ '(?<![0-9])20[ .-]+1[0125][ .-]*[0-9]{4}[ .-]*[0-9]{4}(?![0-9])'
    -- a line at home: the code of a governorate, and all of its digits.
    or plain ~ '(?<![0-9.,])02[ -]+([0-9][ -]*){8}(?![ -]*[0-9])'
    or plain ~ '(?<![0-9.,])0(3|13|15|40|45|46|47|48|50|55|57|62|64|65|66|68|69|82|84|86|88|92|93|95|96|97)[ -]+([0-9][ -]*){7}(?![ -]*[0-9])'
    or plain ~ 'https?:|www[.]|(?<![a-z])(wa|t)[.]me'
    or plain ~ '[^[:space:].][.](com|net|org|me|eg|link|shop|app)(?![a-z])'
    or plain ~ '@(?=[a-z0-9_.]{3})[0-9_.]*[a-z]';
end;
$$;

comment on function private.has_contact(text) is
  'whether a text has a phone number, a link or the name of an account. somebody who writes a number in words gets past it, and admins see how the chats of a pharmacy end.';

-- the chat

create function private.chat_is_open(p_request public.prescription_requests)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case p_request.status
    when 'pending' then p_request.closes_at is null or p_request.closes_at > now()
    when 'quoted' then p_request.closes_at is null or p_request.closes_at > now()
    when 'accepted' then exists (
      select 1 from public.orders as o where o.id = p_request.order_id and o.status in ('accepted', 'driver_assigned', 'picked_up')
    )
    else false
  end;
$$;
comment on function private.chat_is_open(public.prescription_requests) is 'until the request ends without an order, or its order is over.';

create or replace function private.guard_prescription_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'invalid_status_transition' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if new.status <> old.status and not (
    case old.status
      when 'pending' then new.status in ('quoted', 'rejected', 'cancelled', 'expired')
      when 'quoted' then new.status in ('accepted', 'declined', 'rejected', 'expired')
      else false
    end
  ) then
    raise exception 'invalid_status_transition' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- what the customer wrote after the time that the page of the pharmacy shows. the prescription itself is always there.
create function private.unseen_messages(p_id uuid, p_seen timestamptz, out pieces integer, out since timestamptz)
language sql
stable
set search_path = ''
as $$
  select count(*)::integer, min(m.created_at) from public.prescription_messages as m
  where m.request_id = p_id and m.author = 'customer' and m.created_at > coalesce(p_seen, '-infinity');
$$;

create function public.send_prescription_message(
  p_id uuid, p_message_id uuid, p_body text default null, p_photo text default null, p_seen timestamptz default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_messages constant integer := 200;
  max_photos constant integer := 3;
  clean_body constant text := nullif(private.trim_whitespace(p_body), '');
  sender public.chat_author;
  target public.prescription_requests;
  old public.prescription_messages;
  blocked_body text;
  unseen record;
  sent_at timestamptz;
begin
  -- each of the two waits for the other here, so the messages have an order.
  if (select private.has_role('customer')) then
    sender := 'customer';
    target := private.my_prescription(p_id);
  else
    sender := 'pharmacy';
    target := private.prescription_of_my_store(p_id);
  end if;
  sent_at := clock_timestamp();

  -- the first answer got lost, and the page sends it again.
  select m.* into old from public.prescription_messages as m where m.id = p_message_id;
  if found then
    -- something else under the same name would be lost without a word.
    if old.request_id <> target.id or old.author <> sender or (old.body, old.photo_path) is distinct from (clean_body, p_photo) then
      raise exception 'prescription_changed' using errcode = 'P0001';
    end if;
    return 'sent';
  end if;
  select m.body into blocked_body from public.prescription_blocked_messages as m
  where m.id = p_message_id and m.request_id = target.id and m.author = sender;
  if found and blocked_body = clean_body then
    return 'blocked';
  end if;
  if exists (select 1 from public.prescription_blocked_messages as m where m.id = p_message_id) then
    raise exception 'prescription_changed' using errcode = 'P0001';
  end if;

  if not private.chat_is_open(target) then
    raise exception 'chat_closed' using errcode = 'P0001';
  end if;
  if p_message_id is null or num_nonnulls(clean_body, p_photo) = 0 then
    raise exception 'message_empty' using errcode = 'P0001';
  end if;
  if char_length(clean_body) > 1000 then
    raise exception 'text_too_long' using errcode = 'P0001';
  end if;
  if (select count(*) from public.prescription_messages as m where m.request_id = target.id)
    + (select count(*) from public.prescription_blocked_messages as m where m.request_id = target.id) >= max_messages then
    raise exception 'too_many_messages' using errcode = 'P0001';
  end if;
  if p_photo is not null then
    -- the nightly job leaves it alone until the message is written.
    perform 1 from public.media as m
    where m.path = p_photo and m.owner_id = (select auth.uid()) and m.kind = 'prescription' and m.uploaded_at is not null
    for key share;
    if not found then
      raise exception 'prescription_missing' using errcode = 'P0001';
    end if;
    if (
      select count(*) from public.prescription_messages as m where m.request_id = target.id and m.author = sender and m.photo_path is not null
    ) >= max_photos then
      raise exception 'too_many_photos' using errcode = 'P0001';
    end if;
  end if;

  -- an answer and not an error: an error would take back the row that tells the admins.
  if private.has_contact(clean_body) then
    insert into public.prescription_blocked_messages (id, request_id, author, body, created_at)
    values (p_message_id, target.id, sender, clean_body, sent_at);
    return 'blocked';
  end if;

  insert into public.prescription_messages (id, request_id, author, body, photo_path, created_at)
  values (p_message_id, target.id, sender, clean_body, p_photo, sent_at);
  if sender = 'customer' then
    update public.prescription_requests as r
    set last_message_at = sent_at, pharmacy_unread = r.pharmacy_unread + 1,
      -- once there is an order, a "thank you" needs no answer.
      waiting_since = case when r.status <> 'accepted' then coalesce(r.waiting_since, sent_at) end,
      closes_at = null
    where r.id = target.id;
  else
    -- a message that the pharmacy has not seen is still waiting for its answer.
    unseen := private.unseen_messages(target.id, p_seen);
    update public.prescription_requests as r
    set last_message_at = sent_at, customer_unread = r.customer_unread + 1, first_reply_at = coalesce(r.first_reply_at, sent_at),
      pharmacy_unread = unseen.pieces, waiting_since = case when r.status <> 'accepted' then unseen.since end,
      closes_at = case
        when r.status <> 'accepted' and unseen.pieces = 0
        then greatest(r.expires_at, sent_at + (select s.quote_minutes from public.platform_settings as s) * interval '1 minute')
      end
    where r.id = target.id;
  end if;
  return 'sent';
end;
$$;

comment on function public.send_prescription_message(uuid, uuid, text, text, timestamptz) is
  'the customer and the pharmacy write to each other. p_seen is the time of the newest thing on the page: an answer to what nobody saw is none. "blocked" for a text with a phone number or a link: it is not sent, and admins see it.';

create function public.read_prescription_messages(p_id uuid, p_seen timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_customer constant boolean := private.has_role('customer');
  my_store constant uuid := private.my_store_id();
  target public.prescription_requests;
  unread integer;
begin
  if not is_customer and my_store is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select r.* into target from public.prescription_requests as r
  where r.id = p_id and case when is_customer then r.customer_id = (select auth.uid()) else r.store_id = my_store end
  for update;
  -- nothing changes for nothing: every change goes to all who watch.
  if not found or p_seen is null or (is_customer and target.customer_unread = 0) or (not is_customer and target.pharmacy_unread = 0) then
    return;
  end if;
  if is_customer then
    select count(*) into unread
    from (
      select m.created_at as at from public.prescription_messages as m where m.request_id = target.id and m.author = 'pharmacy'
      union all
      select q.quoted_at from public.prescription_past_quotes as q where q.request_id = target.id
      union all
      values (target.quoted_at), (case when target.status = 'rejected' then target.closed_at end)
    ) as news
    where news.at > p_seen;
    update public.prescription_requests as r set customer_unread = unread where r.id = target.id and r.customer_unread <> unread;
  else
    unread := (private.unseen_messages(target.id, p_seen)).pieces;
    update public.prescription_requests as r set pharmacy_unread = unread where r.id = target.id and r.pharmacy_unread <> unread;
  end if;
end;
$$;

comment on function public.read_prescription_messages(uuid, timestamptz) is
  'whoever calls has seen the chat up to p_seen. what came after it stays new.';

-- what was there before the chat

create or replace function public.request_prescription(p_request_id uuid, p_store_id uuid, p_address_id uuid, p_photos text[], p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_open constant integer := 3;
  max_photos constant integer := 3;
  clean_note constant text := nullif(private.trim_whitespace(p_note), '');
  photos constant text[] := array(
    select t.path from unnest(p_photos) with ordinality as t (path, place) where t.path is not null group by t.path order by min(t.place)
  );
  customer public.profiles;
  address public.customer_addresses;
  store public.stores;
  zone public.zones;
  held integer;
  new_id uuid;
begin
  if not (select private.has_role('customer')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_request_id is null then
    raise exception 'cart_invalid' using errcode = 'P0001';
  end if;

  -- as in place_order: two presses wait for each other here, and the second one finds the request of the first.
  select p.* into customer from public.profiles as p where p.id = (select auth.uid()) for update;
  select r.id into new_id from public.prescription_requests as r where r.customer_id = customer.id and r.request_id = p_request_id;
  if found then
    return new_id;
  end if;
  if customer.status <> 'active' or customer.role <> 'customer' then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  if (
    select count(*) from public.prescription_requests as r
    where r.customer_id = customer.id and r.status in ('pending', 'quoted') and (r.closes_at is null or r.closes_at > now())
  ) >= max_open then
    raise exception 'too_many_prescriptions' using errcode = 'P0001';
  end if;

  if cardinality(photos) = 0 then
    raise exception 'prescription_required' using errcode = 'P0001';
  end if;
  if cardinality(photos) > max_photos then
    raise exception 'too_many_photos' using errcode = 'P0001';
  end if;
  -- the nightly job leaves them alone until the request is written.
  perform 1 from public.media as m
  where m.path = any (photos) and m.owner_id = customer.id and m.kind = 'prescription' and m.uploaded_at is not null
  for key share;
  get diagnostics held = row_count;
  if held <> cardinality(photos) then
    raise exception 'prescription_missing' using errcode = 'P0001';
  end if;
  if char_length(clean_note) > 500 then
    raise exception 'text_too_long' using errcode = 'P0001';
  end if;
  if private.has_contact(clean_note) then
    raise exception 'contact_not_allowed' using errcode = 'P0001';
  end if;

  select a.* into address from public.customer_addresses as a where a.id = p_address_id and a.customer_id = customer.id;
  if not found then
    raise exception 'address_not_found' using errcode = 'P0001';
  end if;
  select s.* into store
  from public.stores as s
  join public.sections as sec on sec.id = s.section_id
  where s.id = p_store_id and sec.allows_prescription and s.id in (select private.public_store_ids());
  if not found then
    raise exception 'store_not_available' using errcode = 'P0001';
  end if;
  select z.* into zone from public.zones as z where z.id = address.zone_id and z.center_id = store.center_id and z.is_active;
  if not found then
    raise exception 'zone_not_available' using errcode = 'P0001';
  end if;
  if not private.store_is_open(store.id, now()) then
    raise exception 'store_closed' using errcode = 'P0001';
  end if;

  insert into public.prescription_requests (
    customer_id, request_id, store_id, zone_id, address_id, customer_name, store_name, store_name_en, zone_name_ar, zone_name_en, customer_note,
    delivery_fee_cents
  )
  values (
    customer.id, p_request_id, store.id, zone.id, address.id, customer.full_name, store.name, store.name_en, zone.name_ar, zone.name_en, clean_note,
    zone.delivery_fee_cents
  )
  returning id into new_id;
  insert into public.prescription_images (request_id, image_path, position)
  select new_id, t.path, t.place from unnest(photos) with ordinality as t (path, place);
  return new_id;
end;
$$;

create or replace function public.cancel_prescription(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.prescription_requests := private.my_prescription(p_id);
begin
  if target.status = 'cancelled' then
    return;
  end if;
  if target.status <> 'pending' then
    raise exception 'prescription_changed' using errcode = 'P0001';
  end if;
  update public.prescription_requests as r set status = 'cancelled', closed_at = now(), waiting_since = null, closes_at = null where r.id = target.id;
end;
$$;

create or replace function public.reject_prescription(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.prescription_requests := private.prescription_of_my_store(p_id);
  clean_reason constant text := private.trim_whitespace(p_reason);
begin
  if clean_reason is null or char_length(clean_reason) not between 3 and 300 then
    raise exception 'reason_invalid' using errcode = 'P0001';
  end if;
  if private.has_contact(clean_reason) then
    raise exception 'contact_not_allowed' using errcode = 'P0001';
  end if;
  if target.status = 'rejected' and target.status_reason = clean_reason then
    return;
  end if;
  if not (target.status in ('pending', 'quoted') and private.chat_is_open(target)) then
    raise exception 'prescription_changed' using errcode = 'P0001';
  end if;
  update public.prescription_requests as r
  set status = 'rejected', status_reason = clean_reason, closed_at = now(), waiting_since = null, closes_at = null,
    first_reply_at = coalesce(r.first_reply_at, now()), customer_unread = r.customer_unread + 1
  where r.id = target.id;
end;
$$;
comment on function public.reject_prescription(uuid, text) is
  'a pharmacy cannot help, also after a quote that nobody accepted yet. the customer reads the reason.';

create or replace function public.quote_prescription(p_id uuid, p_items jsonb, p_prep_minutes integer, p_note text default null, p_quoted_at timestamptz default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_items constant integer := 50;
  max_pieces constant integer := 99;
  target constant public.prescription_requests := private.prescription_of_my_store(p_id);
  clean_note constant text := nullif(private.trim_whitespace(p_note), '');
  -- not now(): a corrected quote needs another time.
  sent_at constant timestamptz := clock_timestamp();
  valid_until constant timestamptz := sent_at + (select s.quote_minutes from public.platform_settings as s) * interval '1 minute';
  items jsonb;
  old_items jsonb;
  total_cents numeric;
begin
  if target.status not in ('pending', 'quoted') or not private.chat_is_open(target) then
    raise exception 'prescription_changed' using errcode = 'P0001';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and max_items then
    raise exception 'quote_invalid' using errcode = 'P0001';
  end if;
  begin
    select
      jsonb_agg(jsonb_build_object('name', i.name, 'pieces', i.pieces, 'price_cents', i.price_cents) order by i.line),
      sum(i.pieces::numeric * i.price_cents)
    into items, total_cents
    from (
      -- without a price, the pharmacy does not have it.
      select t.line, t.price_cents, private.trim_whitespace(t.name) as name, case when t.price_cents is null then 1 else t.pieces end as pieces
      from rows from (jsonb_to_recordset(p_items) as (name text, pieces integer, price_cents integer)) with ordinality as t (name, pieces, price_cents, line)
    ) as i;
  exception
    when data_exception then
      raise exception 'quote_invalid' using errcode = 'P0001';
  end;
  if total_cents is null or exists (
    select 1 from jsonb_to_recordset(items) as i (name text, pieces integer, price_cents integer)
    where not coalesce(char_length(i.name) between 1 and 100 and i.pieces between 1 and max_pieces and coalesce(i.price_cents, 1) > 0, false)
  ) then
    raise exception 'quote_invalid' using errcode = 'P0001';
  end if;
  if p_prep_minutes is null or p_prep_minutes not between 5 and 180 then
    raise exception 'prep_time_invalid' using errcode = 'P0001';
  end if;
  if char_length(clean_note) > 500 then
    raise exception 'text_too_long' using errcode = 'P0001';
  end if;
  if private.has_contact(clean_note) or exists (
    select 1 from jsonb_to_recordset(items) as i (name text) where private.has_contact(i.name)
  ) then
    raise exception 'contact_not_allowed' using errcode = 'P0001';
  end if;
  if total_cents > (
    select c.max_order_cents from public.stores as s join public.centers as c on c.id = s.center_id where s.id = target.store_id
  ) then
    raise exception 'order_too_big' using errcode = 'P0001';
  end if;

  -- whoever has seen this quote and sends it again means it: the customer gets the whole time once more.
  if target.status = 'quoted' and target.quoted_at is distinct from p_quoted_at then
    select jsonb_agg(jsonb_build_object('name', i.name, 'pieces', i.pieces, 'price_cents', i.unit_price_cents) order by i.position) into old_items
    from public.prescription_quote_items as i where i.request_id = target.id;
    -- the first answer got lost, and the pharmacist pressed again.
    if old_items = items and target.prep_minutes = p_prep_minutes and target.pharmacist_note is not distinct from clean_note then
      return;
    end if;
    raise exception 'prescription_changed' using errcode = 'P0001';
  end if;

  -- what the customer saw before stays in the chat.
  insert into public.prescription_past_quotes (request_id, quoted_at, items, prep_minutes, note)
  select target.id, target.quoted_at,
    jsonb_agg(jsonb_build_object('name', i.name, 'pieces', i.pieces, 'price_cents', i.unit_price_cents) order by i.position),
    target.prep_minutes, target.pharmacist_note
  from public.prescription_quote_items as i where i.request_id = target.id and target.status = 'quoted'
  having count(*) > 0;
  delete from public.prescription_quote_items as i where i.request_id = target.id;
  insert into public.prescription_quote_items (request_id, name, pieces, is_available, unit_price_cents, position)
  select target.id, i.name, i.pieces, i.price_cents is not null, i.price_cents, i.line
  from rows from (jsonb_to_recordset(items) as (name text, pieces integer, price_cents integer)) with ordinality as i (name, pieces, price_cents, line);
  update public.prescription_requests as r
  set status = 'quoted', prep_minutes = p_prep_minutes, pharmacist_note = clean_note, quoted_at = sent_at, expires_at = valid_until,
    first_reply_at = coalesce(r.first_reply_at, sent_at), last_message_at = sent_at, customer_unread = r.customer_unread + 1,
    -- a message that the pharmacy has not seen is still waiting for its answer.
    waiting_since = case when r.pharmacy_unread > 0 then r.waiting_since end,
    closes_at = case when r.pharmacy_unread = 0 then valid_until end
  where r.id = target.id;
end;
$$;

create or replace function public.accept_prescription_quote(
  p_id uuid,
  p_quoted_at timestamptz,
  p_address_id uuid,
  p_total_cents integer,
  p_coupon_code text default null,
  p_wallet_cents integer default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer public.profiles;
  target public.prescription_requests;
  address public.customer_addresses;
  quote jsonb;
begin
  -- the customer before the request, for the balance and the coupon. two presses wait for each other here.
  select p.* into customer from public.profiles as p where p.id = (select auth.uid()) for update;
  target := private.my_prescription(p_id);
  if target.status = 'accepted' then
    return target.order_id;
  end if;
  perform private.check_quote(target, p_quoted_at);

  select a.* into address from public.customer_addresses as a where a.id = p_address_id and a.customer_id = customer.id;
  if not found then
    raise exception 'address_not_found' using errcode = 'P0001';
  end if;

  -- as in place_order: nothing below the price may refuse, and the last use of a coupon goes to one.
  perform 1 from public.coupons as c
  where c.code = private.coupon_code(p_coupon_code) and private.has_found_coupon(customer.id, p_coupon_code)
  for update;
  quote := private.price_quote(target, address.zone_id, p_coupon_code, p_wallet_cents > 0, true, now());
  if quote ->> 'state' <> 'open' then
    raise exception 'store_closed' using errcode = 'P0001';
  end if;
  if (quote ->> 'cash_due_cents')::bigint is distinct from p_total_cents or (quote ->> 'wallet_cents')::bigint is distinct from p_wallet_cents then
    raise exception 'price_changed' using errcode = 'P0001';
  end if;

  perform private.write_order(target.id, target.number, null, customer, target.store_id, address, quote, null, true, null);
  -- the pharmacy has agreed already, so drivers hear of it at once.
  update public.orders as o set status = 'accepted', prep_minutes = target.prep_minutes, accepted_at = now() where o.id = target.id;
  update public.prescription_requests as r
  set status = 'accepted', order_id = target.id, closed_at = now(), waiting_since = null, closes_at = null
  where r.id = target.id;
  return target.id;
end;
$$;

create or replace function public.decline_prescription_quote(p_id uuid, p_quoted_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.prescription_requests := private.my_prescription(p_id);
begin
  if target.status = 'declined' then
    return;
  end if;
  -- a price that ran out can be turned down as well, as the chat goes on after it.
  if target.status <> 'quoted' or not private.chat_is_open(target) then
    raise exception '%', case when target.status in ('quoted', 'expired') then 'quote_expired' else 'prescription_changed' end using errcode = 'P0001';
  end if;
  if target.quoted_at is distinct from p_quoted_at then
    raise exception 'quote_changed' using errcode = 'P0001';
  end if;
  update public.prescription_requests as r set status = 'declined', closed_at = now(), waiting_since = null, closes_at = null where r.id = target.id;
end;
$$;

create or replace function private.expire_prescriptions()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.prescription_requests as r set status = 'expired', closed_at = r.closes_at, closes_at = null
  where r.status in ('pending', 'quoted') and r.closes_at <= now();
$$;
comment on function private.expire_prescriptions() is
  'ends chats that nobody goes on with, so that the lists say so. never while the customer waits for the pharmacy.';

-- photos of the chat

create or replace function private.may_upload(
  p_kind public.media_kind,
  p_role public.app_role,
  p_status public.account_status
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- no else: a kind that is added later stays closed.
  select coalesce(
    case
      when p_kind in ('store_logo', 'store_cover', 'product_image') then p_role in ('merchant', 'admin') and p_status = 'active'
      when p_kind in ('id_card', 'selfie')
        then p_role in ('driver', 'craftsman') and p_status in ('pending', 'rejected', 'active')
      when p_kind = 'craftsman_photo' then p_role = 'craftsman' and p_status in ('pending', 'rejected', 'active')
      when p_kind = 'service_photo' then p_role = 'customer' and p_status = 'active'
      -- a pharmacy sends photos in the chat of a prescription.
      when p_kind = 'prescription' then p_role in ('customer', 'merchant') and p_status = 'active'
      when p_kind = 'complaint_photo' then p_role in ('customer', 'driver', 'craftsman') and p_status = 'active'
      when p_kind = 'topup_receipt' then p_role in ('merchant', 'driver', 'craftsman') and p_status = 'active'
      when p_kind in ('section_image', 'trade_image', 'banner_image') then p_role = 'admin' and p_status = 'active'
    end,
    false
  );
$$;

create or replace function public.can_read_media(p_path text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select
    -- owners and admins. the policy of media hides everything else, and a file that never arrived cannot be opened.
    exists (
      select 1 from public.media as m where m.path = p_path and m.uploaded_at is not null
    )
    -- a linked file was uploaded: check_media makes sure. each table below shows only the rows the caller may read.
    or exists (select 1 from public.prescription_images as i where i.image_path = p_path)
    or exists (select 1 from public.prescription_messages as m where m.photo_path = p_path)
    or exists (select 1 from public.service_request_photos as p where p.photo_path = p_path)
    -- a driver reads the items of the order too, so the pharmacy is named here.
    or exists (
      select 1
      from public.order_items as i
      join public.orders as o on o.id = i.order_id
      where i.prescription_path = p_path
        and o.store_id = (select private.my_store_id())
    );
$$;

-- for admins

create function public.admin_prescription_stats(p_store_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return (
    select jsonb_build_object(
      'chats', count(*),
      'orders', count(*) filter (where r.status = 'accepted'),
      'reply_seconds', round(avg(extract(epoch from r.first_reply_at - r.created_at)))::integer,
      'attempts', count(*) filter (where exists (select 1 from public.prescription_blocked_messages as m where m.request_id = r.id))
    )
    from public.prescription_requests as r
    where r.store_id = p_store_id and r.created_at > now() - interval '30 days'
  );
end;
$$;

comment on function public.admin_prescription_stats(uuid) is
  'how the prescriptions of a pharmacy ended in the last 30 days: {"chats", "orders", "reply_seconds", "attempts"}. attempts counts the chats in which somebody tried to send a number or a link.';

grant execute on function public.send_prescription_message(uuid, uuid, text, text, timestamptz) to authenticated;
grant execute on function public.read_prescription_messages(uuid, timestamptz) to authenticated;
grant execute on function public.admin_prescription_stats(uuid) to authenticated;
