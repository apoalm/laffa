-- money that laffa holds for or gives to somebody. a balance is never stored: it is the sum of wallet_entries.

create type public.wallet_entry_type as enum (
  'topup', 'order_fee', 'discount_compensation', 'failed_order_compensation', 'commission', 'subscription',
  'refund', 'gift', 'order_reward', 'referral_reward', 'order_payment', 'order_payment_return', 'adjustment'
);
create type public.topup_method as enum ('instapay', 'vodafone_cash');
create type public.review_status as enum ('pending', 'approved', 'rejected');
create type public.reward_kind as enum ('monthly_orders', 'lifetime_orders', 'referral');

create table public.topup_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  amount_cents integer not null check (amount_cents > 0),
  method public.topup_method not null,
  receipt_path text not null unique references public.media (path),
  status public.review_status not null default 'pending',
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  rejection_reason text check (char_length(rejection_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint topup_requests_review_matches_status check ((status = 'pending') = (reviewed_at is null))
);

create index topup_requests_profile_id_created_at_idx on public.topup_requests (profile_id, created_at desc);
create index topup_requests_status_created_at_idx on public.topup_requests (status, created_at);
create index topup_requests_reviewed_by_idx on public.topup_requests (reviewed_by);

create table public.commission_statements (
  id bigint generated always as identity primary key,
  store_id uuid not null references public.stores (id),
  month date not null check (extract(day from month) = 1),
  orders_count integer not null check (orders_count >= 0),
  sales_cents bigint not null check (sales_cents >= 0),
  commission_bps integer not null check (commission_bps between 0 and 10000),
  commission_cents bigint not null check (commission_cents >= 0),
  created_at timestamptz not null default now(),
  unique (store_id, month)
);

comment on column public.commission_statements.month is 'first day of the month, in cairo time.';

create table public.coupon_redemptions (
  id bigint generated always as identity primary key,
  coupon_id bigint not null references public.coupons (id),
  customer_id uuid not null references public.profiles (id),
  order_id uuid not null unique references public.orders (id),
  released_at timestamptz,
  created_at timestamptz not null default now()
);

create index coupon_redemptions_coupon_id_customer_id_idx on public.coupon_redemptions (coupon_id, customer_id);
create index coupon_redemptions_customer_id_idx on public.coupon_redemptions (customer_id);

comment on column public.coupon_redemptions.released_at is
  'the order was rejected or cancelled, so this use does not count any more.';

create table public.reward_rules (
  id bigint generated always as identity primary key,
  kind public.reward_kind not null,
  orders_count integer not null check (orders_count >= 1),
  reward_cents integer not null check (reward_cents > 0),
  min_order_cents integer not null check (min_order_cents >= 0),
  monthly_limit integer check (monthly_limit > 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reward_rules_limit_is_for_referrals check (monthly_limit is null or kind = 'referral'),
  constraint reward_rules_ends_after_start check (ends_at > starts_at)
);

comment on column public.reward_rules.orders_count is
  'monthly_orders: orders in a cairo month. lifetime_orders: every so many orders. referral: orders of the invited customer.';
comment on column public.reward_rules.min_order_cents is 'an order below it does not count.';
comment on column public.reward_rules.monthly_limit is 'how many invitations of one customer are rewarded in a month. null is no limit.';

create table public.reward_grants (
  id bigint generated always as identity primary key,
  rule_id bigint not null references public.reward_rules (id),
  customer_id uuid not null references public.profiles (id),
  order_id uuid not null references public.orders (id),
  achievement text not null,
  amount_cents integer not null check (amount_cents > 0),
  created_at timestamptz not null default now(),
  unique (rule_id, customer_id, achievement)
);

create index reward_grants_customer_id_created_at_idx on public.reward_grants (customer_id, created_at desc);
create index reward_grants_order_id_idx on public.reward_grants (order_id);

comment on column public.reward_grants.achievement is
  'what was reached, so it is paid once: the month (2026-12), the number of orders (100), or the id of the invited profile.';
comment on column public.reward_grants.order_id is 'the order that reached it.';

create table public.wallet_entries (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles (id),
  type public.wallet_entry_type not null,
  amount_cents integer not null,
  order_id uuid references public.orders (id),
  service_request_id uuid references public.service_requests (id),
  topup_id uuid unique references public.topup_requests (id),
  statement_id bigint unique references public.commission_statements (id),
  reward_grant_id bigint unique references public.reward_grants (id),
  complaint_id uuid,
  period_starts_on date,
  reason text check (private.trim_whitespace(reason) <> '' and char_length(reason) <= 500),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint wallet_entries_sign_matches_type check (
    case
      when type in (
        'topup', 'discount_compensation', 'failed_order_compensation', 'refund', 'gift',
        'order_reward', 'referral_reward', 'order_payment_return'
      ) then amount_cents > 0
      when type in ('order_fee', 'commission', 'subscription', 'order_payment') then amount_cents < 0
      else amount_cents <> 0
    end
  ),
  -- without its source, the unique indexes could not stop an entry from being written twice.
  constraint wallet_entries_has_its_source check (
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
      else true
    end
  )
);

create index wallet_entries_profile_id_created_at_idx
on public.wallet_entries (profile_id, created_at desc) include (amount_cents);
create index wallet_entries_order_id_idx on public.wallet_entries (order_id);
create index wallet_entries_service_request_id_idx on public.wallet_entries (service_request_id);
create index wallet_entries_created_by_idx on public.wallet_entries (created_by);
create unique index wallet_entries_once_per_order_idx on public.wallet_entries (order_id, type)
where type in (
  'order_fee', 'discount_compensation', 'failed_order_compensation', 'order_payment', 'order_payment_return'
);

create unique index wallet_entries_once_per_period_idx on public.wallet_entries (profile_id, period_starts_on)
where type = 'subscription';

comment on table public.wallet_entries is
  'the ledger. rows are never changed: a mistake is corrected with an adjustment. a function that takes money must lock the profiles row of the owner (for update) before it reads the balance, or two calls could spend the same money.';
comment on column public.wallet_entries.amount_cents is 'positive goes into the wallet, negative comes out.';
comment on column public.wallet_entries.period_starts_on is 'first day of the month that a subscription pays for. a craftsman pays it once.';
comment on column public.wallet_entries.created_by is 'the admin of a manual entry. null for automatic ones.';

create view public.wallet_balances with (security_invoker = true) as
select e.profile_id, sum(e.amount_cents)::bigint as balance_cents
from public.wallet_entries as e
group by e.profile_id;

comment on view public.wallet_balances is 'a wallet without entries has no row, which means 0.';

alter table public.topup_requests enable row level security;
alter table public.commission_statements enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.reward_rules enable row level security;
alter table public.reward_grants enable row level security;
alter table public.wallet_entries enable row level security;

create trigger set_updated_at before update on public.topup_requests
for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.reward_rules
for each row execute function private.set_updated_at();
create trigger check_receipt before insert or update of receipt_path on public.topup_requests
for each row execute function private.check_media('receipt_path', 'topup_receipt');
create trigger forbid_change before update or delete on public.wallet_entries
for each row execute function private.forbid_change();

-- functions

create function private.wallet_balance(p_profile_id uuid)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(e.amount_cents), 0)::bigint
  from public.wallet_entries as e
  where e.profile_id = p_profile_id;
$$;

create function private.is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.deleted_at is null
  );
$$;

comment on function private.is_active() is 'true when the account of the caller is active, whatever its role.';

-- privileges: everything but the rules is written by functions.

grant execute on function private.is_active() to authenticated;
grant select on
  public.topup_requests, public.commission_statements, public.coupon_redemptions,
  public.reward_rules, public.reward_grants, public.wallet_entries, public.wallet_balances
to authenticated;
grant insert, update, delete on public.reward_rules to authenticated;

-- policies

create policy "read own entries, or all as admin"
on public.wallet_entries for select
to authenticated
using (
  (profile_id = (select auth.uid()) and (select private.is_active()))
  or (select private.has_role('admin'))
);

create policy "read own top-ups, or all as admin"
on public.topup_requests for select
to authenticated
using (
  (profile_id = (select auth.uid()) and (select private.is_active()))
  or (select private.has_role('admin'))
);

create policy "merchant reads own statements, admin all"
on public.commission_statements for select
to authenticated
using (store_id = (select private.my_store_id()) or (select private.has_role('admin')));

create policy "customer reads own redemptions, admin all"
on public.coupon_redemptions for select
to authenticated
using (
  (customer_id = (select auth.uid()) and (select private.is_active()))
  or (select private.has_role('admin'))
);

create policy "customer reads own rewards, admin all"
on public.reward_grants for select
to authenticated
using (
  (customer_id = (select auth.uid()) and (select private.is_active()))
  or (select private.has_role('admin'))
);

create policy "customer reads running rules"
on public.reward_rules for select
to authenticated
using (
  is_active
  and now() >= starts_at
  and (ends_at is null or now() < ends_at)
  and (select private.has_role('customer'))
);

create policy "admin manages rules"
on public.reward_rules for all
to authenticated
using ((select private.has_role('admin')))
with check ((select private.has_role('admin')));
