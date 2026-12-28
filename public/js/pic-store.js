// A small memory of the pictures bitmaps.js has drawn, in IndexedDB, so that the next launch (or the next time a board size comes back)
// does not draw them again: key -> the PNG as an ArrayBuffer, and the day it was last used. Everything here may fail (no IndexedDB, a
// private window, a full disk, a blocked upgrade): every function then answers as if the store were empty and never throws, and the
// caller draws as it always did. Nothing of this is in the service worker's cache, so its cleanup never touches it.
const DB = 'michis-pics';
const STORE = 'pics';
export const MAX_RECORDS = 300;
const TOUCH_MS = 24 * 3600 * 1000; // the date of use is refreshed at most this often: reading never means writing
const PRUNE_EVERY = 25; // puts between two checks of the size

let opened = null;
function open() {
  if (!opened) {
    opened = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'key' }).createIndex('used', 'used'); };
        req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); opened = null; }; resolve(req.result); };
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch { resolve(null); }
    });
  }
  return opened;
}

const done = (tx) => new Promise((resolve) => { tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false); tx.onabort = () => resolve(false); });

/**
 * Which records to drop to keep `max`: the least recently used first (ties: the key that sorts first, so the choice never moves).
 * records: [{ key, used }]. Returns the keys.
 */
export function pruneChoice(records, max = MAX_RECORDS) {
  const extra = records.length - max;
  if (extra <= 0) return [];
  return records.slice().sort((a, b) => a.used - b.used || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).slice(0, extra).map((r) => r.key);
}

/** Whether a record last used at `used` is worth writing again (a day or more old). */
export const staleUse = (used, now = Date.now()) => !(now - used < TOUCH_MS);

/** The pictures stored under these keys, in ONE transaction: a Map key -> ArrayBuffer (only the hits; empty on any failure). */
export async function getMany(keys) {
  const out = new Map();
  if (!keys.length) return out;
  try {
    const db = await open();
    if (!db) return out;
    const tx = db.transaction(STORE, 'readonly');
    const store = tx.objectStore(STORE);
    const old = [];
    for (const key of keys) {
      const req = store.get(key);
      req.onsuccess = () => { const r = req.result; if (r && r.buf instanceof ArrayBuffer) { out.set(key, r.buf); if (staleUse(r.used)) old.push(key); } };
    }
    await done(tx);
    if (old.length) touch(db, old);
  } catch { /* an empty answer */ }
  return out;
}

/** Refreshes the date of use of the records read (a later transaction of their own, never part of the read). */
function touch(db, keys) {
  try {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const now = Date.now();
    for (const key of keys) {
      const req = store.get(key);
      req.onsuccess = () => { if (req.result) store.put({ ...req.result, used: now }); };
    }
  } catch { /* the date stays as it was */ }
}

let puts = 0;
/** Keeps one picture (the PNG bytes of `key`). Fire and forget: resolves true or false, never throws. */
export async function put(key, buf) {
  try {
    const db = await open();
    if (!db) return false;
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ key, buf, used: Date.now() });
    const ok = await done(tx);
    if (ok && ++puts % PRUNE_EVERY === 0) prune(db);
    return ok;
  } catch { return false; }
}

/** Drops the least recently used records beyond MAX_RECORDS (reads only keys and dates, never the pictures). */
async function prune(db) {
  try {
    const records = await new Promise((resolve) => {
      const list = [];
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).index('used').openKeyCursor();
      req.onsuccess = () => { const c = req.result; if (c) { list.push({ key: c.primaryKey, used: c.key }); c.continue(); } else resolve(list); };
      req.onerror = () => resolve([]);
    });
    const drop = pruneChoice(records);
    if (!drop.length) return;
    const tx = db.transaction(STORE, 'readwrite');
    for (const key of drop) tx.objectStore(STORE).delete(key);
  } catch { /* it will be tried again */ }
}
