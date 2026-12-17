// Règles du démineur, sans affichage : création d'une grille, ouverture des cases, et résolution logique.
(function (global) {
  'use strict';

  const NIVEAUX = {
    facile:    { nom: 'Facile',    c: 8,  l: 10, mines: 10 },
    moyen:     { nom: 'Moyen',     c: 10, l: 14, mines: 22 },
    difficile: { nom: 'Difficile', c: 12, l: 18, mines: 40 }
  };

  // Liste des voisines de chaque case, calculée une fois par taille de grille.
  const memo = {};
  function voisines(c, l) {
    return memo[c + 'x' + l] ??= Array.from({ length: c * l }, (_, i) => {
      const x = i % c, y = (i / c) | 0, v = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const a = x + dx, b = y + dy;
        if ((dx || dy) && a >= 0 && a < c && b >= 0 && b < l) v.push(b * c + a);
      }
      return v;
    });
  }

  function chiffres(V, mine) { return V.map((v) => v.reduce((n, j) => n + mine[j], 0)); }

  // Ouvre une case ; si elle vaut 0, ouvre toute la zone vide autour. Renvoie les cases ouvertes.
  function ouvrir(V, nb, ouvert, i, bloque) {
    const faits = [], pile = [i];
    while (pile.length) {
      const k = pile.pop();
      if (ouvert[k] || (bloque && bloque[k])) continue;
      ouvert[k] = 1; faits.push(k);
      if (nb[k] === 0) pile.push(...V[k]);
    }
    return faits;
  }

  // Joue la grille par pure logique. Renvoie true si elle se termine sans jamais deviner.
  function soluble(V, mine, nb, depart) {
    const n = V.length, ouvert = new Uint8Array(n), sure = new Uint8Array(n); // sure = mine certaine
    const total = mine.reduce((a, b) => a + b, 0);
    ouvrir(V, nb, ouvert, depart);
    for (;;) {
      let avance = false;
      const vide = (k) => { if (!ouvert[k]) { ouvrir(V, nb, ouvert, k); avance = true; } };
      const pose = (k) => { if (!sure[k]) { sure[k] = 1; avance = true; } };
      const infos = [];
      for (let i = 0; i < n; i++) {
        if (!ouvert[i] || !nb[i]) continue;
        const cases = V[i].filter((j) => !ouvert[j] && !sure[j]);
        if (!cases.length) continue;
        const reste = nb[i] - V[i].filter((j) => sure[j]).length;
        if (reste === 0) cases.forEach(vide);
        else if (reste === cases.length) cases.forEach(pose);
        else infos.push({ cases, reste });
      }
      if (avance) continue;
      // Un groupe contenu dans un autre renseigne sur la différence entre les deux.
      for (const a of infos) {
        for (const b of infos) {
          if (a === b || a.cases.length >= b.cases.length || !a.cases.every((k) => b.cases.includes(k))) continue;
          const diff = b.cases.filter((k) => !a.cases.includes(k)), r = b.reste - a.reste;
          if (r === 0) diff.forEach(vide); else if (r === diff.length) diff.forEach(pose);
        }
        if (avance) break;
      }
      if (avance) continue;
      let caches = 0, posees = 0;
      for (let i = 0; i < n; i++) { if (sure[i]) posees++; else if (!ouvert[i]) caches++; }
      // Fini s'il ne reste que des cases sans danger, ou que des mines.
      return !caches || posees === total || total - posees === caches;
    }
  }

  // Grille dont la première case touchée est vide, et que l'on peut finir sans hasard.
  // Au bout de la durée maximale, on rend la dernière grille tirée (sansHasard = false).
  function creer(c, l, mines, depart, alea = Math.random, maxMs = 1500) {
    const V = voisines(c, l), exclues = new Set([depart, ...V[depart]]);
    const libres = V.map((_, i) => i).filter((i) => !exclues.has(i));
    const fin = Date.now() + maxMs;
    for (let essais = 1; ; essais++) {
      const mine = new Array(c * l).fill(0);
      for (let k = 0; k < mines; k++) {
        const j = k + Math.floor(alea() * (libres.length - k));
        [libres[k], libres[j]] = [libres[j], libres[k]];
        mine[libres[k]] = 1;
      }
      const nb = chiffres(V, mine), ok = soluble(V, mine, nb, depart);
      if (ok || Date.now() > fin) return { mine, nb, sansHasard: ok, essais };
    }
  }

  global.Coeur = { NIVEAUX, voisines, chiffres, ouvrir, soluble, creer };
})(globalThis);
