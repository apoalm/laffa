-- partners send their details and photos, read them back, and send them again after a rejection.

create function public.change_partner_role(p_role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller public.profiles;
begin
  select p.* into caller
  from public.profiles as p
  where p.id = (select auth.uid()) and p.deleted_at is null
  for update;

  if not found then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  if caller.role not in ('merchant', 'driver', 'craftsman')
    or caller.status <> 'pending'
    or exists (select 1 from public.partner_applications as a where a.profile_id = caller.id)
  then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- a list of what is allowed, so a role added later stays closed.
  if p_role is null or p_role not in ('merchant', 'driver', 'craftsman') then
    raise exception 'role_not_allowed' using errcode = 'P0001';
  end if;

  update public.profiles as p set role = p_role where p.id = caller.id;
end;
$$;

comment on function public.change_partner_role(public.app_role) is
  'for a partner who chose the wrong work while registering. only before the first application.';

create function public.submit_partner_application(
  p_center_id bigint,
  p_section_id bigint default null,
  p_zone_id bigint default null,
  p_store_name text default null,
  p_store_phone text default null,
  p_store_address text default null,
  p_trade_ids bigint[] default null,
  p_id_card_front_path text default null,
  p_id_card_back_path text default null,
  p_selfie_path text default null,
  p_photo_path text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name constant text := private.trim_whitespace(p_store_name);
  clean_address constant text := private.trim_whitespace(p_store_address);
  chosen_trades constant bigint[] := array(select distinct t.id from unnest(p_trade_ids) as t (id));
  caller public.profiles;
  has_photos boolean;
begin
  -- the lock makes a review, or a second call, wait for this one.
  select p.* into caller
  from public.profiles as p
  where p.id = (select auth.uid()) and p.deleted_at is null
  for update;

  if not found then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  if caller.role not in ('merchant', 'driver', 'craftsman') or caller.status not in ('pending', 'rejected') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- an admin may be looking at it, so it cannot change now.
  if exists (
    select 1 from public.partner_applications as a where a.profile_id = caller.id and a.reviewed_at is null
  ) then
    raise exception 'application_under_review' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.centers as c where c.id = p_center_id and c.status <> 'hidden') then
    raise exception 'center_not_available' using errcode = 'P0001';
  end if;

  if caller.role = 'merchant' then
    if not exists (
      select 1
      from public.sections as s
      join public.center_sections as cs on cs.section_id = s.id
      where s.id = p_section_id and s.kind = 'products' and s.is_active and cs.center_id = p_center_id
    ) then
      raise exception 'section_not_available' using errcode = 'P0001';
    end if;

    if not exists (
      select 1 from public.zones as z where z.id = p_zone_id and z.center_id = p_center_id and z.is_active
    ) then
      raise exception 'zone_not_available' using errcode = 'P0001';
    end if;

    if clean_name is null or char_length(clean_name) not between 2 and 80 then
      raise exception 'store_name_invalid' using errcode = 'P0001';
    end if;

    if p_store_phone is null or p_store_phone !~ '^\+?[0-9]{3,15}$' then
      raise exception 'store_phone_invalid' using errcode = 'P0001';
    end if;

    if clean_address is null or char_length(clean_address) not between 3 and 200 then
      raise exception 'store_address_invalid' using errcode = 'P0001';
    end if;
  end if;

  if caller.role = 'craftsman' and (
    cardinality(chosen_trades) = 0
    or cardinality(chosen_trades) <> (
      select count(*) from public.trades as t where t.id = any (chosen_trades) and t.is_active
    )
  ) then
    raise exception 'trades_missing' using errcode = 'P0001';
  end if;

  -- a merchant sends no photos. any that come are not kept.
  has_photos := caller.role in ('driver', 'craftsman');
  if has_photos and (
    p_id_card_front_path is null
    or p_id_card_back_path is null
    or p_selfie_path is null
    or (caller.role = 'craftsman' and p_photo_path is null)
  ) then
    raise exception 'photos_missing' using errcode = 'P0001';
  end if;

  -- the triggers of these tables check every photo: whose it is, its kind, and that it arrived.
  if caller.role = 'merchant' then
    insert into public.stores (merchant_id, section_id, center_id, zone_id, name, phone, address)
    values (caller.id, p_section_id, p_center_id, p_zone_id, clean_name, p_store_phone, clean_address)
    on conflict (merchant_id) do update
    set
      section_id = excluded.section_id,
      center_id = excluded.center_id,
      zone_id = excluded.zone_id,
      name = excluded.name,
      phone = excluded.phone,
      address = excluded.address;
  elsif caller.role = 'driver' then
    insert into public.drivers (profile_id, center_id)
    values (caller.id, p_center_id)
    on conflict (profile_id) do update set center_id = excluded.center_id;
  else
    insert into public.craftsmen (profile_id, center_id, photo_path)
    values (caller.id, p_center_id, p_photo_path)
    on conflict (profile_id) do update set center_id = excluded.center_id, photo_path = excluded.photo_path;

    delete from public.craftsman_trades as t where t.craftsman_id = caller.id;
    insert into public.craftsman_trades (craftsman_id, trade_id)
    select caller.id, t.id from unnest(chosen_trades) as t (id);
  end if;

  insert into public.partner_applications (profile_id, id_card_front_path, id_card_back_path, selfie_path, submitted_at)
  values (
    caller.id,
    case when has_photos then p_id_card_front_path end,
    case when has_photos then p_id_card_back_path end,
    case when has_photos then p_selfie_path end,
    now()
  )
  on conflict (profile_id) do update
  set
    id_card_front_path = excluded.id_card_front_path,
    id_card_back_path = excluded.id_card_back_path,
    selfie_path = excluded.selfie_path,
    submitted_at = excluded.submitted_at,
    reviewed_at = null,
    reviewed_by = null,
    rejection_reason = null;

  update public.profiles as p set status = 'pending' where p.id = caller.id and p.status <> 'pending';
end;
$$;

comment on function public.submit_partner_application(
  bigint, bigint, bigint, text, text, text, bigint[], text, text, text, text
) is
  'a partner under review or rejected sends the details of their role. what belongs to another role is ignored. it cannot change again until an admin answers.';

create function public.my_partner_application()
returns table (
  submitted_at timestamptz,
  reviewed_at timestamptz,
  rejection_reason text,
  center_id bigint,
  section_id bigint,
  zone_id bigint,
  store_name text,
  store_phone text,
  store_address text,
  trade_ids bigint[],
  id_card_front_path text,
  id_card_back_path text,
  selfie_path text,
  photo_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    a.submitted_at,
    a.reviewed_at,
    a.rejection_reason,
    coalesce(s.center_id, d.center_id, c.center_id),
    s.section_id,
    s.zone_id,
    s.name,
    s.phone,
    s.address,
    array(select t.trade_id from public.craftsman_trades as t where t.craftsman_id = p.id order by t.trade_id),
    a.id_card_front_path,
    a.id_card_back_path,
    a.selfie_path,
    c.photo_path
  from public.profiles as p
  join public.partner_applications as a on a.profile_id = p.id
  left join public.stores as s on s.merchant_id = p.id and p.role = 'merchant'
  left join public.drivers as d on d.profile_id = p.id and p.role = 'driver'
  left join public.craftsmen as c on c.profile_id = p.id and p.role = 'craftsman'
  where p.id = (select auth.uid())
    and p.role in ('merchant', 'driver', 'craftsman')
    and p.status in ('pending', 'rejected')
    and p.deleted_at is null;
$$;

comment on function public.my_partner_application() is
  'what the caller sent, for the form of a partner who may not work yet: rls opens stores, drivers and craftsmen to active partners only.';

grant execute on function public.change_partner_role(public.app_role) to authenticated;
grant execute on function public.submit_partner_application(
  bigint, bigint, bigint, text, text, text, bigint[], text, text, text, text
) to authenticated;
grant execute on function public.my_partner_application() to authenticated;
