// Dessins de Rempart. Le décor et chaque personnage sont dessinés une seule fois, puis recopiés : c'est ce qui garde le jeu fluide.
(function (global) {
  'use strict';
  const { L, H, CARTES } = Coeur;
  const ENCRE = '#26222e';

  const THEMES = {
    prairie: { sol: '#8ccb5e', tache: '#7dbd50', bord: '#b08a55', route: '#e3c48d', deco: ['arbre', 'arbre', 'buisson', 'fleur'] },
    desert:  { sol: '#ecc779', tache: '#e0b862', bord: '#b57f45', route: '#f8e3b4', deco: ['cactus', 'rocher', 'rocher', 'cactus'] },
    neige:   { sol: '#e6f0f8', tache: '#d3e3f0', bord: '#8ea6bb', route: '#bccddc', deco: ['sapin', 'sapin', 'rocher', 'sapin'] },
    volcan:  { sol: '#6d5560', tache: '#5f4953', bord: '#3b2b34', route: '#a98a86', deco: ['lave', 'rocher', 'mort', 'rocher'] },
    nuit:    { sol: '#3f5d6e', tache: '#375262', bord: '#22353f', route: '#8da3a3', deco: ['sapin', 'arbre', 'champignon', 'rocher'] }
  };

  function toile(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rond(g, x, y, r, f, b, e = 2.5) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = f; g.fill(); if (b) { g.lineWidth = e; g.strokeStyle = b; g.stroke(); } }
  function rect(g, x, y, w, h, r, f, b = ENCRE, e = 2.5) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = f; g.fill(); if (b) { g.lineWidth = e; g.strokeStyle = b; g.stroke(); } }
  function poly(g, p, f, b = ENCRE, e = 2.5) { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = f; g.fill(); if (b) { g.lineWidth = e; g.lineJoin = 'round'; g.strokeStyle = b; g.stroke(); } }
  function trait(g, p, c, e) { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineWidth = e; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = c; g.stroke(); }
  function ombre(g, x, y, w, h) { g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fillStyle = 'rgba(0,0,0,.22)'; g.fill(); }

  const DECO = {
    arbre(g) { ombre(g, 0, 12, 13, 5); rect(g, -3, 0, 6, 13, 2, '#8a5a33', null); rond(g, -6, -4, 9, '#4c9a3c'); rond(g, 7, -3, 9, '#4c9a3c'); rond(g, 0, -11, 11, '#5bb148'); },
    sapin(g) { ombre(g, 0, 12, 12, 4); rect(g, -2.5, 6, 5, 7, 1, '#7a5233', null); poly(g, [[-13, 8], [0, -9], [13, 8]], '#2f7a5f', null); poly(g, [[-10, -2], [0, -19], [10, -2]], '#3b9174', null); poly(g, [[-5, -11], [0, -19], [5, -11]], '#f4fbff', null); },
    buisson(g) { ombre(g, 0, 6, 12, 4); rond(g, -5, 1, 6, '#56a644'); rond(g, 5, 1, 6, '#56a644'); rond(g, 0, -3, 7, '#66b953'); },
    fleur(g) { for (const [x, y, c] of [[-7, 2, '#fff'], [4, -5, '#ffd84a'], [7, 5, '#ff9ec2']]) { rond(g, x, y, 3.2, c); rond(g, x, y, 1.3, '#e39a1c'); } },
    cactus(g) { ombre(g, 0, 12, 10, 4); trait(g, [[0, 11], [0, -13]], '#3d8f55', 8); trait(g, [[0, 2], [-9, 2], [-9, -6]], '#3d8f55', 5.5); trait(g, [[0, -2], [9, -2], [9, -9]], '#3d8f55', 5.5); },
    rocher(g) { ombre(g, 0, 7, 13, 4); poly(g, [[-12, 7], [-9, -4], [-1, -9], [8, -5], [12, 7]], '#9a97a3', null); poly(g, [[-9, -4], [-1, -9], [2, -1], [-5, 2]], '#b9b6c2', null); },
    lave(g) { g.beginPath(); g.ellipse(0, 0, 15, 9, .2, 0, 7); g.fillStyle = '#3b2b34'; g.fill(); g.beginPath(); g.ellipse(0, 0, 11, 6, .2, 0, 7); g.fillStyle = '#ff7a2b'; g.fill(); g.beginPath(); g.ellipse(-2, -1, 5, 2.5, .2, 0, 7); g.fillStyle = '#ffd05a'; g.fill(); },
    mort(g) { ombre(g, 0, 12, 9, 3); trait(g, [[0, 12], [0, -8]], '#2f222a', 4.5); trait(g, [[0, 0], [-8, -9]], '#2f222a', 3); trait(g, [[0, -4], [7, -13]], '#2f222a', 3); },
    champignon(g) { ombre(g, 0, 8, 8, 3); rect(g, -3, -1, 6, 9, 3, '#f1e6d4', null); g.beginPath(); g.arc(0, 0, 10, Math.PI, 0); g.fillStyle = '#7de0d0'; g.fill(); rond(g, -4, -4, 1.8, '#fff'); rond(g, 4, -5, 1.5, '#fff'); }
  };

  function chateau(g) {
    ombre(g, 0, 25, 38, 9);
    rect(g, -24, -12, 48, 36, 3, '#c9c5d1'); for (const x of [-20, -7, 6]) rect(g, x, -19, 13, 9, 1, '#c9c5d1');
    rect(g, -35, -20, 17, 45, 3, '#dedbe5'); rect(g, 18, -20, 17, 45, 3, '#dedbe5');
    poly(g, [[-38, -19], [-26.5, -39], [-15, -19]], '#3f6fd8'); poly(g, [[15, -19], [26.5, -39], [38, -19]], '#3f6fd8');
    g.beginPath(); g.moveTo(-9, 24); g.lineTo(-9, 8); g.arc(0, 8, 9, Math.PI, 0); g.lineTo(9, 24); g.closePath(); g.fillStyle = '#6b4526'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = ENCRE; g.stroke();
    trait(g, [[0, -19], [0, -38]], ENCRE, 2.5); poly(g, [[0, -38], [14, -33], [0, -28]], '#ffc42e', ENCRE, 2);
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
    g.fillStyle = T.bord; g.globalAlpha = .3;
    for (const t of C.traces) for (let k = 8; k < t.pts.length; k += 7) { const p = m(t.pts[k][0] + (a() - .5) * 24, t.pts[k][1] + (a() - .5) * 24); g.beginPath(); g.arc(p[0], p[1], 1 + a() * 1.8, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    const fins = C.chemins.map((q) => q[q.length - 1]), mis = [];
    for (let k = 0; k < 500 && mis.length < 34; k++) {
      const x = 12 + a() * (L - 24), y = 18 + a() * (H - 34), loin = (q, d) => Math.hypot(q[0] - x, q[1] - y) > d;
      if (!C.places.every((q) => loin(q, 38)) || !fins.every((q) => loin(q, 58)) || !mis.every((q) => loin(q, 27)) || !C.traces.every((t) => t.pts.every((q) => loin(q, 36)))) continue;
      mis.push([x, y, T.deco[Math.floor(a() * T.deco.length)]]);
    }
    mis.map(([x, y, d]) => [...m(x, y), d]).sort((p, q) => p[1] - q[1]).forEach(([x, y, d]) => { g.save(); g.translate(x, y); DECO[d](g); g.restore(); });
    for (const p of C.places) {
      const [x, y] = m(p[0], p[1]);
      g.beginPath(); g.ellipse(x, y + 3, 21, 17, 0, 0, 7); g.fillStyle = 'rgba(0,0,0,.25)'; g.fill();
      g.beginPath(); g.ellipse(x, y, 21, 17, 0, 0, 7); g.fillStyle = '#b9b2a5'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#6d675d'; g.stroke();
      g.beginPath(); g.ellipse(x, y - 1, 14.5, 11, 0, 0, 7); g.fillStyle = '#cfc9bc'; g.fill();
    }
    const [x, y] = m(...fins[0]); g.save(); g.translate(x, y); chateau(g); g.restore();
    return c;
  }

  const visage = (g, y = -12) => { rond(g, 2, y, 1.7, ENCRE); rond(g, 7, y, 1.7, ENCRE); };
  const PERSO = {
    soldat(g) { ombre(g, 0, 12, 9, 3); rect(g, -7, -5, 14, 16, 5, '#d8433f'); rond(g, 1, -11, 7.5, '#ffd9b0', ENCRE); g.beginPath(); g.arc(1, -12, 8, Math.PI, 0); g.closePath(); g.fillStyle = '#8f99a8'; g.fill(); g.lineWidth = 2; g.strokeStyle = ENCRE; g.stroke(); visage(g, -9.5); trait(g, [[10, 7], [13, -9]], ENCRE, 4.5); trait(g, [[10, 7], [13, -9]], '#eef2f6', 2); },
    eclaireur(g) { ombre(g, 0, 12, 8, 3); rect(g, -6, -4, 12, 14, 5, '#f08c2a'); rond(g, 1, -9, 7, '#ffd9b0', ENCRE); poly(g, [[-7, -9], [-2, -20], [9, -12]], '#3c8f4d', ENCRE, 2); visage(g, -8); trait(g, [[-7, 0], [-14, -3]], '#f7c98b', 3); trait(g, [[-6, 5], [-13, 5]], '#f7c98b', 3); },
    chevalier(g) { ombre(g, 0, 13, 11, 3.5); rect(g, -9, -6, 18, 19, 5, '#8d9bb3'); rect(g, -7, -20, 16, 16, 6, '#b8c4d6'); rect(g, -1, -14, 10, 4, 1.5, ENCRE, null); trait(g, [[1, -20], [-4, -27]], '#e0393e', 4); rect(g, 4, -3, 11, 14, 4, '#3f6fd8'); trait(g, [[9.5, 0], [9.5, 8]], '#ffd54a', 2); },
    ballon(g) { ombre(g, 0, 22, 8, 2.5); trait(g, [[-6, -2], [-4, 9]], ENCRE, 1.5); trait(g, [[6, -2], [4, 9]], ENCRE, 1.5); rect(g, -6, 8, 12, 8, 2, '#a0703f', ENCRE, 2); rond(g, 0, -12, 14, '#9b59d0', ENCRE); g.beginPath(); g.ellipse(0, -12, 5.5, 14, 0, 0, 7); g.fillStyle = '#f3c83d'; g.fill(); g.lineWidth = 1.5; g.stroke(); },
    geant(g) { ombre(g, 0, 18, 17, 5); rect(g, -15, -11, 30, 29, 10, '#6fa14b'); rect(g, -15, 6, 30, 9, 3, '#7a5233', ENCRE, 2); rond(g, 2, -18, 11, '#84b85d', ENCRE); rond(g, 2, -19, 2, ENCRE); rond(g, 9, -19, 2, ENCRE); trait(g, [[1, -12.5], [9, -12.5]], ENCRE, 2); trait(g, [[16, 8], [22, -16]], ENCRE, 9); trait(g, [[16, 8], [22, -16]], '#a0703f', 5.5); },
    chef(g) { ombre(g, 0, 22, 21, 6); poly(g, [[-14, -10], [-23, 21], [12, 21], [12, -10]], '#7a1f2e'); rect(g, -15, -13, 31, 34, 9, '#3c3a4c'); rect(g, -9, -3, 20, 5, 2, '#ffc42e', null); rond(g, 3, -23, 12, '#5a566e', ENCRE); rect(g, 0, -26, 14, 5, 2, '#ff5a3c', ENCRE, 1.5); poly(g, [[-8, -31], [-11, -43], [-2, -36], [3, -46], [8, -36], [17, -43], [14, -31]], '#ffc42e', ENCRE, 2); trait(g, [[20, 14], [25, -26]], ENCRE, 6); trait(g, [[20, 14], [25, -26]], '#e8edf4', 3); }
  };

  const BASE = ['#b7b1a6', '#cbd3de', '#8fc3ff', '#ffd25e'];
  const TOUR = {
    archers(g, n) { const b = 13 + n; rect(g, -b, -22 - n * 2, b * 2, 30 + n * 2, 3, '#b97b44'); trait(g, [[-b + 3, 4], [b - 3, -18]], '#8a5730', 2.5); trait(g, [[b - 3, 4], [-b + 3, -18]], '#8a5730', 2.5); rect(g, -b - 3, -29 - n * 2, b * 2 + 6, 9, 2, BASE[n]); poly(g, [[-b - 4, -29 - n * 2], [0, -46 - n * 3], [b + 4, -29 - n * 2]], '#2f9a58'); if (n > 1) { trait(g, [[0, -46 - n * 3], [0, -56 - n * 3]], ENCRE, 2); poly(g, [[0, -56 - n * 3], [9, -53 - n * 3], [0, -50 - n * 3]], '#ffc42e', ENCRE, 1.5); } },
    canon(g, n) { rect(g, -17 - n, -14, 34 + n * 2, 22, 5, '#8b8794'); for (let k = -1; k < 2; k++) rect(g, k * 12 - 5, -20, 10, 8, 2, BASE[n], ENCRE, 2); },
    givre(g, n) { rect(g, -15, -6, 30, 14, 5, BASE[n]); poly(g, [[-9, -5], [-13, -20], [-5, -27 - n * 2], [0, -5]], '#7fd4f5'); poly(g, [[9, -5], [13, -18], [6, -24 - n * 2], [1, -5]], '#7fd4f5'); poly(g, [[-6, -5], [-7, -30 - n * 2], [0, -43 - n * 4], [7, -30 - n * 2], [6, -5]], '#b6ecff'); trait(g, [[-1, -12], [-1, -33 - n * 2]], '#fff', 2.5); },
    mage(g, n) { const b = 11 + n; poly(g, [[-b - 4, 8], [-b, -26 - n * 2], [b, -26 - n * 2], [b + 4, 8]], '#7b5bc4'); rect(g, -b - 3, -32 - n * 2, b * 2 + 6, 8, 2, BASE[n]); rect(g, -4, -17, 8, 12, 4, '#ffe28a', ENCRE, 2); rond(g, 0, -42 - n * 3, 8 + n, '#ff77d0', ENCRE); rond(g, -2.5, -45 - n * 3, 2.5, '#fff'); }
  };

  // Image d'un élément, gardée en mémoire par taille d'écran.
  let memo = new Map(), echelle = 0;
  function image(cle, w, h, cx, cy, f) {
    let s = memo.get(cle);
    if (!s) { const c = toile(w * echelle, h * echelle), g = c.getContext('2d'); g.scale(echelle, echelle); g.translate(cx, cy); f(g); memo.set(cle, s = { c, w, h, cx, cy }); }
    return s;
  }
  const regler = (e) => { if (e !== echelle) { echelle = e; memo = new Map(); } };
  const perso = (t) => image(t, 64, 80, 30, 52, PERSO[t]);
  const tour = (t, n) => image(t + n, 56, 84, 28, 70, (g) => {
    ombre(g, 0, 8, 20, 6); TOUR[t](g, n);
    for (let k = 0; k < n; k++) rond(g, (k - (n - 1) / 2) * 8, 9, 3.2, '#ffc42e', ENCRE, 1.5);
  });
  const tube = (n) => image('tube' + n, 60, 30, 18, 15, (g) => { rect(g, -8, -7 - n * .6, 28 + n * 3, 14 + n * 1.2, 5, '#4a4757'); rect(g, 15 + n * 3, -8.5 - n * .6, 7, 17 + n * 1.2, 2, BASE[n], ENCRE, 2); });
  const poser = (g, s, x, y, miroir) => { if (miroir) { g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(s.c, -s.cx, y - s.cy, s.w, s.h); g.restore(); } else g.drawImage(s.c, x - s.cx, y - s.cy, s.w, s.h); };

  // Vignettes pour les boutons et l'accueil.
  function vignette(c, f, w, h, cx, cy) { const e = c.width / w, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.save(); g.scale(e, e); g.translate(cx, cy); f(g); g.restore(); }
  const vignetteTour = (c, t, n) => vignette(c, (g) => { TOUR[t](g, n); if (t === 'canon') { g.rotate(-.5); g.translate(0, -18); rect(g, -8, -7, 28, 14, 5, '#4a4757'); } }, 64, 64, 32, 52);

  global.Dessin = { decor, regler, perso, tour, tube, poser, vignetteTour, ENCRE, TOUR, PERSO, chateau };
})(globalThis);
