-- FRESH Supabase project only. Existing tables cause the transaction to abort.
-- Complete D2 setup; do not apply upgrade-existing.sql afterwards.
begin;
create table public.customers (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id),
 name text not null,
 shop_no text not null,
 phone text not null,
 created_at timestamptz not null default now(),
 unique(id,user_id)
);
create table public.entries (
 id uuid primary key,
 user_id uuid not null default auth.uid() references auth.users(id),
 customer_id uuid not null,
 sequence_no integer not null check(sequence_no>0),
 type text not null,
 amount bigint not null,
 entry_date date not null,
 due_date date,
 note text not null default '',
 photo_path text,
 corrects_id uuid,
 prev_hash text not null,
 hash text not null,
 created_at timestamptz not null default now(),
 unique(customer_id,sequence_no),
 unique(id,customer_id),
 foreign key(customer_id,user_id) references public.customers(id,user_id),
 foreign key(corrects_id,customer_id) references public.entries(id,customer_id),
 check(due_date is null or (type='goods' and due_date>=entry_date))
);
create index customers_owner on public.customers(user_id,created_at,id);
create index entries_owner on public.entries(user_id,created_at,id);
alter table public.entries add column if not exists sale_id uuid references public.entries(id);
create unique index if not exists pb_one_payment_at_sale on public.entries(sale_id) where sale_id is not null;
alter table public.entries add column if not exists hash_version smallint;
alter table public.entries add column if not exists photo_sha256 text check(photo_sha256 ~ '^[a-f0-9]{64}$');

-- JSON array of strings and nulls. UTC microseconds are preserved across PostgREST.
create or replace function public.pb_digest_v3(r public.entries) returns text
language sql stable set search_path='' as $digest$
 select encode(sha256(convert_to(array_to_json(array[
  'PB3',r.id::text,r.user_id::text,r.customer_id::text,r.sequence_no::text,
  r.type,r.amount::text,to_char(r.entry_date,'YYYY-MM-DD'),to_char(r.due_date,'YYYY-MM-DD'),
  r.note,r.photo_path,r.photo_sha256,r.corrects_id::text,r.sale_id::text,
  to_char(r.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),r.prev_hash
 ]::text[])::text,'UTF8')),'hex')
$digest$;
revoke all on function public.pb_digest_v3(public.entries) from public,anon,authenticated;

create or replace function public.append_verified_entry(
 p_id uuid,p_customer uuid,p_type text,p_amount bigint,p_date date,p_due date,
 p_note text,p_photo text,p_photo_hash text,p_corrects uuid,p_paid bigint
) returns setof public.entries language plpgsql security definer set search_path='' as $save$
declare
 actor uuid:=auth.uid();
 item public.entries;
 paid public.entries;
 last_seq integer;
 previous text;
begin
 if actor is null then raise exception 'Sign in first'; end if;
 perform 1 from public.customers where id=p_customer and user_id=actor for update;
 if not found then raise exception 'Customer not found'; end if;
 if p_id is null or p_date is null or p_date>(now() at time zone 'Asia/Karachi')::date
   or not isfinite(p_date) or (p_due is not null and (not isfinite(p_due) or p_due<p_date or p_type<>'goods' or p_corrects is not null))
   or p_type is null or p_type not in ('goods','payment') or p_amount is null or p_amount not between 1 and 1000000000
   or p_paid is null or p_paid not between 0 and p_amount
   or (p_paid>0 and (p_type<>'goods' or p_corrects is not null or (p_paid=p_amount and p_due is not null)))
   or (p_photo is null)<>(p_photo_hash is null)
   or (p_photo is not null and (p_photo<>actor::text||'/'||p_id::text||'.jpg' or p_photo_hash !~ '^[0-9a-f]{64}$'))
   or length(coalesce(p_note,'')) > 1000
   or (p_corrects is not null and coalesce(p_note,'') !~ '[^[:space:]]')
 then raise exception 'Invalid entry' using errcode='23514'; end if;

 select * into item from public.entries where id=p_id;
 if found then
  select * into paid from public.entries where sale_id=p_id;
  if item.user_id<>actor or item.customer_id<>p_customer or item.hash_version is distinct from 3
    or item.sale_id is not null or item.type<>p_type or item.amount<>p_amount or item.entry_date<>p_date
    or item.due_date is distinct from p_due or item.note<>coalesce(p_note,'')
    or item.photo_path is distinct from p_photo or item.photo_sha256 is distinct from p_photo_hash
    or item.corrects_id is distinct from p_corrects or coalesce(paid.amount,0)<>p_paid
    or (paid.id is not null and (paid.user_id<>actor or paid.customer_id<>p_customer or paid.prev_hash<>item.hash
      or paid.sequence_no<>item.sequence_no+1 or paid.type<>'payment'))
  then raise exception 'Request mismatch' using errcode='23505'; end if;
  return next item;
  if paid.id is not null then return next paid; end if;
  return;
 end if;
 if p_photo is not null and not exists(select 1 from storage.objects where bucket_id='parchis' and name=p_photo)
 then raise exception 'Missing photo'; end if;
 if p_corrects is not null and not exists(select 1 from public.entries where id=p_corrects and user_id=actor and customer_id=p_customer)
 then raise exception 'Invalid correction'; end if;
 select sequence_no,hash into last_seq,previous from public.entries where customer_id=p_customer order by sequence_no desc limit 1;
 item.id:=p_id; item.user_id:=actor; item.customer_id:=p_customer;
 item.sequence_no:=coalesce(last_seq,0)+1; item.prev_hash:=coalesce(previous,'GENESIS');
 item.type:=p_type; item.amount:=p_amount; item.entry_date:=p_date; item.due_date:=p_due;
 item.note:=coalesce(p_note,''); item.photo_path:=p_photo; item.photo_sha256:=p_photo_hash;
 item.corrects_id:=p_corrects; item.created_at:=clock_timestamp(); item.hash_version:=3;
 item.hash:=public.pb_digest_v3(item);
 insert into public.entries select item.*;
 return next item;
 if p_paid>0 then
  paid.id:=gen_random_uuid(); paid.user_id:=actor; paid.customer_id:=p_customer;
  paid.sequence_no:=item.sequence_no+1; paid.prev_hash:=item.hash;
  paid.type:='payment'; paid.amount:=p_paid; paid.entry_date:=p_date;
  paid.note:='Paid at sale'; paid.sale_id:=item.id; paid.created_at:=clock_timestamp(); paid.hash_version:=3;
  paid.hash:=public.pb_digest_v3(paid);
  insert into public.entries select paid.*;
  return next paid;
 end if;
end $save$;
revoke all on function public.append_verified_entry(uuid,uuid,text,bigint,date,date,text,text,text,uuid,bigint) from public,anon;
grant execute on function public.append_verified_entry(uuid,uuid,text,bigint,date,date,text,text,text,uuid,bigint) to authenticated;
revoke insert,update,delete,truncate on public.entries from public,anon,authenticated;
do $old$
begin
 if to_regprocedure('public.append_entry(uuid,uuid,text,bigint,date,date,text,text,uuid)') is not null then
 revoke execute on function public.append_entry(uuid,uuid,text,bigint,date,date,text,text,uuid) from public,anon,authenticated;
 end if;
 if to_regprocedure('public.append_paid_sale(uuid,uuid,bigint,bigint,date,date,text,text)') is not null then
 revoke execute on function public.append_paid_sale(uuid,uuid,bigint,bigint,date,date,text,text) from public,anon,authenticated;
 end if;
end $old$;

-- 1. New nullable columns (no table rewrite, old rows stay NULL = unchanged V1/V3 meaning)
alter table public.entries add column if not exists event_kind text;
alter table public.entries add column if not exists revised_amount bigint;
alter table public.entries add column if not exists revised_note text;

-- Replace known historical constraints only. Unknown constraints are left intact.
alter table public.entries drop constraint if exists parchi_entry_fields;
alter table public.entries drop constraint if exists pb_entries_fields_check;
alter table public.entries drop constraint if exists pb_entries_event_check;
alter table public.entries drop constraint if exists entries_amount_check;
alter table public.entries drop constraint if exists entries_hash_version_check;
alter table public.entries drop constraint if exists pb_event_shape_v4;
alter table public.entries drop constraint if exists pb_entry_fields_d2;
alter table public.entries drop constraint if exists pb_sale_shape_d2;
alter table public.entries add constraint pb_entry_fields_d2 check (
 (type in ('goods','payment') and length(note)<=1000
  and (corrects_id is null or note ~ '[^[:space:]]')
  and (case when event_kind is null then amount between 1 and 1000000000
            else amount between 0 and 9007199254740991 end)) is true);
alter table public.entries add constraint pb_event_shape_v4 check ((
  (event_kind is null and revised_amount is null and revised_note is null
     and (hash_version is null or hash_version = 3))
  or (event_kind = 'edit' and hash_version = 4 and corrects_id is not null
     and revised_amount between 1 and 1000000000
     and revised_note is not null and length(revised_note) <= 1000
     and sale_id is null and photo_path is null and photo_sha256 is null and due_date is null)
  or (event_kind = 'cancel' and hash_version = 4 and corrects_id is not null
     and revised_amount = 0 and revised_note is null
     and sale_id is null and photo_path is null and photo_sha256 is null and due_date is null)
) is true);
alter table public.entries add constraint pb_sale_shape_d2 check (
 sale_id is null or (type='payment' and corrects_id is null and sale_id<>id and due_date is null));
-- Existing data is checked; if incompatible, this transaction aborts instead of changing it.

-- 3. PB4 digest. Same array layout as src/lib/formatV4.js (PB3 fields + 3 event fields).
create or replace function public.pb_digest_v4(r public.entries)
returns text language sql stable set search_path = '' as $$
 select encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.array_to_json(array[
  'PB4',r.id::text,r.user_id::text,r.customer_id::text,r.sequence_no::text,
  r.type,r.amount::text,to_char(r.entry_date,'YYYY-MM-DD'),to_char(r.due_date,'YYYY-MM-DD'),
  r.note,r.photo_path,r.photo_sha256,r.corrects_id::text,r.sale_id::text,
  to_char(r.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),r.prev_hash,
  r.event_kind,r.revised_amount::text,r.revised_note
 ]::text[])::text,'UTF8')),'hex')
$$;

-- 4. Current state of one transaction group (original + every row that corrects it).
--    net = signed sum (goods +, payment -). Matches transactionIndex() in the app.
create or replace function public.pb_group_state(p_root uuid)
returns table (g_net bigint, g_cancelled boolean, g_note text)
language sql stable set search_path = '' as $$
 with recursive g as (
  select e.id, e.customer_id, e.user_id, e.sequence_no from public.entries e where e.id = p_root
  union all
  select e.id, e.customer_id, e.user_id, e.sequence_no from public.entries e join g on e.corrects_id = g.id
   and e.customer_id=g.customer_id and e.user_id=g.user_id and e.sequence_no>g.sequence_no
 )
 select coalesce(sum(case when e.type='goods' then e.amount else -e.amount end),0)::bigint,
        coalesce(bool_or(e.event_kind='cancel'),false),
        coalesce((select e2.revised_note from public.entries e2 join g g2 on g2.id=e2.id
                   where e2.event_kind='edit' order by e2.sequence_no desc limit 1),
                 (select o.note from public.entries o where o.id=p_root))
 from public.entries e join g on g.id=e.id
$$;

-- 5. Edit: appends one edit event holding the new total; ledger effect = signed difference.
--    Error codes: PB001 nothing changed, PB002 already cancelled, PB003 cancelled (cannot edit),
--    PB004 entry not found, PB005 invalid input, PB006 target is not an original entry.
create or replace function public.edit_verified_entry(
  p_id uuid, p_target uuid, p_new_amount bigint, p_new_note text, p_reason text)
returns public.entries language plpgsql security definer set search_path = '' as $$
declare
 v_actor uuid := auth.uid();
 v_tgt public.entries; v_old public.entries; v_item public.entries;
 v_net bigint; v_cancelled boolean; v_cur_note text;
 v_new_note text := coalesce(p_new_note,''); v_reason text := coalesce(p_reason,'');
 v_delta bigint; v_seq integer; v_prev text;
begin
 if v_actor is null then raise exception 'Sign in first' using errcode='42501'; end if;
 if p_id is null or p_target is null or p_new_amount is null
    or p_new_note is null or p_reason is null or p_new_amount not between 1 and 1000000000
    or length(v_new_note) > 1000 or length(v_reason) > 1000
    or v_reason !~ '[^[:space:]]'
 then raise exception 'Invalid edit' using errcode='PB005'; end if;

 select * into v_tgt from public.entries where id=p_target and user_id=v_actor;
 if not found then raise exception 'Entry unavailable' using errcode='PB004'; end if;
 -- Same lock as append_verified_entry: one writer per customer chain at a time.
 perform 1 from public.customers where id=v_tgt.customer_id and user_id=v_actor for update;
 if not found then raise exception 'Entry unavailable' using errcode='PB004'; end if;

 select * into v_old from public.entries where id=p_id;
 if found then   -- retry of the same request: return it, never append twice
  if v_old.user_id<>v_actor or v_old.event_kind is distinct from 'edit'
     or v_old.corrects_id is distinct from p_target
     or v_old.revised_amount is distinct from p_new_amount
     or v_old.revised_note is distinct from v_new_note or v_old.note<>v_reason
  then raise exception 'Request mismatch' using errcode='23505'; end if;
  return v_old;
 end if;

 if v_tgt.corrects_id is not null or v_tgt.event_kind is not null
 then raise exception 'Open the original entry' using errcode='PB006'; end if;
 select g_net, g_cancelled, g_note into v_net, v_cancelled, v_cur_note from public.pb_group_state(p_target);
 if v_cancelled then raise exception 'Entry is cancelled' using errcode='PB003'; end if;

 v_delta := (case when v_tgt.type='goods' then p_new_amount else -p_new_amount end) - v_net;
 if v_delta = 0 and v_new_note = v_cur_note
 then raise exception 'Nothing changed' using errcode='PB001'; end if;

 select sequence_no, hash into v_seq, v_prev from public.entries
  where customer_id=v_tgt.customer_id order by sequence_no desc limit 1;
 v_item.id:=p_id; v_item.user_id:=v_actor; v_item.customer_id:=v_tgt.customer_id;
 v_item.sequence_no:=coalesce(v_seq,0)+1; v_item.prev_hash:=coalesce(v_prev,'GENESIS');
 v_item.type:=case when v_delta>0 then 'goods' when v_delta<0 then 'payment' else v_tgt.type end;
 v_item.amount:=abs(v_delta); v_item.entry_date:=v_tgt.entry_date; v_item.due_date:=null;
 v_item.note:=v_reason; v_item.photo_path:=null; v_item.photo_sha256:=null;
 v_item.corrects_id:=p_target; v_item.sale_id:=null;
 v_item.created_at:=clock_timestamp(); v_item.hash_version:=4;
 v_item.event_kind:='edit'; v_item.revised_amount:=p_new_amount; v_item.revised_note:=v_new_note;
 v_item.hash:=public.pb_digest_v4(v_item);
 insert into public.entries select v_item.*;
 return v_item;
end $$;

-- 6. Cancel: appends one cancel event that reverses the whole remaining effect.
create or replace function public.cancel_verified_entry(p_id uuid, p_target uuid, p_reason text)
returns public.entries language plpgsql security definer set search_path = '' as $$
declare
 v_actor uuid := auth.uid();
 v_tgt public.entries; v_old public.entries; v_item public.entries;
 v_net bigint; v_cancelled boolean; v_reason text := coalesce(p_reason,'');
 v_seq integer; v_prev text;
begin
 if v_actor is null then raise exception 'Sign in first' using errcode='42501'; end if;
 if p_id is null or p_target is null or p_reason is null or length(v_reason) > 1000 or v_reason !~ '[^[:space:]]'
 then raise exception 'Invalid cancellation' using errcode='PB005'; end if;

 select * into v_tgt from public.entries where id=p_target and user_id=v_actor;
 if not found then raise exception 'Entry unavailable' using errcode='PB004'; end if;
 perform 1 from public.customers where id=v_tgt.customer_id and user_id=v_actor for update;
 if not found then raise exception 'Entry unavailable' using errcode='PB004'; end if;

 select * into v_old from public.entries where id=p_id;
 if found then
  if v_old.user_id<>v_actor or v_old.event_kind is distinct from 'cancel'
     or v_old.corrects_id is distinct from p_target or v_old.note<>v_reason
  then raise exception 'Request mismatch' using errcode='23505'; end if;
  return v_old;
 end if;

 if v_tgt.corrects_id is not null or v_tgt.event_kind is not null
 then raise exception 'Open the original entry' using errcode='PB006'; end if;
 select g_net, g_cancelled into v_net, v_cancelled from public.pb_group_state(p_target);
 if v_cancelled then raise exception 'Already cancelled' using errcode='PB002'; end if;

 select sequence_no, hash into v_seq, v_prev from public.entries
  where customer_id=v_tgt.customer_id order by sequence_no desc limit 1;
 v_item.id:=p_id; v_item.user_id:=v_actor; v_item.customer_id:=v_tgt.customer_id;
 v_item.sequence_no:=coalesce(v_seq,0)+1; v_item.prev_hash:=coalesce(v_prev,'GENESIS');
 v_item.type:=case when v_net<0 then 'goods' when v_net>0 then 'payment' else v_tgt.type end;
 v_item.amount:=abs(v_net); v_item.entry_date:=v_tgt.entry_date; v_item.due_date:=null;
 v_item.note:=v_reason; v_item.photo_path:=null; v_item.photo_sha256:=null;
 v_item.corrects_id:=p_target; v_item.sale_id:=null;
 v_item.created_at:=clock_timestamp(); v_item.hash_version:=4;
 v_item.event_kind:='cancel'; v_item.revised_amount:=0; v_item.revised_note:=null;
 v_item.hash:=public.pb_digest_v4(v_item);
 insert into public.entries select v_item.*;
 return v_item;
end $$;

-- 7. Guard: an old-style correction row (event_kind NULL) may not target an event row or a
--    cancelled transaction. Without this the app's Integrity Check would flag the ledger.
create or replace function public.pb_guard_entry() returns trigger
language plpgsql set search_path = '' as $$
declare v_kind text; v_root uuid;
begin
 if new.event_kind is null and new.corrects_id is not null then
  select event_kind into v_kind from public.entries where id=new.corrects_id
   and user_id=new.user_id and customer_id=new.customer_id and sequence_no<new.sequence_no;
  if not found then raise exception 'Invalid correction' using errcode='23514'; end if;
  if v_kind is not null then raise exception 'Open the original entry' using errcode='PB006'; end if;
  with recursive up as (
   select e.id, e.corrects_id, e.sequence_no from public.entries e where e.id=new.corrects_id
   union all
   select e.id, e.corrects_id, e.sequence_no from public.entries e join up on e.id=up.corrects_id
    and e.sequence_no<up.sequence_no and e.customer_id=new.customer_id and e.user_id=new.user_id)
  select id into v_root from up where corrects_id is null;
  if v_root is null then raise exception 'Invalid correction chain' using errcode='23514'; end if;
  if exists (select 1 from public.entries where event_kind='cancel' and corrects_id=v_root)
  then raise exception 'Entry is cancelled' using errcode='PB003'; end if;
 end if;
 return new;
end $$;
drop trigger if exists pb_entries_guard_manual_correction on public.entries;
drop trigger if exists pb_guard_entry on public.entries;
create trigger pb_guard_entry before insert on public.entries
 for each row execute function public.pb_guard_entry();

-- 8. Permissions: only signed-in users may call edit/cancel; helpers are internal.
revoke all on function public.edit_verified_entry(uuid,uuid,bigint,text,text) from public, anon;
revoke all on function public.cancel_verified_entry(uuid,uuid,text) from public, anon;
grant execute on function public.edit_verified_entry(uuid,uuid,bigint,text,text) to authenticated;
grant execute on function public.cancel_verified_entry(uuid,uuid,text) to authenticated;
revoke all on function public.pb_digest_v4(public.entries) from public, anon, authenticated;
revoke all on function public.pb_group_state(uuid) from public, anon, authenticated;
revoke all on function public.pb_guard_entry() from public, anon, authenticated;


-- API access: account isolated and ledger append-only for normal app roles.
alter table public.customers enable row level security;
alter table public.entries enable row level security;
alter table public.customers alter column user_id set default auth.uid();
alter table public.entries alter column user_id set default auth.uid();
revoke all on public.customers,public.entries from public,anon,authenticated;
grant select,insert on public.customers to authenticated;
grant select on public.entries to authenticated;
drop policy if exists customer_read on public.customers;
drop policy if exists customer_add on public.customers;
drop policy if exists entry_read on public.entries;
drop policy if exists pb_customer_owner_guard on public.customers;
drop policy if exists pb_entry_owner_guard on public.entries;
create policy customer_read on public.customers for select to authenticated using(user_id=auth.uid());
create policy customer_add on public.customers for insert to authenticated with check(user_id=auth.uid());
create policy entry_read on public.entries for select to authenticated using(user_id=auth.uid());
create policy pb_customer_owner_guard on public.customers as restrictive for all to anon,authenticated
 using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy pb_entry_owner_guard on public.entries as restrictive for all to anon,authenticated
 using(user_id=auth.uid()) with check(user_id=auth.uid());
alter table public.customers drop constraint if exists pb_customer_fields_d2;
alter table public.customers add constraint pb_customer_fields_d2 check (
 char_length(name) between 2 and 60 and name=btrim(name) and name !~ U&'[[:cntrl:]]|  |[\202A-\202E\2066-\2069]'
 and char_length(shop_no) between 1 and 20 and shop_no=btrim(shop_no)
 and shop_no !~ U&'[[:cntrl:]]|  |[\202A-\202E\2066-\2069]' and phone ~ '^03[0-9]{9}$') not valid;
-- Configure the private bucket without modifying uploaded objects.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('parchis','parchis',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists parchi_add on storage.objects;
drop policy if exists parchi_read on storage.objects;
drop policy if exists parchi_owner_guard on storage.objects;
drop policy if exists parchi_no_update on storage.objects;
drop policy if exists parchi_no_delete on storage.objects;
create policy parchi_add on storage.objects for insert to authenticated
 with check(bucket_id='parchis' and (storage.foldername(name))[1]=auth.uid()::text);
create policy parchi_read on storage.objects for select to authenticated
 using(bucket_id='parchis' and (storage.foldername(name))[1]=auth.uid()::text);
create policy parchi_owner_guard on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id<>'parchis' or (storage.foldername(name))[1]=auth.uid()::text)
 with check(bucket_id<>'parchis' or (storage.foldername(name))[1]=auth.uid()::text);
create policy parchi_no_update on storage.objects as restrictive for update to anon,authenticated
 using(bucket_id<>'parchis') with check(bucket_id<>'parchis');
create policy parchi_no_delete on storage.objects as restrictive for delete to anon,authenticated
 using(bucket_id<>'parchis');
-- Retire obsolete helper functions from alternative history implementation.
drop function if exists public.pb_guard_manual_correction();
drop function if exists public.pb_transaction_snapshot(uuid);

notify pgrst,'reload schema';
commit;
