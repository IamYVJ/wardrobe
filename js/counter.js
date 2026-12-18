// Visitor count in the footer, read from GoatCounter's public counter for
// this page. Hidden unless a real number arrives: an ad blocker, being offline
// or the counter setting being off all leave it hidden.
//
// The path is read live: navigation inside the app only changes the #hash,
// which GoatCounter ignores, so location.pathname stays on the app root.
// (This page has no <link rel="canonical">, so count.js files views under
// pathname + search; search is left off here on purpose so visitors arriving
// with tracking parameters still see the clean page's total.)

const START = '2026-01-01';   // fixed, before the first view; also sidesteps a cached early 404

export function showVisitorCount() {
  const box = document.querySelector('.visitor-counter');
  const out = document.getElementById('visitor-count');
  if (!box || !out) return;

  const tag = document.querySelector('script[data-goatcounter]');
  const endpoint = tag && tag.dataset.goatcounter;
  if (!endpoint) return;

  // Per page, never /counter/TOTAL.json: that sums every site on this account.
  const path = window.location.pathname;
  fetch(`${endpoint.replace(/\/count$/, '')}/counter/${encodeURIComponent(path)}.json?start=${START}`)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error('bad status'))))
    .then((data) => {
      // `count` comes pre-formatted ("1,234").
      if (data && data.count != null) {
        out.textContent = String(data.count);
        box.hidden = false;
      }
    })
    .catch(() => { /* decorative: stay hidden */ });
}
