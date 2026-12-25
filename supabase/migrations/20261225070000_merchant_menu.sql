-- a merchant saves an item with all its options at once, orders the menu, and sets the hours of the store.
-- these functions run with the rights of the caller, so rls still decides what they reach.

-- items that need a prescription

alter table public.sections
  add column allows_prescription boolean not null default false,
  add constraint sections_prescriptions_are_for_products check (kind = 'products' or not allows_prescription);
comment on column public.sections.allows_prescription is
  'merchants of the section can mark an item as needing a prescription. for pharmacies.';
update public.sections set allows_prescription = true where slug = 'pharmacies';
grant update (allows_prescription) on public.sections to authenticated;

create function private.guard_prescription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.stores as s
    join public.sections as sec on sec.id = s.section_id
    where s.id = new.store_id and sec.allows_prescription
  ) then
    raise exception 'prescription_not_allowed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger guard_prescription before insert or update of requires_prescription on public.products
for each row when (new.requires_prescription) execute function private.guard_prescription();

-- the menu

create function public.save_product(
  p_id uuid,
  p_updated_at timestamptz,
  p_category_id uuid,
  p_name text,
  p_name_en text,
  p_description text,
  p_image_path text,
  p_sale_unit public.sale_unit,
  p_price_cents integer,
  p_is_available boolean,
  p_requires_prescription boolean,
  p_groups jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  max_groups constant integer := 10;
  max_options constant integer := 30;
  my_store constant uuid := private.my_store_id();
  clean_name constant text := private.trim_whitespace(p_name);
  clean_name_en constant text := nullif(private.trim_whitespace(p_name_en), '');
  clean_description constant text := nullif(private.trim_whitespace(p_description), '');
  groups constant jsonb := coalesce(p_groups, '[]');
  old public.products;
  saved_id uuid;
  saved_group_id uuid;
  next_position integer;
  one_group record;
  one_option record;
begin
  if my_store is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  -- everything is checked before anything is written.
  if p_sale_unit is null or (p_id is not null and (p_groups is null or p_updated_at is null)) then
    raise exception 'item_changed' using errcode = 'P0001';
  end if;
  if clean_name is null or char_length(clean_name) not between 1 and 100 or char_length(clean_name_en) > 100 then
    raise exception 'item_name_invalid' using errcode = 'P0001';
  end if;
  if char_length(clean_description) > 500 then
    raise exception 'text_too_long' using errcode = 'P0001';
  end if;
  if p_price_cents is null or p_price_cents < 1 then
    raise exception 'price_invalid' using errcode = 'P0001';
  end if;

  if jsonb_array_length(groups) > max_groups then
    raise exception 'too_many_options' using errcode = 'P0001';
  end if;
  for one_group in
    select g.name, g.name_en, g.min_select, g.max_select, coalesce(g.options, '[]') as options
    from jsonb_to_recordset(groups) as g (name text, name_en text, min_select integer, max_select integer, options jsonb)
  loop
    if private.trim_whitespace(one_group.name) is null
      or char_length(private.trim_whitespace(one_group.name)) not between 1 and 60
      or char_length(private.trim_whitespace(one_group.name_en)) > 60
    then
      raise exception 'label_invalid' using errcode = 'P0001';
    end if;
    if jsonb_array_length(one_group.options) = 0 then
      raise exception 'options_missing' using errcode = 'P0001';
    end if;
    if jsonb_array_length(one_group.options) > max_options then
      raise exception 'too_many_options' using errcode = 'P0001';
    end if;
    if one_group.max_select is null
      or one_group.min_select is null
      or one_group.max_select not between 1 and jsonb_array_length(one_group.options)
      or one_group.min_select not between 0 and one_group.max_select
    then
      raise exception 'options_limit_invalid' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from jsonb_to_recordset(one_group.options) as o (name text, name_en text)
      where private.trim_whitespace(o.name) is null
        or char_length(private.trim_whitespace(o.name)) not between 1 and 60
        or char_length(private.trim_whitespace(o.name_en)) > 60
    ) then
      raise exception 'label_invalid' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from jsonb_to_recordset(one_group.options) as o (price_cents integer)
      where o.price_cents is null or o.price_cents < 0
    ) then
      raise exception 'price_invalid' using errcode = 'P0001';
    end if;
  end loop;

  if p_id is not null then
    -- the lock makes a second save of the same item wait for this one.
    select p.* into old from public.products as p where p.id = p_id and p.store_id = my_store for update;
    if not found then
      if exists (select 1 from public.products as p where p.id = p_id) then
        raise exception 'not_allowed' using errcode = 'P0001';
      end if;
      raise exception 'item_changed' using errcode = 'P0001';
    end if;
    -- another device saved it after this form was opened. saving now would undo that without a word.
    if old.updated_at <> p_updated_at then
      raise exception 'item_changed' using errcode = 'P0001';
    end if;
  end if;

  if not exists (select 1 from public.store_categories as c where c.id = p_category_id and c.store_id = my_store) then
    raise exception 'choice_required' using errcode = 'P0001';
  end if;

  if old.category_id = p_category_id then
    next_position := old.position;
  else
    select coalesce(max(p.position), 0) + 1 into next_position
    from public.products as p
    where p.store_id = my_store and p.category_id = p_category_id;
  end if;

  if p_id is null then
    insert into public.products (
      store_id, category_id, name, name_en, description, image_path, sale_unit, price_cents, is_available,
      requires_prescription, position
    )
    values (
      my_store, p_category_id, clean_name, clean_name_en, clean_description, p_image_path, p_sale_unit, p_price_cents,
      coalesce(p_is_available, true), coalesce(p_requires_prescription, false), next_position
    )
    returning id into saved_id;
  else
    saved_id := p_id;
    update public.products as p
    set
      category_id = p_category_id,
      name = clean_name,
      name_en = clean_name_en,
      description = clean_description,
      image_path = p_image_path,
      sale_unit = p_sale_unit,
      price_cents = p_price_cents,
      is_available = coalesce(p_is_available, true),
      requires_prescription = coalesce(p_requires_prescription, false),
      position = next_position
    where p.id = saved_id;
  end if;

  -- what stays keeps its id: carts on the phones of customers point to it.
  delete from public.product_option_groups as g
  where g.product_id = saved_id
    and not exists (select 1 from jsonb_to_recordset(groups) as kept (id uuid) where kept.id = g.id);

  for one_group in
    select g.id, g.name, g.name_en, g.min_select, g.max_select, g.options, row_number() over () as position
    from jsonb_to_recordset(groups) as g (id uuid, name text, name_en text, min_select smallint, max_select smallint, options jsonb)
  loop
    if one_group.id is null then
      insert into public.product_option_groups (store_id, product_id, name, name_en, min_select, max_select, position)
      values (
        my_store, saved_id, private.trim_whitespace(one_group.name), nullif(private.trim_whitespace(one_group.name_en), ''),
        one_group.min_select, one_group.max_select, one_group.position
      )
      returning id into saved_group_id;
    else
      update public.product_option_groups as g
      set
        name = private.trim_whitespace(one_group.name),
        name_en = nullif(private.trim_whitespace(one_group.name_en), ''),
        min_select = one_group.min_select,
        max_select = one_group.max_select,
        position = one_group.position
      where g.id = one_group.id and g.product_id = saved_id
      returning g.id into saved_group_id;
      if not found then
        raise exception 'item_changed' using errcode = 'P0001';
      end if;
    end if;

    delete from public.product_options as o
    where o.group_id = saved_group_id
      and not exists (select 1 from jsonb_to_recordset(one_group.options) as kept (id uuid) where kept.id = o.id);

    for one_option in
      select o.id, o.name, o.name_en, o.price_cents, o.is_available, row_number() over () as position
      from jsonb_to_recordset(one_group.options) as o (id uuid, name text, name_en text, price_cents integer, is_available boolean)
    loop
      if one_option.id is null then
        insert into public.product_options (store_id, group_id, name, name_en, price_cents, is_available, position)
        values (
          my_store, saved_group_id, private.trim_whitespace(one_option.name),
          nullif(private.trim_whitespace(one_option.name_en), ''), one_option.price_cents,
          coalesce(one_option.is_available, true), one_option.position
        );
      else
        update public.product_options as o
        set
          name = private.trim_whitespace(one_option.name),
          name_en = nullif(private.trim_whitespace(one_option.name_en), ''),
          price_cents = one_option.price_cents,
          is_available = coalesce(one_option.is_available, true),
          position = one_option.position
        where o.id = one_option.id and o.group_id = saved_group_id;
        if not found then
          raise exception 'item_changed' using errcode = 'P0001';
        end if;
      end if;
    end loop;
  end loop;

  return saved_id;
end;
$$;

comment on function public.save_product(
  uuid, timestamptz, uuid, text, text, text, text, public.sale_unit, integer, boolean, boolean, jsonb
) is
  'a merchant adds an item (p_id is null) or changes one, with all its options: [{"id"?, "name", "name_en"?, "min_select", "max_select", "options": [{"id"?, "name", "name_en"?, "price_cents", "is_available"}]}]. what is not in p_groups is deleted. p_updated_at is when the item last changed as the form read it, so that two devices cannot undo each other.';

create type public.menu_list as enum ('categories', 'products');

create function public.reorder_menu(p_list public.menu_list, p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  my_store constant uuid := private.my_store_id();
begin
  if my_store is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  case p_list
    when 'categories' then
      update public.store_categories as t set position = o.position
      from unnest(p_ids) with ordinality as o (id, position)
      where t.id = o.id and t.store_id = my_store and t.position <> o.position;
    when 'products' then
      update public.products as t set position = o.position
      from unnest(p_ids) with ordinality as o (id, position)
      where t.id = o.id and t.store_id = my_store and t.position <> o.position;
  end case;
end;
$$;

comment on function public.reorder_menu(public.menu_list, uuid[]) is
  'a merchant saves the order of the categories, or of the items of one category. an id that is not theirs is ignored.';

-- hours

create function public.save_store_hours(p_hours jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  my_store constant uuid := private.my_store_id();
begin
  if my_store is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;

  if p_hours is null then
    raise exception 'hours_invalid' using errcode = 'P0001';
  end if;

  -- two devices that save at once take turns, or their days would mix.
  perform 1 from public.stores as s where s.id = my_store for update;

  begin
    delete from public.store_hours as h where h.store_id = my_store;
    insert into public.store_hours (store_id, weekday, opens_at, closes_at)
    select my_store, h.weekday, h.opens_at, h.closes_at
    from jsonb_to_recordset(p_hours) as h (weekday smallint, opens_at time, closes_at time);
  exception
    -- a missing time, a day twice or one that does not exist, and a time that is none.
    when not_null_violation or unique_violation or check_violation or data_exception then
      raise exception 'hours_invalid' using errcode = 'P0001';
  end;
end;
$$;

comment on function public.save_store_hours(jsonb) is
  'a merchant sets the whole week: [{"weekday": 0, "opens_at": "13:00", "closes_at": "00:00"}]. a day that is missing is a day off.';

grant execute on function public.save_product(
  uuid, timestamptz, uuid, text, text, text, text, public.sale_unit, integer, boolean, boolean, jsonb
) to authenticated;
grant execute on function public.reorder_menu(public.menu_list, uuid[]) to authenticated;
grant execute on function public.save_store_hours(jsonb) to authenticated;

-- the name of an account

create function private.guard_profile_name()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- the server itself, and an account that is being deleted, may.
  if old.id = (select auth.uid()) and new.deleted_at is null then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

comment on function private.guard_profile_name() is
  'an admin decides about the name they read, so partners do not change it while they wait, are rejected or are suspended.';

create trigger guard_name before update of full_name on public.profiles
for each row when (
  old.full_name is distinct from new.full_name and old.status in ('pending', 'rejected', 'suspended')
) execute function private.guard_profile_name();
