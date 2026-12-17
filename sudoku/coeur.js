// Règles du sudoku, sans affichage : création d'une grille et résolution logique.
// Une grille n'est gardée que si la logique seule la termine : elle a donc une seule solution.
(function (global) {
  'use strict';

  // force 1 : il suffit de trouver où va un chiffre. force 2 : il faut aussi éliminer des possibilités (paires, alignements).
  const NIVEAUX = {
    facile:    { nom: 'Facile',    indices: 42, force: 1 },
    moyen:     { nom: 'Moyen',     indices: 32, force: 1 },
    difficile: { nom: 'Difficile', indices: 26, force: 2 }
  };

  const TOUT = 511;
  const lig = (i) => (i / 9) | 0, col = (i) => i % 9, bloc = (i) => ((i / 27) | 0) * 3 + ((i % 9 / 3) | 0);
  const CASES = Array.from({ length: 81 }, (_, i) => i);
  const UNITES = [lig, col, bloc].flatMap((f) => CASES.slice(0, 9).map((u) => CASES.filter((i) => f(i) === u)));
  const PAIRS = CASES.map((i) => CASES.filter((j) => j !== i && (lig(i) === lig(j) || col(i) === col(j) || bloc(i) === bloc(j))));
  const compte = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };
  const chiffre = (m) => 32 - Math.clz32(m); // bit seul -> chiffre de 1 à 9

  // Résout par logique. Renvoie { fini, g, dur } ; dur = il a fallu une technique de force 2.
  function resoudre(depart, force) {
    const g = new Array(81).fill(0), p = new Array(81).fill(TOUT);
    let reste = 81, dur = false;
    const mettre = (i, v) => {
      g[i] = v; p[i] = 0; reste--;
      for (const j of PAIRS[i]) p[j] &= ~(1 << (v - 1));
    };
    depart.forEach((v, i) => { if (v) mettre(i, v); });

    const simple = () => {
      for (let i = 0; i < 81; i++) if (!g[i] && compte(p[i]) === 1) { mettre(i, chiffre(p[i])); return true; }
      for (const u of UNITES) for (let b = 1; b < 512; b <<= 1) {
        let ou = -1, n = 0;
        for (const i of u) if (p[i] & b) { ou = i; n++; }
        if (n === 1) { mettre(ou, chiffre(b)); return true; }
      }
      return false;
    };
    const retire = (cases, m) => { let f = false; for (const i of cases) if (p[i] & m) { p[i] &= ~m; f = true; } return f; };
    const avancee = () => {
      let f = false;
      for (const u of UNITES) {
        // Alignement : toutes les places d'un chiffre dans un groupe sont aussi dans un autre groupe.
        for (let b = 1; b < 512; b <<= 1) {
          const ou = u.filter((i) => p[i] & b);
          if (ou.length < 2 || ou.length > 3) continue;
          for (const w of UNITES) if (w !== u && ou.every((i) => w.includes(i))) f = retire(w.filter((i) => !ou.includes(i)), b) || f;
        }
        for (let a = 1; a < 512; a <<= 1) for (let b = a << 1; b < 512; b <<= 1) {
          const m = a | b;
          // Paire visible : deux cases n'ont plus que ces deux chiffres.
          const nues = u.filter((i) => p[i] === m);
          if (nues.length === 2) f = retire(u.filter((i) => !nues.includes(i)), m) || f;
          // Paire cachée : ces deux chiffres n'ont plus que deux cases.
          const ou = u.filter((i) => p[i] & m);
          if (ou.length === 2 && u.some((i) => p[i] & a) && u.some((i) => p[i] & b)) f = retire(ou, TOUT & ~m) || f;
        }
      }
      return f;
    };

    while (reste) {
      if (simple()) continue;
      if (force < 2 || !avancee()) break;
      dur = true;
    }
    return { fini: reste === 0, g, dur };
  }

  function melange(t, alea) {
    for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
    return t;
  }

  // Grille complète au hasard : on remplit toujours la case qui a le moins de possibilités.
  function pleine(alea) {
    const g = new Array(81).fill(0);
    const poser = () => {
      let mi = -1, mm = 0, mn = 10;
      for (let i = 0; i < 81; i++) {
        if (g[i]) continue;
        let m = TOUT;
        for (const j of PAIRS[i]) if (g[j]) m &= ~(1 << (g[j] - 1));
        const n = compte(m);
        if (n < mn) { mi = i; mm = m; mn = n; }
      }
      if (mi < 0) return true;
      for (const v of melange([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((v) => mm & (1 << (v - 1))), alea)) { g[mi] = v; if (poser()) return true; }
      g[mi] = 0;
      return false;
    };
    poser();
    return g;
  }

  function creer(niv, alea = Math.random, maxMs = 2000) {
    const N = NIVEAUX[niv], fin = Date.now() + maxMs;
    let mieux = null;
    for (;;) {
      const solution = pleine(alea), depart = solution.slice();
      let n = 81;
      // On vide les cases deux par deux, en face l'une de l'autre, tant que la logique suffit.
      for (const i of melange(CASES.slice(0, 41), alea)) {
        if (n <= N.indices) break;
        const duo = i === 40 ? [40] : [i, 80 - i];
        duo.forEach((k) => { depart[k] = 0; });
        if (resoudre(depart, N.force).fini) n -= duo.length; else duo.forEach((k) => { depart[k] = solution[k]; });
      }
      const dur = N.force > 1 && resoudre(depart, 2).dur;
      const note = (N.force > 1 && !dur ? 100 : 0) + n;
      if (!mieux || note < mieux.note) mieux = { depart, solution, indices: n, dur, note };
      // Deux indices de plus que visé restent acceptables.
      if (mieux.note <= N.indices + 2 || Date.now() > fin) return mieux;
    }
  }

  global.Coeur = { NIVEAUX, PAIRS, resoudre, pleine, creer };
})(globalThis);
