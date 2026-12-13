// Klaxon : logique pure (génération des niveaux, règles, simulation).
// Aucun accès au DOM : ce fichier sert aussi aux tests automatiques sous Node.
(function (root) {
  'use strict';

  // Générateur pseudo-aléatoire déterministe : un même niveau donne toujours le même parking.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));

  const CAP = { 2: 4, 3: 6, 4: 10 };
  const NB_COULEURS = 8;
  const PLACES = 5;
  const PLACES_MAX = 7;

  function params(n) {
    const dur = n >= 10 && n % 5 === 0;
    const t = Math.min(1, (n - 1) / 24);
    let cols, rows;
    if (n <= 1) { cols = 5; rows = 5; }
    else if (n <= 2) { cols = 5; rows = 6; }
    else if (n <= 4) { cols = 6; rows = 7; }
    else if (n <= 8) { cols = 7; rows = 8; }
    else { cols = 7; rows = 9; }
    return {
      n, dur, cols, rows,
      couleurs: n <= 1 ? 2 : n <= 3 ? 3 : n <= 5 ? 4 : n <= 9 ? 5 : n <= 15 ? 6 : n <= 24 ? 7 : 8,
      parallele: n <= 1 ? 1 : n <= 3 ? 2 : n <= 7 ? 3 : dur ? 5 : 4,
      pGarer: Math.min(0.85, 0.3 + 0.35 * t + (dur ? 0.2 : 0)),
      rafale: 3 + Math.round(3 * t),
      remplissage: n <= 1 ? 0.5 : Math.min(0.86, 0.64 + 0.2 * t + (dur ? 0.04 : 0)),
      tailles: n <= 2 ? [[2, 0.75], [3, 0.25]] : n <= 6 ? [[2, 0.55], [3, 0.45]] : [[2, 0.45], [3, 0.37], [4, 0.18]],
      blocage: 0.4 + 2.6 * t + (dur ? 1.5 : 0),
      mysteres: n >= 12 ? Math.min(6, 1 + Math.floor((n - 12) / 4)) : 0,
      places: PLACES,
    };
  }

  const horizontal = (v) => v.dir === 'left' || v.dir === 'right';
  function cases(v) {
    const out = [];
    for (let i = 0; i < v.len; i++) out.push(horizontal(v) ? [v.x + i, v.y] : [v.x, v.y + i]);
    return out;
  }
  // Cases devant le véhicule, de son pare-chocs jusqu'au bord du parking.
  function chemin(v, C, R) {
    const out = [];
    if (v.dir === 'up') for (let y = v.y - 1; y >= 0; y--) out.push([v.x, y]);
    else if (v.dir === 'down') for (let y = v.y + v.len; y < R; y++) out.push([v.x, y]);
    else if (v.dir === 'left') for (let x = v.x - 1; x >= 0; x--) out.push([x, v.y]);
    else for (let x = v.x + v.len; x < C; x++) out.push([x, v.y]);
    return out;
  }
  function choisirTaille(p, r) {
    let k = r();
    for (const [len, w] of p.tailles) { if (k < w) return len; k -= w; }
    return p.tailles[0][0];
  }

  // Parking construit à l'envers : chaque nouveau véhicule a la voie libre vers le bord
  // parmi ceux déjà posés. L'ordre inverse de pose est donc toujours une sortie possible.
  function genParking(p, r) {
    const C = p.cols, R = p.rows;
    const grille = Array.from({ length: R }, () => Array(C).fill(-1));
    const poses = [];
    const cible = Math.round(C * R * p.remplissage);
    let rempli = 0, essais = 0;
    while (rempli < cible && essais < 900) {
      essais++;
      let best = null, bestScore = -Infinity;
      for (let k = 0; k < 40; k++) {
        const len = choisirTaille(p, r);
        const h = r() < 0.5;
        const dir = h ? (r() < 0.5 ? 'left' : 'right') : (r() < 0.5 ? 'up' : 'down');
        const maxX = h ? C - len : C - 1, maxY = h ? R - 1 : R - len;
        if (maxX < 0 || maxY < 0) continue;
        const v = { x: ri(r, 0, maxX), y: ri(r, 0, maxY), len, dir };
        const cs = cases(v);
        if (cs.some(([x, y]) => grille[y][x] >= 0)) continue;
        if (chemin(v, C, R).some(([x, y]) => grille[y][x] >= 0)) continue;
        const occupe = new Set(cs.map(([x, y]) => x + y * C));
        let bloque = 0;
        for (const o of poses) if (o.chemin.some(([x, y]) => occupe.has(x + y * C))) bloque++;
        const score = bloque * p.blocage + r() * 1.5;
        if (score > bestScore) { bestScore = score; best = v; }
      }
      if (!best) continue;
      best.id = poses.length;
      best.chemin = chemin(best, C, R);
      for (const [x, y] of cases(best)) grille[y][x] = best.id;
      poses.push(best);
      rempli += best.len;
    }
    return poses;
  }

  function colorier(veh, p, r) {
    const ordre = veh.slice();
    for (let i = ordre.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ordre[i], ordre[j]] = [ordre[j], ordre[i]]; }
    const k = Math.min(p.couleurs, ordre.length);
    ordre.forEach((v, i) => { v.couleur = i < k ? i : Math.floor(r() * k); });
  }

  // File de passagers construite en jouant une solution : on gare les véhicules dans l'ordre
  // de sortie (jamais plus de « parallele » à la fois) et on fait monter leurs passagers.
  // Même règle que le jeu : un passager monte dans le premier véhicule garé de sa couleur.
  function genFile(veh, p, r) {
    const ordre = veh.slice().reverse();
    const gares = [];
    const file = [];
    let i = 0;
    const M = Math.min(p.parallele, p.places);
    while (i < ordre.length || gares.length) {
      const peutGarer = i < ordre.length && gares.length < M;
      if (peutGarer && (gares.length === 0 || r() < p.pGarer)) {
        gares.push({ v: ordre[i], reste: ordre[i].cap }); i++;
        continue;
      }
      const choisi = gares[Math.floor(r() * gares.length)];
      const coul = choisi.v.couleur;
      const n = 1 + Math.floor(r() * p.rafale);
      for (let b = 0; b < n; b++) {
        const cible = gares.find((g) => g.v.couleur === coul && g.reste > 0);
        if (!cible) break;
        cible.reste--; file.push(coul);
        if (cible.reste === 0) gares.splice(gares.indexOf(cible), 1);
      }
    }
    return file;
  }

  function candidat(p, r) {
    let veh = null;
    for (let e = 0; e < 5; e++) {
      const v = genParking(p, r);
      const f = v.reduce((s, x) => s + x.len, 0);
      if (!veh || f > veh.reduce((s, x) => s + x.len, 0)) veh = v;
      if (f >= p.cols * p.rows * p.remplissage * 0.94) break;
    }
    veh.forEach((v, i) => { v.id = i; v.cap = CAP[v.len]; v.chemin = chemin(v, p.cols, p.rows); });
    colorier(veh, p, r);
    const file = genFile(veh, p, r);
    // Véhicules mystère : couleur cachée tant qu'ils ne peuvent pas sortir.
    const grille = Array.from({ length: p.rows }, () => Array(p.cols).fill(-1));
    for (const v of veh) for (const [x, y] of cases(v)) grille[y][x] = v.id;
    const bloques = veh.filter((v) => v.chemin.some(([x, y]) => grille[y][x] >= 0));
    for (let k = 0; k < p.mysteres && bloques.length; k++) {
      const j = Math.floor(r() * bloques.length);
      bloques[j].mystere = true; bloques.splice(j, 1);
    }
    return {
      params: p,
      vehicules: veh.map((v) => ({ id: v.id, x: v.x, y: v.y, len: v.len, dir: v.dir, couleur: v.couleur, cap: v.cap, mystere: !!v.mystere })),
      file,
      ordreSortie: veh.map((v) => v.id).reverse(),
    };
  }

  // Taux de réussite visé (moyenne d'un joueur pressé et d'un joueur réfléchi).
  function cible(p) {
    const n = p.n;
    if (p.dur) return 0.3;
    if (n <= 3) return 1;
    if (n <= 6) return 0.85;
    if (n <= 10) return 0.72;
    if (n <= 20) return 0.6;
    return 0.5;
  }
  function evaluer(niv, seed, N) {
    const r = rng(seed);
    let a = 0, b = 0;
    for (let k = 0; k < N; k++) {
      if (simuler(niv, strategies.naif, r).gagne) a++;
      if (simuler(niv, strategies.humain, r).gagne) b++;
    }
    return { naif: a / N, humain: b / N, w: (a + b) / (2 * N) };
  }
  const cache = new Map();
  function niveau(n) {
    if (cache.has(n)) return cache.get(n);
    const p = params(n);
    const vise = cible(p);
    let best = null, bestEcart = Infinity;
    for (let c = 0; c < 12; c++) {
      const r = rng((Math.imul(n, 2654435761) ^ 0x5bd1e995) + c * 7919);
      const niv = candidat(p, r);
      const ev = evaluer(niv, 99 + n * 31 + c, 40);
      // on veut aussi qu'un joueur réfléchi gagne souvent (sauf niveaux difficiles)
      const ecart = Math.abs(ev.w - vise) + (ev.humain < (p.dur ? 0.15 : 0.45) ? 0.5 : 0) + (vise === 1 && ev.w < 1 ? 1 : 0);
      if (ecart < bestEcart) { bestEcart = ecart; best = niv; best.eval = ev; }
      if (ecart < 0.06) break;
    }
    cache.set(n, best);
    return best;
  }

  // ---------------------------------------------------------------
  //  Simulation sans animation (tests et réglage de la difficulté)
  // ---------------------------------------------------------------
  function simuler(niv, strategie, r, places) {
    const p = niv.params, C = p.cols, R = p.rows, S = places || p.places;
    const veh = niv.vehicules.map((v) => ({ ...v }));
    const grille = Array.from({ length: R }, () => Array(C).fill(-1));
    for (const v of veh) for (const [x, y] of cases(v)) grille[y][x] = v.id;
    const dansParking = new Set(veh.map((v) => v.id));
    const file = niv.file; let q = 0;
    const gares = [];
    let coups = 0;
    const libre = (v) => chemin(v, C, R).every(([x, y]) => grille[y][x] < 0);
    for (;;) {
      while (q < file.length) {
        const c = file[q];
        const g = gares.find((x) => x.v.couleur === c && x.reste > 0);
        if (!g) break;
        g.reste--; q++;
        if (g.reste === 0) gares.splice(gares.indexOf(g), 1);
      }
      if (q >= file.length) return { gagne: true, coups };
      if (gares.length >= S) return { gagne: false, coups, embarques: q };
      const libres = veh.filter((v) => dansParking.has(v.id) && libre(v));
      if (!libres.length) return { gagne: false, coups, coince: true };
      const v = strategie(libres, { file, q, veh, dansParking, grille, gares, C, R, r, niv, coups });
      dansParking.delete(v.id);
      for (const [x, y] of cases(v)) grille[y][x] = -1;
      gares.push({ v, reste: v.cap });
      coups++;
    }
  }
  const strategies = {
    plan(libres, s) { const id = s.niv.ordreSortie[s.coups]; return libres.find((v) => v.id === id) || null; },
    naif(libres, s) {
      const c = s.file[s.q];
      const ok = libres.filter((v) => v.couleur === c);
      const l = ok.length ? ok : libres;
      return l[Math.floor(s.r() * l.length)];
    },
    // Joueur réfléchi qui se trompe parfois : sert à estimer la difficulté.
    humain(libres, s) {
      if (s.r() < 0.12) return libres[Math.floor(s.r() * libres.length)];
      const melange = libres.slice();
      for (let i = melange.length - 1; i > 0; i--) { const j = Math.floor(s.r() * (i + 1)); [melange[i], melange[j]] = [melange[j], melange[i]]; }
      return strategies.malin(melange, s);
    },
    malin(libres, s) {
      const c = s.file[s.q];
      const ok = libres.filter((v) => v.couleur === c);
      if (ok.length) return ok.slice().sort((a, b) => b.cap - a.cap)[0];
      // creuser vers un véhicule de la bonne couleur
      const parId = new Map(s.veh.map((v) => [v.id, v]));
      const voulus = s.veh.filter((v) => s.dansParking.has(v.id) && v.couleur === c);
      const aCreuser = new Set();
      const pile = voulus.slice();
      while (pile.length) {
        const v = pile.pop();
        for (const [x, y] of chemin(v, s.C, s.R)) {
          const id = s.grille[y][x];
          if (id >= 0 && !aCreuser.has(id)) { aCreuser.add(id); pile.push(parId.get(id)); }
        }
      }
      let cand = libres.filter((v) => aCreuser.has(v.id));
      if (!cand.length) cand = libres;
      const prochain = (coul) => { const i = s.file.indexOf(coul, s.q); return i < 0 ? 1e9 : i; };
      return cand.slice().sort((a, b) => prochain(a.couleur) - prochain(b.couleur))[0];
    },
  };

  const api = { rng, params, niveau, cases, chemin, simuler, strategies, CAP, NB_COULEURS, PLACES, PLACES_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KlaxonCoeur = api;
})(typeof window !== 'undefined' ? window : globalThis);
