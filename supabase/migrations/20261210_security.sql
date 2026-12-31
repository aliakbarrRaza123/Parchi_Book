-- Existing installations of the supplied setup.sql ONLY. Run once in SQL Editor.
-- Preserves every customer, entry, hash and attachment. Do not run setup.sql again.
begin;
alter table public.customers enable row level security;
alter table public.entries enable row level security;
revoke all on public.customers,public.entries from public,anon,authenticated;
grant select,insert on public.customers to authenticated;
grant select on public.entries to authenticated;
create or replace function public.append_entry(p_id uuid,p_customer uuid,p_type text,p_amount bigint,p_date date,p_due date,p_note text,p_photo text,p_corrects uuid)
returns public.entries language plpgsql security definer set search_path='' as $$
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
 if p_corrects is not null and length(trim(coalesce(p_note,'')))=0 then raise exception 'A correction needs an explanation'; end if;
 if p_date>(now() at time zone 'Asia/Karachi')::date then raise exception 'Entry date cannot be in the future'; end if;
 if p_photo is not null and (p_photo not like auth.uid()::text||'/%' or not exists(select 1 from storage.objects where bucket_id='parchis' and name=p_photo)) then raise exception 'Photo not found or not owned'; end if;
 if p_corrects is not null and not exists(select 1 from public.entries where id=p_corrects and customer_id=p_customer and user_id=auth.uid()) then raise exception 'Correction must refer to this customer'; end if;
 select * into last_row from public.entries where customer_id=p_customer order by sequence_no desc limit 1;
 seq:=coalesce(last_row.sequence_no,0)+1; previous:=coalesce(last_row.hash,'GENESIS');
 -- Format v1: whole rupees and ISO dates. Note/photo excluded as specified in report.
 canonical:=p_id::text||'|'||p_customer::text||'|'||p_type||'|'||p_amount::text||'|'||to_char(p_date,'YYYY-MM-DD')||'|'||coalesce(to_char(p_due,'YYYY-MM-DD'),'')||'|'||previous;
 insert into public.entries(id,user_id,customer_id,sequence_no,type,amount,entry_date,due_date,note,photo_path,corrects_id,prev_hash,hash)
 values(p_id,auth.uid(),p_customer,seq,p_type,p_amount,p_date,p_due,coalesce(p_note,''),p_photo,p_corrects,previous,encode(pg_catalog.sha256(pg_catalog.convert_to(canonical,'UTF8')),'hex')) returning * into result;
 return result;
end $$;
revoke all on function public.append_entry(uuid,uuid,text,bigint,date,date,text,text,uuid) from public,anon;
grant execute on function public.append_entry(uuid,uuid,text,bigint,date,date,text,text,uuid) to authenticated;
update storage.buckets set public=false, file_size_limit=5242880,
 allowed_mime_types=array['image/jpeg','image/png','image/webp'] where id='parchis';
-- Block text controls that could misrepresent names in receipts. NOT VALID preserves
-- existing rows when the equivalent migration is applied; new writes are checked.
alter table public.customers add constraint customer_name_safe check(name !~ '[[:cntrl:]]' and name !~ U&'[\202A-\202E\2066-\2069]') not valid;
alter table public.customers add constraint customer_shop_safe check(shop_no !~ '[[:cntrl:]]' and shop_no !~ U&'[\202A-\202E\2066-\2069]') not valid;
-- Restrictive guards keep unrelated permissive Storage policies from opening parchis.
create policy parchi_owner_guard on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id <> 'parchis' or (storage.foldername(name))[1]=auth.uid()::text)
 with check(bucket_id <> 'parchis' or (storage.foldername(name))[1]=auth.uid()::text);
create policy parchi_no_update on storage.objects as restrictive for update to anon,authenticated
 using(bucket_id <> 'parchis') with check(bucket_id <> 'parchis');
create policy parchi_no_delete on storage.objects as restrictive for delete to anon,authenticated
 using(bucket_id <> 'parchis');
commit;
