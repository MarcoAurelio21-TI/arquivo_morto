const CACHE = 'arquivo-morto-v301';
const ASSETS = ['./', './index.html', './style.css', './app.js', './data/casos.json', './data/casos/index.json', './manifest.json', './lang/pt.json', './lang/en.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(c => c || fetch(e.request).then(r => {
    if (r && r.status === 200 && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then(cache => cache.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match('./index.html'))));
});