// Stats: what the wardrobe is made of, what gets worn, and what it costs per wear.
import { el, money, getCurrency, fmtDate, plural } from '../util.js';
import { state, values, owned, wearCount, lastWorn, costPerWear, itemTitle, media } from '../store.js';
import { FIELDS, SWATCH } from '../vocab.js';

export function render(root) {
  const items = state.items.filter(owned);
  const wish = state.items.length - items.length;
  if (!items.length) {
    root.replaceChildren(...[el('section', { class: 'empty' },
      el('h2', { text: 'No stats yet' }),
      el('p', { text: 'Add some pieces and log what you wear. This page then shows what your wardrobe is made of, what you reach for, and the cost per wear.' }))].filter(Boolean));
    return;
  }

  const wears = items.reduce((n, i) => n + wearCount(i), 0);
  const priced = items.filter((i) => i.price > 0);
  const value = priced.reduce((n, i) => n + i.price, 0);
  const never = items.filter((i) => !wearCount(i));
  const status = (s) => items.filter((i) => i.status === s).length;


  const figures = [
    [items.length, 'pieces'],
    [state.outfits.length, 'outfits'],
    [wears, 'wears logged'],
    [priced.length ? money(value) : '—', priced.length ? `spent on ${plural(priced.length, 'piece')}` : 'add prices to see value'],
  ];

  const mostWorn = items.filter(wearCount).sort((a, b) => wearCount(b) - wearCount(a)).slice(0, 5);
  const cpw = priced.map((i) => ({ i, c: costPerWear(i) }));
  const bestValue = cpw.filter(({ i }) => wearCount(i)).sort((a, b) => a.c - b.c).slice(0, 5);
  const unworn = priced.filter((i) => !wearCount(i)).sort((a, b) => b.price - a.price).slice(0, 5);

  root.replaceChildren(...[
    el('dl', { class: 'figures' }, figures.map(([n, l]) => el('div', {}, el('dt', { text: l }), el('dd', { text: n })))),
    el('p', { class: 'stat-note' },
      `${never.length ? `${plural(never.length, 'piece')} never worn. ` : 'Everything has been worn at least once. '}`,
      [['Laundry', 'in the laundry'], ['Repair', 'to repair'], ['Donate', 'to donate']].filter(([s]) => status(s)).map(([s, t]) => `${status(s)} ${t}. `).join(''),
      wish ? `${plural(wish, 'piece')} on the wishlist (not counted here).` : ''),

    el('div', { class: 'stat-grid' },
      breakdown('Type', items, 'type'),
      breakdown('Colour', items, 'colour'),
      breakdown('Brand', items, 'brand'),
      breakdown('Occasion', items, 'occasion'),
      breakdown('Season', items, 'season')),

    el('div', { class: 'stat-grid' },
      mostWorn.length ? ranking('Most worn', mostWorn, (i) => `${wearCount(i)}×`, (i) => lastWorn(i) ? `last ${fmtDate(lastWorn(i))}` : '') : null,
      bestValue.length ? ranking('Best cost per wear', bestValue.map((x) => x.i), (i) => money(costPerWear(i)), (i) => `${money(i.price)} · ${wearCount(i)}×`) : null,
      unworn.length ? ranking('Paid for, not yet worn', unworn, (i) => money(i.price), () => '') : null),

    el('p', { class: 'stat-foot' }, 'Prices are in ', getCurrency(), '. Change it in ', el('a', { href: '#settings', text: 'Settings' }), '.'),
  ].filter(Boolean));
}

// Horizontal bars: one hue, sorted by count, values labelled directly.
function breakdown(label, items, key) {
  const counts = new Map();
  let none = 0;
  items.forEach((i) => {
    const v = values(i, key);
    if (!v.length) none++;
    v.forEach((x) => counts.set(x, (counts.get(x) || 0) + 1));
  });
  if (!counts.size) return null;
  let rows = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (rows.length > 8) {
    const rest = rows.slice(7).reduce((n, [, c]) => n + c, 0);
    rows = [...rows.slice(0, 7), [`${rows.length - 7} more`, rest]];
  }
  const max = Math.max(...rows.map(([, c]) => c));
  const multi = FIELDS.find((f) => f.key === key)?.multi;
  return el('section', { class: 'stat' },
    el('h3', { class: 'field-label', text: label }),
    el('ul', { class: 'bars' }, rows.map(([name, c]) => el('li', { title: `${name}: ${plural(c, 'piece')}` },
      el('span', { class: 'bar-label' },
        key === 'colour' && SWATCH[name] ? el('span', { class: 'dot', style: { '--swatch': SWATCH[name] } }) : null,
        name),
      el('span', { class: 'bar-track' }, el('span', { class: 'bar', style: { width: `${(c / max) * 100}%` } })),
      el('span', { class: 'bar-value', text: c })))),
    el('p', { class: 'stat-foot', text: [none ? `${none} untagged` : '', multi ? 'A piece can count more than once.' : ''].filter(Boolean).join(' · ') }));
}

function ranking(label, list, value, sub) {
  return el('section', { class: 'stat' },
    el('h3', { class: 'field-label', text: label }),
    el('ol', { class: 'ranking' }, list.map((i) => el('li', {},
      media(i, { label: false }),
      el('span', { class: 'rank-text' }, el('span', { text: itemTitle(i) }), sub(i) ? el('span', { class: 'card-meta', text: sub(i) }) : null),
      el('span', { class: 'rank-value', text: value(i) })))));
}
