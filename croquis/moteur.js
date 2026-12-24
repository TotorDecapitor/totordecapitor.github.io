// Moteur de pinceaux, sans aucun accès à la page (il peut donc être testé seul avec Node).
// Un trait est d'abord posé dans une grille de nombres (« dépôt »), puis transformé en couleur :
// c'est ce qui permet au grain du papier de se remplir quand on appuie, sans marches ni bandes.
'use strict';
const Moteur = (() => {
  const borne = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const doux = (t) => t * t * (3 - 2 * t);
  const TUILE = 256;

  /* ---------- Textures (512 × 512, répétables) ---------- */
  const N = 512, MN = N - 1;
  function alea(graine) {
    let a = graine >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function texture(octaves, graine) {
    const h = alea(graine), s = new Float32Array(N * N);
    for (const [cases, poids] of octaves) {
      const g = new Float32Array(cases * cases).map(h), k = cases / N;
      for (let y = 0; y < N; y++) {
        const fy = y * k, y0 = fy | 0, ty = doux(fy - y0), l0 = y0 * cases, l1 = ((y0 + 1) % cases) * cases;
        for (let x = 0; x < N; x++) {
          const fx = x * k, x0 = fx | 0, x1 = (x0 + 1) % cases, tx = doux(fx - x0);
          const a = g[l0 + x0] + (g[l0 + x1] - g[l0 + x0]) * tx, b = g[l1 + x0] + (g[l1 + x1] - g[l1 + x0]) * tx;
          s[y * N + x] += (a + (b - a) * ty) * poids;
        }
      }
    }
    // Valeurs réparties uniformément entre 0 et 1 : les seuils du grain deviennent prévisibles.
    let min = Infinity, max = -Infinity;
    for (const v of s) { if (v < min) min = v; if (v > max) max = v; }
    const B = 4096, cumul = new Float32Array(B), e = (B - 1) / (max - min);
    for (const v of s) cumul[((v - min) * e) | 0]++;
    for (let i = 1; i < B; i++) cumul[i] += cumul[i - 1];
    for (let i = 0; i < s.length; i++) s[i] = cumul[((s[i] - min) * e) | 0] / s.length;
    return s;
  }
  let TX = null;
  const textures = () => TX || (TX = {
    papier: texture([[512, 1], [256, .8], [128, .35], [64, .15]], 11),
    toile: texture([[512, .6], [256, 1], [128, .7], [64, .4]], 23),
    tache: texture([[8, 1], [16, .8], [32, .55], [64, .35], [128, .15]], 37)
  });

  /* ---------- Outils ---------- */
  // p : pression 0–1 ; i : inclinaison (0 = crayon debout, 1 = couché)
  // L'ombrage ne commence que crayon nettement incliné (sous 40° environ), pas à la tenue normale.
  const couche = (i) => doux(borne((i - .55) / .3));
  const PINCEAUX = {
    crayon: { nom: 'Crayon', forme: 'tampon', durete: .45, pas: .1, flux: .55, grain: 'papier', force: .8, min: 2, max: 60, taille: 7, opacite: 1,
      rayon: (p, i) => (.6 + .4 * p) * (1 + 6 * couche(i)), cible: (p, i) => (.16 + .78 * Math.pow(p, .8)) * (1 - .22 * couche(i)), ratio: (i) => 1 - .45 * couche(i) },
    plume: { nom: 'Plume', forme: 'plein', min: 1, max: 80, taille: 9, opacite: 1, rayon: (p) => .1 + .9 * Math.pow(p, .9) },
    feutre: { nom: 'Feutre', forme: 'plein', min: 4, max: 140, taille: 34, opacite: .7, melange: 'multiply', rayon: (p) => .9 + .1 * p },
    pinceau: { nom: 'Pinceau', forme: 'poils', min: 4, max: 220, taille: 46, opacite: 1, rayon: (p) => .25 + .75 * p },
    aquarelle: { nom: 'Aquarelle', forme: 'eau', min: 8, max: 300, taille: 90, opacite: .85, melange: 'multiply', rayon: (p) => .35 + .65 * p },
    pastel: { nom: 'Pastel', forme: 'tampon', durete: .7, pas: .1, flux: .5, grain: 'toile', force: 1.1, min: 6, max: 200, taille: 38, opacite: 1,
      rayon: (p, i) => (.75 + .25 * p) * (1 + 1.6 * couche(i)), cible: (p) => .22 + .72 * p, ratio: (i) => 1 - .35 * couche(i) },
    aero: { nom: 'Aérographe', forme: 'tampon', durete: 0, pas: .07, flux: .1, fluxPression: true, min: 10, max: 400, taille: 130, opacite: .8,
      rayon: () => 1, cible: () => 1, ratio: () => 1 },
    gomme: { nom: 'Gomme', forme: 'plein', min: 4, max: 300, taille: 50, opacite: 1, gomme: true, rayon: (p) => .55 + .45 * p }
  };

  const POILS = 256;
  function poils(graine) {
    const h = alea(graine), n = 26, g = Array.from({ length: n + 2 }, h), t = new Float32Array(POILS);
    for (let i = 0; i < POILS; i++) { const f = i / POILS * n, k = f | 0; t[i] = g[k] + (g[k + 1] - g[k]) * doux(f - k); }
    return t;
  }

  /* ---------- Un trait ---------- */
  class Trait {
    constructor(l, h) {
      this.l = l; this.h = h; this.m = new Float32Array(l * h);
      this.nx = Math.ceil(l / TUILE); this.tuiles = new Set(); this.zone = null;
    }
    commencer(o, { taille, couleur, lissage = 0, graine = 1 }) {
      this.vider();
      this.o = o; this.T = taille; this.couleur = couleur; this.k = 1 - .93 * borne(lissage); this.tx = textures();
      this.poils = o.forme === 'poils' ? poils(graine) : null;
      this.brut = this.P = this.M = this.u = null; this.recents = []; this.reste = 0; this.dir = null;
    }
    // Efface seulement les tuiles touchées ; renvoie la zone à redessiner.
    vider() {
      let z = null;
      for (const c of this.tuiles) {
        const r = this.rectTuile(c);
        for (let y = r.y; y < r.y + r.h; y++) this.m.fill(0, y * this.l + r.x, y * this.l + r.x + r.l);
        z = union(z, r);
      }
      this.tuiles.clear(); this.zone = null;
      return z;
    }
    rectTuile(c) { return rectTuile(c, this.nx, this.l, this.h); }
    // Recadre une boîte dans la feuille et note qu'elle a changé.
    boite(x0, y0, x1, y1) {
      x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(this.l, Math.ceil(x1)); y1 = Math.min(this.h, Math.ceil(y1));
      if (!(x1 > x0 && y1 > y0)) return null;
      const z = { x: x0, y: y0, l: x1 - x0, h: y1 - y0 };
      this.zone = union(this.zone, z);
      for (let ty = (y0 / TUILE) | 0; ty <= ((y1 - 1) / TUILE | 0); ty++) for (let tx = (x0 / TUILE) | 0; tx <= ((x1 - 1) / TUILE | 0); tx++) this.tuiles.add(ty * this.nx + tx);
      return z;
    }
    prendreZone() { const z = this.zone; this.zone = null; return z; }

    point(b) {
      this.brut = b; this.recents.push(b); if (this.recents.length > 80) this.recents.shift();
      if (!this.P) { this.P = { ...b }; this.M = this.P; return; }
      const a = this.P, k = this.k;
      const q = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, p: a.p + (b.p - a.p) * Math.min(k, .6), i: a.i + (b.i - a.i) * .4, az: b.az };
      // Un crayon presque immobile envoie des points superposés : on ne garde que la pression.
      if (Math.hypot(q.x - a.x, q.y - a.y) < .35) { a.p = Math.max(a.p, q.p); return; }
      const mi = { x: (a.x + q.x) / 2, y: (a.y + q.y) / 2, p: (a.p + q.p) / 2, i: (a.i + q.i) / 2, az: q.az };
      this.courbe(this.M, a, mi); this.M = mi; this.P = q;
    }
    finir() {
      if (!this.P) return;
      if (!this.u && Math.hypot(this.P.x - this.M.x, this.P.y - this.M.y) < .01 && Math.hypot(this.brut.x - this.P.x, this.brut.y - this.P.y) < 1) {
        const c = { ...this.P, p: Math.max(this.P.p, .25) }; // simple point
        if (this.o.forme === 'tampon') for (let i = 0; i < 6; i++) this.poser(c); else this.segment(c, c);
        return;
      }
      // Avec le stabilisateur, le trait est en retard : il rejoint le crayon en suivant le chemin réellement tracé.
      if (this.k < 1) {
        const f = this.recents, P = this.P; let j = f.length - 1, min = Infinity;
        f.forEach((q, n) => { const d = Math.hypot(q.x - P.x, q.y - P.y); if (d <= min) { min = d; j = n; } });
        const suite = f.slice(j); suite.forEach((q, n) => { this.k = Math.max(this.k, (n + 1) / suite.length); this.point(q); });
      }
      this.courbe(this.M, this.P, this.P);
    }
    courbe(A, C, B) {
      const L = Math.hypot(C.x - A.x, C.y - A.y) + Math.hypot(B.x - C.x, B.y - C.y);
      const r = this.rayon(B), n = Math.max(1, Math.ceil(L / borne(r * .25, 1, 14)));
      if (!this.u) this.u = { ...A };
      for (let j = 1; j <= n; j++) {
        const t = j / n, a = (1 - t) * (1 - t), c = 2 * t * (1 - t), b = t * t;
        this.avancer({ x: a * A.x + c * C.x + b * B.x, y: a * A.y + c * C.y + b * B.y, p: a * A.p + c * C.p + b * B.p, i: a * A.i + c * C.i + b * B.i, az: B.az });
      }
    }
    rayon(q) { return Math.max(.4, this.T / 2 * this.o.rayon(q.p, q.i)); }
    avancer(q) {
      const u = this.u, d = Math.hypot(q.x - u.x, q.y - u.y);
      if (this.o.forme !== 'tampon') { if (d > 0) this.segment(u, q); this.u = q; return; }
      let s = this.reste;
      while (s <= d) {
        const t = d ? s / d : 0, c = { x: u.x + (q.x - u.x) * t, y: u.y + (q.y - u.y) * t, p: u.p + (q.p - u.p) * t, i: u.i + (q.i - u.i) * t, az: q.az };
        this.poser(c); s += Math.max(.5, this.rayon(c) * 2 * this.o.pas);
      }
      this.reste = s - d; this.u = q;
    }

    // Empreinte ronde ou ovale. Le dépôt tend vers « cible » sans la dépasser : c'est la pression qui fixe la noirceur.
    poser(q) {
      const o = this.o, r0 = this.rayon(q), r = Math.max(r0, 1), cible = o.cible(q.p, q.i) * (r0 / r), rt = o.ratio(q.i), dur = o.durete;
      const flux = o.fluxPression ? o.flux * (.1 + 1.3 * q.p * q.p) : o.flux;
      const z = this.boite(q.x - r - 1, q.y - r - 1, q.x + r + 1, q.y + r + 1); if (!z) return;
      const c = Math.cos(q.az || 0) / r, s = Math.sin(q.az || 0) / r, m = this.m;
      for (let y = z.y; y < z.y + z.h; y++) {
        const dy = y + .5 - q.y; let k = y * this.l + z.x;
        for (let x = z.x; x < z.x + z.l; x++, k++) {
          const dx = x + .5 - q.x, a = dx * c + dy * s, b = (dy * c - dx * s) / rt, d2 = a * a + b * b;
          if (d2 >= 1 || m[k] >= cible) continue;
          const d = Math.sqrt(d2), f = d <= dur ? 1 : 1 - doux((d - dur) / (1 - dur));
          m[k] += (cible - m[k]) * f * flux;
        }
      }
    }
    // Tronçon à bouts ronds, d'épaisseur variable. m = distance au bord + 1 (en pixels), sauf pour les poils (0–1).
    segment(a, b) {
      const ra = this.rayon(a), dr = this.rayon(b) - ra, R = Math.max(ra, ra + dr) + 1.5;
      const z = this.boite(Math.min(a.x, b.x) - R, Math.min(a.y, b.y) - R, Math.max(a.x, b.x) + R, Math.max(a.y, b.y) + R); if (!z) return;
      const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy, m = this.m, R2 = R * R, H = this.poils, tache = H && this.tx.tache;
      let nx = 0, ny = 1;
      if (H) {
        const L = Math.sqrt(L2) || 1, v = { x: dx / L, y: L2 ? dy / L : 0 };
        if (!this.dir) this.dir = L2 ? v : { x: 1, y: 0 };
        else if (L2) { const g = Math.min(1, .15 + L / (ra * 2)); this.dir.x += (v.x - this.dir.x) * g; this.dir.y += (v.y - this.dir.y) * g; }
        const D = Math.hypot(this.dir.x, this.dir.y) || 1; nx = -this.dir.y / D; ny = this.dir.x / D;
      }
      const charge = .42 + .85 * (a.p + b.p) / 2;
      for (let y = z.y; y < z.y + z.h; y++) {
        const py = y + .5 - a.y; let k = y * this.l + z.x;
        for (let x = z.x; x < z.x + z.l; x++, k++) {
          const px = x + .5 - a.x; let t = L2 ? (px * dx + py * dy) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = px - dx * t, ey = py - dy * t, d2 = ex * ex + ey * ey; if (d2 > R2) continue;
          const r = ra + dr * t, e = r - Math.sqrt(d2); if (e <= -1) continue;
          let v = e + 1;
          if (H) {
            const lat = borne((ex * nx + ey * ny) / r * .5 + .5, 0, .999), poil = H[(lat * POILS) | 0] * .75 + tache[((y & MN) << 9) | (x & MN)] * .25;
            v = borne(e / Math.min(2, r) + .5) * borne((charge - poil) * 5);
          }
          if (v > m[k]) m[k] = v;
        }
      }
    }

    // Couleur (RGBA, non prémultipliée) de la zone demandée.
    rendre(z) {
      const o = this.o, [R, V, B] = this.couleur, out = new Uint8ClampedArray(z.l * z.h * 4), m = this.m;
      const g = o.grain ? this.tx[o.grain] : null, F = o.force, tache = this.tx.tache, papier = this.tx.papier, eau = o.forme === 'eau', plein = o.forme === 'plein';
      const onde = Math.min(this.T * .1, 14), bordL = 2.5 + this.T * .025;
      let j = 0;
      for (let y = z.y; y < z.y + z.h; y++) {
        const ly = (y & MN) << 9; let k = y * this.l + z.x;
        for (let x = z.x; x < z.x + z.l; x++, k++, j += 4) {
          const v = m[k]; if (v <= 0) continue;
          const t = ly | (x & MN); let a;
          if (plein) a = v - .5;
          else if (eau) {
            const e = v - 1 - tache[t] * onde, bord = e > 0 ? Math.exp(-e / bordL) : 1;
            a = borne(e * .6 + .5) * (.34 + .34 * bord + (tache[((ly << 1) & 0x3fe00) | ((x + 137) & MN)] - .5) * .2 + (papier[t] - .5) * .1);
          } else if (g) a = v - F * g[t] * (1 - v);
          else a = v;
          if (a <= 0) continue;
          // Léger tramage : évite les bandes dans les dégradés très doux.
          out[j] = R; out[j + 1] = V; out[j + 2] = B; out[j + 3] = Math.floor(Math.min(1, a) * 255 + (plein ? .5 : papier[ly | ((x + 71) & MN)]));
        }
      }
      return out;
    }
  }

  /* ---------- Estompe : pousse et mélange la couleur déjà posée ---------- */
  class Estompe {
    constructor(data, l, h) { this.d = data; this.l = l; this.h = h; this.nx = Math.ceil(l / TUILE); this.avant = new Map(); this.zone = null; this.u = null; this.reste = 0; }
    point(b, taille, force, verrou) {
      const r = Math.max(2, taille / 2);
      if (!this.u) { this.u = b; this.r = Math.ceil(r); this.tampon = null; this.poser(b, r, 0, verrou); return; }
      const u = this.u, d = Math.hypot(b.x - u.x, b.y - u.y), pas = Math.max(1, r * .16); let s = this.reste;
      while (s <= d) { const t = d ? s / d : 0; this.poser({ x: u.x + (b.x - u.x) * t, y: u.y + (b.y - u.y) * t }, r, force * (.45 + .55 * b.p), verrou); s += pas; }
      this.reste = s - d; this.u = b;
    }
    poser(q, r, force, verrou) {
      const R = this.r, C = 2 * R + 1, cx = Math.round(q.x), cy = Math.round(q.y), premier = !this.tampon, D = this.d;
      const x0 = Math.max(0, cx - R), x1 = Math.min(this.l, cx + R + 1), y0 = Math.max(0, cy - R), y1 = Math.min(this.h, cy + R + 1);
      if (x1 <= x0 || y1 <= y0) return;
      const T = this.tampon || (this.tampon = new Float32Array(C * C * 4));
      if (premier) { // charge la couleur sous l'outil ; hors de la feuille, on prend celle du bord
        for (let j = 0, y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++, j += 4) {
          const k = (borne(y, 0, this.h - 1) * this.l + borne(x, 0, this.l - 1)) * 4, a = D[k + 3]; T[j] = D[k] * a / 255; T[j + 1] = D[k + 1] * a / 255; T[j + 2] = D[k + 2] * a / 255; T[j + 3] = a;
        }
        return;
      }
      {
        for (let ty = (y0 / TUILE) | 0; ty <= ((y1 - 1) / TUILE | 0); ty++) for (let tx = (x0 / TUILE) | 0; tx <= ((x1 - 1) / TUILE | 0); tx++) {
          const c = ty * this.nx + tx; if (!this.avant.has(c)) this.avant.set(c, extraire(D, 0, 0, this.l, rectTuile(c, this.nx, this.l, this.h)));
        }
        this.zone = union(this.zone, { x: x0, y: y0, l: x1 - x0, h: y1 - y0 });
      }
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const k = (y * this.l + x) * 4, j = ((y - cy + R) * C + x - cx + R) * 4, a = D[k + 3], pr = D[k] * a / 255, pv = D[k + 1] * a / 255, pb = D[k + 2] * a / 255;
        const d = Math.hypot(x - cx, y - cy) / r; if (d >= 1) continue;
        const w = force * (1 - doux(borne((d - .3) / .7)));
        const na = a + (T[j + 3] - a) * w, nr = pr + (T[j] - pr) * w, nv = pv + (T[j + 1] - pv) * w, nb = pb + (T[j + 2] - pb) * w;
        T[j] += (nr - T[j]) * .22; T[j + 1] += (nv - T[j + 1]) * .22; T[j + 2] += (nb - T[j + 2]) * .22; T[j + 3] += (na - T[j + 3]) * .22;
        if (na < .5) { if (!verrou) D[k + 3] = 0; continue; }
        const f = 255 / na; D[k] = nr * f; D[k + 1] = nv * f; D[k + 2] = nb * f; if (!verrou) D[k + 3] = na;
      }
    }
    prendreZone() { const z = this.zone; this.zone = null; return z; }
  }

  /* ---------- Pot de peinture ---------- */
  // Renvoie {masque, zone} : 1 = région de même couleur autour de (x, y), 2 = liseré à glisser sous le bord des traits.
  function remplir(d, l, h, x, y, tol = 40) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= l || y >= h) return null;
    const vu = new Uint8Array(l * h), k0 = (y * l + x) * 4, r = d[k0], v = d[k0 + 1], b = d[k0 + 2];
    const ok = (i) => { if (vu[i]) return false; const k = i * 4; return Math.abs(d[k] - r) <= tol && Math.abs(d[k + 1] - v) <= tol && Math.abs(d[k + 2] - b) <= tol; };
    const pile = [y * l + x]; let x0 = x, x1 = x, y0 = y, y1 = y;
    while (pile.length) {
      const i = pile.pop(); if (!ok(i)) continue;
      const deb = i - i % l, fin = deb + l - 1; let g = i, e = i;
      while (g > deb && ok(g - 1)) g--;
      while (e < fin && ok(e + 1)) e++;
      const ly = deb / l; if (g - deb < x0) x0 = g - deb; if (e - deb > x1) x1 = e - deb; if (ly < y0) y0 = ly; if (ly > y1) y1 = ly;
      vu.fill(1, g, e + 1);
      for (const dl of [-l, l]) {
        if (dl < 0 ? ly === 0 : ly === h - 1) continue;
        let dans = false;
        for (let j = g + dl; j <= e + dl; j++) { if (ok(j)) { if (!dans) { pile.push(j); dans = true; } } else dans = false; }
      }
    }
    const E = 3, Z = { x: Math.max(0, x0 - E), y: Math.max(0, y0 - E) }; Z.l = Math.min(l, x1 + E + 1) - Z.x; Z.h = Math.min(h, y1 + E + 1) - Z.y;
    // Le liseré monte vers le cœur du trait mais ne redescend pas de l'autre côté : il ne traverse pas les traits fins.
    const ecart = (i) => { const k = i * 4; return Math.abs(d[k] - r) + Math.abs(d[k + 1] - v) + Math.abs(d[k + 2] - b); };
    let src = vu;
    for (let n = 0; n < E; n++) {
      const dst = src.slice();
      for (let yy = Z.y; yy < Z.y + Z.h; yy++) for (let xx = Z.x; xx < Z.x + Z.l; xx++) {
        const i = yy * l + xx; if (src[i]) continue;
        const c = ecart(i), de = (q) => src[q] && (src[q] === 1 || ecart(q) <= c);
        if ((xx > 0 && de(i - 1)) || (xx < l - 1 && de(i + 1)) || (yy > 0 && de(i - l)) || (yy < h - 1 && de(i + l))) dst[i] = 2;
      }
      src = dst;
    }
    return { masque: src, zone: Z };
  }

  /* ---------- Formes : ligne ou ellipse reconnue quand on garde le crayon immobile ---------- */
  function reconnaitre(pts) {
    if (pts.length < 3) return null;
    const a = pts[0], b = pts[pts.length - 1]; let L = 0, cx = 0, cy = 0;
    const seg = [];
    for (let i = 1; i < pts.length; i++) { const s = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); L += s; seg.push(s); cx += s * (pts[i].x + pts[i - 1].x) / 2; cy += s * (pts[i].y + pts[i - 1].y) / 2; }
    if (!L) return null;
    const D = Math.hypot(b.x - a.x, b.y - a.y); cx /= L; cy /= L;
    if (D > L * .5) {
      let ecart = 0; for (const p of pts) ecart = Math.max(ecart, Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / D);
      return ecart < D * .12 ? { type: 'ligne' } : null;
    }
    if (D > L * .2) return null;
    let xx = 0, yy = 0, xy = 0;
    for (let i = 1; i < pts.length; i++) { const x = (pts[i].x + pts[i - 1].x) / 2 - cx, y = (pts[i].y + pts[i - 1].y) / 2 - cy, s = seg[i - 1] / L; xx += s * x * x; yy += s * y * y; xy += s * x * y; }
    const an = Math.atan2(2 * xy, xx - yy) / 2, m = (xx + yy) / 2, e = Math.hypot((xx - yy) / 2, xy);
    let ra = Math.sqrt(2 * (m + e)), rb = Math.sqrt(2 * Math.max(0, m - e));
    // Ces moyennes arrondissent trop les ellipses allongées : on ajuste les axes par moindres carrés (A·x² + B·y² = 1).
    { const c = Math.cos(an), s = Math.sin(an); let uu = 0, uv = 0, vv = 0, u1 = 0, v1 = 0;
      for (let i = 1; i < pts.length; i++) { const x = (pts[i].x + pts[i - 1].x) / 2 - cx, y = (pts[i].y + pts[i - 1].y) / 2 - cy, u = ((x * c + y * s) / ra) ** 2, v = ((y * c - x * s) / (rb || 1)) ** 2, w = seg[i - 1] / L; uu += w * u * u; uv += w * u * v; vv += w * v * v; u1 += w * u; v1 += w * v; }
      const det = uu * vv - uv * uv, A = (u1 * vv - v1 * uv) / det, B = (v1 * uu - u1 * uv) / det; if (det > 1e-6 && A > .2 && B > .2) { ra /= Math.sqrt(A); rb /= Math.sqrt(B); } }
    if (rb < ra * .12) return null;
    if (rb > ra * .85) ra = rb = (ra + rb) / 2; // presque rond : un vrai cercle
    // Un gribouillis fermé n'est pas une ellipse : le tracé doit suivre le contour, et n'en faire qu'un tour.
    let err = 0; const c = Math.cos(an), s = Math.sin(an);
    for (const p of pts) { const x = p.x - cx, y = p.y - cy; err += Math.abs(Math.hypot((x * c + y * s) / ra, (y * c - x * s) / rb) - 1); }
    const tour = Math.PI * (3 * (ra + rb) - Math.sqrt((3 * ra + rb) * (ra + 3 * rb)));
    return err / pts.length < .16 && L < tour * 1.4 ? { type: 'ellipse', cx, cy, ra, rb, an } : null;
  }

  /* ---------- Rectangles et tuiles ---------- */
  function union(a, b) {
    if (!a) return b && { ...b }; if (!b) return a;
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, l: Math.max(a.x + a.l, b.x + b.l) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }
  function rectTuile(c, nx, l, h) { const x = (c % nx) * TUILE, y = Math.floor(c / nx) * TUILE; return { x, y, l: Math.min(TUILE, l - x), h: Math.min(TUILE, h - y) }; }
  // Copie le rectangle r d'une image (dont le coin est en ox, oy) ; null si tout est transparent.
  function extraire(d, ox, oy, l, r) {
    const out = new Uint8ClampedArray(r.l * r.h * 4);
    for (let y = 0; y < r.h; y++) { const k = ((r.y - oy + y) * l + r.x - ox) * 4; out.set(d.subarray(k, k + r.l * 4), y * r.l * 4); }
    for (let i = 3; i < out.length; i += 4) if (out[i]) return out;
    return null;
  }

  return { PINCEAUX, Trait, Estompe, remplir, reconnaitre, union, rectTuile, extraire, borne, textures, TUILE };
})();
if (typeof module !== 'undefined') module.exports = Moteur;
