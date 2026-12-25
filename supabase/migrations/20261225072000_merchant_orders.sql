-- a merchant answers an order, and confirms that a failed one came back.
-- each function finds the order inside the store of the caller, so an order of another store does not exist for it.

create function public.accept_order(p_order_id uuid, p_prep_minutes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_store constant uuid := private.my_store_id();
  target public.orders;
begin
  if my_store is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- the lock makes a customer who cancels, or a second device of the store, wait for this one.
  select o.* into target from public.orders as o where o.id = p_order_id and o.store_id = my_store for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  if p_prep_minutes is null or p_prep_minutes not between 5 and 180 then
    raise exception 'prep_time_invalid' using errcode = 'P0001';
  end if;

  -- the first answer got lost on the way back, and the merchant pressed again. a driver may have come in between.
  if target.status in ('accepted', 'driver_assigned', 'picked_up') and target.prep_minutes = p_prep_minutes then
    return;
  end if;

  if target.status <> 'pending' then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;

  update public.orders as o
  set status = 'accepted', prep_minutes = p_prep_minutes, accepted_at = now()
  where o.id = target.id;
end;
$$;

comment on function public.accept_order(uuid, integer) is
  'a merchant accepts a new order and says how long it takes to prepare. drivers see it from then on.';

create function public.reject_order(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_store constant uuid := private.my_store_id();
  clean_reason constant text := private.trim_whitespace(p_reason);
  target public.orders;
begin
  if my_store is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select o.* into target from public.orders as o where o.id = p_order_id and o.store_id = my_store for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  if clean_reason is null or char_length(clean_reason) not between 3 and 300 then
    raise exception 'reason_invalid' using errcode = 'P0001';
  end if;

  if target.status = 'rejected' and target.status_reason = clean_reason then
    return;
  end if;

  if target.status <> 'pending' then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;

  update public.orders as o set status = 'rejected', status_reason = clean_reason where o.id = target.id;
end;
$$;

comment on function public.reject_order(uuid, text) is
  'a merchant rejects a new order. the customer reads the reason. giving back the coupon and the wallet comes with the settlements.';

create function public.confirm_return(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_store constant uuid := private.my_store_id();
  target public.orders;
begin
  if my_store is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select o.* into target from public.orders as o where o.id = p_order_id and o.store_id = my_store for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  if target.returned_at is not null then
    return;
  end if;

  if target.status <> 'failed' or not target.is_returnable then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;

  update public.orders as o set returned_at = now() where o.id = target.id;
end;
$$;

comment on function public.confirm_return(uuid) is
  'after a failed delivery, the store has the items back and repaid the driver. it cannot be undone.';

grant execute on function public.accept_order(uuid, integer) to authenticated;
grant execute on function public.reject_order(uuid, text) to authenticated;
grant execute on function public.confirm_return(uuid) to authenticated;

-- realtime sends a change of an order to those who may read the order. nothing else is sent: the parts that
-- some party must not see are in tables of their own.
alter publication supabase_realtime add table public.orders;
