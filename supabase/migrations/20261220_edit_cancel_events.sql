-- Parchi Book: append-only Edit / Cancel events (hash format PB4)
-- Safe to re-run. Non-destructive: no existing row is updated, deleted or re-hashed.
-- Built from the schema dump of the live project (entries has hash_version 3/NULL rows only).
-- Run the whole file once in the Supabase SQL Editor. Rollback notes are at the bottom.
begin;

-- 1. New nullable columns (no table rewrite, old rows stay NULL = unchanged V1/V3 meaning)
alter table public.entries add column if not exists event_kind text;
alter table public.entries add column if not exists revised_amount bigint;
alter table public.entries add column if not exists revised_note text;

-- 2. Constraints: allow V4 events, keep every old rule for old rows
alter table public.entries drop constraint if exists entries_amount_check;
alter table public.entries add constraint entries_amount_check check (
  (event_kind is null and amount between 1 and 1000000000)
  or (event_kind is not null and amount between 0 and 9007199254740991));

alter table public.entries drop constraint if exists entries_hash_version_check;
alter table public.entries add constraint entries_hash_version_check
  check (hash_version in (3, 4));

alter table public.entries drop constraint if exists pb_event_shape_v4;
alter table public.entries add constraint pb_event_shape_v4 check (
  (event_kind is null and revised_amount is null and revised_note is null
     and (hash_version is null or hash_version = 3))
  or (event_kind = 'edit' and hash_version = 4 and corrects_id is not null
     and revised_amount between 1 and 1000000000
     and revised_note is not null and length(revised_note) <= 1000
     and sale_id is null and photo_path is null and photo_sha256 is null and due_date is null)
  or (event_kind = 'cancel' and hash_version = 4 and corrects_id is not null
     and revised_amount = 0 and revised_note is null
     and sale_id is null and photo_path is null and photo_sha256 is null and due_date is null));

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
  select e.id from public.entries e where e.id = p_root
  union all
  select e.id from public.entries e join g on e.corrects_id = g.id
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
    or p_new_amount not between 1 and 1000000000
    or length(v_new_note) > 1000 or length(v_reason) > 1000
    or v_reason !~ '[^[:space:]]'
 then raise exception 'Invalid edit' using errcode='PB005'; end if;

 select * into v_tgt from public.entries where id=p_target and user_id=v_actor;
 if not found then raise exception 'Entry unavailable' using errcode='PB004'; end if;
 -- Same lock as append_verified_entry: one writer per customer chain at a time.
 perform 1 from public.customers where id=v_tgt.customer_id and user_id=v_actor for update;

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
 if p_id is null or p_target is null or length(v_reason) > 1000 or v_reason !~ '[^[:space:]]'
 then raise exception 'Invalid cancellation' using errcode='PB005'; end if;

 select * into v_tgt from public.entries where id=p_target and user_id=v_actor;
 if not found then raise exception 'Entry unavailable' using errcode='PB004'; end if;
 perform 1 from public.customers where id=v_tgt.customer_id and user_id=v_actor for update;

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
  select event_kind into v_kind from public.entries where id=new.corrects_id;
  if v_kind is not null then raise exception 'Open the original entry' using errcode='PB006'; end if;
  with recursive up as (
   select e.id, e.corrects_id from public.entries e where e.id=new.corrects_id
   union all
   select e.id, e.corrects_id from public.entries e join up on e.id=up.corrects_id)
  select id into v_root from up where corrects_id is null;
  if exists (select 1 from public.entries where event_kind='cancel' and corrects_id=v_root)
  then raise exception 'Entry is cancelled' using errcode='PB003'; end if;
 end if;
 return new;
end $$;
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
-- The old append_entry writes V1 rows, which the app now treats as tampering after V3 rows
-- exist. The app only calls append_verified_entry, so close the old door:
revoke all on function public.append_entry(uuid,uuid,text,bigint,date,date,text,text,uuid)
  from public, anon, authenticated;

commit;

-- ROLLBACK (only while NO V4 rows exist: select count(*) from public.entries where hash_version=4;)
--   begin;
--   drop trigger if exists pb_guard_entry on public.entries;
--   drop function if exists public.pb_guard_entry(), public.edit_verified_entry(uuid,uuid,bigint,text,text),
--     public.cancel_verified_entry(uuid,uuid,text), public.pb_group_state(uuid), public.pb_digest_v4(public.entries);
--   alter table public.entries drop constraint pb_event_shape_v4;
--   alter table public.entries drop constraint entries_hash_version_check;
--   alter table public.entries add constraint entries_hash_version_check check (hash_version = 3);
--   alter table public.entries drop constraint entries_amount_check;
--   alter table public.entries add constraint entries_amount_check check (amount >= 1 and amount <= 1000000000);
--   alter table public.entries drop column event_kind, drop column revised_amount, drop column revised_note;
--   grant execute on function public.append_entry(uuid,uuid,text,bigint,date,date,text,text,uuid) to authenticated; -- only if it was granted before
--   commit;
-- Once V4 rows exist, do NOT roll back; they are part of the verified chain.
