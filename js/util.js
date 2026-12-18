export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// Build DOM safely: user text always goes through textContent.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.entries(v).forEach(([p, val]) => node.style.setProperty(p, val));
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  children.flat(Infinity).forEach((c) => c != null && c !== false && node.append(c));
  return node;
}

export const uid = () => (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

/* Dates are stored as local YYYY-MM-DD strings. */
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmtDate = (s, opts = { day: 'numeric', month: 'short' }) => parseISO(s).toLocaleDateString(undefined, opts);
export function fmtRange(a, b) {
  if (!a) return '';
  if (!b || a === b) return fmtDate(a, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${fmtDate(a)} – ${fmtDate(b, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/* Money */
const REGION_CURRENCY = { IN: 'INR', US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CN: 'CNY', SG: 'SGD', AE: 'AED', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', KR: 'KRW', BR: 'BRL', MX: 'MXN', ZA: 'ZAR', HK: 'HKD' };
const EURO = ['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'IE', 'PT', 'FI', 'GR', 'LU', 'SK', 'SI', 'EE', 'LV', 'LT', 'MT', 'CY', 'HR'];
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'JPY', 'CNY', 'SGD', 'AED', 'CHF', 'SEK', 'NOK', 'DKK', 'KRW', 'BRL', 'MXN', 'ZAR', 'HKD'];

export function getCurrency() {
  const saved = localStorage.getItem('wardrobe.currency');
  if (saved) return saved;
  const region = (navigator.language.split('-')[1] || '').toUpperCase();
  return REGION_CURRENCY[region] || (EURO.includes(region) ? 'EUR' : 'USD');
}
export const setCurrency = (c) => localStorage.setItem('wardrobe.currency', c);

export function money(n, { exact = false } = {}) {
  if (n == null || Number.isNaN(n)) return '';
  const max = exact || n < 100 ? 2 : 0;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: getCurrency(), maximumFractionDigits: max, minimumFractionDigits: 0 }).format(n);
  } catch {
    return n.toFixed(max);
  }
}

/* Toast */
let toastTimer;
export function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
