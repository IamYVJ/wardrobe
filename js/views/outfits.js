// Outfits: saved combinations of pieces, tagged by occasion and season.
import { el, uid, today, fmtDate, toast, plural, parseISO } from '../util.js';
import { state, media, itemById, saveOutfit, deleteOutfit, markWorn, savePlan, outfitById } from '../store.js';
import { openSheet, closeSheet, chipGroup, fieldOptions, pieceStrip, pickPieces } from '../sheet.js';

const filter = { occasion: '' };

export function render(root) {
  const list = state.outfits.filter((o) => !filter.occasion || o.occasion.includes(filter.occasion));
  const occasions = [...new Set(state.outfits.flatMap((o) => o.occasion))];

  root.replaceChildren(...[
    el('div', { class: 'view-head' },
      el('p', { class: 'count', text: state.outfits.length ? plural(state.outfits.length, 'outfit') : '' }),
      el('button', { type: 'button', class: 'link strong', text: 'New outfit', onclick: () => editOutfit() })),
    occasions.length > 1 ? el('div', { class: 'chips view-filter' },
      ['', ...occasions].map((o) => el('button', {
        type: 'button', class: 'chip', text: o || 'All', 'aria-pressed': String(filter.occasion === o),
        onclick: () => { filter.occasion = o; render(root); },
      }))) : null,
    list.length
      ? el('ul', { class: 'grid outfits' }, list.map(outfitCard))
      : el('section', { class: 'empty' },
        el('h2', { text: 'No outfits yet' }),
        el('p', { text: state.items.length
          ? 'Put pieces together into outfits you like, tag them by occasion, and log or plan when you wear them.'
          : 'Add a few pieces first, then combine them into outfits here.' }),
        state.items.length ? el('p', { class: 'empty-actions' }, el('button', { type: 'button', class: 'button', text: 'Make an outfit', onclick: () => editOutfit() })) : null),
  ].filter(Boolean));
}

export function collage(itemIds) {
  const items = itemIds.map(itemById).filter(Boolean).slice(0, 4);
  return el('span', { class: `collage n${Math.max(1, items.length)}` },
    items.length ? items.map((i) => media(i, { label: items.length === 1 })) : el('span', { class: 'media' }));
}

function outfitCard(o) {
  const worn = [...state.plans.values()].filter((p) => p.worn && p.outfitId === o.id).map((p) => p.date).sort();
  const meta = [...o.occasion, plural(o.itemIds.length, 'piece')].join(' · ');
  return el('li', {}, el('button', { type: 'button', class: 'card', onclick: () => editOutfit(o) },
    collage(o.itemIds),
    el('span', { class: 'card-name', text: o.name || 'Untitled outfit' }),
    el('span', { class: 'card-meta', text: meta }),
    el('span', { class: 'card-wear', text: worn.length ? `Worn ${worn.length}× · last ${fmtDate(worn.at(-1))}` : 'Not worn yet' })));
}

export function editOutfit(existing, preset = {}) {
  const isNew = !existing;
  const o = existing ? structuredClone(existing) : { id: uid(), name: '', itemIds: [], occasion: [], season: [], notes: '', createdAt: Date.now(), ...preset };
  const occasion = new Set(o.occasion);
  const season = new Set(o.season);

  const name = el('input', { type: 'text', value: o.name, placeholder: 'e.g. Monday meetings', maxLength: 120 });
  const notes = el('textarea', { rows: 2, placeholder: 'Shoes, accessories, how to style it…' });
  notes.value = o.notes;
  const strip = el('div');
  const status = el('p', { class: 'status', 'aria-live': 'polite' });
  const renderStrip = () => strip.replaceChildren(pieceStrip(o.itemIds, {
    onRemove: (id) => { o.itemIds = o.itemIds.filter((x) => x !== id); renderStrip(); },
    empty: 'Choose the pieces that make up this outfit.',
  }));
  renderStrip();

  const read = () => {
    o.name = name.value.trim();
    o.notes = notes.value.trim();
    o.occasion = [...occasion];
    o.season = [...season];
  };
  const valid = () => {
    if (o.itemIds.length) return true;
    status.textContent = 'Add at least one piece.';
    return false;
  };

  const date = el('input', { type: 'date', value: today() });
  let armed = false;
  const del = el('button', { type: 'button', class: 'link danger', text: 'Delete this outfit' });
  del.addEventListener('click', async () => {
    if (!armed) { armed = true; del.textContent = 'Tap again to delete'; return; }
    await deleteOutfit(o.id);
    closeSheet();
    toast('Outfit deleted');
  });

  const body = el('div', {},
    el('label', { class: 'field first' }, el('span', { class: 'field-label', text: 'Name' }), name),
    el('div', { class: 'field' },
      el('span', { class: 'field-label', text: 'Pieces' }),
      strip,
      el('button', { type: 'button', class: 'link strong', text: 'Choose pieces', onclick: async () => {
        const ids = await pickPieces(o.itemIds, 'Pieces in this outfit');
        if (ids) { o.itemIds = ids; renderStrip(); status.textContent = ''; }
      } })),
    chipGroup({ label: 'Occasion', options: fieldOptions('occasion'), selected: occasion }),
    chipGroup({ label: 'Season', options: fieldOptions('season'), selected: season }),
    el('label', { class: 'field' }, el('span', { class: 'field-label', text: 'Notes' }), notes),
    el('div', { class: 'field' },
      el('span', { class: 'field-label', text: 'Wear it' }),
      el('div', { class: 'inline-actions' },
        el('button', { type: 'button', class: 'button', text: 'Wore it today', onclick: async () => {
          read(); if (!valid()) return;
          await saveOutfit(o);
          await markWorn(o.itemIds, today(), o.id);
          closeSheet();
          toast('Logged for today');
        } }),
        el('span', { class: 'or', text: 'or plan for' }),
        date,
        el('button', { type: 'button', class: 'link strong', text: 'Add to calendar', onclick: async () => {
          read(); if (!valid() || !date.value) return;
          await saveOutfit(o);
          const past = date.value <= today();
          await savePlan(date.value, { outfitId: o.id, itemIds: o.itemIds, note: state.plans.get(date.value)?.note || '', worn: past });
          closeSheet();
          toast(past ? `Logged as worn on ${fmtDate(date.value)}` : `Planned for ${parseISO(date.value).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}`);
        } }))),
    status,
    isNew ? null : el('p', { class: 'danger-zone' }, del),
  );

  openSheet({
    title: isNew ? 'New outfit' : (o.name || 'Outfit'),
    body,
    submit: async () => {
      read();
      if (!valid()) return true;
      await saveOutfit(o);
      toast(isNew ? 'Outfit saved' : 'Outfit updated');
    },
  });
}

export const outfitName = (id) => outfitById(id)?.name || 'Outfit';
