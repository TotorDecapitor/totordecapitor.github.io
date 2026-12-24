// Les dessins sont gardés dans la base de données du navigateur (IndexedDB), rien n'est envoyé sur internet.
//   dessins : une fiche par dessin (nom, taille, calques, vignette)
//   pixels  : une image PNG par calque, rangée sous [idDessin, idCalque]
'use strict';
const Stockage = (() => {
  let base = null;
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join(''));
  function ouvrir() {
    return base || (base = new Promise((ok, non) => {
      const r = indexedDB.open('croquis', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('dessins', { keyPath: 'id' }); r.result.createObjectStore('pixels'); };
      r.onsuccess = () => {
        const b = r.result;
        // iPadOS peut couper la connexion en arrière-plan : on la rouvrira à la prochaine demande.
        b.onclose = () => { base = null; }; b.onversionchange = () => { b.close(); base = null; };
        ok(b);
      };
      r.onerror = () => { base = null; non(r.error); };
      r.onblocked = () => { base = null; non(new Error('base bloquée')); };
    }));
  }
  // Exécute f dans une transaction ; se résout seulement quand tout est réellement écrit.
  async function transaction(mode, f, deuxieme) {
    const b = await ouvrir(); let t;
    try { t = b.transaction(['dessins', 'pixels'], mode); } catch (e) { base = null; if (deuxieme) throw e; return transaction(mode, f, true); }
    return new Promise((ok, non) => {
      let res; t.oncomplete = () => ok(typeof res === 'function' ? res() : res); t.onabort = () => non(t.error || new Error('écriture annulée')); t.onerror = () => {};
      res = f(t.objectStore('dessins'), t.objectStore('pixels'));
    });
  }
  const plage = (i) => IDBKeyRange.bound([i, ''], [i, '\uffff']);

  const liste = () => transaction('readonly', (d) => { const r = d.getAll(); return () => r.result.sort((a, b) => b.modifie - a.modifie); });
  const lire = (i) => transaction('readonly', (d, p) => {
    const f = d.get(i), c = p.getAllKeys(plage(i)), v = p.getAll(plage(i));
    return () => f.result && { fiche: f.result, pixels: new Map(c.result.map((k, n) => [k[1], v.result[n]])) };
  });
  // pixels : Map idCalque → ArrayBuffer (seulement les calques modifiés). Les calques disparus sont effacés.
  const ecrire = (fiche, pixels) => transaction('readwrite', (d, p) => {
    d.put(fiche);
    for (const [c, v] of pixels) p.put(v, [fiche.id, c]);
    const vivants = new Set(fiche.calques.map((c) => c.id)), k = p.getAllKeys(plage(fiche.id));
    k.onsuccess = () => { for (const x of k.result) if (!vivants.has(x[1])) p.delete(x); };
  });
  const renommer = (i, nom) => transaction('readwrite', (d) => { const r = d.get(i); r.onsuccess = () => { if (r.result) d.put({ ...r.result, nom }); }; });
  const supprimer = (i) => transaction('readwrite', (d, p) => { d.delete(i); p.delete(plage(i)); });
  async function dupliquer(i) {
    const s = await lire(i); if (!s) return;
    const t = Date.now(); await ecrire({ ...s.fiche, id: id(), nom: s.fiche.nom + ' (copie)', cree: t, modifie: t }, s.pixels);
  }

  /* Fichier de sauvegarde : « CROQUIS1 », longueur de l'en-tête (4 octets), en-tête JSON, puis toutes les images bout à bout. */
  const MAGIE = 'CROQUIS1';
  async function exporter(ids) {
    const morceaux = [], dessins = []; let pos = 0;
    const ajouter = (b) => { const r = [pos, b.byteLength]; morceaux.push(new Blob([b])); pos += b.byteLength; return r; };
    for (const i of ids) {
      const s = await lire(i); if (!s) continue;
      const { vignette, ...f } = s.fiche;
      dessins.push({ fiche: f, vignette: vignette ? ajouter(vignette) : null, pixels: [...s.pixels].map(([c, b]) => [c, ajouter(b)]) });
    }
    const tete = new TextEncoder().encode(JSON.stringify({ dessins })), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, tete.length);
    return new Blob([MAGIE, n, tete, ...morceaux], { type: 'application/octet-stream' });
  }
  // Lit le fichier dessin par dessin, pour ne pas remplir la mémoire. L'erreur « place » signale un manque de place.
  async function importer(fichier) {
    const lireBout = (a, b) => fichier.slice(a, b).arrayBuffer(), dec = new TextDecoder(), tete = await lireBout(0, 12);
    if (tete.byteLength < 12 || dec.decode(new Uint8Array(tete, 0, 8)) !== MAGIE) throw new Error('format');
    const o = 12 + new DataView(tete).getUint32(8); if (o > fichier.size) throw new Error('fichier incomplet');
    const { dessins } = JSON.parse(dec.decode(await lireBout(12, o)));
    // Tout est vérifié avant d'écrire quoi que ce soit.
    const cote = (v) => Number.isInteger(v) && v >= 16 && v <= 4096;
    for (const { fiche: f, vignette, pixels } of dessins) {
      if (!cote(f.largeur) || !cote(f.hauteur) || !Array.isArray(f.calques) || !f.calques.length || f.calques.length > 6) throw new Error('format');
      for (const [p, l] of [...pixels.map((x) => x[1]), ...(vignette ? [vignette] : [])]) if (!(p >= 0 && l >= 0 && o + p + l <= fichier.size)) throw new Error('fichier incomplet');
    }
    const part = ([p, l]) => lireBout(o + p, o + p + l); let n = 0;
    try {
      for (const { fiche: f, vignette, pixels } of dessins) {
        const m = new Map(); for (const [c, r] of pixels) m.set(String(c), await part(r));
        await ecrire({ ...f, id: id(), nom: String(f.nom), vignette: vignette && await part(vignette) }, m); n++;
      }
    } catch { throw Object.assign(new Error('place'), { place: true, restaures: n, total: dessins.length }); }
    return n;
  }
  return { id, liste, lire, ecrire, renommer, supprimer, dupliquer, exporter, importer };
})();
