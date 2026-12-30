import { utcTime } from "./formatV3";

// Version 4 events include the edit/cancel metadata in the hashed payload.
// Keep this array in the same order and representation as public.pb_digest_v4.
export function fullRecordV4(e) {
  return JSON.stringify([
    "PB4",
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
    e.event_kind,
    e.revised_amount == null ? null : String(e.revised_amount),
    e.revised_note ?? null,
  ]);
}
