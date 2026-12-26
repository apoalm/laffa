-- WARNING: for laffa-dev and CI only. never run it on laffa-prod.
-- the cli runs a seed file once for each project. after a change it only notes the new hash, so a later change of
-- this function needs a file with a new name in supabase/config.jsonc.

-- a statement comes when its month is over. this moves what a store delivered a month back, and issues what is missing.
-- `pnpm order:test month` calls it. it is here and not in a migration, so it never exists on laffa-prod.

create or replace function public.close_test_month(p_merchant_phone text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  tested uuid;
begin
  select s.id into tested
  from public.stores as s join public.profiles as p on p.id = s.merchant_id
  where p.phone = p_merchant_phone;
  if not found then
    raise exception 'store_not_found' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.commission_statements as c
    where c.store_id = tested and c.month = (private.cairo_month(now()) - interval '1 month')::date
  ) then
    raise exception 'month_is_closed' using errcode = 'P0001';
  end if;

  -- by the clock of cairo: half past midnight on the first is still the day before in utc.
  update public.orders as o
  set delivered_at = (o.delivered_at at time zone 'Africa/Cairo' - interval '1 month') at time zone 'Africa/Cairo'
  where o.store_id = tested
    and o.delivered_at >= private.cairo_month(now())::timestamp at time zone 'Africa/Cairo';
  return private.issue_statements();
end;
$$;

revoke execute on function public.close_test_month(text) from public, anon, authenticated;
grant execute on function public.close_test_month(text) to service_role;
