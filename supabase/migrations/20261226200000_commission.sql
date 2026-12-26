-- the monthly commission of a store: a statement for each month that is over, and its amount out of the wallet of the merchant.

create function private.cairo_month(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select date_trunc('month', p_at at time zone 'Africa/Cairo')::date;
$$;

comment on function private.cairo_month(timestamptz) is 'the first day of the month in cairo.';

-- only what was delivered is sold.
create index orders_store_id_delivered_at_idx on public.orders (store_id, delivered_at) where delivered_at is not null;

create function private.issue_statements(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  issued integer;
begin
  with sold as (
    select o.store_id, private.cairo_month(o.delivered_at) as month, count(*)::integer as orders_count, sum(o.items_total_cents)::bigint as cents
    from public.orders as o
    where o.status = 'delivered'
      and o.delivered_at < private.cairo_month(p_now)::timestamp at time zone 'Africa/Cairo'
    group by o.store_id, private.cairo_month(o.delivered_at)
  ),
  -- two jobs at the same time write a month once: the second one finds the row of the first.
  statements as (
    insert into public.commission_statements (store_id, month, orders_count, sales_cents, commission_bps, commission_cents)
    select sold.store_id, sold.month, sold.orders_count, sold.cents, rate.bps, round(sold.cents::numeric * rate.bps / 10000)
    from sold
    cross join lateral (
      select coalesce(
        (select t.commission_bps from public.store_terms as t where t.store_id = sold.store_id),
        (select s.default_commission_bps from public.platform_settings as s)
      ) as bps
    ) as rate
    on conflict (store_id, month) do nothing
    returning id, store_id, commission_cents
  ),
  entries as (
    insert into public.wallet_entries (profile_id, type, amount_cents, statement_id)
    select s.merchant_id, 'commission', -statements.commission_cents, statements.id
    from statements
    join public.stores as s on s.id = statements.store_id
    where statements.commission_cents > 0
  )
  select count(*)::integer into issued from statements;
  return issued;
end;
$$;

comment on function private.issue_statements(timestamptz) is
  'the daily job. it writes what is missing for every month that is over, so a day on which it did not run costs nothing, and running twice changes nothing. the rate is the one of the day it is issued.';

create function public.my_sales()
returns table (orders_count integer, sales_cents bigint, commission_bps integer, commission_cents bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  my_store constant uuid := private.my_store_id();
begin
  if my_store is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  return query
  select sold.orders, sold.cents, rate.bps, round(sold.cents::numeric * rate.bps / 10000)::bigint
  from (
    select count(*)::integer as orders, coalesce(sum(o.items_total_cents), 0)::bigint as cents
    from public.orders as o
    where o.store_id = my_store
      and o.status = 'delivered'
      and o.delivered_at >= private.cairo_month(now())::timestamp at time zone 'Africa/Cairo'
  ) as sold
  cross join (
    select coalesce(
      (select t.commission_bps from public.store_terms as t where t.store_id = my_store),
      (select s.default_commission_bps from public.platform_settings as s)
    ) as bps
  ) as rate;
end;
$$;

comment on function public.my_sales() is 'what the store of the caller sold this month in cairo, and what it would cost if the month ended now.';

create function public.commission_month(p_month date)
returns table (
  store_id uuid, merchant_id uuid, name text, orders_count integer, sales_cents bigint, commission_bps integer, commission_cents bigint, balance_cents bigint
)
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
    s.id, s.merchant_id, s.name, c.orders_count, c.sales_cents, c.commission_bps, c.commission_cents, private.wallet_balance(s.merchant_id)
  from public.commission_statements as c
  join public.stores as s on s.id = c.store_id
  where c.month = date_trunc('month', p_month)::date
  order by c.commission_cents desc, s.name, s.id;
end;
$$;

comment on function public.commission_month(date) is
  'the statements of every store for a month, for an admin, and what the wallet of each merchant has now.';

grant execute on function public.my_sales() to authenticated;
grant execute on function public.commission_month(date) to authenticated;

-- five minutes after midnight in cairo: 21:05 in summer and 22:05 in winter. until then the last month is on no page.
-- the third one is for a night on which it did not run. it has something to do only when a month has ended.
select cron.schedule('issue-statements', '5 0,21,22 * * *', 'select private.issue_statements()');
