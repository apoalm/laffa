-- registration: phone lookup, completing an account, and granting the admin role.

-- shared helpers

create function private.has_login(profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users as u
    where u.id = profile_id
      and u.deleted_at is null
  );
$$;

comment on function private.has_login(uuid) is
  'false for a profile that outlived its login. a definer, because service_role may not read auth.users.';

create function private.trim_whitespace(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(
    value,
    E'\t\n\u000B\f\r \u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF'
  );
$$;

comment on function private.trim_whitespace(text) is
  'removes the same characters as trim() in javascript, so the forms and the database agree.';

-- phone lookup

-- not text: the data api lets a caller cast the result (?select=pgrst_scalar::integer). casting text fails after
-- the call, with the answer in the error, and the rollback uncounts the call. an enum has no direct cast to integer.
-- this does not cover a cast through a json path (->>0::integer), which still turns the answer into text.
create type public.phone_state as enum ('new', 'registered');

create table private.phone_status_requests (
  ip inet not null,
  requested_at timestamptz not null default now()
);

-- the first is for counting one ip, the second for removing expired rows of every ip.
create index phone_status_requests_ip_requested_at_idx
on private.phone_status_requests (ip, requested_at);
create index phone_status_requests_requested_at_idx
on private.phone_status_requests (requested_at);

comment on table private.phone_status_requests is
  'rate limit counter of public.phone_status, and only that function touches it. ipv6 is stored as its /64 network. expired rows are removed by later calls.';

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

create function private.phone_status_count(caller_ip inet, since timestamptz)
returns bigint
language sql
stable
set search_path = ''
as $$
  select count(*)
  from private.phone_status_requests as r
  where r.ip = caller_ip
    and r.requested_at > since;
$$;

create function public.phone_status(p_phone text)
returns public.phone_state
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_requests constant integer := 60;
  max_cleanup constant integer := 100;
  window_start constant timestamptz := now() - interval '10 minutes';
  caller_ip constant inet := private.request_ip();
begin
  if p_phone is null or p_phone !~ '^\+201[0125][0-9]{8}$' then
    raise exception 'invalid_phone' using errcode = 'P0001';
  end if;

  if caller_ip is not null then
    -- an ip that is already over the limit does not get to wait for the lock.
    if private.phone_status_count(caller_ip, window_start) >= max_requests then
      raise exception 'too_many_requests' using errcode = 'P0001';
    end if;

    -- parallel calls from one ip wait here, otherwise they would all read the same count.
    perform pg_advisory_xact_lock(hashtextextended('phone_status:' || caller_ip::text, 0));

    if private.phone_status_count(caller_ip, window_start) >= max_requests then
      raise exception 'too_many_requests' using errcode = 'P0001';
    end if;

    insert into private.phone_status_requests (ip) values (caller_ip);
  end if;

  -- expired rows of every ip, so visitors' ips are not kept. calls from other ips hold other locks,
  -- so rows they are deleting are skipped. array() runs the subquery once, which keeps the limit exact.
  delete from private.phone_status_requests as r
  where r.ctid = any (array(
    select expired.ctid
    from private.phone_status_requests as expired
    where expired.requested_at <= window_start
    order by expired.requested_at
    limit max_cleanup
    for update skip locked
  ));

  -- without a login the phone is free to register again.
  if exists (
    select 1
    from public.profiles as p
    where p.phone = p_phone
      and p.status <> 'incomplete'
      and private.has_login(p.id)
  ) then
    return 'registered'::public.phone_state;
  end if;

  return 'new'::public.phone_state;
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
  clean_name constant text := private.trim_whitespace(p_full_name);
  clean_code constant text := upper(private.trim_whitespace(p_invite_code));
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

  -- every account is reached by its phone, so one without a phone (an anonymous login) cannot finish.
  if profile.phone is null then
    raise exception 'invalid_phone' using errcode = 'P0001';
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
      and p.status = 'active'
      and private.has_login(p.id);

    if not found then
      raise exception 'invite_code_not_found' using errcode = 'P0001';
    end if;
  end if;

  update public.profiles as p
  set
    full_name = clean_name,
    role = p_role,
    status = case when p_role = 'customer' then 'active' else 'pending' end::public.account_status,
    locale = coalesce(p_locale, p.locale),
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

  if not found or not private.has_login(profile_id) then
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

-- grant_admin runs as service_role and calls has_login. nothing else in private is open to it.
grant usage on schema private to service_role;
grant execute on function private.has_login(uuid) to service_role;
