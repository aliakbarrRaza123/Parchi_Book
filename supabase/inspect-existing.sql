-- Run each SELECT separately. These queries read metadata only.
select table_name,column_name,data_type,is_nullable,column_default
from information_schema.columns where table_schema='public' and table_name in ('customers','entries')
order by table_name,ordinal_position;

select conrelid::regclass as table_name,conname,pg_get_constraintdef(oid) as definition
from pg_constraint where conrelid in ('public.customers'::regclass,'public.entries'::regclass);

select role_name,has_function_privilege(role_name,
 'public.append_entry(uuid,uuid,text,bigint,date,date,text,text,uuid)','EXECUTE') as can_append
from (values('anon'),('authenticated')) roles(role_name);
