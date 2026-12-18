// Puts pieces together into outfit ideas, on the device.
// Used for weather suggestions and for "Shop your closet".

import { state, owned, lastWorn } from './store.js';
import { options } from './settings.js';
import { today, parseISO } from './util.js';

/* ---------- What each type is ---------- */

const ROLE = {
  top: ['Top', 'T-shirt', 'Shirt', 'Blouse', 'Polo', 'Knitwear', 'Kurta'],
  bottom: ['Skirt', 'Trousers', 'Jeans', 'Shorts'],
  whole: ['Dress', 'Saree', 'Suit', 'Activewear'],
  outer: ['Jacket', 'Coat'],
  shoes: ['Shoes', 'Heels'],
  extra: ['Bag', 'Accessory', 'Jewellery', 'Watch'],
};
const roleOf = (type) => Object.keys(ROLE).find((r) => ROLE[r].includes(type)) || null;

// Types that suit each kind of day. Anything not listed is fine any time.
const AVOID = {
  cold: ['Shorts', 'T-shirt'],
  cool: ['Shorts'],
  mild: ['Coat'],
  warm: ['Coat', 'Knitwear', 'Jacket'],
  hot: ['Coat', 'Knitwear', 'Jacket', 'Suit'],
};
const WANT_OUTER = { cold: 'Coat', cool: 'Jacket' };

const NEUTRAL = new Set(['Black', 'White', 'Grey', 'Navy', 'Beige', 'Brown', 'Cream', 'Ivory', 'Tan', 'Camel', 'Khaki', 'Denim', 'Silver', 'Gold']);

// Pieces that can be worn right now.
export const available = () => state.items.filter((i) => owned(i) && !['Laundry', 'Repair', 'Donate'].includes(i.status) && roleOf(i.type));

/* ---------- Weather → seasons ---------- */

// The season tags that fit a kind of day, given the user's season list.
export function seasonsFor(c) {
  const list = options('season');
  const has = (s) => list.includes(s);
  const want = new Set();
  const add = (...s) => s.filter(has).forEach((x) => want.add(x));
  if (c.band === 'cold') add('Winter');
  if (c.band === 'cool') add('Autumn', 'Spring', 'Winter');
  if (c.band === 'mild') add('Spring', 'Autumn', 'Summer');
  if (c.band === 'warm' || c.band === 'hot') add('Summer');
  if (c.wet) add('Monsoon');
  if (!want.size) list.forEach((s) => want.add(s));
  return want;
}

// How well a piece suits the day: <0 means leave it out.
function weatherFit(item, c) {
  if (!c) return 0;
  if (AVOID[c.band]?.includes(item.type)) return -1;
  if (!item.season.length) return 0.5;
  const want = seasonsFor(c);
  return item.season.some((s) => want.has(s)) ? 1 : -1;
}

/* ---------- Colour ---------- */

function colourScore(pieces) {
  const loud = new Set(pieces.flatMap((p) => p.colour).filter((x) => x && x !== 'Multi' && !NEUTRAL.has(x)));
  const multi = pieces.filter((p) => p.colour.includes('Multi')).length;
  let s = 0;
  if (loud.size <= 1) s += 1;
  if (loud.size >= 3) s -= 1.5;
  if (multi > 1) s -= 1;
  return s;
}

/* ---------- Randomness that stays put for the day ---------- */

function rng(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

// Days since last worn; never worn counts as long ago.
export function daysIdle(item) {
  const last = lastWorn(item);
  if (!last) return Infinity;
  return Math.round((parseISO(today()) - parseISO(last)) / 86400000);
}

/* ---------- Building outfits ---------- */

const share = (a, b) => !a.length || !b.length || a.some((x) => b.includes(x));

// Score a candidate piece for a slot.
function scorePiece(item, { conditions, occasion, rand, prefer }) {
  const w = weatherFit(item, conditions);
  if (w < 0) return -Infinity;
  if (occasion && item.occasion.length && !item.occasion.includes(occasion)) return -Infinity;
  let s = w + rand() * 1.2;
  if (occasion && item.occasion.includes(occasion)) s += 0.6;
  if (prefer) s += prefer(item);
  return s;
}

function best(pool, ctx, fits = () => true) {
  let top = null, topScore = -Infinity;
  for (const i of pool) {
    if (!fits(i)) continue;
    const s = scorePiece(i, ctx);
    if (s > topScore) { top = i; topScore = s; }
  }
  return top;
}

// One outfit, optionally built around an anchor piece.
function build(pool, ctx, anchor = null) {
  const by = (r) => pool.filter((i) => roleOf(i.type) === r && i !== anchor);
  const pieces = anchor ? [anchor] : [];
  const has = (r) => pieces.some((p) => roleOf(p.type) === r);
  const fits = (i) => share(i.occasion, pieces.flatMap((p) => p.occasion)) && colourScore([...pieces, i]) >= 0;
  const pick = (r, f = fits) => { const p = best(by(r), ctx, f) || best(by(r), ctx); if (p) pieces.push(p); return p; };

  const anchorRole = anchor && roleOf(anchor.type);
  if (anchorRole !== 'whole' && !(anchorRole === 'top' || anchorRole === 'bottom')) {
    // Start with a dress or a top and bottom, whichever scores better.
    const whole = best(by('whole'), ctx, fits);
    const top = best(by('top'), ctx, fits);
    if (whole && (!top || ctx.rand() < 0.4)) pieces.push(whole);
  }
  if (!has('whole')) {
    if (!has('top')) pick('top');
    if (!has('bottom')) pick('bottom');
  }
  if (!has('top') && !has('whole')) return null;
  if (!has('bottom') && !has('whole')) return null;

  const c = ctx.conditions;
  const outerWanted = c ? (WANT_OUTER[c.band] || (c.wet || c.swing ? 'Jacket' : null)) : null;
  if (!has('outer') && outerWanted) {
    const outer = best(by('outer'), ctx, (i) => i.type === outerWanted && fits(i)) || best(by('outer'), ctx);
    if (outer) pieces.push(outer);
  }
  if (!has('shoes')) pick('shoes');
  return pieces;
}

const key = (pieces) => pieces.map((p) => p.id).sort().join('|');

// Up to n different outfits. anchors: pieces to build each one around.
export function ideas({ n = 3, conditions = null, occasion = '', seed = today(), anchors = null, prefer = null, pool = available() } = {}) {
  const rand = rng(`${seed}|${occasion}|${conditions?.band}|${conditions?.wet}`);
  const ctx = { conditions, occasion, rand, prefer };
  const out = [], seen = new Set(), usedCore = new Set();
  const tries = anchors ? anchors.length : n * 6;
  for (let t = 0; t < tries && out.length < n; t++) {
    const anchor = anchors ? anchors[t] : null;
    // Vary ideas: don't reuse the main pieces of an earlier idea.
    const p = pool.filter((i) => i === anchor || !usedCore.has(i.id));
    const pieces = build(p, ctx, anchor);
    if (!pieces) continue;
    const k = key(pieces);
    if (seen.has(k)) continue;
    seen.add(k);
    pieces.filter((x) => ['top', 'bottom', 'whole'].includes(roleOf(x.type))).forEach((x) => usedCore.add(x.id));
    out.push({ anchor, pieces });
  }
  return out;
}

// Saved outfits that suit the day, best first.
export function savedFor(conditions, occasion = '') {
  const avail = new Set(available().map((i) => i.id));
  const want = conditions ? seasonsFor(conditions) : null;
  return state.outfits
    .filter((o) => o.itemIds.length && o.itemIds.every((id) => avail.has(id)))
    .filter((o) => !occasion || !o.occasion.length || o.occasion.includes(occasion))
    .filter((o) => {
      if (!conditions) return true;
      if (o.season.length) return o.season.some((s) => want.has(s));
      const items = o.itemIds.map((id) => state.items.find((i) => i.id === id));
      return items.every((i) => weatherFit(i, conditions) >= 0);
    });
}

export const fitsDay = (item, c) => weatherFit(item, c) >= 0;

export const canSuggest = () => {
  const a = available();
  const r = (x) => a.some((i) => roleOf(i.type) === x);
  return r('whole') || (r('top') && r('bottom'));
};
export { roleOf };
