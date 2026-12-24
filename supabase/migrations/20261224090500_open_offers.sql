-- what drivers and craftsmen see before they accept: copies without the name, phone or address of the customer.
-- triggers keep a copy only while the order or request waits for somebody, so no function can forget to remove it.

create table public.order_offers (
  order_id uuid primary key references public.orders (id) on delete cascade,
  center_id bigint not null references public.centers (id),
  store_name text not null,
  store_name_en text,
  store_zone_ar text not null,
  store_zone_en text not null,
  zone_ar text not null,
  zone_en text not null,
  pay_store_cents integer not null,
  collect_cents integer not null,
  earn_cents integer not null,
  prep_minutes smallint not null,
  created_at timestamptz not null default now()
);

create index order_offers_center_id_created_at_idx on public.order_offers (center_id, created_at);

comment on table public.order_offers is
  'every driver of the center reads it. never add anything that identifies the customer.';
comment on column public.order_offers.earn_cents is 'the delivery fee. all of it is for the driver.';

create table public.service_request_offers (
  request_id uuid primary key references public.service_requests (id) on delete cascade,
  center_id bigint not null references public.centers (id),
  trade_id bigint not null references public.trades (id),
  zone_ar text not null,
  zone_en text not null,
  description text not null,
  timing public.service_timing not null,
  scheduled_on date,
  scheduled_period public.day_period,
  created_at timestamptz not null default now()
);

create index service_request_offers_center_id_trade_id_idx on public.service_request_offers (center_id, trade_id);
create index service_request_offers_trade_id_idx on public.service_request_offers (trade_id);

comment on table public.service_request_offers is
  'every craftsman of the trade in the center reads it. never add anything that identifies the customer.';

alter table public.order_offers enable row level security;
alter table public.service_request_offers enable row level security;

-- triggers

create function private.sync_order_offer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'accepted' and old.status <> 'accepted' then
    insert into public.order_offers (
      order_id, center_id, store_name, store_name_en, store_zone_ar, store_zone_en, zone_ar, zone_en,
      pay_store_cents, collect_cents, earn_cents, prep_minutes
    )
    values (
      new.id, new.center_id, new.store_name, new.store_name_en,
      (select z.name_ar from public.stores as s join public.zones as z on z.id = s.zone_id where s.id = new.store_id),
      (select z.name_en from public.stores as s join public.zones as z on z.id = s.zone_id where s.id = new.store_id),
      new.zone_name_ar, new.zone_name_en, new.items_total_cents,
      (select p.cash_due_cents from public.order_payments as p where p.order_id = new.id),
      new.delivery_fee_cents, new.prep_minutes
    );
  elsif new.status <> 'accepted' and old.status = 'accepted' then
    delete from public.order_offers as o where o.order_id = new.id;
  end if;
  return null;
end;
$$;

create function private.sync_service_offer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pending' then
    insert into public.service_request_offers (
      request_id, center_id, trade_id, zone_ar, zone_en, description, timing, scheduled_on, scheduled_period
    )
    values (
      new.id, new.center_id, new.trade_id, new.zone_name_ar, new.zone_name_en, new.description,
      new.timing, new.scheduled_on, new.scheduled_period
    )
    on conflict (request_id) do nothing;
  else
    delete from public.service_request_offers as o where o.request_id = new.id;
  end if;
  return null;
end;
$$;

create trigger sync_offer after update of status on public.orders
for each row execute function private.sync_order_offer();
create trigger sync_offer after insert or update of status on public.service_requests
for each row execute function private.sync_service_offer();

-- who may receive work

create function private.driver_offer_center()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select d.center_id
  from public.drivers as d
  join public.centers as c on c.id = d.center_id
  where d.profile_id = (select auth.uid())
    and (select private.has_role('driver'))
    and d.is_available
    and (
      select count(*) from public.orders as o
      where o.driver_id = d.profile_id and o.status in ('driver_assigned', 'picked_up')
    ) < c.max_open_orders_per_driver
    and (
      d.free_until > now()
      or private.wallet_balance(d.profile_id) >= (select s.driver_fee_cents from public.platform_settings as s)
    );
$$;

comment on function private.driver_offer_center() is
  'the center whose orders the caller may take now, or null: an active and available driver with room for one more order and the fee in the wallet. it only decides what is shown. claim_order must check again while it holds the row of the driver.';

create function private.craftsman_offer_center()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select c.center_id
  from public.craftsmen as c
  join public.craftsman_subscriptions as s on s.craftsman_id = c.profile_id
  where c.profile_id = (select auth.uid())
    and (select private.has_role('craftsman'))
    and c.is_available
    and s.status in ('trial', 'active')
    and s.ends_at > now();
$$;

comment on function private.craftsman_offer_center() is
  'the center whose requests the caller may take now, or null: an active and available craftsman with a running subscription.';

create function private.craftsman_is_free_now()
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
    where c.profile_id = (select auth.uid())
      and (
        select count(*) from public.service_requests as r
        where r.craftsman_id = c.profile_id and r.timing = 'now' and r.status in ('accepted', 'quoted', 'approved')
      ) < ct.max_open_now_jobs
  );
$$;

comment on function private.craftsman_is_free_now() is 'true while the caller has room for one more request that is for now.';

-- privileges

grant execute on function private.driver_offer_center() to authenticated;
grant execute on function private.craftsman_offer_center() to authenticated;
grant execute on function private.craftsman_is_free_now() to authenticated;
grant select on public.order_offers, public.service_request_offers to authenticated;

-- policies. each function is called once for a query, not for every row.

create policy "drivers read the offers they may take, admin all"
on public.order_offers for select
to authenticated
using (center_id = (select private.driver_offer_center()) or (select private.has_role('admin')));

create policy "craftsmen read the requests they may take, admin all"
on public.service_request_offers for select
to authenticated
using (
  (
    center_id = (select private.craftsman_offer_center())
    and trade_id in (select t.trade_id from public.craftsman_trades as t where t.craftsman_id = (select auth.uid()))
    and (timing = 'scheduled' or (select private.craftsman_is_free_now()))
  )
  or (select private.has_role('admin'))
);

-- the subquery follows the policy of service_request_offers.
create policy "craftsmen read the photos of the requests they may take"
on public.service_request_photos for select
to authenticated
using (exists (select 1 from public.service_request_offers as o where o.request_id = service_request_photos.request_id));
