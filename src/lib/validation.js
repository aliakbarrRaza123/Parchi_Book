import { today, validDate } from "./dates";
// Pure helpers are shared by forms and unit tests. SQL remains the security boundary.
export const hasControls = (value) =>
  /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value);
export const cleanText = (value) => value.trim().replace(/ +/g, " ");
export function normalizePhone(value) {
  const digits = value.replace(/[ -]/g, "");
  return digits.replace(/^\+923/, "03");
}
export function validName(value) {
  const length = cleanText(value).length;
  return length >= 2 && length <= 60 && !hasControls(value);
}
export function validateCustomer(name, shop, phone) {
  if (!validName(name))
    return "Use 2 to 60 characters for the name without control characters.";
  if (!cleanText(shop) || cleanText(shop).length > 20 || hasControls(shop))
    return "Use 1 to 20 characters for the shop number.";
  if (!/^03[0-9]{9}$/.test(normalizePhone(phone)))
    return "Enter a Pakistani mobile number starting with 03 or +923.";
  return "";
}
export function validPublicConfig(url, key) {
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash
    )
      return false;
    if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
    // Legacy anon JWTs are public too. This is config validation, NOT token verification.
    const parts = String(key).split(".");
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.role === "anon";
  } catch {
    return false;
  }
}
export function photoFormat(buffer) {
  const b = new Uint8Array(buffer);
  if (b.length === 0 || b.length > 5242880) return null;
  if (b[0] === 255 && b[1] === 216 && b[2] === 255)
    return { mime: "image/jpeg", extension: "jpg" };
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v))
    return { mime: "image/png", extension: "png" };
  if (
    String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...b.slice(8, 12)) === "WEBP"
  )
    return { mime: "image/webp", extension: "webp" };
  return null;
}

export function validPassword(value) {
  return value.length >= 8 && /[a-z]/i.test(value) && /[0-9]/.test(value);
}
export function entryErrors(f) {
  const errors = {};
  if (!["goods", "payment"].includes(f.type)) errors.type = "Choose Goods or Payment.";
  if (
    !/^\d+$/.test(String(f.amount)) ||
    Number(f.amount) < 1 ||
    Number(f.amount) > 1000000000
  )
    errors.amount = "Enter whole rupees between 1 and 1,000,000,000.";
  if (f.paidNow !== undefined && f.paidNow !== "") {
    if (
      !/^\d+$/.test(String(f.paidNow)) ||
      Number(f.paidNow) > Number(f.amount) ||
      (Number(f.paidNow) > 0 && (f.type !== "goods" || f.correctsId))
    )
      errors.paidNow = "Enter whole rupees from 0 to the goods total.";
  }
  if (!validDate(f.date)) errors.date = "Choose a valid entry date (YYYY-MM-DD).";
  else if (f.date > today()) errors.date = "Entry date cannot be after today.";
  if (f.type === "payment" && f.due) errors.due = "Payments cannot have a due date.";
  else if (f.due && !validDate(f.due)) errors.due = "Choose a valid due date (YYYY-MM-DD).";
  else if (f.due && validDate(f.date) && f.due < f.date)
    errors.due = "Due date must be on or after the entry date.";
  if ((f.note || "").length > 1000) errors.note = "Keep the note within 1,000 characters.";
  else if (f.correctsId && !(f.note || "").trim())
    errors.note = "Explain why this correction is needed.";
  return errors;
}
export function validateEntry(f) {
  return Object.values(entryErrors(f))[0] || "";
}
export function editErrors(f) {
  const errors = {};
  if (
    !/^\d+$/.test(String(f.amount ?? "")) ||
    Number(f.amount) < 1 ||
    Number(f.amount) > 1000000000
  )
    errors.amount = "Enter whole rupees between 1 and 1,000,000,000.";
  const note = String(f.note ?? "");
  if (note.length > 1000) errors.note = "Keep the description within 1,000 characters.";
  const reason = String(f.reason ?? "").trim();
  if (!reason) errors.reason = "Explain why this entry is being edited.";
  else if (reason.length > 1000) errors.reason = "Keep the reason within 1,000 characters.";
  if (
    !errors.amount &&
    !errors.note &&
    Number(f.amount) === Number(f.effectiveAmount) &&
    note.trim() === String(f.effectiveNote ?? "").trim()
  )
    errors.form = "Change the amount or description before saving.";
  return errors;
}
export function cancelErrors(f) {
  const errors = {};
  const reason = String(f.reason ?? "").trim();
  if (!reason) errors.reason = "Explain why this entry is being cancelled.";
  else if (reason.length > 1000) errors.reason = "Keep the reason within 1,000 characters.";
  return errors;
}
