-- Parchi Book 1.1.0. Run the complete file once in the existing project.
-- No old rows or hashes are rewritten. The original append_entry RPC stays in place.
begin;
set local lock_timeout = '5s';
alter table public.entries add column if not exists sale_id uuid
  references public.entries(id)
  check (sale_id is null or (type='payment' and corrects_id is null and sale_id<>id));
create unique index if not exists pb_one_payment_at_sale
  on public.entries(sale_id) where sale_id is not null;

create or replace function public.append_paid_sale(
  p_id uuid, p_customer uuid, p_amount bigint, p_paid bigint,
  p_date date, p_due date, p_note text, p_photo text
) returns uuid language plpgsql security definer set search_path = '' as $sale$
declare
  actor uuid := auth.uid();
  sale public.entries;
  payment public.entries;
  existing boolean;
  payment_id uuid := gen_random_uuid();
  canonical text;
begin
  if actor is null then raise exception 'Sign in first'; end if;
  if p_id is null or p_amount is null or p_amount not between 1 and 1000000000
     or p_paid is null or p_paid not between 1 and p_amount
     or p_date is null or (p_paid=p_amount and p_due is not null)
     or (p_photo is not null and p_photo<>actor::text||'/'||p_id::text||'.jpg')
  then raise exception 'Invalid sale' using errcode='23514'; end if;

  -- Use the same customer lock as append_entry so the two rows stay together.
  perform 1 from public.customers where id=p_customer and user_id=actor for update;
  if not found then raise exception 'Customer not found'; end if;
  select exists(select 1 from public.entries where id=p_id) into existing;
  -- The original function also checks the sale fields on a retry.
  sale := public.append_entry(p_id,p_customer,'goods',p_amount,p_date,p_due,p_note,p_photo,null);
  if existing then
    select * into payment from public.entries where sale_id=p_id and user_id=actor
      and customer_id=p_customer and amount=p_paid and type='payment'
      and sequence_no=sale.sequence_no+1 and prev_hash=sale.hash;
    if not found then raise exception 'Sale request mismatch' using errcode='23505'; end if;
    return sale.id;
  end if;

  -- Only a linked payment extends the v1 hash input with its sale UUID.
  canonical := payment_id::text||'|'||p_customer::text||'|payment|'||p_paid::text||'|'||
    to_char(p_date,'YYYY-MM-DD')||'||'||sale.hash||'|'||sale.id::text;
  insert into public.entries(id,user_id,customer_id,sequence_no,type,amount,
      entry_date,note,prev_hash,hash,sale_id)
    values(payment_id,actor,p_customer,sale.sequence_no+1,'payment',p_paid,
      p_date,'Paid at sale',sale.hash,encode(sha256(convert_to(canonical,'UTF8')),'hex'),sale.id);
  return sale.id;
end $sale$;
revoke execute on function public.append_paid_sale(uuid,uuid,bigint,bigint,date,date,text,text) from public, anon;
grant execute on function public.append_paid_sale(uuid,uuid,bigint,bigint,date,date,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;

select exists(select 1 from information_schema.columns where table_schema='public'
  and table_name='entries' and column_name='sale_id') as link_ready,
  has_function_privilege('authenticated','public.append_paid_sale(uuid,uuid,bigint,bigint,date,date,text,text)','execute') as signed_in_save,
  has_function_privilege('anon','public.append_paid_sale(uuid,uuid,bigint,bigint,date,date,text,text)','execute') as anon_save;
