-- rules for every table and function, in every phase. a failure lists the offending names.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

-- catalog names use collation "C", which pgtap cannot compare with plain text.
create temp view app_relations as
select
  c.oid,
  c.relkind,
  c.relrowsecurity,
  c.reloptions,
  n.nspname as schema,
  format('%I.%I', n.nspname, c.relname) collate "default" as name
from pg_class as c
join pg_namespace as n on n.oid = c.relnamespace
where n.nspname in ('public', 'private')
  and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S')
  and not exists (
    select 1 from pg_depend as d
    where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e'
  );

create temp view app_functions as
select
  p.oid,
  p.prosecdef,
  p.proconfig,
  n.nspname as schema,
  format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) collate "default" as name
from pg_proc as p
join pg_namespace as n on n.oid = p.pronamespace
where n.nspname in ('public', 'private')
  and not exists (
    select 1 from pg_depend as d
    where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
  );

create temp view tables_without_rls as
select name
from app_relations
where relkind in ('r', 'p') and not relrowsecurity;

-- without security_invoker a view skips the rls of its tables.
-- add a view here only when it is meant to do that.
create temp view views_without_security_invoker as
select name
from app_relations
where schema = 'public'
  and relkind = 'v'
  and not exists (
    select 1 from pg_options_to_table(reloptions) as o
    where o.option_name = 'security_invoker' and o.option_value::boolean
  )
  and name <> all (array[]::text[]);

create temp view definers_without_search_path as
select name
from app_functions
where prosecdef
  and not coalesce('search_path=""' = any (proconfig), false);

-- add a function here only when guests are meant to call it.
create temp view unexpected_anon_functions as
select name
from app_functions
where schema = 'public'
  and has_function_privilege('anon', oid, 'execute')
  and name <> all (array[
    'public.phone_status(p_phone text)',
    'public.quote_cart(p_store_id uuid, p_items jsonb, p_zone_id bigint)',
    'public.search_products(p_center_id bigint, p_query text)',
    'public.town_trades(p_center_id bigint)'
  ]);

-- usage on a sequence allows nextval, which writes to it.
create temp view anon_writable_relations as
select name
from app_relations
where case
  when relkind = 'S' then has_sequence_privilege('anon', oid, 'usage, update')
  else has_table_privilege('anon', oid, 'insert, update, delete, truncate')
    or has_any_column_privilege('anon', oid, 'insert, update')
end;

create temp view authenticated_truncatable_tables as
select name
from app_relations
where schema = 'public'
  and relkind <> 'S'
  and has_table_privilege('authenticated', oid, 'truncate');

-- postgres does not index foreign keys by itself. a partial index does not count.
create temp view foreign_keys_without_index as
select format('%s.%s', c.conrelid::regclass, c.conname) collate "default" as name
from pg_constraint as c
where c.contype = 'f'
  and c.connamespace in ('public'::regnamespace, 'private'::regnamespace)
  and not exists (
    select 1 from pg_index as i
    where i.indrelid = c.conrelid
      and i.indpred is null
      and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey
  );

create temp view cents_columns_of_wrong_type as
select format('%s.%I', r.name, a.attname) collate "default" as name
from app_relations as r
join pg_attribute as a on a.attrelid = r.oid
where r.relkind <> 'S'
  and a.attnum > 0
  and not a.attisdropped
  and a.attname like '%\_cents'
  and a.atttypid not in ('integer'::regtype, 'bigint'::regtype);

-- rls does not apply to materialized views.
create temp view materialized_views as
select name from app_relations where schema = 'public' and relkind = 'm';

-- add a table here only when guests are meant to read it.
create temp view unexpected_anon_readable as
select name
from app_relations
where relkind <> 'S'
  and (has_table_privilege('anon', oid, 'select') or has_any_column_privilege('anon', oid, 'select'))
  and name <> all (array[
    'public.app_settings',
    'public.governorates', 'public.centers', 'public.zones',
    'public.sections', 'public.center_sections', 'public.trades',
    'public.stores', 'public.store_hours',
    'public.store_categories', 'public.products', 'public.product_option_groups', 'public.product_options',
    'public.offers', 'public.coupons', 'public.banners', 'public.store_reviews'
  ]);

-- add a table here only when a client writes to it directly. everything else is written by functions.
create temp view unexpected_authenticated_writable as
select name
from app_relations
where relkind <> 'S'
  and (
    has_table_privilege('authenticated', oid, 'insert, update, delete')
    or has_any_column_privilege('authenticated', oid, 'insert, update')
  )
  and name <> all (array[
    'public.app_settings', 'public.platform_settings', 'public.profiles',
    'public.governorates', 'public.centers', 'public.zones',
    'public.sections', 'public.center_sections', 'public.trades',
    'public.drivers', 'public.craftsmen',
    'public.stores', 'public.store_hours', 'public.store_terms',
    'public.store_categories', 'public.products', 'public.product_option_groups', 'public.product_options',
    'public.offers', 'public.coupons', 'public.banners', 'public.customer_addresses', 'public.reward_rules'
  ]);

-- a column that points to media needs the trigger that checks the owner and the kind of the file.
create temp view media_columns_without_check as
select format('%s.%I', c.conrelid::regclass, a.attname) collate "default" as name
from pg_constraint as c
join pg_attribute as a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
where c.contype = 'f'
  and c.confrelid = 'public.media'::regclass
  and not exists (
    select 1 from pg_trigger as t
    where t.tgrelid = c.conrelid
      and t.tgfoid = 'private.check_media()'::regprocedure
      and split_part(encode(t.tgargs, 'escape'), '\000', 1) = a.attname
      -- before insert or update, for each row.
      and t.tgtype & 23 = 23
  );

-- take_unused_media looks at the first column of a key, and relies on the key to refuse the deletion.
create temp view media_keys_the_cleanup_misses as
select format('%s.%s', c.conrelid::regclass, c.conname) collate "default" as name
from pg_constraint as c
where c.contype = 'f'
  and c.confrelid = 'public.media'::regclass
  and (cardinality(c.conkey) > 1 or c.confdeltype not in ('a', 'r'));

select is_empty('select * from media_keys_the_cleanup_misses', 'no file that is in use can be deleted');
select is_empty('select * from media_columns_without_check', 'every column with a file checks it');
select is_empty('select * from foreign_keys_without_index', 'every foreign key has an index');
select is_empty('select * from cents_columns_of_wrong_type', 'every amount is an integer or a bigint');
select is_empty('select * from materialized_views', 'public has no materialized view');
select is_empty('select * from unexpected_anon_readable', 'anon reads only the listed tables');
select is_empty('select * from unexpected_authenticated_writable', 'authenticated writes only to the listed tables');
select is_empty('select * from tables_without_rls', 'every table in public and private has rls');
select is_empty('select * from views_without_security_invoker', 'every view in public has security_invoker, unless listed');
select is_empty('select * from definers_without_search_path', 'every security definer function has an empty search_path');
select is_empty('select * from unexpected_anon_functions', 'anon executes only the listed functions in public');
select is_empty('select * from anon_writable_relations', 'anon cannot write to any table or sequence in public and private');
select is_empty('select * from authenticated_truncatable_tables', 'authenticated cannot truncate any table in public');

-- new objects start closed, so a missing grant fails here and not only on the hosted project.
create table public.guard_probe (id integer);
create sequence public.guard_probe_seq;
create function public.guard_probe() returns integer language sql security definer as 'select 1';

create temp view api_roles as
select unnest(array['anon', 'authenticated', 'service_role']) as role;

select is_empty(
  $$select role from api_roles
    where has_table_privilege(role, 'public.guard_probe', 'select, insert, update, delete, truncate, references, trigger')$$,
  'a new table grants nothing to anon, authenticated or service_role'
);
select is_empty(
  $$select role from api_roles
    where has_sequence_privilege(role, 'public.guard_probe_seq', 'usage, select, update')$$,
  'a new sequence grants nothing to anon, authenticated or service_role'
);
select is_empty(
  $$select role from api_roles where has_function_privilege(role, 'public.guard_probe()', 'execute')$$,
  'a new function is not executable by anon, authenticated or service_role'
);

-- the guards catch a careless migration.
create table private.guard_probe (id integer);
create sequence private.guard_probe_seq;
create view public.guard_probe_view as select id from public.guard_probe;
create view public.guard_probe_safe_view with (security_invoker = true) as select id from public.guard_probe;
grant insert (id) on public.guard_probe to anon;
grant insert on private.guard_probe to anon;
grant usage on sequence public.guard_probe_seq to anon;
grant update on sequence private.guard_probe_seq to anon;
grant truncate on public.guard_probe to authenticated;
grant execute on function public.guard_probe() to anon;

select results_eq(
  'select * from tables_without_rls order by name',
  array['private.guard_probe', 'public.guard_probe'], 'guard catches tables without rls'
);
select results_eq(
  'select * from views_without_security_invoker',
  array['public.guard_probe_view'], 'guard catches a view without security_invoker, and only that one'
);
select results_eq(
  'select * from definers_without_search_path',
  array['public.guard_probe()'], 'guard catches a definer without search_path'
);
select results_eq(
  'select * from unexpected_anon_functions',
  array['public.guard_probe()'], 'guard catches a function opened to anon'
);
select results_eq(
  $$select * from anon_writable_relations where name not like '%\_seq' order by name$$,
  array['private.guard_probe', 'public.guard_probe'], 'guard catches tables writable by anon'
);
select results_eq(
  $$select * from anon_writable_relations where name like '%\_seq' order by name$$,
  array['private.guard_probe_seq', 'public.guard_probe_seq'], 'guard catches sequences writable by anon'
);
select results_eq(
  'select * from authenticated_truncatable_tables',
  array['public.guard_probe'], 'guard catches a table authenticated can truncate'
);

create table public.guard_parent (id integer primary key);
create table public.guard_child (parent_id integer references public.guard_parent (id), price_cents numeric, image_path text references public.media (path));
create index on public.guard_child (image_path);
create table public.guard_indexed_child (parent_id integer references public.guard_parent (id), price_cents integer);
create index on public.guard_indexed_child (parent_id, price_cents);
create materialized view public.guard_matview as select id from public.guard_parent;
grant select (parent_id) on public.guard_child to anon;
grant update (parent_id) on public.guard_child to authenticated;

select results_eq(
  'select * from foreign_keys_without_index',
  array['guard_child.guard_child_parent_id_fkey'], 'guard catches a foreign key without an index, and only that one'
);
select results_eq(
  'select * from media_columns_without_check', array['guard_child.image_path'], 'guard catches a file nobody checks'
);
alter table public.guard_indexed_child add column photo_path text references public.media (path) on delete set null;
select results_eq(
  'select * from media_keys_the_cleanup_misses',
  array['guard_indexed_child.guard_indexed_child_photo_path_fkey'], 'guard catches a key that lets a file go'
);
select results_eq(
  'select * from cents_columns_of_wrong_type',
  array['public.guard_child.price_cents'], 'guard catches an amount that is not an integer'
);
select results_eq(
  'select * from materialized_views', array['public.guard_matview'], 'guard catches a materialized view'
);
select results_eq(
  'select * from unexpected_anon_readable', array['public.guard_child'], 'guard catches a column readable by anon'
);
select results_eq(
  'select * from unexpected_authenticated_writable',
  array['public.guard_child'], 'guard catches a column writable by authenticated'
);

select * from finish();
rollback;
