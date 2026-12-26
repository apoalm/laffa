-- an order settles itself when it ends. partners send money in, and an admin approves it, pays it out, or corrects a wallet.

create type public.payout_method as enum ('instapay', 'vodafone_cash', 'cash');

alter table public.wallet_entries
  add column payout_method public.payout_method,
  add column request_id uuid unique,
  drop constraint wallet_entries_sign_matches_type,
  drop constraint wallet_entries_has_its_source,
  add constraint wallet_entries_sign_matches_type check (
    case
      when type in (
        'topup', 'discount_compensation', 'failed_order_compensation', 'refund', 'gift',
        'order_reward', 'referral_reward', 'order_payment_return'
      ) then amount_cents > 0
      when type in ('order_fee', 'commission', 'subscription', 'order_payment', 'payout', 'store_refund') then amount_cents < 0
      else amount_cents <> 0
    end
  ),
  -- without its source, the unique indexes could not stop an entry from being written twice.
  add constraint wallet_entries_has_its_source check (
    case
      when type in (
        'order_fee', 'discount_compensation', 'failed_order_compensation', 'order_payment', 'order_payment_return'
      ) then order_id is not null
      when type = 'topup' then topup_id is not null
      when type = 'commission' then statement_id is not null
      when type in ('order_reward', 'referral_reward') then reward_grant_id is not null
      when type = 'subscription' then period_starts_on is not null
      when type = 'refund' then num_nonnulls(complaint_id, order_id, reason) > 0
      when type = 'gift' then reason is not null
      when type = 'adjustment' then reason is not null and created_by is not null
      when type = 'payout' then created_by is not null
      when type = 'store_refund' then order_id is not null and complaint_id is not null and created_by is not null
      else true
    end
  ),
  add constraint wallet_entries_payout_has_a_method check ((type = 'payout') = (payout_method is not null));

comment on column public.wallet_entries.request_id is
  'the name that the dashboard gave to an entry by hand. sending it again finds the entry in the place of writing another one.';

-- where partners send their money. for them and for admins: the address may show the name of its owner.

alter table public.platform_settings
  add column instapay_address text check (
    private.trim_whitespace(instapay_address) = instapay_address and char_length(instapay_address) between 3 and 80
  ),
  add column vodafone_cash_number text check (vodafone_cash_number ~ '^01[0125][0-9]{8}$');
grant update (instapay_address, vodafone_cash_number) on public.platform_settings to authenticated;

-- the end of an order

create function private.settle_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  payment public.order_payments;
  fee_cents integer;
begin
  select p.* into payment from public.order_payments as p where p.order_id = new.id;

  if new.status = 'delivered' then
    -- the driver paid the store in full, and got less than that and the delivery fee.
    if payment.gross_cents > payment.cash_due_cents then
      insert into public.wallet_entries (profile_id, type, amount_cents, order_id)
      values (new.driver_id, 'discount_compensation', payment.gross_cents - payment.cash_due_cents, new.id);
    end if;

    select s.driver_fee_cents into fee_cents from public.platform_settings as s;
    if fee_cents > 0 and not exists (
      select 1 from public.drivers as d where d.profile_id = new.driver_id and d.free_until > new.delivered_at
    ) then
      insert into public.wallet_entries (profile_id, type, amount_cents, order_id) values (new.driver_id, 'order_fee', -fee_cents, new.id);
    end if;

  elsif new.status in ('rejected', 'cancelled', 'failed') then
    if payment.wallet_cents > 0 then
      insert into public.wallet_entries (profile_id, type, amount_cents, order_id)
      values (new.customer_id, 'order_payment_return', payment.wallet_cents, new.id);
    end if;

    if new.status = 'failed' then
      -- the driver paid for items that nobody takes back. otherwise the store repays them. the coupon counts as used.
      if not new.is_returnable and new.items_total_cents > 0 then
        insert into public.wallet_entries (profile_id, type, amount_cents, order_id)
        values (new.driver_id, 'failed_order_compensation', new.items_total_cents, new.id);
      end if;
    else
      update public.coupon_redemptions as r set released_at = now() where r.order_id = new.id and r.released_at is null;
    end if;
  end if;

  return null;
end;
$$;

comment on function private.settle_order() is
  'the only place that writes what an order moves when it ends, whoever ends it. a unique index keeps each entry to one for an order.';

create trigger settle after update of status on public.orders
for each row when (new.status is distinct from old.status) execute function private.settle_order();

-- the trigger pays for lost items now.
create or replace function public.mark_failed(p_order_id uuid, p_failure public.delivery_failure)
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
end;
$$;

comment on function public.mark_failed(uuid, public.delivery_failure) is
  'the driver, or an admin for them, says why the customer did not take the items. it counts against the customer.';
comment on function public.mark_delivered(uuid) is
  'the driver, or an admin for them, says that the customer has the items and paid.';
comment on function public.cancel_order(uuid) is
  'a customer cancels an order that the store did not accept yet.';
comment on function public.reject_order(uuid, text) is
  'a merchant rejects a new order. the customer reads the reason.';
comment on function public.admin_cancel_order(uuid, text, public.order_status, uuid) is
  'an admin calls an order off before the store is paid, if it is still as they saw it. only the store reads the reason.';

-- a driver needs the fee of every order they have, and of the next one.

create or replace function private.driver_state(p_driver_id uuid)
returns public.driver_state
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not d.is_available then 'off'
    when mine.open_orders >= c.max_open_orders_per_driver then 'full'
    when d.free_until > now()
      or private.wallet_balance(d.profile_id)
        >= (select s.driver_fee_cents from public.platform_settings as s) * (mine.open_orders + 1) then 'ready'
    else 'low_balance'
  end::public.driver_state
  from public.drivers as d
  join public.centers as c on c.id = d.center_id
  cross join lateral (
    select count(*) as open_orders from public.orders as o
    where o.driver_id = d.profile_id and o.status in ('driver_assigned', 'picked_up')
  ) as mine
  where d.profile_id = p_driver_id;
$$;

-- money in

create function public.topup_accounts()
returns table (instapay text, vodafone_cash text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.has_role('driver') or private.has_role('merchant') or private.has_role('craftsman')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return query select s.instapay_address, s.vodafone_cash_number from public.platform_settings as s;
end;
$$;

comment on function public.topup_accounts() is 'where a partner sends money. null for an account that laffa does not have.';

create function public.request_topup(p_amount_cents integer, p_method public.topup_method, p_receipt_path text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_pending constant integer := 3;
  me public.profiles;
  request_id uuid;
begin
  -- two presses wait for each other here.
  select p.* into me from public.profiles as p where p.id = (select auth.uid()) for no key update;
  if me.role is null or me.role not in ('merchant', 'driver', 'craftsman') or me.status <> 'active' or me.deleted_at is not null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  if p_amount_cents is null or p_amount_cents not between 100 and 5000000 then
    raise exception 'amount_invalid' using errcode = 'P0001';
  end if;
  if p_method is null then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;
  if p_receipt_path is null then
    raise exception 'receipt_missing' using errcode = 'P0001';
  end if;

  -- the first answer got lost. the request stays as it was: an admin may be looking at its amount.
  select t.id into request_id from public.topup_requests as t where t.receipt_path = p_receipt_path and t.profile_id = me.id;
  if found then
    return request_id;
  end if;

  if (
    select count(*) from public.topup_requests as t where t.profile_id = me.id and t.status = 'pending'
  ) >= max_pending then
    raise exception 'too_many_topups' using errcode = 'P0001';
  end if;

  -- the trigger of the table takes an uploaded receipt of the caller only.
  insert into public.topup_requests (profile_id, amount_cents, method, receipt_path)
  values (me.id, p_amount_cents, p_method, p_receipt_path)
  returning id into request_id;
  return request_id;
end;
$$;

comment on function public.request_topup(integer, public.topup_method, text) is
  'a partner says that they sent money, with a photo of the transfer. nothing is in the wallet before an admin approves. the same receipt is one request.';

create function public.review_topup(p_topup_id uuid, p_approve boolean, p_reason text default null)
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
    insert into public.wallet_entries (profile_id, type, amount_cents, topup_id)
    values (target.profile_id, 'topup', target.amount_cents, target.id);
  end if;
end;
$$;

comment on function public.review_topup(uuid, boolean, text) is
  'an admin says whether the money of a partner arrived. approving puts it in the wallet, once. the partner reads why it was rejected.';

-- money out, and corrections

create function private.wallet_to_change(p_profile_id uuid)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner public.profiles;
begin
  if not private.has_role('admin') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- nobody spends the same money at the same time.
  select p.* into owner from public.profiles as p where p.id = p_profile_id for update;
  if not found or owner.role is null or owner.role = 'admin' or owner.full_name is null then
    raise exception 'wallet_not_found' using errcode = 'P0001';
  end if;
  return owner;
end;
$$;

create function private.is_written(p_request_id uuid, p_entry public.wallet_entries)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  written public.wallet_entries;
begin
  select e.* into written from public.wallet_entries as e where e.request_id = p_request_id;
  if not found then
    return false;
  end if;
  if (written.profile_id, written.type, written.amount_cents) is distinct from (p_entry.profile_id, p_entry.type, p_entry.amount_cents)
    or written.payout_method is distinct from p_entry.payout_method
    or written.reason is distinct from p_entry.reason
  then
    raise exception 'entry_exists' using errcode = 'P0001';
  end if;
  return true;
end;
$$;

comment on function private.is_written(uuid, public.wallet_entries) is
  'whether an entry by hand is there already under this name. another one under the same name is refused, or it would be lost without a word.';

comment on function private.wallet_to_change(uuid) is
  'locks a wallet for an admin, and refuses everybody else. a suspended account keeps its money, so its status does not count.';

create function public.record_payout(
  p_request_id uuid,
  p_profile_id uuid,
  p_amount_cents integer,
  p_method public.payout_method
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner constant public.profiles := private.wallet_to_change(p_profile_id);
  entry public.wallet_entries;
begin
  -- what a customer has is for orders only.
  if owner.role = 'customer' or p_request_id is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  entry.profile_id := owner.id;
  entry.type := 'payout';
  entry.amount_cents := -p_amount_cents;
  entry.payout_method := p_method;
  if private.is_written(p_request_id, entry) then
    return;
  end if;

  if p_amount_cents is null or p_amount_cents not between 1 and 5000000 then
    raise exception 'amount_invalid' using errcode = 'P0001';
  end if;
  if p_method is null then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;
  if private.wallet_balance(owner.id) < p_amount_cents then
    raise exception 'balance_too_low' using errcode = 'P0001';
  end if;

  insert into public.wallet_entries (profile_id, type, amount_cents, payout_method, request_id, created_by)
  values (entry.profile_id, entry.type, entry.amount_cents, entry.payout_method, p_request_id, (select auth.uid()));
end;
$$;

comment on function public.record_payout(uuid, uuid, integer, public.payout_method) is
  'an admin has sent a partner money from their balance, and writes it down. never more than the balance. the same request id is written once.';

create function public.adjust_wallet(p_request_id uuid, p_profile_id uuid, p_amount_cents integer, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner constant public.profiles := private.wallet_to_change(p_profile_id);
  clean_reason constant text := private.trim_whitespace(p_reason);
  entry public.wallet_entries;
begin
  if p_request_id is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  entry.profile_id := owner.id;
  entry.type := case when owner.role = 'customer' and p_amount_cents > 0 then 'gift' else 'adjustment' end::public.wallet_entry_type;
  entry.amount_cents := p_amount_cents;
  entry.reason := clean_reason;
  if private.is_written(p_request_id, entry) then
    return;
  end if;

  if p_amount_cents is null or p_amount_cents = 0 or p_amount_cents not between -5000000 and 5000000 then
    raise exception 'amount_invalid' using errcode = 'P0001';
  end if;
  if clean_reason is null or char_length(clean_reason) not between 3 and 300 then
    raise exception 'reason_invalid' using errcode = 'P0001';
  end if;
  -- a customer cannot pay anything in, so they can never owe.
  if owner.role = 'customer' and private.wallet_balance(owner.id) + p_amount_cents < 0 and p_amount_cents < 0 then
    raise exception 'balance_too_low' using errcode = 'P0001';
  end if;

  insert into public.wallet_entries (profile_id, type, amount_cents, reason, request_id, created_by)
  values (entry.profile_id, entry.type, entry.amount_cents, entry.reason, p_request_id, (select auth.uid()));
end;
$$;

comment on function public.adjust_wallet(uuid, uuid, integer, text) is
  'an admin adds to a wallet, or takes from it with a negative amount. its owner reads the reason. the same request id is written once.';

create function public.list_wallets(p_side text, p_query text, p_offset integer default 0)
returns table (
  profile_id uuid, name text, role public.app_role, phone text, center_ar text, center_en text, balance_cents bigint, last_topup_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  page_size constant integer := 50;
  words constant text := private.normalize_search(private.trim_whitespace(coalesce(p_query, '')));
  -- what somebody types is text, never a pattern.
  pattern constant text := '%' || replace(replace(replace(words, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  digits constant text := regexp_replace(translate(coalesce(p_query, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9]', '', 'g');
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_side is null or p_side not in ('owing', 'credit', 'all') then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;

  return query
  with wallets as (
    select
      p.id, coalesce(s.name, p.full_name) as owner_name, p.role as owner_role, p.phone as owner_phone,
      c.name_ar, c.name_en, coalesce(b.cents, 0)::bigint as cents
    from public.profiles as p
    left join public.stores as s on s.merchant_id = p.id
    left join public.drivers as d on d.profile_id = p.id
    left join public.craftsmen as m on m.profile_id = p.id
    left join public.centers as c on c.id = coalesce(s.center_id, d.center_id, m.center_id)
    left join (
      select e.profile_id as owner_id, sum(e.amount_cents) as cents from public.wallet_entries as e group by e.profile_id
    ) as b on b.owner_id = p.id
    where p.role <> 'admin' and p.full_name is not null
  )
  select
    w.id, w.owner_name, w.owner_role, w.owner_phone, w.name_ar, w.name_en, w.cents,
    (select max(t.created_at) from public.topup_requests as t where t.profile_id = w.id and t.status = 'approved')
  from wallets as w
  where case p_side
      when 'owing' then w.cents < 0
      -- the balance of a customer is not paid out.
      when 'credit' then w.cents > 0 and w.owner_role <> 'customer'
      else true
    end
    and (
      words = ''
      or private.normalize_search(w.owner_name) like pattern
      or (char_length(digits) >= 3 and w.owner_phone like '%' || digits || '%')
    )
  order by
    case p_side when 'owing' then w.cents when 'credit' then -w.cents end,
    w.owner_name, w.id
  limit page_size offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

comment on function public.list_wallets(text, text, integer) is
  'the wallets for an admin, 50 at a time: owing (below zero, the biggest debt first), credit (partners whom laffa owes, the most first) or all. by name of the person or the store, or by digits of the phone.';

grant execute on function public.topup_accounts() to authenticated;
grant execute on function public.request_topup(integer, public.topup_method, text) to authenticated;
grant execute on function public.review_topup(uuid, boolean, text) to authenticated;
grant execute on function public.record_payout(uuid, uuid, integer, public.payout_method) to authenticated;
grant execute on function public.adjust_wallet(uuid, uuid, integer, text) to authenticated;
grant execute on function public.list_wallets(text, text, integer) to authenticated;
