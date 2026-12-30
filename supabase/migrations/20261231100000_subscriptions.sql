-- the monthly subscription of a craftsman: paid from the wallet, one month after another, until they say no or the money runs out.

alter table public.craftsman_subscriptions add column renews boolean not null default true;
comment on column public.craftsman_subscriptions.renews is 'false once the craftsman turned renewal off: it stops at ends_at, and nothing is taken.';

create function private.cairo_day(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select (p_at at time zone 'Africa/Cairo')::date;
$$;

create function private.cairo_midnight(p_day date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select p_day::timestamp at time zone 'Africa/Cairo';
$$;

comment on function private.cairo_midnight(date) is 'when a day begins in cairo.';

-- what each stretch of time was: free, paid, or a present of an admin

create type public.subscription_period_kind as enum ('free', 'paid', 'extended');

create table public.subscription_periods (
  id bigint generated always as identity primary key,
  craftsman_id uuid not null references public.craftsmen (profile_id),
  kind public.subscription_period_kind not null,
  starts_on date not null,
  ends_on date not null,
  amount_cents integer check (amount_cents > 0),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint subscription_periods_ends_after_it_starts check (ends_on >= starts_on),
  constraint subscription_periods_paid_has_an_amount check ((kind = 'paid') = (amount_cents is not null)),
  constraint subscription_periods_extended_has_an_admin check ((kind = 'extended') = (created_by is not null))
);

create index subscription_periods_craftsman_id_id_idx on public.subscription_periods (craftsman_id, id desc);
create index subscription_periods_created_by_idx on public.subscription_periods (created_by);

create unique index subscription_periods_paid_once_idx on public.subscription_periods (craftsman_id, starts_on) where kind = 'paid';

comment on column public.subscription_periods.ends_on is 'the last day of it.';

alter table public.subscription_periods enable row level security;
create trigger forbid_change before update or delete on public.subscription_periods
for each row execute function private.forbid_change();
grant select on public.subscription_periods to authenticated;

create policy "craftsman reads own periods, admin all"
on public.subscription_periods for select
to authenticated
using (
  (craftsman_id = (select auth.uid()) and (select private.has_role('craftsman')))
  or (select private.has_role('admin'))
);

create function private.log_free_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- without free months it is over at once, which is no period.
  insert into public.subscription_periods (craftsman_id, kind, starts_on, ends_on)
  select new.craftsman_id, 'free', private.cairo_day(new.created_at), private.cairo_day(new.ends_at) - 1
  where private.cairo_day(new.ends_at) > private.cairo_day(new.created_at);
  return null;
end;
$$;

create trigger log_free_period after insert on public.craftsman_subscriptions
for each row execute function private.log_free_period();

insert into public.subscription_periods (craftsman_id, kind, starts_on, ends_on)
select s.craftsman_id, 'free', private.cairo_day(s.created_at), private.cairo_day(s.ends_at) - 1
from public.craftsman_subscriptions as s
where private.cairo_day(s.ends_at) > private.cairo_day(s.created_at);

-- who may work

create function private.subscription_runs(p_craftsman_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select s.status <> 'expired' and (s.ends_at > now() or (select p.subscription_cents is null from public.platform_settings as p))
    from public.craftsman_subscriptions as s
    where s.craftsman_id = p_craftsman_id
  ), false);
$$;

comment on function private.subscription_runs(uuid) is
  'whether a craftsman may receive requests, as far as the subscription goes. as long as admins have set no price, no period ends.';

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
    and c.is_available
    and private.subscription_runs(c.profile_id);
$$;

-- paying

create function private.renew_subscription(p_craftsman_id uuid, p_now timestamptz default now())
returns public.subscription_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  today constant date := private.cairo_day(p_now);
  owner public.profiles;
  target public.craftsman_subscriptions;
  price integer;
begin
  -- the wallet comes first, as everywhere. a top-up and the daily job wait for each other here.
  select p.* into owner from public.profiles as p where p.id = p_craftsman_id for update;
  select s.* into target from public.craftsman_subscriptions as s where s.craftsman_id = p_craftsman_id for update;
  if not found then
    return null;
  end if;
  -- it is not over yet, or they cannot work now. they pay when they come back.
  if (target.status <> 'expired' and target.ends_at > p_now) or owner.status <> 'active' then
    return target.status;
  end if;

  select s.subscription_cents into price from public.platform_settings as s;
  if price is null then
    if target.status = 'expired' and target.renews then
      update public.craftsman_subscriptions as s set status = 'trial' where s.craftsman_id = target.craftsman_id;
      return 'trial';
    end if;
    return target.status;
  end if;

  if not target.renews or private.wallet_balance(target.craftsman_id) < price then
    if target.status <> 'expired' then
      update public.craftsman_subscriptions as s set status = 'expired' where s.craftsman_id = target.craftsman_id;
    end if;
    return 'expired';
  end if;

  insert into public.wallet_entries (profile_id, type, amount_cents, period_starts_on)
  values (target.craftsman_id, 'subscription', -price, today);
  insert into public.subscription_periods (craftsman_id, kind, starts_on, ends_on, amount_cents)
  values (target.craftsman_id, 'paid', today, (today + interval '1 month')::date - 1, price);
  update public.craftsman_subscriptions as s
  set status = 'active', ends_at = private.cairo_midnight((today + interval '1 month')::date)
  where s.craftsman_id = target.craftsman_id;
  return 'active';
end;
$$;

comment on function private.renew_subscription(uuid, timestamptz) is
  'the only place that takes the subscription. it pays for a month from today if the last period is over, renewal is on and the wallet has the price, and stops the subscription if not. calling it again changes nothing. the wallet never goes below zero for it.';

create function private.renew_subscriptions(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  price constant integer := (select s.subscription_cents from public.platform_settings as s);
  due record;
  paid integer := 0;
begin
  for due in
    select s.craftsman_id
    from public.craftsman_subscriptions as s
    join public.profiles as p on p.id = s.craftsman_id
    where p.status = 'active'
      and case
        when s.status <> 'expired' then s.ends_at <= p_now
        -- stopped ones start again when there is money, however it came.
        else s.renews and (price is null or private.wallet_balance(s.craftsman_id) >= price)
      end
    order by s.craftsman_id
  loop
    if private.renew_subscription(due.craftsman_id, p_now) = 'active' then
      paid := paid + 1;
    end if;
  end loop;
  return paid;
end;
$$;

comment on function private.renew_subscriptions(timestamptz) is
  'the daily job. a day on which it did not run costs nobody a month, and running twice changes nothing. it answers how many paid.';

create function private.renew_after_money()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.craftsman_subscriptions as s where s.craftsman_id = new.profile_id) then
    perform private.renew_subscription(new.profile_id);
  end if;
  return null;
end;
$$;

create trigger renew_subscription after insert on public.wallet_entries
for each row when (new.amount_cents > 0) execute function private.renew_after_money();

create or replace function public.review_topup(p_topup_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_reason constant text := private.trim_whitespace(p_reason);
  target public.topup_requests;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select t.* into target from public.topup_requests as t where t.id = p_topup_id for update;
  if not found then
    raise exception 'topup_not_found' using errcode = 'P0001';
  end if;
  if p_approve is null then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;

  if target.status <> 'pending' then
    if (target.status = 'approved' and p_approve)
      or (target.status = 'rejected' and not p_approve and target.rejection_reason = clean_reason) then
      return;
    end if;
    raise exception 'topup_changed' using errcode = 'P0001';
  end if;
  if not p_approve and (clean_reason is null or char_length(clean_reason) not between 3 and 300) then
    raise exception 'reason_invalid' using errcode = 'P0001';
  end if;

  update public.topup_requests as t
  set
    status = case when p_approve then 'approved' else 'rejected' end::public.review_status,
    reviewed_by = (select auth.uid()),
    reviewed_at = now(),
    rejection_reason = case when not p_approve then clean_reason end
  where t.id = target.id;

  if p_approve then
    -- the entry may renew a subscription, which locks the wallet. two top-ups of one craftsman would each wait for the other.
    perform 1 from public.profiles as p where p.id = target.profile_id for update;
    insert into public.wallet_entries (profile_id, type, amount_cents, topup_id)
    values (target.profile_id, 'topup', target.amount_cents, target.id);
  end if;
end;
$$;

create function private.give_notice_of_first_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- seven whole days after today.
  notice_ends constant timestamptz := private.cairo_midnight(private.cairo_day(now()) + 8);
begin
  insert into public.subscription_periods (craftsman_id, kind, starts_on, ends_on)
  select s.craftsman_id, 'free', private.cairo_day(s.ends_at), private.cairo_day(notice_ends) - 1
  from public.craftsman_subscriptions as s
  where s.status <> 'expired' and s.ends_at < notice_ends;
  update public.craftsman_subscriptions as s set ends_at = notice_ends where s.status <> 'expired' and s.ends_at < notice_ends;
  return null;
end;
$$;

comment on function private.give_notice_of_first_price() is
  'craftsmen work for free while there is no price. the first one must not stop all of them on the same night.';

create trigger give_notice_of_first_price after update of subscription_cents on public.platform_settings
for each row when (old.subscription_cents is null and new.subscription_cents is not null)
execute function private.give_notice_of_first_price();

-- what a craftsman decides

create function public.set_subscription_renewal(p_renews boolean, p_price_cents integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.craftsman_subscriptions;
  price integer;
begin
  if not (select private.has_role('craftsman')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_renews is null then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;

  -- the job may be taking the next month at this moment.
  perform 1 from public.profiles as p where p.id = (select auth.uid()) for update;
  select s.* into target from public.craftsman_subscriptions as s where s.craftsman_id = (select auth.uid()) for update;
  if p_renews then
    select s.subscription_cents into price from public.platform_settings as s;
    -- they agreed to a price on their page, and an admin may have changed it since.
    if (target.status = 'expired' or target.ends_at <= now())
      and private.wallet_balance((select auth.uid())) >= price
      and p_price_cents is distinct from price
    then
      raise exception 'price_changed' using errcode = 'P0001';
    end if;
  end if;
  update public.craftsman_subscriptions as s set renews = p_renews where s.craftsman_id = (select auth.uid());
  if p_renews then
    perform private.renew_subscription((select auth.uid()));
  end if;
end;
$$;

comment on function public.set_subscription_renewal(boolean, integer) is
  'a craftsman turns the next month off or on. turning it on while it is stopped pays for a month at once, if the wallet has the price and it is the one that they saw.';

-- what an admin decides

create function public.extend_subscription(p_craftsman_id uuid, p_until timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.craftsman_subscriptions;
  runs boolean;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  perform 1 from public.profiles as p where p.id = p_craftsman_id for update;
  select s.* into target from public.craftsman_subscriptions as s where s.craftsman_id = p_craftsman_id for update;
  if not found then
    raise exception 'partner_not_found' using errcode = 'P0001';
  end if;
  runs := target.status <> 'expired';

  -- the answer to the first press got lost on the way back.
  if runs and target.ends_at = p_until then
    return;
  end if;
  if p_until is null or p_until <= now() or (runs and p_until < target.ends_at) or p_until > now() + interval '1 year' then
    raise exception 'date_invalid' using errcode = 'P0001';
  end if;

  insert into public.subscription_periods (craftsman_id, kind, starts_on, ends_on, created_by)
  values (
    target.craftsman_id, 'extended', least(greatest(private.cairo_day(target.ends_at), private.cairo_day(now())), private.cairo_day(p_until - interval '1 second')),
    private.cairo_day(p_until - interval '1 second'), (select auth.uid())
  );
  update public.craftsman_subscriptions as s
  set
    ends_at = p_until,
    status = case
      when runs then s.status
      when exists (select 1 from public.subscription_periods as p where p.craftsman_id = s.craftsman_id and p.kind = 'paid') then 'active'
      else 'trial'
    end::public.subscription_status
  where s.craftsman_id = target.craftsman_id;
end;
$$;

comment on function public.extend_subscription(uuid, timestamptz) is
  'an admin gives a craftsman more time, up to a year from now, and no money moves. it never gets shorter.';

create type public.subscription_group as enum ('follow', 'running', 'free', 'stopped');

create function private.subscription_groups()
returns table (craftsman_id uuid, main public.subscription_group, needs_follow boolean, is_unpriced boolean, balance_cents bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.craftsman_id,
    case when not state.runs then 'stopped' when s.status = 'trial' then 'free' else 'running' end::public.subscription_group,
    case
      when not state.runs then state.days_left >= -7
      when price.cents is null then state.days_left <= 3
      else s.renews and state.days_left <= 3 and wallet.cents < price.cents
    end,
    state.runs and price.cents is null and state.days_left <= 3,
    wallet.cents
  from public.craftsman_subscriptions as s
  join public.profiles as p on p.id = s.craftsman_id
  cross join (select one.subscription_cents as cents from public.platform_settings as one) as price
  cross join lateral (
    select
      private.subscription_runs(s.craftsman_id) as runs,
      private.cairo_day(s.ends_at) - private.cairo_day(now()) as days_left
  ) as state
  cross join lateral (select private.wallet_balance(s.craftsman_id) as cents) as wallet
  -- the others are among the registrations.
  where p.status = 'active';
$$;

comment on function private.subscription_groups() is
  'where each craftsman stands. needs_follow: three days are left and the wallet lacks the price, or it stopped within a week, or a free period ends while there is no price.';

create function public.list_subscriptions(p_group public.subscription_group, p_offset integer default 0)
returns table (
  craftsman_id uuid, name text, phone text, center_ar text, center_en text, trades jsonb, status public.subscription_status, ends_at timestamptz,
  renews boolean, balance_cents bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  page_size constant integer := 50;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_group is null then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;

  return query
  select
    g.craftsman_id, p.full_name, p.phone, c.name_ar, c.name_en,
    coalesce((
      select jsonb_agg(jsonb_build_object('name_ar', t.name_ar, 'name_en', t.name_en) order by t.position, t.id)
      from public.craftsman_trades as ct join public.trades as t on t.id = ct.trade_id where ct.craftsman_id = g.craftsman_id
    ), '[]'::jsonb),
    case when g.main = 'stopped' then 'expired'::public.subscription_status else s.status end,
    s.ends_at, s.renews, g.balance_cents
  from private.subscription_groups() as g
  join public.craftsman_subscriptions as s on s.craftsman_id = g.craftsman_id
  join public.profiles as p on p.id = g.craftsman_id
  join public.craftsmen as m on m.profile_id = g.craftsman_id
  join public.centers as c on c.id = m.center_id
  where case when p_group = 'follow' then g.needs_follow else g.main = p_group end
  order by case when p_group = 'stopped' then -extract(epoch from s.ends_at) else extract(epoch from s.ends_at) end, g.craftsman_id
  limit page_size offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

comment on function public.list_subscriptions(public.subscription_group, integer) is
  'the subscriptions of active craftsmen for an admin, 50 at a time, the next to end first. follow is over the others: who is in it is in one of them too.';

create function public.subscription_counts()
returns table (follow integer, running integer, free integer, stopped integer, unpriced integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return query
  select
    count(*) filter (where g.needs_follow)::integer, count(*) filter (where g.main = 'running')::integer,
    count(*) filter (where g.main = 'free')::integer, count(*) filter (where g.main = 'stopped')::integer,
    count(*) filter (where g.is_unpriced)::integer
  from private.subscription_groups() as g;
end;
$$;

comment on function public.subscription_counts() is 'how many there are in each group. unpriced: a free period is over or ends within three days, and there is no price.';

create function public.set_craftsman_terms(p_profile_id uuid, p_center_id bigint, p_trade_ids bigint[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen constant bigint[] := array(select distinct t.id from unnest(p_trade_ids) as t (id));
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  perform 1
  from public.profiles as p
  join public.craftsmen as c on c.profile_id = p.id
  where p.id = p_profile_id and p.role = 'craftsman' and p.status in ('active', 'suspended') and p.deleted_at is null
  for update of p;
  if not found then
    raise exception 'partner_not_found' using errcode = 'P0001';
  end if;

  -- a hidden center is fine: an admin prepares it before it opens.
  if not exists (select 1 from public.centers as c where c.id = p_center_id) then
    raise exception 'center_not_available' using errcode = 'P0001';
  end if;
  -- a trade that was hidden after they took it does not stop the admin from saving the rest.
  if cardinality(chosen) = 0 or cardinality(chosen) <> (
    select count(*) from public.trades as t
    where t.id = any (chosen)
      and (t.is_active or exists (select 1 from public.craftsman_trades as ct where ct.craftsman_id = p_profile_id and ct.trade_id = t.id))
  ) then
    raise exception 'trades_missing' using errcode = 'P0001';
  end if;

  update public.craftsmen as c set center_id = p_center_id where c.profile_id = p_profile_id;
  delete from public.craftsman_trades as ct where ct.craftsman_id = p_profile_id and ct.trade_id <> all (chosen);
  insert into public.craftsman_trades (craftsman_id, trade_id) select p_profile_id, t.id from unnest(chosen) as t (id)
  on conflict do nothing;
end;
$$;

comment on function public.set_craftsman_terms(uuid, bigint, bigint[]) is
  'an admin sets the center and the trades of a craftsman. a request that they already have goes on. the subscription is extend_subscription.';

-- the terms of stores and drivers. those of a craftsman are above.

create or replace function public.set_partner_terms(
  p_profile_id uuid,
  p_center_id bigint,
  p_zone_id bigint default null,
  p_commission_bps integer default null,
  p_free_until timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  partner public.profiles;
  store public.stores;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select p.* into partner
  from public.profiles as p
  where p.id = p_profile_id
    and p.role in ('merchant', 'driver')
    and p.status in ('active', 'suspended')
    and p.deleted_at is null
  for update;
  if not found then
    raise exception 'partner_not_found' using errcode = 'P0001';
  end if;

  -- a hidden center is fine: an admin prepares it before it opens.
  if not exists (select 1 from public.centers as c where c.id = p_center_id) then
    raise exception 'center_not_available' using errcode = 'P0001';
  end if;

  if partner.role = 'merchant' then
    select s.* into store from public.stores as s where s.merchant_id = partner.id for update;
    if not found then
      raise exception 'partner_not_found' using errcode = 'P0001';
    end if;

    -- a zone that closed after the store moved in does not stop the admin from saving the rest.
    if not exists (
      select 1 from public.zones as z
      where z.id = p_zone_id and z.center_id = p_center_id and (z.is_active or z.id = store.zone_id)
    ) then
      raise exception 'zone_not_available' using errcode = 'P0001';
    end if;

    if p_center_id <> store.center_id and not exists (
      select 1 from public.center_sections as cs where cs.center_id = p_center_id and cs.section_id = store.section_id
    ) then
      raise exception 'section_not_available' using errcode = 'P0001';
    end if;

    if p_commission_bps not between 0 and 10000 then
      raise exception 'commission_invalid' using errcode = 'P0001';
    end if;

    update public.stores as s set center_id = p_center_id, zone_id = p_zone_id where s.id = store.id;

    if p_commission_bps is null then
      delete from public.store_terms as t where t.store_id = store.id;
    else
      insert into public.store_terms (store_id, commission_bps)
      values (store.id, p_commission_bps)
      on conflict (store_id) do update set commission_bps = excluded.commission_bps;
    end if;
  else
    update public.drivers as d
    set center_id = p_center_id, free_until = p_free_until
    where d.profile_id = partner.id;
    if not found then
      raise exception 'partner_not_found' using errcode = 'P0001';
    end if;
  end if;
end;
$$;

comment on function public.set_partner_terms(uuid, bigint, bigint, integer, timestamptz) is
  'an admin sets all the terms of a store or a driver at once: the center, and the zone and commission of a store (null is the default one) or the end of the free period.';

create or replace function public.set_account_status(p_profile_id uuid, p_status public.account_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account public.profiles;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select p.* into account from public.profiles as p where p.id = p_profile_id and p.deleted_at is null for update;
  if not found then
    raise exception 'partner_not_found' using errcode = 'P0001';
  end if;

  -- a partner who waits for an answer is reviewed instead: this must not become a way around the review.
  if p_status is null
    or p_status not in ('active', 'suspended')
    or account.status not in ('active', 'suspended')
    or account.role = 'admin'
  then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  if account.status = p_status then
    return;
  end if;

  update public.profiles as p set status = p_status where p.id = account.id;

  -- so that nobody who comes back receives work before they say that they are there.
  if p_status = 'suspended' then
    update public.drivers as d set is_available = false where d.profile_id = account.id;
    update public.craftsmen as c set is_available = false where c.profile_id = account.id;
  elsif account.role = 'craftsman' then
    -- nothing was taken while they could not work.
    perform private.renew_subscription(account.id);
  end if;
end;
$$;

-- privileges

grant execute on function public.set_subscription_renewal(boolean, integer) to authenticated;
grant execute on function public.extend_subscription(uuid, timestamptz) to authenticated;
grant execute on function public.list_subscriptions(public.subscription_group, integer) to authenticated;
grant execute on function public.subscription_counts() to authenticated;
grant execute on function public.set_craftsman_terms(uuid, bigint, bigint[]) to authenticated;

-- two minutes after the statements of the stores, for the same reasons.
select cron.schedule('renew-subscriptions', '7 0,21,22 * * *', 'select private.renew_subscriptions()');
