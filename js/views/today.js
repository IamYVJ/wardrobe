// Today: outfit ideas for the weather, and "Shop your closet" ideas built
// around pieces that haven't been worn lately.
import { el, today, fmtDate, toast, plural } from '../util.js';
import { state, markWorn, itemTitle, lastWorn } from '../store.js';
import { options } from '../settings.js';
import * as weather from '../weather.js';
import { ideas, savedFor, available, canSuggest, daysIdle, fitsDay } from '../suggest.js';
import { collage, editOutfit } from './outfits.js';

const ui = {
  occasion: '',
  shuffle: 0,          // bumps the seed for new ideas
  closetShuffle: 0,
  idle: Number(localStorage.getItem('wardrobe.idleDays')) || 60,
  status: '',          // weather message
  busy: false,
  useWeather: true,    // closet ideas follow the weather when it's known
};
let rootEl;
let forecast = weather.cached();
let tried = false;

export function render(root) {
  rootEl = root;
  // Refresh quietly if we already have permission and a location.
  if (!tried && weather.hasLocation()) { tried = true; refresh(false); }

  if (!canSuggest()) {
    root.replaceChildren(el('section', { class: 'empty' },
      el('h2', { text: 'Nothing to suggest yet' }),
      el('p', { text: state.items.length
        ? 'Suggestions need at least a top and a bottom, or a dress, tagged with their type. Tag a few more pieces and come back.'
        : 'Add some pieces with their type, and this page will suggest what to wear for the weather, and outfits from pieces you haven’t worn in a while.' }),
      el('p', { class: 'empty-actions' }, el('a', { class: 'button', href: '#pieces', text: 'Go to pieces' }))));
    return;
  }

  root.replaceChildren(weatherSection(), closetSection());
}

async function refresh(ask, force = false) {
  ui.busy = true; ui.status = ask ? 'Finding the forecast…' : ui.status; rerender();
  try {
    forecast = await weather.load({ ask, force });
    ui.status = '';
  } catch (e) {
    ui.status = e.message || 'Could not get the weather.';
  }
  ui.busy = false;
  rerender();
}
const rerender = () => { if (rootEl && !rootEl.hidden) render(rootEl); };

/* ---------- Weather ---------- */

function weatherSection() {
  const c = forecast ? weather.conditions(forecast) : null;
  const occs = options('occasion');

  const head = el('div', { class: 'view-head' },
    el('h2', { class: 'section-title', text: 'For today’s weather' }),
    forecast ? el('button', { type: 'button', class: 'link', text: 'Shuffle', onclick: () => { ui.shuffle++; rerender(); } }) : null);

  if (!forecast) {
    return el('section', { class: 'today' }, head,
      el('div', { class: 'weather-ask' },
        el('p', { text: 'Get outfit ideas that suit today’s weather where you are. Your location is used once to look up the forecast at Open-Meteo, rounded to about a kilometre. Nothing from your wardrobe is sent.' }),
        el('p', { class: 'inline-actions' },
          el('button', { type: 'button', class: 'button', text: ui.busy ? 'Finding…' : 'Use my location', disabled: ui.busy, onclick: () => refresh(true, true) })),
        ui.status ? el('p', { class: 'status', text: ui.status }) : null));
  }

  const unit = '°';
  const round = (n) => (n == null ? '–' : Math.round(n));
  const summary = el('div', { class: 'weather' },
    el('p', { class: 'weather-temp' }, `${round(forecast.now ?? forecast.hi)}${unit}`),
    el('div', {},
      el('p', { class: 'weather-desc', text: `${weather.describe(forecast.code)} · high ${round(forecast.hi)}${unit}, low ${round(forecast.lo)}${unit}${forecast.rain ? ` · ${forecast.rain}% rain` : ''}` }),
      el('p', { class: 'weather-advice', text: weather.advice(c) }),
      el('p', { class: 'weather-meta' },
        `Updated ${new Date(forecast.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · `,
        el('button', { type: 'button', class: 'link inline', text: 'Refresh', onclick: () => refresh(true, true) }),
        ' · ',
        el('button', { type: 'button', class: 'link inline', text: 'Forget location', onclick: () => { weather.forget(); forecast = null; tried = false; toast('Location forgotten'); rerender(); } }),
        ' · Weather by ', el('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener', text: 'Open-Meteo' })),
      ui.status ? el('p', { class: 'status', text: ui.status }) : null));

  const filter = el('div', { class: 'chips view-filter' },
    ['', ...occs].map((o) => el('button', {
      type: 'button', class: 'chip', text: o || 'Any occasion', 'aria-pressed': String(ui.occasion === o),
      onclick: () => { ui.occasion = o; rerender(); },
    })));

  const saved = savedFor(c, ui.occasion).slice(0, 3);
  const fresh = ideas({ n: 3, conditions: c, occasion: ui.occasion, seed: `${today()}|${ui.shuffle}` });
  const cards = [
    ...saved.map((o) => ideaCard({ pieces: o.itemIds.map((id) => state.items.find((i) => i.id === id)), outfit: o, note: 'Saved outfit' })),
    ...fresh.map((x) => ideaCard({ pieces: x.pieces })),
  ];

  return el('section', { class: 'today' }, head, summary, filter,
    cards.length ? el('ul', { class: 'grid ideas' }, cards)
      : el('p', { class: 'muted', text: 'Nothing in your wardrobe fits this weather and occasion. Try another occasion, or tag pieces with seasons.' }));
}

/* ---------- Shop your closet ---------- */

function closetSection() {
  const c = forecast && ui.useWeather ? weather.conditions(forecast) : null;
  const pool = available();
  const idle = pool.filter((i) => daysIdle(i) >= ui.idle);
  const anchors = idle
    .filter((i) => !c || fitsDay(i, c))
    .sort((a, b) => daysIdle(b) - daysIdle(a) || b.createdAt - a.createdAt);
  // Shuffle the order a little so "More ideas" brings up other pieces.
  const offset = anchors.length ? (ui.closetShuffle * 3) % anchors.length : 0;
  const rotated = [...anchors.slice(offset), ...anchors.slice(0, offset)];
  const idleIds = new Set(idle.map((i) => i.id));
  const found = ideas({
    n: 3, conditions: c, anchors: rotated, seed: `${today()}|closet|${ui.closetShuffle}`,
    prefer: (i) => (idleIds.has(i.id) ? 0.8 : 0),
  });

  const head = el('div', { class: 'view-head' },
    el('h2', { class: 'section-title', text: 'Shop your closet' }),
    anchors.length > 3 ? el('button', { type: 'button', class: 'link', text: 'More ideas', onclick: () => { ui.closetShuffle++; rerender(); } }) : null);

  const periods = [[30, 'a month'], [60, 'two months'], [90, 'three months'], [180, 'six months']];
  const intro = el('p', { class: 'lede-small' },
    `${plural(idle.length, 'piece')} not worn in `,
    el('select', { class: 'inline-select', 'aria-label': 'Not worn in', onchange: (e) => { ui.idle = Number(e.target.value); localStorage.setItem('wardrobe.idleDays', ui.idle); ui.closetShuffle = 0; rerender(); } },
      periods.map(([d, t]) => el('option', { value: d, text: t, selected: d === ui.idle }))),
    '. Here are new ways to wear them.');

  const toggle = forecast ? el('label', { class: 'check' },
    el('input', { type: 'checkbox', checked: ui.useWeather, onchange: (e) => { ui.useWeather = e.target.checked; rerender(); } }),
    ' Only pieces that suit today’s weather') : null;

  let body;
  if (!idle.length) body = el('p', { class: 'muted', text: 'You’ve worn everything recently. Nicely done.' });
  else if (!found.length) body = el('p', { class: 'muted', text: c ? 'None of these pieces suit today’s weather. Untick the weather option to see them anyway.' : 'Couldn’t put these pieces into outfits. Tagging their type and occasion helps.' });
  else body = el('ul', { class: 'grid ideas' }, found.map((x) => {
    const d = daysIdle(x.anchor);
    const why = d === Infinity ? `Never worn: ${itemTitle(x.anchor)}` : `${itemTitle(x.anchor)}, last worn ${fmtDate(lastWorn(x.anchor))}`;
    return ideaCard({ pieces: x.pieces, note: why, highlight: idleIds });
  }));

  return el('section', { class: 'today' }, head, intro, toggle, body);
}

/* ---------- One idea ---------- */

function ideaCard({ pieces, outfit = null, note = '', highlight = null }) {
  const ids = pieces.map((p) => p.id);
  const wear = async () => {
    await markWorn(ids, today(), outfit?.id || null);
    toast('Logged for today');
  };
  return el('li', { class: 'idea' },
    el('div', { class: 'card' },
      collage(ids),
      outfit ? el('span', { class: 'card-name', text: outfit.name || 'Saved outfit' }) : null,
      note ? el('span', { class: 'card-meta', text: note }) : null,
      el('ul', { class: 'idea-pieces' }, pieces.map((p) => el('li', { class: highlight?.has(p.id) ? 'idle' : '', text: itemTitle(p) })))),
    el('p', { class: 'idea-actions' },
      el('button', { type: 'button', class: 'link strong', text: 'Wear today', onclick: wear }),
      outfit ? el('button', { type: 'button', class: 'link', text: 'Open', onclick: () => editOutfit(outfit) })
        : el('button', { type: 'button', class: 'link', text: 'Save outfit', onclick: () => editOutfit(null, { itemIds: ids }) })));
}
