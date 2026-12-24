// Ouverture immédiate et hors ligne : on sert la copie de l’appareil, et on la rafraîchit en arrière-plan.
// À CHAQUE MODIFICATION DE CROQUIS : augmenter le numéro de version, pour que tous les fichiers changent ensemble.
const CACHE = 'croquis-v1';
const FILES = ['./', './index.html', './moteur.js', './stockage.js', './toile.js', './app.js', './style.css', './manifest.webmanifest', './icone-192.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Le stockage est commun à toutes les pages du site : on n'efface que les anciennes versions de celle-ci.
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('croquis-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const copie = await c.match(e.request, { ignoreSearch: true });
    const reseau = fetch(e.request).then((r) => { if (r.ok) return c.put(e.request, r.clone()).then(() => r); return r; });
    if (copie) { e.waitUntil(reseau.catch(() => {})); return copie; }
    return reseau;
  }));
});
