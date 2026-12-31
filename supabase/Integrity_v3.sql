-- Parchi Book 1.2.0. Run this whole file once after upgrading all clients.
-- For an existing 1.0 or 1.1 database. No existing entry or stored hash is updated.
begin;
set local lock_timeout='5s';
alter table public.entries add column if not exists sale_id uuid references public.entries(id);
create unique index if not exists pb_one_payment_at_sale on public.entries(sale_id) where sale_id is not null;
alter table public.entries add column if not exists hash_version smallint check(hash_version=3);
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
notify pgrst,'reload schema';
commit;
select has_function_privilege('authenticated','public.append_verified_entry(uuid,uuid,text,bigint,date,date,text,text,text,uuid,bigint)','execute') as signed_in_save,
has_function_privilege('anon','public.append_verified_entry(uuid,uuid,text,bigint,date,date,text,text,text,uuid,bigint)','execute') as anon_save;
