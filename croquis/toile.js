// Un dessin ouvert : ses calques, l'affichage, l'historique et l'enregistrement.
'use strict';
const MAX_CALQUES = 6;
const MEMOIRE_HISTORIQUE = 160e6; // octets gardés pour « annuler »
const MELANGES = { 'source-over': 'Normal', multiply: 'Produit', screen: 'Superposition', overlay: 'Incrustation', 'color-dodge': 'Lumière' };

function nouvelleToile(l, h) { const c = document.createElement('canvas'); c.width = l; c.height = h; return c; }
// Safari garde la mémoire d'une toile tant que sa taille n'est pas remise à zéro.
function liberer(c) { if (c) c.width = c.height = 0; }
const enBlob = (c, type, q) => new Promise((ok, non) => c.toBlob((b) => (b ? ok(b) : non(new Error('image impossible à créer'))), type, q));
function chargerImage(blob) {
  return new Promise((ok, non) => {
    const u = URL.createObjectURL(blob), i = new Image();
    i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); };
    i.onerror = () => { URL.revokeObjectURL(u); non(new Error('image illisible')); };
    i.src = u;
  });
}

class Dessin {
  constructor(fiche, vue) {
    const { largeur: l, hauteur: h } = fiche;
    Object.assign(this, { id: fiche.id, nom: fiche.nom, l, h, papier: fiche.papier, cree: fiche.cree, modifie: fiche.modifie, vue, calques: [], passe: [], futur: [], enTrait: null, zone: null });
    vue.width = l; vue.height = h; this.vx = vue.getContext('2d', { alpha: false });
    this.toileTrait = nouvelleToile(l, h); this.tx = this.toileTrait.getContext('2d');
    this.temp = nouvelleToile(l, h); this.mx = this.temp.getContext('2d');
    this.trait = new Moteur.Trait(l, h);
    // Témoin : si iPadOS vide la mémoire graphique en arrière-plan, cette petite toile perd sa couleur elle aussi.
    this.temoin = nouvelleToile(8, 8); this.wx = this.temoin.getContext('2d'); this.wx.fillStyle = '#3c78b4'; this.wx.fillRect(0, 0, 8, 8);
    this.version = this.enregistree = 0; this.file = Promise.resolve();
    for (const c of fiche.calques) this.calques.push(this.creerCalque(c));
    this.actif = this.calques.find((c) => c.id === fiche.actif) || this.calques[this.calques.length - 1];
  }
  static async ouvrir(id, vue) {
    const s = await Stockage.lire(id); if (!s) throw new Error('dessin introuvable');
    const images = await Promise.all(s.fiche.calques.map((c) => { const b = s.pixels.get(c.id); return b ? chargerImage(new Blob([b], { type: 'image/png' })) : null; }));
    const d = new Dessin(s.fiche, vue);
    images.forEach((im, i) => { if (im) d.calques[i].x.drawImage(im, 0, 0); });
    d.salir(); return d;
  }
  static fiche(nom, largeur, hauteur) {
    const t = Date.now(), a = Stockage.id();
    return { id: Stockage.id(), nom, largeur, hauteur, papier: '#ffffff', cree: t, modifie: t, actif: a, calques: [{ id: a, nom: 'Calque 1' }] };
  }
  creerCalque(c) {
    const t = nouvelleToile(this.l, this.h); t.addEventListener('contextlost', () => { this.contextePerdu = true; });
    return { id: c.id || Stockage.id(), nom: c.nom, visible: c.visible !== false, opacite: c.opacite ?? 1, melange: MELANGES[c.melange] ? c.melange : 'source-over', verrou: !!c.verrou, c: t, x: t.getContext('2d'), version: 0, enregistree: 0 };
  }
  get perdu() { if (this.ferme) return false; if (this.contextePerdu) return true; const d = this.wx.getImageData(4, 4, 1, 1).data; return d[3] < 250 || Math.abs(d[2] - 180) > 12; }
  calque(id) { return this.calques.find((c) => c.id === id); }
  fermer() {
    this.ferme = true;
    for (const c of this.calques) liberer(c.c);
    liberer(this.toileTrait); liberer(this.temp); liberer(this.temoin); this.poserFlottant(); this.vue.width = this.vue.height = 1;
    this.passe = this.futur = []; this.trait = null;
  }

  /* ----- Affichage : on ne recompose que la zone qui a changé ----- */
  tout() { return { x: 0, y: 0, l: this.l, h: this.h }; }
  salir(z = this.tout()) { this.zone = Moteur.union(this.zone, z); }
  rafraichir() {
    if (this.enTrait && this.enTrait.pinceau) {
      const z = this.trait.prendreZone();
      if (z) { this.tx.putImageData(new ImageData(this.trait.rendre(z), z.l, z.h), z.x, z.y); this.salir(z); }
    }
    if (this.enTrait && this.enTrait.estompe) {
      const e = this.enTrait, z = e.moteur.prendreZone();
      if (z) { this.actif.x.putImageData(e.image, 0, 0, z.x, z.y, z.l, z.h); this.salir(z); }
    }
    const z = this.zone; if (!z) return false;
    this.zone = null; this.composer(this.vx, z, this.papier); return true;
  }
  composer(x, z, papier) {
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    if (papier) { x.fillStyle = papier; x.fillRect(z.x, z.y, z.l, z.h); } else x.clearRect(z.x, z.y, z.l, z.h);
    for (const c of this.calques) {
      if (!c.visible || !c.opacite) continue;
      let src = c.c;
      if (c === this.actif && this.enTrait && this.enTrait.pinceau) {
        const m = this.mx; m.globalAlpha = 1; m.globalCompositeOperation = 'source-over';
        m.clearRect(z.x, z.y, z.l, z.h); m.drawImage(c.c, z.x, z.y, z.l, z.h, z.x, z.y, z.l, z.h);
        this.deposer(m, z); src = this.temp;
      }
      x.globalAlpha = c.opacite; x.globalCompositeOperation = c.melange;
      x.drawImage(src, z.x, z.y, z.l, z.h, z.x, z.y, z.l, z.h);
    }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }
  deposer(x, z) {
    const { pinceau: o, opacite } = this.enTrait;
    x.globalAlpha = opacite; x.globalCompositeOperation = o.gomme ? 'destination-out' : this.actif.verrou ? 'source-atop' : o.melange || 'source-over';
    x.drawImage(this.toileTrait, z.x, z.y, z.l, z.h, z.x, z.y, z.l, z.h);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }

  /* ----- Traits ----- */
  commencerTrait(pinceau, reglages) { this.enTrait = { pinceau, opacite: reglages.opacite }; this.trait.commencer(pinceau, reglages); }
  // Rejoue le trait en cours avec d'autres points (ligne ou ellipse redressée).
  rejouer(points, reglages) {
    // La zone en attente est lue avant vider(), qui l'efface.
    const z = Moteur.union(this.trait.zone, this.trait.vider()); this.trait.commencer(this.enTrait.pinceau, { ...reglages, lissage: 0 });
    for (const p of points) this.trait.point(p);
    this.trait.finir(); this.trait.zone = Moteur.union(this.trait.zone, z);
  }
  annulerTrait() {
    const e = this.enTrait; if (!e) return;
    if (e.pinceau) this.nettoyerTrait();
    else if (e.estompe) { this.poserTuiles(this.actif, e.moteur.avant); this.enTrait = null; }
    else if (e.deplacer) { if (e.avant) this.poserTuiles(this.actif, e.avant); this.enTrait = null; }
  }
  nettoyerTrait() {
    const z = this.trait.vider(); if (z) { this.tx.clearRect(z.x, z.y, z.l, z.h); this.salir(z); }
    this.enTrait = null;
  }
  validerTrait() {
    const e = this.enTrait, c = this.actif; if (!e) return;
    if (e.pinceau) {
      this.rafraichir();
      if (this.trait.tuiles.size) {
        const avant = this.capturer(c, this.trait.tuiles); let z = null;
        for (const t of this.trait.tuiles) z = Moteur.union(z, this.trait.rectTuile(t));
        this.deposer(c.x, z); this.noterPixels(c, avant);
      }
      this.nettoyerTrait();
    } else if (e.estompe) {
      this.rafraichir(); this.enTrait = null;
      if (e.moteur.avant.size) this.noterPixels(c, e.moteur.avant);
    } else if (e.deplacer) {
      this.enTrait = null;
      if (e.avant) { this.noterPixels(c, e.avant); Object.assign(this.flottant, { dx: e.dx, dy: e.dy, version: c.version }); }
    }
  }
  commencerEstompe() {
    const image = this.actif.x.getImageData(0, 0, this.l, this.h);
    this.enTrait = { estompe: true, image, moteur: new Moteur.Estompe(image.data, this.l, this.h) };
  }
  // La copie d'origine est gardée d'un glissement à l'autre : ce qui sort de la feuille peut y revenir.
  commencerDeplacement() {
    const c = this.actif; let f = this.flottant;
    if (!f || f.id !== c.id || f.version !== c.version) {
      this.poserFlottant(); const copie = nouvelleToile(this.l, this.h); copie.getContext('2d').drawImage(c.c, 0, 0);
      f = this.flottant = { id: c.id, copie, dx: 0, dy: 0, version: c.version };
    }
    this.enTrait = { deplacer: true, x0: f.dx, y0: f.dy, dx: f.dx, dy: f.dy, avant: null };
  }
  poserFlottant() { if (this.flottant) liberer(this.flottant.copie); this.flottant = null; }
  deplacer(dx, dy) {
    const e = this.enTrait, x = this.actif.x; dx = Math.round(dx) + e.x0; dy = Math.round(dy) + e.y0; if (dx === e.dx && dy === e.dy) return;
    if (!e.avant) e.avant = this.capturer(this.actif);
    e.dx = dx; e.dy = dy; x.clearRect(0, 0, this.l, this.h); x.drawImage(this.flottant.copie, dx, dy); this.salir();
  }
  remplir(px, py, [R, V, B], opacite) {
    this.rafraichir(); const c = this.actif, vue = this.vx.getImageData(0, 0, this.l, this.h).data, r = Moteur.remplir(vue, this.l, this.h, px, py); if (!r) return;
    const z = r.zone, nx = this.trait.nx, tuiles = [], N = Moteur.TUILE;
    for (let y = (z.y / N) | 0; y <= ((z.y + z.h - 1) / N | 0); y++) for (let x = (z.x / N) | 0; x <= ((z.x + z.l - 1) / N | 0); x++) tuiles.push(y * nx + x);
    const avant = this.capturer(c, tuiles), propre = c.x.getImageData(z.x, z.y, z.l, z.h).data, dessus = this.calques.slice(this.calques.indexOf(c) + 1).some((k) => k.visible);
    const k0 = ((py | 0) * this.l + (px | 0)) * 4, coeur = new ImageData(z.l, z.h), bord = new ImageData(z.l, z.h);
    for (let y = 0, j = 0; y < z.h; y++) for (let x = 0, i = (y + z.y) * this.l + z.x; x < z.l; x++, i++, j += 4) {
      const m = r.masque[i]; if (!m) continue; const d = m === 1 ? coeur.data : bord.data; let a = 255;
      // Trait posé sur un calque plus bas : le liseré s'efface en approchant de son cœur, pour ne pas le recouvrir.
      if (m === 2 && !propre[j + 3] && !dessus) { const k = i * 4; a = 255 * Moteur.borne(1 - (Math.abs(vue[k] - vue[k0]) + Math.abs(vue[k + 1] - vue[k0 + 1]) + Math.abs(vue[k + 2] - vue[k0 + 2])) / 300); }
      d[j] = R; d[j + 1] = V; d[j + 2] = B; d[j + 3] = a;
    }
    const passe = (im, mode) => { this.tx.putImageData(im, z.x, z.y); c.x.globalAlpha = opacite; c.x.globalCompositeOperation = mode; c.x.drawImage(this.toileTrait, z.x, z.y, z.l, z.h, z.x, z.y, z.l, z.h); };
    passe(coeur, c.verrou ? 'source-atop' : 'source-over'); if (!c.verrou) passe(bord, 'destination-over');
    c.x.globalAlpha = 1; c.x.globalCompositeOperation = 'source-over'; this.tx.clearRect(z.x, z.y, z.l, z.h); this.noterPixels(c, avant);
  }
  couleurEn(px, py) {
    px |= 0; py |= 0; if (px < 0 || py < 0 || px >= this.l || py >= this.h) return null;
    this.rafraichir(); return Array.from(this.vx.getImageData(px, py, 1, 1).data.slice(0, 3));
  }

  /* ----- Historique ----- */
  toutesTuiles() { return Array.from({ length: this.trait.nx * Math.ceil(this.h / Moteur.TUILE) }, (_, i) => i); }
  capturer(c, tuiles = this.toutesTuiles()) {
    let z = null; const T = [...tuiles].map((t) => [t, this.trait.rectTuile(t)]); for (const [, r] of T) z = Moteur.union(z, r);
    const d = c.x.getImageData(z.x, z.y, z.l, z.h).data;
    return new Map(T.map(([t, r]) => [t, Moteur.extraire(d, z.x, z.y, z.l, r)]));
  }
  poserTuiles(c, tuiles) {
    for (const [t, d] of tuiles) {
      const r = this.trait.rectTuile(t);
      if (d) c.x.putImageData(new ImageData(d, r.l, r.h), r.x, r.y); else c.x.clearRect(r.x, r.y, r.l, r.h);
      this.salir(r);
    }
    c.version++; this.version++;
  }
  static poids(tuiles) { let n = 0; for (const d of tuiles.values()) if (d) n += d.length; return n; }
  noterPixels(c, avant) {
    c.version++; const id = c.id; let t = avant;
    const echanger = () => { const k = this.calque(id), apres = this.capturer(k, t.keys()); this.poserTuiles(k, t); t = apres; this.actif = k; };
    this.noter({ annuler: echanger, refaire: echanger, poids: () => Dessin.poids(t) });
  }
  noter(e) {
    this.passe.push(e); this.futur = []; this.version++; this.salir();
    let n = 0; for (let i = this.passe.length - 1; i >= 0; i--) { n += this.passe[i].poids ? this.passe[i].poids() : 0; if (n > MEMOIRE_HISTORIQUE && i < this.passe.length - 1) { this.passe.splice(0, i + 1); break; } }
    if (this.change) this.change();
  }
  annuler() { return this.pas(this.passe, this.futur, 'annuler'); }
  refaire() { return this.pas(this.futur, this.passe, 'refaire'); }
  pas(de, vers, action) {
    if (this.enTrait || !de.length) return false;
    const e = de.pop(); e[action](); vers.push(e); this.version++; this.salir(); if (this.change) this.change(); return true;
  }

  /* ----- Calques ----- */
  // Retire ou remet un calque. Pendant qu'il est retiré, seules ses tuiles non vides restent en mémoire.
  bascule(calque) {
    const id = calque.id; let fiche = null, garde = null, place = 0;
    return {
      // Toujours retrouvé par son identifiant : l'objet est recréé à chaque aller-retour dans l'historique.
      retirer: () => { const c = this.calque(id); fiche = c; place = this.calques.indexOf(c); garde = this.capturer(c); this.calques.splice(place, 1); liberer(c.c); if (this.actif === c) this.actif = this.calques[Math.max(0, place - 1)]; },
      remettre: () => { const n = this.creerCalque(fiche); this.poserTuiles(n, garde); garde = null; this.calques.splice(place, 0, n); this.actif = n; },
      poids: () => (garde ? Dessin.poids(garde) : 0)
    };
  }
  ajouterCalque(nom, dessiner, reglages = {}) {
    if (this.calques.length >= MAX_CALQUES) return null;
    let n = 1; while (!nom && this.calques.some((c) => c.nom === 'Calque ' + n)) n++;
    const c = this.creerCalque({ ...reglages, nom: nom || 'Calque ' + n }); if (dessiner) dessiner(c.x);
    c.version++; this.calques.splice(this.calques.indexOf(this.actif) + 1, 0, c); this.actif = c;
    const b = this.bascule(c); this.noter({ annuler: b.retirer, refaire: b.remettre, poids: b.poids });
    return c;
  }
  dupliquerCalque() {
    const a = this.actif;
    return this.ajouterCalque((a.nom + ' copie').slice(0, 40), (x) => x.drawImage(a.c, 0, 0), { opacite: a.opacite, melange: a.melange });
  }
  supprimerCalque() {
    if (this.calques.length < 2) return;
    const b = this.bascule(this.actif); b.retirer(); this.noter({ annuler: b.remettre, refaire: b.retirer, poids: b.poids });
  }
  fusionner() {
    const i = this.calques.indexOf(this.actif); if (i < 1) return;
    const h = this.actif, bas = this.calques[i - 1], avant = this.capturer(bas), b = this.bascule(h);
    const reglages = [bas.opacite, bas.visible];
    // L'opacité du calque du bas est intégrée aux pixels, pour que l'image ne change pas.
    const m = this.mx; m.globalAlpha = bas.opacite; m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, this.l, this.h); m.drawImage(bas.c, 0, 0);
    { m.globalAlpha = h.opacite; m.globalCompositeOperation = h.melange; m.drawImage(h.c, 0, 0); }
    m.globalAlpha = 1; m.globalCompositeOperation = 'source-over';
    bas.x.clearRect(0, 0, this.l, this.h); bas.x.drawImage(this.temp, 0, 0); bas.version++; bas.opacite = 1; bas.visible = true;
    b.retirer(); this.actif = bas; let t = avant;
    this.noter({
      annuler: () => { const k = this.calque(bas.id), a = this.capturer(k); this.poserTuiles(k, t); t = a; [k.opacite, k.visible] = reglages; b.remettre(); },
      refaire: () => { const k = this.calque(bas.id); b.retirer(); const a = this.capturer(k); this.poserTuiles(k, t); t = a; k.opacite = 1; k.visible = true; this.actif = k; },
      poids: () => Dessin.poids(t) + b.poids()
    });
  }
  viderCalque() { const c = this.actif, a = this.capturer(c); c.x.clearRect(0, 0, this.l, this.h); this.noterPixels(c, a); }
  monter(sens) {
    const i = this.calques.indexOf(this.actif), j = i + sens; if (j < 0 || j >= this.calques.length) return;
    const f = () => { [this.calques[i], this.calques[j]] = [this.calques[j], this.calques[i]]; }; f(); this.noter({ annuler: f, refaire: f });
  }
  // Change un réglage (visible, opacite, melange, verrou, nom). « avant » : valeur au début d'un glissement.
  regler(c, cle, valeur, avant = c[cle]) {
    const id = c.id; c[cle] = valeur; if (avant === valeur) return;
    this.noter({ annuler: () => { this.calque(id)[cle] = avant; }, refaire: () => { this.calque(id)[cle] = valeur; } });
  }
  changerPapier(p) { const a = this.papier; if (a === p) return; this.papier = p; this.noter({ annuler: () => { this.papier = a; }, refaire: () => { this.papier = p; } }); }

  /* ----- Enregistrement et export ----- */
  get aEnregistrer() { return this.version !== this.enregistree; }
  enregistrer() { const p = this.file.then(() => this.ecrire()); this.file = p.catch(() => {}); return p; }
  async ecrire() {
    if (this.ferme || !this.aEnregistrer) return;
    if (this.enTrait) return; // un nouvel enregistrement suivra la fin du trait
    if (this.perdu) throw new Error('perdu');
    this.rafraichir();
    // Toutes les images sont demandées d'un coup : elles montrent bien le même instant.
    const version = this.version, neufs = this.calques.filter((c) => c.version !== c.enregistree || !c.ecrit), versions = neufs.map((c) => c.version);
    const petit = this.reduire(this.vue, 560);
    const fiche = { id: this.id, nom: this.nom, largeur: this.l, hauteur: this.h, papier: this.papier, cree: this.cree, modifie: Date.now(), actif: this.actif.id,
      calques: this.calques.map(({ id, nom, visible, opacite, melange, verrou }) => ({ id, nom, visible, opacite, melange, verrou })) };
    const tampon = (b) => b.arrayBuffer();
    const [vignette, ...images] = await Promise.all([enBlob(petit, 'image/jpeg', .88).then(tampon), ...neufs.map((c) => enBlob(c.c, 'image/png').then(tampon))]);
    liberer(petit); if (this.ferme || this.perdu) throw new Error('perdu'); // ne jamais remplacer un bon dessin par des calques vidés
    fiche.vignette = vignette; await Stockage.ecrire(fiche, new Map(neufs.map((c, i) => [c.id, images[i]])));
    neufs.forEach((c, i) => { c.enregistree = versions[i]; c.ecrit = true; }); this.enregistree = version; this.modifie = fiche.modifie;
  }
  reduire(src, cote) {
    const k = Math.min(1, cote / Math.max(this.l, this.h)), t = nouvelleToile(Math.max(1, Math.round(this.l * k)), Math.max(1, Math.round(this.h * k))), x = t.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, t.width, t.height); return t;
  }
  async image(transparent) {
    this.rafraichir(); const t = nouvelleToile(this.l, this.h); this.composer(t.getContext('2d'), this.tout(), transparent ? null : this.papier);
    try { return await enBlob(t, 'image/png'); } finally { liberer(t); }
  }
}
