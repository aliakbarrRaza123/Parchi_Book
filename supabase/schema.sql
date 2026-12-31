-- Run once in a fresh Supabase project. Existing tables stop this transaction.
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
alter table public.customers enable row level security;
alter table public.entries enable row level security;
create policy customer_read on public.customers for select to authenticated using(user_id=auth.uid());
create policy customer_add on public.customers for insert to authenticated with check(user_id=auth.uid());
create policy entry_read on public.entries for select to authenticated using(user_id=auth.uid());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('parchis','parchis',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy parchi_add on storage.objects for insert to authenticated
 with check(bucket_id='parchis' and (storage.foldername(name))[1]=auth.uid()::text);
create policy parchi_read on storage.objects for select to authenticated
 using(bucket_id='parchis' and (storage.foldername(name))[1]=auth.uid()::text);

-- App validation and permissions
alter table public.customers add constraint parchi_customer_fields check(
 char_length(name) between 2 and 60 and name=btrim(name) and name !~ U&'[[:cntrl:]]|  |[\202A-\202E\2066-\2069]'
 and char_length(shop_no) between 1 and 20 and shop_no=btrim(shop_no)
 and shop_no !~ U&'[[:cntrl:]]|  |[\202A-\202E\2066-\2069]' and phone ~ '^03[0-9]{9}$');
alter table public.entries add constraint parchi_entry_fields check(
 type in ('goods','payment') and amount between 1 and 1000000000
 and char_length(note)<=1000 and (corrects_id is null or btrim(note)<>''));
revoke all on public.customers, public.entries from public,anon,authenticated;
grant select,insert on public.customers to authenticated;
grant select on public.entries to authenticated;

create or replace function public.append_entry(
 p_id uuid,p_customer uuid,p_type text,p_amount bigint,p_date date,p_due date,
 p_note text,p_photo text,p_corrects uuid
) returns public.entries language plpgsql security definer set search_path='' as $$
declare
 owner_id uuid := auth.uid();
 result public.entries;
 seq integer;
 previous text;
 canonical text;
begin
 if owner_id is null then raise exception 'Sign in first'; end if;
 -- Serialize writes for a customer, including the first entry.
 perform 1 from public.customers c where c.id=p_customer and c.user_id=owner_id for update;
 if not found then raise exception 'Customer not found'; end if;
 select * into result from public.entries where id=p_id;
 if found then
   if result.user_id=owner_id and result.customer_id=p_customer and result.type=p_type
     and result.amount=p_amount and result.entry_date=p_date
     and result.due_date is not distinct from p_due and result.note=coalesce(p_note,'')
     and result.photo_path is not distinct from p_photo
     and result.corrects_id is not distinct from p_corrects then return result; end if;
   raise exception 'Request ID already used with different values';
 end if;
 if p_date>(now() at time zone 'Asia/Karachi')::date then raise exception 'Entry date cannot be in the future'; end if;
 if p_photo is not null and (p_photo<>owner_id::text||'/'||p_id::text||'.jpg'
    or not exists(select 1 from storage.objects where bucket_id='parchis' and name=p_photo))
 then raise exception 'Photo not found or not owned'; end if;
 if p_corrects is not null and not exists(
   select 1 from public.entries where id=p_corrects and customer_id=p_customer and user_id=owner_id
 ) then raise exception 'Correction must refer to this customer'; end if;
 select sequence_no,hash into seq,previous from public.entries
 where customer_id=p_customer order by sequence_no desc limit 1;
 seq:=coalesce(seq,0)+1;
 previous:=coalesce(previous,'GENESIS');
 -- Preserve the exact version 1 byte sequence.
 canonical:=p_id::text||'|'||p_customer::text||'|'||p_type||'|'||p_amount::text||'|'||
 to_char(p_date,'YYYY-MM-DD')||'|'||coalesce(to_char(p_due,'YYYY-MM-DD'),'')||'|'||previous;
 insert into public.entries(id,user_id,customer_id,sequence_no,type,amount,entry_date,due_date,note,photo_path,corrects_id,prev_hash,hash)
 values(p_id,owner_id,p_customer,seq,p_type,p_amount,p_date,p_due,coalesce(p_note,''),p_photo,p_corrects,previous,
 encode(pg_catalog.sha256(pg_catalog.convert_to(canonical,'UTF8')),'hex')) returning * into result;
 return result;
end $$;
revoke execute on function public.append_entry(uuid,uuid,text,bigint,date,date,text,text,uuid) from public,anon;
grant execute on function public.append_entry(uuid,uuid,text,bigint,date,date,text,text,uuid) to authenticated;
commit;
