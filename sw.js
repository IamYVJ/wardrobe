// Offline support: keep the app's own files cached. Your items live in
// IndexedDB, not here. Bump VERSION when any app file changes.
const VERSION = 'wardrobe-v7';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/app.js', 'js/db.js', 'js/image.js', 'js/vocab.js', 'js/tagger.js', 'js/util.js', 'js/store.js',
  'js/sheet.js', 'js/cutout.js', 'js/cutout-worker.js', 'js/settings.js', 'js/silhouettes.js', 'js/backup.js', 'js/install.js', 'js/confirm.js', 'js/counter.js',
  'js/views/settings.js', 'js/views/today.js', 'js/weather.js', 'js/suggest.js',
  'js/views/outfits.js', 'js/views/calendar.js', 'js/views/trips.js', 'js/views/stats.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('wardrobe-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // Network first so updates show up; fall back to cache offline.
    e.respondWith(fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true })));
  } else if (url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res;
    })));
  }
});
