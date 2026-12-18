import * as db from './db.js';
import { prepare, blobToDataURL, dataURLToBlob } from './image.js';
import { FIELDS, SWATCH } from './vocab.js';
import { $, $$, el, uid, today, fmtDate, money, getCurrency, setCurrency, toast, plural } from './util.js';
import {
  state, load, onChange, values, blankItem, normaliseItem, saveItem, deleteItem, media, itemTitle,
  wearCount, lastWorn, costPerWear, markWorn, savePlan,
} from './store.js';
import * as outfits from './views/outfits.js';
import * as todayView from './views/today.js';
import * as calendar from './views/calendar.js';
import * as trips from './views/trips.js';
import * as stats from './views/stats.js';
import * as settingsView from './views/settings.js';
import * as settings from './settings.js';
import * as backup from './backup.js';
import { installState, onInstallChange } from './install.js';
import { silhouette } from './silhouettes.js';
import { showVisitorCount } from './counter.js';

/* ---------- Views and routing ---------- */

const VIEWS = { pieces: { render: renderPieces }, today: todayView, outfits, calendar, trips, stats, settings: settingsView };
let current = 'pieces';

function route() {
  const name = location.hash.slice(1);
  current = VIEWS[name] ? name : 'pieces';
  Object.keys(VIEWS).forEach((v) => { $(`#view-${v}`).hidden = v !== current; });
  $$('.views a').forEach((a) => a.setAttribute('aria-current', a.dataset.view === current ? 'page' : 'false'));
  renderCurrent();
}
function renderCurrent() {
  const v = VIEWS[current];
  if (current === 'pieces') renderPieces();
  else v.render($(`#view-${current}`));
}
window.addEventListener('hashchange', () => { route(); window.scrollTo({ top: $('.views').offsetTop - 8 }); });
onChange(renderCurrent);
settings.onSettings(() => { if (current !== 'settings') renderCurrent(); });

/* ---------- Pieces: grid, search, filters, sort ---------- */

const ui = {
  query: '',
  sort: 'newest',
  filters: Object.fromEntries([...FIELDS.map((f) => f.key), 'tags'].map((k) => [k, new Set()])),
};

function matches(item) {
  for (const [key, set] of Object.entries(ui.filters)) {
    if (set.size && !values(item, key).some((v) => set.has(v))) return false;
  }
  if (ui.sort === 'never' && (wearCount(item) || item.status === 'Wishlist')) return false;
  if (ui.query) {
    const hay = [item.name, item.notes, ...FIELDS.flatMap((f) => values(item, f.key)), ...item.tags].join(' ').toLowerCase();
    return ui.query.split(/\s+/).every((w) => hay.includes(w));
  }
  return true;
}

const SORTS = {
  newest: (a, b) => b.createdAt - a.createdAt,
  never: (a, b) => b.createdAt - a.createdAt,
  most: (a, b) => wearCount(b) - wearCount(a) || b.createdAt - a.createdAt,
  least: (a, b) => wearCount(a) - wearCount(b) || a.createdAt - b.createdAt,
  recent: (a, b) => (lastWorn(b) || '').localeCompare(lastWorn(a) || ''),
  cpw: (a, b) => (costPerWear(b) ?? -1) - (costPerWear(a) ?? -1),
};

function card(item) {
  const n = wearCount(item);
  const meta = [item.brand, item.type, ...item.colour].filter(Boolean).join(' · ');
  let wear = n ? `Worn ${n}×` : 'Not worn yet';
  if (ui.sort === 'cpw' && costPerWear(item) != null) wear = `${money(costPerWear(item))} a wear`;
  if (ui.sort === 'recent' && lastWorn(item)) wear = `Last worn ${fmtDate(lastWorn(item))}`;
  return el('li', {},
    el('button', { type: 'button', class: 'card', onclick: () => openEditor(item) },
      media(item),
      item.status ? el('span', { class: 'status-tag', text: item.status }) : null,
      el('span', { class: 'card-name', text: item.name || item.type || 'Untitled' }),
      meta ? el('span', { class: 'card-meta', text: meta }) : null,
      item.status !== 'Wishlist' ? el('span', { class: 'card-wear', text: wear }) : null));
}

function renderPieces() {
  const shown = state.items.filter(matches).sort(SORTS[ui.sort]);
  $('#grid').replaceChildren(...shown.map(card));

  const total = state.items.length;
  const active = Object.values(ui.filters).reduce((n, s) => n + s.size, 0) + (ui.query ? 1 : 0) + (ui.sort === 'never' ? 1 : 0);
  $('#count').textContent = total === 0 ? ''
    : active ? `${shown.length} of ${plural(total, 'piece')}`
    : plural(total, 'piece');
  $('#empty').hidden = total !== 0;
  $('#no-results').hidden = !(total && !shown.length);

  const filterCount = Object.values(ui.filters).reduce((n, s) => n + s.size, 0);
  $('#filter-badge').hidden = !filterCount;
  $('#filter-badge').textContent = filterCount;
  renderFilters();
}

function renderFilters() {
  const groups = [...FIELDS, { key: 'tags', label: 'Tags' }].map(({ key, label }) => {
    const counts = new Map();
    state.items.forEach((i) => values(i, key).forEach((v) => counts.set(v, (counts.get(v) || 0) + 1)));
    ui.filters[key].forEach((v) => counts.has(v) || counts.set(v, 0));
    if (!counts.size) return null;
    const order = FIELDS.find((f) => f.key === key)?.values || [];
    const sorted = [...counts.keys()].sort((a, b) => {
      const ia = order.indexOf(a), ib = order.indexOf(b);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b);
    });
    return el('div', { class: 'filter-group' },
      el('p', { class: 'field-label', text: label }),
      el('div', { class: 'chips' }, sorted.map((v) => {
        const on = ui.filters[key].has(v);
        return el('button', {
          type: 'button', class: 'chip', text: v, 'aria-pressed': String(on),
          onclick: () => { on ? ui.filters[key].delete(v) : ui.filters[key].add(v); renderPieces(); },
        }, el('span', { class: 'chip-count', text: counts.get(v) }));
      })));
  }).filter(Boolean);
  $('#filters').replaceChildren(...(groups.length ? groups : [el('p', { class: 'muted', text: 'Add some pieces to filter by their tags.' })]));
}

$('#filter-toggle').addEventListener('click', (e) => {
  const open = e.currentTarget.getAttribute('aria-expanded') !== 'true';
  e.currentTarget.setAttribute('aria-expanded', String(open));
  $('#filters').hidden = !open;
});
$('#search').addEventListener('input', (e) => { ui.query = e.target.value.trim().toLowerCase(); renderPieces(); });
$('#sort').addEventListener('change', (e) => { ui.sort = e.target.value; renderPieces(); });
$('#clear-filters').addEventListener('click', () => {
  Object.values(ui.filters).forEach((s) => s.clear());
  ui.query = '';
  ui.sort = 'newest';
  $('#search').value = '';
  $('#sort').value = 'newest';
  renderPieces();
});

/* ---------- Piece editor ---------- */

const dialog = $('#editor');
let draft = null;
let isNew = false;
let previewURL = null;
let suggestedKeys = new Set();

function setPreview(blob) {
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = blob ? URL.createObjectURL(blob) : null;
  $('#photo-preview').hidden = !blob;
  $('#photo-empty').hidden = !!blob;
  if (blob) $('#photo-preview').src = previewURL;
  $('#photo-remove').hidden = !blob;
  $('#photo-camera').textContent = blob ? 'Retake' : 'Take photo';
  $('#photo-upload').textContent = blob ? 'Replace' : 'Choose image';
  $('#suggest').hidden = !blob;
  $('#cutout-btn').hidden = !!draft?.original;
  $('#cutout-undo').hidden = !draft?.original;
  $('#photo').classList.toggle('cut', !!draft?.original);
}

// Chips offered: the list from Settings, plus whatever this piece already has.
// Brands also offer every brand used so far.
function vocabFor(field) {
  const set = new Set(settings.options(field.key));
  if (field.key === 'brand') state.items.forEach((i) => i.brand && set.add(i.brand));
  values(draft, field.key).forEach((v) => set.add(v));
  return [...set];
}

function renderPlaceholder() {
  $('#photo-empty').replaceChildren(silhouette(draft.type, draft.colour), el('p', { text: 'No photo' }));
}

function applyFieldVisibility() {
  $$('[data-field]', dialog).forEach((n) => { n.hidden = !settings.shows(n.dataset.field); });
}

function renderTagFields() {
  $('#tag-fields').replaceChildren(...FIELDS.filter((f) => f.key === 'type' || settings.shows(f.key) || values(draft, f.key).length).map((field) => {
    const selected = new Set(values(draft, field.key));
    const chips = vocabFor(field).map((v) => {
      const on = selected.has(v);
      const chip = el('button', {
        type: 'button',
        class: 'chip' + (suggestedKeys.has(`${field.key}:${v}`) && on ? ' suggested' : ''),
        text: v,
        'aria-pressed': String(on),
        onclick: () => {
          suggestedKeys.delete(`${field.key}:${v}`);
          if (field.multi) draft[field.key] = on ? draft[field.key].filter((x) => x !== v) : [...draft[field.key], v];
          else draft[field.key] = on ? '' : v;
          renderTagFields();
        },
      });
      if (field.key === 'colour' && SWATCH[v]) chip.prepend(el('span', { class: 'dot', style: { '--swatch': SWATCH[v] } }));
      return chip;
    });

    const add = el('button', {
      type: 'button', class: 'chip add',
      text: chips.length ? '+' : `+ Add ${field.label.toLowerCase()}`,
      'aria-label': `Add your own ${field.label.toLowerCase()}`,
    });
    add.addEventListener('click', () => {
      const input = el('input', { type: 'text', class: 'chip-input', placeholder: field.label, maxLength: 40 });
      let done = false;
      const commit = () => {
        if (done) return;
        done = true;
        const v = input.value.trim();
        if (v) {
          const val = field.key === 'brand' ? v : v[0].toUpperCase() + v.slice(1);
          if (field.multi) { if (!draft[field.key].includes(val)) draft[field.key] = [...draft[field.key], val]; } else draft[field.key] = val;
        }
        renderTagFields();
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done = true; renderTagFields(); }
      });
      input.addEventListener('blur', commit);
      add.replaceWith(input);
      input.focus();
    });

    return el('div', { class: 'field' },
      el('span', { class: 'field-label', id: `lbl-${field.key}`, text: field.label }),
      el('div', { class: 'chips', role: 'group', 'aria-labelledby': `lbl-${field.key}` }, chips, add));
  }));
  renderExtraTags();
  renderWear();
  renderPlaceholder();
}

function renderExtraTags() {
  $('#extra-tags').replaceChildren(...draft.tags.map((t) => el('button', {
    type: 'button', class: 'chip', 'aria-pressed': 'true', text: t, title: 'Remove',
    onclick: () => { draft.tags = draft.tags.filter((x) => x !== t); renderExtraTags(); },
  }, el('span', { class: 'chip-x', text: '×', 'aria-hidden': 'true' }))));
}

$('#extra-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addExtraTag(e.target); }
});
$('#extra-input').addEventListener('blur', (e) => addExtraTag(e.target));
function addExtraTag(input) {
  const v = input.value.replace(/,/g, '').trim().toLowerCase();
  if (v && draft && !draft.tags.includes(v)) { draft.tags = [...draft.tags, v]; renderExtraTags(); }
  input.value = '';
}

function renderWear() {
  const n = draft.wears.length;
  const last = n ? [...draft.wears].sort().at(-1) : null;
  const price = parseFloat($('#price').value);
  const cpw = price > 0 ? price / Math.max(1, n) : null;
  const parts = [n ? `${n}× · last ${fmtDate(last)}` : 'Not yet'];
  if (cpw != null) parts.push(`${money(cpw)} a wear`);
  $('#wear-summary').textContent = parts.join(' · ');
  const wornToday = draft.wears.includes(today());
  $('#wore-today').textContent = wornToday ? 'Worn today ✓' : 'Wore today';
  $('#wore-today').setAttribute('aria-pressed', String(wornToday));
  $('#wore-today').hidden = draft.status === 'Wishlist';
}
$('#price').addEventListener('input', () => draft && renderWear());

// Wearing is logged straight away (it also goes on the calendar).
$('#wore-today').addEventListener('click', async () => {
  const d = today();
  if (draft.wears.includes(d)) {
    const plan = state.plans.get(d);
    await savePlan(d, { ...plan, itemIds: (plan?.itemIds || []).filter((x) => x !== draft.id), worn: true });
    draft.wears = draft.wears.filter((x) => x !== d);
  } else {
    if (isNew) await persistDraft(false);
    await markWorn([draft.id], d);
    draft.wears = [...draft.wears, d];
    isNew = false;
    $('#delete-row').hidden = false;
  }
  renderWear();
});

function openEditor(item, { capture = false } = {}) {
  isNew = !item;
  draft = item ? structuredClone(item) : blankItem(uid());
  suggestedKeys = new Set();
  $('#editor-title').textContent = isNew ? 'New piece' : (draft.name || 'Edit piece');
  $('#name').value = draft.name;
  $('#notes').value = draft.notes;
  $('#price').value = draft.price ?? '';
  $('#currency-symbol').textContent = currencySymbol();
  $('#extra-input').value = '';
  $('#delete-row').hidden = isNew;
  resetDelete();
  $('#suggest-status').textContent = '';
  setPreview(draft.image);
  applyFieldVisibility();
  renderTagFields();
  dialog.showModal();
  dialog.querySelector('.editor-body').scrollTop = 0;
  if (capture) pick($('#file-camera'), { autoSuggest: true });
}

function currencySymbol() {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: getCurrency() }).formatToParts(0).find((p) => p.type === 'currency').value;
  } catch { return getCurrency(); }
}

let autoSuggestNext = false;
function pick(input, { autoSuggest = false } = {}) {
  autoSuggestNext = autoSuggest;
  input.value = '';
  input.click();
}

async function onFile(file) {
  if (!file) return;
  try {
    $('#suggest-status').textContent = 'Preparing photo…';
    const { image, thumb } = await prepare(file);
    Object.assign(draft, { image, thumb, original: null });
    setPreview(image);
    $('#suggest-status').textContent = '';
    if (autoSuggestNext) afterSnap();
  } catch (err) {
    $('#suggest-status').textContent = err.message;
  }
}

$('#file-camera').addEventListener('change', (e) => onFile(e.target.files[0]));
$('#file-upload').addEventListener('change', (e) => onFile(e.target.files[0]));
$('#photo-camera').addEventListener('click', () => pick($('#file-camera')));
$('#photo-upload').addEventListener('click', () => pick($('#file-upload')));
$('#photo-remove').addEventListener('click', () => { Object.assign(draft, { image: null, thumb: null, original: null }); setPreview(null); });

/* ---------- Tag suggestions and background removal (on device) ---------- */

let busy = false;
function setBusy(on) {
  busy = on;
  $('#suggest-btn').disabled = on;
  $('#cutout-btn').disabled = on;
}

async function runSuggest() {
  if (busy || !draft?.image) return;
  setBusy(true);
  const status = $('#suggest-status');
  const target = draft;
  try {
    const { suggest } = await import('./tagger.js');
    const s = await suggest(target.original?.image || target.image, (t) => { status.textContent = t; }, {
      types: settings.options('type'),
      occasions: settings.options('occasion'),
      seasons: settings.options('season'),
      colours: settings.options('colour'),
    });
    if (draft !== target) return;
    const filled = [];
    if (!target.type && s.type) { target.type = s.type; suggestedKeys.add(`type:${s.type}`); filled.push('type'); }
    for (const key of ['colour', 'occasion', 'season']) {
      if (!settings.shows(key)) continue;
      if (!target[key].length && s[key].length) {
        target[key] = s[key];
        s[key].forEach((v) => suggestedKeys.add(`${key}:${v}`));
        filled.push(key);
      }
    }
    if (!$('#name').value.trim() && s.type) {
      const colour = s.colour.length === 1 && s.colour[0] !== 'Multi' ? `${s.colour[0]} ` : '';
      $('#name').value = colour + (colour ? s.type.toLowerCase() : s.type);
    }
    renderTagFields();
    if (s.error) {
      status.textContent = (filled.includes('colour') ? 'Colour added. ' : '') + (navigator.onLine
        ? 'The rest of the tagger couldn’t run in this browser, so tag the rest by hand.'
        : 'The tagger needs a connection once, to download its model. Tag the rest by hand for now.');
    } else {
      status.textContent = filled.length
        ? 'Suggested tags have a dotted underline. Tap any to change it.'
        : 'Your tags were already set, so nothing changed.';
    }
  } catch (err) {
    console.error(err);
    status.textContent = 'Couldn’t read this photo for tags. You can still tag by hand.';
  } finally {
    setBusy(false);
  }
}
$('#suggest-btn').addEventListener('click', runSuggest);

// After Snap: suggest tags and/or remove the background, as set in Settings.
async function afterSnap() {
  const s = settings.get();
  if (s.autoSuggest) await runSuggest();
  if (s.autoCutout) await runCutout();
}

$('#cutout-btn').addEventListener('click', () => runCutout());
async function runCutout() {
  if (busy || !draft?.image) return;
  setBusy(true);
  const status = $('#suggest-status');
  const target = draft;
  try {
    const { removeBackground } = await import('./cutout.js');
    const cut = await removeBackground(target.image, (t) => { status.textContent = t; });
    if (draft !== target) return;
    target.original = { image: target.image, thumb: target.thumb };
    target.image = cut.image;
    target.thumb = cut.thumb;
    setPreview(target.image);
    status.textContent = 'Background removed. Save to keep it.';
  } catch (err) {
    console.error(err);
    status.textContent = navigator.onLine
      ? `Couldn’t remove the background in this browser. ${err.message?.includes('No piece') ? err.message : ''}`.trim()
      : 'Background removal needs a connection once, to download its model.';
  } finally {
    setBusy(false);
  }
}

$('#cutout-undo').addEventListener('click', () => {
  if (!draft?.original) return;
  Object.assign(draft, { image: draft.original.image, thumb: draft.original.thumb, original: null });
  setPreview(draft.image);
  $('#suggest-status').textContent = 'Original photo restored.';
});

/* ---------- Save, close, delete ---------- */

$$('[data-close]', dialog).forEach((b) => b.addEventListener('click', () => dialog.close()));
dialog.addEventListener('close', () => { if (previewURL) { URL.revokeObjectURL(previewURL); previewURL = null; } draft = null; });

function readForm() {
  addExtraTag($('#extra-input'));
  draft.name = $('#name').value.trim();
  draft.notes = $('#notes').value.trim();
  const p = parseFloat($('#price').value);
  draft.price = p >= 0 ? p : null;
}

async function persistDraft(close = true) {
  readForm();
  // Keep wears as stored: they are changed through the calendar.
  const stored = state.items.find((i) => i.id === draft.id);
  const toSave = { ...draft, wears: stored ? stored.wears : draft.wears };
  await saveItem(toSave);
  if (close) dialog.close();
}

$('#editor-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  readForm();
  if (!draft.name && !draft.type && !draft.image) {
    $('#name').focus();
    $('#name').placeholder = 'Give it a name, a type or a photo';
    return;
  }
  try {
    const wasNew = isNew;
    await persistDraft();
    toast(wasNew ? 'Saved' : 'Updated');
  } catch (err) {
    console.error(err);
    toast('Couldn’t save. The device may be out of storage.');
  }
});

let deleteArmed = false;
function resetDelete() { deleteArmed = false; $('#delete').textContent = 'Delete this piece'; }
$('#delete').addEventListener('click', async () => {
  if (!deleteArmed) { deleteArmed = true; $('#delete').textContent = 'Tap again to delete'; return; }
  const id = draft.id;
  dialog.close();
  await deleteItem(id);
  toast('Deleted');
});

/* ---------- Entry points ---------- */

$('#add').addEventListener('click', () => openEditor(null));
$('#snap').addEventListener('click', () => openEditor(null, { capture: true }));
$$('[data-action]').forEach((b) => b.addEventListener('click', () => openEditor(null, { capture: b.dataset.action === 'snap' })));

/* ---------- Backup ---------- */

$('#export').addEventListener('click', async () => {
  if (!(await backup.exportBackup())) toast('Nothing to export yet');
});

$('#import').addEventListener('click', () => pick($('#file-import')));
$('#file-import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const result = await backup.importFile(file);
    toast(result ? `Imported ${result}` : 'Everything in that backup is already here');
  } catch (err) {
    console.error(err);
    toast('That file isn’t a wardrobe backup');
  }
});

/* ---------- Install link in the footer ---------- */

const updateInstallLink = () => { $('#install-link').hidden = !['prompt', 'ios'].includes(installState()); };
onInstallChange(updateInstallLink);
updateInstallLink();

/* ---------- Start ---------- */

showVisitorCount();

load().then(route).catch((err) => {
  console.error(err);
  $('#count').textContent = 'This browser is blocking on-device storage (private browsing can do this), so items can’t be saved.';
});

// Offline support and installing need a service worker (https, or localhost while testing).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
