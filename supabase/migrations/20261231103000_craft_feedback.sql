-- after a job: the customer rates the craftsman, and either of them may report a problem.
-- craftsmen and stores answer their reviews, and admins hide the ones that insult somebody.

create function public.review_service(p_id uuid, p_stars integer, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_comment constant text := nullif(private.trim_whitespace(p_comment), '');
  -- a second press waits here for the first one.
  target constant public.service_requests := private.own_service(p_id);
begin
  if p_stars is null or p_stars not between 1 and 5 then
    raise exception 'stars_required' using errcode = 'P0001';
  end if;
  if char_length(clean_comment) > 1000 then
    raise exception 'text_too_long' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.craftsman_reviews as r where r.request_id = target.id) then
    raise exception 'already_reviewed' using errcode = 'P0001';
  end if;
  if target.status <> 'completed'
    or now() > target.completed_at + (select make_interval(days => s.review_days) from public.platform_settings as s)
  then
    raise exception 'review_closed' using errcode = 'P0001';
  end if;

  insert into public.craftsman_reviews (request_id, craftsman_id, reviewer_name, stars, comment)
  select target.id, target.craftsman_id, private.first_name(c.customer_name), p_stars, clean_comment
  from public.service_request_contacts as c
  where c.request_id = target.id;
end;
$$;

comment on function public.review_service(uuid, integer, text) is
  'a customer rates the craftsman of a job that is done, once and within platform_settings.review_days. customers whose request that craftsman takes read it, under a first name.';

create function public.reply_to_review(p_id uuid, p_reply text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_reply constant text := private.trim_whitespace(p_reply);
  is_store constant boolean := private.has_role('merchant');
  written text;
begin
  if not is_store and not private.has_role('craftsman') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  if is_store then
    select r.reply into written from public.store_reviews as r where r.order_id = p_id and r.store_id = private.my_store_id() for update;
  else
    select r.reply into written from public.craftsman_reviews as r where r.request_id = p_id and r.craftsman_id = (select auth.uid()) for update;
  end if;
  if not found then
    raise exception 'review_not_found' using errcode = 'P0001';
  end if;

  if clean_reply is null or char_length(clean_reply) not between 3 and 1000 then
    raise exception 'reply_invalid' using errcode = 'P0001';
  end if;
  if written is not null then
    -- the answer to the first press got lost on the way back.
    if written = clean_reply then
      return;
    end if;
    raise exception 'reply_exists' using errcode = 'P0001';
  end if;

  if is_store then
    update public.store_reviews as r set reply = clean_reply, replied_at = now() where r.order_id = p_id;
  else
    update public.craftsman_reviews as r set reply = clean_reply, replied_at = now() where r.request_id = p_id;
  end if;
end;
$$;

comment on function public.reply_to_review(uuid, text) is
  'a merchant answers the review of an order, or a craftsman that of a request, once and for good. whoever reads the review reads it.';

create type public.review_kind as enum ('store', 'craftsman');

create function public.set_review_hidden(p_kind public.review_kind, p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p_kind is null or p_hidden is null then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;

  if p_kind = 'store' then
    update public.store_reviews as r set is_hidden = p_hidden where r.order_id = p_id;
  else
    update public.craftsman_reviews as r set is_hidden = p_hidden where r.request_id = p_id;
  end if;
  if not found then
    raise exception 'review_not_found' using errcode = 'P0001';
  end if;
end;
$$;

comment on function public.set_review_hidden(public.review_kind, uuid, boolean) is
  'an admin hides a review from customers, or shows it again. its stars count all the same, and whom it is about still reads it.';

create function public.open_service_complaint(p_id uuid, p_kind public.complaint_kind, p_description text, p_photos text[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_photos constant integer := 3;
  is_customer constant boolean := private.has_role('customer');
  clean_description constant text := private.trim_whitespace(p_description);
  photos constant text[] := array(select distinct path from unnest(p_photos) as path where path is not null);
  target public.service_requests;
  new_id uuid;
begin
  if not is_customer and not private.has_role('craftsman') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- a second press waits here for the first one.
  select r.* into target
  from public.service_requests as r
  where r.id = p_id and (select auth.uid()) = case when is_customer then r.customer_id else r.craftsman_id end
  for update;
  if not found then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;

  if p_kind is null or not (
    case when is_customer then p_kind in ('quality', 'delay', 'overcharged', 'other') else p_kind in ('not_paid', 'no_show', 'other') end
  ) then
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
    where c.service_request_id = target.id and c.reporter_id = (select auth.uid()) and c.status = 'open'
  ) then
    raise exception 'complaint_exists' using errcode = 'P0001';
  end if;
  if not private.takes_complaints(target) then
    raise exception 'complaint_closed' using errcode = 'P0001';
  end if;

  insert into public.complaints (reporter_id, service_request_id, kind, description)
  values ((select auth.uid()), target.id, p_kind, clean_description)
  returning id into new_id;
  -- the trigger of the table takes uploaded photos of the caller only.
  insert into public.complaint_photos (complaint_id, photo_path) select new_id, path from unnest(photos) as path;
  return new_id;
end;
$$;

comment on function public.open_service_complaint(uuid, public.complaint_kind, text, text[]) is
  'the customer or the craftsman reports a problem with a request that a craftsman had and that is over, within platform_settings.complaint_hours. each of them one at a time, and the other one does not read it.';

create function private.takes_complaints(p_request public.service_requests)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_request.craftsman_id is not null
    and p_request.closed_at is not null
    and now() <= p_request.closed_at + (select make_interval(hours => s.complaint_hours) from public.platform_settings as s);
$$;

create function public.service_actions(p_id uuid)
returns table (can_review boolean, can_complain boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.customer_id = (select auth.uid())
      and r.status = 'completed'
      and now() <= r.completed_at + (select make_interval(days => s.review_days) from public.platform_settings as s)
      and not exists (select 1 from public.craftsman_reviews as v where v.request_id = r.id),
    private.takes_complaints(r)
      and not exists (
        select 1 from public.complaints as c
        where c.service_request_id = r.id and c.reporter_id = (select auth.uid()) and c.status = 'open'
      )
  from public.service_requests as r
  where r.id = p_id
    and (
      (r.customer_id = (select auth.uid()) and (select private.has_role('customer')))
      or (r.craftsman_id = (select auth.uid()) and (select private.has_role('craftsman')))
    );
$$;

comment on function public.service_actions(uuid) is
  'what the customer or the craftsman can still say about a request. the times are settings that they do not read. review_service and open_service_complaint decide again.';

-- the kinds of an order stay as they were, now that there are others.

create or replace function public.open_complaint(p_order_id uuid, p_kind public.complaint_kind, p_description text, p_photos text[])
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

  -- the others are for drivers and craftsmen, or about them.
  if p_kind is null or p_kind not in ('missing_item', 'wrong_item', 'quality', 'delay', 'other') then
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

grant execute on function public.review_service(uuid, integer, text) to authenticated;
grant execute on function public.reply_to_review(uuid, text) to authenticated;
grant execute on function public.set_review_hidden(public.review_kind, uuid, boolean) to authenticated;
grant execute on function public.open_service_complaint(uuid, public.complaint_kind, text, text[]) to authenticated;
grant execute on function public.service_actions(uuid) to authenticated;
