-- rules for what admins manage: names in links, centers that are open, the type of a section, and the order of lists.

-- slugs. admins write names only.

create function private.set_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  taken boolean;
  n integer := 1;
begin
  if new.slug <> '' then
    return new;
  end if;

  base := btrim(regexp_replace(lower(new.name_en), '[^a-z0-9]+', '-', 'g'), '-');
  -- a name without a latin letter or digit.
  if base = '' then
    base := 'item';
  end if;

  new.slug := base;
  loop
    execute format('select exists (select 1 from %I.%I where slug = $1)', tg_table_schema, tg_table_name)
    into taken using new.slug;
    exit when not taken;
    n := n + 1;
    new.slug := base || '-' || n;
  end loop;
  return new;
end;
$$;

comment on function private.set_slug() is 'makes the slug of a new row from its english name, unless it has one.';

alter table public.governorates alter column slug set default '';
alter table public.centers alter column slug set default '';
alter table public.sections alter column slug set default '';
alter table public.trades alter column slug set default '';

create trigger set_slug before insert on public.governorates for each row execute function private.set_slug();
create trigger set_slug before insert on public.centers for each row execute function private.set_slug();
create trigger set_slug before insert on public.sections for each row execute function private.set_slug();
create trigger set_slug before insert on public.trades for each row execute function private.set_slug();

-- an open center has an open zone, or nobody could order there.

create function private.guard_center_opening()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.zones as z where z.center_id = new.id and z.is_active) then
    raise exception 'center_needs_zone' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create function private.guard_last_zone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  center_status public.center_status;
begin
  -- the lock makes two admins who close the last two zones take turns. it does not ask for the status first:
  -- another admin may be opening this center right now, and this transaction would not see that yet.
  select c.status into center_status from public.centers as c where c.id = old.center_id for no key update;

  if center_status = 'active'
    and not exists (select 1 from public.zones as z where z.center_id = old.center_id and z.is_active)
  then
    raise exception 'center_needs_zone' using errcode = 'P0001';
  end if;
  return null;
end;
$$;

comment on function private.guard_last_zone() is
  'runs after a zone closed, moved or was deleted. an open center keeps at least one open zone.';

create trigger guard_new_center before insert on public.centers
for each row when (new.status = 'active') execute function private.guard_center_opening();
create trigger guard_center_opening before update of status on public.centers
for each row when (new.status = 'active' and old.status <> 'active') execute function private.guard_center_opening();
create trigger guard_last_zone after update of is_active, center_id on public.zones
for each row when (old.is_active and (not new.is_active or new.center_id <> old.center_id))
execute function private.guard_last_zone();
create trigger guard_deleted_zone after delete on public.zones
for each row when (old.is_active) execute function private.guard_last_zone();

-- stores depend on the kind of their section, and links on its slug, so both stay as they were created.

revoke update on public.sections from authenticated;
grant update (name_ar, name_en, icon, color, image_path, is_returnable, position, is_active) on public.sections to authenticated;

-- order

create type public.ordered_list as enum ('sections', 'trades', 'banners');

create function public.reorder(p_list public.ordered_list, p_ids bigint[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select private.has_role('admin')) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  case p_list
    when 'sections' then
      update public.sections as t set position = o.position
      from unnest(p_ids) with ordinality as o (id, position)
      where t.id = o.id and t.position <> o.position;
    when 'trades' then
      update public.trades as t set position = o.position
      from unnest(p_ids) with ordinality as o (id, position)
      where t.id = o.id and t.position <> o.position;
    when 'banners' then
      update public.banners as t set position = o.position
      from unnest(p_ids) with ordinality as o (id, position)
      where t.id = o.id and t.position <> o.position;
  end case;
end;
$$;

comment on function public.reorder(public.ordered_list, bigint[]) is
  'an admin saves the order of a whole list at once. an id that does not exist any more is ignored.';

grant execute on function public.reorder(public.ordered_list, bigint[]) to authenticated;
