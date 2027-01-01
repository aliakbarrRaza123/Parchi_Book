-- Replica of the live schema taken from the supplied dump (columns, constraints, indexes, functions).
create role anon; create role authenticated;
create schema auth; create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create table storage.objects(bucket_id text, name text);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name,'/') $$;
grant usage on schema auth,storage to anon,authenticated;
grant select,insert,update,delete on storage.objects to authenticated;

create table public.customers(
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id),
 name text not null, shop_no text not null, phone text not null, created_at timestamptz not null default now(),
 constraint customers_phone_check check (phone ~ '^03[0-9]{9}$'));
create table public.entries(
 id uuid primary key, user_id uuid not null default auth.uid() references auth.users(id),
 customer_id uuid not null references public.customers(id), sequence_no integer not null,
 type text not null, amount bigint not null, entry_date date not null, due_date date,
 note text not null default '', photo_path text, corrects_id uuid references public.entries(id),
 prev_hash text not null, hash text not null, created_at timestamptz not null default now(),
 sale_id uuid references public.entries(id), hash_version smallint, photo_sha256 text,
 constraint entries_amount_check check (amount >= 1 and amount <= 1000000000),
 constraint entries_check check (due_date is null or (type='goods' and due_date >= entry_date)),
 constraint entries_check1 check (sale_id is null or (type='payment' and corrects_id is null and sale_id <> id)),
 constraint entries_customer_id_sequence_no_key unique (customer_id, sequence_no),
 constraint entries_hash_version_check check (hash_version = 3),
 constraint entries_note_check check (length(note) <= 1000),
 constraint entries_photo_sha256_check check (photo_sha256 ~ '^[a-f0-9]{64}$'),
 constraint entries_type_check check (type = any (array['goods','payment'])),
 constraint pb_correction_reason_v1 check (corrects_id is null or note ~ '[^[:space:]]'));
create unique index pb_one_payment_at_sale on public.entries(sale_id) where sale_id is not null;

CREATE OR REPLACE FUNCTION public.append_entry(p_id uuid, p_customer uuid, p_type text, p_amount bigint, p_date date, p_due date, p_note text, p_photo text, p_corrects uuid)
 RETURNS entries LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare last_row public.entries; result public.entries; seq integer; previous text; canonical text;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 perform 1 from public.customers where id=p_customer and user_id=auth.uid() for update;
 if not found then raise exception 'Customer not found'; end if;
 select * into result from public.entries where id=p_id;
 if found then
  if result.user_id=auth.uid() and result.customer_id=p_customer and result.type=p_type and result.amount=p_amount and result.entry_date=p_date and result.due_date is not distinct from p_due and result.note=coalesce(p_note,'') and result.photo_path is not distinct from p_photo and result.corrects_id is not distinct from p_corrects then return result; end if;
  raise exception 'Request ID already used with different values';
 end if;
 if p_date>(now() at time zone 'Asia/Karachi')::date then raise exception 'Entry date cannot be in the future'; end if;
 if p_photo is not null and (p_photo not like auth.uid()::text||'/%' or not exists(select 1 from storage.objects where bucket_id='parchis' and name=p_photo)) then raise exception 'Photo not found or not owned'; end if;
 if p_corrects is not null and not exists(select 1 from public.entries where id=p_corrects and customer_id=p_customer and user_id=auth.uid()) then raise exception 'Correction must refer to this customer'; end if;
 select * into last_row from public.entries where customer_id=p_customer order by sequence_no desc limit 1;
 seq:=coalesce(last_row.sequence_no,0)+1; previous:=coalesce(last_row.hash,'GENESIS');
 canonical:=p_id::text||'|'||p_customer::text||'|'||p_type||'|'||p_amount::text||'|'||to_char(p_date,'YYYY-MM-DD')||'|'||coalesce(to_char(p_due,'YYYY-MM-DD'),'')||'|'||previous;
 insert into public.entries(id,user_id,customer_id,sequence_no,type,amount,entry_date,due_date,note,photo_path,corrects_id,prev_hash,hash)
 values(p_id,auth.uid(),p_customer,seq,p_type,p_amount,p_date,p_due,coalesce(p_note,''),p_photo,p_corrects,previous,encode(pg_catalog.sha256(pg_catalog.convert_to(canonical,'UTF8')),'hex')) returning * into result;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION public.pb_digest_v3(r entries)
 RETURNS text LANGUAGE sql STABLE SET search_path TO ''
AS $function$
 select encode(sha256(convert_to(array_to_json(array[
  'PB3',r.id::text,r.user_id::text,r.customer_id::text,r.sequence_no::text,
  r.type,r.amount::text,to_char(r.entry_date,'YYYY-MM-DD'),to_char(r.due_date,'YYYY-MM-DD'),
  r.note,r.photo_path,r.photo_sha256,r.corrects_id::text,r.sale_id::text,
  to_char(r.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),r.prev_hash
 ]::text[])::text,'UTF8')),'hex')
$function$;

CREATE OR REPLACE FUNCTION public.append_verified_entry(p_id uuid, p_customer uuid, p_type text, p_amount bigint, p_date date, p_due date, p_note text, p_photo text, p_photo_hash text, p_corrects uuid, p_paid bigint)
 RETURNS SETOF entries LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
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
end $function$;
