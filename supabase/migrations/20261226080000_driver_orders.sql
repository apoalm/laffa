-- a driver takes an order, brings it, or says why the customer did not get it.

-- whether a driver may take one more order now. what is shown and what is accepted both ask here.

create type public.driver_state as enum ('ready', 'off', 'full', 'low_balance');

create function private.driver_state(p_driver_id uuid)
returns public.driver_state
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not d.is_available then 'off'
    when (
      select count(*) from public.orders as o
      where o.driver_id = d.profile_id and o.status in ('driver_assigned', 'picked_up')
    ) >= c.max_open_orders_per_driver then 'full'
    when d.free_until > now()
      or private.wallet_balance(d.profile_id) >= (select s.driver_fee_cents from public.platform_settings as s) then 'ready'
    else 'low_balance'
  end::public.driver_state
  from public.drivers as d
  join public.centers as c on c.id = d.center_id
  where d.profile_id = p_driver_id;
$$;

comment on function private.driver_state(uuid) is
  'null for somebody who is no driver. it does not look at the status of the account: whoever calls it does.';

create or replace function private.driver_offer_center()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select d.center_id
  from public.drivers as d
  where d.profile_id = (select auth.uid())
    and (select private.has_role('driver'))
    and private.driver_state(d.profile_id) = 'ready';
$$;

create function public.my_driving()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  answer jsonb;
begin
  if not (select private.has_role('driver')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select jsonb_build_object(
    'state', private.driver_state(d.profile_id),
    'open_orders', (
      select count(*) from public.orders as o
      where o.driver_id = d.profile_id and o.status in ('driver_assigned', 'picked_up')
    ),
    'max_open_orders', c.max_open_orders_per_driver,
    'fee_cents', (select s.driver_fee_cents from public.platform_settings as s),
    'free_until', d.free_until,
    'center', jsonb_build_object('id', c.id, 'name_ar', c.name_ar, 'name_en', c.name_en)
  ) into answer
  from public.drivers as d
  join public.centers as c on c.id = d.center_id
  where d.profile_id = (select auth.uid());
  if not found then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return answer;
end;
$$;

comment on function public.my_driving() is
  'whether the caller receives orders now, and the numbers that decide it. without it a driver would see an empty list and no reason.';

-- when the items are ready, for drivers who look later or get an order that was given back.

alter table public.order_offers add column ready_at timestamptz;
update public.order_offers as f
set ready_at = coalesce(o.accepted_at, f.created_at) + make_interval(mins => f.prep_minutes)
from public.orders as o
where o.id = f.order_id;
alter table public.order_offers alter column ready_at set not null;

comment on column public.order_offers.ready_at is
  'counts from when the store accepted. created_at is when drivers were offered it, which is later after an admin took it back from a driver.';

create or replace function private.sync_order_offer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'accepted' and old.status <> 'accepted' then
    insert into public.order_offers (
      order_id, center_id, store_name, store_name_en, store_zone_ar, store_zone_en, zone_ar, zone_en,
      pay_store_cents, collect_cents, earn_cents, prep_minutes, ready_at
    )
    values (
      new.id, new.center_id, new.store_name, new.store_name_en,
      (select z.name_ar from public.stores as s join public.zones as z on z.id = s.zone_id where s.id = new.store_id),
      (select z.name_en from public.stores as s join public.zones as z on z.id = s.zone_id where s.id = new.store_id),
      new.zone_name_ar, new.zone_name_en, new.items_total_cents,
      (select p.cash_due_cents from public.order_payments as p where p.order_id = new.id),
      new.delivery_fee_cents, new.prep_minutes,
      coalesce(new.accepted_at, now()) + make_interval(mins => new.prep_minutes)
    );
  elsif new.status <> 'accepted' and old.status = 'accepted' then
    delete from public.order_offers as o where o.order_id = new.id;
  end if;
  return null;
end;
$$;

-- the phone of a driver is on the order only while somebody has to call it. customers and stores read the row.

create function private.forget_driver_phone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- a store that waits for its items may have to call the driver.
  if new.status in ('delivered', 'cancelled')
    or (new.status = 'failed' and (not new.is_returnable or new.returned_at is not null)) then
    new.driver_phone := null;
  end if;
  return new;
end;
$$;

create trigger forget_driver_phone before update of status, returned_at on public.orders
for each row execute function private.forget_driver_phone();

update public.orders as o
set driver_phone = null
where o.driver_phone is not null
  and (
    o.status in ('delivered', 'cancelled')
    or (o.status = 'failed' and (not o.is_returnable or o.returned_at is not null))
  );

-- the steps of a driver

create function public.claim_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  target public.orders;
  state public.driver_state;
begin
  if not (select private.has_role('driver')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- two presses, or two phones, wait for each other here, so nobody goes over the limit. always before the order.
  -- "no key" lets the history of another order name this driver in the meantime.
  select p.* into me from public.profiles as p where p.id = (select auth.uid()) for no key update;
  -- an admin may have suspended the account while this waited.
  if me.status <> 'active' or me.role <> 'driver' then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- the first of two drivers has the row, and the second reads what became of it.
  select o.* into target
  from public.orders as o
  where o.id = p_order_id
    and (o.driver_id = me.id or o.center_id = (select d.center_id from public.drivers as d where d.profile_id = me.id))
  for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  -- the answer to the first press got lost on the way back.
  if target.driver_id = me.id and target.status in ('driver_assigned', 'picked_up') then
    return;
  end if;
  if target.status <> 'accepted' then
    raise exception 'order_taken' using errcode = 'P0001';
  end if;

  state := private.driver_state(me.id);
  if state = 'off' then
    raise exception 'driver_off' using errcode = 'P0001';
  elsif state = 'full' then
    raise exception 'driver_full' using errcode = 'P0001';
  elsif state = 'low_balance' then
    raise exception 'driver_low_balance' using errcode = 'P0001';
  end if;

  update public.orders as o
  set status = 'driver_assigned', driver_id = me.id, driver_name = me.full_name, driver_phone = me.phone
  where o.id = target.id;
end;
$$;

comment on function public.claim_order(uuid) is
  'a driver takes an accepted order of their center. the first one gets it.';

create function public.mark_picked_up(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.orders;
begin
  if not (select private.has_role('driver')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- an admin who takes the order back waits for this one, or this one for the admin.
  select o.* into target from public.orders as o where o.id = p_order_id and o.driver_id = (select auth.uid()) for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  if target.status = 'picked_up' then
    return;
  end if;
  if target.status <> 'driver_assigned' then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;

  update public.orders as o set status = 'picked_up' where o.id = target.id;
end;
$$;

comment on function public.mark_picked_up(uuid) is
  'the driver paid the store and has the items. from here on the order cannot be cancelled or given to somebody else.';

-- an admin may close an order that its driver cannot, or it would stay open forever.
create function private.order_to_close(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_admin constant boolean := private.has_role('admin');
  target public.orders;
begin
  if not is_admin and not private.has_role('driver') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select o.* into target
  from public.orders as o
  where o.id = p_order_id and (is_admin or o.driver_id = (select auth.uid()))
  for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;
  return target;
end;
$$;

comment on function private.order_to_close(uuid) is 'locks an order for its driver or an admin, and refuses everybody else.';

create function public.mark_delivered(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.orders := private.order_to_close(p_order_id);
begin
  if target.status = 'delivered' then
    return;
  end if;
  if target.status <> 'picked_up' then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;

  update public.orders as o set status = 'delivered', delivered_at = now() where o.id = target.id;
end;
$$;

comment on function public.mark_delivered(uuid) is
  'the driver, or an admin for them, says that the customer has the items and paid. fees and rewards come with the settlements.';

create function public.mark_failed(p_order_id uuid, p_failure public.delivery_failure)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target constant public.orders := private.order_to_close(p_order_id);
begin
  if p_failure is null then
    raise exception 'failure_required' using errcode = 'P0001';
  end if;
  if target.status = 'failed' and target.failure = p_failure then
    return;
  end if;
  if target.status <> 'picked_up' then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;

  update public.orders as o set status = 'failed', failure = p_failure where o.id = target.id;

  -- the driver paid for items that nobody takes back. otherwise the store repays them.
  if not target.is_returnable and target.items_total_cents > 0 then
    insert into public.wallet_entries (profile_id, type, amount_cents, order_id)
    values (target.driver_id, 'failed_order_compensation', target.items_total_cents, target.id);
  end if;
end;
$$;

comment on function public.mark_failed(uuid, public.delivery_failure) is
  'the driver, or an admin for them, says why the customer did not take the items. it counts against the customer. giving back their wallet comes with the settlements.';

grant execute on function public.my_driving() to authenticated;
grant execute on function public.claim_order(uuid) to authenticated;
grant execute on function public.mark_picked_up(uuid) to authenticated;
grant execute on function public.mark_delivered(uuid) to authenticated;
grant execute on function public.mark_failed(uuid, public.delivery_failure) to authenticated;

-- drivers hear of an offer when it comes. a deletion reaches everybody who listens, with the id of the order only.
alter publication supabase_realtime add table public.order_offers;
