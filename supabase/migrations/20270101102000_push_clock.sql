-- what nobody does, and time brings: somebody waits too long, and a subscription ends.

create function private.stuck_work(p_now timestamptz default now())
returns table (kind private.push_kind, subject_id text, since timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select 'stuck_answer'::private.push_kind, o.id::text, o.created_at
  from public.orders as o cross join public.platform_settings as s
  where o.status = 'pending' and o.created_at <= p_now - make_interval(mins => s.merchant_response_minutes)
  union all
  select 'stuck_answer', r.id::text, r.waiting_since
  from public.prescription_requests as r cross join public.platform_settings as s
  where r.status in ('pending', 'quoted') and r.waiting_since <= p_now - make_interval(mins => s.merchant_response_minutes)
  union all
  select 'stuck_driver', f.order_id::text, f.created_at
  from public.order_offers as f cross join public.platform_settings as s
  where f.created_at <= p_now - make_interval(mins => s.driver_accept_minutes)
  union all
  select case when f.expires_at <= p_now then 'stuck_time' else 'stuck_craftsman' end::private.push_kind, f.request_id::text,
    case when f.expires_at <= p_now then f.expires_at else f.created_at end
  from public.service_request_offers as f cross join public.platform_settings as s
  where f.expires_at <= p_now or f.created_at <= p_now - make_interval(mins => s.craftsman_accept_minutes);
$$;

comment on function private.stuck_work(timestamptz) is
  'where a customer waits and nobody moves. the dashboard shows the same by packages/shared/src/order-alerts.ts, and a few things more that do not need a notification. change both.';

create function private.watch_pushes(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  stuck record;
begin
  for stuck in
    -- messages are kept for a week, and without this an old order would ring again every week.
    select w.* from private.stuck_work(p_now) as w where w.since > p_now - interval '1 day'
  loop
    perform private.tell(stuck.kind, null, stuck.subject_id, concat_ws(':', stuck.subject_id, extract(epoch from stuck.since)), interval '1 hour');
  end loop;

  -- a call got lost, or it was not yet time. what was written a moment ago has a call of its own.
  if exists (
    select 1 from private.push_messages as m
    where m.taken_at is null and m.send_after <= p_now - interval '30 seconds' and m.expires_at > p_now
  ) then
    perform private.start_push();
  end if;
end;
$$;

comment on function private.watch_pushes(timestamptz) is 'the job of every minute: tells the admins who waits too long, and sends what was left behind.';

create function private.daily_pushes(p_now timestamptz default now())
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

comment on function private.daily_pushes(timestamptz) is 'the job of every morning: subscriptions that are about to end, and everything that is old.';

select cron.schedule('watch-pushes', '* * * * *', 'select private.watch_pushes()');
-- ten or eleven in the morning of cairo. the renewal itself is shortly after midnight.
select cron.schedule('daily-pushes', '0 8 * * *', 'select private.daily_pushes()');
