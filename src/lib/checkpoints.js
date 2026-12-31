// Keys are customer UUIDs. Each list contains a customer digest followed by entry digests.
export function compareRecords(before, now) {
  const additions = [];
  for (const key of Object.keys(before)) {
    const old = before[key],
      next = now[key];
    if (!next) return { issue: "Customer missing", key, index: 0 };
    if (next.length < old.length)
      return {
        issue: "Missing entries",
        key,
        index: next.length,
        expected: old.length - 1,
        actual: next.length - 1,
      };
    for (let i = 0; i < old.length; i++) {
      if (old[i] !== next[i])
        return {
          issue: i ? "Saved entry differs" : "Customer details changed",
          key,
          index: i,
        };
    }
  }
  for (const key of Object.keys(now)) {
    for (let i = before[key]?.length || 0; i < now[key].length; i++)
      additions.push({ key, index: i });
  }
  return { additions };
}
