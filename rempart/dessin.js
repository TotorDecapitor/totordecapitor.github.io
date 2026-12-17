// Dessins de Rempart. Le décor et chaque élément sont dessinés une seule fois, puis recopiés : c'est ce qui garde le jeu fluide.
// Les véhicules et les canons sont vus de dessus, tournés vers la droite : le jeu les fait pivoter.
(function (global) {
  'use strict';
  const { L, H, CARTES } = Coeur;
  const ENCRE = '#24251f';

  const THEMES = {
    bocage:  { sol: '#8fae5f', tache: '#7f9f51', bord: '#7d6543', route: '#b89d72', deco: ['arbre', 'arbre', 'buisson', 'cratere', 'haie'] },
    desert:  { sol: '#dcbd80', tache: '#cfae6d', bord: '#a27c47', route: '#eed9ad', deco: ['cactus', 'rocher', 'baril', 'cratere', 'rocher'] },
    ardennes: { sol: '#e4ebee', tache: '#d2dde2', bord: '#8c979d', route: '#b9c3c7', deco: ['sapin', 'sapin', 'sapin', 'rocher', 'cratere'] },
    ville:   { sol: '#8d8a83', tache: '#7f7c75', bord: '#4e4c48', route: '#b3aea4', deco: ['ruine', 'ruine', 'cratere', 'mort', 'baril'] },
    nuit:    { sol: '#4a5c55', tache: '#41524b', bord: '#2a3531', route: '#85908a', deco: ['sapin', 'arbre', 'cratere', 'herisson', 'rocher'] }
  };

  function toile(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rond(g, x, y, r, f, b, e = 2) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = f; g.fill(); if (b) { g.lineWidth = e; g.strokeStyle = b; g.stroke(); } }
  function rect(g, x, y, w, h, r, f, b = ENCRE, e = 2) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = f; g.fill(); if (b) { g.lineWidth = e; g.strokeStyle = b; g.stroke(); } }
  function poly(g, p, f, b = ENCRE, e = 2) { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = f; g.fill(); if (b) { g.lineWidth = e; g.lineJoin = 'round'; g.strokeStyle = b; g.stroke(); } }
  function trait(g, p, c, e) { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineWidth = e; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = c; g.stroke(); }
  function ombre(g, x, y, w, h) { g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fillStyle = 'rgba(0,0,0,.22)'; g.fill(); }

  const DECO = {
    arbre(g) { ombre(g, 0, 12, 13, 5); rect(g, -3, 0, 6, 13, 2, '#74502f', null); rond(g, -6, -4, 9, '#4d7a37'); rond(g, 7, -3, 9, '#4d7a37'); rond(g, 0, -11, 11, '#5f8f45'); },
    sapin(g) { ombre(g, 0, 12, 12, 4); rect(g, -2.5, 6, 5, 7, 1, '#6a4a30', null); poly(g, [[-13, 8], [0, -9], [13, 8]], '#33604d', null); poly(g, [[-10, -2], [0, -19], [10, -2]], '#40745e', null); poly(g, [[-5, -11], [0, -19], [5, -11]], '#f2f7f8', null); },
    buisson(g) { ombre(g, 0, 6, 12, 4); rond(g, -5, 1, 6, '#587f3e'); rond(g, 5, 1, 6, '#587f3e'); rond(g, 0, -3, 7, '#6a944c'); },
    haie(g) { ombre(g, 0, 7, 17, 4); rect(g, -16, -5, 32, 12, 6, '#587f3e', null); rect(g, -14, -6, 28, 7, 4, '#6a944c', null); },
    cactus(g) { ombre(g, 0, 12, 10, 4); trait(g, [[0, 11], [0, -13]], '#57834f', 8); trait(g, [[0, 2], [-9, 2], [-9, -6]], '#57834f', 5.5); trait(g, [[0, -2], [9, -2], [9, -9]], '#57834f', 5.5); },
    rocher(g) { ombre(g, 0, 7, 13, 4); poly(g, [[-12, 7], [-9, -4], [-1, -9], [8, -5], [12, 7]], '#8f8d88', null); poly(g, [[-9, -4], [-1, -9], [2, -1], [-5, 2]], '#adaba5', null); },
    cratere(g) { g.beginPath(); g.ellipse(0, 0, 14, 9, 0, 0, 7); g.fillStyle = 'rgba(50,40,28,.35)'; g.fill(); g.beginPath(); g.ellipse(0, 1, 9, 5.5, 0, 0, 7); g.fillStyle = 'rgba(35,28,20,.55)'; g.fill(); },
    baril(g) { ombre(g, 0, 9, 10, 3); rect(g, -7, -9, 14, 18, 3, '#8b4b35', ENCRE, 1.5); trait(g, [[-6, -3], [6, -3]], '#6b3726', 1.5); trait(g, [[-6, 3], [6, 3]], '#6b3726', 1.5); },
    mort(g) { ombre(g, 0, 12, 9, 3); trait(g, [[0, 12], [0, -8]], '#3a3129', 4.5); trait(g, [[0, 0], [-8, -9]], '#3a3129', 3); trait(g, [[0, -4], [7, -13]], '#3a3129', 3); },
    ruine(g) { ombre(g, 0, 11, 17, 4); poly(g, [[-15, 11], [-15, -12], [-9, -16], [-5, -8], [1, -11], [4, -2], [10, -4], [15, 4], [15, 11]], '#a5745c', ENCRE, 1.5); rect(g, -11, -5, 6, 8, 0, '#3c3733', null); rect(g, 2, 3, 6, 8, 0, '#3c3733', null); },
    herisson(g) { ombre(g, 0, 8, 12, 4); for (const p of [[[-10, 8], [10, -10]], [[10, 8], [-10, -10]], [[0, 9], [0, -13]]]) { trait(g, p, ENCRE, 5.5); trait(g, p, '#87796d', 2.8); } }
  };

  // Le quartier général à défendre.
  function qg(g) {
    ombre(g, 0, 23, 42, 10);
    poly(g, [[-37, 23], [-30, -10], [30, -10], [37, 23]], '#8f9488'); poly(g, [[-30, -10], [-22, -19], [22, -19], [30, -10]], '#aab0a2');
    rect(g, -25, -2, 17, 6, 1, ENCRE, null); rect(g, 8, -2, 17, 6, 1, ENCRE, null); rect(g, -6, 3, 12, 20, 1, '#4b5340');
    for (const x of [-38, -26, 16, 28]) rect(g, x, 17, 13, 8, 4, '#cbb583', ENCRE, 1.5); for (const x of [-32, 22]) rect(g, x, 11, 13, 8, 4, '#d8c494', ENCRE, 1.5);
    trait(g, [[0, -19], [0, -42]], ENCRE, 2.5); poly(g, [[0, -42], [19, -38], [0, -30]], '#3d74b8');
  }

  // Petit générateur fixe : le décor d'une carte est toujours le même.
  function graine(n) { return () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; }

  // m(x, y) : place un point de la carte sur l'écran (la carte se couche avec le téléphone).
  function decor(ci, w, h, e, m) {
    const C = CARTES[ci], T = THEMES[C.theme], c = toile(w, h), g = c.getContext('2d'), a = graine(91 + ci * 37);
    g.scale(e, e); g.fillStyle = T.sol; g.fillRect(0, 0, w / e, h / e);
    g.fillStyle = T.tache;
    for (let k = 0; k < 46; k++) { const [x, y] = m(a() * L, a() * H); g.beginPath(); g.ellipse(x, y, 10 + a() * 26, 6 + a() * 12, 0, 0, 7); g.fill(); }
    for (const [larg, coul] of [[42, T.bord], [35, T.route]]) for (const t of C.traces) trait(g, t.pts.map((p) => m(p[0], p[1])), coul, larg);
    // Traces de chenilles sur la route
    g.save(); g.globalAlpha = .28; g.setLineDash([3, 4]);
    for (const t of C.traces) for (const s of [-8, 8]) {
      g.beginPath();
      for (let k = 1; k < t.pts.length; k += 2) { const [p, q] = [t.pts[k - 1], t.pts[k]], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, [x, y] = m(q[0] - (q[1] - p[1]) / d * s, q[1] + (q[0] - p[0]) / d * s); if (k === 1) g.moveTo(x, y); else g.lineTo(x, y); }
      g.lineCap = 'butt'; g.lineWidth = 5; g.strokeStyle = T.bord; g.stroke();
    }
    g.restore();
    const fins = C.chemins.map((q) => q[q.length - 1]), mis = [];
    for (let k = 0; k < 500 && mis.length < 34; k++) {
      const x = 12 + a() * (L - 24), y = 18 + a() * (H - 34), loin = (q, d) => Math.hypot(q[0] - x, q[1] - y) > d;
      if (!C.places.every((q) => loin(q, 40)) || !fins.every((q) => loin(q, 60)) || !mis.every((q) => loin(q, 29)) || !C.traces.every((t) => t.pts.every((q) => loin(q, 37)))) continue;
      mis.push([x, y, T.deco[Math.floor(a() * T.deco.length)]]);
    }
    mis.map(([x, y, d]) => [...m(x, y), d]).sort((p, q) => p[1] - q[1]).forEach(([x, y, d]) => { g.save(); g.translate(x, y); DECO[d](g); g.restore(); });
    for (const p of C.places) {
      const [x, y] = m(p[0], p[1]);
      rond(g, x, y + 2, 21, 'rgba(0,0,0,.22)'); rond(g, x, y, 17, '#86765a');
      for (let k = 0; k < 10; k++) { g.save(); g.translate(x, y); g.rotate(k * Math.PI / 5); rect(g, 12.5, -6, 8, 12, 3.5, k % 2 ? '#d3bf90' : '#c4ae7c', ENCRE, 1.3); g.restore(); }
    }
    const [x, y] = m(...fins[0]); g.save(); g.translate(x, y); qg(g); g.restore();
    return c;
  }

  const GRIS = '#7c858b', SOMBRE = '#59626a', CLAIR = '#9aa4aa';
  function chenilles(g, l, h) { for (const s of [-1, 1]) { rect(g, -l / 2, s * h / 2 - 4, l, 8, 3, '#3b3d3a'); for (let x = -l / 2 + 4; x < l / 2 - 1; x += 4.5) trait(g, [[x, s * h / 2 - 2.5], [x, s * h / 2 + 2.5]], '#6b6d67', 1.3); } }
  const PERSO = {
    fantassin(g) {
      ombre(g, 0, 12, 9, 3); trait(g, [[-3, 6], [-3, 11]], ENCRE, 4.5); trait(g, [[4, 6], [4, 11]], ENCRE, 4.5);
      rect(g, -7, -5, 14, 13, 4, SOMBRE); trait(g, [[-6, 3], [6, 3]], '#3a2c20', 2); rond(g, 1, -10, 7, '#f0c9a0', ENCRE);
      g.beginPath(); g.arc(1, -11, 8.5, Math.PI, 0); g.lineTo(11, -9.5); g.lineTo(-9, -9.5); g.closePath(); g.fillStyle = GRIS; g.fill(); g.lineWidth = 2; g.strokeStyle = ENCRE; g.stroke();
      rond(g, 3, -7, 1.4, ENCRE); rond(g, 7, -7, 1.4, ENCRE); trait(g, [[-2, 4], [15, -3]], ENCRE, 4); trait(g, [[-4, 5], [5, 1]], '#8a5a30', 3);
    },
    moto(g) { // avec side-car
      rect(g, -9, 5, 20, 9, 4, GRIS); rond(g, 1, 9.5, 3.5, SOMBRE, ENCRE, 1.5); rect(g, -16, -5, 10, 5, 2, '#32332f'); rect(g, 8, -5, 10, 5, 2, '#32332f');
      rect(g, -9, -6, 19, 7, 3, SOMBRE); trait(g, [[8, -9], [8, 4]], ENCRE, 2.5); rond(g, -1, -2.5, 5.5, CLAIR, ENCRE); rond(g, 1, 9, 3.8, CLAIR, ENCRE);
    },
    blinde(g) { for (const x of [-12, 0, 11]) for (const s of [-1, 1]) rect(g, x - 4, s * 10 - 3, 8, 6, 2, '#32332f'); poly(g, [[-18, -9], [12, -9], [20, -5], [20, 5], [12, 9], [-18, 9]], GRIS); poly(g, [[-13, -6], [8, -6], [12, 0], [8, 6], [-13, 6]], CLAIR, SOMBRE, 1.5); trait(g, [[2, 0], [19, 0]], ENCRE, 4); rond(g, -2, 0, 5.5, SOMBRE, ENCRE); },
    avion(g) { poly(g, [[3, -27], [9, -26], [10, 0], [9, 26], [3, 27], [-3, 0]], GRIS); poly(g, [[-21, -10], [-16, -10], [-14, 0], [-16, 10], [-21, 10]], GRIS); g.beginPath(); g.ellipse(0, 0, 22, 5.5, 0, 0, 7); g.fillStyle = CLAIR; g.fill(); g.lineWidth = 2; g.strokeStyle = ENCRE; g.stroke(); g.beginPath(); g.ellipse(3, 0, 5.5, 3, 0, 0, 7); g.fillStyle = '#bfe3ee'; g.fill(); g.lineWidth = 1.5; g.stroke(); rect(g, 19, -3, 5, 6, 2, '#d9b23c', ENCRE, 1.5); trait(g, [[25, -10], [25, 10]], 'rgba(30,30,30,.45)', 2.5); trait(g, [[3, -18], [8, -18]], '#e6c14a', 3); trait(g, [[3, 18], [8, 18]], '#e6c14a', 3); },
    char(g) { chenilles(g, 44, 26); rect(g, -20, -10, 40, 20, 3, GRIS); rect(g, -18, -7, 8, 14, 1, SOMBRE, null); trait(g, [[4, 0], [31, 0]], ENCRE, 6.5); trait(g, [[4, 0], [30, 0]], CLAIR, 3); rond(g, 0, 0, 9, CLAIR, ENCRE); rond(g, -2, -2, 3.2, SOMBRE, ENCRE, 1.3); },
    lourd(g) { chenilles(g, 60, 38); poly(g, [[-28, -15], [22, -15], [30, -9], [30, 9], [22, 15], [-28, 15]], '#5b5f57'); rect(g, -26, -11, 10, 22, 1, '#3d403a', null); trait(g, [[4, 0], [44, 0]], ENCRE, 9); trait(g, [[4, 0], [40, 0]], '#8d9186', 5); rect(g, 38, -6, 8, 12, 2, '#8d9186'); rect(g, -15, -12, 27, 24, 7, '#7b8075'); rond(g, -6, -4, 4.5, '#4b4f47', ENCRE, 1.5); rond(g, 4, 5, 3, '#4b4f47', ENCRE, 1.5); trait(g, [[-12, 8], [-22, 18]], ENCRE, 1.5); rect(g, 13, -12.5, 8, 4, 1, '#c9402f', null); }
  };
  const TOURNE = { moto: 1, blinde: 1, avion: 1, char: 1, lourd: 1 };

  // Défenses : une base fixe et un canon qui vise. La base change de couleur avec le niveau.
  const VERT = ['#7d8a55', '#6d7c49', '#5b6a40', '#48563a'];
  const BASE = {
    mitrailleuse(g, n) { rond(g, 0, 0, 12.5, VERT[n], ENCRE); rond(g, 0, 0, 6, '#4b5238'); },
    mortier(g, n) { rect(g, -13, -12, 26, 24, 5, VERT[n]); for (const [x, y] of [[-9, -8], [9, -8], [-9, 8], [9, 8]]) rond(g, x, y, 1.8, ENCRE); },
    fumigene(g, n) { rect(g, -14, -11, 28, 24, 3, VERT[n]); rect(g, -14, 5, 28, 8, 2, '#8a6b41', ENCRE, 1.5); },
    antichar(g, n) { for (const s of [-1, 1]) { trait(g, [[0, 0], [-15, s * 12]], ENCRE, 6); trait(g, [[0, 0], [-15, s * 12]], VERT[n], 3); } rond(g, 0, 0, 11, VERT[n], ENCRE); }
  };
  const ACIER = '#565b55', ACIER2 = '#7d837a';
  const CANON = {
    mitrailleuse(g, n) { const k = [[0], [-3.5, 3.5], [-3.5, 3.5], [-6, 0, 6]][n], l = 22 + n * 2; for (const y of k) { trait(g, [[0, y], [l, y]], ENCRE, 5); trait(g, [[2, y], [l - 1, y]], ACIER2, 2); } rect(g, -8, -6 - n, 15, 12 + n * 2, 3, ACIER); rect(g, 6, -9 - n, 4, 18 + n * 2, 1, VERT[n]); rect(g, -5, 5 + n, 8, 6, 1, '#b8923d', ENCRE, 1.5); },
    mortier(g, n) { const r = 6 + n; rect(g, -9, -r - 2, 12, r * 2 + 4, 3, VERT[n]); rect(g, -4, -r, 22 + n * 2, r * 2, 3, ACIER); rect(g, 14 + n * 2, -r - 1.5, 6, r * 2 + 3, 2, ACIER2); rond(g, 19 + n * 2, 0, 2.5, ENCRE); },
    fumigene(g, n) { const l = n > 1 ? [-9, -3, 3, 9] : n ? [-7, 0, 7] : [-5, 5]; for (const y of l) { rect(g, -8, y - 3, 22 + n, 6, 2, ACIER2, ENCRE, 1.5); rond(g, 12 + n, y, 1.8, '#e6e6e0'); } trait(g, [[-2, -11], [-2, 11]], ENCRE, 2.5); },
    antichar(g, n) { const l = 34 + n * 3; trait(g, [[0, 0], [l, 0]], ENCRE, 7 + n); trait(g, [[0, 0], [l - 1, 0]], ACIER2, 3.5 + n); rect(g, l - 4, -5 - n * .5, 7, 10 + n, 2, ACIER); rect(g, -12, -5, 15, 10, 2, ACIER); rect(g, 3, -13 - n, 5, 26 + n * 2, 2, VERT[n]); }
  };

  // Image d'un élément, gardée en mémoire par taille d'écran.
  let memo = new Map(), echelle = 0;
  function image(cle, w, h, cx, cy, f) {
    let s = memo.get(cle);
    if (!s) { const c = toile(w * echelle, h * echelle), g = c.getContext('2d'); g.scale(echelle, echelle); g.translate(cx, cy); f(g); memo.set(cle, s = { c, w, h, cx, cy }); }
    return s;
  }
  const regler = (e) => { if (e !== echelle) { echelle = e; memo = new Map(); } };
  const perso = (t) => image(t, 100, 72, 48, 36, PERSO[t]);
  const ombreAvion = () => image('ombre', 100, 72, 48, 36, (g) => { g.globalAlpha = .22; g.filter = 'none'; poly(g, [[3, -27], [9, -26], [10, 0], [9, 26], [3, 27], [-3, 0]], '#000', null); poly(g, [[-22, -9], [22, -3], [22, 3], [-22, 9]], '#000', null); });
  const base = (t, n) => image('b' + t + n, 56, 56, 28, 28, (g) => { BASE[t](g, n); });
  const canon = (t, n) => image('c' + t + n, 76, 44, 20, 22, (g) => CANON[t](g, n));
  const grades = (n) => image('g' + n, 40, 12, 20, 6, (g) => { for (let k = 0; k < n; k++) rond(g, (k - (n - 1) / 2) * 9, 0, 3.4, '#ffc42e', ENCRE, 1.5); });
  function poser(g, s, x, y, angle, miroir) {
    if (!angle && !miroir) { g.drawImage(s.c, x - s.cx, y - s.cy, s.w, s.h); return; }
    g.save(); g.translate(x, y); if (angle) g.rotate(angle); if (miroir) g.scale(-1, 1); g.drawImage(s.c, -s.cx, -s.cy, s.w, s.h); g.restore();
  }

  function vignetteTour(c, t, n) { const g = c.getContext('2d'), e = c.width / 56; g.save(); g.scale(e, e); g.translate(21, 34); BASE[t](g, n); g.rotate(-.6); CANON[t](g, n); g.restore(); }

  global.Dessin = { decor, regler, perso, ombreAvion, base, canon, grades, poser, vignetteTour, ENCRE, TOURNE, BASE, CANON, PERSO };
})(globalThis);
