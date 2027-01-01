-- what is told to whom. a trigger only writes down that something happened; push_people decides at the last moment.

-- who may read it now

create or replace function private.push_people(p_message private.push_messages)
returns setof uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  about constant text := p_message.subject_id;
  is_true boolean;
begin
  -- an offer goes to everybody who sees it in their list: the same rules as the policies of the two tables of offers.
  if p_message.kind = 'order_offer' then
    return query
    select d.profile_id
    from public.order_offers as o
    join public.drivers as d on d.center_id = o.center_id
    join public.profiles as p on p.id = d.profile_id and p.role = 'driver' and p.status = 'active' and p.deleted_at is null
    where o.order_id = about::uuid
      -- written in the same transaction. an order that came back since then is another offer, with a message of its own.
      and o.created_at = p_message.created_at
      and d.profile_id is distinct from p_message.except_id
      and private.driver_state(d.profile_id) = 'ready';
    return;
  end if;
  if p_message.kind = 'job_offer' then
    return query
    select c.profile_id
    from public.service_request_offers as o
    join public.service_requests as r on r.id = o.request_id
    join public.craftsmen as c on c.center_id = o.center_id
    join public.craftsman_trades as t on t.craftsman_id = c.profile_id and t.trade_id = o.trade_id
    join public.profiles as p on p.id = c.profile_id and p.role = 'craftsman' and p.status = 'active' and p.deleted_at is null
    where o.request_id = about::uuid
      and o.created_at = p_message.created_at
      and c.profile_id is distinct from p_message.except_id
      and private.craftsman_state(c.profile_id) = 'ready'
      and case
        when o.timing = 'now' then private.has_now_room(c.profile_id)
        else o.expires_at > now() and not private.is_busy_for(c.profile_id, r)
      end;
    return;
  end if;

  -- every admin, unless somebody moved in the last moment.
  if p_message.kind in ('stuck_answer', 'stuck_driver', 'stuck_craftsman', 'stuck_time') then
    return query
    select p.id from public.profiles as p
    where p.role = 'admin' and p.status = 'active' and p.deleted_at is null
      and exists (select 1 from private.stuck_work() as w where w.kind = p_message.kind and w.subject_id = about);
    return;
  end if;

  -- everything else is for one person, and only while it is still so. what came after it has a message of its own.
  is_true := case
    when p_message.kind in (
      'order_new', 'order_given', 'order_gone', 'order_accepted', 'rx_accepted', 'order_rejected', 'order_on_way', 'order_delivered', 'order_failed', 'order_cancelled',
      'order_called_off'
    ) then (
      select case p_message.kind
        when 'order_new' then o.status = 'pending'
        when 'order_given' then o.status = 'driver_assigned' and o.driver_id = p_message.profile_id
        when 'order_gone' then o.status = 'cancelled' or o.driver_id is distinct from p_message.profile_id
        -- a driver who takes it changes nothing for the customer, nor for the pharmacy.
        when 'order_accepted' then o.status in ('accepted', 'driver_assigned')
        when 'rx_accepted' then o.status in ('accepted', 'driver_assigned')
        when 'order_rejected' then o.status = 'rejected'
        when 'order_on_way' then o.status = 'picked_up'
        when 'order_delivered' then o.status = 'delivered'
        when 'order_failed' then o.status = 'failed'
        else o.status = 'cancelled'
      end
      from public.orders as o where o.id = about::uuid
    )
    when p_message.kind in ('rx_new', 'rx_message', 'rx_quote', 'rx_reply', 'rx_rejected') then (
      select case p_message.kind
        when 'rx_new' then r.status = 'pending'
        when 'rx_message' then r.pharmacy_unread > 0
        when 'rx_reply' then r.customer_unread > 0
        when 'rx_rejected' then r.status = 'rejected'
        -- the last price is the one that counts.
        else r.status = 'quoted' and p_message.key like '%:' || extract(epoch from r.quoted_at)
      end
      from public.prescription_requests as r where r.id = about::uuid
    )
    when p_message.kind in ('job_given', 'job_gone', 'job_accepted', 'job_price', 'job_again', 'job_cancelled', 'price_agreed', 'price_declined') then (
      select case p_message.kind
        when 'job_given' then r.status = 'accepted' and r.craftsman_id = p_message.profile_id
        when 'job_gone' then r.status = 'cancelled' or r.craftsman_id is distinct from p_message.profile_id
        when 'job_accepted' then r.status = 'accepted'
        when 'job_price' then r.status = 'quoted' and p_message.key like '%:' || extract(epoch from r.quoted_at)
        when 'job_again' then r.status = 'pending'
        when 'price_agreed' then r.status = 'approved'
        when 'price_declined' then r.status = 'rejected_after_quote'
        else r.status = 'cancelled'
      end
      from public.service_requests as r where r.id = about::uuid
    )
    when p_message.kind = 'subscription_stopped' then
      exists (select 1 from public.craftsman_subscriptions as s where s.craftsman_id = p_message.profile_id and s.status = 'expired')
    when p_message.kind in ('subscription_ending', 'subscription_short') then
      exists (select 1 from public.craftsman_subscriptions as s where s.craftsman_id = p_message.profile_id and s.status <> 'expired')
    else true
  end;
  if not coalesce(is_true, false) then
    return;
  end if;

  return query
  select p.id
  from public.profiles as p
  where p.id = p_message.profile_id
    and p.deleted_at is null
    and p.status = case when p_message.kind = 'account_rejected' then 'rejected' else 'active' end::public.account_status;
end;
$$;

-- what it says

create or replace function private.push_values(p_message private.push_messages)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  about constant text := p_message.subject_id;
  found_values jsonb;
begin
  -- only the columns that are named here ever leave. none of them was written by a customer.
  case
    when p_message.kind = 'order_offer' then
      -- the same that the list of offers says. no number: the order is not theirs yet.
      select jsonb_build_object(
        'store', o.store_name, 'store_en', o.store_name_en, 'zone_ar', o.zone_ar, 'zone_en', o.zone_en, 'price_cents', o.earn_cents
      ) into found_values from public.order_offers as o where o.order_id = about::uuid;
    when p_message.kind = 'order_given' then
      select jsonb_build_object('number', o.number, 'store', o.store_name, 'store_en', o.store_name_en, 'zone_ar', o.zone_name_ar, 'zone_en', o.zone_name_en)
      into found_values from public.orders as o where o.id = about::uuid;
    when p_message.kind = 'order_new' then
      select jsonb_build_object('number', o.number, 'price_cents', o.items_total_cents) into found_values from public.orders as o where o.id = about::uuid;
    when p_message.kind = 'order_accepted' then
      select jsonb_build_object('number', o.number, 'count', o.prep_minutes) into found_values from public.orders as o where o.id = about::uuid;
    when p_message.kind in ('order_gone', 'order_rejected', 'order_on_way', 'order_delivered', 'order_failed', 'order_cancelled', 'order_called_off', 'rx_accepted') then
      select jsonb_build_object('number', o.number) into found_values from public.orders as o where o.id = about::uuid;
    when p_message.kind in ('rx_new', 'rx_message', 'rx_quote', 'rx_reply', 'rx_rejected') then
      select jsonb_build_object('number', r.number) into found_values from public.prescription_requests as r where r.id = about::uuid;
    when p_message.kind in ('job_offer', 'job_given') then
      select jsonb_build_object(
        'trade_ar', t.name_ar, 'trade_en', t.name_en, 'zone_ar', z.name_ar, 'zone_en', z.name_en, 'timing', r.timing, 'on', r.scheduled_on, 'period', r.scheduled_period
      ) || case when p_message.kind = 'job_given' then jsonb_build_object('number', r.number) else '{}' end
      into found_values
      from public.service_requests as r join public.trades as t on t.id = r.trade_id join public.zones as z on z.id = r.zone_id where r.id = about::uuid;
    when p_message.kind in ('job_gone', 'job_accepted', 'job_price', 'job_again', 'job_cancelled', 'price_agreed', 'price_declined') then
      select jsonb_build_object('number', r.number) into found_values from public.service_requests as r where r.id = about::uuid;
    when p_message.kind = 'complaint_answered' then
      -- the link of an order is another one than that of a request for a craftsman.
      select coalesce(
        (select jsonb_build_object('number', o.number, 'about', 'order') from public.orders as o where o.id = about::uuid),
        (select jsonb_build_object('number', r.number, 'about', 'service') from public.service_requests as r where r.id = about::uuid)
      ) into found_values;
    when p_message.kind in ('topup_approved', 'topup_rejected') then
      select jsonb_build_object('price_cents', t.amount_cents) into found_values from public.topup_requests as t where t.id = about::uuid;
    when p_message.kind = 'reward' then
      select jsonb_build_object('price_cents', g.amount_cents) into found_values from public.reward_grants as g where g.id = about::bigint;
    when p_message.kind in ('subscription_ending', 'subscription_short') then
      select jsonb_build_object('count', private.cairo_day(s.ends_at) - private.cairo_day(now()))
        || case when p_message.kind = 'subscription_ending' then jsonb_build_object('price_cents', p.subscription_cents) else '{}' end
      into found_values
      from public.craftsman_subscriptions as s cross join public.platform_settings as p where s.craftsman_id = p_message.profile_id;
    when p_message.kind in ('stuck_answer', 'stuck_driver', 'stuck_craftsman', 'stuck_time') then
      select jsonb_build_object('number', coalesce(
          (select o.number from public.orders as o where o.id = about::uuid),
          (select r.number from public.prescription_requests as r where r.id = about::uuid),
          (select r.number from public.service_requests as r where r.id = about::uuid)
        )) || case when w.kind = 'stuck_time' then '{}' else jsonb_build_object('count', floor(extract(epoch from now() - w.since) / 60)) end
      into found_values from private.stuck_work() as w where w.kind = p_message.kind and w.subject_id = about;
    else
      null;
  end case;
  return coalesce(found_values, '{}');
end;
$$;

-- orders

create function private.tell_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  about constant text := new.id::text;
  former_driver constant uuid := case when tg_op = 'UPDATE' then old.driver_id end;
  actor uuid;
  merchant uuid;
  turn text;
  is_from_quote boolean;
begin
  if tg_op = 'UPDATE' and new.status = old.status then
    return null;
  end if;

  -- looked up here and not above: an error in a declaration is not caught, and the order would fail with it.
  actor := (select auth.uid());
  merchant := (select s.merchant_id from public.stores as s where s.id = new.store_id);
  -- each change of the status is an event of its own, also if the order has been there before.
  turn := concat_ws(':', new.id, (select count(*) from public.order_status_history as h where h.order_id = new.id));
  -- an order of an accepted quote has the id of its prescription.
  is_from_quote := exists (select 1 from public.prescription_requests as r where r.id = new.id);

  case new.status
    when 'pending' then
      if not is_from_quote then
        perform private.tell('order_new', merchant, about, turn, interval '30 minutes');
      end if;
    when 'accepted' then
      if former_driver is not null then
        perform private.tell('order_gone', former_driver, about, turn, interval '2 hours');
      elsif is_from_quote then
        perform private.tell('rx_accepted', merchant, about, turn, interval '2 hours');
      else
        perform private.tell('order_accepted', new.customer_id, about, turn, interval '4 hours');
      end if;
      perform private.tell('order_offer', null, about, turn, interval '10 minutes', former_driver);
    when 'driver_assigned' then
      if actor is distinct from new.driver_id then
        perform private.tell('order_given', new.driver_id, about, turn, interval '2 hours');
      end if;
    when 'rejected' then
      perform private.tell('order_rejected', new.customer_id, about, turn, interval '4 hours');
    when 'picked_up' then
      perform private.tell('order_on_way', new.customer_id, about, turn, interval '4 hours');
    when 'delivered' then
      perform private.tell('order_delivered', new.customer_id, about, turn, interval '4 hours');
    when 'failed' then
      perform private.tell('order_failed', new.customer_id, about, turn, interval '4 hours');
    when 'cancelled' then
      -- a customer cancels only what no store has accepted.
      if actor is distinct from new.customer_id then
        perform private.tell('order_cancelled', new.customer_id, about, turn, interval '4 hours');
        perform private.tell('order_called_off', merchant, about, turn, interval '2 hours');
      end if;
      if former_driver is not null then
        perform private.tell('order_gone', former_driver, about, turn, interval '2 hours');
      end if;
  end case;
  return null;
exception when others then
  raise warning 'no notification about an order (%)', sqlstate;
  return null;
end;
$$;

-- after log_status, whose rows it counts: triggers run in the order of their names.
create trigger tell_status after insert or update of status on public.orders
for each row execute function private.tell_order();

-- prescriptions

create function private.tell_prescription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  about constant text := new.id::text;
  merchant uuid;
begin
  merchant := (select s.merchant_id from public.stores as s where s.id = new.store_id);
  if tg_op = 'INSERT' then
    perform private.tell('rx_new', merchant, about, about, interval '2 hours');
    return null;
  end if;

  if new.status = 'quoted' and new.quoted_at is distinct from old.quoted_at then
    perform private.tell('rx_quote', new.customer_id, about, concat_ws(':', about, extract(epoch from new.quoted_at)), new.expires_at - now());
  elsif new.status = 'rejected' and old.status <> 'rejected' then
    perform private.tell('rx_rejected', new.customer_id, about, about, interval '4 hours');
  -- until they have looked, one is enough.
  elsif new.customer_unread > 0 and old.customer_unread = 0 then
    perform private.tell('rx_reply', new.customer_id, about, concat_ws(':', about, extract(epoch from new.last_message_at)), interval '4 hours');
  end if;
  if new.pharmacy_unread > 0 and old.pharmacy_unread = 0 then
    perform private.tell('rx_message', merchant, about, concat_ws(':', about, extract(epoch from new.last_message_at)), interval '2 hours');
  end if;
  return null;
exception when others then
  raise warning 'no notification about a prescription (%)', sqlstate;
  return null;
end;
$$;

create trigger tell_change after insert or update of status, quoted_at, customer_unread, pharmacy_unread on public.prescription_requests
for each row execute function private.tell_prescription();

-- requests for a craftsman

create function private.tell_service()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  about constant text := new.id::text;
  former_craftsman constant uuid := case when tg_op = 'UPDATE' then old.craftsman_id end;
  actor uuid;
  turn text;
begin
  -- a price may change while the status stays, and each one is news.
  if new.status = 'quoted' then
    if tg_op = 'INSERT' or new.quoted_at is distinct from old.quoted_at then
      perform private.tell('job_price', new.customer_id, about, concat_ws(':', about, extract(epoch from new.quoted_at)), interval '4 hours');
    end if;
    return null;
  end if;
  if tg_op = 'UPDATE' and new.status = old.status then
    return null;
  end if;

  actor := (select auth.uid());
  turn := concat_ws(':', new.id, (select count(*) from public.service_request_status_history as h where h.request_id = new.id));
  case new.status
    when 'pending' then
      if former_craftsman is not null then
        perform private.tell('job_gone', former_craftsman, about, turn, interval '2 hours');
        perform private.tell('job_again', new.customer_id, about, turn, interval '4 hours');
      end if;
      perform private.tell('job_offer', null, about, turn, interval '30 minutes', former_craftsman);
    when 'accepted' then
      perform private.tell('job_accepted', new.customer_id, about, turn, interval '4 hours');
      if actor is distinct from new.craftsman_id then
        perform private.tell('job_given', new.craftsman_id, about, turn, interval '2 hours');
      end if;
    when 'approved' then
      perform private.tell('price_agreed', new.craftsman_id, about, turn, interval '4 hours');
    when 'rejected_after_quote' then
      perform private.tell('price_declined', former_craftsman, about, turn, interval '4 hours');
    when 'cancelled' then
      if former_craftsman is not null then
        perform private.tell('job_gone', former_craftsman, about, turn, interval '2 hours');
      end if;
      if actor is distinct from new.customer_id then
        perform private.tell('job_cancelled', new.customer_id, about, turn, interval '4 hours');
      end if;
    else
      -- the craftsman still stands there when the job is done.
      null;
  end case;
  return null;
exception when others then
  raise warning 'no notification about a request (%)', sqlstate;
  return null;
end;
$$;

create trigger tell_status after insert or update of status, quoted_at on public.service_requests
for each row execute function private.tell_service();

-- money, answers and subscriptions

create function private.tell_complaint()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell('complaint_answered', new.reporter_id, coalesce(new.order_id, new.service_request_id)::text, new.id::text, interval '3 days');
  return null;
end;
$$;

create trigger tell_answer after update of status on public.complaints
for each row when (old.status = 'open' and new.status <> 'open') execute function private.tell_complaint();

create function private.tell_topup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell(
    case when new.status = 'approved' then 'topup_approved' else 'topup_rejected' end::private.push_kind, new.profile_id, new.id::text, new.id::text, interval '3 days'
  );
  return null;
end;
$$;

create trigger tell_answer after update of status on public.topup_requests
for each row when (old.status = 'pending' and new.status <> 'pending') execute function private.tell_topup();

create function private.tell_reward()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.tell('reward', new.customer_id, new.id::text, new.id::text, interval '3 days');
  return null;
end;
$$;

create trigger tell_reward after insert on public.reward_grants
for each row execute function private.tell_reward();

create function private.tell_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- it stops a few minutes after midnight, and nobody wants to hear it then.
  perform private.tell(
    'subscription_stopped', new.craftsman_id, null, extract(epoch from new.ends_at)::text, interval '3 days',
    p_send_after => greatest(now(), (private.cairo_day(now()) + time '10:00') at time zone 'Africa/Cairo')
  );
  return null;
exception when others then
  raise warning 'no notification about a subscription (%)', sqlstate;
  return null;
end;
$$;

create trigger tell_stop after update of status on public.craftsman_subscriptions
for each row when (new.status = 'expired' and old.status <> 'expired') execute function private.tell_subscription();
