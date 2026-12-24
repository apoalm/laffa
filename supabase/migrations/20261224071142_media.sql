-- media: a record of every file on bunny.net, and who may upload what.

create type public.media_kind as enum (
  'store_logo', 'store_cover', 'product_image', 'section_image', 'trade_image', 'banner_image', 'craftsman_photo',
  'id_card', 'selfie', 'prescription', 'topup_receipt', 'complaint_photo', 'service_photo'
);

create table public.media (
  path text primary key,
  kind public.media_kind not null,
  is_private boolean not null generated always as (
    kind in ('id_card', 'selfie', 'prescription', 'topup_receipt', 'complaint_photo', 'service_photo')
  ) stored,
  owner_id uuid not null references public.profiles (id),
  content_type text not null,
  size_bytes integer not null check (size_bytes between 1 and 5242880),
  created_at timestamptz not null default now(),
  uploaded_at timestamptz
);

create index media_owner_id_created_at_idx on public.media (owner_id, created_at);

comment on table public.media is
  'one row for each file on bunny.net. other tables point to path, so a row holds the path itself and never a full link.';
comment on column public.media.uploaded_at is
  'null until the file has reached bunny.net. a file without it cannot be linked to anything.';

alter table public.media enable row level security;

-- functions

create function private.may_upload(
  p_kind public.media_kind,
  p_role public.app_role,
  p_status public.account_status
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- no else: a kind that is added later stays closed.
  select coalesce(
    case
      when p_kind in ('store_logo', 'store_cover', 'product_image') then p_role in ('merchant', 'admin') and p_status = 'active'
      when p_kind in ('id_card', 'selfie')
        then p_role in ('driver', 'craftsman') and p_status in ('pending', 'rejected', 'active')
      when p_kind = 'craftsman_photo' then p_role = 'craftsman' and p_status in ('pending', 'rejected', 'active')
      when p_kind in ('prescription', 'service_photo') then p_role = 'customer' and p_status = 'active'
      when p_kind = 'complaint_photo' then p_role in ('customer', 'driver', 'craftsman') and p_status = 'active'
      when p_kind = 'topup_receipt' then p_role in ('merchant', 'driver', 'craftsman') and p_status = 'active'
      when p_kind in ('section_image', 'trade_image', 'banner_image') then p_role = 'admin' and p_status = 'active'
    end,
    false
  );
$$;

create function public.create_media(p_kind public.media_kind, p_content_type text, p_size_bytes integer)
returns public.media
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_uploads constant integer := 300;
  caller_id constant uuid := (select auth.uid());
  extension constant text := case p_content_type
    when 'image/jpeg' then 'jpg'
    when 'image/png' then 'png'
    when 'image/webp' then 'webp'
  end;
  caller public.profiles;
  file public.media;
begin
  select p.* into caller from public.profiles as p where p.id = caller_id and p.deleted_at is null;
  if not found then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  if not private.may_upload(p_kind, caller.role, caller.status) then
    raise exception 'media_not_allowed' using errcode = 'P0001';
  end if;

  -- an empty file is no image.
  if extension is null or p_size_bytes < 1 then
    raise exception 'file_type_not_supported' using errcode = 'P0001';
  end if;

  if p_size_bytes is null or p_size_bytes > 5242880 then
    raise exception 'file_too_large' using errcode = 'P0001';
  end if;

  -- parallel calls of one account wait here, otherwise they would all read the same count.
  perform pg_advisory_xact_lock(hashtextextended('create_media:' || caller_id::text, 0));

  if (
    select count(*) from public.media as m
    where m.owner_id = caller_id and m.created_at > now() - interval '1 hour'
  ) >= max_uploads then
    raise exception 'too_many_uploads' using errcode = 'P0001';
  end if;

  insert into public.media (path, kind, owner_id, content_type, size_bytes)
  values (p_kind::text || '/' || gen_random_uuid()::text || '.' || extension, p_kind, caller_id, p_content_type, p_size_bytes)
  returning * into file;

  return file;
end;
$$;

comment on function public.create_media(public.media_kind, text, integer) is
  'first step of an upload: checks the caller and reserves a path. the upload-media edge function calls it with the token of the user.';

create function public.confirm_media(p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.media as m
  set uploaded_at = coalesce(m.uploaded_at, now())
  where m.path = p_path;

  if not found then
    raise exception 'media_not_found' using errcode = 'P0001';
  end if;
end;
$$;

comment on function public.confirm_media(text) is
  'last step of an upload: the file is on bunny.net. only the upload-media edge function calls it.';

create function private.check_media()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_path constant text := to_jsonb(new) ->> tg_argv[0];
begin
  -- without a session the writer is a migration or a scheduled job.
  if new_path is null or (select auth.uid()) is null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if to_jsonb(old) ->> tg_argv[0] = new_path then
      return new;
    end if;
  end if;

  if not exists (
    select 1
    from public.media as m
    where m.path = new_path
      and (m.owner_id = (select auth.uid()) or (select private.has_role('admin')))
      and m.kind = tg_argv[1]::public.media_kind
      and m.uploaded_at is not null
  ) then
    raise exception 'media_not_allowed' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function private.check_media() is
  'trigger with two arguments, a column and a media kind. the column takes only an uploaded file of that kind, which belongs to the caller unless the caller is an admin.';

-- privileges

grant select on public.media to authenticated;
grant execute on function public.create_media(public.media_kind, text, integer) to authenticated;
grant execute on function public.confirm_media(text) to service_role;

-- policies

create policy "read own files, or all as admin"
on public.media for select
to authenticated
using (owner_id = (select auth.uid()) or (select private.has_role('admin')));
