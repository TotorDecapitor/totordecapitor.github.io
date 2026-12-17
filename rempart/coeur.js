// Règles de Rempart, sans affichage : cartes, tours, ennemis, vagues et déroulement d'une partie.
// Toutes les distances sont dans une carte de 400 x 640, quel que soit l'écran.
(function (global) {
  'use strict';

  const L = 400, H = 640;

  // degats, portee, cadence (secondes entre deux tirs) ; prix[0] = construction, ensuite les améliorations.
  const TOURS = {
    mitrailleuse: { nom: 'Mitrailleuse', prix: [70, 60, 110, 190],   degats: [9, 15, 25, 42],  portee: [96, 104, 112, 124], cadence: .55, air: true, info: 'Tir rapide, touche aussi les avions' },
    mortier:      { nom: 'Mortier',      prix: [110, 90, 160, 270],  degats: [22, 37, 62, 104], portee: [88, 94, 102, 112], cadence: 1.5, air: false, rayon: 36, info: 'Explosion de groupe, au sol seulement' },
    fumigene:     { nom: 'Fumigènes',    prix: [90, 70, 120, 200],   degats: [4, 7, 12, 20],    portee: [80, 86, 92, 100],  cadence: 1,   air: true, perce: true, lent: [.35, .42, .5, .58], info: 'La fumée ralentit tous les ennemis autour' },
    antichar:     { nom: 'Antichar',     prix: [130, 110, 190, 320], degats: [34, 58, 97, 162], portee: [108, 116, 124, 136], cadence: 1.3, air: true, perce: true, info: 'Frappe fort et perce les blindages' }
  };
  const REVENTE = .7;

  // armure = part des dégâts arrêtée (sauf tir perçant) ; coute = vies perdues s'il passe.
  const ENNEMIS = {
    fantassin: { nom: 'fantassin',  pluriel: 'fantassins',   pv: 42,   vitesse: 38, armure: 0,  or: 6,   coute: 1,  ecart: .8 },
    moto:      { nom: 'moto',       pluriel: 'motos',        pv: 28,   vitesse: 70, armure: 0,  or: 5,   coute: 1,  ecart: .62 },
    blinde:    { nom: 'blindé',     pluriel: 'blindés',      pv: 105,  vitesse: 30, armure: .5, or: 12,  coute: 1,  ecart: 1.7 },
    avion:     { nom: 'avion',      pluriel: 'avions',       pv: 70,   vitesse: 52, armure: 0,  or: 10,  coute: 1,  ecart: 1.2, vole: true },
    char:      { nom: 'char',       pluriel: 'chars',        pv: 480,  vitesse: 22, armure: .2, or: 35,  coute: 3,  ecart: 3 },
    lourd:     { nom: 'char lourd', pluriel: 'chars lourds', pv: 1500, vitesse: 18, armure: .3, or: 150, coute: 10, ecart: 4 }
  };

  // chemins : points de passage, du bord jusqu'au quartier général. places : où l'on peut construire.
  const CARTES = [
    { nom: 'Le Bocage', theme: 'bocage', or: 240,
      chemins: [[[200, -20], [200, 90], [80, 90], [80, 250], [320, 250], [320, 420], [140, 420], [140, 580]]],
      places: [[140, 142], [250, 60], [32, 170], [140, 200], [205, 200], [265, 302], [200, 302], [368, 335], [265, 368], [192, 475], [90, 475]] },
    { nom: 'Le Désert', theme: 'desert', or: 260,
      chemins: [[[-20, 80], [330, 80], [330, 205], [70, 205], [70, 330], [330, 330], [330, 455], [200, 455], [200, 580]]],
      places: [[125, 142], [200, 142], [275, 142], [125, 268], [200, 268], [275, 268], [275, 392], [200, 392], [125, 392], [145, 515], [255, 515]] },
    { nom: 'Les Ardennes', theme: 'ardennes', or: 340,
      chemins: [[[100, -20], [100, 150], [200, 150], [200, 300], [70, 300], [70, 440], [310, 440], [310, 580]],
                [[300, -20], [300, 150], [200, 150], [200, 300], [70, 300], [70, 440], [310, 440], [310, 580]]],
      places: [[200, 92], [48, 90], [352, 90], [148, 205], [252, 205], [252, 268], [130, 248], [125, 355], [190, 385], [255, 385], [190, 495], [255, 495]] },
    { nom: 'La Ville en ruine', theme: 'ville', or: 340,
      chemins: [[[-20, 60], [340, 60], [340, 530], [60, 530], [60, 190], [215, 190], [215, 370]]],
      places: [[105, 125], [185, 125], [275, 125], [282, 205], [282, 290], [282, 375], [282, 470], [200, 470], [118, 470], [118, 385], [118, 300], [158, 245]] },
    { nom: 'La Nuit', theme: 'nuit', or: 480,
      chemins: [[[80, -20], [80, 200], [180, 200], [180, 370], [80, 370], [80, 510], [200, 510], [200, 585]],
                [[330, -20], [330, 120], [250, 120], [250, 290], [340, 290], [340, 510], [200, 510], [200, 585]]],
      places: [[135, 60], [275, 65], [30, 130], [135, 145], [195, 140], [125, 255], [125, 315], [305, 178], [305, 235], [285, 350], [235, 385], [285, 420], [135, 430], [200, 455], [130, 565], [270, 565]] }
  ];

  // Chemin arrondi, découpé tous les 2 pas : la position se lit directement à partir de la distance.
  const PAS = 2;
  function tracer(pts) {
    const brut = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
      const da = Math.hypot(a[0] - b[0], a[1] - b[1]), dc = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(26, da / 2, dc / 2);
      const p = [b[0] + (a[0] - b[0]) * r / da, b[1] + (a[1] - b[1]) * r / da], q = [b[0] + (c[0] - b[0]) * r / dc, b[1] + (c[1] - b[1]) * r / dc];
      for (let k = 0; k <= 10; k++) { const t = k / 10, u = 1 - t; brut.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]); }
    }
    brut.push(pts[pts.length - 1]);
    const fin = [brut[0]]; let reste = PAS;
    for (let i = 1; i < brut.length; i++) {
      let [x, y] = brut[i - 1]; const [X, Y] = brut[i]; let d = Math.hypot(X - x, Y - y);
      while (d >= reste) { x += (X - x) * reste / d; y += (Y - y) * reste / d; d -= reste; reste = PAS; fin.push([x, y]); }
      reste -= d;
    }
    return { pts: fin, long: (fin.length - 1) * PAS };
  }
  CARTES.forEach((c) => { c.traces = c.chemins.map(tracer); });
  function position(trace, d) {
    const k = Math.max(0, Math.min(trace.pts.length - 2, Math.floor(d / PAS))), t = Math.min(1, Math.max(0, d / PAS - k)), a = trace.pts[k], b = trace.pts[k + 1];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  // Dix missions par carte. melange : types d'ennemis renforcés (ou réduits) ; vagues : durée ; lourds : chars lourds à la fin.
  const MISSIONS = [
    { nom: 'Premier contact',   vagues: 6,  lourds: 0, melange: { fantassin: 1.1 } },
    { nom: 'Motos en vue',      vagues: 7,  lourds: 0, melange: { moto: 1.9, fantassin: .7 } },
    { nom: 'Colonne blindée',   vagues: 8,  lourds: 0, melange: { blinde: 1.9, moto: .6 } },
    { nom: 'Raid aérien',       vagues: 8,  lourds: 0, melange: { avion: 2.2, fantassin: .7 } },
    { nom: 'Le premier monstre', vagues: 9, lourds: 1, melange: {} },
    { nom: 'Marée humaine',     vagues: 10, lourds: 0, melange: { fantassin: 1.9, blinde: .6 } },
    { nom: 'Percée de chars',   vagues: 11, lourds: 1, melange: { char: 2, fantassin: .7 } },
    { nom: 'Attaque éclair',    vagues: 12, lourds: 0, melange: { moto: 1.7, avion: 1.8, char: .5 } },
    { nom: 'Pris en étau',      vagues: 13, lourds: 1, melange: { blinde: 1.5, char: 1.4 } },
    { nom: 'Assaut final',      vagues: 15, lourds: 2, melange: { fantassin: 1.2, avion: 1.2 } }
  ];
  // Solidité des ennemis, par carte puis par mission : calculée en faisant jouer des robots, pour une difficulté qui monte régulièrement.
  const FORCE = [
    [1.03, 0.81, 0.88, 0.87, 0.91, 1.16, 0.72, 0.91, 0.84, 0.66],
    [1.67, 1.23, 1.26, 1.16, 1.33, 1.55, 0.95, 1.33, 1.23, 0.93],
    [1.67, 1.32, 1.21, 1.14, 1.16, 1.26, 0.84, 1.16, 0.98, 0.73],
    [2.36, 1.92, 1.51, 1.55, 1.64, 2.09, 1.07, 1.74, 1.26, 1.09],
    [1.43, 1.21, 1.01, 0.87, 0.86, 1.11, 0.73, 0.91, 0.76, 0.57]
  ];

  // Contenu de la vague n (à partir de 1) d'une mission : liste de [type, nombre].
  function vague(ci, ni, n) {
    const M = MISSIONS[ni], v = [], plus = CARTES[ci].chemins.length > 1 ? 1.1 : 1;
    const met = (t, k) => { k = Math.round(k * plus * (M.melange[t] ?? 1)); if (k > 0) v.push([t, k]); };
    if (n % 3 !== 0 || n < 3) met('fantassin', 5 + n * 1.1);
    if (n === 3) met('moto', 8);
    if (n >= 2 && n % 2 === 0) met('moto', 3 + n * .8);
    if (n >= 4 && n % 3 !== 2) met('blinde', n * .55);
    if (n >= 4 && n % 3 === 1) met('avion', 1 + n * .55);
    if (n >= 6 && n % 3 === 0) met('char', (n - 3) / 3);
    if (n >= 8 && n % 3 === 2) met('blinde', n * .5);
    if (n === M.vagues && M.lourds) v.push(['lourd', M.lourds]);
    return v;
  }

  function creer(ci, ni) {
    const C = CARTES[ci];
    return { ci, ni, force: FORCE[ci]?.[ni] ?? 1, or: C.or, vies: 20, vague: 0, tours: C.places.map(() => null), ennemis: [], tirs: [], file: [], horloge: 0, etat: 'joue', ev: [], num: 0 };
  }

  const prixSuivant = (t) => t.niv < 3 ? TOURS[t.type].prix[t.niv + 1] : 0;
  const revente = (t) => Math.floor(t.mise * REVENTE);
  function construire(p, i, type) {
    const T = TOURS[type];
    if (p.etat !== 'joue' || !T || p.tours[i] || p.or < T.prix[0]) return false;
    p.or -= T.prix[0];
    const [x, y] = CARTES[p.ci].places[i];
    p.tours[i] = { type, niv: 0, mise: T.prix[0], x, y, attente: 0, angle: 0 };
    return true;
  }
  function ameliorer(p, i) {
    const t = p.tours[i], c = t && prixSuivant(t);
    if (p.etat !== 'joue' || !c || p.or < c) return false;
    p.or -= c; t.mise += c; t.niv++;
    return true;
  }
  function vendre(p, i) {
    const t = p.tours[i];
    if (p.etat !== 'joue' || !t) return false;
    p.or += revente(t); p.tours[i] = null;
    return true;
  }

  const enCours = (p) => p.file.length > 0 || p.ennemis.length > 0;
  const peutLancer = (p) => p.etat === 'joue' && !p.file.length && p.vague < MISSIONS[p.ni].vagues;
  // Lancer la vague suivante. Si des ennemis sont encore là, c'est plus risqué : petit bonus d'or.
  function lancer(p) {
    if (!peutLancer(p)) return false;
    if (p.ennemis.length) p.or += 20;
    p.vague++; p.horloge = 0;
    const C = CARTES[p.ci];
    let t = 0;
    for (const [type, n] of vague(p.ci, p.ni, p.vague)) {
      for (let k = 0; k < n; k++) { p.file.push({ type, quand: t, voie: k % C.traces.length }); t += ENNEMIS[type].ecart / (C.traces.length > 1 ? 1.5 : 1); }
      t += 1.5;
    }
    return true;
  }

  function blesser(p, e, d, perce) {
    if (e.pv <= 0) return;
    e.pv -= perce ? d : d * (1 - ENNEMIS[e.type].armure);
    if (e.pv > 0) return;
    p.or += ENNEMIS[e.type].or;
    p.ev.push({ t: 'mort', x: e.x, y: e.y, or: ENNEMIS[e.type].or, gros: e.type === 'char' || e.type === 'lourd' });
  }

  function avancer(p, dt) {
    if (p.etat !== 'joue') return;
    const C = CARTES[p.ci];
    p.horloge += dt;
    while (p.file.length && p.file[0].quand <= p.horloge) {
      const f = p.file.shift(), E = ENNEMIS[f.type], pv = E.pv * p.force * (1 + .12 * (p.vague - 1) + .012 * (p.vague - 1) ** 2);
      const [x, y] = position(C.traces[f.voie], 0);
      p.ennemis.push({ id: ++p.num, type: f.type, voie: f.voie, d: 0, pv, max: pv, x, y, gel: 0, lent: 0, sens: 1 });
    }
    for (const e of p.ennemis) {
      if (e.gel > 0) e.gel -= dt;
      const T = C.traces[e.voie];
      e.d += ENNEMIS[e.type].vitesse * (e.gel > 0 ? 1 - e.lent : 1) * dt;
      const [x, y] = position(T, e.d);
      if (Math.abs(x - e.x) > .02) e.sens = x > e.x ? 1 : -1;
      e.x = x; e.y = y;
      if (e.d >= T.long) {
        e.pv = 0; e.passe = true;
        p.vies = Math.max(0, p.vies - ENNEMIS[e.type].coute);
        p.ev.push({ t: 'passe', x, y });
      }
    }
    for (const t of p.tours) {
      if (!t) continue;
      t.attente -= dt;
      if (t.attente > 0) continue;
      const T = TOURS[t.type], po = T.portee[t.niv];
      const vus = p.ennemis.filter((e) => e.pv > 0 && e.d > 0 && (T.air || !ENNEMIS[e.type].vole) && Math.hypot(e.x - t.x, e.y - t.y) <= po);
      if (!vus.length) { t.attente = 0; continue; }
      t.attente = T.cadence;
      if (t.type === 'fumigene') {
        for (const e of vus) { e.lent = Math.max(e.gel > 0 ? e.lent : 0, T.lent[t.niv]); e.gel = 1.3; blesser(p, e, T.degats[t.niv], true); }
        p.ev.push({ t: 'fumee', x: t.x, y: t.y, r: po });
        continue;
      }
      // On vise celui qui est le plus près du quartier général.
      const reste = (e) => C.traces[e.voie].long - e.d, c = vus.reduce((a, b) => reste(b) < reste(a) ? b : a);
      t.angle = Math.atan2(c.y - t.y, c.x - t.x);
      if (t.type === 'antichar') { p.ev.push({ t: 'tir', x: t.x, y: t.y, X: c.x, Y: c.y }); blesser(p, c, T.degats[t.niv], true); }
      else { p.tirs.push({ type: t.type, x: t.x, y: t.y, cible: c, X: c.x, Y: c.y, degats: T.degats[t.niv], rayon: T.rayon || 0 }); p.ev.push({ t: t.type }); }
    }
    for (const s of p.tirs) {
      if (s.cible.pv > 0) { s.X = s.cible.x; s.Y = s.cible.y; }
      const d = Math.hypot(s.X - s.x, s.Y - s.y), pas = (s.rayon ? 230 : 520) * dt;
      if (d > pas) { s.x += (s.X - s.x) * pas / d; s.y += (s.Y - s.y) * pas / d; continue; }
      s.fini = true;
      if (s.rayon) {
        for (const e of p.ennemis) if (e.pv > 0 && !ENNEMIS[e.type].vole && Math.hypot(e.x - s.X, e.y - s.Y) <= s.rayon) blesser(p, e, s.degats, false);
        p.ev.push({ t: 'boum', x: s.X, y: s.Y, r: s.rayon });
      } else if (s.cible.pv > 0) blesser(p, s.cible, s.degats, false);
    }
    p.tirs = p.tirs.filter((s) => !s.fini);
    const avant = p.ennemis.length;
    p.ennemis = p.ennemis.filter((e) => e.pv > 0);
    if (p.vies <= 0) { p.etat = 'perdu'; return; }
    if (avant && !enCours(p)) {
      if (p.vague >= MISSIONS[p.ni].vagues) { p.etat = 'gagne'; return; }
      p.or += 20 + p.vague * 4; p.tirs = [];
      p.ev.push({ t: 'finvague' });
    }
  }

  const etoiles = (p) => p.etat !== 'gagne' ? 0 : p.vies >= 18 ? 3 : p.vies >= 10 ? 2 : 1;

  // Une partie se sauvegarde entre deux vagues.
  const sauver = (p) => ({ ci: p.ci, ni: p.ni, or: p.or, vies: p.vies, vague: p.vague, tours: p.tours.map((t) => t && [t.type, t.niv]) });
  function relire(s) {
    const C = s && CARTES[s.ci], ent = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
    if (!C || !ent(s.ni, 0, MISSIONS.length - 1) || !ent(s.or, 0, 1e6) || !ent(s.vies, 1, 20) || !ent(s.vague, 0, MISSIONS[s.ni].vagues - 1) || !Array.isArray(s.tours) || s.tours.length !== C.places.length) return null;
    const p = creer(s.ci, s.ni); Object.assign(p, { or: s.or, vies: s.vies, vague: s.vague });
    for (let i = 0; i < s.tours.length; i++) {
      if (!s.tours[i]) continue;
      const [type, niv] = s.tours[i];
      if (!Object.hasOwn(TOURS, type) || !ent(niv, 0, 3)) return null;
      const [x, y] = C.places[i];
      p.tours[i] = { type, niv, mise: TOURS[type].prix.slice(0, niv + 1).reduce((a, b) => a + b, 0), x, y, attente: 0, angle: 0 };
    }
    return p;
  }

  global.Coeur = { L, H, TOURS, ENNEMIS, CARTES, MISSIONS, position, vague, creer, construire, ameliorer, vendre, prixSuivant, revente, lancer, peutLancer, enCours, avancer, etoiles, sauver, relire };
})(globalThis);
