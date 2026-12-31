import { balanceOf } from "./ledger";
import { supabase } from "../config/supabase";

export { failure } from "./errors";
// Read every page; Supabase's default row cap must not truncate balances or chains.
async function pages(table, customerId) {
  let rows = [];
  for (let offset = 0; ; offset += 500) {
    let query = supabase
      .from(table)
      .select("*")
      .order(table === "entries" && customerId ? "sequence_no" : "created_at")
      .order("id")
      .range(offset, offset + 499);
    if (customerId) query = query.eq("customer_id", customerId);
    const { data, error } = await query;
    if (error) throw error;
    rows = rows.concat(data);
    if (data.length < 500) return rows;
  }
}
export const getCustomerRows = () => pages("customers");
export const getEntries = (id) => pages("entries", id);
export async function getCustomers() {
  const [customers, entries] = await Promise.all([pages("customers"), pages("entries")]);
  const byCustomer = new Map();
  for (const entry of entries) {
    if (!byCustomer.has(entry.customer_id)) byCustomer.set(entry.customer_id, []);
    byCustomer.get(entry.customer_id).push(entry);
  }
  return customers
    .map((c) => {
      const rows = byCustomer.get(c.id) || [];
      const latest = rows.reduce(
        (last, row) => (!last || row.sequence_no > last.sequence_no ? row : last),
        null,
      );
      return {
        ...c,
        shopNo: c.shop_no,
        balance: balanceOf(rows),
        latest,
        bills: rows.map(({ sequence_no, id, created_at }) => ({
          sequence_no,
          id,
          created_at,
        })),
      };
    })
    .sort(
      (a, b) =>
        Date.parse(b.latest?.created_at || b.created_at) -
        Date.parse(a.latest?.created_at || a.created_at),
    );
}
export async function getLedger(id) {
  const { data: customer, error } = await supabase
    .from("customers")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw error;
  return { customer, entries: await getEntries(id) };
}
export async function getDetail(id) {
  const { data: entry, error } = await supabase
    .from("entries")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw error;
  const ledger = await getLedger(entry.customer_id);
  return { ...ledger, entry };
}

export async function appendEntry(p) {
  const { error } = await supabase.rpc("append_verified_entry", {
    p_id: p.id,
    p_customer: p.customerId,
    p_type: p.type,
    p_amount: p.amount,
    p_paid: p.paidNow || 0,
    p_date: p.date,
    p_due: p.due,
    p_note: p.note,
    p_photo: p.path,
    p_photo_hash: p.photoHash || null,
    p_corrects: p.correctsId,
  });
  if (error) throw error;
}
export async function editEntry(p) {
  const { error } = await supabase.rpc("edit_verified_entry", {
    p_id: p.id,
    p_target: p.targetId,
    p_new_amount: p.revisedAmount,
    p_new_note: p.revisedNote,
    p_reason: p.reason,
  });
  if (error) throw error;
}
export async function cancelEntry(p) {
  const { error } = await supabase.rpc("cancel_verified_entry", {
    p_id: p.id,
    p_target: p.targetId,
    p_reason: p.reason,
  });
  if (error) throw error;
}
