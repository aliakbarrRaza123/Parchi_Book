-- Parchi Book: destructive-attempt security test. RUN ONLY ON A SEPARATE TEST PROJECT
-- that holds copied or synthetic data. NEVER run on production.
-- Everything runs inside one transaction that is ROLLED BACK, so nothing persists, but
-- it still must not touch real user data.
-- Each probe tries an unauthorised write as an ordinary signed-in user. PASS = blocked.
begin;
do $$
declare
  uid uuid; eid uuid; other uuid := gen_random_uuid(); n int;
begin
  select user_id, id into uid, eid from public.entries order by created_at limit 1;
  if uid is null then raise exception 'Test project needs at least one entry'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;

  begin update public.entries set amount = amount + 1 where id = eid; get diagnostics n = row_count;
    raise notice '%', case when n = 0 then 'PASS direct UPDATE changed 0 rows' else 'FAIL direct UPDATE succeeded' end;
  exception when others then raise notice 'PASS direct UPDATE blocked: %', sqlerrm; end;

  begin delete from public.entries where id = eid; get diagnostics n = row_count;
    raise notice '%', case when n = 0 then 'PASS direct DELETE changed 0 rows' else 'FAIL direct DELETE succeeded' end;
  exception when others then raise notice 'PASS direct DELETE blocked: %', sqlerrm; end;

  begin insert into public.entries (id, user_id, customer_id, type, amount, entry_date, note, prev_hash, hash)
    select gen_random_uuid(), uid, customer_id, 'goods', 1, current_date, 'forged', 'GENESIS', 'forged'
    from public.entries where id = eid;
    raise notice 'FAIL direct INSERT with forged hash succeeded';
  exception when others then raise notice 'PASS direct INSERT blocked: %', sqlerrm; end;

  begin perform public.edit_verified_entry(p_id => gen_random_uuid(), p_target => eid, p_new_amount => 1, p_new_note => 'x', p_reason => 'x');
    -- acting as the owner this may legitimately succeed; the cross-user probe is next
    raise notice 'info: owner edit via RPC accepted (rolled back)';
  exception when others then raise notice 'info: owner edit via RPC raised: %', sqlerrm; end;

  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  begin perform public.cancel_verified_entry(p_id => gen_random_uuid(), p_target => eid, p_reason => 'not mine');
    raise notice 'FAIL another user cancelled this owner''s entry';
  exception when others then raise notice 'PASS cross-user cancel blocked: %', sqlerrm; end;
  begin perform public.edit_verified_entry(p_id => gen_random_uuid(), p_target => eid, p_new_amount => 1, p_new_note => 'x', p_reason => 'not mine');
    raise notice 'FAIL another user edited this owner''s entry';
  exception when others then raise notice 'PASS cross-user edit blocked: %', sqlerrm; end;
  select count(*) into n from public.entries where id = eid;
  raise notice '%', case when n = 0 then 'PASS cross-user SELECT sees 0 rows' else 'FAIL cross-user SELECT sees the row' end;
end $$;
rollback;

-- Concurrency (manual, two SQL sessions against the TEST project):
--   Session A: begin; select public.edit_verified_entry(gen_random_uuid(), '<entry>', 4000, 'n', 'a'); -- do not commit
--   Session B: select public.edit_verified_entry(gen_random_uuid(), '<entry>', 4500, 'n', 'b');       -- must WAIT
--   Session A: commit;  -> Session B then continues; afterwards run the app's Integrity Check.
--   Expected: sequence_no is gapless, prev_hash links, B's delta is computed from A's result.
