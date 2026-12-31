-- Read-only deployment verification. Run as project administrator after migration.
-- No customer/ledger contents or credentials are returned.
select n.nspname as schema_name,c.relname,c.relrowsecurity
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where (n.nspname='public' and c.relname in ('customers','entries'))
 or (n.nspname='storage' and c.relname='objects');
select grantee,table_name,privilege_type from information_schema.role_table_grants
where table_schema='public' and table_name in ('customers','entries')
order by table_name,grantee,privilege_type;
select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies where (schemaname='public' and tablename in ('customers','entries'))
 or (schemaname='storage' and tablename='objects');
select p.proname,p.prosecdef,p.proconfig,p.proacl
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname='append_entry';
select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='parchis';
