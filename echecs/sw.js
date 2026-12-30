// Ouverture immédiate et hors ligne : on sert la copie du téléphone, et on la rafraîchit en arrière-plan.
// À CHAQUE MODIFICATION DU JEU : augmenter le numéro de version, pour que tous les fichiers changent ensemble.
const CACHE = 'echecs-v1';
const FILES = ['./', './index.html', './regles.js', './coeur.js', './moteur.js', './jeu.js', './style.css', './pieces.css', './manifest.webmanifest', './icone-192.png',
  './stockfish/stockfish-19-lite-single.js', './stockfish/stockfish-19-lite-single.wasm'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Le stockage est commun à tous les jeux du site : on n'efface que les anciennes versions de celui-ci.
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('echecs-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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
