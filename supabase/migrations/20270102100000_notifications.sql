-- the bell of both sites: what happened, for somebody whose device said nothing, and for later.
-- it has the words of the notification of a device, and is written at the moment itself: it makes no noise, and does not wait for
-- the edge function. so it may have a line more than the device, which hears only what is still true when it is told.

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
  if new.kind::text like 'stuck%' then
    -- where somebody waits too long is for every admin.
    insert into public.notifications (profile_id, kind, subject_id, details)
    select p.id, new.kind, new.subject_id, said from public.profiles as p
    where p.role = 'admin' and p.status = 'active' and p.deleted_at is null;
  elsif new.profile_id is not null then
    -- apart from the one above: an order waits for this, and must not read through all the accounts.
    insert into public.notifications (profile_id, kind, subject_id, details) values (new.profile_id, new.kind, new.subject_id, said);
  end if;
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

-- a job of its own, and not a part of private.daily_pushes: if it breaks, a craftsman still hears that a subscription ends.
create function private.forget_notifications(p_now timestamptz default now())
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.notifications as n
  where n.created_at < p_now - interval '30 days'
    or not exists (select 1 from public.profiles as p where p.id = n.profile_id and p.deleted_at is null);
$$;

comment on function private.forget_notifications(timestamptz) is 'the job of every night: the bell remembers a month, and nobody who is gone.';

select cron.schedule('forget-notifications', '30 1 * * *', 'select private.forget_notifications()');
