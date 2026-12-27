-- a driver reports a store that did not repay them, and an admin answers complaints and settles them.

create function public.report_unpaid_return(p_order_id uuid, p_description text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_description constant text := private.trim_whitespace(p_description);
  target public.orders;
  new_id uuid;
begin
  if not (select private.has_role('driver')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- a second press, and the store that confirms the return, wait here.
  select o.* into target from public.orders as o where o.id = p_order_id and o.driver_id = (select auth.uid()) for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;
  if target.status <> 'failed' or not target.is_returnable or target.returned_at is not null then
    raise exception 'order_changed' using errcode = 'P0001';
  end if;
  if clean_description is null or char_length(clean_description) not between 3 and 1000 then
    raise exception 'description_invalid' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.complaints as c
    where c.order_id = target.id and c.reporter_id = target.driver_id and c.status = 'open'
  ) then
    raise exception 'complaint_exists' using errcode = 'P0001';
  end if;

  insert into public.complaints (reporter_id, order_id, kind, description)
  values (target.driver_id, target.id, 'refund_refused', clean_description)
  returning id into new_id;
  return new_id;
end;
$$;

comment on function public.report_unpaid_return(uuid, text) is
  'a driver says that the store took the items back and did not repay them. one at a time for an order, until the store or an admin closes it.';

create function public.resolve_complaint(
  p_complaint_id uuid,
  p_accept boolean,
  p_answer text,
  p_refund_cents integer default 0,
  p_charge_store boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_answer constant text := private.trim_whitespace(p_answer);
  -- there is nothing to take from the store without an amount.
  takes_from_store constant boolean := coalesce(p_charge_store, false) and p_refund_cents > 0;
  target public.complaints;
  about public.orders;
  owner_id uuid;
  paid_cents bigint;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- the order comes first, like everywhere else. two answers about the same one would both see what is left to refund.
  select o.* into about
  from public.orders as o
  where o.id = (select c.order_id from public.complaints as c where c.id = p_complaint_id)
  for update;
  select c.* into target from public.complaints as c where c.id = p_complaint_id for update;
  if not found then
    raise exception 'complaint_not_found' using errcode = 'P0001';
  end if;
  if p_accept is null then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;

  if target.status <> 'open' then
    -- the answer to the first press got lost on the way back.
    if target.status = (case when p_accept then 'resolved' else 'rejected' end)::public.complaint_status
      and target.resolution = clean_answer
      and p_refund_cents = (
        select coalesce(sum(e.amount_cents), 0) from public.wallet_entries as e where e.complaint_id = target.id and e.amount_cents > 0
      )
      and takes_from_store = exists (
        select 1 from public.wallet_entries as e where e.complaint_id = target.id and e.type = 'store_refund'
      )
    then
      return;
    end if;
    raise exception 'complaint_changed' using errcode = 'P0001';
  end if;

  if clean_answer is null or char_length(clean_answer) not between 3 and 1000 then
    raise exception 'answer_invalid' using errcode = 'P0001';
  end if;
  if p_refund_cents is null or p_refund_cents < 0 or (p_refund_cents > 0 and not p_accept) then
    raise exception 'amount_invalid' using errcode = 'P0001';
  end if;

  if p_refund_cents > 0 then
    if target.kind = 'refund_refused' then
      if p_refund_cents is distinct from about.items_total_cents then
        raise exception 'amount_invalid' using errcode = 'P0001';
      end if;
      if about.returned_at is not null then
        raise exception 'order_changed' using errcode = 'P0001';
      end if;
      insert into public.wallet_entries (profile_id, type, amount_cents, order_id, complaint_id, created_by)
      values (target.reporter_id, 'failed_order_compensation', p_refund_cents, about.id, target.id, (select auth.uid()));
      -- nobody owes the driver anything any more, so the order leaves their list.
      update public.orders as o set returned_at = now() where o.id = about.id;
    else
      select p.cash_due_cents + p.wallet_cents - coalesce((
        select sum(e.amount_cents) from public.wallet_entries as e where e.order_id = p.order_id and e.type = 'refund'
      ), 0)
      into paid_cents
      from public.order_payments as p
      where p.order_id = about.id;
      -- nobody paid through laffa for the work of a craftsman.
      if p_refund_cents > coalesce(paid_cents, 0) then
        raise exception 'refund_too_big' using errcode = 'P0001';
      end if;
      insert into public.wallet_entries (profile_id, type, amount_cents, order_id, complaint_id, created_by)
      values (target.reporter_id, 'refund', p_refund_cents, about.id, target.id, (select auth.uid()));
    end if;

    if takes_from_store then
      select s.merchant_id into owner_id from public.stores as s where s.id = about.store_id;
      -- an admin who sends the store its balance at the same time waits, or is seen here.
      perform 1 from public.profiles as p where p.id = owner_id for update;
      insert into public.wallet_entries (profile_id, type, amount_cents, order_id, complaint_id, created_by)
      values (owner_id, 'store_refund', -p_refund_cents, about.id, target.id, (select auth.uid()));
    end if;
  end if;

  update public.complaints as c
  set
    status = (case when p_accept then 'resolved' else 'rejected' end)::public.complaint_status,
    resolution = clean_answer,
    resolved_by = (select auth.uid()),
    resolved_at = now()
  where c.id = target.id;
end;
$$;

comment on function public.resolve_complaint(uuid, boolean, text, integer, boolean) is
  'an admin answers a complaint, once. a customer may get back up to what they paid for the order, all complaints about it together. a driver whom the store did not repay gets the price of the items or nothing, and the order closes. the store may have to pay it, also below zero, and its commission stays.';

grant execute on function public.report_unpaid_return(uuid, text) to authenticated;
grant execute on function public.resolve_complaint(uuid, boolean, text, integer, boolean) to authenticated;
