-- rules for every table and function, in every phase. a failure lists the offending names.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- catalog names use collation "C", which pgtap cannot compare with plain text.
create temp view tables_without_rls as
select format('%I.%I', n.nspname, c.relname) collate "default" as name
from pg_class as c
join pg_namespace as n on n.oid = c.relnamespace
where n.nspname in ('public', 'private')
  and c.relkind in ('r', 'p')
  and not c.relrowsecurity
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
  and name <> all (array[]::text[]);

create temp view public_relations as
select c.oid, format('%I.%I', n.nspname, c.relname) collate "default" as name
from pg_class as c
join pg_namespace as n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('r', 'p', 'v', 'm', 'f')
  and not exists (
    select 1 from pg_depend as d
    where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e'
  );

create temp view anon_writable_tables as
select name
from public_relations
where has_table_privilege('anon', oid, 'insert, update, delete, truncate')
  or has_any_column_privilege('anon', oid, 'insert, update');

create temp view authenticated_truncatable_tables as
select name
from public_relations
where has_table_privilege('authenticated', oid, 'truncate');

select is_empty('select * from tables_without_rls', 'every table in public and private has rls');
select is_empty('select * from definers_without_search_path', 'every security definer function has an empty search_path');
select is_empty('select * from unexpected_anon_functions', 'anon executes only the listed functions in public');
select is_empty('select * from anon_writable_tables', 'anon cannot write to any table in public');
select is_empty('select * from authenticated_truncatable_tables', 'authenticated cannot truncate any table in public');

-- new objects start closed.
create table public.guard_probe (id integer);
create function public.guard_probe() returns integer language sql security definer as 'select 1';

select ok(
  not has_table_privilege('anon', 'public.guard_probe', 'select, insert, update, delete, truncate')
  and not has_table_privilege('authenticated', 'public.guard_probe', 'select, insert, update, delete, truncate'),
  'a new table grants nothing to anon or authenticated'
);
select ok(
  not has_function_privilege('anon', 'public.guard_probe()', 'execute')
  and not has_function_privilege('authenticated', 'public.guard_probe()', 'execute'),
  'a new function is not executable by anon or authenticated'
);

-- the guards catch a careless migration.
grant insert (id) on public.guard_probe to anon;
grant truncate on public.guard_probe to authenticated;
grant execute on function public.guard_probe() to anon;

select results_eq('select * from tables_without_rls', array['public.guard_probe'], 'guard catches a table without rls');
select results_eq('select * from definers_without_search_path', array['public.guard_probe()'], 'guard catches a definer without search_path');
select results_eq('select * from unexpected_anon_functions', array['public.guard_probe()'], 'guard catches a function opened to anon');
select results_eq('select * from anon_writable_tables', array['public.guard_probe'], 'guard catches a table writable by anon');
select results_eq('select * from authenticated_truncatable_tables', array['public.guard_probe'], 'guard catches a table authenticated can truncate');

select * from finish();
rollback;
