// All data lives in this browser's IndexedDB. Nothing is sent anywhere.
//
// Stores
//   items    pieces of clothing            keyPath id
//   outfits  saved combinations of items   keyPath id
//   plans    one entry per calendar day    keyPath date (YYYY-MM-DD)
//   trips    packing lists                 keyPath id

const DB_NAME = 'wardrobe';
export const STORES = { items: 'id', outfits: 'id', plans: 'date', trips: 'id' };
let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const [name, keyPath] of Object.entries(STORES)) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Close other Wardrobe tabs and reload.'));
    });
  }
  return dbPromise;
}

const req2p = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let result;
    Promise.resolve(fn(t)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transaction aborted'));
  });
}

export const getAll = (store) => tx(store, 'readonly', (t) => req2p(t.objectStore(store).getAll()));
export const put = (store, value) => tx(store, 'readwrite', (t) => { t.objectStore(store).put(value); });
export const remove = (store, key) => tx(store, 'readwrite', (t) => { t.objectStore(store).delete(key); });

// Several writes across stores, all or nothing.
// changes: { items: { put: [...], remove: [...] }, plans: {...}, ... }
export function batch(changes) {
  const names = Object.keys(changes);
  return tx(names, 'readwrite', (t) => {
    for (const name of names) {
      const s = t.objectStore(name);
      (changes[name].put || []).forEach((v) => s.put(v));
      (changes[name].remove || []).forEach((k) => s.delete(k));
    }
  });
}

export const clearAll = () => tx(Object.keys(STORES), 'readwrite', (t) => {
  Object.keys(STORES).forEach((name) => t.objectStore(name).clear());
});

// Ask the browser not to evict our data when space runs low.
export async function persist() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch { /* not supported; data is still saved */ }
}
