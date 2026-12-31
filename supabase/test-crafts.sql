-- WARNING: for laffa-dev and CI only. never run it on laffa-prod.
-- the cli runs a seed file once for each project. after a change it only notes the new hash, so a later change of
-- this function needs a file with a new name in supabase/config.jsonc.

-- a subscription ends once a month. this moves the end to a day that is near, and does what the daily job would do then.
-- `pnpm order:test subscription` calls it. it is here and not in a migration, so it never exists on laffa-prod.

create or replace function public.end_test_subscription(p_craftsman_phone text, p_days integer)
returns public.subscription_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  tested uuid;
begin
  if p_days is null or p_days not between 0 and 365 then
    raise exception 'days_invalid' using errcode = 'P0001';
  end if;
  -- the wallet comes first, as in renew_subscription.
  select p.id into tested
  from public.profiles as p
  where p.phone = p_craftsman_phone and exists (select 1 from public.craftsman_subscriptions as s where s.craftsman_id = p.id)
  for update;
  if not found then
    raise exception 'craftsman_not_found' using errcode = 'P0001';
  end if;
  -- a month begins on the day on which it is paid, so nobody pays for two on one day.
  if p_days = 0 and exists (
    select 1 from public.wallet_entries as e
    where e.profile_id = tested and e.type = 'subscription' and e.period_starts_on = private.cairo_day(now())
  ) then
    raise exception 'month_is_paid' using errcode = 'P0001';
  end if;

  -- what was paid before stays as it is, so the periods that an admin sees may overlap after this.
  update public.craftsman_subscriptions as s
  set
    ends_at = private.cairo_midnight(private.cairo_day(now()) + p_days),
    status = case
      when s.status <> 'expired' or p_days = 0 then s.status
      when exists (select 1 from public.subscription_periods as p where p.craftsman_id = tested and p.kind = 'paid') then 'active'
      else 'trial'
    end::public.subscription_status
  where s.craftsman_id = tested;
  return private.renew_subscription(tested);
end;
$$;

revoke execute on function public.end_test_subscription(text, integer) from public, anon, authenticated;
grant execute on function public.end_test_subscription(text, integer) to service_role;
