// Settings: set things once so adding a piece takes fewer taps.
import { el, getCurrency, setCurrency, CURRENCIES, toast } from '../util.js';
import { FIELDS } from '../vocab.js';
import { get, set, options, setOptions, presetFor, OPTIONAL, reset } from '../settings.js';
import { installState, promptInstall, onInstallChange } from '../install.js';
import { exportBackup, eraseAll, hasData } from '../backup.js';
import { ask } from '../confirm.js';
import { state } from '../store.js';

let rootRef;
onInstallChange(() => { if (rootRef && !rootRef.hidden) render(rootRef); });

const choice = (label, current, list, onPick) => el('div', { class: 'field' },
  el('span', { class: 'field-label', text: label }),
  el('div', { class: 'chips', role: 'group', 'aria-label': label }, list.map(([value, text]) => el('button', {
    type: 'button', class: 'chip', text, 'aria-pressed': String(current === value), onclick: () => onPick(value),
  }))));

const toggle = (text, checked, onChange) => {
  const box = el('input', { type: 'checkbox', checked });
  box.addEventListener('change', () => onChange(box.checked));
  return el('label', { class: 'check setting' }, box, el('span', { text }));
};

export function render(root) {
  rootRef = root;
  const s = get();
  const rerender = () => render(root);

  const currency = el('select', { 'aria-label': 'Currency' }, CURRENCIES.map((c) => el('option', { value: c, text: c, selected: c === getCurrency() })));
  currency.addEventListener('change', () => { setCurrency(currency.value); toast(`Prices in ${currency.value}`); });

  root.replaceChildren(...[
    el('section', { class: 'settings-group' },
      el('h2', { text: 'Your wardrobe' }),
      choice('Clothes for', s.for, [['women', 'Women'], ['men', 'Men'], ['everyone', 'Everyone']], (v) => {
        const opts = { ...get().options };
        delete opts.type;                       // switch to that preset's types
        set({ for: v, options: opts });
        rerender();
      }),
      choice('Seasons', s.seasons, [['four', 'Spring, summer, autumn, winter'], ['tropical', 'Summer, monsoon, winter']], (v) => {
        const opts = { ...get().options };
        delete opts.season;
        set({ seasons: v, options: opts });
        rerender();
      }),
      el('label', { class: 'field' }, el('span', { class: 'field-label', text: 'Currency' }), currency)),

    el('section', { class: 'settings-group' },
      el('h2', { text: 'Adding a piece' }),
      el('p', { class: 'muted', text: 'Show only the fields you use. Name and type are always there. Hidden fields keep their data.' }),
      el('div', { class: 'toggles' }, OPTIONAL.map(([key, label]) => toggle(label, !s.hidden.includes(key), (on) => {
        const hidden = new Set(get().hidden);
        on ? hidden.delete(key) : hidden.add(key);
        set({ hidden: [...hidden] });
      }))),
      el('p', { class: 'field-label sub', text: 'After Snap' }),
      el('div', { class: 'toggles' },
        toggle('Suggest tags', s.autoSuggest, (on) => set({ autoSuggest: on })),
        toggle('Remove the background', s.autoCutout, (on) => set({ autoCutout: on })))),

    appSection(rerender),

    el('section', { class: 'settings-group' },
      el('h2', { text: 'Tag choices' }),
      el('p', { class: 'muted', text: 'The chips offered for each tag. Tap × to drop one you never use, or + to add your own.' }),
      FIELDS.filter((f) => f.key !== 'brand').map((f) => optionEditor(f, rerender))),

    resetSection(rerender),
  ].filter(Boolean));
}

/* ---------- Install ---------- */

function appSection(rerender) {
  const st = installState();
  const text = {
    installed: 'Wardrobe is installed on this device.',
    prompt: 'Install Wardrobe to open it from your home screen or dock, full screen and offline.',
    ios: 'To install on iPhone or iPad: open this page in Safari, tap Share, then Add to Home Screen.',
    other: 'To install, open the browser menu and choose Install app or Add to Home screen. In Chrome and Edge, there is also an install icon at the right of the address bar.',
  }[st];
  return el('section', { class: 'settings-group' },
    el('h2', { text: 'App' }),
    el('p', { class: 'muted', text }),
    st === 'prompt' ? el('p', {}, el('button', { type: 'button', class: 'button', text: 'Install app', onclick: async () => {
      if (await promptInstall()) toast('Installed');
      rerender();
    } })) : null);
}

/* ---------- Reset and erase ---------- */

function resetSection(rerender) {
  return el('section', { class: 'settings-group' },
    el('h2', { text: 'Reset' }),
    el('div', { class: 'reset-row' },
      el('div', {},
        el('p', { class: 'row-title', text: 'Reset settings' }),
        el('p', { class: 'muted', text: 'Go back to the default fields, tag choices and currency. Your pieces stay.' })),
      el('button', { type: 'button', class: 'button quiet', text: 'Reset settings', onclick: async () => {
        const answer = await ask({
          title: 'Reset settings?',
          body: 'Fields, tag choices, seasons and currency go back to their defaults. Pieces, outfits, the calendar and trips are not touched.',
          actions: [{ label: 'Cancel', value: 'cancel', kind: 'quiet' }, { label: 'Reset settings', value: 'reset', kind: 'primary' }],
        });
        if (answer !== 'reset') return;
        reset();
        rerender();
        toast('Settings reset');
      } })),
    el('div', { class: 'reset-row' },
      el('div', {},
        el('p', { class: 'row-title', text: 'Erase everything' }),
        el('p', { class: 'muted', text: 'Delete every piece, photo, outfit, calendar day and trip from this device.' })),
      el('button', { type: 'button', class: 'button danger', text: 'Erase…', onclick: () => erase(rerender) })));
}

async function erase(rerender) {
  const anything = await hasData();
  const counts = [
    state.items.length && `${state.items.length} piece${state.items.length === 1 ? '' : 's'}`,
    state.outfits.length && `${state.outfits.length} outfit${state.outfits.length === 1 ? '' : 's'}`,
    state.trips.length && `${state.trips.length} trip${state.trips.length === 1 ? '' : 's'}`,
  ].filter(Boolean).join(', ');

  const alsoSettings = el('input', { type: 'checkbox' });
  const alsoModels = el('input', { type: 'checkbox' });
  const extra = el('div', { class: 'confirm-options' },
    el('label', { class: 'check' }, alsoSettings, el('span', { text: 'Also reset settings' })),
    el('label', { class: 'check' }, alsoModels, el('span', { text: 'Also remove the downloaded tagging and background models' })));

  const answer = await ask({
    title: 'Save a backup first?',
    body: anything
      ? [`This deletes ${counts || 'everything'} from this device, and it can’t be undone. Nothing is stored anywhere else.`,
        'Save a backup file first, so you can bring it all back later with Import backup.']
      : ['There are no pieces to delete. You can still reset settings or remove the downloaded models.'],
    extra,
    actions: anything ? [
      { label: 'Cancel', value: 'cancel', kind: 'quiet' },
      { label: 'Erase without saving', value: 'erase', kind: 'danger' },
      { label: 'Save backup, then erase', value: 'save', kind: 'primary' },
    ] : [
      { label: 'Cancel', value: 'cancel', kind: 'quiet' },
      { label: 'Erase', value: 'erase', kind: 'danger' },
    ],
  });
  if (answer !== 'save' && answer !== 'erase') return;
  if (answer === 'save') {
    try {
      await exportBackup();
    } catch (err) {
      console.error(err);
      toast('The backup couldn’t be saved, so nothing was erased.');
      return;
    }
    // Give the download a moment to start before erasing.
    await new Promise((r) => setTimeout(r, 1200));
  }
  await eraseAll({ resetSettings: alsoSettings.checked, models: alsoModels.checked });
  rerender();
  toast(answer === 'save' ? 'Backup saved and everything erased' : 'Everything erased');
}

function optionEditor(field, rerender) {
  const list = options(field.key);
  const custom = !!get().options[field.key];
  const input = el('input', { type: 'text', class: 'chip-input', placeholder: `Add ${field.label.toLowerCase()}`, maxLength: 40, enterkeyhint: 'done' });
  const add = () => {
    const v = input.value.trim();
    if (!v) return;
    const val = v[0].toUpperCase() + v.slice(1);
    if (!list.includes(val)) setOptions(field.key, [...list, val]);
    rerender();
    requestAnimationFrame(() => document.querySelector(`[data-opt="${field.key}"] .chip-input`)?.focus());
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  input.addEventListener('blur', () => { if (input.value.trim()) add(); });

  return el('div', { class: 'field', 'data-opt': field.key },
    el('div', { class: 'list-head' },
      el('span', { class: 'field-label', text: field.label }),
      custom ? el('button', { type: 'button', class: 'link', text: 'Reset', onclick: () => { setOptions(field.key, presetFor(field.key)); rerender(); } }) : null),
    el('div', { class: 'chips' },
      list.map((v) => el('span', { class: 'chip static' }, v,
        el('button', {
          type: 'button', class: 'chip-remove', 'aria-label': `Remove ${v}`, text: '×',
          onclick: () => { setOptions(field.key, list.filter((x) => x !== v)); rerender(); },
        }))),
      input));
}
