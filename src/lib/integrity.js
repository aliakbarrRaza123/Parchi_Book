import { fullRecord, utcTime } from "./formatV3";
import { fullRecordV4 } from "./formatV4";
import { checkChain } from "./ledger";
import { compareRecords } from "./checkpoints";

export async function inspectBook({
  owner,
  customers,
  entriesFor,
  digest,
  photoHash,
  active = () => true,
}) {
  const records = Object.create(null),
    details = Object.create(null);
  const result = { count: 0, photos: 0, legacy: 0, records, details };
  for (const c of customers) {
    if (!active() || c.user_id !== owner || records[c.id]) throw Error("Account changed");
    const entries = await entriesFor(c.id);
    details[c.id] = { customer: c, entries };
    const bad = await checkChain(entries, digest);
    if (bad)
      return { ...result, issue: "Chain or entry fields changed", customer: c, entry: bad };
    const fingerprint = await digest(
      JSON.stringify([c.id, c.user_id, c.name, c.shop_no, c.phone, utcTime(c.created_at)]),
    );
    const list = [fingerprint];
    for (const e of entries) {
      if (!active()) throw Error("Cancelled");
      const problem = (issue) => ({ ...result, issue, customer: c, entry: e });
      if (e.customer_id !== c.id || e.user_id !== owner)
        return problem("Owner or customer changed");
      let photo = null;
      if (e.photo_path != null) {
        if (
          !e.photo_path.startsWith(owner + "/") ||
          e.photo_path.split("/").length !== 2 ||
          !/^[-\w.]+\.(jpe?g|png|webp)$/i.test(e.photo_path.split("/")[1])
        )
          return problem("Invalid photo location");
        try {
          photo = await photoHash(e.photo_path);
        } catch (err) {
          return {
            ...problem(
              err.missing ? "Photo missing or inaccessible" : "Photo could not be verified",
            ),
            incomplete: true,
          };
        }
        if (!photo) return { ...problem("Photo unavailable"), incomplete: true };
        if ((e.hash_version === 3 || e.hash_version === 4) && photo !== e.photo_sha256)
          return problem("Photo contents changed");
        result.photos++;
      }
      if (e.hash_version !== 3 && e.hash_version !== 4) result.legacy++;
      // The baseline also covers the fields omitted by historical hashes.
      list.push(
        await digest(
          JSON.stringify([
            e.hash_version === 4 ? fullRecordV4(e) : fullRecord(e),
            e.hash_version ?? null,
            e.hash,
            photo,
          ]),
        ),
      );
      result.count++;
    }
    records[c.id] = list;
  }
  return result;
}
export function compareBook(previous, book) {
  const delta = compareRecords(previous, book.records);
  if (!delta.issue) return delta;
  const detail = book.details[delta.key];
  return { ...delta, customer: detail?.customer, entry: detail?.entries[delta.index - 1] };
}
export function matchesWrite(book, additions, request) {
  if (!request || !additions.length) return false;
  const details = book.details[request.customerId];
  if (!details || additions.some((a) => a.key !== request.customerId)) return false;
  const { customer, entries } = details;
  if (request.eventKind === "edit" || request.eventKind === "cancel") {
    if (additions.length !== 1) return false;
    const event = entries[additions[0].index - 1];
    if (
      !event ||
      event.hash_version !== 4 ||
      event.event_kind !== request.eventKind ||
      event.id !== request.id ||
      event.customer_id !== request.customerId ||
      event.corrects_id !== request.targetId ||
      event.note !== request.reason
    )
      return false;
    if (request.eventKind === "edit")
      return (
        Number(event.revised_amount) === Number(request.revisedAmount) &&
        event.revised_note === request.revisedNote
      );
    return Number(event.revised_amount) === 0 && event.revised_note == null;
  }
  if (request.newCustomer)
    return (
      additions.length === 1 &&
      additions[0].index === 0 &&
      customer.name === request.name &&
      customer.shop_no === request.shop_no &&
      customer.phone === request.phone
    );
  const e = entries[additions[0].index - 1],
    paid = entries[additions[0].index];
  return (
    e?.hash_version === 3 &&
    e.id === request.id &&
    !e.sale_id &&
    e.type === request.type &&
    Number(e.amount) === request.amount &&
    e.entry_date === request.date &&
    e.due_date === request.due &&
    e.note === request.note &&
    e.corrects_id === request.correctsId &&
    e.photo_path === request.path &&
    e.photo_sha256 === (request.photoHash ?? null) &&
    (request.paidNow > 0
      ? additions.length === 2 &&
        paid?.hash_version === 3 &&
        paid.sale_id === e.id &&
        paid.note === "Paid at sale" &&
        paid.photo_path == null &&
        Number(paid.amount) === request.paidNow
      : additions.length === 1)
  );
}
