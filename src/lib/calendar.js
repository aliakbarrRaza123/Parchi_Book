// Calendar values are date-only strings. UTC avoids device-timezone day shifts.
export function calendarMonth(year, month) {
  const first = new Date(0);
  first.setUTCFullYear(year, month, 1);
  const last = new Date(first);
  last.setUTCMonth(month + 1, 0);
  return {
    title: first.toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
    cells: [
      ...Array(first.getUTCDay()).fill(null),
      ...Array.from({ length: last.getUTCDate() }, (_, index) => {
        const day = index + 1;
        return {
          day,
          value: `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        };
      }),
    ],
  };
}
export function moveMonth(year, month, delta) {
  const date = new Date(0);
  date.setUTCFullYear(year, month + delta, 1);
  return [date.getUTCFullYear(), date.getUTCMonth()];
}
