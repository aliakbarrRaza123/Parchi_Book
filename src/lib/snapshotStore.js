// Switch the pointer only after every small chunk has been written.
export function snapshotStore(storage, key, random) {
  async function read() {
    const pointer = await storage.get(key);
    if (!pointer) return null;
    const { prefix, count } = JSON.parse(pointer);
    let raw = "";
    for (let i = 0; i < count; i++) {
      const part = await storage.get(prefix + i);
      if (!part) throw Error("Device checkpoint unavailable");
      raw += part;
    }
    return JSON.parse(raw);
  }
  async function write(snapshot) {
    const previous = JSON.parse((await storage.get(key)) || "null");
    const prefix = key + "." + random() + ".";
    const data = JSON.stringify(snapshot);
    const count = Math.ceil(data.length / 1500);
    for (let i = 0; i < count; i++)
      await storage.set(prefix + i, data.slice(i * 1500, (i + 1) * 1500));
    await storage.set(key, JSON.stringify({ prefix, count }));
    if (previous)
      for (let i = 0; i < previous.count; i++)
        await storage.remove(previous.prefix + i).catch(() => {});
  }
  return { read, write };
}
