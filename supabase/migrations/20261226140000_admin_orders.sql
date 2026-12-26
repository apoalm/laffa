-- an admin steps in when an order is stuck: gives it to a driver, takes it back, or calls it off.
-- closing one that is on its way is mark_delivered and mark_failed, which let an admin in.

create function public.assign_order(p_order_id uuid, p_driver_id uuid, p_from_driver_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  driver public.profiles;
  target public.orders;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- the driver before the order, as in claim_order. a suspension waits for this one, or this one for it.
  select p.* into driver from public.profiles as p where p.id = p_driver_id for no key update;
  select o.* into target from public.orders as o where o.id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  if target.status = 'driver_assigned' and target.driver_id = p_driver_id then
    return;
  end if;
  -- a driver may have taken it while the admin was still calling another one.
  if target.status not in ('accepted', 'driver_assigned') or target.driver_id is distinct from p_from_driver_id then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;

  -- the admin has called them, so neither the switch nor the limit nor the wallet counts here.
  if driver.id is null
    or driver.role <> 'driver'
    or driver.status <> 'active'
    or driver.deleted_at is not null
    or not exists (select 1 from public.drivers as d where d.profile_id = driver.id and d.center_id = target.center_id)
  then
    raise exception 'driver_not_available' using errcode = 'P0001';
  end if;

  -- two steps, so that the history has both drivers.
  if target.status = 'driver_assigned' then
    update public.orders as o
    set status = 'accepted', driver_id = null, driver_name = null, driver_phone = null
    where o.id = target.id;
  end if;
  update public.orders as o
  set status = 'driver_assigned', driver_id = driver.id, driver_name = driver.full_name, driver_phone = driver.phone
  where o.id = target.id;
end;
$$;

comment on function public.assign_order(uuid, uuid, uuid) is
  'an admin gives an accepted order to a driver of its center. p_from_driver_id is who has it as far as the admin knows, null for nobody: if that is not so any more, nothing changes.';

create function public.release_order(p_order_id uuid, p_from_driver_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.orders;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- a driver who pays the store at this moment waits for this one, or this one for the driver.
  select o.* into target from public.orders as o where o.id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  if target.status = 'accepted' then
    return;
  end if;
  if target.status <> 'driver_assigned' or target.driver_id is distinct from p_from_driver_id then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;

  update public.orders as o
  set status = 'accepted', driver_id = null, driver_name = null, driver_phone = null
  where o.id = target.id;
end;
$$;

comment on function public.release_order(uuid, uuid) is
  'an admin takes an order from the driver they know of, before the store is paid. every available driver is offered it again.';

create function public.admin_cancel_order(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_reason constant text := private.trim_whitespace(p_reason);
  target public.orders;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select o.* into target from public.orders as o where o.id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  if clean_reason is null or char_length(clean_reason) not between 3 and 300 then
    raise exception 'reason_invalid' using errcode = 'P0001';
  end if;

  if target.status = 'cancelled' and target.status_reason = clean_reason then
    return;
  end if;
  -- after that the driver has paid the store.
  if target.status not in ('pending', 'accepted', 'driver_assigned') then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;

  update public.orders as o set status = 'cancelled', status_reason = clean_reason where o.id = target.id;
end;
$$;

comment on function public.admin_cancel_order(uuid, text) is
  'an admin calls an order off before the store is paid. the store reads the reason. giving back the coupon and the wallet comes with the settlements.';

grant execute on function public.assign_order(uuid, uuid, uuid) to authenticated;
grant execute on function public.release_order(uuid, uuid) to authenticated;
grant execute on function public.admin_cancel_order(uuid, text) to authenticated;
