// Service worker : met le jeu en cache pour jouer hors connexion.
// Change CACHE à chaque nouvelle version pour forcer la mise à jour.
const CACHE = 'gearline-demo-v4.13.0';
const FILES = ['./', './index.html', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './brand/logo.png', './fonts/exo2.woff', './fonts/exo2-italic.woff', './art/objets.webp', './game.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && (k.replace(/-v[\d.]+$/, '') === CACHE.replace(/-v[\d.]+$/, '') || /^gearline-mro-/.test(k))).map(k => caches.delete(k))))   // seulement ses propres anciens caches : démo et initiation partagent la même origine
    .then(() => self.clients.claim()));
});

// Réseau d'abord (pour recevoir les mises à jour), cache si hors ligne.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (/\.mp4$/.test(new URL(e.request.url).pathname)) return;   // vidéo : lue directement par le réseau (pas de mise en cache, lecture par morceaux)
  e.respondWith(
    fetch(e.request)
      .then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});
