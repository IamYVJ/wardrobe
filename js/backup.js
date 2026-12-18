// Backups and erasing. A backup is one JSON file with every piece (photos
// included), outfit, calendar day, trip and setting.

import * as db from './db.js';
import { blobToDataURL, dataURLToBlob } from './image.js';
import { el, uid, today, getCurrency, setCurrency, plural } from './util.js';
import { state, load, normaliseItem } from './store.js';
import * as settings from './settings.js';

async function blobField(b) { return b ? blobToDataURL(b) : null; }

export async function hasData() {
  const [items, outfits, plans, trips] = await Promise.all(['items', 'outfits', 'plans', 'trips'].map(db.getAll));
  return items.length + outfits.length + plans.length + trips.length > 0;
}

// Downloads the backup file. Returns false if there was nothing to save.
export async function exportBackup() {
  const [items, outfitList, plans, tripList] = await Promise.all(['items', 'outfits', 'plans', 'trips'].map(db.getAll));
  if (!items.length && !outfitList.length && !plans.length && !tripList.length) return false;
  const outItems = [];
  for (const i of items) {
    outItems.push({
      ...i,
      image: await blobField(i.image),
      thumb: await blobField(i.thumb),
      original: i.original ? { image: await blobField(i.original.image), thumb: await blobField(i.original.thumb) } : null,
    });
  }
  const data = {
    app: 'wardrobe', version: 2, exportedAt: new Date().toISOString(),
    settings: { currency: getCurrency(), ...settings.exportSettings() },
    items: outItems, outfits: outfitList, plans, trips: tripList,
  };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `wardrobe-${today()}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}

// Reads a backup file and merges it in. Returns a summary like "3 pieces, 1 trip".
export async function importFile(file) {
  const data = JSON.parse(await file.text());
  if (data?.app !== 'wardrobe' || !Array.isArray(data.items)) throw new Error('Not a wardrobe backup');
  const result = await importBackup(data);
  await load();
  return result;
}

// Deletes every piece, outfit, calendar day and trip. Optionally also the
// settings and the downloaded models.
export async function eraseAll({ resetSettings = false, models = false } = {}) {
  await db.clearAll();
  localStorage.removeItem('wardrobe.weather'); // saved location and forecast
  if (resetSettings) settings.reset();
  if (models && 'caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith('wardrobe-')).map((k) => caches.delete(k)));
  }
  await load();
}

const str = (v, max = 120) => String(v ?? '').slice(0, max);
const strs = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string').map((x) => x.slice(0, 60)) : []);
const dates = (a) => (Array.isArray(a) ? a.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)) : []);
const img = async (v) => (typeof v === 'string' && v.startsWith('data:image/') ? dataURLToBlob(v) : null);
const newer = (old, next) => !old || (old.updatedAt || 0) < (next.updatedAt || 0);

async function importBackup(data) {
  const counts = [];
  if (data.settings?.currency && !localStorage.getItem('wardrobe.currency')) setCurrency(str(data.settings.currency, 3));
  if (data.settings && !localStorage.getItem('wardrobe.settings')) settings.importSettings(data.settings);

  const items = [];
  const existingItems = new Map(state.items.map((i) => [i.id, i]));
  for (const raw of data.items) {
    if (typeof raw?.id !== 'string') continue;
    const item = normaliseItem({
      id: raw.id,
      name: str(raw.name), type: str(raw.type, 60), brand: str(raw.brand, 60), status: str(raw.status, 60),
      colour: strs(raw.colour), occasion: strs(raw.occasion), season: strs(raw.season), tags: strs(raw.tags),
      notes: str(raw.notes, 5000),
      price: Number.isFinite(raw.price) ? raw.price : null,
      wears: dates(raw.wears),
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      image: await img(raw.image),
      thumb: await img(raw.thumb),
      original: raw.original ? { image: await img(raw.original.image), thumb: await img(raw.original.thumb) } : null,
    });
    if (item.original && !item.original.image) item.original = null;
    if (newer(existingItems.get(item.id), item)) items.push(item);
  }
  if (items.length) counts.push(plural(items.length, 'piece'));

  const ids = (a) => strs(a);
  const outfitList = (Array.isArray(data.outfits) ? data.outfits : [])
    .filter((o) => typeof o?.id === 'string')
    .map((o) => ({ id: o.id, name: str(o.name), itemIds: ids(o.itemIds), occasion: strs(o.occasion), season: strs(o.season), notes: str(o.notes, 5000), createdAt: Number(o.createdAt) || Date.now(), updatedAt: Number(o.updatedAt) || Date.now() }))
    .filter((o) => newer(state.outfits.find((x) => x.id === o.id), o));
  if (outfitList.length) counts.push(plural(outfitList.length, 'outfit'));

  const plans = (Array.isArray(data.plans) ? data.plans : [])
    .filter((p) => dates([p?.date]).length && !state.plans.has(p.date))
    .map((p) => ({ date: p.date, outfitId: typeof p.outfitId === 'string' ? p.outfitId : null, itemIds: ids(p.itemIds), note: str(p.note, 500), worn: !!p.worn }));
  if (plans.length) counts.push(plural(plans.length, 'calendar day'));

  const tripList = (Array.isArray(data.trips) ? data.trips : [])
    .filter((t) => typeof t?.id === 'string')
    .map((t) => ({
      id: t.id, name: str(t.name), start: dates([t.start])[0] || '', end: dates([t.end])[0] || '',
      itemIds: ids(t.itemIds), packed: ids(t.packed),
      extras: (Array.isArray(t.extras) ? t.extras : []).filter((x) => typeof x?.text === 'string').map((x) => ({ id: str(x.id || uid(), 60), text: str(x.text, 120), packed: !!x.packed })),
      notes: str(t.notes, 5000), createdAt: Number(t.createdAt) || Date.now(), updatedAt: Number(t.updatedAt) || Date.now(),
    }))
    .filter((t) => newer(state.trips.find((x) => x.id === t.id), t));
  if (tripList.length) counts.push(plural(tripList.length, 'trip'));

  await db.batch({ items: { put: items }, outfits: { put: outfitList }, plans: { put: plans }, trips: { put: tripList } });
  db.persist();
  return counts.join(', ');
}

