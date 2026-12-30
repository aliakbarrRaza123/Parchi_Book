export function dateLabel(date) {
  if (!date) return "—";
  const [year, month, day] = date.split("-");
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  return Number(day) + " " + months[Number(month) - 1] + " " + year;
}
export function timestampLabel(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Karachi",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  }
}
export function customerLabel(customer) {
  const shop = String(customer.shop_no ?? customer.shopNo).replace(
    /^(?:shop\s*)?#?\s*/i,
    "",
  );
  const phone = customer.phone.replace(/^(\d{4})(\d{7})$/, "$1-$2");
  return "Shop #" + shop + " • " + phone;
}
