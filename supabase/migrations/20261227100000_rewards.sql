-- a customer is rewarded for orders that were delivered, and for the people they invited. the numbers are rules that an admin changes.

insert into public.reward_rules (kind, orders_count, reward_cents, min_order_cents, monthly_limit) values
  ('monthly_orders', 10, 10000, 12000, null),
  ('lifetime_orders', 100, 50000, 12000, null),
  ('referral', 1, 1000, 5000, 10);

-- a grant keeps its rule, so a rule is switched off and not deleted, and stays of its kind.
revoke update, delete on public.reward_rules from authenticated;
grant update (orders_count, reward_cents, min_order_cents, monthly_limit, starts_at, ends_at, is_active)
on public.reward_rules to authenticated;

-- a grant for a friend names them and their order. customers read my_rewards instead.
drop policy "customer reads own rewards, admin all" on public.reward_grants;
create policy "admin reads grants"
on public.reward_grants for select
to authenticated
using ((select private.has_role('admin')));

comment on column public.reward_grants.achievement is
  'what was reached, so it is paid once: the month (2026-12), how many times all the orders were reached (1, 2 ...), or the id of the invited profile.';

create function private.is_rule_running(p_rule public.reward_rules)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_rule.is_active and now() >= p_rule.starts_at and (p_rule.ends_at is null or now() < p_rule.ends_at);
$$;

create function private.count_rewarded_orders(p_rule public.reward_rules, p_customer_id uuid, p_month date)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer
  from public.orders as o
  where o.customer_id = p_customer_id
    and o.status = 'delivered'
    and o.items_total_cents >= p_rule.min_order_cents
    and case p_rule.kind
      when 'monthly_orders' then private.cairo_month(o.delivered_at) = p_month
      -- from the last reward on, and not every hundredth of all: an admin who changes the smallest order changes how many there were.
      when 'lifetime_orders' then not exists (
        select 1
        from public.reward_grants as g
        join public.orders as paid on paid.id = g.order_id
        where g.rule_id = p_rule.id and g.customer_id = p_customer_id and paid.delivered_at >= o.delivered_at
      )
      else true
    end;
$$;

comment on function private.count_rewarded_orders(public.reward_rules, uuid, date) is
  'the delivered orders of a customer that a rule counts: of a cairo month for a monthly rule, and since the last reward for a lifetime one. orders from before the rule count too.';

create function private.count_monthly_grants(p_rule_id bigint, p_customer_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer
  from public.reward_grants as g
  where g.rule_id = p_rule_id
    and g.customer_id = p_customer_id
    and g.created_at >= private.cairo_month(now())::timestamp at time zone 'Africa/Cairo';
$$;

create function private.grant_rewards()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  month constant date := private.cairo_month(new.delivered_at);
  customer public.profiles;
  inviter public.profiles;
  owner public.profiles;
  rule public.reward_rules;
  finished integer;
  is_reached boolean;
  reached text;
  new_grant_id bigint;
begin
  -- before anything is counted: two orders of a customer, or of two people that somebody invited, count one after the other.
  -- an account is always older than those it invited, so two deliveries never wait for each other.
  select p.* into customer from public.profiles as p where p.id = new.customer_id for no key update;
  select p.* into inviter from public.profiles as p where p.id = customer.invited_by for no key update;

  for rule in
    select r.* from public.reward_rules as r
    where private.is_rule_running(r) and new.items_total_cents >= r.min_order_cents
    order by r.kind, r.id
  loop
    finished := private.count_rewarded_orders(rule, customer.id, month);
    case rule.kind
      when 'monthly_orders' then
        owner := customer;
        is_reached := finished >= rule.orders_count;
        reached := to_char(month, 'YYYY-MM');
      when 'lifetime_orders' then
        owner := customer;
        is_reached := finished >= rule.orders_count;
        reached := (select count(*) + 1 from public.reward_grants as g where g.rule_id = rule.id and g.customer_id = customer.id)::text;
      when 'referral' then
        owner := inviter;
        is_reached := finished = rule.orders_count
          and (rule.monthly_limit is null or private.count_monthly_grants(rule.id, inviter.id) < rule.monthly_limit);
        reached := customer.id::text;
    end case;
    continue when not is_reached or owner.status is distinct from 'active';

    insert into public.reward_grants (rule_id, customer_id, order_id, achievement, amount_cents)
    values (rule.id, owner.id, new.id, reached, rule.reward_cents)
    on conflict (rule_id, customer_id, achievement) do nothing
    returning id into new_grant_id;

    if new_grant_id is not null then
      insert into public.wallet_entries (profile_id, type, amount_cents, reward_grant_id)
      values (
        owner.id, case when rule.kind = 'referral' then 'referral_reward' else 'order_reward' end::public.wallet_entry_type,
        rule.reward_cents, new_grant_id
      );
    end if;
  end loop;

  return null;
end;
$$;

comment on function private.grant_rewards() is
  'pays what an order reached, at the moment it is delivered and never later. the unique achievement of a grant keeps it to one.';

create trigger grant_rewards after update of status on public.orders
for each row when (new.status = 'delivered' and old.status is distinct from 'delivered')
execute function private.grant_rewards();

create function public.my_rewards()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me constant uuid := (select auth.uid());
  month constant date := private.cairo_month(now());
begin
  if not (select private.has_role('customer')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rule_id', r.id,
      'kind', r.kind,
      'orders_count', r.orders_count,
      'reward_cents', r.reward_cents,
      'min_order_cents', r.min_order_cents,
      'monthly_limit', r.monthly_limit,
      'done', case r.kind
        when 'referral' then counted.grants
        -- there may be enough orders already, if the rule is new or was changed. the next one brings the reward, so one is missing.
        else least(counted.orders, r.orders_count - case when counted.is_paid then 0 else 1 end)
      end,
      'reached', case r.kind
        when 'referral' then coalesce(counted.grants >= r.monthly_limit, false)
        when 'lifetime_orders' then false
        else counted.is_paid
      end
    ) order by r.kind, r.orders_count, r.id), '[]'::jsonb)
    from public.reward_rules as r
    cross join lateral (
      select
        private.count_rewarded_orders(r, me, month) as orders,
        private.count_monthly_grants(r.id, me) as grants,
        exists (
          select 1 from public.reward_grants as g
          where g.rule_id = r.id and g.customer_id = me and g.achievement = to_char(month, 'YYYY-MM')
        ) as is_paid
    ) as counted
    where private.is_rule_running(r)
  );
end;
$$;

comment on function public.my_rewards() is
  'the running rules, and how far the customer is. done is orders for a rule about orders, and friends that were rewarded this month for a referral. reached means nothing more this month.';

create function public.reward_report(p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  return (
    with paid as (
      select g.rule_id, g.customer_id, g.amount_cents
      from public.reward_grants as g
      where g.created_at >= date_trunc('month', p_month::timestamp) at time zone 'Africa/Cairo'
        and g.created_at < (date_trunc('month', p_month::timestamp) + interval '1 month') at time zone 'Africa/Cairo'
    ),
    rules as (
      select r.id, r.kind, count(*) as uses, sum(paid.amount_cents) as cents
      from paid
      join public.reward_rules as r on r.id = paid.rule_id
      group by r.id
    ),
    top as (
      select p.id, p.full_name, sum(paid.amount_cents) as cents
      from paid
      join public.profiles as p on p.id = paid.customer_id
      group by p.id
      order by sum(paid.amount_cents) desc, p.full_name, p.id
      limit 10
    )
    select jsonb_build_object(
      'rules', coalesce((
        select jsonb_agg(jsonb_build_object('rule_id', r.id, 'kind', r.kind, 'count', r.uses, 'cents', r.cents) order by r.kind, r.id) from rules as r
      ), '[]'::jsonb),
      'top', coalesce((
        select jsonb_agg(jsonb_build_object('customer_id', t.id, 'name', t.full_name, 'cents', t.cents) order by t.cents desc, t.full_name, t.id) from top as t
      ), '[]'::jsonb)
    )
  );
end;
$$;

comment on function public.reward_report(date) is
  'what each rule paid in a month of cairo, and the ten customers who got the most, for an admin.';

create index reward_grants_created_at_idx on public.reward_grants (created_at);

grant execute on function public.my_rewards() to authenticated;
grant execute on function public.reward_report(date) to authenticated;
