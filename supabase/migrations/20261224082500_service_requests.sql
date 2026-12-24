-- requests for craftsmen. split like orders: the phone and address are in their own table.

create type public.service_status as enum (
  'pending', 'accepted', 'quoted', 'approved', 'completed', 'rejected_after_quote', 'cancelled'
);
create type public.service_timing as enum ('now', 'scheduled');
create type public.day_period as enum ('morning', 'afternoon', 'evening');

create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.request_number_seq'),
  customer_id uuid not null references public.profiles (id),
  center_id bigint not null references public.centers (id),
  zone_id bigint not null,
  trade_id bigint not null references public.trades (id),
  craftsman_id uuid references public.craftsmen (profile_id),
  status public.service_status not null default 'pending',
  customer_name text not null,
  zone_name_ar text not null,
  zone_name_en text not null,
  trade_name_ar text not null,
  trade_name_en text not null,
  craftsman_name text,
  craftsman_phone text,
  description text not null check (private.trim_whitespace(description) <> '' and char_length(description) <= 1000),
  timing public.service_timing not null,
  scheduled_on date,
  scheduled_period public.day_period,
  quote_cents integer check (quote_cents > 0),
  quote_note text check (char_length(quote_note) <= 500),
  status_reason text check (char_length(status_reason) <= 500),
  cancelled_from public.service_status,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (zone_id, center_id) references public.zones (id, center_id),
  constraint service_requests_schedule_matches_timing check (
    (timing = 'scheduled') = (scheduled_on is not null) and (timing = 'scheduled') = (scheduled_period is not null)
  ),
  constraint service_requests_craftsman_matches_status check (
    case
      when status = 'pending' then craftsman_id is null
      when status = 'cancelled' then true
      else craftsman_id is not null
    end
  ),
  constraint service_requests_quote_matches_status check (
    case
      when status in ('pending', 'accepted') then quote_cents is null
      when status = 'cancelled' then true
      else quote_cents is not null
    end
  ),
  constraint service_requests_completed_has_its_time check ((status = 'completed') = (completed_at is not null)),
  constraint service_requests_craftsman_details_need_a_craftsman check (
    craftsman_id is not null or num_nonnulls(craftsman_name, craftsman_phone) = 0
  )
);

create index service_requests_customer_id_created_at_idx on public.service_requests (customer_id, created_at desc);
create index service_requests_craftsman_id_status_idx on public.service_requests (craftsman_id, status);
create index service_requests_center_id_status_idx on public.service_requests (center_id, status);
create index service_requests_zone_id_center_id_idx on public.service_requests (zone_id, center_id);
create index service_requests_trade_id_idx on public.service_requests (trade_id);
create unique index service_requests_one_per_period_idx
on public.service_requests (craftsman_id, scheduled_on, scheduled_period)
where timing = 'scheduled' and status in ('accepted', 'quoted', 'approved');

comment on column public.service_requests.cancelled_from is
  'the status before the cancellation, set by a trigger. admins look for customers who cancel after a craftsman accepted.';

create table public.service_request_contacts (
  request_id uuid primary key references public.service_requests (id),
  phone text not null,
  address_label text not null,
  street text not null,
  landmark text,
  floor text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  created_at timestamptz not null default now()
);

create table public.service_request_photos (
  request_id uuid not null references public.service_requests (id),
  photo_path text not null references public.media (path),
  created_at timestamptz not null default now(),
  primary key (request_id, photo_path)
);

create index service_request_photos_photo_path_idx on public.service_request_photos (photo_path);

create table public.service_request_status_history (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.service_requests (id),
  from_status public.service_status,
  to_status public.service_status not null,
  craftsman_id uuid references public.profiles (id),
  actor_id uuid references public.profiles (id),
  reason text,
  created_at timestamptz not null default now()
);

create index service_request_status_history_request_id_id_idx on public.service_request_status_history (request_id, id);
create index service_request_status_history_actor_id_idx on public.service_request_status_history (actor_id);
create index service_request_status_history_craftsman_id_idx on public.service_request_status_history (craftsman_id);

comment on column public.service_request_status_history.craftsman_id is
  'the craftsman of the request at that step. when an admin releases the request, the craftsman who had it.';

alter table public.service_requests enable row level security;
alter table public.service_request_contacts enable row level security;
alter table public.service_request_photos enable row level security;
alter table public.service_request_status_history enable row level security;

-- triggers

create function private.guard_service_status()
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

  if new.status = 'cancelled' then
    new.cancelled_from := old.status;
  end if;

  return new;
end;
$$;

comment on function private.guard_service_status() is
  'which status may follow which. who may do it is up to the function that makes the change.';

create function private.log_service_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.service_request_status_history (request_id, to_status, actor_id, reason)
    values (new.id, new.status, (select auth.uid()), new.status_reason);
  elsif new.status <> old.status then
    insert into public.service_request_status_history (request_id, from_status, to_status, craftsman_id, actor_id, reason)
    values (
      new.id, old.status, new.status, coalesce(new.craftsman_id, old.craftsman_id), (select auth.uid()), new.status_reason
    );
  end if;
  return null;
end;
$$;

create function private.count_completed_job()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status <> 'completed' then
    update public.craftsmen as c
    set completed_jobs = c.completed_jobs + 1
    where c.profile_id = new.craftsman_id;
  end if;
  return null;
end;
$$;

create trigger set_updated_at before update on public.service_requests
for each row execute function private.set_updated_at();
create trigger guard_status before insert or update of status on public.service_requests
for each row execute function private.guard_service_status();
create trigger log_status after insert or update of status on public.service_requests
for each row execute function private.log_service_status();
create trigger count_completed_job after update of status on public.service_requests
for each row execute function private.count_completed_job();
create trigger forbid_change before update or delete on public.service_request_status_history
for each row execute function private.forbid_change();
create trigger check_photo before insert or update of photo_path on public.service_request_photos
for each row execute function private.check_media('photo_path', 'service_photo');

-- privileges: everything is written by functions.

grant select on
  public.service_requests, public.service_request_contacts, public.service_request_photos,
  public.service_request_status_history
to authenticated;

-- policies

create policy "read the requests you are part of, or all as admin"
on public.service_requests for select
to authenticated
using (
  customer_id = (select auth.uid())
  or (craftsman_id = (select auth.uid()) and (select private.has_role('craftsman')))
  or (select private.has_role('admin'))
);

-- the subqueries follow the policy of service_requests.
create policy "read the history of the requests you read"
on public.service_request_status_history for select
to authenticated
using (exists (select 1 from public.service_requests as r where r.id = request_id));

create policy "read the photos of the requests you read"
on public.service_request_photos for select
to authenticated
using (exists (select 1 from public.service_requests as r where r.id = request_id));

create policy "customer reads the contact, the craftsman while the request is open, admin all"
on public.service_request_contacts for select
to authenticated
using (
  exists (
    select 1 from public.service_requests as r
    where r.id = request_id
      and (
        r.customer_id = (select auth.uid())
        or (r.craftsman_id = (select auth.uid()) and r.status in ('accepted', 'quoted', 'approved'))
      )
  )
  or (select private.has_role('admin'))
);

-- the policies of service_requests must not read craftsmen, or the two would call each other.
create policy "customer reads the craftsmen of own requests"
on public.craftsmen for select
to authenticated
using (
  exists (
    select 1 from public.service_requests as r
    where r.craftsman_id = profile_id and r.customer_id = (select auth.uid())
  )
);
