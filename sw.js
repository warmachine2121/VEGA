/* Vega service worker.
 * Caches ONLY the app shell listed in SHELL so the app opens offline after the first visit.
 * It never caches or sends user data: cards, plans, history and feedback live in this
 * browser's IndexedDB and localStorage, which this worker does not read or touch.
 * Updates: change VERSION when any shell file changes. The new worker installs a fresh
 * cache beside the old one and waits; the page offers "Reload to update", so nothing
 * changes in the middle of a task. Old caches are removed only after the new one is active. */
const VERSION = 'v25.0.0';
const PREFIX = 'vega-shell-';
const OLD_PREFIXES = ['mangawhai-briefing-shell-']; // caches from before the rename
const CACHE = PREFIX + VERSION;
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
const LEGACY_CACHES = ['intentos-shell-v1'];
const shellUrl = (p) => new URL(p, self.registration.scope).href;
const SHELL_URLS = new Set(SHELL.map(shellUrl));
const INDEX = shellUrl('./index.html');

self.addEventListener('install', (event) => {
  // All or nothing: if any shell file is missing, this version doesn't install and the old one keeps working.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL.map((p) => new Request(shellUrl(p), { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => (k.startsWith(PREFIX) && k !== CACHE) || OLD_PREFIXES.some((p) => k.startsWith(p)) || LEGACY_CACHES.includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') self.skipWaiting();
  else if (type === 'GET_VERSION' && event.ports[0]) event.ports[0].postMessage({ version: VERSION, cache: CACHE });
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return; // nothing but plain page loads is ever handled
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const key = url.origin + url.pathname; // query strings and hashes are ignored, never stored
  if (req.mode === 'navigate') {
    if (key !== shellUrl('./') && key !== INDEX) return;
    event.respondWith(caches.open(CACHE).then((c) => c.match(INDEX)).then((hit) => hit || fetch(req)));
    return;
  }
  if (!SHELL_URLS.has(key)) return; // anything else goes to the network untouched and uncached
  event.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((hit) => hit || fetch(req)));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('./'))));
});
