// Règles du Comptoir, sans affichage : utilisables par le jeu et par les tests.
(function () {
  'use strict';
  const PLATS = [
    { id: 'saumon', nom: 'sushi saumon' }, { id: 'thon', nom: 'sushi thon' }, { id: 'crevette', nom: 'crevette' },
    { id: 'tamago', nom: 'omelette' }, { id: 'onigiri', nom: 'onigiri' }, { id: 'maki', nom: 'maki' },
    { id: 'poulpe', nom: 'poulpe' }, { id: 'oeufs', nom: 'œufs de saumon' }
  ];

  // Hasard reproductible : un niveau donné est toujours le même.
  function hasard(g) {
    return () => { g = g + 0x6D2B79F5 | 0; let t = Math.imul(g ^ g >>> 15, 1 | g); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // Ce qui change d'un niveau à l'autre.
  function regles(n) {
    return {
      cols: n <= 2 ? 4 : 5,
      types: Math.min(8, 3 + Math.floor((n + 1) / 2)),
      total: Math.min(84, 24 + 5 * (n - 1)),
      places: n === 1 ? 3 : 4,
      plateau: n <= 4 ? 7 : 6,
      melange: Math.min(6, 1.2 + n * .3),
      maxCmd: Math.min(8, 4 + Math.floor(n / 3))
    };
  }

  function generer(n, essai) {
    const R = regles(n), r = hasard(n * 7919 + essai * 104729 + 13), au = (k) => Math.floor(r() * k);
    const types = PLATS.map((_, i) => i).sort(() => r() - .5).slice(0, R.types);
    const cmds = []; let reste = R.total, avant = -1;
    while (reste > 0) {
      let k = 2 + au(R.maxCmd - 1); if (reste - k < 2) k = reste;
      let t; do t = types[au(types.length)]; while (t === avant && types.length > 1);
      cmds.push([t, k]); reste -= k; avant = t;
    }
    // Les plats des premières commandes sont plutôt en haut des colonnes, mélangés selon le niveau.
    const morceaux = [];
    cmds.forEach(([t, k], i) => { while (k > 0) { const m = Math.min(k, 1 + au(3)); morceaux.push({ t, m, quand: i + (r() * 2 - 1) * R.melange }); k -= m; } });
    morceaux.sort((a, b) => b.quand - a.quand);
    const cols = Array.from({ length: R.cols }, () => []);
    for (const { t, m } of morceaux) {
      let b = 0, s = Infinity; cols.forEach((c, i) => { const x = c.length + r() * 4; if (x < s) { s = x; b = i; } });
      for (let j = 0; j < m; j++) cols[b].push(t);
    }
    return { n, cols, cmds, R };
  }

  function partie(g) {
    const p = { n: g.n, cols: g.cols.map((c) => c.slice()), file: g.cmds.map((c) => c.slice()), places: Array(g.R.places).fill(null),
      plateau: [], cap: g.R.plateau, servis: 0, total: g.R.total, etat: 'joue', num: 0, ev: [] };
    ranger(p); p.ev.length = 0; return p;
  }

  // Les clients servis s'en vont, les suivants s'assoient et prennent sur le plateau ce qui les attend.
  function ranger(p) {
    let encore = true;
    while (encore) {
      encore = false;
      p.places.forEach((c, i) => {
        if (c && c.reste === 0) { p.ev.push({ type: 'part', place: i }); p.places[i] = null; }
        if (!p.places[i] && p.file.length) { const [t, k] = p.file.shift(); p.places[i] = { t, reste: k, id: ++p.num }; p.ev.push({ type: 'arrive', place: i }); }
      });
      p.places.forEach((c, i) => {
        if (!c || !c.reste) return;
        for (let j = 0; j < p.plateau.length && c.reste; j++) if (p.plateau[j] === c.t) {
          p.plateau.splice(j, 1); c.reste--; p.servis++; p.ev.push({ type: 'sert', de: 'plateau', case: j, place: i, t: c.t }); j--; encore = true;
        }
        if (!c.reste) encore = true;
      });
    }
    if (p.servis === p.total) { p.etat = 'gagne'; p.ev.push({ type: 'gagne' }); }
  }

  // Le groupe de plats identiques en haut d'une colonne.
  const dessus = (col) => { if (!col.length) return 0; const t = col[col.length - 1]; let k = 0; while (k < col.length && col[col.length - 1 - k] === t) k++; return k; };

  function jouer(p, c) {
    const col = p.cols[c];
    if (p.etat !== 'joue' || !col || !col.length) return false;
    const t = col[col.length - 1]; let k = dessus(col);
    for (let i = 0; i < p.places.length && k; i++) {
      const cl = p.places[i]; if (!cl || cl.t !== t || !cl.reste) continue;
      const d = Math.min(cl.reste, k);
      for (let j = 0; j < d; j++) { col.pop(); cl.reste--; p.servis++; k--; p.ev.push({ type: 'sert', de: c, place: i, t }); }
    }
    while (k > 0) {
      col.pop(); k--;
      if (p.plateau.length >= p.cap) { p.etat = 'perdu'; p.ev.push({ type: 'deborde', de: c, t }); return true; }
      p.plateau.push(t); p.ev.push({ type: 'pose', de: c, case: p.plateau.length - 1, t });
    }
    ranger(p);
    return true;
  }

  const copie = (p) => ({ ...p, cols: p.cols.map((c) => c.slice()), file: p.file.map((c) => c.slice()), places: p.places.map((c) => c && { ...c }), plateau: p.plateau.slice(), ev: [] });

  // Joueur automatique soigneux : sert à vérifier que chaque niveau peut être gagné.
  function note(p) { return p.etat === 'gagne' ? 1e6 : p.etat === 'perdu' ? -1e6 : p.servis * 2 - p.plateau.length * 5 - p.plateau.length ** 2; }
  function meilleur(p, prof) {
    let b = -1, s = -Infinity;
    p.cols.forEach((col, c) => {
      if (!col.length) return; const q = copie(p); jouer(q, c);
      let x = note(q); if (prof > 1 && q.etat === 'joue') x = Math.max(x, meilleur(q, prof - 1)[1] - 1);
      if (x > s) { s = x; b = c; }
    });
    return [b, s];
  }
  function resoudre(p, prof = 3) { const q = copie(p); let n = 0; while (q.etat === 'joue' && n++ < 400) jouer(q, meilleur(q, prof)[0]); return q.etat === 'gagne'; }

  // Taux de réussite d'un joueur un peu distrait (un coup sur quatre au hasard), sur 16 parties toujours les mêmes.
  function facilite(p) {
    const r = hasard(p.n * 31 + 7); let g = 0;
    for (let k = 0; k < 16; k++) {
      const q = copie(p); let i = 0;
      while (q.etat === 'joue' && i++ < 400) {
        let c; if (r() < .25) { const ok = q.cols.map((x, j) => x.length ? j : -1).filter((j) => j >= 0); c = ok[Math.floor(r() * ok.length)]; } else c = meilleur(q, 1)[0];
        jouer(q, c);
      }
      g += q.etat === 'gagne';
    }
    return g / 16;
  }
  // Le but : des niveaux toujours gagnables, de plus en plus exigeants (jusqu'à 1 réussite sur 3 environ pour ce joueur distrait).
  const vise = (n) => Math.max(.33, Math.min(1, 1.08 - .045 * n));
  function creer(n) {
    let b = null, s = Infinity;
    for (let e = 0; e < 60; e++) {
      const p = partie(generer(n, e)); if (!resoudre(p)) continue;
      const x = Math.abs(facilite(p) - vise(n)); if (x < s) { s = x; b = p; } if (x <= .07) break;
    }
    return b || partie(generer(n, 0));
  }

  // Sauvegarde d'une partie en cours : on vérifie tout avant de la reprendre.
  function relire(s) {
    try {
      const ent = (x, a, b) => Number.isInteger(x) && x >= a && x <= b, plat = (t) => ent(t, 0, PLATS.length - 1);
      if (!ent(s.n, 1, 1e5) || !Array.isArray(s.cols) || !s.cols.every((c) => Array.isArray(c) && c.every(plat))) return null;
      if (!Array.isArray(s.plateau) || !s.plateau.every(plat) || !ent(s.cap, 1, 9) || s.plateau.length > s.cap) return null;
      if (!Array.isArray(s.file) || !s.file.every((c) => Array.isArray(c) && plat(c[0]) && ent(c[1], 1, 99))) return null;
      if (!Array.isArray(s.places) || !s.places.every((c) => c === null || (plat(c.t) && ent(c.reste, 0, 99) && ent(c.id, 0, 1e6)))) return null;
      if (!ent(s.servis, 0, 999) || !ent(s.total, 1, 999) || s.etat !== 'joue') return null;
      const p = copie(s); p.num = Math.max(0, ...p.places.map((c) => c ? c.id : 0)); return p;
    } catch { return null; }
  }

  globalThis.Coeur = { PLATS, regles, generer, partie, creer, jouer, dessus, copie, meilleur, resoudre, facilite, vise, relire };
})();
