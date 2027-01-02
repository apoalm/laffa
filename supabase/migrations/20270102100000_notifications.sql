-- the bell of both sites: what happened, for somebody whose device said nothing, and for later.
-- it says the same as the notification of a device, and is written at the moment itself: it makes no noise, and does not wait for
-- the edge function.

create table public.notifications (
  id bigint generated always as identity primary key,
  profile_id uuid not null,
  kind text not null,
  subject_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index notifications_profile_id_id_idx on public.notifications (profile_id, id desc);
create index notifications_new_idx on public.notifications (profile_id) where read_at is null;

comment on table public.notifications is
  'one line for each person and event, kept for a month. written by private.keep_notification only, and read by its owner only.';
comment on column public.notifications.profile_id is
  'no foreign key on purpose, like in private.push_messages: it would lock the profile of a store inside the order of a customer, and everything else here locks a profile first.';
comment on column public.notifications.kind is 'a private.push_kind. the sites have the texts of supabase/functions/send-push.';
comment on column public.notifications.details is 'private.push_values at the moment it happened. never a name, a phone, an address, or anything that somebody wrote.';

alter table public.notifications enable row level security;
grant select on public.notifications to authenticated;
create policy "read own notifications" on public.notifications for select to authenticated
using (profile_id = (select auth.uid()) and (select private.is_active()));

create function private.keep_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  said jsonb;
begin
  -- here and not above: an error in a declaration is not caught, and would take the notification with it.
  said := private.push_values(new);
  insert into public.notifications (profile_id, kind, subject_id, details)
  select p.id, new.kind, new.subject_id, said
  from public.profiles as p
  -- nobody in particular means every admin: the offers, which go to others, do not come here.
  where case when new.profile_id is null then p.role = 'admin' and p.status = 'active' and p.deleted_at is null else p.id = new.profile_id end;
  return null;
exception when others then
  -- the order and the notification of the device matter more.
  raise warning 'nothing under the bell about % (%)', new.kind, sqlstate;
  return null;
end;
$$;

comment on function private.keep_notification() is 'the only way into public.notifications. it never fails, whatever happens to the line.';

-- an offer goes to many, and is gone once somebody takes it: it has a list of its own. who is turned down sees no bell.
create trigger keep_notification after insert on private.push_messages
for each row when (new.kind not in ('order_offer', 'job_offer', 'account_rejected'))
execute function private.keep_notification();

create function public.read_notifications(p_until bigint default null, p_ids bigint[] default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active() or (p_until is null and p_ids is null) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  update public.notifications as n set read_at = now()
  where n.profile_id = (select auth.uid()) and n.read_at is null and (n.id <= p_until or n.id = any (p_ids));
end;
$$;

comment on function public.read_notifications(bigint, bigint[]) is
  'what the caller has seen: a line and everything before it, or these lines. not "all about an order": the answer to a complaint is news even to somebody who looks at the order.';

grant execute on function public.read_notifications(bigint, bigint[]) to authenticated;

-- as it was, and the bell forgets after a month.
create or replace function private.daily_pushes(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  notice_days constant integer := 3;
  price constant integer := (select s.subscription_cents from public.platform_settings as s);
  ending record;
begin
  delete from private.push_messages as m where m.created_at < p_now - interval '7 days';
  delete from public.notifications as n
  where n.created_at < p_now - interval '30 days'
    or not exists (select 1 from public.profiles as p where p.id = n.profile_id and p.deleted_at is null);
  delete from private.push_devices as d
  where not exists (
    select 1 from auth.sessions as s where s.id = d.session_id and s.user_id = d.profile_id and (s.not_after is null or s.not_after > p_now)
  );

  -- without a price nobody pays, and nobody stops.
  if price is not null then
    for ending in
      select s.craftsman_id, s.ends_at, s.renews and private.wallet_balance(s.craftsman_id) >= price as is_covered
      from public.craftsman_subscriptions as s
      where s.status <> 'expired' and private.cairo_day(s.ends_at) - private.cairo_day(p_now) between 1 and notice_days
    loop
      perform private.tell(
        case when ending.is_covered then 'subscription_ending' else 'subscription_short' end::private.push_kind,
        ending.craftsman_id, null, extract(epoch from ending.ends_at)::text, interval '1 day'
      );
    end loop;
  end if;
end;
$$;
