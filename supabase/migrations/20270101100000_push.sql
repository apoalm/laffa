-- notifications for somebody whose page is closed.
-- a trigger writes a message into a line, and an edge function takes it from there. who may read it is decided when it
-- is taken and not when it is written: an order may have gone to somebody else in between.

-- one name for each text in supabase/functions/send-push.
create type private.push_kind as enum (
  'order_new', 'rx_new', 'rx_message', 'rx_accepted', 'order_called_off',
  'order_offer', 'order_given', 'order_gone',
  'job_offer', 'job_given', 'price_agreed', 'price_declined', 'job_gone', 'subscription_ending', 'subscription_short', 'subscription_stopped',
  'order_accepted', 'order_rejected', 'order_on_way', 'order_delivered', 'order_failed', 'order_cancelled',
  'rx_quote', 'rx_reply', 'rx_rejected', 'job_accepted', 'job_price', 'job_again', 'job_cancelled', 'reward',
  'complaint_answered', 'topup_approved', 'topup_rejected', 'account_approved', 'account_rejected',
  'stuck_answer', 'stuck_driver', 'stuck_craftsman', 'stuck_time'
);

create table private.push_devices (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);

create index push_devices_profile_id_seen_at_idx on private.push_devices (profile_id, seen_at);

comment on table private.push_devices is
  'the browsers that asked for notifications. whoever has an address can write to the device, so no client reads this table.';
comment on column private.push_devices.session_id is
  'the sign-in of the device. once it is gone from auth.sessions the device hears nothing, also if it could not tell us.';

create table private.push_messages (
  id bigint generated always as identity primary key,
  kind private.push_kind not null,
  profile_id uuid,
  subject_id text,
  except_id uuid,
  key text not null unique,
  send_after timestamptz not null,
  expires_at timestamptz not null,
  taken_at timestamptz,
  created_at timestamptz not null default now()
);

create index push_messages_waiting_idx on private.push_messages (send_after) where taken_at is null;

comment on table private.push_messages is
  'what happened, and to whom it matters. never a name, a phone, an address or anything that somebody wrote: the text stands on a locked screen.';
comment on column private.push_messages.profile_id is
  'null for everybody who may take an offer, or for every admin. private.push_people knows who that is. no foreign key on purpose: it would lock the profile of a store inside the order of a customer, and everything else here locks a profile first.';
comment on column private.push_messages.except_id is 'who does not have to hear of an offer, because they gave it back.';
comment on column private.push_messages.key is 'names the event, so that it is told once.';

create table private.push_deliveries (
  message_id bigint not null references private.push_messages (id) on delete cascade,
  device_id uuid not null references private.push_devices (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, device_id)
);

create index push_deliveries_device_id_idx on private.push_deliveries (device_id);

comment on table private.push_deliveries is 'a message goes to a device once. it is written before it is sent: a lost one is better than a second one.';

alter table private.push_devices enable row level security;
alter table private.push_messages enable row level security;
alter table private.push_deliveries enable row level security;

-- the devices

create function public.save_push_device(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_devices constant integer := 10;
  session constant uuid := (select (auth.jwt() ->> 'session_id')::uuid);
  owner public.profiles;
begin
  select p.* into owner from public.profiles as p where p.id = (select auth.uid()) and p.deleted_at is null;
  if not found or session is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  -- somebody who applied waits for an answer, and may hear it.
  if owner.status in ('incomplete', 'suspended') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- our server calls this address, so it has to be one of the services that the browsers use.
  if p_endpoint is null
    or char_length(p_endpoint) > 1000
    or p_endpoint !~ '^https://([a-z0-9-]+\.)+(googleapis\.com|google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/[!-~]+$'
    or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{87}$'
    or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$'
  then
    raise exception 'push_device_invalid' using errcode = 'P0001';
  end if;

  -- a browser has one address, whoever is signed in. the last one is who it belongs to.
  insert into private.push_devices as d (profile_id, session_id, endpoint, p256dh, auth, seen_at)
  values (owner.id, session, p_endpoint, p_p256dh, p_auth, clock_timestamp())
  on conflict (endpoint) do update
  set profile_id = excluded.profile_id, session_id = excluded.session_id, p256dh = excluded.p256dh, auth = excluded.auth, seen_at = excluded.seen_at;

  delete from private.push_devices as d
  where d.profile_id = owner.id
    and d.id not in (select l.id from private.push_devices as l where l.profile_id = owner.id order by l.seen_at desc, l.id limit max_devices);
end;
$$;

comment on function public.save_push_device(text, text, text) is 'this device wants notifications. the site calls it again whenever it opens, because the session changes.';

create function public.forget_push_device(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.push_devices as d where d.endpoint = p_endpoint and d.profile_id = (select auth.uid());
$$;

-- who, and what

create function private.push_people(p_message private.push_messages)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles as p
  where p.id = p_message.profile_id
    and p.deleted_at is null
    and p.status = case when p_message.kind = 'account_rejected' then 'rejected' else 'active' end::public.account_status;
$$;

comment on function private.push_people(private.push_messages) is
  'whoever may read a message now. the only place that decides it, and it asks again at the last moment.';

create function private.push_values(p_message private.push_messages)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select '{}'::jsonb;
$$;

comment on function private.push_values(private.push_messages) is
  'the numbers, sums, places and trades of a text. it stands on a locked screen, so never the customer, a medicine, or what somebody wrote.';

-- writing and calling

create function private.start_push()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  url text;
  secret text;
begin
  -- one call takes all that waits. a transaction that tells three people needs no three calls.
  if current_setting('laffa.push_called', true) = 'yes' then
    return;
  end if;
  select s.decrypted_secret into url from vault.decrypted_secrets as s where s.name = 'push_url';
  select s.decrypted_secret into secret from vault.decrypted_secrets as s where s.name = 'push_secret';
  -- a project without notifications, such as the one in ci.
  if url is null or secret is null then
    return;
  end if;

  -- pg_net calls after the transaction, so nobody waits for it.
  perform net.http_post(
    url := url || '/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  perform set_config('laffa.push_called', 'yes', true);
end;
$$;

comment on function private.start_push() is 'asks the edge function to send what waits. it only calls.';

create function private.tell(
  p_kind private.push_kind,
  p_profile_id uuid,
  p_subject_id text,
  p_key text,
  p_valid interval,
  p_except_id uuid default null,
  p_send_after timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.push_messages (kind, profile_id, subject_id, except_id, key, send_after, expires_at)
  values (
    p_kind, p_profile_id, p_subject_id, p_except_id, concat_ws(':', p_kind, coalesce(p_profile_id::text, 'all'), p_key), p_send_after, p_send_after + p_valid
  )
  on conflict (key) do nothing;
exception when others then
  -- an order matters more than the message about it.
  raise warning 'no notification % (%)', p_kind, sqlstate;
end;
$$;

comment on function private.tell(private.push_kind, uuid, text, text, interval, uuid, timestamptz) is
  'the only way to write a message. it never fails, whatever happens to the message.';

create function private.call_after_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from added as a where a.send_after <= now()) then
    perform private.start_push();
  end if;
  return null;
exception when others then
  -- the message waits in the line, and the job that runs every minute finds it.
  raise warning 'the edge function for notifications was not called (%)', sqlstate;
  return null;
end;
$$;

create trigger call_after_message after insert on private.push_messages
referencing new table as added
for each statement execute function private.call_after_message();

-- for the edge function

create function public.take_push_messages(p_limit integer default 100)
returns table (
  device_id uuid, endpoint text, p256dh text, auth text, locale public.app_locale, role public.app_role,
  kind text, subject_id text, details jsonb, seconds_left integer
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  message private.push_messages;
  devices uuid[];
  said jsonb;
begin
  for message in
    select m.* from private.push_messages as m
    where m.taken_at is null and m.send_after <= now() and m.expires_at > now()
    order by m.id limit p_limit
    for update skip locked
  loop
    update private.push_messages as m set taken_at = now() where m.id = message.id;
    begin
      with written as (
        insert into private.push_deliveries as w (message_id, device_id)
        select message.id, d.id
        from private.push_people(message) as person
        join private.push_devices as d on d.profile_id = person
        join auth.sessions as s on s.id = d.session_id and s.user_id = d.profile_id
        where s.not_after is null or s.not_after > now()
        -- a device that signs out at this moment is left out, and does not take the others with it.
        for key share of d
        on conflict do nothing
        returning w.device_id
      )
      -- in one statement, so that both see the same moment: an offer taken in between would have no price to tell.
      select array_agg(written.device_id), private.push_values(message) into devices, said from written;
    exception when others then
      -- one message that cannot be read must not stop those behind it.
      raise warning 'notification % was left out (%)', message.id, sqlstate;
      continue;
    end;
    return query
    select d.id, d.endpoint, d.p256dh, d.auth, coalesce(p.locale, a.default_locale), p.role, message.kind::text, message.subject_id,
      said, ceil(extract(epoch from message.expires_at - now()))::integer
    from private.push_devices as d
    join public.profiles as p on p.id = d.profile_id
    cross join public.app_settings as a
    where d.id = any (devices);
  end loop;
end;
$$;

comment on function public.take_push_messages(integer) is
  'what has to be sent now, one row for each device. a message is taken once. only the send-push edge function calls it.';

create function public.forget_push_devices(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.push_devices as d where d.id = any (p_ids);
$$;

comment on function public.forget_push_devices(uuid[]) is 'the browsers gave these addresses up. only the send-push edge function calls it.';

create function public.configure_push(p_url text, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  setting record;
  existing uuid;
begin
  if p_url is null or p_url !~ '^https://[a-z0-9.-]+$' or p_secret is null or char_length(p_secret) < 32 then
    raise exception 'invalid_configuration' using errcode = 'P0001';
  end if;

  for setting in select * from (values ('push_url', p_url), ('push_secret', p_secret)) as s (name, value) loop
    select v.id into existing from vault.secrets as v where v.name = setting.name;
    if found then
      perform vault.update_secret(existing, setting.value);
    else
      perform vault.create_secret(setting.value, setting.name);
    end if;
  end loop;
end;
$$;

comment on function public.configure_push(text, text) is
  'where the database finds the send-push edge function of this project, and what it says to be let in. pnpm push:setup calls it.';

-- an answer to somebody who applied

create function private.tell_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(
    case when new.rejection_reason is null then 'account_approved' else 'account_rejected' end::private.push_kind,
    new.profile_id, new.profile_id::text, extract(epoch from new.submitted_at)::text, interval '3 days'
  );
  return null;
end;
$$;

create trigger tell_answer after update of reviewed_at on public.partner_applications
for each row when (new.reviewed_at is not null and new.reviewed_at is distinct from old.reviewed_at)
execute function private.tell_application();

-- privileges

grant execute on function public.save_push_device(text, text, text) to authenticated;
grant execute on function public.forget_push_device(text) to authenticated;
grant execute on function public.take_push_messages(integer) to service_role;
grant execute on function public.forget_push_devices(uuid[]) to service_role;
grant execute on function public.configure_push(text, text) to service_role;
