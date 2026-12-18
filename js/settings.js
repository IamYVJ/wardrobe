// Preferences, saved in this browser alongside the wardrobe.
// They shape the add-piece form: which fields it shows and which chips each field offers.

import { FIELDS, TYPE_PRESETS, SEASON_PRESETS } from './vocab.js';

const KEY = 'wardrobe.settings';

// Fields the add-piece form can hide. Name and Type always show.
export const OPTIONAL = [
  ['brand', 'Brand'], ['colour', 'Colour'], ['occasion', 'Occasion'], ['season', 'Season'],
  ['status', 'Status'], ['price', 'Price'], ['tags', 'Other tags'], ['notes', 'Notes'],
];

const DEFAULTS = {
  for: 'everyone',            // women | men | everyone
  seasons: 'four',            // four | tropical
  hidden: [],                 // field keys hidden in the add-piece form
  options: {},                // field key -> custom chip list (absent = preset)
  autoSuggest: true,          // suggest tags after Snap
  autoCutout: false,          // remove background after Snap
};

let cache;
export function get() {
  if (!cache) {
    try { cache = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { cache = { ...DEFAULTS }; }
  }
  return cache;
}

const listeners = new Set();
export const onSettings = (fn) => listeners.add(fn);

export function set(patch) {
  cache = { ...get(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach((fn) => fn(cache));
}

export function presetFor(key) {
  const s = get();
  if (key === 'type') return TYPE_PRESETS[s.for] || TYPE_PRESETS.everyone;
  if (key === 'season') return SEASON_PRESETS[s.seasons] || SEASON_PRESETS.four;
  return FIELDS.find((f) => f.key === key)?.values || [];
}

// The chips a field offers.
export const options = (key) => get().options[key] || presetFor(key);

export function setOptions(key, list) {
  const opts = { ...get().options };
  const preset = presetFor(key);
  if (list.length === preset.length && list.every((v, i) => v === preset[i])) delete opts[key];
  else opts[key] = list;
  set({ options: opts });
}

export const shows = (key) => !get().hidden.includes(key);

export function reset() {
  localStorage.removeItem(KEY);
  localStorage.removeItem('wardrobe.currency');
  cache = undefined;
  listeners.forEach((fn) => fn(get()));
}

// For backups.
export const exportSettings = () => ({ ...get() });
export function importSettings(raw) {
  if (!raw || typeof raw !== 'object') return;
  const clean = {};
  if (['women', 'men', 'everyone'].includes(raw.for)) clean.for = raw.for;
  if (['four', 'tropical'].includes(raw.seasons)) clean.seasons = raw.seasons;
  if (Array.isArray(raw.hidden)) clean.hidden = raw.hidden.filter((k) => OPTIONAL.some(([o]) => o === k));
  if (raw.options && typeof raw.options === 'object') {
    clean.options = {};
    for (const f of FIELDS) {
      const list = raw.options[f.key];
      if (Array.isArray(list)) clean.options[f.key] = list.filter((x) => typeof x === 'string').map((x) => x.slice(0, 40)).slice(0, 60);
    }
  }
  if (typeof raw.autoSuggest === 'boolean') clean.autoSuggest = raw.autoSuggest;
  if (typeof raw.autoCutout === 'boolean') clean.autoCutout = raw.autoCutout;
  set(clean);
}
