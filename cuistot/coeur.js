// Règles du Cuistot, sans affichage : utilisables par le jeu et par les tests.
// Un plat commandé est un nombre : 0 à 7 = burger (bits : 1 fromage, 2 salade, 4 tomate), 8 = frites, 9 = boisson.
(function () {
  'use strict';
  const FRITES = 8, BOISSON = 9, GARNITURES = ['fromage', 'salade', 'tomate'];
  const PRIX = (x) => x === FRITES ? 6 : x === BOISSON ? 4 : 10 + 3 * ((x & 1) + (x >> 1 & 1) + (x >> 2 & 1));

  // Améliorations achetées entre les niveaux : 0, 1 ou 2 par ligne.
  const AMELIO = [
    { id: 'grill', nom: 'Grill plus chaud', texte: 'Les steaks cuisent plus vite.', prix: [120, 350] },
    { id: 'plaques', nom: 'Grill plus grand', texte: 'Une place de plus pour les steaks.', prix: [150, 400] },
    { id: 'friteuse', nom: 'Friteuse rapide', texte: 'Les frites sont prêtes plus vite.', prix: [100, 300] },
    { id: 'assiettes', nom: 'Plus d’assiettes', texte: 'Une assiette de plus pour monter les burgers.', prix: [200, 500] },
    { id: 'deco', nom: 'Belle déco', texte: 'Les clients attendent plus longtemps.', prix: [150, 450] }
  ];
  function reglages(up = {}) {
    const u = (k) => Math.max(0, Math.min(2, up[k] | 0));
    return {
      cuire: [5, 4, 3.2][u('grill')], marge: 7, places: 2 + u('plaques'),
      frites: [6, 4.5, 3.5][u('friteuse')], portions: 3, verre: 2.5, verres: 2,
      assiettes: [2, 3, 4][u('assiettes')], patience: [1, 1.15, 1.3][u('deco')]
    };
  }

  function hasard(g) {
    return () => { g = g + 0x6D2B79F5 | 0; let t = Math.imul(g ^ g >>> 15, 1 | g); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // Ce que les clients d'un niveau peuvent commander.
  const debloque = (n) => ({ boisson: n >= 2, frites: n >= 3, fromage: n >= 5, salade: n >= 8, tomate: n >= 12, double: n >= 15 });
  const NB_NIVEAUX = 40;

  function clients(n) {
    const r = hasard(n * 9973 + 5), D = debloque(n), liste = [];
    const nb = Math.min(24, 6 + Math.round(n * .55)), pas = Math.max(3, 6.5 - n * .14), pat = Math.max(21, 33 - n * .35);
    let t = 1;
    const garni = [D.fromage && 1, D.salade && 2, D.tomate && 4].filter(Boolean);
    for (let i = 0; i < nb; i++) {
      const burger = () => garni.reduce((m, b) => m | (r() < .5 ? b : 0), 0);
      const cmd = [burger()];
      if (D.double && r() < .3) cmd.push(burger());
      if (D.frites && r() < .5) cmd.push(FRITES);
      if (D.boisson && r() < .5) cmd.push(BOISSON);
      if (n >= 6 && r() < .12) cmd.splice(0, cmd.length > 1 ? 1 : 0);   // parfois juste des frites ou une boisson
      liste.push({ a: t, cmd, pat: pat + 4 * cmd.length });
      t += pas * (.6 + r() * .8);
    }
    return liste;
  }

  // Objectifs d'argent (1, 2 et 3 étoiles) par niveau : calculés en faisant jouer des robots (voir OBJ_CALCUL).
  const OBJ = [
    [80,100,105], [95,115,120], [130,160,175], [135,165,185], [140,170,210], [140,175,190], [145,185,195], [155,190,220], 
    [150,190,260], [170,210,260], [150,190,270], [160,200,315], [150,190,260], [165,205,320], [130,165,245], [155,195,350], 
    [180,225,305], [165,210,315], [165,210,305], [180,240,370], [140,170,350], [140,180,405], [185,225,350], [185,230,360], 
    [185,230,370], [180,230,375], [145,185,375], [170,210,350], [170,215,380], [170,205,405], [145,185,365], [180,220,410], 
    [190,250,470], [130,160,360], [190,230,385], [150,175,395], [195,235,390], [185,220,445], [180,225,390], [145,180,370]
  ];
  const objectifs = (n) => OBJ[n - 1] || OBJ[OBJ.length - 1] || [1, 2, 3];

  function creer(n, up) {
    const R = reglages(up), file = clients(n);
    return { n, R, t: 0, file, total: file.length, sieges: [null, null, null, null], grill: Array(R.places).fill(null),
      plats: Array(R.assiettes).fill(null), frit: { c: null, n: 0 }, verres: Array(R.verres).fill(null),
      argent: 0, servis: 0, partis: 0, num: 0, etat: 'joue', ev: [] };
  }

  const plat = (p, i) => p.plats[i] || { s: false, m: 0 };
  // Client le plus pressé qui attend ce plat.
  function pourQui(p, x) {
    let b = -1, s = Infinity;
    p.sieges.forEach((c, i) => { if (c && c.reste.includes(x) && c.pat < s) { s = c.pat; b = i; } });
    return b;
  }
  function servir(p, i, x, de) {
    const c = p.sieges[i]; c.reste.splice(c.reste.indexOf(x), 1); p.ev.push({ type: 'sert', place: i, x, de });
    if (!c.reste.length) {
      const base = c.cmd.reduce((a, y) => a + PRIX(y), 0), pourboire = Math.round(base * .6 * Math.max(0, c.pat / c.max));
      p.argent += base + pourboire; p.servis++; p.sieges[i] = null;
      p.ev.push({ type: 'paye', place: i, base, pourboire });
    }
  }

  /* ---------- Gestes du joueur ---------- */
  function steak(p) {
    if (p.etat !== 'joue') return false;
    const i = p.grill.indexOf(null); if (i < 0) return false;
    p.grill[i] = { c: 0 }; p.ev.push({ type: 'steak', case: i }); return true;
  }
  function grillTap(p, i) {
    const g = p.grill[i]; if (p.etat !== 'joue' || !g) return false;
    if (g.c >= p.R.cuire + p.R.marge) { p.grill[i] = null; p.ev.push({ type: 'jette', de: 'grill', case: i }); return true; }
    if (g.c < p.R.cuire) return false;
    const a = p.plats.findIndex((x) => !x || !x.s); if (a < 0) return false;
    p.plats[a] = { ...plat(p, a), s: true }; p.grill[i] = null; p.ev.push({ type: 'pose', de: i, plat: a, quoi: 'steak' }); return true;
  }
  function garnir(p, k) {
    if (p.etat !== 'joue') return false;
    const b = 1 << k, a = p.plats.findIndex((x) => !(plat({ plats: [x] }, 0).m & b)); if (a < 0) return false;
    const x = plat(p, a); p.plats[a] = { s: x.s, m: x.m | b }; p.ev.push({ type: 'pose', plat: a, quoi: GARNITURES[k] }); return true;
  }
  function assiette(p, a) {
    const x = p.plats[a]; if (p.etat !== 'joue' || !x || !x.s) return false;
    const i = pourQui(p, x.m); if (i < 0) return false;
    p.plats[a] = null; servir(p, i, x.m, 'plat' + a); return true;
  }
  function jeter(p, a) { if (p.etat !== 'joue' || !p.plats[a]) return false; p.plats[a] = null; p.ev.push({ type: 'jette', de: 'plat', case: a }); return true; }
  function friteuse(p) {
    const f = p.frit; if (p.etat !== 'joue') return false;
    if (f.n > 0) { const i = pourQui(p, FRITES); if (i < 0) return false; f.n--; servir(p, i, FRITES, 'frites'); return true; }
    if (f.c !== null) return false;
    f.c = 0; p.ev.push({ type: 'frites' }); return true;
  }
  function verre(p, v) {
    const g = p.verres[v]; if (p.etat !== 'joue' || v < 0 || v >= p.verres.length) return false;
    if (!g) { p.verres[v] = { c: 0 }; p.ev.push({ type: 'verse', case: v }); return true; }
    if (g.c < p.R.verre) return false;
    const i = pourQui(p, BOISSON); if (i < 0) return false;
    p.verres[v] = null; servir(p, i, BOISSON, 'verre' + v); return true;
  }

  /* ---------- Le temps passe ---------- */
  function avancer(p, dt) {
    if (p.etat !== 'joue') return;
    p.t += dt;
    for (const g of p.grill) if (g) { const avant = g.c; g.c += dt; if (avant < p.R.cuire && g.c >= p.R.cuire) p.ev.push({ type: 'cuit' }); if (avant < p.R.cuire + p.R.marge && g.c >= p.R.cuire + p.R.marge) p.ev.push({ type: 'brule' }); }
    const f = p.frit; if (f.c !== null) { f.c += dt; if (f.c >= p.R.frites) { f.c = null; f.n = p.R.portions; p.ev.push({ type: 'frites-pretes' }); } }
    for (const v of p.verres) if (v && v.c < p.R.verre) v.c += dt;
    p.sieges.forEach((c, i) => {
      if (c) { c.pat -= dt; if (c.pat <= 0) { p.sieges[i] = null; p.partis++; p.ev.push({ type: 'part', place: i }); } }
    });
    p.sieges.forEach((c, i) => {
      if (!c && p.file.length && p.file[0].a <= p.t) {
        const x = p.file.shift(), pat = x.pat * p.R.patience;
        p.sieges[i] = { cmd: x.cmd.slice(), reste: x.cmd.slice(), pat, max: pat, id: ++p.num }; p.ev.push({ type: 'arrive', place: i });
      }
    });
    if (!p.file.length && p.sieges.every((c) => !c)) {
      const o = objectifs(p.n); p.etoiles = o.filter((x) => p.argent >= x).length;
      p.etat = 'fini'; p.ev.push({ type: 'fin' });
    }
  }

  /* ---------- Robot cuisinier : sert à régler les objectifs et à tester ---------- */
  // Un geste utile (ou rien). Les assiettes visent les burgers commandés, des plus pressés aux moins pressés.
  function geste(p) {
    const attente = [];
    p.sieges.map((c, i) => c && { c, i }).filter(Boolean).sort((a, b) => a.c.pat - b.c.pat).forEach(({ c }) => c.reste.forEach((x) => attente.push(x)));
    const burgers = attente.filter((x) => x < 8);
    // Assiettes : à chaque assiette, un burger visé compatible avec ce qu'elle contient.
    const libres = burgers.slice(), cible = p.plats.map((x) => {
      const m = x ? x.m : 0, k = libres.findIndex((b) => (b & m) === m); if (k < 0) return -1; return libres.splice(k, 1)[0];
    });
    for (let i = 0; i < p.grill.length; i++) if (p.grill[i] && p.grill[i].c >= p.R.cuire + p.R.marge) return ['grillTap', i];
    for (let a = 0; a < p.plats.length; a++) { const x = p.plats[a]; if (x && x.s && pourQui(p, x.m) >= 0) return ['assiette', a]; }
    for (let a = 0; a < p.plats.length; a++) if (p.plats[a] && cible[a] < 0) return ['jeter', a];
    if (p.frit.n > 0 && pourQui(p, FRITES) >= 0) return ['friteuse', 0];
    for (let v = 0; v < p.verres.length; v++) if (p.verres[v] && p.verres[v].c >= p.R.verre && pourQui(p, BOISSON) >= 0) return ['verre', v];
    for (let i = 0; i < p.grill.length; i++) { const g = p.grill[i]; if (g && g.c >= p.R.cuire) { const a = p.plats.findIndex((x) => !x || !x.s); if (a >= 0 && cible[a] >= 0) return ['grillTap', i]; } }
    for (let k = 0; k < 3; k++) {
      const a = p.plats.findIndex((x) => !((x ? x.m : 0) & 1 << k));
      if (a >= 0 && cible[a] >= 0 && cible[a] & 1 << k) return ['garnir', k];
    }
    const steaks = p.grill.filter(Boolean).length + p.plats.filter((x) => x && x.s).length;
    if (steaks < burgers.length && p.grill.includes(null)) return ['steak', 0];
    const frites = attente.filter((x) => x === FRITES).length;
    if (frites > p.frit.n && p.frit.c === null && p.frit.n === 0) return ['friteuse', 0];
    const verres = p.verres.filter(Boolean).length, v = p.verres.indexOf(null);
    if (attente.filter((x) => x === BOISSON).length > verres && v >= 0) return ['verre', v];
    return null;
  }
  const GESTES = { steak, grillTap, garnir, assiette, jeter, friteuse, verre };
  const faire = (p, [f, i]) => GESTES[f](p, i);
  // Joue un niveau entier. lent = temps moyen entre deux gestes (secondes).
  function robot(n, up, lent, r = Math.random) {
    const p = creer(n, up); let attente = 0;
    while (p.etat === 'joue' && p.t < 900) {
      avancer(p, .1); p.ev.length = 0; attente -= .1;
      if (attente <= 0) { const g = geste(p); if (g) { faire(p, g); attente = lent * (.5 + r()); } }
    }
    return p;
  }

  function copie(p) { return JSON.parse(JSON.stringify({ ...p, ev: [] })); }

  globalThis.Coeur = { FRITES, BOISSON, GARNITURES, PRIX, AMELIO, NB_NIVEAUX, reglages, debloque, clients, objectifs, creer, avancer,
    steak, grillTap, garnir, assiette, jeter, friteuse, verre, pourQui, geste, faire, robot, copie, hasard };
})();
