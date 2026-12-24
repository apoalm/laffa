-- what admins decide about partners: approving, terms and suspending.

-- the list of registrations is sorted by it, both ways.
create index partner_applications_submitted_at_idx on public.partner_applications (submitted_at);

create function private.free_period_end()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  -- the end of the day in cairo, so the date that admins and partners read is the last free day.
  select case when s.free_months > 0 then
    ((now() at time zone 'Africa/Cairo')::date + make_interval(months => s.free_months, days => 1)) at time zone 'Africa/Cairo'
  end
  from public.platform_settings as s;
$$;

comment on function private.free_period_end() is 'when a free period that starts now ends, or null if there is none.';

create function public.review_partner(
  p_profile_id uuid,
  p_submitted_at timestamptz,
  p_approve boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_reason constant text := private.trim_whitespace(p_reason);
  partner public.profiles;
  application public.partner_applications;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- the lock makes a second review, or a new application, wait for this one.
  select p.* into partner
  from public.profiles as p
  where p.id = p_profile_id and p.role in ('merchant', 'driver', 'craftsman') and p.deleted_at is null
  for update;
  if not found then
    raise exception 'partner_not_found' using errcode = 'P0001';
  end if;

  select a.* into application from public.partner_applications as a where a.profile_id = partner.id;
  if not found then
    raise exception 'partner_not_found' using errcode = 'P0001';
  end if;

  -- the admin decides about what they saw, and only once.
  if p_approve is null
    or partner.status <> 'pending'
    or application.reviewed_at is not null
    or application.submitted_at is distinct from p_submitted_at
  then
    raise exception 'application_changed' using errcode = 'P0001';
  end if;

  if not p_approve and (clean_reason is null or char_length(clean_reason) not between 3 and 300) then
    raise exception 'reason_invalid' using errcode = 'P0001';
  end if;

  update public.partner_applications as a
  set
    reviewed_at = now(),
    reviewed_by = (select auth.uid()),
    rejection_reason = case when not p_approve then clean_reason end
  where a.profile_id = partner.id;

  update public.profiles as p
  set status = case when p_approve then 'active' else 'rejected' end::public.account_status
  where p.id = partner.id;

  if p_approve and partner.role = 'driver' then
    update public.drivers as d set free_until = private.free_period_end() where d.profile_id = partner.id;
  elsif p_approve and partner.role = 'craftsman' then
    insert into public.craftsman_subscriptions (craftsman_id, status, ends_at)
    values (partner.id, 'trial', coalesce(private.free_period_end(), now()));
  end if;
end;
$$;

comment on function public.review_partner(uuid, timestamptz, boolean, text) is
  'an admin approves or rejects an application. p_submitted_at is the time of the application they saw. approving starts the free period.';

create function public.set_partner_terms(
  p_profile_id uuid,
  p_center_id bigint,
  p_zone_id bigint default null,
  p_commission_bps integer default null,
  p_free_until timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  partner public.profiles;
  store public.stores;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select p.* into partner
  from public.profiles as p
  where p.id = p_profile_id
    and p.role in ('merchant', 'driver', 'craftsman')
    and p.status in ('active', 'suspended')
    and p.deleted_at is null
  for update;
  if not found then
    raise exception 'partner_not_found' using errcode = 'P0001';
  end if;

  -- a hidden center is fine: an admin prepares it before it opens.
  if not exists (select 1 from public.centers as c where c.id = p_center_id) then
    raise exception 'center_not_available' using errcode = 'P0001';
  end if;

  if partner.role = 'merchant' then
    select s.* into store from public.stores as s where s.merchant_id = partner.id for update;
    if not found then
      raise exception 'partner_not_found' using errcode = 'P0001';
    end if;

    -- a zone that closed after the store moved in does not stop the admin from saving the rest.
    if not exists (
      select 1 from public.zones as z
      where z.id = p_zone_id and z.center_id = p_center_id and (z.is_active or z.id = store.zone_id)
    ) then
      raise exception 'zone_not_available' using errcode = 'P0001';
    end if;

    if p_center_id <> store.center_id and not exists (
      select 1 from public.center_sections as cs where cs.center_id = p_center_id and cs.section_id = store.section_id
    ) then
      raise exception 'section_not_available' using errcode = 'P0001';
    end if;

    if p_commission_bps not between 0 and 10000 then
      raise exception 'commission_invalid' using errcode = 'P0001';
    end if;

    update public.stores as s set center_id = p_center_id, zone_id = p_zone_id where s.id = store.id;

    if p_commission_bps is null then
      delete from public.store_terms as t where t.store_id = store.id;
    else
      insert into public.store_terms (store_id, commission_bps)
      values (store.id, p_commission_bps)
      on conflict (store_id) do update set commission_bps = excluded.commission_bps;
    end if;
  elsif partner.role = 'driver' then
    update public.drivers as d
    set center_id = p_center_id, free_until = p_free_until
    where d.profile_id = partner.id;
    if not found then
      raise exception 'partner_not_found' using errcode = 'P0001';
    end if;
  else
    update public.craftsmen as c set center_id = p_center_id where c.profile_id = partner.id;
    if not found then
      raise exception 'partner_not_found' using errcode = 'P0001';
    end if;

    -- a paid month is not a free period. changing one belongs to the wallet, not here.
    if p_free_until is not null then
      update public.craftsman_subscriptions as s
      set ends_at = p_free_until
      where s.craftsman_id = partner.id and s.status = 'trial';
    end if;
    if p_free_until is null or not found then
      raise exception 'date_invalid' using errcode = 'P0001';
    end if;
  end if;
end;
$$;

comment on function public.set_partner_terms(uuid, bigint, bigint, integer, timestamptz) is
  'an admin sets all the terms of a partner at once: the center, and the zone and commission of a store (null is the default one) or the end of the free period.';

create function public.set_account_status(p_profile_id uuid, p_status public.account_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account public.profiles;
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  select p.* into account from public.profiles as p where p.id = p_profile_id and p.deleted_at is null for update;
  if not found then
    raise exception 'partner_not_found' using errcode = 'P0001';
  end if;

  -- a partner who waits for an answer is reviewed instead: this must not become a way around the review.
  if p_status is null
    or p_status not in ('active', 'suspended')
    or account.status not in ('active', 'suspended')
    or account.role = 'admin'
  then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  if account.status = p_status then
    return;
  end if;

  update public.profiles as p set status = p_status where p.id = account.id;

  -- so that nobody who comes back receives work before they say that they are there.
  if p_status = 'suspended' then
    update public.drivers as d set is_available = false where d.profile_id = account.id;
    update public.craftsmen as c set is_available = false where c.profile_id = account.id;
  end if;
end;
$$;

comment on function public.set_account_status(uuid, public.account_status) is
  'an admin suspends an active account, or brings a suspended one back. admins are managed by grant_admin.';

grant execute on function public.review_partner(uuid, timestamptz, boolean, text) to authenticated;
grant execute on function public.set_partner_terms(uuid, bigint, bigint, integer, timestamptz) to authenticated;
grant execute on function public.set_account_status(uuid, public.account_status) to authenticated;
