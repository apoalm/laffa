-- after a delivery, a customer rates the store and the driver, or reports a problem. admins answer from their dashboard later.

create function private.first_name(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  -- names like abd el rahman are one name in two words.
  select case when words[1] = 'عبد' and words[2] is not null then words[1] || ' ' || words[2] else words[1] end
  from (
    -- the same spaces as private.trim_whitespace. what \s means depends on the locale of the server.
    select regexp_split_to_array(
      private.trim_whitespace(p_name),
      E'[\t\n\u000B\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+'
    ) as words
  ) as split;
$$;

create function public.review_order(p_order_id uuid, p_store_stars integer, p_comment text, p_driver_stars integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_comment constant text := nullif(private.trim_whitespace(p_comment), '');
  target public.orders;
begin
  if not (select private.has_role('customer')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- the lock makes a second press wait for the first one.
  select o.* into target from public.orders as o where o.id = p_order_id and o.customer_id = (select auth.uid()) for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  if p_store_stars is null or p_store_stars not between 1 and 5 or p_driver_stars not between 1 and 5 then
    raise exception 'stars_required' using errcode = 'P0001';
  end if;
  if char_length(clean_comment) > 1000 then
    raise exception 'text_too_long' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.store_reviews as r where r.order_id = target.id) then
    raise exception 'already_reviewed' using errcode = 'P0001';
  end if;
  if target.status <> 'delivered'
    or now() > target.delivered_at + (select make_interval(days => s.review_days) from public.platform_settings as s)
  then
    raise exception 'review_closed' using errcode = 'P0001';
  end if;

  insert into public.store_reviews (order_id, store_id, reviewer_name, stars, comment)
  values (target.id, target.store_id, private.first_name(target.customer_name), p_store_stars, clean_comment);

  if p_driver_stars is not null then
    insert into public.driver_reviews (order_id, driver_id, stars) values (target.id, target.driver_id, p_driver_stars);
  end if;
end;
$$;

comment on function public.review_order(uuid, integer, text, integer) is
  'a customer rates a delivered order, once and within platform_settings.review_days. everybody reads the stars of the store under a first name. only admins read those of the driver.';

create function public.open_complaint(p_order_id uuid, p_kind public.complaint_kind, p_description text, p_photos text[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_photos constant integer := 3;
  clean_description constant text := private.trim_whitespace(p_description);
  photos constant text[] := array(select distinct path from unnest(p_photos) as path where path is not null);
  target public.orders;
  new_id uuid;
begin
  if not (select private.has_role('customer')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select o.* into target from public.orders as o where o.id = p_order_id and o.customer_id = (select auth.uid()) for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  -- a store that does not give the money back is a problem of a driver.
  if p_kind is null or p_kind = 'refund_refused' then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;
  if clean_description is null or char_length(clean_description) not between 3 and 1000 then
    raise exception 'description_invalid' using errcode = 'P0001';
  end if;
  if cardinality(photos) > max_photos then
    raise exception 'too_many_photos' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.complaints as c
    where c.order_id = target.id and c.reporter_id = target.customer_id and c.status = 'open'
  ) then
    raise exception 'complaint_exists' using errcode = 'P0001';
  end if;
  if target.status <> 'delivered'
    or now() > target.delivered_at + (select make_interval(hours => s.complaint_hours) from public.platform_settings as s)
  then
    raise exception 'complaint_closed' using errcode = 'P0001';
  end if;

  insert into public.complaints (reporter_id, order_id, kind, description)
  values (target.customer_id, target.id, p_kind, clean_description)
  returning id into new_id;

  -- the trigger of the table takes uploaded photos of the caller only.
  insert into public.complaint_photos (complaint_id, photo_path) select new_id, path from unnest(photos) as path;

  return new_id;
end;
$$;

comment on function public.open_complaint(uuid, public.complaint_kind, text, text[]) is
  'a customer reports a problem with a delivered order, within platform_settings.complaint_hours. one at a time for an order. neither the store nor the driver reads it.';

create function public.order_actions(p_order_id uuid)
returns table (can_review boolean, can_complain boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.status = 'delivered'
      and now() <= o.delivered_at + make_interval(days => s.review_days)
      and not exists (select 1 from public.store_reviews as r where r.order_id = o.id),
    o.status = 'delivered'
      and now() <= o.delivered_at + make_interval(hours => s.complaint_hours)
      and not exists (
        select 1 from public.complaints as c where c.order_id = o.id and c.reporter_id = o.customer_id and c.status = 'open'
      )
  from public.orders as o
  cross join public.platform_settings as s
  where o.id = p_order_id
    and o.customer_id = (select auth.uid())
    and (select private.has_role('customer'));
$$;

comment on function public.order_actions(uuid) is
  'what the customer can still do with an order. the times are settings that customers do not read. review_order and open_complaint decide again.';

grant execute on function public.review_order(uuid, integer, text, integer) to authenticated;
grant execute on function public.open_complaint(uuid, public.complaint_kind, text, text[]) to authenticated;
grant execute on function public.order_actions(uuid) to authenticated;
