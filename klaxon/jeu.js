'use strict';
(() => {
  const K = window.KlaxonCoeur;
  const $ = (s) => document.querySelector(s);

  // ================================================================
  //  Réglages
  // ================================================================
  const COUL = ['#ff4757', '#3d7bfd', '#ffc42e', '#2ecc71', '#a55eea', '#ff8c32', '#19d3da', '#ff6bcb'];
  const RW = 1.2;    // largeur de la route
  const BD = 3.3;    // profondeur d'une place
  const BW = 1.15;   // largeur d'une place
  const PH = 0.85;   // quai
  const SP = 0.4;    // écart entre deux passagers
  const VL = 0.78;   // largeur d'un véhicule
  const RANG = 0.62; // écart entre deux rangs de la file
  const PRIX = { place: 100, grue: 150 };
  const ANG = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };
  const DV = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  const ASPHALTE = '#4d5366', PARKING = '#5a6175';
  const BRAVO = ['', '', 'Bien !', 'Super !', 'Génial !', 'Incroyable !', 'Légendaire !'];
  const TUTOS = {
    1: 'Touche le véhicule de la même couleur que le premier passager de la file.',
    2: 'Un véhicule bloqué klaxonne et revient : libère d\'abord le passage.',
    3: 'Seulement 5 places en haut. Ne les remplis pas avec des couleurs inutiles !',
    12: 'Nouveau : les véhicules gris cachent leur couleur jusqu\'à ce qu\'ils aient la voie libre.',
  };

  // ================================================================
  //  Sauvegarde
  // ================================================================
  const store = {
    get(k, d) { try { const v = localStorage.getItem('klaxon.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('klaxon.' + k, JSON.stringify(v)); } catch { /* navigation privée */ } },
  };
  const sav = Object.assign({ niveau: 1, pieces: 200, musique: true, sons: true }, store.get('etat', {}));
  const sauver = () => store.set('etat', sav);

  // ================================================================
  //  Audio : tout est synthétisé
  // ================================================================
  const A = {
    ctx: null, sfx: null, mus: null, bruit: null,
    init() {
      if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -12; comp.ratio.value = 4; comp.connect(c.destination);
      const m = c.createGain(); m.gain.value = 0.9; m.connect(comp);
      this.sfx = c.createGain(); this.sfx.connect(m);
      this.mus = c.createGain(); this.mus.connect(m);
      this.vol(true);
      const len = c.sampleRate;
      this.bruit = c.createBuffer(1, len, c.sampleRate);
      const d = this.bruit.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    },
    vol(direct) {
      if (!this.ctx) return;
      const s = sav.sons ? 0.6 : 0, m = sav.musique ? 0.2 : 0;
      if (direct) { this.sfx.gain.value = s; this.mus.gain.value = m; return; }
      const t = this.ctx.currentTime;
      this.sfx.gain.setTargetAtTime(s, t, 0.03);
      this.mus.gain.setTargetAtTime(m, t, 0.08);
    },
    ton(f, dur, o = {}) {
      const c = this.ctx;
      if (!c || (!o.music && !sav.sons)) return;
      const t = (o.at ?? c.currentTime) + (o.when || 0);
      const osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(f, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
      const v = o.vol ?? 0.2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + (o.attack ?? 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let n = osc;
      if (o.lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; n.connect(fl); n = fl; }
      n.connect(g); g.connect(o.music ? this.mus : this.sfx);
      osc.start(t); osc.stop(t + dur + 0.03);
    },
    souffle(dur, o = {}) {
      const c = this.ctx;
      if (!c || (!o.music && !sav.sons)) return;
      const t = (o.at ?? c.currentTime) + (o.when || 0);
      const s = c.createBufferSource(); s.buffer = this.bruit;
      const fl = c.createBiquadFilter(); fl.type = o.hp ? 'highpass' : 'lowpass'; fl.frequency.value = o.hp || o.lp || 1000;
      const g = c.createGain(); const v = o.vol ?? 0.2;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(fl); fl.connect(g); g.connect(o.music ? this.mus : this.sfx);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
    },
  };
  const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SON = {
    vroum() { A.ton(80, 0.4, { type: 'sawtooth', vol: 0.09, to: 240, lp: 700 }); A.souffle(0.28, { lp: 500, vol: 0.1 }); },
    klaxon() { [0, 0.17].forEach((w) => { A.ton(370, 0.13, { type: 'square', vol: 0.08, lp: 1800, when: w }); A.ton(466, 0.13, { type: 'square', vol: 0.06, lp: 1800, when: w }); }); },
    choc() { A.ton(130, 0.14, { vol: 0.45, to: 55 }); A.souffle(0.1, { lp: 700, vol: 0.2 }); },
    frein() { A.souffle(0.14, { hp: 3000, vol: 0.04 }); A.ton(220, 0.08, { vol: 0.08, to: 160 }); },
    monte(k) { const f = 480 * Math.pow(2, k * 1.1); A.ton(f, 0.08, { vol: 0.16, to: f * 1.12 }); },
    complet() {
      [0, 4, 7, 12].forEach((s, i) => A.ton(mf(72 + s), 0.16, { type: 'triangle', vol: 0.13, when: i * 0.055 }));
      A.ton(523, 0.09, { type: 'square', vol: 0.035, lp: 2500, when: 0.26 }); A.ton(659, 0.12, { type: 'square', vol: 0.035, lp: 2500, when: 0.36 });
    },
    plein() { A.ton(190, 0.18, { type: 'square', vol: 0.07, lp: 800 }); A.ton(150, 0.26, { type: 'square', vol: 0.07, lp: 800, when: 0.13 }); },
    piece() { A.ton(1568, 0.07, { type: 'square', vol: 0.045, lp: 5000 }); A.ton(2093, 0.14, { type: 'square', vol: 0.045, lp: 5000, when: 0.06 }); },
    revele() { [0, 7, 12, 19].forEach((s, i) => A.ton(mf(79 + s), 0.12, { type: 'triangle', vol: 0.08, when: i * 0.045 })); },
    place() { [0, 5, 9, 12, 17].forEach((s, i) => A.ton(mf(67 + s), 0.14, { type: 'triangle', vol: 0.1, when: i * 0.05 })); },
    grue() { A.ton(180, 0.8, { type: 'sawtooth', vol: 0.05, to: 420, lp: 900 }); A.ton(90, 0.8, { type: 'square', vol: 0.025, lp: 400 }); },
    gagne() { [[0, 0], [4, 0.1], [7, 0.2], [12, 0.3], [7, 0.45], [12, 0.55], [16, 0.65]].forEach(([s, w]) => A.ton(mf(72 + s), 0.25, { type: 'square', vol: 0.06, lp: 3000, when: w })); },
    perdu() { [7, 6, 5, 4].forEach((s, i) => A.ton(mf(55 + s), i === 3 ? 0.6 : 0.22, { type: 'sawtooth', vol: 0.08, lp: 1100, when: i * 0.22 })); },
    clic() { A.ton(700, 0.04, { type: 'triangle', vol: 0.08 }); },
  };

  // Musique originale : Do – La m – Fa – Sol, mélodie une fois sur deux
  const ACCORDS = [[48, [64, 67, 72]], [45, [64, 69, 72]], [41, [65, 69, 72]], [43, [62, 67, 71]]];
  const MELODIE = (() => {
    const mesures = [
      [[76, 2], [79, 2], [81, 1], [79, 1], [76, 2]],
      [[72, 2], [76, 2], [74, 1], [72, 1], [69, 2]],
      [[77, 2], [81, 2], [79, 1], [77, 1], [74, 2]],
      [[79, 3], [76, 1], [74, 2], [71, 2]],
      [[76, 1], [79, 1], [84, 2], [81, 1], [79, 1], [76, 2]],
      [[81, 2], [79, 1], [76, 1], [72, 2], [74, 2]],
      [[77, 1], [81, 1], [79, 1], [77, 1], [76, 2], [74, 2]],
      [[74, 2], [76, 2], [79, 4]],
    ];
    const m = {};
    mesures.forEach((b, i) => { let s = i * 8; for (const [n, d] of b) { m[s] = [n, d]; s += d; } });
    return m;
  })();
  const Musique = {
    on: false, pas: 0, t: 0, timer: null,
    start() {
      if (!A.ctx || this.on) return;
      this.on = true; this.t = A.ctx.currentTime + 0.1;
      this.timer = setInterval(() => this.tick(), 30);
    },
    stop() { this.on = false; clearInterval(this.timer); },
    tick() {
      const dur = 60 / 108 / 2;
      if (this.t < A.ctx.currentTime) this.t = A.ctx.currentTime + 0.02; // après un blocage, on ne rejoue pas les notes en retard
      while (this.t < A.ctx.currentTime + 0.15) { this.jouer(this.pas, this.t, dur); this.t += dur; this.pas++; }
    },
    jouer(p, t, dur) {
      if (!sav.musique) return;
      const cyc = p % 128, mesure = Math.floor(cyc / 8), s = cyc % 8;
      const [basse, acc] = ACCORDS[mesure % 4];
      const o = { music: true, at: t };
      if (s === 0 || s === 4) { A.ton(mf(basse), dur * 1.8, { ...o, type: 'triangle', vol: 0.22 }); A.ton(120, 0.12, { ...o, vol: 0.22, to: 50 }); }
      if (s === 6) A.ton(mf(basse + 7), dur * 0.9, { ...o, type: 'triangle', vol: 0.14 });
      if (s === 2 || s === 6) acc.forEach((n, i) => A.ton(mf(n), dur * 1.4, { ...o, vol: 0.055, when: i * 0.012 }));
      A.souffle(0.04, { ...o, hp: 6500, vol: s % 2 ? 0.045 : 0.022 });
      if (cyc >= 64) {
        const m = MELODIE[cyc - 64];
        if (m) { A.ton(mf(m[0]), dur * m[1] * 0.9, { ...o, type: 'triangle', vol: 0.11 }); A.ton(mf(m[0] + 12), dur * 0.5, { ...o, vol: 0.025 }); }
      }
    },
  };
  function vibrer(p) { if (navigator.vibrate && matchMedia('(pointer: coarse)').matches) try { navigator.vibrate(p); } catch { /* */ } }

  // ================================================================
  //  Outils
  // ================================================================
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeIO = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  function angleVers(a, b, k) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * k;
  }
  function teinte(hex, t) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255, m = t > 0 ? 255 : 0, k = Math.abs(t);
    return `rgb(${Math.round(r + (m - r) * k)},${Math.round(g + (m - g) * k)},${Math.round(b + (m - b) * k)})`;
  }
  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function prepChemin(pts) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    return { pts, cum, len: cum[cum.length - 1] };
  }
  function pointA(ch, d) {
    const { pts, cum } = ch;
    if (pts.length < 2) return { x: pts[0].x, y: pts[0].y, a: 0 };
    d = clamp(d, 0, ch.len);
    let i = 1;
    while (i < pts.length - 1 && cum[i] < d) i++;
    const a = pts[i - 1], b = pts[i];
    const t = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1e-6);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2 };
  }
  function nettoyer(pts) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i], q = out[out.length - 1];
      if (Math.hypot(p.x - q.x, p.y - q.y) > 0.01) out.push(p);
    }
    return out;
  }
  function arrondir(pts, rayon) {
    pts = nettoyer(pts);
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], p = pts[i], b = pts[i + 1];
      const da = Math.hypot(p.x - a.x, p.y - a.y), db = Math.hypot(b.x - p.x, b.y - p.y);
      const r = Math.min(rayon, da / 2, db / 2);
      const croix = (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x);
      if (r < 0.02 || Math.abs(croix) < 1e-6) { out.push(p); continue; }
      const p1 = { x: p.x + ((a.x - p.x) / da) * r, y: p.y + ((a.y - p.y) / da) * r };
      const p2 = { x: p.x + ((b.x - p.x) / db) * r, y: p.y + ((b.y - p.y) / db) * r };
      out.push(p1);
      for (let k = 1; k < 6; k++) {
        const t = k / 6, m = 1 - t;
        out.push({ x: m * m * p1.x + 2 * m * t * p.x + t * t * p2.x, y: m * m * p1.y + 2 * m * t * p.y + t * t * p2.y });
      }
      out.push(p2);
    }
    out.push(pts[pts.length - 1]);
    return nettoyer(out);
  }

  // ================================================================
  //  Partie
  // ================================================================
  let J = null;            // partie en cours
  let etat = 'titre';      // titre | jeu | pause | gagne | perdu
  let vitesse = 1;         // accéléré pour les tests
  const scene = $('#scene'), cv = $('#c'), ctx = cv.getContext('2d');
  const decor = document.createElement('canvas'), dctx = decor.getContext('2d');
  let DPR = 1, CW = 1, CH = 1, u = 30, ox = 0, oy = 0;
  let sale = true, tFin = 0; // sale : à redessiner même si le jeu est arrêté ; tFin : temps écoulé depuis la fin
  const X = (x) => ox + x * u, Y = (y) => oy + y * u;

  function demarrer(n) {
    const niv = K.niveau(n), p = niv.params;
    J = {
      n, niv, p, C: p.cols, R: p.rows, S: p.places,
      veh: niv.vehicules.map((v) => ({
        ...v, etat: 'parking', montes: 0, reserves: 0, pos: { x: 0, y: 0, a: ANG[v.dir] },
        secousse: 0, revele: 0, rebond: 0, baie: -1, partDans: null,
      })),
      grille: Array.from({ length: p.rows }, () => Array(p.cols).fill(-1)),
      file: niv.file.map((c, i) => ({ c, d: i * SP })),
      total: niv.file.length, embarques: 0,
      baies: Array(7).fill(-1), ordre: [], marcheurs: [],
      cdEmb: 0, tBloque: 0, tGagne: 0, grue: false, serie: 0, tSerie: -9, temps: 0, inactif: 0, indice: null,
      alerte: 0, fx: { parts: [], pops: [] }, cible: null, premierCoup: false,
    };
    for (const V of J.veh) for (const [x, y] of K.cases(V)) J.grille[y][x] = V.id;
    calculerQ();
    J.g = construireGeo();
    layout();
    for (const V of J.veh) V.pos = centreParking(V);
    majMysteres(true);
    if (n === 1) J.cible = cibleTuto();
    majHud(true);
  }

  function calculerQ() {
    const r = scene.getBoundingClientRect();
    const Wd = Math.max(J.C + 2 * RW + 0.6, 7 * BW + 0.5);
    const Hfix = PH + BD + RW + J.R + RW + 0.3;
    const uw = (Math.max(200, r.width) - 8) / Wd;
    J.Q = clamp((Math.max(300, r.height) - 8) / uw - Hfix, 2.4, 4.2);
  }

  function construireGeo() {
    const C = J.C, R = J.R, g = {};
    g.Wd = Math.max(C + 2 * RW + 0.6, 7 * BW + 0.5);
    g.Q = J.Q;
    g.YB0 = g.Q + PH;
    g.yTop = g.YB0 + BD + RW / 2;
    g.Y0 = g.YB0 + BD + RW;
    g.yBot = g.Y0 + R + RW / 2;
    g.Hd = g.Y0 + R + RW + 0.3;
    g.X0 = (g.Wd - C) / 2;
    g.xL = g.X0 - RW / 2;
    g.xR = g.X0 + C + RW / 2;
    g.F = { x: g.Wd / 2, y: g.Q + PH * 0.55 };
    g.baieX = (i) => g.Wd / 2 + (i - 3) * BW;
    // File d'attente en serpentin, comme à l'aéroport
    const rangs = [];
    for (let y = g.Q - 0.36; y >= 0.34; y -= RANG) rangs.push(y);
    if (!rangs.length) rangs.push(0.4);
    const xa = 0.42, xb = g.Wd - 0.42;
    const pts = [{ x: g.F.x, y: g.F.y }, { x: g.F.x, y: rangs[0] }, { x: xa, y: rangs[0] }];
    for (let k = 1; k < rangs.length; k++) {
      const bout = k % 2 === 1 ? xa : xb;
      pts.push({ x: bout, y: rangs[k] });
      pts.push({ x: bout === xa ? xb : xa, y: rangs[k] });
    }
    g.file = prepChemin(arrondir(pts, 0.24));
    g.cordes = [];
    const yq = rangs[0] + RANG / 2;
    g.cordes.push({ x1: xa - 0.2, x2: g.F.x - 0.45, y: yq }, { x1: g.F.x + 0.45, x2: xb + 0.2, y: yq });
    for (let k = 0; k < rangs.length - 1; k++) {
      const y = (rangs[k] + rangs[k + 1]) / 2;
      if (k % 2 === 0) g.cordes.push({ x1: xa + 0.5, x2: xb + 0.2, y });
      else g.cordes.push({ x1: xa - 0.2, x2: xb - 0.5, y });
    }
    return g;
  }

  // ------- positions
  function centreParking(V) {
    const g = J.g, h = V.dir === 'left' || V.dir === 'right';
    return { x: g.X0 + V.x + (h ? V.len / 2 : 0.5), y: g.Y0 + V.y + (h ? 0.5 : V.len / 2), a: ANG[V.dir] };
  }
  const echelleBaie = (V) => Math.min(1, (BD - 0.34) / (V.len - 0.2));
  function posBaie(V, i) { const s = echelleBaie(V); return { x: J.g.baieX(i), y: J.g.YB0 + 0.16 + ((V.len - 0.2) * s) / 2, a: 0 }; }
  function porte(V) { return { x: J.g.baieX(V.baie), y: J.g.YB0 + 0.45 }; }
  function baiesActives() { return J.S >= 7 ? [0, 1, 2, 3, 4, 5, 6] : J.S === 6 ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]; }
  const prochaineBaie = () => (J.S === 5 ? 6 : J.S === 6 ? 0 : -1);
  function baieLibre() { for (const i of baiesActives()) if (J.baies[i] < 0) return i; return -1; }

  function cheminVersBaie(V, i) {
    const g = J.g, c = centreParking(V), bx = g.baieX(i), fin = posBaie(V, i);
    const pts = [{ x: c.x, y: c.y }];
    if (V.dir === 'up') pts.push({ x: c.x, y: g.yTop });
    else if (V.dir === 'left') { pts.push({ x: g.xL, y: c.y }, { x: g.xL, y: g.yTop }); }
    else if (V.dir === 'right') { pts.push({ x: g.xR, y: c.y }, { x: g.xR, y: g.yTop }); }
    else {
      const gauche = Math.abs(c.x - g.xL) + Math.abs(bx - g.xL) <= Math.abs(c.x - g.xR) + Math.abs(bx - g.xR);
      const xs = gauche ? g.xL : g.xR;
      pts.push({ x: c.x, y: g.yBot }, { x: xs, y: g.yBot }, { x: xs, y: g.yTop });
    }
    pts.push({ x: bx, y: g.yTop }, { x: fin.x, y: fin.y });
    return prepChemin(arrondir(pts, 0.55));
  }

  function premierBloqueur(V) {
    const ch = K.chemin(V, J.C, J.R);
    for (let k = 0; k < ch.length; k++) {
      const id = J.grille[ch[k][1]][ch[k][0]];
      if (id >= 0) return { V: J.veh[id], dist: k };
    }
    return null;
  }
  function liberer(V) { for (const [x, y] of K.cases(V)) J.grille[y][x] = -1; }
  function peutMonter(c) {
    for (const id of J.ordre) {
      const V = J.veh[id];
      if ((V.etat === 'route' || V.etat === 'grue' || V.etat === 'gare') && V.couleur === c && V.montes + V.reserves < V.cap) return true;
    }
    return false;
  }

  // ------- actions
  function vehiculeA(wx, wy) {
    const g = J.g;
    let best = null, bd = Infinity;
    for (const V of J.veh) {
      if (V.etat !== 'parking' && V.etat !== 'heurt') continue;
      const h = V.dir === 'left' || V.dir === 'right';
      const x0 = g.X0 + V.x - 0.08, y0 = g.Y0 + V.y - 0.08, w = (h ? V.len : 1) + 0.16, hh = (h ? 1 : V.len) + 0.16;
      if (wx >= x0 && wx <= x0 + w && wy >= y0 && wy <= y0 + hh) {
        const c = centreParking(V), d = Math.hypot(c.x - wx, c.y - wy);
        if (d < bd) { bd = d; best = V; }
      }
    }
    return best;
  }

  function toucher(wx, wy) {
    if (etat !== 'jeu' || !J) return;
    const g = J.g;
    const pb = prochaineBaie();
    if (pb >= 0 && wy >= g.YB0 && wy <= g.YB0 + BD && Math.abs(wx - g.baieX(pb)) <= BW / 2) { acheterPlace(); return; }
    const V = vehiculeA(wx, wy);
    if (!V) return;
    J.inactif = 0; J.indice = null;
    if (J.grue) { lancerGrue(V); return; }
    if (V.etat !== 'parking') return;
    const b = premierBloqueur(V);
    if (b) { heurter(V, b); return; }
    const i = baieLibre();
    if (i < 0) { V.secousse = 0.35; SON.plein(); toast('Toutes les places sont prises !'); vibrer(25); return; }
    envoyer(V, i);
  }

  function envoyer(V, i) {
    liberer(V);
    V.etat = 'route'; V.baie = i; J.baies[i] = V.id; J.ordre.push(V.id);
    V.ch = cheminVersBaie(V, i); V.d = 0; V.v = 0;
    SON.vroum(); vibrer(8);
    fumee(V);
    majMysteres(false);
    if (!J.premierCoup) {
      J.premierCoup = true; J.cible = null;
      if (J.n === 1) bulle('Bravo ! Les passagers montent tout seuls. Continue !', 3500);
      else if (TUTOS[J.n]) bulle(null);
    }
  }

  function heurter(V, b) {
    V.etat = 'heurt';
    V.h = { t: 0, dist: b.dist + 0.07, B: b.V, choc: false, t1: 0.07 + 0.045 * b.dist };
  }

  function lancerGrue(V) {
    if (V.etat !== 'parking') return;
    const i = baieLibre();
    if (i < 0) { toast('Il faut une place libre pour la grue'); SON.plein(); return; }
    if (sav.pieces < PRIX.grue) { toast('Pas assez de pièces'); SON.plein(); return; }
    depenser(PRIX.grue);
    J.grue = false; bulle(null);
    liberer(V);
    if (V.mystere) { V.mystere = false; V.revele = 0.5; }
    V.etat = 'grue'; V.baie = i; J.baies[i] = V.id; J.ordre.push(V.id);
    V.gr = { t: 0, de: { ...V.pos }, vers: posBaie(V, i) };
    SON.grue(); vibrer(15);
    majMysteres(false);
    J.premierCoup = true; J.cible = null;
  }

  function basculerGrue() {
    if (etat !== 'jeu') return;
    A.init();
    if (J.grue) { J.grue = false; bulle(null); majBonus(); return; }
    if (baieLibre() < 0) { toast('Il faut une place libre pour la grue'); SON.plein(); return; }
    if (sav.pieces < PRIX.grue) { toast('Pas assez de pièces (' + PRIX.grue + ')'); SON.plein(); return; }
    if (!J.veh.some((V) => V.etat === 'parking')) return;
    J.grue = true; SON.clic();
    bulle('Grue prête : touche n\'importe quel véhicule, même bloqué.');
    majBonus();
  }

  function acheterPlace() {
    if (!J) return;
    A.init();
    if (J.S >= 7) { toast('Maximum : 7 places'); return; }
    if (sav.pieces < PRIX.place) { toast('Pas assez de pièces (' + PRIX.place + ')'); SON.plein(); return; }
    depenser(PRIX.place);
    const i = prochaineBaie();
    J.S++;
    dessinerDecor();
    etincelles({ x: J.g.baieX(i), y: J.g.YB0 + BD / 2 }, '#2ecc71', 22);
    popup('+1 place', J.g.baieX(i), J.g.YB0 + BD / 2, { coul: '#2ecc71', taille: 0.5 });
    SON.place(); vibrer(15);
    if (etat === 'perdu') { cacherEcrans(); etat = 'jeu'; J.fini = false; J.tBloque = 0; J.alerte = 0; if (sav.musique) Musique.start(); }
  }

  function depenser(n) { sav.pieces -= n; sauver(); majHud(); bumpOr(); }

  function majMysteres(silence) {
    for (const V of J.veh) {
      if (V.mystere && V.etat === 'parking' && !premierBloqueur(V)) {
        V.mystere = false;
        if (!silence) { V.revele = 0.5; SON.revele(); etincelles(V.pos, COUL[V.couleur], 14); }
      }
    }
  }

  function arriver(V) {
    V.etat = 'gare'; V.pos = posBaie(V, V.baie); V.rebond = 0.2;
    SON.frein();
  }

  function plein(V) {
    V.partDans = 0.3;
    J.serie = J.temps - J.tSerie < 3.5 ? J.serie + 1 : 1;
    J.tSerie = J.temps;
    const x = J.g.baieX(V.baie), y = J.g.YB0 + 0.9;
    popup('Complet !', x, y, { coul: '#fff', fond: COUL[V.couleur], taille: 0.36 });
    if (J.serie >= 2) popup(BRAVO[Math.min(J.serie, BRAVO.length - 1)], J.g.Wd / 2, J.g.YB0 + BD * 0.55, { coul: '#ffc42e', taille: 0.8, vie: 1.2 });
    confettis(x, J.g.YB0 + 1.2, COUL[V.couleur], 16);
    SON.complet(); vibrer(12);
  }

  // ================================================================
  //  Mise à jour
  // ================================================================
  function update(dt) {
    if (!J) return;
    if (etat !== 'jeu' && etat !== 'gagne' && etat !== 'perdu') return;
    J.temps += dt;
    majVehicules(dt);
    majFile(dt);
    if (etat === 'jeu') majEmbarquement(dt);
    majMarcheurs(dt);
    majFx(dt);
    if (J.alerte > 0) J.alerte = Math.max(0, J.alerte - dt * 0.6);
    if (etat === 'jeu') { verifierFin(dt); majIndice(dt); }
    majBonus();
  }

  function majVehicules(dt) {
    const g = J.g;
    for (const V of J.veh) {
      if (V.secousse > 0) V.secousse = Math.max(0, V.secousse - dt);
      if (V.revele > 0) V.revele = Math.max(0, V.revele - dt);
      if (V.rebond > 0) V.rebond = Math.max(0, V.rebond - dt);
      switch (V.etat) {
        case 'parking': V.pos = centreParking(V); break;
        case 'heurt': {
          const h = V.h; h.t += dt;
          let off;
          if (h.t < h.t1) off = h.dist * Math.pow(h.t / h.t1, 2);
          else {
            if (!h.choc) {
              h.choc = true; h.B.secousse = 0.32; V.secousse = 0.12;
              SON.choc(); SON.klaxon(); vibrer(30);
              const c = centreParking(V), [dx, dy] = DV[V.dir];
              popup('!', c.x + dx * (V.len / 2 + h.dist), c.y + dy * (V.len / 2 + h.dist) - 0.2, { type: 'alerte', vie: 0.8 });
            }
            const k = Math.min(1, (h.t - h.t1) / 0.32);
            off = h.dist * (1 - easeOut(k));
            if (k >= 1) { V.etat = 'parking'; off = 0; }
          }
          const c = centreParking(V), [dx, dy] = DV[V.dir];
          V.pos = { x: c.x + dx * off, y: c.y + dy * off, a: c.a };
          break;
        }
        case 'route': {
          V.v = Math.min(V.v + 34 * dt, 13);
          const reste = V.ch.len - V.d;
          V.v = Math.min(V.v, Math.sqrt(2 * 26 * Math.max(0, reste)) + 0.8);
          V.d += V.v * dt;
          if (V.d >= V.ch.len) { arriver(V); break; }
          const pt = pointA(V.ch, V.d);
          V.pos = { x: pt.x, y: pt.y, a: angleVers(V.pos.a, pt.a, Math.min(1, dt * 18)) };
          break;
        }
        case 'grue': {
          const gr = V.gr; gr.t += dt / 1.0;
          const k = easeIO(Math.min(1, gr.t));
          V.pos = { x: lerp(gr.de.x, gr.vers.x, k), y: lerp(gr.de.y, gr.vers.y, k), a: angleVers(gr.de.a, 0, k) };
          if (gr.t >= 1) arriver(V);
          break;
        }
        case 'gare':
          if (V.partDans != null) {
            V.partDans -= dt;
            if (V.partDans <= 0) {
              V.partDans = null; V.etat = 'sortie';
              const bx = g.baieX(V.baie);
              V.so = { t: 0, de: { ...V.pos }, ctrl: { x: bx, y: g.yTop }, vers: { x: bx - 0.75, y: g.yTop }, libre: false };
              SON.vroum();
            }
          }
          break;
        case 'sortie': {
          const so = V.so; so.t += dt / 0.55;
          const k = easeIO(Math.min(1, so.t)), m = 1 - k;
          V.pos = {
            x: m * m * so.de.x + 2 * m * k * so.ctrl.x + k * k * so.vers.x,
            y: m * m * so.de.y + 2 * m * k * so.ctrl.y + k * k * so.vers.y,
            a: (Math.PI / 2) * k,
          };
          if (!so.libre && so.t >= 0.6) { so.libre = true; J.baies[V.baie] = -1; }
          if (so.t >= 1) { V.etat = 'fuite'; V.v = 3; }
          break;
        }
        case 'fuite':
          V.v = Math.min(V.v + 30 * dt, 15);
          V.pos.x += V.v * dt;
          if (X(V.pos.x) - 2.5 * u > CW) V.etat = 'parti';
          break;
      }
    }
  }

  function majFile(dt) {
    for (let i = 0; i < J.file.length; i++) {
      const p = J.file[i], td = i * SP;
      if (p.d > td) p.d = Math.max(td, p.d - (4.5 + (p.d - td) * 4) * dt);
    }
  }

  function majEmbarquement(dt) {
    J.cdEmb -= dt;
    let n = 0;
    while (J.cdEmb <= 0 && J.file.length && n++ < 6) {
      const p = J.file[0];
      if (p.d > 0.22) return;
      let cible = null;
      for (const id of J.ordre) {
        const V = J.veh[id];
        if ((V.etat === 'route' || V.etat === 'grue' || V.etat === 'gare') && V.couleur === p.c && V.montes + V.reserves < V.cap) { cible = V; break; }
      }
      if (!cible || cible.etat !== 'gare' || cible.partDans != null) return;
      J.file.shift();
      cible.reserves++;
      const de = pointA(J.g.file, p.d), vers = porte(cible);
      const dist = Math.hypot(vers.x - de.x, vers.y - de.y);
      J.marcheurs.push({ c: p.c, x0: de.x, y0: de.y, x1: vers.x, y1: vers.y, t: 0, dur: 0.14 + dist * 0.05, V: cible });
      J.cdEmb += 0.075;
      J.inactif = 0;
    }
    if (J.cdEmb < 0) J.cdEmb = 0;
  }

  function majMarcheurs(dt) {
    for (const w of J.marcheurs) {
      w.t += dt / w.dur;
      if (w.t >= 1) {
        const V = w.V;
        V.reserves--; V.montes++; J.embarques++;
        V.rebond = 0.12;
        SON.monte(V.montes / V.cap);
        if (V.montes === V.cap) plein(V);
        majHud();
      }
    }
    J.marcheurs = J.marcheurs.filter((w) => w.t < 1);
  }

  function verifierFin(dt) {
    if (!J.file.length) {
      if (!J.marcheurs.length && J.veh.every((V) => V.etat === 'fuite' || V.etat === 'parti' || V.etat === 'sortie')) {
        J.tGagne += dt;
        if (J.tGagne > 0.35) gagner();
      }
      return;
    }
    const bouge = J.marcheurs.length || J.veh.some((V) => V.etat === 'route' || V.etat === 'grue' || V.etat === 'sortie' || V.partDans != null);
    if (!bouge && baieLibre() < 0 && !peutMonter(J.file[0].c) && J.file[0].d <= 0.25) {
      J.tBloque += dt;
      if (J.tBloque > 0.6) perdre();
    } else J.tBloque = 0;
  }

  function majIndice(dt) {
    if (J.n > 6 || J.grue) return;
    const bouge = J.marcheurs.length || J.veh.some((V) => V.etat === 'route' || V.etat === 'grue');
    if (bouge) { J.inactif = 0; return; }
    J.inactif += dt;
    if (J.inactif > 7 && !J.indice) {
      const dans = new Set(J.veh.filter((V) => V.etat === 'parking' || V.etat === 'heurt').map((V) => V.id));
      const libres = J.veh.filter((V) => dans.has(V.id) && !premierBloqueur(V));
      if (!libres.length || !J.file.length) return;
      const s = { file: J.file.map((p) => p.c), q: 0, veh: J.veh, dansParking: dans, grille: J.grille, C: J.C, R: J.R };
      const v = K.strategies.malin(libres, s);
      if (v) J.indice = v.id;
    }
  }

  function gagner() {
    etat = 'gagne'; J.fini = true;
    const gain = J.p.dur ? 60 : 25;
    J.gain = gain;
    sav.niveau = J.n + 1; sav.pieces += gain; sauver();
    SON.gagne(); vibrer([20, 40, 20]);
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * J.g.Wd;
      J.fx.parts.push({ type: 'conf', x, y: -1 - Math.random() * 3, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, g: 3, vie: 3 + Math.random(), max: 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, coul: COUL[Math.floor(Math.random() * COUL.length)], taille: 0.12 + Math.random() * 0.1 });
    }
    setTimeout(() => {
      if (etat !== 'gagne') return;
      $('#g-texte').textContent = 'Niveau ' + J.n + ' réussi' + (J.p.dur ? ' (difficile !)' : '');
      $('#g-gain').textContent = '+' + gain;
      montrer('#ov-gagne');
      SON.piece();
      majHud();
      setTimeout(() => K.niveau(sav.niveau), 400); // prépare le niveau suivant
    }, 1000);
  }

  function perdre() {
    etat = 'perdu'; J.alerte = 1; J.fini = true;
    Musique.stop();
    SON.perdu(); vibrer([40, 60, 40]);
    setTimeout(() => {
      if (etat !== 'perdu') return;
      const ok = J.S < 7;
      const b = $('#b-continuer');
      b.style.display = ok ? '' : 'none';
      b.classList.toggle('off', sav.pieces < PRIX.place);
      montrer('#ov-perdu');
    }, 900);
  }

  // ================================================================
  //  Effets
  // ================================================================
  function majFx(dt) {
    for (const p of J.fx.parts) {
      p.vie -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; p.rot += (p.vr || 0) * dt;
      if (p.type === 'fumee') { p.taille += dt * 0.7; p.vx *= 0.96; p.vy *= 0.96; }
    }
    J.fx.parts = J.fx.parts.filter((p) => p.vie > 0);
    for (const p of J.fx.pops) p.age += dt;
    J.fx.pops = J.fx.pops.filter((p) => p.age < p.vie);
  }
  function confettis(x, y, coul, n) {
    for (let i = 0; i < n; i++) {
      J.fx.parts.push({
        type: 'conf', x, y, vx: (Math.random() - 0.5) * 7, vy: -3 - Math.random() * 4, g: 12, vie: 0.8 + Math.random() * 0.6, max: 1.4,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, coul: Math.random() < 0.6 ? coul : '#ffffff', taille: 0.1 + Math.random() * 0.08,
      });
    }
  }
  function fumee(V) {
    const [dx, dy] = DV[V.dir];
    for (let i = 0; i < 5; i++) {
      J.fx.parts.push({
        type: 'fumee', x: V.pos.x - dx * V.len * 0.45 + (Math.random() - 0.5) * 0.4, y: V.pos.y - dy * V.len * 0.45 + (Math.random() - 0.5) * 0.4,
        vx: -dx * (0.5 + Math.random()) + (Math.random() - 0.5) * 0.6, vy: -dy * (0.5 + Math.random()) + (Math.random() - 0.5) * 0.6,
        vie: 0.45 + Math.random() * 0.25, max: 0.7, taille: 0.12 + Math.random() * 0.1, rot: 0,
      });
    }
  }
  function etincelles(pos, coul, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 3;
      J.fx.parts.push({ type: 'etin', x: pos.x, y: pos.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vie: 0.5 + Math.random() * 0.3, max: 0.8, coul, taille: 0.08 + Math.random() * 0.06, rot: 0 });
    }
  }
  function popup(texte, x, y, o = {}) {
    J.fx.pops.push({ texte, x, y, age: 0, vie: o.vie || 1, coul: o.coul || '#fff', fond: o.fond, taille: o.taille || 0.5, type: o.type });
  }

  // ================================================================
  //  Rendu
  // ================================================================
  function layout() {
    const r = scene.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2); // au-delà de 2, plus lent sans différence visible
    CW = Math.max(1, r.width); CH = Math.max(1, r.height);
    cv.width = Math.round(CW * DPR); cv.height = Math.round(CH * DPR);
    if (!J) return;
    const g = J.g;
    u = Math.max(8, Math.min((CW - 8) / g.Wd, (CH - 8) / g.Hd));
    ox = (CW - g.Wd * u) / 2;
    oy = Math.max(4, (CH - g.Hd * u) / 2);
    scene.style.setProperty('--y-toast', Math.round(Y(g.YB0 + BD * 0.45)) + 'px');
    sprites.clear(); spritesP.clear();
    dessinerDecor();
  }

  function dessinerDecor() {
    sale = true;
    if (!J) return;
    decor.width = cv.width; decor.height = cv.height;
    const c = dctx, g = J.g, C = J.C, R = J.R;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    const r = K.rng(J.n * 977 + 3);
    // herbe
    c.fillStyle = '#7fcb6a'; c.fillRect(0, 0, CW, CH);
    for (let i = 0, n = Math.floor((CW * CH) / 650); i < n; i++) {
      c.fillStyle = r() < 0.55 ? 'rgba(40,110,30,.10)' : 'rgba(255,255,255,.10)';
      const s = 1.5 + r() * 3.5;
      c.beginPath(); c.ellipse(r() * CW, r() * CH, s * 1.4, s, 0, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0, n = Math.floor((CW * CH) / 5000); i < n; i++) {
      const x = r() * CW, y = r() * CH, s = Math.max(1.2, 0.045 * u);
      c.fillStyle = ['#ffffff', '#ffe066', '#ff9ecb', '#c9b6ff'][Math.floor(r() * 4)];
      for (let k = 0; k < 5; k++) { const a = k * 1.2566; c.beginPath(); c.arc(x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.8, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#ffb300'; c.beginPath(); c.arc(x, y, s * 0.6, 0, Math.PI * 2); c.fill();
    }
    // arbres dans les marges
    const gx = X(g.X0 - RW) - 0.3 * u, dx = X(g.X0 + C + RW) + 0.3 * u, top = Y(g.Y0 - 0.2);
    const arbres = [];
    for (const [a, b] of [[0, gx], [dx, CW]]) {
      if (b - a < 1.1 * u) continue;
      const n = Math.floor(((b - a) * (CH - top)) / (1.6 * u * 1.6 * u));
      for (let i = 0; i < n; i++) arbres.push({ x: a + 0.5 * u + r() * Math.max(0, b - a - u), y: top + 0.5 * u + r() * (CH - top - 0.5 * u), s: (0.42 + r() * 0.3) * u });
    }
    arbres.sort((p, q) => p.y - q.y);
    for (const t of arbres) {
      c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.ellipse(t.x + t.s * 0.2, t.y + t.s * 0.35, t.s, t.s * 0.7, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3f9a45'; c.beginPath(); c.arc(t.x, t.y, t.s, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#58b85a'; c.beginPath(); c.arc(t.x - t.s * 0.25, t.y - t.s * 0.25, t.s * 0.65, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.arc(t.x - t.s * 0.4, t.y - t.s * 0.4, t.s * 0.25, 0, Math.PI * 2); c.fill();
    }
    // place pavée + quai
    const yQ = Y(g.YB0);
    c.fillStyle = '#efe4cf'; c.fillRect(0, 0, CW, yQ);
    c.strokeStyle = 'rgba(150,125,90,.16)'; c.lineWidth = 1;
    const pas = 0.62 * u;
    c.beginPath();
    for (let x = ((X(0) % pas) + pas) % pas; x < CW; x += pas) { c.moveTo(x, 0); c.lineTo(x, yQ); }
    for (let y = yQ; y > 0; y -= pas) { c.moveTo(0, y); c.lineTo(CW, y); }
    c.stroke();
    c.fillStyle = '#ffd43b'; c.fillRect(0, yQ - 0.2 * u, CW, 0.13 * u);
    c.fillStyle = 'rgba(190,140,0,.35)';
    for (let x = ((X(0) % (0.2 * u)) + 0.2 * u) % (0.2 * u); x < CW; x += 0.2 * u) { c.beginPath(); c.arc(x, yQ - 0.135 * u, 0.025 * u, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#d9cbb0'; c.fillRect(0, yQ - 0.07 * u, CW, 0.07 * u);
    // cordons de la file
    for (const k of g.cordes) cordon(c, X(k.x1), X(k.x2), Y(k.y));
    // places
    const bx0 = X(g.Wd / 2 - 3.5 * BW), bx1 = X(g.Wd / 2 + 3.5 * BW);
    c.fillStyle = ASPHALTE; c.fillRect(bx0, yQ, bx1 - bx0, BD * u + 2);
    const act = baiesActives(), pb = prochaineBaie();
    for (let i = 0; i < 7; i++) {
      const x = X(g.baieX(i) - BW / 2);
      if (act.includes(i)) {
        c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(x + 2, yQ + 2, BW * u - 4, BD * u - 4);
        c.fillStyle = '#ffd43b'; rr(c, X(g.baieX(i) - 0.32), Y(g.YB0 + 0.08), 0.64 * u, 0.06 * u, 0.03 * u); c.fill();
      } else {
        c.fillStyle = 'rgba(20,22,30,.35)'; c.fillRect(x, yQ, BW * u, BD * u);
        if (i !== pb) cadenas(c, X(g.baieX(i)), Y(g.YB0 + BD / 2), 0.3 * u);
      }
    }
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = Math.max(1, 0.06 * u);
    for (let i = 0; i <= 7; i++) {
      const x = X(g.Wd / 2 + (i - 3.5) * BW);
      c.beginPath(); c.moveTo(x, Y(g.YB0 + 0.1)); c.lineTo(x, Y(g.YB0 + BD - 0.08)); c.stroke();
    }
    if (pb >= 0) {
      const x = X(g.baieX(pb)), y = Y(g.YB0 + BD / 2);
      c.setLineDash([0.12 * u, 0.1 * u]); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = Math.max(1, 0.04 * u);
      rr(c, X(g.baieX(pb) - BW / 2) + 0.1 * u, yQ + 0.12 * u, BW * u - 0.2 * u, BD * u - 0.24 * u, 0.12 * u); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#2ecc71'; c.beginPath(); c.arc(x, y - 0.2 * u, 0.3 * u, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 0.08 * u; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - 0.14 * u, y - 0.2 * u); c.lineTo(x + 0.14 * u, y - 0.2 * u); c.moveTo(x, y - 0.34 * u); c.lineTo(x, y - 0.06 * u); c.stroke();
      c.font = `700 ${0.3 * u}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(x - 0.26 * u, y + 0.35 * u, 0.1 * u, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.fillText(String(PRIX.place), x + 0.1 * u, y + 0.36 * u);
    }
    // routes
    c.fillStyle = ASPHALTE;
    c.fillRect(0, Y(g.YB0 + BD), CW, RW * u + 1);
    const L = X(g.X0 - RW), Rx = X(g.X0 + C + RW), T = Y(g.Y0) - 1, B = Y(g.Y0 + R + RW), rad = RW * u;
    c.beginPath(); c.moveTo(L, T); c.lineTo(Rx, T); c.lineTo(Rx, B - rad); c.quadraticCurveTo(Rx, B, Rx - rad, B);
    c.lineTo(L + rad, B); c.quadraticCurveTo(L, B, L, B - rad); c.closePath(); c.fill();
    // bordures
    c.strokeStyle = '#e3e6ec'; c.lineWidth = Math.max(1.5, 0.08 * u);
    c.beginPath(); c.moveTo(L, Y(g.Y0)); c.lineTo(L, B - rad); c.quadraticCurveTo(L, B, L + rad, B); c.lineTo(Rx - rad, B); c.quadraticCurveTo(Rx, B, Rx, B - rad); c.lineTo(Rx, Y(g.Y0)); c.stroke();
    c.beginPath(); c.moveTo(0, Y(g.Y0)); c.lineTo(L, Y(g.Y0)); c.moveTo(Rx, Y(g.Y0)); c.lineTo(CW, Y(g.Y0)); c.stroke();
    c.beginPath(); c.moveTo(0, Y(g.YB0 + BD)); c.lineTo(bx0, Y(g.YB0 + BD)); c.moveTo(bx1, Y(g.YB0 + BD)); c.lineTo(CW, Y(g.YB0 + BD)); c.stroke();
    // parking
    c.fillStyle = PARKING; rr(c, X(g.X0), Y(g.Y0), C * u, R * u, 0.12 * u); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.09)'; c.lineWidth = 1;
    c.beginPath();
    for (let x = 1; x < C; x++) { c.moveTo(X(g.X0 + x), Y(g.Y0) + 3); c.lineTo(X(g.X0 + x), Y(g.Y0 + R) - 3); }
    for (let y = 1; y < R; y++) { c.moveTo(X(g.X0) + 3, Y(g.Y0 + y)); c.lineTo(X(g.X0 + C) - 3, Y(g.Y0 + y)); }
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = Math.max(1, 0.05 * u);
    rr(c, X(g.X0), Y(g.Y0), C * u, R * u, 0.12 * u); c.stroke();
    // marquage des voies
    c.setLineDash([0.3 * u, 0.28 * u]); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = Math.max(1, 0.05 * u);
    c.beginPath(); c.moveTo(0, Y(g.yTop)); c.lineTo(CW, Y(g.yTop)); c.stroke();
    const xl = X(g.xL), xr = X(g.xR), yb = Y(g.yBot), r5 = 0.5 * u;
    c.beginPath(); c.moveTo(xl, Y(g.yTop + 0.5)); c.lineTo(xl, yb - r5); c.quadraticCurveTo(xl, yb, xl + r5, yb); c.lineTo(xr - r5, yb);
    c.quadraticCurveTo(xr, yb, xr, yb - r5); c.lineTo(xr, Y(g.yTop + 0.5)); c.stroke();
    c.setLineDash([]);
  }
  function cordon(c, x1, x2, y) {
    const n = Math.max(1, Math.round((x2 - x1) / (1.7 * u)));
    const pts = [];
    for (let i = 0; i <= n; i++) pts.push(x1 + ((x2 - x1) * i) / n);
    c.strokeStyle = '#d64545'; c.lineWidth = Math.max(1.5, 0.07 * u); c.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      c.beginPath(); c.moveTo(pts[i], y - 0.16 * u);
      c.quadraticCurveTo((pts[i] + pts[i + 1]) / 2, y - 0.02 * u, pts[i + 1], y - 0.16 * u); c.stroke();
    }
    for (const x of pts) {
      c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.ellipse(x + 0.03 * u, y + 0.02 * u, 0.09 * u, 0.04 * u, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#5a6072'; rr(c, x - 0.035 * u, y - 0.2 * u, 0.07 * u, 0.22 * u, 0.03 * u); c.fill();
      c.fillStyle = '#d3d7e0'; c.beginPath(); c.arc(x, y - 0.2 * u, 0.06 * u, 0, Math.PI * 2); c.fill();
    }
  }
  function cadenas(c, x, y, s) {
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = s * 0.16;
    c.beginPath(); c.arc(x, y - s * 0.15, s * 0.28, Math.PI, 0); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.45)'; rr(c, x - s * 0.4, y - s * 0.15, s * 0.8, s * 0.6, s * 0.1); c.fill();
  }

  // ------- sprites
  const sprites = new Map(), spritesP = new Map();
  function spriteV(V, garee) {
    const len = V.len, coul = COUL[V.couleur], myst = V.mystere;
    const key = len + '|' + coul + '|' + (myst ? 1 : 0) + '|' + (garee ? V.montes : 'f');
    let s = sprites.get(key);
    if (s) return s;
    const pad = 0.1 * u, w = VL * u, h = (len - 0.2) * u;
    const cw = w + 2 * pad, ch = h + 2 * pad;
    const cvs = document.createElement('canvas');
    cvs.width = Math.ceil(cw * DPR); cvs.height = Math.ceil(ch * DPR);
    const c = cvs.getContext('2d');
    c.scale(DPR, DPR); c.translate(pad, pad);
    const base = myst ? '#a7adbd' : coul, bus = len >= 3;
    // roues
    c.fillStyle = '#20232f';
    const axes = len >= 4 ? [0.16, 0.5, 0.85] : len === 3 ? [0.2, 0.8] : [0.24, 0.77];
    for (const k of axes) {
      rr(c, -0.07 * u, k * h - 0.14 * u, 0.2 * u, 0.28 * u, 0.06 * u); c.fill();
      rr(c, w - 0.13 * u, k * h - 0.14 * u, 0.2 * u, 0.28 * u, 0.06 * u); c.fill();
    }
    // carrosserie
    const gr = c.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, teinte(base, -0.25)); gr.addColorStop(0.2, base); gr.addColorStop(0.5, teinte(base, 0.14));
    gr.addColorStop(0.8, base); gr.addColorStop(1, teinte(base, -0.28));
    rr(c, 0, 0, w, h, bus ? 0.16 * u : 0.26 * u); c.fillStyle = gr; c.fill();
    c.lineWidth = Math.max(1, 0.04 * u); c.strokeStyle = teinte(base, -0.4); c.stroke();
    // pare-brise
    const vitre = c.createLinearGradient(0, 0, 0, 0.6 * u);
    vitre.addColorStop(0, '#6b80a8'); vitre.addColorStop(1, '#263049');
    const pbY = bus ? 0.08 * u : 0.3 * u, pbH = bus ? 0.27 * u : 0.25 * u;
    rr(c, 0.09 * u, pbY, w - 0.18 * u, pbH, 0.08 * u); c.fillStyle = vitre; c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)';
    c.beginPath(); c.moveTo(0.2 * u, pbY + pbH - 0.03 * u); c.lineTo(0.32 * u, pbY + 0.03 * u); c.lineTo(0.42 * u, pbY + 0.03 * u); c.lineTo(0.3 * u, pbY + pbH - 0.03 * u); c.fill();
    // toit
    const tY = pbY + pbH + 0.05 * u, tB = h - (bus ? 0.12 * u : 0.36 * u);
    if (bus) {
      c.fillStyle = '#2f3a57';
      rr(c, 0.05 * u, tY, 0.1 * u, tB - tY, 0.04 * u); c.fill();
      rr(c, w - 0.15 * u, tY, 0.1 * u, tB - tY, 0.04 * u); c.fill();
      c.fillStyle = base;
      for (let y = tY + 0.32 * u; y < tB - 0.15 * u; y += 0.34 * u) { c.fillRect(0.05 * u, y, 0.1 * u, 0.05 * u); c.fillRect(w - 0.15 * u, y, 0.1 * u, 0.05 * u); }
    }
    rr(c, bus ? 0.17 * u : 0.11 * u, tY, w - (bus ? 0.34 : 0.22) * u, tB - tY, 0.1 * u);
    c.fillStyle = teinte(base, 0.2); c.fill();
    if (!bus) { rr(c, 0.13 * u, tB + 0.04 * u, w - 0.26 * u, 0.15 * u, 0.05 * u); c.fillStyle = vitre; c.fill(); }
    // phares et feux
    c.fillStyle = '#fff6c7';
    rr(c, 0.07 * u, 0.025 * u, 0.17 * u, 0.08 * u, 0.04 * u); c.fill();
    rr(c, w - 0.24 * u, 0.025 * u, 0.17 * u, 0.08 * u, 0.04 * u); c.fill();
    c.fillStyle = '#ff5b5b';
    rr(c, 0.07 * u, h - 0.09 * u, 0.15 * u, 0.06 * u, 0.03 * u); c.fill();
    rr(c, w - 0.22 * u, h - 0.09 * u, 0.15 * u, 0.06 * u, 0.03 * u); c.fill();
    // flèche (parking) ou sièges (place) : dessinés une fois, pas à chaque image
    c.translate(w / 2, h / 2);
    if (garee) sieges(c, V); else fleche(c, V);
    s = { cv: cvs, w: cw, h: ch };
    sprites.set(key, s);
    return s;
  }
  function spriteP(ci) {
    let s = spritesP.get(ci);
    if (s) return s;
    const coul = COUL[ci], w = 0.52 * u, h = 0.74 * u;
    const cvs = document.createElement('canvas');
    cvs.width = Math.ceil(w * DPR); cvs.height = Math.ceil(h * DPR);
    const c = cvs.getContext('2d');
    c.scale(DPR, DPR);
    const cx = w / 2;
    c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(cx, h - 0.06 * u, 0.18 * u, 0.06 * u, 0, 0, Math.PI * 2); c.fill();
    const gb = c.createLinearGradient(0, h - 0.42 * u, 0, h - 0.06 * u);
    gb.addColorStop(0, teinte(coul, 0.18)); gb.addColorStop(1, teinte(coul, -0.18));
    c.lineWidth = Math.max(1, 0.025 * u); c.strokeStyle = teinte(coul, -0.42);
    rr(c, cx - 0.16 * u, h - 0.42 * u, 0.32 * u, 0.36 * u, 0.13 * u); c.fillStyle = gb; c.fill(); c.stroke();
    c.beginPath(); c.arc(cx, h - 0.5 * u, 0.14 * u, 0, Math.PI * 2); c.fillStyle = teinte(coul, 0.3); c.fill(); c.stroke();
    if (u > 18) {
      c.fillStyle = '#23283a';
      c.beginPath(); c.arc(cx - 0.05 * u, h - 0.49 * u, 0.021 * u, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(cx + 0.05 * u, h - 0.49 * u, 0.021 * u, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(cx - 0.05 * u, h - 0.57 * u, 0.04 * u, 0, Math.PI * 2); c.fill();
    s = { cv: cvs, w, h };
    spritesP.set(ci, s);
    return s;
  }
  function perso(ci, x, y, sc = 1, alpha = 1) {
    const s = spriteP(ci);
    if (alpha < 1) ctx.globalAlpha = Math.max(0, alpha);
    ctx.drawImage(s.cv, X(x) - (s.w * sc) / 2, Y(y) - (s.h - 0.03 * u) * sc, s.w * sc, s.h * sc);
    ctx.globalAlpha = 1;
  }

  function fleche(c, V) {
    const L = (V.mystere ? 0.42 : V.len >= 3 ? 0.62 : 0.5) * u, hw = 0.2 * u, sw = 0.075 * u, hh = 0.24 * u;
    const y0 = V.mystere ? (V.len >= 3 ? -0.2 : -0.12) * u : 0.05 * u;
    c.beginPath();
    c.moveTo(0, y0 - L / 2); c.lineTo(hw, y0 - L / 2 + hh); c.lineTo(sw, y0 - L / 2 + hh); c.lineTo(sw, y0 + L / 2);
    c.lineTo(-sw, y0 + L / 2); c.lineTo(-sw, y0 - L / 2 + hh); c.lineTo(-hw, y0 - L / 2 + hh); c.closePath();
    c.fillStyle = '#fff'; c.fill();
    c.lineWidth = Math.max(1, 0.035 * u); c.strokeStyle = 'rgba(0,0,0,.35)'; c.stroke();
  }
  function sieges(c, V) {
    const L = (V.len - 0.2) * u, w = VL * u;
    const top = -L / 2 + (V.len >= 3 ? 0.42 : 0.58) * u, bot = L / 2 - 0.14 * u;
    const x0 = -w / 2 + 0.12 * u, pw = w - 0.24 * u, ph = bot - top;
    rr(c, x0, top, pw, ph, 0.09 * u); c.fillStyle = '#f6f2e8'; c.fill();
    c.lineWidth = Math.max(1, 0.03 * u); c.strokeStyle = 'rgba(0,0,0,.18)'; c.stroke();
    const rangs = V.cap / 2, cell = ph / rangs, ray = Math.min(pw / 4, cell / 2) * 0.8;
    const coul = COUL[V.couleur];
    for (let k = 0; k < V.cap; k++) {
      const cx = x0 + pw * (k % 2 ? 0.74 : 0.26), cy = top + cell * (Math.floor(k / 2) + 0.5);
      c.beginPath(); c.arc(cx, cy, ray, 0, Math.PI * 2);
      if (k < V.montes) {
        c.fillStyle = coul; c.fill(); c.strokeStyle = teinte(coul, -0.4); c.stroke();
        c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(cx - ray * 0.3, cy - ray * 0.3, ray * 0.3, 0, Math.PI * 2); c.fill();
      } else { c.fillStyle = 'rgba(70,75,95,.16)'; c.fill(); }
    }
  }
  function dessinerVehicule(V) {
    const sp = spriteV(V, V.etat !== 'parking' && V.etat !== 'heurt');
    let s = 1, lift = 0;
    if (V.etat === 'route') s = lerp(1, echelleBaie(V), clamp((V.d - (V.ch.len - 1.8)) / 1.8, 0, 1));
    else if (V.etat === 'gare' || V.etat === 'sortie' || V.etat === 'fuite') s = echelleBaie(V);
    else if (V.etat === 'grue') { s = lerp(1, echelleBaie(V), easeIO(Math.min(1, V.gr.t))); lift = Math.sin(Math.PI * Math.min(1, V.gr.t)); }
    const { x, y, a } = V.pos;
    let jx = 0, jy = 0;
    if (V.secousse > 0) { const k = V.secousse * 0.3 * u; jx = (Math.random() - 0.5) * k; jy = (Math.random() - 0.5) * k; }
    const pop = V.revele > 0 ? 1 + 0.22 * Math.sin((1 - V.revele / 0.5) * Math.PI) : 1;
    const rb = V.rebond > 0 ? Math.sin((V.rebond / 0.2) * Math.PI) : 0;
    const sc = s * pop * (1 + 0.22 * lift);
    const w = VL * u, h = (V.len - 0.2) * u;
    ctx.save();
    ctx.translate(X(x) + (0.05 + 0.6 * lift) * u, Y(y) + (0.08 + 0.9 * lift) * u); ctx.rotate(a); ctx.scale(sc, sc);
    rr(ctx, -w / 2, -h / 2, w, h, 0.24 * u); ctx.fillStyle = `rgba(0,0,0,${0.24 - 0.1 * lift})`; ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(X(x) + jx, Y(y) + jy); ctx.rotate(a); ctx.scale(sc * (1 + 0.05 * rb), sc * (1 - 0.06 * rb));
    ctx.drawImage(sp.cv, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
    if (V.mystere) {
      // le point d'interrogation reste toujours à l'endroit
      ctx.translate(0, (V.len >= 3 ? 0.55 : 0.34) * u); ctx.rotate(-a);
      ctx.font = `700 ${0.36 * u}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 0.08 * u; ctx.lineJoin = 'round'; ctx.strokeStyle = '#5b6274'; ctx.strokeText('?', 0, 0);
      ctx.fillStyle = '#fff'; ctx.fillText('?', 0, 0);
    }
    ctx.restore();
    if (V.etat === 'grue') {
      ctx.strokeStyle = '#2d3142'; ctx.lineWidth = Math.max(2, 0.06 * u);
      ctx.beginPath(); ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x), -10); ctx.stroke();
      ctx.fillStyle = '#ffc42e'; ctx.strokeStyle = '#2d3142'; ctx.lineWidth = Math.max(1, 0.03 * u);
      rr(ctx, X(x) - 0.14 * u, Y(y) - 0.14 * u, 0.28 * u, 0.28 * u, 0.06 * u); ctx.fill(); ctx.stroke();
    }
  }

  function dessinerFile() {
    const ch = J.g.file, n = J.file.length;
    let dernier = -1;
    for (let i = n - 1; i >= 0; i--) {
      const p = J.file[i];
      if (p.d > ch.len) continue;
      if (dernier < 0) dernier = i;
      const pt = pointA(ch, p.d);
      const marche = p.d - i * SP > 0.02;
      const saut = marche ? Math.abs(Math.sin(J.temps * 16 + i * 1.7)) * 0.07 : 0;
      perso(p.c, pt.x, pt.y - saut, 1, Math.min(1, (ch.len - p.d) / 0.5 + 0.15));
    }
    if (n > dernier + 1) {
      const fin = ch.pts[ch.pts.length - 1], txt = '+' + (n - dernier - 1);
      const x = X(clamp(fin.x, 0.6, J.g.Wd - 0.6)), y = Y(fin.y) - 0.35 * u;
      ctx.font = `700 ${0.32 * u}px Fredoka, sans-serif`;
      const tw = ctx.measureText(txt).width + 0.3 * u;
      ctx.fillStyle = 'rgba(35,40,58,.85)'; rr(ctx, x - tw / 2, y - 0.22 * u, tw, 0.44 * u, 0.22 * u); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x, y + 0.01 * u);
    }
    // bulle du premier passager quand il attend
    if (n && J.file[0].d <= 0.3 && !peutMonter(J.file[0].c) && etat === 'jeu') {
      const pt = pointA(ch, J.file[0].d);
      const bx = X(pt.x + 0.62), by = Y(pt.y - 0.86) + Math.sin(J.temps * 5) * 0.04 * u;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.15)'; ctx.lineWidth = 1;
      rr(ctx, bx - 0.36 * u, by - 0.24 * u, 0.72 * u, 0.48 * u, 0.16 * u); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 0.26 * u, by + 0.18 * u); ctx.lineTo(bx - 0.38 * u, by + 0.42 * u); ctx.lineTo(bx - 0.08 * u, by + 0.22 * u); ctx.fill();
      ctx.fillStyle = COUL[J.file[0].c]; rr(ctx, bx - 0.24 * u, by - 0.11 * u, 0.48 * u, 0.22 * u, 0.08 * u); ctx.fill();
      ctx.fillStyle = '#2b3550'; rr(ctx, bx + 0.04 * u, by - 0.07 * u, 0.12 * u, 0.14 * u, 0.03 * u); ctx.fill();
      ctx.fillStyle = '#20232f'; ctx.fillRect(bx - 0.16 * u, by + 0.1 * u, 0.1 * u, 0.04 * u); ctx.fillRect(bx + 0.06 * u, by + 0.1 * u, 0.1 * u, 0.04 * u);
    }
  }

  function dessinerFx() {
    for (const p of J.fx.parts) {
      const a = Math.min(1, p.vie / (p.max * 0.5));
      ctx.globalAlpha = Math.max(0, a);
      if (p.type === 'conf') {
        ctx.save(); ctx.translate(X(p.x), Y(p.y)); ctx.rotate(p.rot);
        ctx.fillStyle = p.coul; ctx.fillRect(-p.taille * u / 2, -p.taille * u / 4, p.taille * u, p.taille * u / 2);
        ctx.restore();
      } else if (p.type === 'fumee') {
        ctx.globalAlpha = Math.max(0, a * 0.5); ctx.fillStyle = '#e9edf3';
        ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p.taille * u, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = p.coul; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p.taille * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p.taille * u * 0.45, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of J.fx.pops) {
      const k = p.age / p.vie;
      const sc = k < 0.15 ? 0.5 + (k / 0.15) * 0.6 : k < 0.25 ? 1.1 - ((k - 0.15) / 0.1) * 0.1 : 1;
      const al = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      const x = X(p.x), y = Y(p.y) - k * 0.7 * u;
      ctx.globalAlpha = al;
      if (p.type === 'alerte') {
        const r = 0.26 * u * sc;
        ctx.fillStyle = '#ff4757'; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, 0.05 * u);
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = `700 ${r * 1.4}px Fredoka, sans-serif`; ctx.fillText('!', x, y + r * 0.05);
      } else {
        const fs = p.taille * u * sc;
        ctx.font = `700 ${fs}px Fredoka, sans-serif`;
        if (p.fond) {
          const tw = ctx.measureText(p.texte).width + fs * 0.8;
          ctx.fillStyle = p.fond; rr(ctx, x - tw / 2, y - fs * 0.7, tw, fs * 1.4, fs * 0.7); ctx.fill();
          ctx.fillStyle = p.coul; ctx.fillText(p.texte, x, y + fs * 0.04);
        } else {
          ctx.lineWidth = Math.max(3, fs * 0.22); ctx.lineJoin = 'round'; ctx.strokeStyle = '#23283a';
          ctx.strokeText(p.texte, x, y); ctx.fillStyle = p.coul; ctx.fillText(p.texte, x, y);
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  function anneau(V, coul, avecFleche = true) {
    const c = centreParking(V), h = V.dir === 'left' || V.dir === 'right';
    const w = (h ? V.len : 1) * u, hh = (h ? 1 : V.len) * u;
    const k = (Math.sin(J.temps * 6) + 1) / 2;
    ctx.strokeStyle = coul; ctx.lineWidth = Math.max(2, 0.08 * u);
    ctx.globalAlpha = 0.5 + 0.5 * k;
    rr(ctx, X(c.x) - w / 2 - 0.08 * u - k * 0.06 * u, Y(c.y) - hh / 2 - 0.08 * u - k * 0.06 * u, w + 0.16 * u + k * 0.12 * u, hh + 0.16 * u + k * 0.12 * u, 0.25 * u);
    ctx.stroke(); ctx.globalAlpha = 1;
    if (!avecFleche) return;
    // flèche qui rebondit
    const bx = X(c.x), by = Y(c.y) - hh / 2 - 0.45 * u - k * 0.18 * u;
    ctx.fillStyle = coul; ctx.strokeStyle = '#23283a'; ctx.lineWidth = Math.max(1, 0.04 * u);
    ctx.beginPath(); ctx.moveTo(bx, by + 0.25 * u); ctx.lineTo(bx - 0.2 * u, by); ctx.lineTo(bx - 0.08 * u, by); ctx.lineTo(bx - 0.08 * u, by - 0.22 * u);
    ctx.lineTo(bx + 0.08 * u, by - 0.22 * u); ctx.lineTo(bx + 0.08 * u, by); ctx.lineTo(bx + 0.2 * u, by); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (!J) { ctx.fillStyle = '#7fcb6a'; ctx.fillRect(0, 0, CW, CH); return; }
    ctx.drawImage(decor, 0, 0, CW, CH);
    if (J.alerte > 0) {
      ctx.fillStyle = `rgba(255,60,70,${0.35 * J.alerte * (0.6 + 0.4 * Math.sin(J.temps * 14))})`;
      ctx.fillRect(X(J.g.Wd / 2 - 3.5 * BW), Y(J.g.YB0), 7 * BW * u, BD * u);
    }
    dessinerFile();
    for (const V of J.veh) if (V.etat === 'parking' || V.etat === 'heurt') dessinerVehicule(V);
    if (J.grue) for (const V of J.veh) if (V.etat === 'parking') anneau(V, 'rgba(255,196,46,.9)', false);
    for (const V of J.veh) if (V.etat === 'gare' || V.etat === 'sortie') dessinerVehicule(V);
    for (const V of J.veh) if (V.etat === 'fuite' || V.etat === 'route') dessinerVehicule(V);
    for (const w of J.marcheurs) {
      const k = Math.min(1, w.t);
      const x = lerp(w.x0, w.x1, k), y = lerp(w.y0, w.y1, k) - Math.sin(Math.PI * k) * 0.45;
      perso(w.c, x, y, k > 0.7 ? 1 - (k - 0.7) * 1.8 : 1, 1);
    }
    for (const V of J.veh) if (V.etat === 'grue') dessinerVehicule(V);
    if (etat === 'jeu') {
      const cib = J.cible != null ? J.veh[J.cible] : J.indice != null ? J.veh[J.indice] : null;
      if (cib && cib.etat === 'parking') anneau(cib, '#ffffff');
    }
    dessinerFx();
  }

  // ================================================================
  //  Interface
  // ================================================================
  const hudCache = {};
  function setTxt(sel, v) { if (hudCache[sel] !== v) { hudCache[sel] = v; $(sel).textContent = v; } }
  function majHud(force) {
    if (!J) return;
    if (force) for (const k in hudCache) delete hudCache[k];
    setTxt('#h-niv', String(J.n));
    setTxt('#h-reste', String(J.total - J.embarques));
    setTxt('#h-pieces', String(sav.pieces));
    setTxt('#t-niv', String(J.n));
    setTxt('#t-pieces', String(sav.pieces));
    const w = (100 * J.embarques) / Math.max(1, J.total) + '%';
    if (hudCache.barre !== w) { hudCache.barre = w; $('#h-barre').style.width = w; }
    majBonus();
  }
  const bonusCache = {};
  function majBonus() {
    if (!J) return;
    const etats = {
      '#bo-place': J.S >= 7 || sav.pieces < PRIX.place,
      '#bo-grue': !J.grue && (sav.pieces < PRIX.grue || baieLibre() < 0),
    };
    for (const k in etats) if (bonusCache[k] !== etats[k]) { bonusCache[k] = etats[k]; $(k).classList.toggle('off', etats[k]); }
    if (bonusCache.grueActif !== J.grue) { bonusCache.grueActif = J.grue; $('#bo-grue').classList.toggle('actif', J.grue); }
  }
  function bumpOr() { const el = $('#h-or'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

  let toastT = null, bulleT = null;
  function toast(t) {
    const el = $('#toast'); el.textContent = t; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1600);
  }
  function bulle(t, duree) {
    const el = $('#bulle');
    clearTimeout(bulleT);
    if (!t) { el.classList.remove('show'); return; }
    el.textContent = t; el.classList.add('show');
    if (duree) bulleT = setTimeout(() => el.classList.remove('show'), duree);
  }
  function banniere() {
    const el = $('#banniere');
    el.innerHTML = 'Niveau ' + J.n + (J.p.dur ? '<small>Niveau difficile !</small>' : '');
    el.classList.toggle('dur', J.p.dur);
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  function cibleTuto() {
    const c = J.file[0] && J.file[0].c;
    const v = J.veh.find((V) => V.etat === 'parking' && V.couleur === c && !premierBloqueur(V));
    return v ? v.id : null;
  }
  function cacherEcrans() { sale = true; document.querySelectorAll('.overlay').forEach((o) => o.classList.remove('show')); }
  function montrer(id) { cacherEcrans(); $(id).classList.add('show'); }

  function lancerNiveau(n) {
    demarrer(n);
    etat = 'jeu';
    cacherEcrans();
    banniere();
    bulle(null);
    if (TUTOS[n]) setTimeout(() => { if (J && J.n === n && etat === 'jeu') bulle(TUTOS[n], n === 1 ? 0 : 6000); }, 900);
    if (sav.musique) Musique.start();
  }
  function jouer() {
    A.init();
    if (!J || J.n !== sav.niveau || J.fini) { lancerNiveau(sav.niveau); return; }
    // reprend la partie en cours (ou celle préparée au chargement)
    etat = 'jeu'; cacherEcrans(); banniere();
    if (TUTOS[J.n] && !J.premierCoup) setTimeout(() => { if (etat === 'jeu' && !J.premierCoup) bulle(TUTOS[J.n], J.n === 1 ? 0 : 6000); }, 900);
    if (sav.musique) Musique.start();
  }
  function pause() {
    if (etat !== 'jeu') return;
    etat = 'pause'; Musique.stop();
    majBascules();
    montrer('#ov-pause');
  }
  function reprendre() {
    if (etat !== 'pause') return;
    A.init(); cacherEcrans(); etat = 'jeu';
    if (sav.musique) Musique.start();
  }
  function accueil() {
    etat = 'titre'; Musique.stop(); bulle(null);
    if (J) { J.grue = false; }
    majHud(true);
    montrer('#ov-titre');
  }
  function majBascules() {
    $('#b-musique').classList.toggle('on', sav.musique);
    $('#b-sons').classList.toggle('on', sav.sons);
  }

  $('#b-jouer').addEventListener('click', jouer);
  $('#b-pause').addEventListener('click', () => { A.init(); if (etat === 'pause') reprendre(); else pause(); });
  $('#b-reprendre').addEventListener('click', reprendre);
  $('#b-recommencer').addEventListener('click', () => { A.init(); lancerNiveau(J.n); });
  $('#b-accueil').addEventListener('click', accueil);
  $('#b-suivant').addEventListener('click', () => { A.init(); lancerNiveau(sav.niveau); });
  $('#b-reessayer').addEventListener('click', () => { A.init(); lancerNiveau(J.n); });
  $('#b-continuer').addEventListener('click', () => { A.init(); acheterPlace(); });
  $('#b-musique').addEventListener('click', () => { A.init(); sav.musique = !sav.musique; sauver(); A.vol(); majBascules(); });
  $('#b-sons').addEventListener('click', () => { A.init(); sav.sons = !sav.sons; sauver(); A.vol(); majBascules(); SON.clic(); });
  $('#bo-place').addEventListener('click', () => { if (etat === 'jeu') acheterPlace(); });
  $('#bo-grue').addEventListener('click', basculerGrue);
  $('#bo-rejouer').addEventListener('click', () => { if (etat === 'jeu') { A.init(); lancerNiveau(J.n); } });

  cv.addEventListener('pointerdown', (e) => {
    if (!J || etat !== 'jeu') return;
    A.init();
    const r = cv.getBoundingClientRect();
    toucher((e.clientX - r.left - ox) / u, (e.clientY - r.top - oy) / u);
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else sale = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (etat === 'pause') reprendre(); else pause(); }
    else if (e.code === 'Enter') {
      if (etat === 'titre') jouer();
      else if (etat === 'gagne' && $('#ov-gagne').classList.contains('show')) lancerNiveau(sav.niveau);
    }
  });
  let resizeT = null;
  function surResize() { clearTimeout(resizeT); resizeT = setTimeout(reajuster, 60); }
  function reajuster() {
    if (J && !J.premierCoup && J.veh.every((V) => V.etat === 'parking' || V.etat === 'heurt')) { calculerQ(); J.g = construireGeo(); }
    layout();
    if (J) for (const V of J.veh) { if (V.etat === 'parking') V.pos = centreParking(V); }
  }
  window.addEventListener('resize', surResize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', surResize);

  // ================================================================
  //  Démarrage
  // ================================================================
  demarrer(sav.niveau);
  majBascules();
  // La police arrive après le premier affichage : on redessine le décor à ce moment-là
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => dessinerDecor());
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000) * vitesse;
    last = now;
    // Menu, pause ou fin : rien ne bouge, on ne redessine pas (batterie et fluidité).
    tFin = etat === 'gagne' || etat === 'perdu' ? tFin + dt : 0;
    const actif = etat === 'jeu' || (tFin > 0 && tFin < 4.5);
    if (actif) update(dt);
    if (actif || sale) { sale = false; draw(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

  // Accès pour les tests automatiques
  window.__klaxon = {
    get J() { return J; }, get etat() { return etat; }, sav,
    set vitesse(v) { vitesse = v; },
    lancerNiveau,
    toucherId(id) { const V = J.veh[id]; const c = centreParking(V); toucher(c.x, c.y); },
    versEcran(wx, wy) { const r = cv.getBoundingClientRect(); return { x: r.left + X(wx), y: r.top + Y(wy) }; },
    centre(id) { return centreParking(J.veh[id]); },
    bloque(id) { return !!premierBloqueur(J.veh[id]); },
    libres() { return J.veh.filter((V) => V.etat === 'parking' && !premierBloqueur(V)).map((V) => V.id); },
    occupe() { return J.marcheurs.length > 0 || J.veh.some((V) => ['route', 'grue', 'sortie', 'heurt'].includes(V.etat) || V.partDans != null); },
  };
})();
