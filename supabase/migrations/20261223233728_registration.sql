-- registration: phone lookup, completing an account, and granting the admin role.

-- phone lookup

create table private.phone_status_requests (
  ip inet not null,
  requested_at timestamptz not null default now()
);

create index phone_status_requests_ip_requested_at_idx
on private.phone_status_requests (ip, requested_at);

comment on table private.phone_status_requests is
  'rate limit counter of public.phone_status, and only that function touches it. ipv6 is stored as its /64 network.';

alter table private.phone_status_requests enable row level security;

-- cloudflare sets this header, so a client cannot choose its value.
-- null means unknown, and must never be an error.
create function private.request_ip()
returns inet
language plpgsql
stable
set search_path = ''
as $$
declare
  ip inet;
begin
  ip := (current_setting('request.headers', true)::jsonb ->> 'cf-connecting-ip')::inet;
  -- one ipv6 customer gets a whole /64, so a single address would be no limit.
  return case family(ip)
    when 4 then set_masklen(ip, 32)
    when 6 then network(set_masklen(ip, 64))::inet
  end;
exception
  when data_exception then
    return null;
end;
$$;

create function public.phone_status(p_phone text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_requests constant integer := 60;
  time_window constant interval := interval '10 minutes';
  caller_ip constant inet := private.request_ip();
begin
  if p_phone is null or p_phone !~ '^\+201[0125][0-9]{8}$' then
    raise exception 'invalid_phone' using errcode = 'P0001';
  end if;

  if caller_ip is not null then
    -- parallel calls from one ip wait here, otherwise they would all read the same count.
    perform pg_advisory_xact_lock(hashtextextended('phone_status:' || caller_ip::text, 0));

    delete from private.phone_status_requests as r
    where r.ip = caller_ip
      and r.requested_at <= now() - time_window;

    if (select count(*) from private.phone_status_requests as r where r.ip = caller_ip) >= max_requests then
      raise exception 'too_many_requests' using errcode = 'P0001';
    end if;

    insert into private.phone_status_requests (ip) values (caller_ip);
  end if;

  -- a profile outlives its login. without the login the phone is free to register again.
  if exists (
    select 1
    from public.profiles as p
    join auth.users as u on u.id = p.id
    where p.phone = p_phone
      and p.status <> 'incomplete'
  ) then
    return 'registered';
  end if;

  return 'new';
end;
$$;

comment on function public.phone_status(text) is
  'new or registered, for the first login step. guests may call it, so it is limited to 60 calls per 10 minutes per ip.';

-- completing an account

create function public.complete_registration(
  p_full_name text,
  p_role public.app_role,
  p_locale public.app_locale,
  p_invite_code text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- \s also covers tabs and line breaks, which btrim keeps.
  clean_name constant text := regexp_replace(p_full_name, '^\s+|\s+$', '', 'g');
  clean_code constant text := upper(regexp_replace(p_invite_code, '^\s+|\s+$', '', 'g'));
  profile public.profiles;
  inviter_id uuid;
begin
  -- the lock makes a second parallel call wait, then see the finished account.
  select p.* into profile
  from public.profiles as p
  where p.id = (select auth.uid())
  for update;

  if not found then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  if profile.status <> 'incomplete' then
    raise exception 'already_registered' using errcode = 'P0001';
  end if;

  -- a list of what is allowed, so a role added later stays closed.
  if p_role is null or p_role not in ('customer', 'merchant', 'driver', 'craftsman') then
    raise exception 'role_not_allowed' using errcode = 'P0001';
  end if;

  if clean_name is null or char_length(clean_name) not between 2 and 80 then
    raise exception 'name_invalid' using errcode = 'P0001';
  end if;

  -- partners have no invite reward, so their code is ignored.
  if p_role = 'customer' and clean_code <> '' then
    select p.id into inviter_id
    from public.profiles as p
    where p.invite_code = clean_code
      and p.id <> profile.id
      and p.role = 'customer'
      and p.status = 'active';

    if not found then
      raise exception 'invite_code_not_found' using errcode = 'P0001';
    end if;
  end if;

  update public.profiles as p
  set
    full_name = clean_name,
    role = p_role,
    status = case when p_role = 'customer' then 'active' else 'pending' end::public.account_status,
    locale = p_locale,
    invited_by = inviter_id
  where p.id = profile.id
  returning p.* into profile;

  return profile;
end;
$$;

comment on function public.complete_registration(text, public.app_role, public.app_locale, text) is
  'finishes the account of the caller, once. customers become active, partners wait for approval as pending.';

-- granting the admin role

-- runs with the privileges of service_role, which already include updating role and status.
create function public.grant_admin(p_phone text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  profile_id uuid;
  current_status public.account_status;
begin
  if p_phone is null or p_phone !~ '^\+201[0125][0-9]{8}$' then
    raise exception 'invalid_phone' using errcode = 'P0001';
  end if;

  select p.id, p.status into profile_id, current_status
  from public.profiles as p
  where p.phone = p_phone
  for update;

  if not found then
    raise exception 'profile_not_found' using errcode = 'P0001';
  end if;

  if current_status = 'incomplete' then
    raise exception 'registration_incomplete' using errcode = 'P0001';
  end if;

  update public.profiles as p
  set role = 'admin', status = 'active'
  where p.id = profile_id;
end;
$$;

comment on function public.grant_admin(text) is
  'makes a registered account an active admin, whatever its role and status were. called by scripts/grant-admin.mjs.';

-- privileges

grant execute on function public.phone_status(text) to anon, authenticated;
grant execute on function public.complete_registration(text, public.app_role, public.app_locale, text) to authenticated;
grant execute on function public.grant_admin(text) to service_role;
