-- photos that nothing points to are deleted from bunny.net, seven days after they were uploaded.
-- the database forgets a file first, so that nothing can point to it while bunny.net deletes it.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table private.media_deletions (
  path text primary key,
  is_private boolean not null,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);

comment on column private.media_deletions.attempts is 'how often bunny.net was asked. files that keep failing wait behind the others.';
comment on table private.media_deletions is
  'files that the database has forgotten and bunny.net may still have. a row leaves when the file is gone.';

alter table private.media_deletions enable row level security;

create function public.take_unused_media(p_limit integer default 200)
returns table (path text, is_private boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  not_used text;
  file_path text;
  file_is_private boolean;
begin
  -- every foreign key to media counts, so a table that is added later needs no change here.
  select coalesce(string_agg(
    format('and not exists (select 1 from %s as t where t.%I = m.path)', c.conrelid::regclass, a.attname), ' '
  ), '')
  into not_used
  from pg_catalog.pg_constraint as c
  join pg_catalog.pg_attribute as a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
  where c.contype = 'f' and c.confrelid = 'public.media'::regclass;

  for file_path, file_is_private in execute format(
    -- a form that is open for days still has its photo.
    $query$
      select m.path, m.is_private from public.media as m
      where m.created_at < now() - interval '7 days' %s
      order by m.created_at limit $1 for update of m skip locked
    $query$, not_used
  ) using p_limit
  loop
    begin
      delete from public.media as m where m.path = file_path;
      insert into private.media_deletions (path, is_private) values (file_path, file_is_private);
    exception when foreign_key_violation then
      -- somebody used the file in this very moment.
      null;
    end;
  end loop;

  return query
  update private.media_deletions as d
  set attempts = d.attempts + 1
  where d.path in (
    select waiting.path from private.media_deletions as waiting
    order by waiting.attempts, waiting.created_at, waiting.path limit p_limit
  )
  returning d.path, d.is_private;
end;
$$;

comment on function public.take_unused_media(integer) is
  'forgets files that nothing uses, and returns those that bunny.net still has to delete. only the delete-unused-media edge function calls it.';

create function public.finish_media_deletions(p_paths text[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.media_deletions as d where d.path = any (p_paths);
$$;

comment on function public.finish_media_deletions(text[]) is 'these files are gone from bunny.net. only the delete-unused-media edge function calls it.';

create function public.configure_media_cleanup(p_url text, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  setting record;
  existing uuid;
begin
  if p_url is null or p_url !~ '^https://[a-z0-9.-]+$' or p_secret is null or char_length(p_secret) < 32 then
    raise exception 'invalid_configuration' using errcode = 'P0001';
  end if;

  for setting in select * from (values ('media_cleanup_url', p_url), ('media_cleanup_secret', p_secret)) as s (name, value) loop
    select v.id into existing from vault.secrets as v where v.name = setting.name;
    if found then
      perform vault.update_secret(existing, setting.value);
    else
      perform vault.create_secret(setting.value, setting.name);
    end if;
  end loop;
end;
$$;

comment on function public.configure_media_cleanup(text, text) is
  'where the daily job finds the edge function of this project, and what it says to be let in. pnpm media:setup calls it.';

create function private.start_media_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  url constant text := (select s.decrypted_secret from vault.decrypted_secrets as s where s.name = 'media_cleanup_url');
  secret constant text := (select s.decrypted_secret from vault.decrypted_secrets as s where s.name = 'media_cleanup_secret');
begin
  -- a project without bunny.net, such as the one in ci.
  if url is null or secret is null then
    return;
  end if;

  -- pg_net keeps the headers in a table until it has sent them. that is why this is not a key of supabase.
  perform net.http_post(
    url := url || '/functions/v1/delete-unused-media',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cleanup-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$$;

comment on function private.start_media_cleanup() is 'the daily job. it only calls the edge function, which does the work.';

grant execute on function public.take_unused_media(integer) to service_role;
grant execute on function public.finish_media_deletions(text[]) to service_role;
grant execute on function public.configure_media_cleanup(text, text) to service_role;

-- at night in cairo.
select cron.schedule('delete-unused-media', '0 2 * * *', 'select private.start_media_cleanup()');
