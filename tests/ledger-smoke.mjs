// Run from the project root: node tests/ledger-smoke.mjs
// Tests only pure JS modules, not Expo native features or live Supabase.
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const source = resolve(process.cwd(), 'src/lib');
const temp = await mkdtemp(join(tmpdir(), 'parchi-book-tests-'));
const modules = ['ledger','formatV3','formatV4','dates','display','validation','integrity','checkpoints','snapshotStore','calendar'];
for (const name of modules) {
  const raw = await readFile(join(source,name+'.js'),'utf8');
  const adapted = raw.replace(/(["'])(\.\/[\w]+)\1/g,'$1$2.mjs$1');
  await writeFile(join(temp,name+'.mjs'),adapted);
}
const load = name => import(pathToFileURL(join(temp,name+'.mjs')).href);
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const {balanceOf,canonicalEntry,checkChain,settleLedger,transactionIndex,receiptText,whatsappUrl} = await load('ledger');
const {validateCustomer,entryErrors,editErrors,cancelErrors,photoFormat} = await load('validation');
const {inspectBook,compareBook} = await load('integrity');
const {compareRecords} = await load('checkpoints');
const {snapshotStore} = await load('snapshotStore');
const digest=s=>createHash('sha256').update(s).digest('hex');
const owner='user-1', customer={id:'customer-1',user_id:owner,name:'Test',shop_no:'3',phone:'03001234567',created_at:'2026-12-10T12:00:00Z'};
function row(rows,type,amount,opts={}){
 let e={id:'id-'+(rows.length+1),user_id:owner,customer_id:customer.id,sequence_no:rows.length+1,type,amount,entry_date:'2026-12-10',due_date:null,note:'Test',photo_path:null,photo_sha256:null,corrects_id:null,sale_id:null,created_at:'2026-12-10T12:00:00.000001Z',prev_hash:rows.at(-1)?.hash||'GENESIS',hash_version:3,...opts};
 e.hash=digest(canonicalEntry(e)); return e;
}
const a=row([],'goods',2600,{due_date:'2026-12-20'});
const b=row([a],'payment',1200);
const c=row([a,b],'goods',1500,{due_date:'2026-12-28'});
const e=row([a,b,c],'payment',300,{hash_version:4,event_kind:'edit',corrects_id:c.id,revised_amount:1200,revised_note:'Updated',note:'Correct price'});
const f=row([a,b,c,e],'payment',1200,{hash_version:4,event_kind:'cancel',corrects_id:c.id,revised_amount:0,revised_note:null,note:'Cancelled sale'});
const sale=row([a],'goods',1500,{due_date:'2026-12-20'});
const paid=row([a,sale],'payment',1000,{sale_id:sale.id,note:'Paid at sale'});
const photo=row([],'goods',20,{photo_path:owner+'/id-1.jpg',photo_sha256:digest('photo')});
const inspect=(rows,ph=digest('photo'))=>inspectBook({owner,customers:[customer],entriesFor:async()=>rows,digest,photoHash:async()=>ph});
let success=0, failure=0;
async function t(name,fn){try{await fn();console.log('PASS',name);success++}catch(x){console.log('FAIL',name,x.message);failure++}}
await t('Goods add debt',()=>assert.equal(balanceOf([a]),2600));
await t('Payment reduces debt',()=>assert.equal(balanceOf([a,b]),1400));
await t('Partial checkout only adds unpaid amount',()=>assert.equal(balanceOf([a,sale,paid]),3100));
await t('Paid-at-sale allocated to own sale',()=>assert.equal(settleLedger([a,sale,paid],'2026-12-31').groups.get(sale.id).remaining,500));
await t('Full cash sale leaves previous debt',()=>{const p=row([a,sale],'payment',1500,{sale_id:sale.id});assert.equal(balanceOf([a,sale,p]),2600)});
await t('Edit is delta not additive replacement',()=>{assert.equal(balanceOf([a,b,c,e]),2600);assert.equal(transactionIndex([a,b,c,e]).groupFor(c).effectiveAmount,1200)});
await t('Cancel restores original remaining debt',()=>{assert.equal(balanceOf([a,b,c,e,f]),1400);assert.equal(transactionIndex([a,b,c,e,f]).groupFor(c).cancelled,true)});
await t('Edit and cancel preserve valid chain',async()=>assert.equal(await checkChain([a,b,c,e,f],digest),null));
await t('Note tampering detected',async()=>assert.equal((await checkChain([{...a,note:'tampered'}],digest)).id,a.id));
await t('Correction reference tampering detected',async()=>assert.equal((await checkChain([a,b,c,{...e,corrects_id:a.id}],digest)).id,e.id));
await t('Photo bytes tampering detected',async()=>assert.equal((await inspect([photo],digest('changed'))).issue,'Photo contents changed'));
await t('Original photo verifies',async()=>assert.equal((await inspect([photo])).issue,undefined));
await t('Checkpoint detects missing tail',()=>assert.equal(compareRecords({c:['customer','row1','row2']},{c:['customer','row1']}).issue,'Missing entries'));
await t('Checkpoint flags full chain rewrite',async()=>{const first=await inspect([a]); const rewritten=row([],'goods',999); const next=await inspect([rewritten]);assert.equal(compareBook(first.records,next).issue,'Saved entry differs')});
await t('Phone validation accepts Pakistan format',()=>assert.equal(validateCustomer('Test','3','+923001234567'),''));
await t('Invalid phone rejected',()=>assert.notEqual(validateCustomer('Test','3','123'),''));
await t('Paid greater than sale rejected',()=>assert.ok(entryErrors({type:'goods',amount:'100',paidNow:'101',date:'2026-12-10'}).paidNow));
await t('Negative amount rejected',()=>assert.ok(entryErrors({type:'payment',amount:'-10',date:'2026-12-10'}).amount));
await t('Unchanged edit rejected',()=>assert.ok(editErrors({amount:'100',note:'same',effectiveAmount:100,effectiveNote:'same',reason:'reason'}).form));
await t('Cancellation requires reason',()=>assert.ok(cancelErrors({reason:''}).reason));
await t('Invalid photo rejected',()=>assert.equal(photoFormat(new Uint8Array([1,2,3])),null));
await t('WhatsApp phone normalized',()=>assert.match(whatsappUrl(customer.phone,'Hi'),/^https:\/\/wa.me\/923001234567\?text=Hi$/));
await t('Checkpoint round trip and replacement',async()=>{let m=new Map(),n=0;const s=snapshotStore({get:async k=>m.get(k),set:async(k,v)=>m.set(k,v),remove:async k=>m.delete(k)},'test',()=>String(++n)); const x={big:'a'.repeat(4000)};await s.write(x);assert.deepEqual(await s.read(),x);await s.write({big:'b'});assert.deepEqual(await s.read(),{big:'b'});assert.equal(m.size,2)});
await t('Standalone goods receipt includes due date',()=>assert.match(receiptText(customer,a,[a],true),/Due: 2026-12-20/));
await t('Linked sale receipt cannot say negative remaining',()=>{const ed=row([a,sale,paid],'payment',1000,{hash_version:4,event_kind:'edit',corrects_id:sale.id,revised_amount:500,revised_note:'Changed',note:'Changed'});assert.doesNotMatch(receiptText(customer,sale,[a,sale,paid,ed],true),/Remaining on sale: Rs\. -/)});
await t('Linked receipt uses current balance when linked payment edited',()=>{const ed=row([a,sale,paid],'goods',200,{hash_version:4,event_kind:'edit',corrects_id:paid.id,revised_amount:800,revised_note:'Updated',note:'Changed'});assert.match(receiptText(customer,sale,[a,sale,paid,ed],true),/Current balance: Customer owes you — Rs\. 3,300/)});
console.log('TOTAL:',success,'passed;',failure,'failed');

await rm(temp,{recursive:true,force:true});
process.exitCode = failure ? 1 : 0;
