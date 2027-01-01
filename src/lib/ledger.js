import { fullRecord } from "./formatV3";
import { fullRecordV4 } from "./formatV4";
import { today, validDate } from "./dates";
import { timestampLabel } from "./display";

const MAX_ENTRY_AMOUNT = 1000000000;
const MAX_EVENT_AMOUNT = Number.MAX_SAFE_INTEGER;

export function canonicalEntry(e) {
  if (e.hash_version === 3) return fullRecord(e);
  if (e.hash_version === 4) return fullRecordV4(e);
  return [
    e.id,
    e.customer_id,
    e.type,
    String(e.amount),
    e.entry_date,
    e.due_date || "",
    e.prev_hash,
    ...(e.sale_id ? [e.sale_id] : []),
  ].join("|");
}
export function balanceOf(entries) {
  return entries.reduce(
    (sum, e) => sum + (e.type === "goods" ? Number(e.amount) : -Number(e.amount)),
    0,
  );
}
export function correctionIndex(entries) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const originalById = new Map();
  const groups = new Map();

  // A correction can itself be corrected. Entries point to earlier sequence numbers.
  for (const entry of [...entries].sort((a, b) => a.sequence_no - b.sequence_no)) {
    const target = byId.get(entry.corrects_id);
    const original = target ? (originalById.get(target.id) ?? target) : entry;
    originalById.set(entry.id, original);
    if (!groups.has(original.id)) groups.set(original.id, []);
    if (entry.corrects_id) groups.get(original.id).push(entry);
  }

  return {
    byId,
    originalFor: (entry) => originalById.get(entry.id) ?? entry,
    correctionsFor: (entry) => groups.get(originalById.get(entry.id)?.id ?? entry.id) ?? [],
  };
}

// Effective, grouped view of a transaction. Raw rows are never modified: corrections and
// edit/cancel events belong to their original entry and describe the latest saved state.
export function transactionIndex(entries) {
  const sorted = [...entries].sort((a, b) => a.sequence_no - b.sequence_no);
  const byId = new Map(sorted.map((entry) => [entry.id, entry]));
  const rootOf = new Map();
  const groups = new Map();

  for (const entry of sorted) {
    let rootId = entry.id;
    if (entry.corrects_id) {
      const root = rootOf.get(entry.corrects_id);
      if (!root) throw new Error("Invalid correction reference");
      rootId = root;
    } else {
      groups.set(entry.id, {
        id: entry.id,
        entry,
        original: entry,
        entries: [],
        net: 0,
        effectiveAmount: 0,
        effectiveNote: entry.note || "",
        cancelled: false,
        edited: false,
        timeline: [],
        latest: null,
      });
    }
    rootOf.set(entry.id, rootId);
    const group = groups.get(rootId);
    if (!group) throw new Error("Invalid ledger records");
    group.entries.push(entry);
  }

  for (const group of groups.values()) {
    const original = group.original;
    const originalAmount = Number(original.amount);
    if (
      !["goods", "payment"].includes(original.type) ||
      !Number.isSafeInteger(originalAmount) ||
      originalAmount < 1
    )
      throw new Error("Invalid ledger records");

    let signed = 0;
    let note = original.note || "";
    let cancelled = false;
    let edited = false;
    for (const entry of group.entries) {
      const isOriginal = entry.id === original.id;
      if (!isOriginal && cancelled) throw new Error("Invalid ledger records");
      const beforeSigned = signed;
      const beforeAmount = Math.abs(signed);
      const beforeNote = note;
      const beforeStatus = isOriginal ? "New" : cancelled ? "Cancelled" : "Active";
      const amount = Number(entry.amount);
      const kind = isOriginal
        ? "original"
        : entry.event_kind === "edit"
          ? "edit"
          : entry.event_kind === "cancel"
            ? "cancel"
            : "correction";
      let changeAmount = 0;
      let reason = "";

      if (isOriginal) {
        signed = original.type === "goods" ? originalAmount : -originalAmount;
        changeAmount = signed;
      } else if (kind === "edit") {
        const revised = Number(entry.revised_amount);
        if (
          !Number.isSafeInteger(revised) ||
          revised < 1 ||
          typeof entry.revised_note !== "string"
        )
          throw new Error("Invalid ledger records");
        signed = original.type === "goods" ? revised : -revised;
        note = entry.revised_note;
        changeAmount = signed - beforeSigned;
        reason = entry.note || "";
        edited = true;
      } else if (kind === "cancel") {
        signed = 0;
        changeAmount = signed - beforeSigned;
        reason = entry.note || "";
        edited = true;
        cancelled = true;
      } else {
        if (
          !["goods", "payment"].includes(entry.type) ||
          !Number.isSafeInteger(amount) ||
          amount < 1
        )
          throw new Error("Invalid ledger records");
        changeAmount = entry.type === "goods" ? amount : -amount;
        signed = beforeSigned + changeAmount;
        reason = entry.note || "";
        edited = true;
      }

      group.timeline.push({
        id: entry.id,
        entry,
        kind,
        sequenceNo: entry.sequence_no,
        timestamp: entry.created_at || null,
        userId: entry.user_id,
        entryDate: entry.entry_date,
        beforeAmount,
        afterAmount: Math.abs(signed),
        beforeNote,
        afterNote: note,
        beforeStatus,
        afterStatus: cancelled ? "Cancelled" : "Active",
        reason,
        changeAmount,
      });
    }
    group.net = signed;
    group.effectiveAmount = Math.abs(signed);
    group.effectiveNote = note;
    group.cancelled = cancelled;
    group.edited = edited;
    group.latest = group.timeline[group.timeline.length - 1];
  }

  return {
    byId,
    rootOf,
    groups,
    groupFor: (entry) => {
      const root = rootOf.get(entry?.id);
      return root ? (groups.get(root) ?? null) : null;
    },
    rootFor: (entry) => {
      const root = rootOf.get(entry?.id);
      return root ? (byId.get(root) ?? null) : null;
    },
    timelineFor: (entry) => {
      const root = rootOf.get(entry?.id);
      return root ? (groups.get(root)?.timeline ?? []) : [];
    },
  };
}

export const ledgerStatus = (group) =>
  group?.cancelled ? "Cancelled" : group?.edited ? "Edited" : "Active";

export { today, validDate };
export { entryErrors, validateEntry } from "./validation";

export async function checkChain(entries, digest) {
  let previous = "GENESIS",
    seq = 1,
    modernSeen = false;
  const seen = new Map();
  const rootOf = new Map();
  const groupSigned = new Map();
  const groupNote = new Map();
  const groupCancelled = new Map();
  const customer = entries[0]?.customer_id;

  for (const e of entries) {
    const sale = seen.get(e.sale_id);
    if (e.hash_version != null && e.hash_version !== 3 && e.hash_version !== 4) return e;
    if (
      e.hash_version === 4 &&
      (!["edit", "cancel"].includes(e.event_kind) || !e.corrects_id)
    )
      return e;
    if (e.hash_version !== 4 && e.event_kind != null) return e;

    const modern = e.hash_version === 3 || e.hash_version === 4;
    if (modern) {
      if (
        !e.user_id ||
        !e.created_at ||
        typeof e.note !== "string" ||
        (e.photo_path == null) !== (e.photo_sha256 == null) ||
        (e.photo_path != null &&
          (e.photo_path !== e.user_id + "/" + e.id + ".jpg" ||
            !/^[0-9a-f]{64}$/.test(e.photo_sha256)))
      )
        return e;
      try {
        if (e.hash_version === 3) fullRecord(e);
        else fullRecordV4(e);
      } catch {
        return e;
      }
    } else if (e.photo_sha256 != null || modernSeen) return e;

    if (
      (e.sale_id &&
        (!sale ||
          sale.type !== "goods" ||
          sale.corrects_id ||
          e.corrects_id ||
          e.type !== "payment" ||
          sale.sequence_no !== seq - 1 ||
          sale.entry_date !== e.entry_date ||
          Number(e.amount) > Number(sale.amount))) ||
      !e.id ||
      seen.has(e.id) ||
      e.customer_id !== customer ||
      !["goods", "payment"].includes(e.type) ||
      !Number.isSafeInteger(Number(e.amount)) ||
      Number(e.amount) < 0 ||
      Number(e.amount) > (e.event_kind ? MAX_EVENT_AMOUNT : MAX_ENTRY_AMOUNT) ||
      (e.event_kind == null && Number(e.amount) < 1) ||
      !validDate(e.entry_date) ||
      (e.due_date &&
        (e.type !== "goods" || !validDate(e.due_date) || e.due_date < e.entry_date)) ||
      (e.corrects_id && !seen.has(e.corrects_id)) ||
      (e.corrects_id && !String(e.note || "").trim()) ||
      e.sequence_no !== seq ||
      e.prev_hash !== previous ||
      (await digest(canonicalEntry(e))) !== e.hash
    )
      return e;

    const isOriginal = !e.corrects_id;
    let root;
    if (isOriginal) {
      root = e.id;
      rootOf.set(e.id, root);
    } else {
      const target = seen.get(e.corrects_id);
      root = rootOf.get(target.id);
      if (!root) return e;
      rootOf.set(e.id, root);
      if (groupCancelled.get(root)) return e;
      if (e.hash_version === 4 && (!target || target.corrects_id || target.event_kind))
        return e;
      if (target?.event_kind && e.hash_version !== 4) return e;
    }

    const before = groupSigned.get(root) ?? 0;
    const signedAmount = e.type === "goods" ? Number(e.amount) : -Number(e.amount);
    const original = seen.get(root) ?? e;

    if (isOriginal) {
      groupSigned.set(root, signedAmount);
      groupNote.set(root, e.note);
      groupCancelled.set(root, false);
    } else if (e.hash_version === 4) {
      if (e.photo_path != null || e.photo_sha256 != null || e.sale_id || e.due_date)
        return e;
      if (e.event_kind === "edit") {
        const revised = Number(e.revised_amount);
        if (
          !Number.isSafeInteger(revised) ||
          revised < 1 ||
          revised > MAX_ENTRY_AMOUNT ||
          typeof e.revised_note !== "string" ||
          e.revised_note.length > 1000
        )
          return e;
        const signedNew = original.type === "goods" ? revised : -revised;
        const delta = signedNew - before;
        if (delta === 0 && groupNote.get(root) === e.revised_note) return e;
        const eventType = delta > 0 ? "goods" : delta < 0 ? "payment" : original.type;
        const eventAmount = Math.abs(delta);
        if (
          e.type !== eventType ||
          Number(e.amount) !== eventAmount ||
          eventAmount > MAX_EVENT_AMOUNT
        )
          return e;
        groupSigned.set(root, signedNew);
        groupNote.set(root, e.revised_note);
      } else if (e.event_kind === "cancel") {
        if (
          e.revised_amount == null ||
          Number(e.revised_amount) !== 0 ||
          e.revised_note != null ||
          Number(e.amount) !== Math.abs(before)
        )
          return e;
        const reversal = -before;
        const eventType = reversal > 0 ? "goods" : reversal < 0 ? "payment" : original.type;
        if (e.type !== eventType || Math.abs(reversal) > MAX_EVENT_AMOUNT) return e;
        groupSigned.set(root, 0);
        groupCancelled.set(root, true);
      } else {
        return e;
      }
    } else {
      groupSigned.set(root, before + signedAmount);
    }

    seen.set(e.id, e);
    if (modern) modernSeen = true;
    previous = e.hash;
    seq++;
  }
  return null;
}
export function whatsappUrl(phone, message) {
  if (!/^03[0-9]{9}$/.test(phone)) throw new Error("Invalid receipt phone");
  // Preserve intended newlines, strip other controls and directional overrides.
  message = String(message).replace(
    /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,
    "",
  );
  return `https://wa.me/${phone.replace(/^0/, "92")}?text=${encodeURIComponent(message)}`;
}
export const money = (value) => `Rs. ${Number(value).toLocaleString("en-US")}`;

export const balanceLabel = (value) =>
  value > 0 ? "Customer owes you" : value < 0 ? "Customer advance" : "Paid · Balance clear";
export const entryLabel = (entry) =>
  entry.event_kind === "edit"
    ? "Edit record"
    : entry.event_kind === "cancel"
      ? "Cancellation record"
      : entry.corrects_id
        ? "Balance adjustment"
        : entry.type === "goods"
          ? "Udhaar diya"
          : "Payment mili";

// Read-only allocation. Never write allocation results over original entries/hashes.
// Corrections and edit/cancel events belong to their original transaction; they are
// never counted as new sales or new cash payments.
export function settleLedger(entries, asOf = today()) {
  const groups = new Map();
  const rootOf = new Map();
  const customer = entries[0]?.customer_id;
  for (const entry of [...entries].sort((a, b) => a.sequence_no - b.sequence_no)) {
    const event = entry.event_kind === "edit" || entry.event_kind === "cancel";
    const amount = Number(entry.amount);
    if (
      entry.customer_id !== customer ||
      rootOf.has(entry.id) ||
      !["goods", "payment"].includes(entry.type) ||
      !Number.isSafeInteger(amount) ||
      amount < (event ? 0 : 1) ||
      amount > (event ? MAX_EVENT_AMOUNT : MAX_ENTRY_AMOUNT)
    )
      throw new Error("Invalid ledger records");
    const root = entry.corrects_id ? rootOf.get(entry.corrects_id) : entry.id;
    if (!root) throw new Error("Invalid correction reference");
    rootOf.set(entry.id, root);
    if (!groups.has(root)) groups.set(root, { entry, net: 0 });
    groups.get(root).net +=
      entry.type === "goods" ? Number(entry.amount) : -Number(entry.amount);
  }
  // Reserve money paid at checkout for its own sale before allocating other payments.
  // Corrections/edit/cancel events to either row are included in its group's net amount.
  const paymentsBySale = new Map();
  let reserved = 0;
  for (const payment of groups.values()) {
    const sale = groups.get(payment.entry.sale_id);
    if (!sale || sale.entry.type !== "goods" || paymentsBySale.has(sale.entry.id)) continue;
    paymentsBySale.set(sale.entry.id, payment.entry);
    sale.paidAtSale = Math.min(Math.max(0, sale.net), Math.max(0, -payment.net));
    reserved += sale.paidAtSale;
  }
  let available =
    [...groups.values()].reduce((sum, group) => sum + Math.max(0, -group.net), 0) -
    reserved;
  const obligations = [...groups.values()]
    .filter((group) => group.net > 0)
    .sort(
      (a, b) =>
        a.entry.entry_date.localeCompare(b.entry.entry_date) ||
        a.entry.sequence_no - b.entry.sequence_no,
    );
  for (const group of obligations) {
    const paid = group.paidAtSale || 0;
    const other = Math.min(available, group.net - paid);
    group.allocated = paid + other;
    available -= other;
    group.remaining = group.net - group.allocated;
    // A payment reversed beyond zero creates an undated balance, never a fake overdue sale.
    group.due = group.entry.type === "goods" ? group.entry.due_date : null;
    group.overdue = group.remaining > 0 && Boolean(group.due) && group.due < asOf;
    group.dueToday = group.remaining > 0 && group.due === asOf;
  }
  return {
    groups,
    paymentsBySale,
    rootOf,
    obligations,
    advance: available,
    overdue: obligations.filter((group) => group.overdue),
    dueToday: obligations.filter((group) => group.dueToday),
    outstanding: obligations.reduce((sum, group) => sum + group.remaining, 0),
  };
}
export function linkedSaleBalanceLabel(sale, payment) {
  const remaining = sale.net + payment.net;
  return remaining < 0
    ? `Credit from sale: ${money(-remaining)}`
    : `Remaining on sale: ${money(remaining)}`;
}
export function receiptText(customer, entry, entries, includeHash = false) {
  const tx = transactionIndex(entries);
  const group = tx.groupFor(entry);
  if (!group) throw new Error("Invalid ledger records");
  const original = group.original;
  const isOriginal = entry.id === original.id;
  const status = ledgerStatus(group);
  const linkedPaymentEntry =
    original.type === "goods" && !original.sale_id
      ? entries.find((row) => row.sale_id === original.id) || null
      : null;
  let saleGroup = null;
  let paymentGroup = null;
  if (original.sale_id) {
    const saleEntry = tx.byId.get(original.sale_id);
    saleGroup = saleEntry ? tx.groupFor(saleEntry) : null;
    paymentGroup = group;
  } else if (linkedPaymentEntry) {
    saleGroup = group;
    paymentGroup = tx.groupFor(linkedPaymentEntry);
  }
  const linked = Boolean(saleGroup && paymentGroup && saleGroup.id !== paymentGroup.id);
  const lines = [
    "Parchi Book — Receipt",
    `Customer: ${customer.name}`,
    `Shop: ${customer.shop_no}`,
  ];

  if (linked) {
    const statusSuffix = (g) =>
      g.cancelled ? " (Cancelled)" : g.edited ? " (Edited)" : "";
    lines.push(
      `Goods #${saleGroup.original.sequence_no}: ${money(saleGroup.effectiveAmount)}${statusSuffix(saleGroup)}`,
      `Paid now #${paymentGroup.original.sequence_no}: ${money(paymentGroup.effectiveAmount)}${statusSuffix(paymentGroup)}`,
      linkedSaleBalanceLabel(saleGroup, paymentGroup),
    );
  } else if (isOriginal) {
    const label = original.type === "goods" ? "Udhaar diya" : "Payment mili";
    if (!group.edited) {
      lines.push(
        `Entry #${original.sequence_no}`,
        `${label}: ${money(group.effectiveAmount)}`,
      );
    } else {
      lines.push(
        `Entry #${original.sequence_no}`,
        `Original recorded: ${label} ${money(original.amount)}`,
        `Latest effective: ${money(group.effectiveAmount)} · ${status}`,
      );
    }
  } else if (entry.event_kind === "cancel") {
    lines.push(
      `Cancellation #${entry.sequence_no}`,
      `For Entry #${original.sequence_no}`,
      `Status: Cancelled`,
      `Latest effective amount: ${money(0)}`,
      Number(entry.amount) > 0
        ? `Recorded reversal: ${entry.type === "goods" ? "Increases" : "Reduces"} balance by ${money(entry.amount)}`
        : "Recorded reversal: no balance change",
    );
  } else if (entry.event_kind === "edit") {
    lines.push(
      `Edit #${entry.sequence_no}`,
      `For Entry #${original.sequence_no}`,
      `Latest effective amount: ${money(group.effectiveAmount)}${group.cancelled ? " · Cancelled" : ""}`,
      Number(entry.amount) === 0
        ? "Recorded change: no balance change"
        : `Recorded change: ${entry.type === "goods" ? "Increases" : "Reduces"} balance by ${money(entry.amount)}`,
      `Effective description: ${group.effectiveNote || "—"}`,
    );
  } else {
    lines.push(
      `Entry #${entry.sequence_no}`,
      `${entryLabel(entry)}: ${money(entry.amount)}`,
      `Correction for Entry #${original.sequence_no}`,
      `${entry.type === "goods" ? "Increases" : "Reduces"} balance. This is not a cash receipt.`,
      `Latest effective amount: ${money(group.effectiveAmount)}${group.cancelled ? " · Cancelled" : ""}`,
    );
  }

  if (
    !linked &&
    group.effectiveNote &&
    !lines.some((line) => line.startsWith("Description:"))
  )
    lines.push(`Description: ${group.effectiveNote}`);
  if (!isOriginal) lines.push(`Reason: ${entry.note || "—"}`);
  lines.push(`Date: ${original.entry_date}`);
  const receiptDue = (saleGroup?.original ?? original).due_date;
  if (receiptDue) lines.push(`Due: ${receiptDue}`);
  if (!isOriginal) lines.push(`Recorded: ${timestampLabel(entry.created_at)} (PKT)`);

  if (isOriginal && !group.edited && (!linked || (!saleGroup.edited && !paymentGroup.edited))) {
    const end = linked ? paymentGroup.original.sequence_no : original.sequence_no;
    const balance = balanceOf(entries.filter((row) => row.sequence_no <= end));
    lines.push(
      `Balance after transaction: ${balanceLabel(balance)} — ${money(Math.abs(balance))}`,
    );
  } else {
    const balance = balanceOf(entries);
    lines.push(`Current balance: ${balanceLabel(balance)} — ${money(Math.abs(balance))}`);
  }

  if (includeHash) {
    if (linked) {
      lines.push(`Goods hash: ${saleGroup.original.hash}`);
      lines.push(`Payment hash: ${paymentGroup.original.hash}`);
      if (saleGroup.latest && saleGroup.latest.id !== saleGroup.original.id)
        lines.push(`Latest goods change hash: ${saleGroup.latest.entry.hash}`);
      if (paymentGroup.latest && paymentGroup.latest.id !== paymentGroup.original.id)
        lines.push(`Latest payment change hash: ${paymentGroup.latest.entry.hash}`);
      if (!isOriginal) lines.push(`Recorded change hash: ${entry.hash}`);
    } else {
      lines.push(`Verification hash: ${entry.hash}`);
      if (isOriginal && group.latest && group.latest.id !== original.id)
        lines.push(`Latest change hash: ${group.latest.entry.hash}`);
    }
    lines.push("Keep this hash to compare with the saved entry.");
  }
  return lines.join("\n");
}
