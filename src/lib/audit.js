import { Platform } from "react-native";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { supabase } from "../config/supabase";
import { getEntries, getCustomerRows } from "./api";
import { inspectBook, compareBook, matchesWrite } from "./integrity";
import { snapshotStore } from "./snapshotStore";

const storage =
  Platform.OS === "web"
    ? {
        get: async (key) => localStorage.getItem(key),
        set: async (k, v) => localStorage.setItem(k, v),
        remove: async (k) => localStorage.removeItem(k),
      }
    : {
        get: (k) => SecureStore.getItemAsync(k),
        set: (k, v) =>
          SecureStore.setItemAsync(k, v, {
            keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
          }),
        remove: (k) => SecureStore.deleteItemAsync(k),
      };
const digest = (text) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);
export async function photoDigest(bytes) {
  const buffer = await Crypto.digest(
    Crypto.CryptoDigestAlgorithm.SHA256,
    new Uint8Array(bytes),
  );
  return Array.from(new Uint8Array(buffer), (v) => v.toString(16).padStart(2, "0")).join(
    "",
  );
}
async function session(owner) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session || data.session.user.id !== owner)
    throw Error("Account changed");
  return data.session;
}
async function timedFetch(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok)
      throw Object.assign(Error("Unavailable"), { missing: response.status === 404 });
    return await response.arrayBuffer();
  } finally {
    clearTimeout(timer);
  }
}
async function downloadHash(path, owner) {
  const { access_token } = await session(owner);
  const url =
    process.env.EXPO_PUBLIC_SUPABASE_URL +
    "/storage/v1/object/authenticated/parchis/" +
    path +
    "?check=" +
    Crypto.randomUUID();
  const bytes = await timedFetch(url, {
    headers: {
      apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      Authorization: "Bearer " + access_token,
    },
  });
  return photoDigest(bytes);
}
async function run(owner, { request, approve, active = () => true }) {
  await session(owner);
  const key = "pb3." + (await digest(process.env.EXPO_PUBLIC_SUPABASE_URL + "|" + owner));
  const store = snapshotStore(storage, key, Crypto.randomUUID);
  const local = await store.read();
  if (request && !local) return { issue: "Initial review needed" };
  const book = await inspectBook({
    owner,
    customers: await getCustomerRows(),
    entriesFor: getEntries,
    digest,
    photoHash: (path) => downloadHash(path, owner),
    active,
  });
  const finish = (extra) => ({ ...book, ...extra, history: local?.history || [] });
  if (book.issue) return finish({});
  if (request) {
    const detail = book.details[request.customerId];
    const added = request.newCustomer
      ? 0
      : detail?.entries.find((row) => row.id === request.id)?.sequence_no;
    const expected = [{ key: request.customerId, index: added }];
    if (request.paidNow > 0) expected.push({ key: request.customerId, index: added + 1 });
    if (added == null || !matchesWrite(book, expected, request))
      return finish({ issue: "Saved data needs review" });
  }
  const delta = compareBook(local?.records || {}, book);
  if (delta.issue) return finish(delta);
  const first = !local;
  const needsSave = first || delta.additions.length > 0;
  const fingerprint = await digest(JSON.stringify(book.records));
  const auto = !first && matchesWrite(book, delta.additions, request);
  if (needsSave && !auto && approve !== fingerprint) {
    return finish({
      incomplete: true,
      review: fingerprint,
      first,
      added: delta.additions.length,
      issue: first
        ? "Review the current records before trusting a starting point."
        : "New records need review before extending the checkpoint.",
    });
  }
  if (!active()) throw Error("Cancelled");
  await session(owner);
  const history = [
    { time: new Date().toISOString(), count: book.count },
    ...(local?.history || []),
  ].slice(0, 5);
  await store.write({ records: book.records, history });
  return { ...book, history };
}
// Keep a delayed save and a manual check from overwriting one another.
let queue = Promise.resolve();
export function audit(owner, options = {}) {
  const next = queue.then(() => run(owner, options));
  queue = next.catch(() => {});
  return next;
}
export async function checkpointAfterSave(request) {
  try {
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve({ issue: "Verification pending" }), 12000);
    });
    const result = await Promise.race([
      audit(request.userId, { request }),
      timeout,
    ]).finally(() => clearTimeout(timer));
    return result.issue ? "pending" : "device";
  } catch {
    return "pending";
  }
}
