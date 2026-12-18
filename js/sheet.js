// One reusable dialog for the outfit, day and trip editors, and the piece picker.
import { $, $$, el, plural } from './util.js';
import { state, media, itemTitle, values } from './store.js';
import { FIELDS } from './vocab.js';
import { options } from './settings.js';

const sheet = $('#sheet');
let onSubmit = null;

$$('[data-close]', sheet).forEach((b) => b.addEventListener('click', () => sheet.close()));
$('#sheet-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!onSubmit) return sheet.close();
  const keepOpen = await onSubmit();
  if (keepOpen !== true) sheet.close();
});

// body: Node; submit(): async, return true to keep the dialog open.
export function openSheet({ title, body, submit, saveLabel = 'Save', cancel = true }) {
  $('#sheet-title').textContent = title;
  $('#sheet-save').textContent = saveLabel;
  $('[data-close]', sheet).style.visibility = cancel ? '' : 'hidden';
  $('#sheet-body').replaceChildren(body);
  onSubmit = submit;
  if (!sheet.open) sheet.showModal();
  $('#sheet-body').scrollTop = 0;
}
export const closeSheet = () => sheet.open && sheet.close();
export const setSheetTitle = (t) => { $('#sheet-title').textContent = t; };

/* ---------- Chip groups used inside sheets ---------- */

export function chipGroup({ label, options, selected, multi = true, onChange }) {
  const wrap = el('div', { class: 'field' });
  const render = () => {
    wrap.replaceChildren(
      el('span', { class: 'field-label', text: label }),
      el('div', { class: 'chips', role: 'group', 'aria-label': label }, options.map((v) => {
        const on = selected.has(v);
        return el('button', {
          type: 'button', class: 'chip', text: v, 'aria-pressed': String(on),
          onclick: () => {
            if (on) selected.delete(v);
            else { if (!multi) selected.clear(); selected.add(v); }
            render();
            onChange?.();
          },
        });
      })));
  };
  render();
  return wrap;
}

export const fieldOptions = (key) => {
  return options(key);
};

/* ---------- A row of pieces, with remove buttons ---------- */

export function pieceStrip(ids, { onRemove, empty = 'No pieces yet.' } = {}) {
  const items = ids.map((id) => state.items.find((i) => i.id === id)).filter(Boolean);
  if (!items.length) return el('p', { class: 'muted', text: empty });
  return el('ul', { class: 'strip' }, items.map((item) => el('li', {},
    media(item, { label: false }),
    el('span', { class: 'strip-name', text: itemTitle(item) }),
    onRemove ? el('button', { type: 'button', class: 'strip-x', 'aria-label': `Remove ${itemTitle(item)}`, text: '×', onclick: () => onRemove(item.id) }) : null,
  )));
}

/* ---------- Piece picker ---------- */

const picker = $('#picker');
let pickerResolve = null;
let pickerSelected = new Set();

$$('[data-close]', picker).forEach((b) => b.addEventListener('click', () => picker.close()));
picker.addEventListener('close', () => {
  const r = pickerResolve;
  pickerResolve = null;
  r?.(picker.returnValue === 'done' ? [...pickerSelected] : null);
});
$('#picker-search').addEventListener('input', renderPicker);

function renderPicker() {
  const q = $('#picker-search').value.trim().toLowerCase();
  const list = state.items.filter((i) => i.status !== 'Wishlist').filter((i) => {
    if (!q) return true;
    const hay = [i.name, ...FIELDS.flatMap((f) => values(i, f.key)), ...i.tags].join(' ').toLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
  $('#picker-count').textContent = `${plural(pickerSelected.size, 'piece')} chosen`;
  $('#picker-grid').replaceChildren(...(list.length ? list.map((item) => {
    const on = pickerSelected.has(item.id);
    return el('li', {}, el('button', {
      type: 'button', class: `card pick${on ? ' on' : ''}`, 'aria-pressed': String(on),
      onclick: () => { on ? pickerSelected.delete(item.id) : pickerSelected.add(item.id); renderPicker(); },
    },
    media(item),
    el('span', { class: 'card-name', text: itemTitle(item) }),
    item.status ? el('span', { class: 'card-meta', text: item.status }) : null));
  }) : [el('li', { class: 'muted', text: state.items.length ? 'No pieces match.' : 'Add some pieces first.' })]));
}

// Resolves to the chosen ids, or null if cancelled.
export function pickPieces(selected = [], title = 'Choose pieces') {
  pickerSelected = new Set(selected);
  $('#picker-title').textContent = title;
  $('#picker-search').value = '';
  renderPicker();
  picker.returnValue = '';
  picker.showModal();
  picker.querySelector('.picker-grid').scrollTop = 0;
  return new Promise((resolve) => { pickerResolve = resolve; });
}
