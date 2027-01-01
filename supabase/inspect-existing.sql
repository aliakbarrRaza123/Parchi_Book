-- Read-only: run before planning any migration.
select table_name,column_name,data_type,is_nullable,column_default from information_schema.columns
 where table_schema='public' and table_name in ('customers','entries') order by table_name,ordinal_position;
select conrelid::regclass as table_name,conname,pg_get_constraintdef(oid) as definition
 from pg_constraint where conrelid in (to_regclass('public.customers'),to_regclass('public.entries'));
select proname,pg_get_function_identity_arguments(oid) as args from pg_proc
 where pronamespace='public'::regnamespace and proname in ('append_entry','append_paid_sale','append_verified_entry','edit_verified_entry','cancel_verified_entry');
