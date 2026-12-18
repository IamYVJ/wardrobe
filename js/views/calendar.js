// Calendar: plan outfits ahead, or record what was worn.
// Recording a day as worn writes it into each piece's wear log.
import { el, iso, today, parseISO, toast, plural } from '../util.js';
import { state, media, itemById, savePlan, wornOn, outfitById } from '../store.js';
import { openSheet, closeSheet, pieceStrip, pickPieces } from '../sheet.js';
import { collage } from './outfits.js';

let month = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();

const dayItems = (date) => {
  const plan = state.plans.get(date);
  return [...new Set([...(plan?.itemIds || []), ...wornOn(date).map((i) => i.id)])];
};

export function render(root) {
  const t = today();
  const first = new Date(month);
  const lead = (first.getDay() + 6) % 7;           // weeks start on Monday
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const label = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const weekdays = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }));

  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(el('li', { class: 'day blank', 'aria-hidden': 'true' }));
  for (let d = 1; d <= days; d++) {
    const date = iso(new Date(month.getFullYear(), month.getMonth(), d));
    const plan = state.plans.get(date);
    const ids = dayItems(date);
    const worn = ids.length && (plan?.worn || wornOn(date).length);
    const items = ids.map(itemById).filter(Boolean).sort((a, b) => !!b.thumb - !!a.thumb);
    const state_ = !ids.length ? '' : worn ? 'worn' : 'planned';
    cells.push(el('li', { class: `day ${state_}${date === t ? ' today' : ''}${date < t ? ' past' : ''}` },
      el('button', {
        type: 'button', onclick: () => editDay(date),
        'aria-label': `${parseISO(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${state_ ? `, ${state_}, ${plural(items.length, 'piece')}` : ''}`,
      },
      el('span', { class: 'day-num', text: d }),
      items.length ? el('span', { class: 'day-thumbs' }, items.slice(0, 2).map((i) => media(i, { label: false }))) : null,
      plan?.note && !items.length ? el('span', { class: 'day-dot', 'aria-hidden': 'true' }) : null)));
  }

  while (cells.length % 7) cells.push(el('li', { class: 'day blank', 'aria-hidden': 'true' }));

  const upcoming = [...state.plans.values()].filter((p) => p.date >= t && !p.worn && p.itemIds.length).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);

  root.replaceChildren(...[
    el('div', { class: 'view-head cal-head' },
      el('button', { type: 'button', class: 'link', 'aria-label': 'Previous month', text: '←', onclick: () => { month = new Date(month.getFullYear(), month.getMonth() - 1, 1); render(root); } }),
      el('h2', { class: 'cal-title', text: label }),
      el('button', { type: 'button', class: 'link', 'aria-label': 'Next month', text: '→', onclick: () => { month = new Date(month.getFullYear(), month.getMonth() + 1, 1); render(root); } })),
    el('ol', { class: 'weekdays', 'aria-hidden': 'true' }, weekdays.map((w) => el('li', { text: w }))),
    el('ol', { class: 'month' }, cells),
    el('p', { class: 'legend' },
      el('span', { class: 'key worn', text: 'Worn' }),
      el('span', { class: 'key planned', text: 'Planned' }),
      el('button', { type: 'button', class: 'link', text: 'Today', onclick: () => { const d = new Date(); month = new Date(d.getFullYear(), d.getMonth(), 1); render(root); } })),
    upcoming.length ? el('section', { class: 'upcoming' },
      el('p', { class: 'field-label', text: 'Coming up' }),
      el('ul', {}, upcoming.map((p) => el('li', {}, el('button', { type: 'button', class: 'row', onclick: () => editDay(p.date) },
        collage(p.itemIds),
        el('span', {},
          el('span', { class: 'row-title', text: p.outfitId ? (outfitById(p.outfitId)?.name || 'Outfit') : plural(p.itemIds.length, 'piece') }),
          el('span', { class: 'card-meta', text: parseISO(p.date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }) }))))))) : null,
  ].filter(Boolean));
}

export function editDay(date) {
  const plan = state.plans.get(date);
  const d = {
    outfitId: plan?.outfitId || null,
    itemIds: dayItems(date),
    note: plan?.note || '',
    worn: plan ? (plan.worn || wornOn(date).length > 0) : date <= today(),
  };
  const isPast = date <= today();

  const strip = el('div');
  const renderStrip = () => strip.replaceChildren(pieceStrip(d.itemIds, {
    onRemove: (id) => { d.itemIds = d.itemIds.filter((x) => x !== id); renderStrip(); },
    empty: 'Nothing for this day yet.',
  }));
  renderStrip();

  const outfitSelect = el('select', {},
    el('option', { value: '', text: 'Choose an outfit…' }),
    state.outfits.map((o) => el('option', { value: o.id, text: o.name || 'Untitled outfit', selected: o.id === d.outfitId })));
  outfitSelect.addEventListener('change', () => {
    d.outfitId = outfitSelect.value || null;
    if (d.outfitId) d.itemIds = [...new Set([...outfitById(d.outfitId).itemIds])];
    renderStrip();
  });

  const worn = el('input', { type: 'checkbox', checked: d.worn });
  const note = el('textarea', { rows: 2, placeholder: 'Where to, what for…' });
  note.value = d.note;

  const body = el('div', {},
    state.outfits.length ? el('label', { class: 'field first' }, el('span', { class: 'field-label', text: 'Outfit' }), outfitSelect) : null,
    el('div', { class: `field${state.outfits.length ? '' : ' first'}` },
      el('span', { class: 'field-label', text: 'Pieces' }),
      strip,
      el('button', { type: 'button', class: 'link strong', text: 'Choose pieces', onclick: async () => {
        const ids = await pickPieces(d.itemIds, 'Pieces for this day');
        if (ids) { d.itemIds = ids; renderStrip(); }
      } })),
    el('label', { class: 'check field' }, worn, el('span', { text: isPast ? 'Worn on this day (counts towards each piece’s wears)' : 'Already worn' })),
    el('label', { class: 'field' }, el('span', { class: 'field-label', text: 'Note' }), note),
    plan ? el('p', { class: 'danger-zone' }, el('button', { type: 'button', class: 'link danger', text: 'Clear this day', onclick: async () => {
      await savePlan(date, { itemIds: [], worn: false });
      closeSheet();
      toast('Day cleared');
    } })) : null,
  );

  openSheet({
    title: parseISO(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }),
    body,
    submit: async () => {
      await savePlan(date, { outfitId: d.outfitId, itemIds: d.itemIds, note: note.value, worn: worn.checked });
      toast('Saved');
    },
  });
}
