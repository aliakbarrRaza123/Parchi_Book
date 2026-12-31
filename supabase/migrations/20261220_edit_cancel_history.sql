-- Parchi Book 1.3.0 - Edit Entry, Cancel Entry and View History.
-- Run once in the Supabase SQL Editor as the project owner after deploying the updated app.
-- Non-destructive: original entries, corrections, hashes, photos and receipts are not rewritten.
-- New changes are appended as hash version 4 events. Version 1, 2 and 3 verification stays unchanged.

begin;
set local lock_timeout = '10s';

alter table public.entries add column if not exists event_kind text;
alter table public.entries add column if not exists revised_amount bigint;
alter table public.entries add column if not exists revised_note text;

-- Replace only the old entry checks that blocked zero adjustment rows or v4 hash versions.
-- Existing rows already satisfy the replacement checks.
do $mig$
declare
  r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.entries'::regclass
      and c.contype = 'c'
      and (
        pg_get_constraintdef(c.oid) ilike '%amount%'
        or pg_get_constraintdef(c.oid) ilike '%hash_version%'
        or pg_get_constraintdef(c.oid) ilike '%event_kind%'
        or c.conname like 'pb_entries_%'
      )
  loop
    execute format('alter table public.entries drop constraint %I', r.conname);
  end loop;
end $mig$;

alter table public.entries
  add constraint pb_entries_fields_check check (
    type in ('goods', 'payment')
    and char_length(note) <= 1000
    and (corrects_id is null or btrim(note) <> '')
    and (
      (event_kind is null and amount between 1 and 1000000000)
      or (
        event_kind is not null
        and event_kind in ('edit', 'cancel')
        and amount between 0 and 9007199254740991
      )
    )
  );

alter table public.entries
  add constraint pb_entries_event_check check (
    (event_kind is null or event_kind in ('edit', 'cancel'))
    and (hash_version is null or hash_version in (3, 4))
    and (revised_amount is null or revised_amount between 0 and 1000000000)
    and (revised_note is null or char_length(revised_note) <= 1000)
    and (event_kind is not null or (revised_amount is null and revised_note is null))
    and (event_kind is null or (corrects_id is not null and hash_version = 4))
    and (
      event_kind is null
      or (
        photo_path is null
        and photo_sha256 is null
        and due_date is null
        and sale_id is null
      )
    )
    and (hash_version is distinct from 4 or event_kind is not null)
    and (
      event_kind is distinct from 'edit'
      or (
        revised_amount is not null
        and revised_amount between 1 and 1000000000
        and revised_note is not null
      )
    )
    and (
      event_kind is distinct from 'cancel'
      or (revised_amount is not null and revised_amount = 0 and revised_note is null)
    )
  );

-- Version 4 commits the edit/cancel metadata into the SHA-256 payload alongside the v3 fields.
-- Existing v1/v2/v3 hashes are untouched.
create or replace function public.pb_digest_v4(r public.entries) returns text
language sql stable set search_path = '' as $digest$
  select encode(sha256(convert_to(array_to_json(array[
    'PB4',
    r.id::text,
    r.user_id::text,
    r.customer_id::text,
    r.sequence_no::text,
    r.type,
    r.amount::text,
    to_char(r.entry_date, 'YYYY-MM-DD'),
    to_char(r.due_date, 'YYYY-MM-DD'),
    r.note,
    r.photo_path,
    r.photo_sha256,
    r.corrects_id::text,
    r.sale_id::text,
    to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    r.prev_hash,
    r.event_kind,
    r.revised_amount::text,
    r.revised_note
  ]::text[])::text, 'UTF8')), 'hex')
$digest$;
revoke all on function public.pb_digest_v4(public.entries) from public, anon, authenticated;

-- Internal read helper for the immutable correction tree of one original transaction.
-- It is used only inside the locked edit/cancel transactions below.
create or replace function public.pb_transaction_snapshot(p_target uuid)
returns table (net_amount bigint, effective_note text, is_cancelled boolean)
language sql stable security definer set search_path = '' as $snap$
  with recursive target as (
    select id, customer_id, user_id from public.entries where id = p_target
  ), grp as (
    select e.id, e.type, e.amount, e.sequence_no, e.event_kind, e.revised_note, 0 as depth
    from public.entries e
    join target t on t.id = e.id
    union all
    select e.id, e.type, e.amount, e.sequence_no, e.event_kind, e.revised_note, g.depth + 1
    from public.entries e
    join grp g on e.corrects_id = g.id
    join target t on e.customer_id = t.customer_id and e.user_id = t.user_id
    where g.depth < 1000
  )
  select
    coalesce(sum(case g.type when 'goods' then g.amount else -g.amount end), 0)::bigint,
    coalesce(
      (select g2.revised_note from grp g2
        where g2.revised_note is not null
        order by g2.sequence_no desc limit 1),
      (select e2.note from public.entries e2 where e2.id = p_target)
    ),
    exists(select 1 from grp g3 where g3.event_kind = 'cancel')
  from grp g;
$snap$;
revoke all on function public.pb_transaction_snapshot(uuid) from public, anon, authenticated;

-- Block manual adjustments to cancellations or to v4 event rows, including direct RPC calls.
create or replace function public.pb_guard_manual_correction() returns trigger
language plpgsql security definer set search_path = '' as $guard$
declare
  root_id uuid;
  target_kind text;
begin
  if new.corrects_id is null or new.event_kind is not null then
    return new;
  end if;

  select e.event_kind into target_kind from public.entries e where e.id = new.corrects_id;
  if target_kind is not null then
    raise exception 'Adjustments cannot target an edit or cancellation record' using errcode = 'PT006';
  end if;

  with recursive up as (
    select e.id, e.corrects_id, 0 as depth
    from public.entries e
    where e.id = new.corrects_id
    union all
    select e.id, e.corrects_id, u.depth + 1
    from public.entries e
    join up u on e.id = u.corrects_id
    where u.depth < 1000
  )
  select u.id into root_id from up u where u.corrects_id is null limit 1;

  if root_id is not null and exists (
    select 1 from public.entries e
    where e.corrects_id = root_id and e.event_kind = 'cancel'
  ) then
    raise exception 'Cancelled entries cannot be changed' using errcode = 'PT003';
  end if;
  return new;
end $guard$;
revoke all on function public.pb_guard_manual_correction() from public, anon, authenticated;
drop trigger if exists pb_entries_guard_manual_correction on public.entries;
create trigger pb_entries_guard_manual_correction
  before insert on public.entries
  for each row execute function public.pb_guard_manual_correction();

-- Append an edit event. The latest effective amount and description are computed from the
-- locked ledger inside the database. Only the difference is appended; no old row is updated.
create or replace function public.edit_verified_entry(
  p_id uuid,
  p_target uuid,
  p_new_amount bigint,
  p_new_note text,
  p_reason text
) returns public.entries
language plpgsql security definer set search_path = '' as $edit$
declare
  actor uuid := auth.uid();
  target public.entries;
  existing public.entries;
  snap record;
  current_signed bigint;
  signed_new bigint;
  delta bigint;
  event_type text;
  event_amount bigint;
  new_note text;
  reason text;
  last_seq integer;
  previous text;
  line public.entries;
begin
  if actor is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_id is null or p_target is null or p_new_amount is null
     or p_new_amount not between 1 and 1000000000
     or p_new_note is null or char_length(p_new_note) > 1000
     or p_reason is null or char_length(p_reason) > 1000
     or p_reason !~ '[^[:space:]]'
  then
    raise exception 'Invalid edit request' using errcode = 'PT005';
  end if;

  select * into target from public.entries where id = p_target;
  if not found or target.user_id <> actor then
    raise exception 'Entry unavailable' using errcode = 'PT004';
  end if;
  if target.corrects_id is not null or target.event_kind is not null then
    raise exception 'Only original entries can be edited' using errcode = 'PT006';
  end if;

  -- Same customer row lock used by append_verified_entry serializes the hash chain.
  perform 1 from public.customers
    where id = target.customer_id and user_id = actor
    for update;
  if not found then
    raise exception 'Customer not found' using errcode = 'PT004';
  end if;

  -- Re-check after taking the lock so a concurrent retry of the same request is idempotent.
  select * into existing from public.entries where id = p_id;
  if found then
    if existing.user_id = actor
       and existing.event_kind = 'edit'
       and existing.hash_version = 4
       and existing.corrects_id = p_target
       and existing.revised_amount = p_new_amount
       and existing.revised_note = btrim(p_new_note)
       and existing.note = btrim(p_reason)
    then
      return existing;
    end if;
    raise exception 'Request ID already used with different values' using errcode = '23505';
  end if;

  select * into snap from public.pb_transaction_snapshot(p_target);
  if snap.is_cancelled then
    raise exception 'Cancelled entries cannot be edited' using errcode = 'PT003';
  end if;

  new_note := btrim(p_new_note);
  reason := btrim(p_reason);
  current_signed := snap.net_amount;
  signed_new := case target.type when 'goods' then p_new_amount else -p_new_amount end;
  delta := signed_new - current_signed;

  if delta = 0 and snap.effective_note is not distinct from new_note then
    raise exception 'Nothing changed' using errcode = 'PT001';
  end if;

  if delta > 0 then
    event_type := 'goods';
    event_amount := delta;
  elsif delta < 0 then
    event_type := 'payment';
    event_amount := -delta;
  else
    event_type := target.type;
    event_amount := 0;
  end if;

  select sequence_no, hash into last_seq, previous
    from public.entries
    where customer_id = target.customer_id
    order by sequence_no desc
    limit 1;

  line.id := p_id;
  line.user_id := actor;
  line.customer_id := target.customer_id;
  line.sequence_no := coalesce(last_seq, 0) + 1;
  line.type := event_type;
  line.amount := event_amount;
  line.entry_date := (now() at time zone 'Asia/Karachi')::date;
  line.due_date := null;
  line.note := reason;
  line.photo_path := null;
  line.photo_sha256 := null;
  line.corrects_id := target.id;
  line.sale_id := null;
  line.created_at := clock_timestamp();
  line.hash_version := 4;
  line.prev_hash := coalesce(previous, 'GENESIS');
  line.event_kind := 'edit';
  line.revised_amount := p_new_amount;
  line.revised_note := new_note;
  line.hash := public.pb_digest_v4(line);

  insert into public.entries (
    id, user_id, customer_id, sequence_no, type, amount, entry_date, due_date, note,
    photo_path, photo_sha256, corrects_id, sale_id, created_at, hash_version, prev_hash,
    hash, event_kind, revised_amount, revised_note
  )
  values (
    line.id, line.user_id, line.customer_id, line.sequence_no, line.type, line.amount,
    line.entry_date, line.due_date, line.note, line.photo_path, line.photo_sha256,
    line.corrects_id, line.sale_id, line.created_at, line.hash_version, line.prev_hash,
    line.hash, line.event_kind, line.revised_amount, line.revised_note
  )
  returning * into line;

  return line;
end $edit$;
revoke all on function public.edit_verified_entry(uuid, uuid, bigint, text, text) from public, anon;
grant execute on function public.edit_verified_entry(uuid, uuid, bigint, text, text) to authenticated;

-- Append a cancellation event that reverses the complete remaining financial effect.
create or replace function public.cancel_verified_entry(
  p_id uuid,
  p_target uuid,
  p_reason text
) returns public.entries
language plpgsql security definer set search_path = '' as $cancel$
declare
  actor uuid := auth.uid();
  target public.entries;
  existing public.entries;
  snap record;
  current_signed bigint;
  reversal bigint;
  event_type text;
  event_amount bigint;
  reason text;
  last_seq integer;
  previous text;
  line public.entries;
begin
  if actor is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_id is null or p_target is null or p_reason is null
     or char_length(p_reason) > 1000 or p_reason !~ '[^[:space:]]'
  then
    raise exception 'Invalid cancellation request' using errcode = 'PT005';
  end if;

  select * into target from public.entries where id = p_target;
  if not found or target.user_id <> actor then
    raise exception 'Entry unavailable' using errcode = 'PT004';
  end if;
  if target.corrects_id is not null or target.event_kind is not null then
    raise exception 'Only original entries can be cancelled' using errcode = 'PT006';
  end if;

  perform 1 from public.customers
    where id = target.customer_id and user_id = actor
    for update;
  if not found then
    raise exception 'Customer not found' using errcode = 'PT004';
  end if;

  select * into existing from public.entries where id = p_id;
  if found then
    if existing.user_id = actor
       and existing.event_kind = 'cancel'
       and existing.hash_version = 4
       and existing.corrects_id = p_target
       and existing.revised_amount = 0
       and existing.revised_note is null
       and existing.note = btrim(p_reason)
    then
      return existing;
    end if;
    raise exception 'Request ID already used with different values' using errcode = '23505';
  end if;

  select * into snap from public.pb_transaction_snapshot(p_target);
  if snap.is_cancelled then
    raise exception 'Entry is already cancelled' using errcode = 'PT002';
  end if;

  reason := btrim(p_reason);
  current_signed := snap.net_amount;
  reversal := -current_signed;

  if reversal > 0 then
    event_type := 'goods';
    event_amount := reversal;
  elsif reversal < 0 then
    event_type := 'payment';
    event_amount := -reversal;
  else
    event_type := target.type;
    event_amount := 0;
  end if;

  select sequence_no, hash into last_seq, previous
    from public.entries
    where customer_id = target.customer_id
    order by sequence_no desc
    limit 1;

  line.id := p_id;
  line.user_id := actor;
  line.customer_id := target.customer_id;
  line.sequence_no := coalesce(last_seq, 0) + 1;
  line.type := event_type;
  line.amount := event_amount;
  line.entry_date := (now() at time zone 'Asia/Karachi')::date;
  line.due_date := null;
  line.note := reason;
  line.photo_path := null;
  line.photo_sha256 := null;
  line.corrects_id := target.id;
  line.sale_id := null;
  line.created_at := clock_timestamp();
  line.hash_version := 4;
  line.prev_hash := coalesce(previous, 'GENESIS');
  line.event_kind := 'cancel';
  line.revised_amount := 0;
  line.revised_note := null;
  line.hash := public.pb_digest_v4(line);

  insert into public.entries (
    id, user_id, customer_id, sequence_no, type, amount, entry_date, due_date, note,
    photo_path, photo_sha256, corrects_id, sale_id, created_at, hash_version, prev_hash,
    hash, event_kind, revised_amount, revised_note
  )
  values (
    line.id, line.user_id, line.customer_id, line.sequence_no, line.type, line.amount,
    line.entry_date, line.due_date, line.note, line.photo_path, line.photo_sha256,
    line.corrects_id, line.sale_id, line.created_at, line.hash_version, line.prev_hash,
    line.hash, line.event_kind, line.revised_amount, line.revised_note
  )
  returning * into line;

  return line;
end $cancel$;
revoke all on function public.cancel_verified_entry(uuid, uuid, text) from public, anon;
grant execute on function public.cancel_verified_entry(uuid, uuid, text) to authenticated;

-- Keep the ledger append-only for every API role. Only the checked functions above append.
revoke insert, update, delete, truncate on public.entries from public, anon, authenticated;
grant select on public.entries to authenticated;

notify pgrst, 'reload schema';
commit;

-- Read-only deployment verification (safe to run after the migration).
select
  has_function_privilege('authenticated', 'public.edit_verified_entry(uuid,uuid,bigint,text,text)', 'execute') as signed_in_edit,
  has_function_privilege('authenticated', 'public.cancel_verified_entry(uuid,uuid,text)', 'execute') as signed_in_cancel,
  has_function_privilege('anon', 'public.edit_verified_entry(uuid,uuid,bigint,text,text)', 'execute') as anon_edit,
  has_function_privilege('anon', 'public.cancel_verified_entry(uuid,uuid,text)', 'execute') as anon_cancel;
select column_name from information_schema.columns
  where table_schema = 'public' and table_name = 'entries'
    and column_name in ('event_kind', 'revised_amount', 'revised_note')
  order by column_name;
