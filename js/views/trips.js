// Trips: packing lists built from your pieces, plus anything else to bring.
// Ticking things off saves straight away, so the list works while packing.
import { el, uid, fmtRange, toast, plural, today } from '../util.js';
import { state, media, itemById, itemTitle, saveTrip, deleteTrip, outfitById } from '../store.js';
import { openSheet, closeSheet, pickPieces, setSheetTitle } from '../sheet.js';

export function render(root) {
  const t = today();
  const upcoming = state.trips.filter((x) => !x.end || x.end >= t).sort((a, b) => (a.start || '9').localeCompare(b.start || '9'));
  const past = state.trips.filter((x) => x.end && x.end < t);
  const section = (label, list) => list.length ? el('section', { class: 'trip-list' },
    el('p', { class: 'field-label', text: label }),
    el('ul', {}, list.map(tripRow))) : null;

  root.replaceChildren(...[
    el('div', { class: 'view-head' },
      el('p', { class: 'count', text: state.trips.length ? plural(state.trips.length, 'trip') : '' }),
      el('button', { type: 'button', class: 'link strong', text: 'New trip', onclick: () => editTrip() })),
    state.trips.length ? null : el('section', { class: 'empty' },
      el('h2', { text: 'No trips yet' }),
      el('p', { text: 'Make a packing list from your pieces and outfits, add anything else you need, and tick things off as they go in the bag.' }),
      el('p', { class: 'empty-actions' }, el('button', { type: 'button', class: 'button', text: 'Plan a trip', onclick: () => editTrip() }))),
    section('Upcoming', upcoming),
    section('Past', past),
  ].filter(Boolean));
}

const progress = (trip) => {
  const total = trip.itemIds.length + trip.extras.length;
  const done = trip.packed.filter((id) => trip.itemIds.includes(id)).length + trip.extras.filter((x) => x.packed).length;
  return { total, done };
};

function tripRow(trip) {
  const { total, done } = progress(trip);
  return el('li', {}, el('button', { type: 'button', class: 'row', onclick: () => editTrip(trip) },
    el('span', { class: 'row-main' },
      el('span', { class: 'row-title', text: trip.name || 'Untitled trip' }),
      el('span', { class: 'card-meta', text: fmtRange(trip.start, trip.end) || 'No dates' })),
    el('span', { class: 'row-side' },
      el('span', { class: 'card-meta', text: total ? `${done} of ${total} packed` : 'Empty' }),
      el('span', { class: 'meter', role: 'img', 'aria-label': `${done} of ${total} packed` },
        el('span', { style: { width: `${total ? (done / total) * 100 : 0}%` } })))));
}

export function editTrip(existing) {
  const isNew = !existing;
  const trip = existing ? structuredClone(existing)
    : { id: uid(), name: '', start: '', end: '', itemIds: [], packed: [], extras: [], notes: '', createdAt: Date.now() };
  let saved = !isNew;

  // Save as you go once the trip exists.
  const autosave = async () => {
    if (!saved) return;
    await saveTrip(trip);
  };

  const name = el('input', { type: 'text', value: trip.name, placeholder: 'e.g. Lisbon, long weekend', maxLength: 120 });
  const start = el('input', { type: 'date', value: trip.start });
  const end = el('input', { type: 'date', value: trip.end });
  const notes = el('textarea', { rows: 2, placeholder: 'Weather, plans, reminders…' });
  notes.value = trip.notes;
  const read = () => {
    trip.name = name.value.trim();
    trip.start = start.value;
    trip.end = end.value && start.value && end.value < start.value ? start.value : end.value;
    trip.notes = notes.value.trim();
  };
  [name, start, end, notes].forEach((i) => i.addEventListener('change', () => { read(); autosave(); if (i === name) setSheetTitle(trip.name || 'Trip'); }));

  const list = el('div');
  const summary = el('p', { class: 'count' });
  const extraInput = el('input', { type: 'text', placeholder: 'Add something else, like a charger', maxLength: 120, enterkeyhint: 'done' });

  const renderList = () => {
    const { total, done } = progress(trip);
    summary.textContent = total ? `${done} of ${total} packed` : '';
    const pieces = trip.itemIds.map(itemById).filter(Boolean);
    list.replaceChildren(
      pieces.length || trip.extras.length ? el('ul', { class: 'checklist' },
        pieces.map((item) => checkRow({
          label: itemTitle(item),
          sub: [item.brand, item.type].filter(Boolean).join(' · '),
          thumb: media(item, { label: false }),
          checked: trip.packed.includes(item.id),
          onToggle: (on) => { trip.packed = on ? [...trip.packed, item.id] : trip.packed.filter((x) => x !== item.id); },
          onRemove: () => { trip.itemIds = trip.itemIds.filter((x) => x !== item.id); trip.packed = trip.packed.filter((x) => x !== item.id); },
        })),
        trip.extras.map((x) => checkRow({
          label: x.text,
          checked: x.packed,
          onToggle: (on) => { x.packed = on; },
          onRemove: () => { trip.extras = trip.extras.filter((y) => y !== x); },
        }))) : el('p', { class: 'muted', text: 'Add pieces or outfits, and anything else to bring.' }),
    );
  };

  const checkRow = ({ label, sub, thumb, checked, onToggle, onRemove }) => {
    const box = el('input', { type: 'checkbox', checked });
    box.addEventListener('change', () => { onToggle(box.checked); renderList(); autosave(); });
    return el('li', { class: checked ? 'done' : '' },
      el('label', {}, box, thumb || el('span', { class: 'check-spacer' }),
        el('span', { class: 'check-text' }, el('span', { text: label }), sub ? el('span', { class: 'card-meta', text: sub }) : null)),
      el('button', { type: 'button', class: 'strip-x', 'aria-label': `Remove ${label}`, text: '×', onclick: () => { onRemove(); renderList(); autosave(); } }));
  };

  const addExtra = () => {
    const v = extraInput.value.trim();
    if (!v) return;
    trip.extras = [...trip.extras, { id: uid(), text: v, packed: false }];
    extraInput.value = '';
    renderList();
    autosave();
  };
  extraInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addExtra(); } });

  const outfitSelect = state.outfits.length ? el('select', {},
    el('option', { value: '', text: 'Add an outfit…' }),
    state.outfits.map((o) => el('option', { value: o.id, text: o.name || 'Untitled outfit' }))) : null;
  outfitSelect?.addEventListener('change', () => {
    const o = outfitById(outfitSelect.value);
    if (o) { trip.itemIds = [...new Set([...trip.itemIds, ...o.itemIds])]; renderList(); autosave(); }
    outfitSelect.value = '';
  });

  let armed = false;
  const del = el('button', { type: 'button', class: 'link danger', text: 'Delete this trip' });
  del.addEventListener('click', async () => {
    if (!armed) { armed = true; del.textContent = 'Tap again to delete'; return; }
    await deleteTrip(trip.id);
    closeSheet();
    toast('Trip deleted');
  });

  renderList();
  const body = el('div', {},
    el('label', { class: 'field first' }, el('span', { class: 'field-label', text: 'Trip' }), name),
    el('div', { class: 'field-row' },
      el('label', { class: 'field' }, el('span', { class: 'field-label', text: 'From' }), start),
      el('label', { class: 'field' }, el('span', { class: 'field-label', text: 'To' }), end)),
    el('div', { class: 'field' },
      el('div', { class: 'list-head' }, el('span', { class: 'field-label', text: 'Packing list' }), summary),
      list,
      extraInput,
      el('div', { class: 'inline-actions' },
        el('button', { type: 'button', class: 'link strong', text: 'Add pieces', onclick: async () => {
          const ids = await pickPieces(trip.itemIds, 'Pack these pieces');
          if (ids) { trip.itemIds = ids; trip.packed = trip.packed.filter((x) => ids.includes(x)); renderList(); autosave(); }
        } }),
        outfitSelect,
        el('button', { type: 'button', class: 'link', text: 'Untick all', onclick: () => {
          trip.packed = []; trip.extras.forEach((x) => { x.packed = false; }); renderList(); autosave();
        } }))),
    el('label', { class: 'field' }, el('span', { class: 'field-label', text: 'Notes' }), notes),
    isNew ? null : el('p', { class: 'danger-zone' }, del),
  );

  openSheet({
    title: isNew ? 'New trip' : (trip.name || 'Trip'),
    body,
    saveLabel: isNew ? 'Save' : 'Done',
    cancel: isNew,
    submit: async () => {
      read();
      addExtra();
      if (!trip.name && !trip.itemIds.length && !trip.extras.length) { name.focus(); return true; }
      saved = true;
      await saveTrip(trip);
      if (isNew) toast('Trip saved');
    },
  });
}
