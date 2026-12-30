// Preserve six fractional digits. Date.toISOString alone would discard microseconds.
export function utcTime(value) {
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,6}))?(Z|[+-]\d\d:\d\d)$/.exec(
    value,
  );
  if (!match) throw Error("Invalid timestamp");
  const second = new Date(match[1] + match[3]).toISOString().slice(0, 19);
  return second + "." + (match[2] || "").padEnd(6, "0") + "Z";
}
export function fullRecord(e) {
  return JSON.stringify([
    "PB3",
    e.id,
    e.user_id,
    e.customer_id,
    String(e.sequence_no),
    e.type,
    String(e.amount),
    e.entry_date,
    e.due_date ?? null,
    e.note,
    e.photo_path ?? null,
    e.photo_sha256 ?? null,
    e.corrects_id ?? null,
    e.sale_id ?? null,
    utcTime(e.created_at),
    e.prev_hash,
  ]);
}
