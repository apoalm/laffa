-- a customer asks for a craftsman, the first one takes it and writes a price, the customer agrees, and the work is done.
-- the customer pays the craftsman in cash: nothing here touches a wallet, a coupon or a reward.

-- who the customer is belongs with the phone and the address, which a craftsman reads only while the request is open.

alter table public.service_request_contacts add column customer_name text;
update public.service_request_contacts as c
set customer_name = r.customer_name
from public.service_requests as r
where r.id = c.request_id;
alter table public.service_request_contacts alter column customer_name set not null;
alter table public.service_requests drop column customer_name;

alter table public.service_requests
  add column attempt_id uuid,
  add column accepted_at timestamptz,
  add column quoted_at timestamptz,
  add column closed_at timestamptz;
create unique index service_requests_customer_id_attempt_id_idx on public.service_requests (customer_id, attempt_id) where attempt_id is not null;
create index service_requests_closed_at_idx on public.service_requests (closed_at) where closed_at is not null;

comment on column public.service_requests.attempt_id is
  'what the site called the request before it sent it. sending it again finds the request in the place of making another one. orders call theirs request_id, which here is the request itself in every table around it.';
comment on column public.service_requests.accepted_at is 'when the craftsman who has it got it. null again when an admin gives it back.';
comment on column public.service_requests.quoted_at is 'names the price: whoever agrees or changes it says which one they saw.';
comment on column public.service_requests.closed_at is 'when it was over, however it ended.';
comment on column public.service_requests.status_reason is 'stays empty: both sides read it. why laffa called a request off is in service_cancel_reasons.';

create table public.service_quotes (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.service_requests (id),
  quote_cents integer not null check (quote_cents > 0),
  note text not null check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);

create index service_quotes_request_id_id_idx on public.service_quotes (request_id, id);
comment on table public.service_quotes is 'every price that was written for a request, the last one also in service_requests. both sides read them.';

create table public.service_cancel_reasons (
  request_id uuid primary key references public.service_requests (id),
  reason text not null check (char_length(reason) between 3 and 300),
  created_at timestamptz not null default now()
);

comment on table public.service_cancel_reasons is
  'why laffa called a request off, for admins only: it may be about the customer or about the craftsman.';

alter table public.service_quotes enable row level security;
alter table public.service_cancel_reasons enable row level security;
create trigger forbid_change before update or delete on public.service_quotes
for each row execute function private.forbid_change();
grant select on public.service_quotes, public.service_cancel_reasons to authenticated;

-- the subquery follows the policy of service_requests.
create policy "read the prices of the requests you read"
on public.service_quotes for select
to authenticated
using (exists (select 1 from public.service_requests as r where r.id = service_quotes.request_id));

create policy "admin reads why laffa cancelled"
on public.service_cancel_reasons for select
to authenticated
using ((select private.has_role('admin')));

-- the photos may show the home of the customer, so they go away with the address.
alter policy "read the photos of the requests you read" on public.service_request_photos
using (
  exists (
    select 1 from public.service_requests as r
    where r.id = service_request_photos.request_id
      and (r.customer_id = (select auth.uid()) or r.status in ('accepted', 'quoted', 'approved') or (select private.has_role('admin')))
  )
);

-- what the status brings with it

create or replace function private.guard_service_status()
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

  if new.status = old.status then
    -- a request goes from one craftsman to another through pending only, so a function that forgot to lock cannot take it away.
    if new.craftsman_id is distinct from old.craftsman_id then
      raise exception 'invalid_status_transition' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if not (
    case old.status
      when 'pending' then new.status in ('accepted', 'cancelled')
      -- back to pending: an admin returns the request to the list of the craftsmen.
      when 'accepted' then new.status in ('quoted', 'cancelled', 'pending')
      when 'quoted' then new.status in ('approved', 'rejected_after_quote', 'cancelled')
      when 'approved' then new.status in ('completed', 'cancelled')
      else false
    end
  ) then
    raise exception 'invalid_status_transition' using errcode = 'P0001';
  end if;

  if new.status = 'accepted' then
    new.accepted_at := now();
  elsif new.status = 'pending' then
    new.accepted_at := null;
  elsif new.status in ('completed', 'cancelled', 'rejected_after_quote') then
    new.closed_at := now();
  end if;
  if new.status = 'cancelled' then
    new.cancelled_from := old.status;
  end if;
  -- the customer calls them after a job, about the job. there is nothing to call about if there was none.
  if new.status in ('cancelled', 'rejected_after_quote') then
    new.craftsman_phone := null;
  end if;

  return new;
end;
$$;

-- after log_status, by its name: the history holds the account, and everybody takes the account before the craftsman.
drop trigger count_completed_job on public.service_requests;
create trigger number_of_completed_jobs after update of status on public.service_requests
for each row execute function private.count_completed_job();

-- the parts of a day. packages/shared has the same hours, and both have the same tests.

create function private.period_start(p_day date, p_period public.day_period)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (p_day + case p_period when 'morning' then time '09:00' when 'afternoon' then time '12:00' when 'evening' then time '17:00' end) at time zone 'Africa/Cairo';
$$;

create function private.period_end(p_day date, p_period public.day_period)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (p_day + case p_period when 'morning' then time '12:00' when 'afternoon' then time '17:00' when 'evening' then time '22:00' end) at time zone 'Africa/Cairo';
$$;

-- what craftsmen are offered

alter table public.service_request_offers add column expires_at timestamptz;
update public.service_request_offers as o set expires_at = private.period_end(o.scheduled_on, o.scheduled_period) where o.timing = 'scheduled';
alter table public.service_request_offers add constraint service_request_offers_scheduled_expires check ((timing = 'scheduled') = (expires_at is not null));

comment on column public.service_request_offers.expires_at is 'when its time is over. craftsmen do not see it any more then, and admins do. null for a request that is for now.';

create or replace function private.sync_service_offer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pending' then
    insert into public.service_request_offers (
      request_id, center_id, trade_id, zone_ar, zone_en, description, timing, scheduled_on, scheduled_period, expires_at
    )
    values (
      new.id, new.center_id, new.trade_id, new.zone_name_ar, new.zone_name_en, new.description,
      new.timing, new.scheduled_on, new.scheduled_period, private.period_end(new.scheduled_on, new.scheduled_period)
    )
    on conflict (request_id) do nothing;
  else
    delete from public.service_request_offers as o where o.request_id = new.id;
  end if;
  return null;
end;
$$;

create type public.craftsman_state as enum ('ready', 'off', 'expired');

create function private.craftsman_state(p_craftsman_id uuid)
returns public.craftsman_state
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not private.subscription_runs(c.profile_id) then 'expired'
    when not c.is_available then 'off'
    else 'ready'
  end::public.craftsman_state
  from public.craftsmen as c
  where c.profile_id = p_craftsman_id;
$$;

comment on function private.craftsman_state(uuid) is
  'whether a craftsman receives requests now. what is shown and what is accepted both ask here. it does not look at the status of the account: whoever calls it does.';

create or replace function private.craftsman_offer_center()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select c.center_id
  from public.craftsmen as c
  where c.profile_id = (select auth.uid())
    and (select private.has_role('craftsman'))
    and private.craftsman_state(c.profile_id) = 'ready';
$$;

create function private.has_now_room(p_craftsman_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.craftsmen as c
    join public.centers as ct on ct.id = c.center_id
    where c.profile_id = p_craftsman_id
      and (
        select count(*) from public.service_requests as r
        where r.craftsman_id = c.profile_id and r.timing = 'now' and r.status in ('accepted', 'quoted', 'approved')
      ) < ct.max_open_now_jobs
  );
$$;

comment on function private.has_now_room(uuid) is 'whether a craftsman may have one more request that is for now.';

create or replace function private.craftsman_is_free_now()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_now_room((select auth.uid()));
$$;

create function private.my_busy_periods()
returns table (scheduled_on date, scheduled_period public.day_period)
language sql
stable
security definer
set search_path = ''
as $$
  select r.scheduled_on, r.scheduled_period
  from public.service_requests as r
  where r.craftsman_id = (select auth.uid()) and r.timing = 'scheduled' and r.status in ('accepted', 'quoted', 'approved');
$$;

comment on function private.my_busy_periods() is 'when the calling craftsman is somewhere already.';
grant execute on function private.my_busy_periods() to authenticated;

alter policy "craftsmen read the requests they may take, admin all" on public.service_request_offers
using (
  (
    center_id = (select private.craftsman_offer_center())
    and trade_id in (select t.trade_id from public.craftsman_trades as t where t.craftsman_id = (select auth.uid()))
    and case
      when timing = 'now' then (select private.craftsman_is_free_now())
      else expires_at > now() and (scheduled_on, scheduled_period) not in (select b.scheduled_on, b.scheduled_period from private.my_busy_periods() as b)
    end
  )
  or (select private.has_role('admin'))
);

-- what a customer does

create function public.town_trades(p_center_id bigint)
returns table (trade_id bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct ct.trade_id
  from public.craftsmen as c
  join public.profiles as p on p.id = c.profile_id
  join public.centers as center on center.id = c.center_id
  join public.craftsman_trades as ct on ct.craftsman_id = c.profile_id
  join public.trades as t on t.id = ct.trade_id
  where c.center_id = p_center_id
    and center.status = 'active'
    and p.role = 'craftsman'
    and p.status = 'active'
    and p.deleted_at is null
    and t.is_active
    and private.subscription_runs(c.profile_id)
    and exists (
      select 1 from public.center_sections as cs join public.sections as s on s.id = cs.section_id
      where cs.center_id = c.center_id and s.kind = 'service' and s.is_active
    );
$$;

comment on function public.town_trades(bigint) is
  'the trades that a customer of a center can ask for: somebody who may work offers them. it does not say who, or whether they are there now.';

create function public.request_service(
  p_attempt_id uuid,
  p_trade_id bigint,
  p_description text,
  p_photos text[],
  p_address_id uuid,
  p_timing public.service_timing,
  p_on date default null,
  p_period public.day_period default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_pending constant integer := 3;
  max_photos constant integer := 3;
  days_ahead constant integer := 6;
  clean_description constant text := private.trim_whitespace(p_description);
  photos constant text[] := array(select distinct path from unnest(p_photos) as path where path is not null);
  customer public.profiles;
  address public.customer_addresses;
  place record;
  new_id uuid;
begin
  if not (select private.has_role('customer')) or p_attempt_id is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- two presses, or two devices, wait for each other here. the second one finds the request of the first.
  select p.* into customer from public.profiles as p where p.id = (select auth.uid()) for update;
  select r.id into new_id from public.service_requests as r where r.customer_id = customer.id and r.attempt_id = p_attempt_id;
  if found then
    return new_id;
  end if;
  -- an admin may have suspended the account while this waited.
  if customer.status <> 'active' or customer.role <> 'customer' then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  if (
    select count(*) from public.service_requests as r where r.customer_id = customer.id and r.status = 'pending'
  ) >= max_pending then
    raise exception 'too_many_services' using errcode = 'P0001';
  end if;

  if clean_description is null or char_length(clean_description) not between 3 and 1000 then
    raise exception 'description_invalid' using errcode = 'P0001';
  end if;
  -- every craftsman of the trade reads it before anybody accepts.
  if private.has_contact(clean_description) then
    raise exception 'contact_not_allowed' using errcode = 'P0001';
  end if;
  if cardinality(photos) > max_photos then
    raise exception 'too_many_photos' using errcode = 'P0001';
  end if;

  select a.* into address from public.customer_addresses as a where a.id = p_address_id and a.customer_id = customer.id;
  if not found then
    raise exception 'address_not_found' using errcode = 'P0001';
  end if;
  select z.id, z.center_id, z.name_ar, z.name_en into place
  from public.zones as z
  join public.centers as c on c.id = z.center_id
  where z.id = address.zone_id and z.is_active and c.status = 'active';
  if not found then
    raise exception 'zone_not_available' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.town_trades(place.center_id) as t where t.trade_id = p_trade_id) then
    raise exception 'trade_not_available' using errcode = 'P0001';
  end if;

  if p_timing is null or (p_timing = 'scheduled' and (p_on is null or p_period is null)) then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;
  -- who needs somebody in a period that has begun asks for now.
  if p_timing = 'scheduled' and (private.period_start(p_on, p_period) <= now() or p_on > private.cairo_day(now()) + days_ahead) then
    raise exception 'time_passed' using errcode = 'P0001';
  end if;

  insert into public.service_requests (
    attempt_id, customer_id, center_id, zone_id, trade_id, zone_name_ar, zone_name_en, trade_name_ar, trade_name_en, description, timing,
    scheduled_on, scheduled_period
  )
  select
    p_attempt_id, customer.id, place.center_id, place.id, t.id, place.name_ar, place.name_en, t.name_ar, t.name_en, clean_description, p_timing,
    case when p_timing = 'scheduled' then p_on end, case when p_timing = 'scheduled' then p_period end
  from public.trades as t
  where t.id = p_trade_id
  returning id into new_id;

  insert into public.service_request_contacts (request_id, customer_name, phone, address_label, street, landmark, floor, latitude, longitude)
  values (
    new_id, customer.full_name, address.phone, address.label, address.street, address.landmark, address.floor, address.latitude, address.longitude
  );
  -- the trigger of the table takes uploaded photos of the caller only.
  insert into public.service_request_photos (request_id, photo_path) select new_id, path from unnest(photos) as path;

  return new_id;
end;
$$;

comment on function public.request_service(uuid, bigint, text, text[], uuid, public.service_timing, date, public.day_period) is
  'a customer asks for a craftsman, for now or for a part of one of the next seven days. sending the same attempt again returns the same request.';

create function private.own_service(p_id uuid)
returns public.service_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.service_requests;
begin
  if not private.has_role('customer') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  select r.* into target from public.service_requests as r where r.id = p_id and r.customer_id = (select auth.uid()) for update;
  if not found then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;
  return target;
end;
$$;

comment on function private.own_service(uuid) is 'locks a request for its customer, and refuses everybody else.';

create function public.cancel_service(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.service_requests := private.own_service(p_id);
begin
  if target.status = 'cancelled' then
    return;
  end if;
  -- the craftsman was there and wrote a price: now it is yes or no.
  if target.status not in ('pending', 'accepted') then
    raise exception 'request_changed' using errcode = 'P0001';
  end if;
  update public.service_requests as r set status = 'cancelled' where r.id = target.id;
end;
$$;

comment on function public.cancel_service(uuid) is 'a customer calls a request off, until there is a price.';

create function public.approve_service_quote(p_id uuid, p_quoted_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.service_requests := private.own_service(p_id);
begin
  if target.status = 'approved' and target.quoted_at = p_quoted_at then
    return;
  end if;
  if target.status <> 'quoted' then
    raise exception 'request_changed' using errcode = 'P0001';
  end if;
  -- the craftsman may have changed it while the customer was reading.
  if target.quoted_at is distinct from p_quoted_at then
    raise exception 'service_quote_changed' using errcode = 'P0001';
  end if;
  update public.service_requests as r set status = 'approved' where r.id = target.id;
end;
$$;

comment on function public.approve_service_quote(uuid, timestamptz) is
  'a customer agrees to the price they saw, which quoted_at names. from here on it does not change.';

create function public.decline_service_quote(p_id uuid, p_quoted_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.service_requests := private.own_service(p_id);
begin
  if target.status = 'rejected_after_quote' and target.quoted_at = p_quoted_at then
    return;
  end if;
  if target.status <> 'quoted' then
    raise exception 'request_changed' using errcode = 'P0001';
  end if;
  if target.quoted_at is distinct from p_quoted_at then
    raise exception 'service_quote_changed' using errcode = 'P0001';
  end if;
  update public.service_requests as r set status = 'rejected_after_quote' where r.id = target.id;
end;
$$;

comment on function public.decline_service_quote(uuid, timestamptz) is
  'a customer says no to the price they saw. the request is over, and nobody pays anything.';

-- what a craftsman does

create function public.my_crafting()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  answer jsonb;
begin
  if not (select private.has_role('craftsman')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select jsonb_build_object(
    'state', private.craftsman_state(c.profile_id),
    'has_now_room', private.has_now_room(c.profile_id),
    'center', jsonb_build_object('id', ct.id, 'name_ar', ct.name_ar, 'name_en', ct.name_en),
    'trades', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name_ar', t.name_ar, 'name_en', t.name_en, 'icon', t.icon) order by t.position, t.id)
      from public.craftsman_trades as x join public.trades as t on t.id = x.trade_id where x.craftsman_id = c.profile_id
    ), '[]'::jsonb),
    'subscription', jsonb_build_object(
      'status', case when private.subscription_runs(c.profile_id) then s.status else 'expired' end, 'ends_at', s.ends_at, 'renews', s.renews,
      'price_cents', (select p.subscription_cents from public.platform_settings as p)
    )
  ) into answer
  from public.craftsmen as c
  join public.centers as ct on ct.id = c.center_id
  join public.craftsman_subscriptions as s on s.craftsman_id = c.profile_id
  where c.profile_id = (select auth.uid());
  if not found then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return answer;
end;
$$;

comment on function public.my_crafting() is
  'whether the caller receives requests now, and what decides it. without it a craftsman would see an empty list and no reason. the price is null until admins set one.';

create function public.claim_service(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  target public.service_requests;
  state public.craftsman_state;
begin
  if not (select private.has_role('craftsman')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- two presses, or two phones, wait for each other here, so nobody goes over the limit. always before the request.
  -- "no key" lets the history of another request name this craftsman in the meantime.
  select p.* into me from public.profiles as p where p.id = (select auth.uid()) for no key update;
  -- an admin may have suspended the account while this waited.
  if me.status <> 'active' or me.role <> 'craftsman' then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- the first of two craftsmen has the row, and the second reads what became of it.
  select r.* into target
  from public.service_requests as r
  where r.id = p_id
    and (
      r.craftsman_id = me.id
      or (
        r.center_id = (select c.center_id from public.craftsmen as c where c.profile_id = me.id)
        and r.trade_id in (select t.trade_id from public.craftsman_trades as t where t.craftsman_id = me.id)
      )
    )
  for update;
  if not found then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;

  -- the answer to the first press got lost on the way back.
  if target.craftsman_id = me.id and target.status in ('accepted', 'quoted', 'approved') then
    return;
  end if;
  if target.status <> 'pending' then
    raise exception 'request_taken' using errcode = 'P0001';
  end if;

  state := private.craftsman_state(me.id);
  if state = 'expired' then
    raise exception 'subscription_expired' using errcode = 'P0001';
  elsif state = 'off' then
    raise exception 'craftsman_off' using errcode = 'P0001';
  end if;
  if target.timing = 'scheduled' and private.period_end(target.scheduled_on, target.scheduled_period) <= now() then
    raise exception 'time_passed' using errcode = 'P0001';
  end if;
  if private.is_busy_for(me.id, target) or (target.timing = 'now' and not private.has_now_room(me.id)) then
    raise exception 'craftsman_busy' using errcode = 'P0001';
  end if;

  update public.service_requests as r
  set status = 'accepted', craftsman_id = me.id, craftsman_name = me.full_name, craftsman_phone = me.phone
  where r.id = target.id;
end;
$$;

comment on function public.claim_service(uuid) is
  'a craftsman takes a request of their center and trade. the first one gets it.';

create function private.is_busy_for(p_craftsman_id uuid, p_request public.service_requests)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.service_requests as r
    where r.craftsman_id = p_craftsman_id
      and r.status in ('accepted', 'quoted', 'approved')
      and r.scheduled_on = p_request.scheduled_on
      and r.scheduled_period = p_request.scheduled_period
  );
$$;

comment on function private.is_busy_for(uuid, public.service_requests) is 'whether a craftsman has to be somewhere else at the time of a request.';

create function public.quote_service(p_id uuid, p_cents integer, p_note text, p_quoted_at timestamptz default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_note constant text := private.trim_whitespace(p_note);
  target public.service_requests;
  -- two prices of one request never have the same name.
  written_at constant timestamptz := clock_timestamp();
begin
  if not (select private.has_role('craftsman')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- a customer who cancels or answers at this moment waits, or this one for them.
  select r.* into target from public.service_requests as r where r.id = p_id and r.craftsman_id = (select auth.uid()) for update;
  if not found then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;

  if p_cents is null or p_cents not between 100 and 5000000 then
    raise exception 'amount_invalid' using errcode = 'P0001';
  end if;
  if clean_note is null or char_length(clean_note) not between 3 and 500 then
    raise exception 'work_invalid' using errcode = 'P0001';
  end if;

  if target.status = 'quoted' then
    -- the answer to the first press got lost on the way back.
    if target.quote_cents = p_cents and target.quote_note = clean_note then
      return;
    end if;
    if target.quoted_at is distinct from p_quoted_at then
      raise exception 'service_quote_changed' using errcode = 'P0001';
    end if;
  elsif target.status <> 'accepted' or p_quoted_at is not null then
    raise exception 'request_changed' using errcode = 'P0001';
  end if;

  update public.service_requests as r
  set status = 'quoted', quote_cents = p_cents, quote_note = clean_note, quoted_at = written_at
  where r.id = target.id;
  insert into public.service_quotes (request_id, quote_cents, note, created_at) values (target.id, p_cents, clean_note, written_at);
end;
$$;

comment on function public.quote_service(uuid, integer, text, timestamptz) is
  'a craftsman writes what the job costs after seeing it, or changes that until the customer answers. p_quoted_at is the price that they change, null for the first one.';

create function public.complete_service(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_admin constant boolean := private.has_role('admin');
  target public.service_requests;
begin
  if not is_admin and not private.has_role('craftsman') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select r.* into target
  from public.service_requests as r
  where r.id = p_id and (is_admin or r.craftsman_id = (select auth.uid()))
  for update;
  if not found then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;

  if target.status = 'completed' then
    return;
  end if;
  if target.status <> 'approved' then
    raise exception 'request_changed' using errcode = 'P0001';
  end if;
  update public.service_requests as r set status = 'completed', completed_at = now() where r.id = target.id;
end;
$$;

comment on function public.complete_service(uuid) is
  'the craftsman, or an admin for them, says that the job is done. the customer pays them in cash, and laffa takes nothing.';

-- what an admin does

create function public.assign_service(p_id uuid, p_craftsman_id uuid, p_from_craftsman_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  craftsman public.profiles;
  target public.service_requests;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- the craftsman before the request, as in claim_service. a suspension waits for this one, or this one for it.
  select p.* into craftsman from public.profiles as p where p.id = p_craftsman_id for no key update;
  select r.* into target from public.service_requests as r where r.id = p_id for update;
  if not found then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;

  if target.status = 'accepted' and target.craftsman_id = p_craftsman_id then
    return;
  end if;
  -- a craftsman may have taken it while the admin was still calling another one.
  if target.status not in ('pending', 'accepted') or target.craftsman_id is distinct from p_from_craftsman_id then
    raise exception 'request_changed' using errcode = 'P0001';
  end if;

  -- the admin has called them, so neither the switch nor another request for now counts here.
  if craftsman.id is null
    or craftsman.role <> 'craftsman'
    or craftsman.status <> 'active'
    or craftsman.deleted_at is not null
    or not exists (
      select 1 from public.craftsmen as c join public.craftsman_trades as t on t.craftsman_id = c.profile_id
      where c.profile_id = craftsman.id and c.center_id = target.center_id and t.trade_id = target.trade_id
    )
    or not private.subscription_runs(craftsman.id)
    or private.is_busy_for(craftsman.id, target)
  then
    raise exception 'craftsman_not_available' using errcode = 'P0001';
  end if;

  -- two steps, so that the history has both craftsmen.
  if target.status = 'accepted' then
    update public.service_requests as r
    set status = 'pending', craftsman_id = null, craftsman_name = null, craftsman_phone = null
    where r.id = target.id;
  end if;
  update public.service_requests as r
  set status = 'accepted', craftsman_id = craftsman.id, craftsman_name = craftsman.full_name, craftsman_phone = craftsman.phone
  where r.id = target.id;
end;
$$;

comment on function public.assign_service(uuid, uuid, uuid) is
  'an admin gives a request without a price to a craftsman of its center and trade. p_from_craftsman_id is who has it as far as the admin knows, null for nobody: if that is not so any more, nothing changes.';

create function public.release_service(p_id uuid, p_from_craftsman_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.service_requests;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- a craftsman who writes a price at this moment waits for this one, or this one for them.
  select r.* into target from public.service_requests as r where r.id = p_id for update;
  if not found then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;

  if target.status = 'pending' then
    return;
  end if;
  if target.status <> 'accepted' or target.craftsman_id is distinct from p_from_craftsman_id then
    raise exception 'request_changed' using errcode = 'P0001';
  end if;

  update public.service_requests as r
  set status = 'pending', craftsman_id = null, craftsman_name = null, craftsman_phone = null
  where r.id = target.id;
end;
$$;

comment on function public.release_service(uuid, uuid) is
  'an admin takes a request from the craftsman they know of, before there is a price. every available craftsman of the trade is offered it again.';

create function public.admin_cancel_service(
  p_id uuid,
  p_reason text,
  p_from_status public.service_status,
  p_from_craftsman_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_reason constant text := private.trim_whitespace(p_reason);
  target public.service_requests;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select r.* into target from public.service_requests as r where r.id = p_id for update;
  if not found then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;

  if clean_reason is null or char_length(clean_reason) not between 3 and 300 then
    raise exception 'reason_invalid' using errcode = 'P0001';
  end if;

  if target.status = 'cancelled'
    and exists (select 1 from public.service_cancel_reasons as c where c.request_id = target.id and c.reason = clean_reason)
  then
    return;
  end if;
  -- a craftsman may have taken it, or the customer agreed, while the admin was still writing that nobody answers.
  if target.status not in ('pending', 'accepted', 'quoted', 'approved')
    or target.status is distinct from p_from_status
    or target.craftsman_id is distinct from p_from_craftsman_id
  then
    raise exception 'request_changed' using errcode = 'P0001';
  end if;

  update public.service_requests as r set status = 'cancelled' where r.id = target.id;
  insert into public.service_cancel_reasons (request_id, reason) values (target.id, clean_reason);
end;
$$;

comment on function public.admin_cancel_service(uuid, text, public.service_status, uuid) is
  'an admin calls a request off before the job is done, if it is still as they saw it. both sides are told that laffa did it, and only admins read why.';

-- privileges

grant execute on function public.town_trades(bigint) to anon, authenticated;
grant execute on function public.request_service(uuid, bigint, text, text[], uuid, public.service_timing, date, public.day_period) to authenticated;
grant execute on function public.cancel_service(uuid) to authenticated;
grant execute on function public.approve_service_quote(uuid, timestamptz) to authenticated;
grant execute on function public.decline_service_quote(uuid, timestamptz) to authenticated;
grant execute on function public.my_crafting() to authenticated;
grant execute on function public.claim_service(uuid) to authenticated;
grant execute on function public.quote_service(uuid, integer, text, timestamptz) to authenticated;
grant execute on function public.complete_service(uuid) to authenticated;
grant execute on function public.assign_service(uuid, uuid, uuid) to authenticated;
grant execute on function public.release_service(uuid, uuid) to authenticated;
grant execute on function public.admin_cancel_service(uuid, text, public.service_status, uuid) to authenticated;

-- customers and craftsmen hear of a change when it comes. a deletion reaches everybody who listens, with the id only.
alter publication supabase_realtime add table public.service_requests, public.service_request_offers;
