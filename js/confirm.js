// A small dialog with a few choices. Resolves to the chosen action's value,
// or null if dismissed.
import { $, el } from './util.js';

const dlg = $('#confirm');
let resolver = null;

dlg.addEventListener('close', () => { const r = resolver; resolver = null; r?.(dlg.returnValue || null); });
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(''); });   // tap outside to dismiss

// actions: [{ label, value, kind: 'primary' | 'danger' | 'quiet' }]
export function ask({ title, body, actions, extra }) {
  $('#confirm-title').textContent = title;
  $('#confirm-body').replaceChildren(...(Array.isArray(body) ? body : [body]).map((t) => (typeof t === 'string' ? el('p', { text: t }) : t)), ...(extra ? [extra] : []));
  $('#confirm-actions').replaceChildren(...actions.map((a) => el('button', {
    type: 'button', class: a.kind === 'quiet' ? 'link' : `button${a.kind === 'danger' ? ' danger' : ''}${a.kind === 'secondary' ? ' quiet' : ''}`,
    text: a.label, onclick: () => dlg.close(a.value),
  })));
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise((resolve) => { resolver = resolve; });
}
