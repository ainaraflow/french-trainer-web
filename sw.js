// Network first (always the latest version when online), cache as offline fallback.
const CACHE = 'ft-v41';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './data.js', './data_it.js', './data_eu.js', './data_de.js', './data_ca.js', './data_tr.js', './ruta_de.js', './rutas.js', './grammar.js', './grammar_ex.js', './grammar_it.js', './grammar_eu.js', './grammar_de.js', './grammar_de2.js', './grammar_ca.js', './grammar_tr.js', './sounds.js', './tcf.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      return (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error());
    }
  })());
});
