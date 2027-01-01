// Runs the migration on an embedded Postgres (PGlite) that replicates the live schema, then checks
// every server-written row with the app's own checkChain. Needs: npm i -D @electric-sql/pglite esbuild
// Run: node supabase/tests/migration.test.mjs
// Uses mock auth/storage and tests real PostgreSQL RLS/grants locally. NOT covered: hosted Supabase/PostgREST, actual photo bytes, or true concurrent sessions.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const bundle = join(mkdtempSync(join(tmpdir(), "pb-db-")), "ledger.mjs");
await build({ entryPoints: [join(here, "../../src/lib/ledger.js")], bundle: true, platform: "node", format: "esm", outfile: bundle, logLevel: "error" });
const { checkChain, transactionIndex, balanceOf } = await import(pathToFileURL(bundle));

const db = new PGlite();
const digest = async (s) => createHash("sha256").update(s).digest("hex");
const U1 = randomUUID(), U2 = randomUUID();
let pass = 0, fail = 0;
const ok = (name) => { pass++; console.log("PASS", name); };
const bad = (name, e) => { fail++; console.log("FAIL", name, "\n   ", e?.message ?? e); };
async function t(name, fn) { try { await fn(); ok(name); } catch (e) { bad(name, e); } }
const as = (uid) => db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid ?? ""]);
async function code(p) { try { await p; return null; } catch (e) { return e.code || e.message; } }

await db.exec(readFileSync(join(here, "live_schema_replica.sql"), "utf8"));
await db.query("insert into auth.users values ($1),($2)", [U1, U2]);
const C = randomUUID(), C2 = randomUUID();
await as(U1);
await db.query("insert into public.customers(id,user_id,name,shop_no,phone) values ($1,$2,'Haji','14','03004128901')", [C, U1]);

const append = (id, type, amount, note = "", paid = 0, corrects = null) =>
  db.query("select * from public.append_verified_entry($1,$2,$3,$4,'2026-01-05',null,$5,null,null,$6,$7)", [id, C, type, amount, note, corrects, paid]);
const oldAppend = (id, type, amount, note = "") =>
  db.query("select * from public.append_entry($1,$2,$3,$4,'2025-12-01',null,$5,null,null)", [id, C, type, amount, note]);
const edit = (id, target, amount, note, reason) =>
  db.query("select * from public.edit_verified_entry($1,$2,$3,$4,$5)", [id, target, amount, note, reason]);
const cancel = (id, target, reason) => db.query("select * from public.cancel_verified_entry($1,$2,$3)", [id, target, reason]);
async function rows(customer = C) {
  const r = await db.query(`select to_jsonb(e) j,
    to_char(e.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') ts
    from public.entries e where customer_id=$1 order by sequence_no`, [customer]);
  return r.rows.map(({ j, ts }) => ({ event_kind: null, revised_amount: null, revised_note: null, ...j,
    created_at: ts, sequence_no: Number(j.sequence_no), amount: Number(j.amount),
    revised_amount: j.revised_amount == null ? null : Number(j.revised_amount) }));
}
const verify = async () => checkChain(await rows(), digest);
const balance = async () => balanceOf(await rows());
const effective = async (id) => transactionIndex(await rows()).groups.get(id);

// ---- legacy data first: V1 rows (old append_entry) and V3 rows, BEFORE the migration
const legacy = randomUUID(), v3 = randomUUID(), v3pay = randomUUID();
await oldAppend(legacy, "goods", 900, "old v1");
await append(v3, "goods", 2000, "v3 sale", 500);   // sale + paid-at-sale payment row
await append(v3pay, "payment", 300, "plain payment");
const before = await rows();
const beforeHashes = before.map((r) => r.hash);
await t("pre-migration chain (V1+V3) verifies with the app's checkChain", async () => assert.equal(await verify(), null));
await t("pre-migration: old schema rejects event rows (sanity)", async () => {
  const c = await code(db.query("insert into public.entries(id,user_id,customer_id,sequence_no,type,amount,entry_date,prev_hash,hash,hash_version) values (gen_random_uuid(),$1,$2,99,'goods',0,'2026-01-05','x','y',4)", [U1, C]));
  assert.ok(c, "should be rejected");
});

// ---- apply migration twice (idempotent)
const mig = readFileSync(join(here, "../upgrade-existing.sql"), "utf8");
// Simulate the alternative historical composite constraint that blocked zero events.
await db.exec("alter table public.entries add constraint parchi_entry_fields check (amount between 1 and 1000000000)");
await t("migration applies cleanly", async () => { await db.exec(mig); });
await t("migration is re-runnable", async () => { await db.exec(mig); });
await t("existing rows and hashes unchanged by migration", async () => {
  const after = await rows();
  assert.deepEqual(after.slice(0, before.length).map((r) => r.hash), beforeHashes);
  assert.equal(after.length, before.length);
});
await t("chain still verifies after migration", async () => assert.equal(await verify(), null));

// ---- brief example: 5,000 -> 4,000 -> 4,500 -> cancel
const A = randomUUID();
await append(A, "goods", 5000, "cloth");
const bal0 = await balance();
let e1, e2, c1;
await t("edit 5,000 -> 4,000 appends a -1,000 event (payment type)", async () => {
  e1 = (await edit(randomUUID(), A, 4000, "cloth", "wrong total")).rows[0];
  assert.equal(e1.type, "payment"); assert.equal(Number(e1.amount), 1000);
  assert.equal(e1.hash_version, 4); assert.equal(e1.event_kind, "edit");
  assert.equal(await balance(), bal0 - 1000);
  assert.equal(await verify(), null);
});
await t("edit 4,000 -> 4,500 appends +500 (goods type); effective = 4,500", async () => {
  e2 = (await edit(randomUUID(), A, 4500, "cloth", "recount")).rows[0];
  assert.equal(e2.type, "goods"); assert.equal(Number(e2.amount), 500);
  assert.equal((await effective(A)).effectiveAmount, 4500);
  assert.equal(await balance(), bal0 - 500);
  assert.equal(await verify(), null);
});
await t("description-only edit: amount 0, no balance change, chain valid", async () => {
  const b = await balance();
  const e = (await edit(randomUUID(), A, 4500, "cloth (blue)", "added colour")).rows[0];
  assert.equal(Number(e.amount), 0); assert.equal(await balance(), b);
  assert.equal((await effective(A)).effectiveNote, "cloth (blue)");
  assert.equal(await verify(), null);
});
await t("unchanged edit rejected (PB001), nothing appended", async () => {
  const n = (await rows()).length;
  assert.equal(await code(edit(randomUUID(), A, 4500, "cloth (blue)", "again")), "PB001");
  assert.equal((await rows()).length, n);
});
await t("replay of the same request id appends once", async () => {
  const id = randomUUID(); const n0 = (await rows()).length;
  await edit(id, A, 4600, "cloth (blue)", "r"); await edit(id, A, 4600, "cloth (blue)", "r");
  assert.equal((await rows()).length, n0 + 1);
  assert.equal(await code(edit(id, A, 4700, "cloth (blue)", "r")), "23505");  // same id, different values
  assert.equal(await verify(), null);
});
await t("cancel reverses the full remaining effect; entry total 0", async () => {
  const b = await balance(); const g = await effective(A);
  c1 = (await cancel(randomUUID(), A, "entered twice")).rows[0];
  assert.equal(c1.event_kind, "cancel"); assert.equal(Number(c1.amount), g.effectiveAmount);
  assert.equal(await balance(), b - g.net);
  assert.equal((await effective(A)).cancelled, true);
  assert.equal(await verify(), null);
});
await t("second cancel -> PB002; edit after cancel -> PB003; no rows appended", async () => {
  const n = (await rows()).length;
  assert.equal(await code(cancel(randomUUID(), A, "again")), "PB002");
  assert.equal(await code(edit(randomUUID(), A, 10, "x", "r")), "PB003");
  assert.equal((await rows()).length, n);
});
await t("replay of a cancel returns the same row", async () => {
  const id = randomUUID(); const B = randomUUID(); await append(B, "goods", 100, "tmp");
  await cancel(id, B, "dup"); const n = (await rows()).length; await cancel(id, B, "dup");
  assert.equal((await rows()).length, n);
});

// ---- payment entries (sign inverted), V1 legacy original, paid-at-sale
await t("edit + cancel a PAYMENT entry (reversal is goods-type)", async () => {
  const b = await balance();
  await edit(randomUUID(), v3pay, 500, "plain payment", "more received");
  assert.equal(await balance(), b - 200);
  const c = (await cancel(randomUUID(), v3pay, "not received")).rows[0];
  assert.equal(c.type, "goods"); assert.equal(Number(c.amount), 500);
  assert.equal(await balance(), b + 300);
  assert.equal(await verify(), null);
});
await t("edit + cancel a legacy V1 entry", async () => {
  const b = await balance();
  await edit(randomUUID(), legacy, 700, "old v1", "recount");
  assert.equal(await balance(), b - 200);
  await cancel(randomUUID(), legacy, "void");
  assert.equal(await balance(), b - 900);
  assert.equal(await verify(), null);
});
await t("edit the paid-at-sale payment row and cancel the sale", async () => {
  const pay = (await rows()).find((r) => r.sale_id === v3).id;
  await edit(randomUUID(), pay, 600, "Paid at sale", "paid more");
  await cancel(randomUUID(), v3, "sale void");
  assert.equal(await verify(), null);
});

// ---- cancel a corrected entry that also has an old-style correction row
await t("cancel an entry with an old-style correction row + edits", async () => {
  const X = randomUUID(); await append(X, "goods", 1000, "x");
  await append(randomUUID(), "payment", 200, "legacy fix", 0, X);
  assert.equal((await effective(X)).effectiveAmount, 800);
  await edit(randomUUID(), X, 900, "x", "recheck");
  const b = await balance(); await cancel(randomUUID(), X, "void");
  assert.equal(await balance(), b - 900);
  assert.equal(await verify(), null);
});

// ---- validation and authorisation
await t("invalid input -> PB005 (blank reason, bad amounts, oversize)", async () => {
  const Y = randomUUID(); await append(Y, "goods", 100, "y");
  for (const args of [[Y, 0, "y", "r"], [Y, -5, "y", "r"], [Y, 1000000001, "y", "r"], [Y, 50, "y", "   "], [Y, 50, "y", ""]])
    assert.equal(await code(edit(randomUUID(), ...args)), "PB005");
  assert.equal(await code(cancel(randomUUID(), Y, "  ")), "PB005");
});
await t("editing/cancelling an event row -> PB006", async () => {
  const ev = (await rows()).find((r) => r.event_kind === "edit").id;
  assert.equal(await code(edit(randomUUID(), ev, 5, "x", "r")), "PB006");
  assert.equal(await code(cancel(randomUUID(), ev, "r")), "PB006");
});
await t("another user cannot see/edit/cancel (PB004); signed-out refused", async () => {
  const Z = randomUUID(); await append(Z, "goods", 100, "z");
  await as(U2);
  assert.equal(await code(edit(randomUUID(), Z, 5, "x", "r")), "PB004");
  assert.equal(await code(cancel(randomUUID(), Z, "r")), "PB004");
  await as("");
  assert.equal(await code(edit(randomUUID(), Z, 5, "x", "r")), "42501");
  await as(U1);
});
await t("guard trigger: old-style correction to a cancelled entry or an event row rejected", async () => {
  const W = randomUUID(); await append(W, "goods", 100, "w"); await cancel(randomUUID(), W, "void");
  assert.equal(await code(append(randomUUID(), "payment", 10, "fix", 0, W)), "PB003");
  const ev = (await rows()).find((r) => r.event_kind === "edit").id;
  assert.equal(await code(append(randomUUID(), "payment", 10, "fix", 0, ev)), "PB006");
  assert.equal(await verify(), null);
});
await t("append_entry (old V1 writer) is no longer executable by authenticated", async () => {
  const r = await db.query("select has_function_privilege('authenticated','public.append_entry(uuid,uuid,text,bigint,date,date,text,text,uuid)','execute') a, has_function_privilege('authenticated','public.edit_verified_entry(uuid,uuid,bigint,text,text)','execute') e, has_function_privilege('anon','public.edit_verified_entry(uuid,uuid,bigint,text,text)','execute') ea, has_function_privilege('authenticated','public.pb_digest_v4(public.entries)','execute') d");
  assert.deepEqual(r.rows[0], { a: false, e: true, ea: false, d: false });
});

// ---- final: whole ledger, original rows untouched, hashes bit-identical
await t("all original pre-migration rows and hashes are still bit-identical", async () => {
  const now = await rows();
  assert.deepEqual(now.slice(0, before.length).map((r) => r.hash), beforeHashes);
  for (let i = 0; i < before.length; i++) assert.equal(now[i].amount, before[i].amount);
});
await t("server-written V4 rows round-trip through the app's JS verifier (hash parity)", async () => {
  const all = await rows();
  assert.ok(all.filter((r) => r.hash_version === 4).length >= 10);
  assert.equal(await checkChain(all, digest), null);
  const tx = transactionIndex(all);
  assert.equal([...tx.groups.values()].reduce((s, g) => s + g.net, 0), balanceOf(all)); // no double count
});
await t("tampering with a server-written event row is detected", async () => {
  const all = await rows();
  const i = all.findIndex((r) => r.event_kind === "edit");
  for (const mut of [(r) => (r.revised_amount += 1), (r) => (r.note = "x"), (r) => (r.corrects_id = all[0].id), (r) => (r.revised_note = "zzz")]) {
    const copy = all.map((r) => ({ ...r })); mut(copy[i]);
    assert.ok(await checkChain(copy, digest));
  }
});
await t("RLS and direct ledger writes blocked as API role", async () => {
  await as(U2); await db.exec("set role authenticated");
  try {
    assert.equal((await db.query("select count(*)::int n from public.entries")).rows[0].n,0);
    assert.equal(await code(db.query("update public.entries set amount=1")), "42501");
    assert.equal(await code(db.query("delete from public.entries")), "42501");
  } finally { await db.exec("reset role"); await as(U1); }
});
await t("reapply on an already populated PB4 database preserves every stored row", async () => {
  const before = await rows();
  await db.exec(mig);
  assert.deepEqual(await rows(),before);
  assert.equal(await verify(),null);
});
await t("private storage owner guard blocks cross-account access and overwrite", async () => {
  // An unrelated broad permissive policy must not open parchis.
  await db.exec("create policy test_broad_storage on storage.objects for all to authenticated using(true) with check(true)");
  const path = U1 + "/test.jpg";
  await db.query("insert into storage.objects(bucket_id,name) values ('parchis',$1)",[path]);
  await as(U2); await db.exec("set role authenticated");
  try {
    assert.equal((await db.query("select count(*)::int n from storage.objects where bucket_id='parchis'")).rows[0].n,0);
    assert.equal(await code(db.query("insert into storage.objects(bucket_id,name) values ('parchis',$1)",[U1+"/foreign.jpg"])), "42501");
  } finally { await db.exec("reset role"); await as(U1); }
  await db.exec("set role authenticated");
  try {
    assert.equal((await db.query("select count(*)::int n from storage.objects where bucket_id='parchis'")).rows[0].n,1);
    assert.equal((await db.query("update storage.objects set name='changed' where bucket_id='parchis' returning name")).rows.length,0);
    assert.equal((await db.query("delete from storage.objects where bucket_id='parchis' returning name")).rows.length,0);
  } finally { await db.exec("reset role"); }
});
await t("fresh schema works independently and allows description-only edit", async () => {
  const fresh = new PGlite();
  const prefix = readFileSync(join(here,"live_schema_replica.sql"),"utf8").split("create table public.customers(")[0];
  try {
    await fresh.exec(prefix);
    await fresh.exec(readFileSync(join(here,"../schema.sql"),"utf8"));
    await fresh.query("insert into auth.users values ($1)",[U1]);
    await fresh.query("select set_config('request.jwt.claim.sub',$1,false)",[U1]);
    await fresh.query("insert into public.customers(id,name,shop_no,phone) values ($1,'Test','3','03001234567')",[C2]);
    const id=randomUUID();
    await fresh.query("select * from public.append_verified_entry($1,$2,'goods',1500,'2026-01-05',null,'first',null,null,null,500)",[id,C2]);
    const editRow=await fresh.query("select * from public.edit_verified_entry($1,$2,1500,'updated','note correction')",[randomUUID(),id]);
    assert.equal(Number(editRow.rows[0].amount),0);
    const result=await fresh.query(`select to_jsonb(e) j,to_char(e.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') ts from public.entries e order by sequence_no`);
    const records=result.rows.map(({j,ts})=>({...j,created_at:ts,sequence_no:Number(j.sequence_no),amount:Number(j.amount)}));
    assert.equal(await checkChain(records,digest),null);
    assert.equal(balanceOf(records),1000);
  } finally { await fresh.close(); }
});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
