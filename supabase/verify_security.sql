-- Parchi Book: READ-ONLY inspection of the live Supabase schema.
-- Makes NO changes. Safe to run in the Supabase SQL editor on production.
-- Review the output so the RPCs, RLS and grants can be compared
-- against the client (src/lib/api.js, formatV3.js, formatV4.js, ledger.js checkChain).

-- 1. Table columns the client relies on
select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name in ('customers', 'entries')
order by table_name, ordinal_position;

-- 2. Full definitions of every function the app calls (and the digest helpers)
select p.proname, pg_get_function_identity_arguments(p.oid) as args,
       p.prosecdef as security_definer, p.proconfig as config,
       pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('append_verified_entry', 'edit_verified_entry', 'cancel_verified_entry',
                    'pb_digest_v3', 'pb_digest_v4', 'append_entry');

-- 3. RLS: enabled/forced and every policy
select c.relname, c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('customers', 'entries');

select tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public' order by tablename, cmd;

-- 4. Grants: who can write directly to the ledger tables, who can execute the RPCs
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name in ('customers', 'entries')
  and grantee in ('anon', 'authenticated', 'public')
order by table_name, grantee, privilege_type;

select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in ('append_verified_entry', 'edit_verified_entry', 'cancel_verified_entry')
order by routine_name, grantee;

-- 5. Triggers and constraints on entries
select tgname, pg_get_triggerdef(oid) from pg_trigger
where tgrelid = 'public.entries'::regclass and not tgisinternal;

select conname, contype, pg_get_constraintdef(oid)
from pg_constraint where conrelid = 'public.entries'::regclass;

select indexname, indexdef from pg_indexes
where schemaname = 'public' and tablename = 'entries';

-- 6. Heuristic checklist (PASS/REVIEW) - a REVIEW means read the definition, not a proven defect
with f as (
  select p.proname, pg_get_functiondef(p.oid) d from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('append_verified_entry','edit_verified_entry','cancel_verified_entry')
)
select proname,
  case when d ~* 'auth\.uid\(\)' then 'PASS' else 'REVIEW' end as checks_auth_uid,
  case when d ~* 'for update|pg_advisory_xact_lock' then 'PASS' else 'REVIEW' end as serialises_per_customer,
  case when d ~* 'search_path' then 'PASS' else 'REVIEW' end as fixed_search_path,
  case when d ~* 'security definer' then 'info: definer' else 'info: invoker' end as mode
from f;

-- 7. Exact RPC availability and effective privileges (no failure when RPC is absent).
with required(signature) as (values
 ('public.append_verified_entry(uuid,uuid,text,bigint,date,date,text,text,text,uuid,bigint)'),
 ('public.edit_verified_entry(uuid,uuid,bigint,text,text)'),
 ('public.cancel_verified_entry(uuid,uuid,text)'))
select signature, to_regprocedure(signature) is not null as present,
 coalesce(has_function_privilege('authenticated',to_regprocedure(signature),'execute'),false) as signed_in,
 coalesce(has_function_privilege('anon',to_regprocedure(signature),'execute'),false) as anon
from required;
select has_table_privilege('authenticated','public.entries','INSERT') as direct_insert,
 has_table_privilege('authenticated','public.entries','UPDATE') as direct_update,
 has_table_privilege('authenticated','public.entries','DELETE') as direct_delete;
select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='parchis';
select policyname,permissive,roles,cmd,qual,with_check from pg_policies where schemaname='storage' and tablename='objects';
