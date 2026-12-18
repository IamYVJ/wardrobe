// In-memory copy of everything in IndexedDB, plus the writes that keep
// items, outfits, calendar plans and trips consistent with each other.

import * as db from './db.js';
import { FIELDS } from './vocab.js';
import { el } from './util.js';
import { silhouette } from './silhouettes.js';

export const state = {
  items: [],
  outfits: [],
  plans: new Map(),         // date -> plan
  trips: [],
  thumbs: new Map(),        // item id -> object URL
};

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

export async function load() {
  const [items, outfits, plans, trips] = await Promise.all(['items', 'outfits', 'plans', 'trips'].map(db.getAll));
  state.items = items.map(normaliseItem).sort((a, b) => b.createdAt - a.createdAt);
  state.outfits = outfits.sort((a, b) => b.createdAt - a.createdAt);
  state.plans = new Map(plans.map((p) => [p.date, p]));
  state.trips = trips.sort((a, b) => (b.start || '').localeCompare(a.start || '') || b.createdAt - a.createdAt);
  state.thumbs.forEach((url) => URL.revokeObjectURL(url));
  state.thumbs.clear();
  state.items.forEach((i) => { if (i.thumb) state.thumbs.set(i.id, URL.createObjectURL(i.thumb)); });
  emit();
}

/* ---------- Items ---------- */

export const SINGLE = new Set(FIELDS.filter((f) => !f.multi).map((f) => f.key));
export const values = (item, key) => (SINGLE.has(key) ? (item[key] ? [item[key]] : []) : item[key] || []);
export const itemById = (id) => state.items.find((i) => i.id === id);
export const owned = (i) => i.status !== 'Wishlist';

export function blankItem(id) {
  const now = Date.now();
  return {
    id, name: '', type: '', brand: '', colour: [], occasion: [], season: [], status: '', tags: [],
    notes: '', price: null, wears: [], image: null, thumb: null, original: null, createdAt: now, updatedAt: now,
  };
}

// Older items may lack newer fields.
export function normaliseItem(i) {
  return { ...blankItem(i.id), ...i, wears: Array.isArray(i.wears) ? i.wears : [] };
}

export const wearCount = (i) => i.wears.length;
export const lastWorn = (i) => (i.wears.length ? [...i.wears].sort().at(-1) : null);
export const costPerWear = (i) => (i.price > 0 ? i.price / Math.max(1, i.wears.length) : null);

export async function saveItem(item) {
  item.updatedAt = Date.now();
  await db.put('items', item);
  db.persist();
  await load();
}

// Deleting a piece also takes it out of outfits, plans and trips.
export async function deleteItem(id) {
  const strip = (list) => (list || []).filter((x) => x !== id);
  const outfits = state.outfits.filter((o) => o.itemIds.includes(id)).map((o) => ({ ...o, itemIds: strip(o.itemIds) }));
  const plans = [...state.plans.values()].filter((p) => p.itemIds.includes(id)).map((p) => ({ ...p, itemIds: strip(p.itemIds) }));
  const trips = state.trips.filter((t) => t.itemIds.includes(id)).map((t) => ({ ...t, itemIds: strip(t.itemIds), packed: strip(t.packed) }));
  await db.batch({ items: { remove: [id] }, outfits: { put: outfits }, plans: { put: plans }, trips: { put: trips } });
  await load();
}

/* ---------- Outfits ---------- */

export const outfitById = (id) => state.outfits.find((o) => o.id === id);

export async function saveOutfit(outfit) {
  outfit.updatedAt = Date.now();
  await db.put('outfits', outfit);
  db.persist();
  await load();
}

export async function deleteOutfit(id) {
  const plans = [...state.plans.values()].filter((p) => p.outfitId === id).map((p) => ({ ...p, outfitId: null }));
  await db.batch({ outfits: { remove: [id] }, plans: { put: plans } });
  await load();
}

/* ---------- Calendar and wear log ---------- */

// A day's entry: { date, outfitId, itemIds, note, worn }.
// When worn, the date is in each piece's wear log; when not, it isn't.
// So the wear log and the calendar never disagree.
export async function savePlan(date, { outfitId = null, itemIds = [], note = '', worn = false }) {
  const prev = state.plans.get(date);
  const wornNow = new Set(worn ? itemIds : []);
  const touched = new Set([...itemIds, ...(prev?.itemIds || []),
    ...state.items.filter((i) => i.wears.includes(date)).map((i) => i.id)]);

  const items = [];
  touched.forEach((id) => {
    const item = itemById(id);
    if (!item) return;
    const has = item.wears.includes(date);
    if (wornNow.has(id) && !has) items.push({ ...item, wears: [...item.wears, date].sort(), updatedAt: Date.now() });
    if (!wornNow.has(id) && has) items.push({ ...item, wears: item.wears.filter((d) => d !== date), updatedAt: Date.now() });
  });

  const empty = !itemIds.length && !outfitId && !note.trim();
  await db.batch({
    items: { put: items },
    plans: empty ? { remove: [date] } : { put: [{ date, outfitId, itemIds, note: note.trim(), worn: !!worn && itemIds.length > 0 }] },
  });
  db.persist();
  await load();
}

// "Wore today" for one piece or a whole outfit: adds to today's entry.
export async function markWorn(itemIds, date, outfitId = null) {
  const prev = state.plans.get(date);
  // Keep what was already worn that day; a plan that wasn't worn is replaced.
  const ids = [...new Set([...(prev?.worn ? prev.itemIds : []), ...wornOn(date).map((i) => i.id), ...itemIds])];
  await savePlan(date, { outfitId: outfitId || prev?.outfitId || null, itemIds: ids, note: prev?.note || '', worn: true });
}

// Pieces worn on a date, from the wear log.
export const wornOn = (date) => state.items.filter((i) => i.wears.includes(date));

/* ---------- Trips ---------- */

export async function saveTrip(trip) {
  trip.updatedAt = Date.now();
  await db.put('trips', trip);
  db.persist();
  await load();
}
export async function deleteTrip(id) {
  await db.remove('trips', id);
  await load();
}

/* ---------- Shared bits of UI ---------- */

// A piece's picture: its photo, or a card tinted with its colour.
export function media(item) {
  const url = state.thumbs.get(item.id);
  if (url) return el('span', { class: 'media' }, el('img', { src: url, alt: '', loading: 'lazy', decoding: 'async' }));
  // No photo: a drawing of the type, in the piece's colour.
  return el('span', { class: 'media' },
    el('span', { class: 'placeholder drawn' }, silhouette(item.type, item.colour)));
}

export const itemTitle = (i) => i.name || [i.colour[0], i.type?.toLowerCase()].filter(Boolean).join(' ') || 'Untitled';
