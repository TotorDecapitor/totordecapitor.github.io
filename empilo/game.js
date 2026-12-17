'use strict';
(() => {
  // ================================================================
  //  Constantes
  // ================================================================
  const $ = (s) => document.querySelector(s);
  const COLS = 10, ROWS = 20, HID = 2, H = ROWS + HID;
  const LOCK_MS = 500, MAX_RESETS = 15, CLEAR_MS = 320;
  const DAS = 150, ARR = 33;
  const ULTRA_MS = 120000, SPRINT_LINES = 40, MAX_LEVEL = 20;

  const COLORS = { I: '#2ee6f5', O: '#ffd23f', T: '#b26bff', S: '#3ff08a', Z: '#ff4f6d', J: '#4f7dff', L: '#ff9a3c' };
  const SHAPES = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
    O: [[1, 1], [1, 1]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
  };
  const TYPES = Object.keys(SHAPES);
  const rotCW = (m) => m[0].map((_, c) => m.map((row) => row[c]).reverse());
  const toCells = (m) => { const out = []; m.forEach((row, y) => row.forEach((v, x) => { if (v) out.push([x, y]); })); return out; };
  const ROT = {};
  for (const t of TYPES) {
    let m = SHAPES[t]; ROT[t] = [];
    for (let r = 0; r < 4; r++) { ROT[t].push(toCells(m)); m = rotCW(m); }
  }
  // Décalages de rotation (axe y vers le haut, comme la norme du genre)
  const K_STD = {
    '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  };
  const K_I = {
    '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]], '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]], '03': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  };
  const K_180 = [[0, 0], [0, 1], [1, 0], [-1, 0], [0, -1]];
  const NAMES = ['', 'SIMPLE', 'DOUBLE', 'TRIPLE', 'QUADRUPLE'];

  // ================================================================
  //  Stockage
  // ================================================================
  const store = {
    get(k, d) { try { const v = localStorage.getItem('empilo.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('empilo.' + k, JSON.stringify(v)); } catch { /* privé */ } },
  };
  const settings = Object.assign({ music: true, sfx: true, startLevel: 1 }, store.get('settings', {}));
  const records = Object.assign({ marathon: 0, sprint: 0, ultra: 0 }, store.get('records', {}));
  const saveSettings = () => store.set('settings', settings);

  // ================================================================
  //  Audio (tout est synthétisé : pas de fichier à charger)
  // ================================================================
  const A = {
    ctx: null, master: null, sfx: null, mus: null, noiseBuf: null,
    init() {
      if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      comp.connect(c.destination);
      this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
      this.sfx = c.createGain(); this.sfx.gain.value = settings.sfx ? 0.55 : 0; this.sfx.connect(this.master);
      this.mus = c.createGain(); this.mus.gain.value = settings.music ? 0.3 : 0; this.mus.connect(this.master);
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    },
    setVol() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.sfx.gain.setTargetAtTime(settings.sfx ? 0.55 : 0, t, 0.02);
      this.mus.gain.setTargetAtTime(settings.music ? 0.3 : 0, t, 0.05);
    },
    tone(freq, dur, o = {}) {
      const c = this.ctx; if (!c || (!o.music && !settings.sfx)) return;
      const t = (o.at ?? c.currentTime) + (o.when || 0);
      const osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(freq, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
      if (o.detune) osc.detune.value = o.detune;
      const v = o.vol ?? 0.2, a = o.attack ?? 0.004;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = osc;
      if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = o.q || 0.7; node.connect(f); node = f; }
      node.connect(g); g.connect(o.music ? this.mus : this.sfx);
      osc.start(t); osc.stop(t + dur + 0.02);
    },
    noise(dur, o = {}) {
      const c = this.ctx; if (!c || (!o.music && !settings.sfx)) return;
      const t = (o.at ?? c.currentTime) + (o.when || 0);
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = o.hp ? 'highpass' : 'lowpass'; f.frequency.value = o.hp || o.lp || 1000;
      const g = c.createGain(); const v = o.vol ?? 0.2;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(o.music ? this.mus : this.sfx);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
    },
  };
  const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SFX = {
    move() { A.tone(620, 0.035, { type: 'square', vol: 0.05, lp: 3000 }); },
    rotate() { A.tone(880, 0.06, { type: 'triangle', vol: 0.14, to: 1100 }); },
    rotateFail() { A.tone(180, 0.05, { type: 'square', vol: 0.05, lp: 900 }); },
    lock() { A.tone(150, 0.09, { type: 'sine', vol: 0.35, to: 80 }); A.noise(0.05, { lp: 900, vol: 0.12 }); },
    hard() { A.tone(120, 0.18, { type: 'sine', vol: 0.6, to: 40 }); A.noise(0.1, { lp: 1600, vol: 0.28 }); },
    hold() { A.tone(420, 0.09, { type: 'triangle', vol: 0.16, to: 760 }); A.tone(630, 0.09, { type: 'triangle', vol: 0.08, to: 1100, when: 0.04 }); },
    clear(n, combo, special) {
      const base = 64 + Math.min(combo, 12) * 1;
      const seq = special ? [0, 4, 7, 11, 14, 19] : n === 4 ? [0, 4, 7, 12, 16, 19, 24] : [0, 4, 7, 12].slice(0, n + 1);
      seq.forEach((s, i) => {
        A.tone(mf(base + s), 0.16, { type: 'square', vol: 0.1, lp: 4200, when: i * 0.045 });
        A.tone(mf(base + s + 12), 0.12, { type: 'triangle', vol: 0.06, when: i * 0.045 + 0.01 });
      });
      A.noise(0.25 + n * 0.05, { hp: 3000, vol: 0.08 + n * 0.02 });
      if (n === 4 || special) { A.tone(mf(base - 24), 0.5, { type: 'sawtooth', vol: 0.12, lp: 1200 }); }
    },
    tspinHint() { A.tone(1320, 0.08, { type: 'triangle', vol: 0.1 }); A.tone(1760, 0.1, { type: 'triangle', vol: 0.08, when: 0.05 }); },
    perfect() { [0, 4, 7, 12, 16, 19, 24, 28].forEach((s, i) => A.tone(mf(72 + s), 0.3, { type: 'triangle', vol: 0.12, when: i * 0.06 })); },
    level() { [0, 7, 12, 16].forEach((s, i) => A.tone(mf(67 + s), 0.18, { type: 'square', vol: 0.09, lp: 3500, when: i * 0.08 })); },
    count(go) { A.tone(go ? 880 : 440, go ? 0.3 : 0.12, { type: 'square', vol: 0.12, lp: 3000 }); },
    over() { [12, 7, 3, 0, -5].forEach((s, i) => A.tone(mf(57 + s), 0.3, { type: 'sawtooth', vol: 0.1, lp: 1400, when: i * 0.13 })); },
    win() { [0, 4, 7, 12, 7, 12, 16, 24].forEach((s, i) => A.tone(mf(64 + s), 0.2, { type: 'square', vol: 0.09, lp: 3500, when: i * 0.09 })); },
  };

  // Musique originale générée en direct (La mineur, 4 accords, mélodie un cycle sur deux)
  const CHORDS = [
    { bass: 45, arp: [69, 72, 76] }, // La m
    { bass: 41, arp: [65, 69, 72] }, // Fa
    { bass: 48, arp: [67, 72, 76] }, // Do
    { bass: 43, arp: [67, 71, 74] }, // Sol
  ];
  const MELODY = (() => {
    const bars = [
      [[69, 2], [72, 2], [76, 4], [74, 2], [72, 2], [71, 2], [72, 2]],
      [[69, 4], [65, 2], [69, 2], [72, 4], [69, 4]],
      [[67, 2], [72, 2], [76, 2], [79, 2], [76, 4], [74, 4]],
      [[74, 2], [71, 2], [67, 4], [71, 2], [74, 2], [76, 4]],
      [[81, 3], [79, 1], [76, 2], [72, 2], [74, 2], [76, 2], [72, 4]],
      [[77, 2], [76, 2], [74, 2], [72, 2], [69, 4], [72, 4]],
      [[76, 2], [79, 2], [84, 4], [83, 2], [79, 2], [76, 4]],
      [[74, 4], [71, 2], [74, 2], [79, 6], [0, 2]],
    ];
    const map = {};
    bars.forEach((bar, b) => { let s = b * 16; for (const [n, d] of bar) { if (n) map[s] = [n, d]; s += d; } });
    return map;
  })();
  const Music = {
    on: false, step: 0, next: 0, timer: null, bpm: 120,
    start() {
      if (!A.ctx || this.on) return;
      this.on = true; this.next = A.ctx.currentTime + 0.08;
      this.timer = setInterval(() => this.tick(), 25);
    },
    stop() { this.on = false; clearInterval(this.timer); },
    reset() { this.step = 0; },
    tick() {
      const c = A.ctx; const spb = 60 / this.bpm / 4;
      if (this.next < c.currentTime) this.next = c.currentTime + 0.02; // après un blocage, on ne rejoue pas les notes en retard
      while (this.next < c.currentTime + 0.12) { this.play(this.step, this.next, spb); this.next += spb; this.step++; }
    },
    play(step, t, spb) {
      if (!settings.music) return;
      const lv = G ? G.level : 1;
      const cyc = step % 256, bar = Math.floor(cyc / 16) % 4, s = cyc % 16;
      const ch = CHORDS[bar];
      const mu = { music: true, at: t };
      // basse
      if (s % 2 === 0) {
        const pat = [0, 0, 12, 0, 0, 12, 0, 7];
        A.tone(mf(ch.bass + pat[s / 2]), spb * 1.7, { ...mu, type: 'sawtooth', vol: 0.16, lp: 520 + lv * 30, q: 4 });
      }
      // arpège
      const ap = [0, 1, 2, 1, 2, 1, 0, 1][s % 8] ;
      A.tone(mf(ch.arp[ap] + (s >= 8 ? 12 : 0)), spb * 0.9, { ...mu, type: 'square', vol: 0.035, lp: 2400 });
      // batterie
      if (s === 0 || s === 8 || (lv >= 6 && (s === 4 || s === 12)) || s === 10) A.tone(140, 0.14, { ...mu, type: 'sine', vol: 0.5, to: 45 });
      if (s === 4 || s === 12) A.noise(0.12, { ...mu, hp: 1500, vol: 0.12 });
      if (s % 2 === 1 || lv >= 4) A.noise(0.04, { ...mu, hp: 7000, vol: s % 2 ? 0.06 : 0.03 });
      // mélodie (un cycle sur deux)
      if (cyc >= 128) {
        const m = MELODY[cyc - 128];
        if (m) {
          A.tone(mf(m[0]), spb * m[1] * 0.95, { ...mu, type: 'triangle', vol: 0.11 });
          A.tone(mf(m[0]), spb * m[1] * 0.8, { ...mu, type: 'square', vol: 0.025, lp: 1800, detune: 8 });
        }
      }
    },
  };

  // ================================================================
  //  État de jeu
  // ================================================================
  let G = null;             // partie en cours
  let state = 'menu';       // menu | countdown | play | pause | over
  let countdown = 0;
  const fx = { particles: [], popups: [], trails: [], shake: 0, flash: 0, flashColor: '#fff', lockFlash: null };
  const input = { left: false, right: false, down: false, dir: 0, das: 0, arr: 0 };

  const gravityMs = (lv) => 1000 * Math.pow(0.8 - (lv - 1) * 0.007, lv - 1);

  function newGame(mode) {
    G = {
      mode, startLevel: mode === 'marathon' ? settings.startLevel : 1,
      board: Array.from({ length: H }, () => Array(COLS).fill(null)),
      bag: [], queue: [], hold: null, holdUsed: false, cur: null,
      score: 0, lines: 0, level: 1, combo: -1, b2b: false, time: 0, pieces: 0,
      gAcc: 0, lockT: 0, resets: 0, lowY: 0, lastRot: false, lastKick: 0,
      clearing: null, overT: 0, won: false, quads: 0, tspins: 0, maxCombo: 0, newRecord: false,
    };
    G.level = G.startLevel;
    fx.particles.length = fx.popups.length = fx.trails.length = 0;
    fx.shake = fx.flash = 0; fx.lockFlash = null;
    fillQueue(); spawn();
    state = 'countdown'; countdown = 1800;
    lastCount = 4;
    Music.stop(); Music.reset(); Music.bpm = 118 + Math.min(G.level, 15) * 3;
    hideOverlays();
    setGlow();
  }

  function fillQueue() {
    while (G.queue.length < 7) {
      if (!G.bag.length) {
        G.bag = TYPES.slice();
        for (let i = G.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [G.bag[i], G.bag[j]] = [G.bag[j], G.bag[i]]; }
      }
      G.queue.push(G.bag.pop());
    }
  }

  function collides(t, r, x, y) {
    for (const [cx, cy] of ROT[t][r]) {
      const bx = x + cx, by = y + cy;
      if (bx < 0 || bx >= COLS || by >= H) return true;
      if (by >= 0 && G.board[by][bx]) return true;
    }
    return false;
  }
  const curCollides = (dx, dy) => collides(G.cur.t, G.cur.r, G.cur.x + dx, G.cur.y + dy);

  function spawn(type, fromHold) {
    const t = type || G.queue.shift();
    fillQueue();
    G.cur = { t, r: 0, x: t === 'O' ? 4 : 3, y: 0 };
    if (!fromHold) G.holdUsed = false;
    G.lockT = 0; G.resets = 0; G.gAcc = 0; G.lastRot = false;
    if (curCollides(0, 0)) { G.cur = null; endGame(false); return; }
    if (!curCollides(0, 1)) G.cur.y++;
    G.lowY = G.cur.y;
  }

  function moveReset() {
    if (G.resets < MAX_RESETS) { G.lockT = 0; G.resets++; }
  }

  function canAct() { return state === 'play' && G && G.cur && !G.clearing; }

  function move(dx, auto) {
    if (!canAct() || curCollides(dx, 0)) return false;
    G.cur.x += dx; G.lastRot = false; moveReset();
    if (!auto || ARR > 0) SFX.move();
    return true;
  }

  function rotate(dir) {
    if (!canAct()) return;
    const c = G.cur;
    if (c.t === 'O') { SFX.rotate(); return; }
    const to = (c.r + dir + 4) % 4;
    const kicks = dir === 2 ? K_180 : (c.t === 'I' ? K_I : K_STD)['' + c.r + to];
    for (let i = 0; i < kicks.length; i++) {
      const [kx, ky] = kicks[i];
      if (!collides(c.t, to, c.x + kx, c.y - ky)) {
        c.x += kx; c.y -= ky; c.r = to;
        G.lastRot = true; G.lastKick = i; moveReset();
        if (c.y > G.lowY) { G.lowY = c.y; G.resets = 0; }
        if (c.t === 'T' && tspinType() === 'full') SFX.tspinHint(); else SFX.rotate();
        return;
      }
    }
    SFX.rotateFail();
  }

  function stepDown(soft) {
    if (curCollides(0, 1)) return false;
    G.cur.y++; G.lastRot = false;
    if (soft) G.score += 1;
    if (G.cur.y > G.lowY) { G.lowY = G.cur.y; G.lockT = 0; G.resets = 0; }
    return true;
  }

  function softStep() { // pas manuel (glisser vers le bas)
    if (!canAct()) return;
    if (stepDown(true)) { G.gAcc = 0; }
  }

  function hardDrop() {
    if (!canAct()) return;
    const c = G.cur;
    let d = 0; while (!curCollides(0, d + 1)) d++;
    if (d > 0) {
      const tops = {};
      for (const [cx, cy] of ROT[c.t][c.r]) { const x = c.x + cx; if (tops[x] == null || cy < tops[x]) tops[x] = cy; }
      for (const x in tops) fx.trails.push({ x: +x, y0: c.y + tops[x], y1: c.y + d + tops[x], color: COLORS[c.t], life: 260, max: 260 });
      G.lastRot = false;
    }
    c.y += d; G.score += 2 * d;
    fx.shake = Math.max(fx.shake, 4);
    SFX.hard(); vibrate(12);
    lock(true);
  }

  function doHold() {
    if (!canAct() || G.holdUsed) return;
    const t = G.cur.t;
    if (G.hold) { const h = G.hold; G.hold = t; spawn(h, true); }
    else { G.hold = t; spawn(null, true); }
    G.holdUsed = true;
    SFX.hold();
  }

  function occ(x, y) { return x < 0 || x >= COLS || y >= H || (y >= 0 && !!G.board[y][x]); }
  function tspinType() {
    const c = G.cur;
    if (c.t !== 'T' || !G.lastRot) return null;
    const cx = c.x + 1, cy = c.y + 1;
    const k = [occ(cx - 1, cy - 1), occ(cx + 1, cy - 1), occ(cx + 1, cy + 1), occ(cx - 1, cy + 1)];
    const n = k.filter(Boolean).length;
    if (n < 3) return null;
    const front = [[0, 1], [1, 2], [2, 3], [3, 0]][c.r];
    return (k[front[0]] && k[front[1]]) || G.lastKick === 4 ? 'full' : 'mini';
  }

  function lock(hard) {
    const c = G.cur;
    const ts = tspinType();
    const cells = ROT[c.t][c.r].map(([x, y]) => [c.x + x, c.y + y]);
    let above = true;
    for (const [x, y] of cells) { if (y >= 0) G.board[y][x] = c.t; if (y >= HID) above = false; }
    G.pieces++;
    fx.lockFlash = { cells, life: 160 };
    G.cur = null;

    const full = [];
    for (let y = 0; y < H; y++) if (G.board[y].every(Boolean)) full.push(y);
    const n = full.length;

    // --- Score
    let pts, label = '', difficult;
    if (ts === 'full') { pts = [400, 800, 1200, 1600][n]; label = 'T-SPIN' + (n ? ' ' + NAMES[n] : ''); difficult = n > 0; G.tspins++; }
    else if (ts === 'mini') { pts = [100, 200, 400][n] ?? 400; label = 'T-SPIN MINI' + (n ? ' ' + NAMES[n] : ''); difficult = n > 0; }
    else { pts = [0, 100, 300, 500, 800][n]; label = NAMES[n]; difficult = n === 4; }
    let b2b = false;
    if (n > 0) {
      if (difficult) { if (G.b2b) { pts *= 1.5; b2b = true; } G.b2b = true; } else G.b2b = false;
      G.combo++; G.maxCombo = Math.max(G.maxCombo, G.combo);
      if (n === 4) G.quads++;
    } else G.combo = -1;
    pts = Math.round(pts * G.level);
    if (G.combo > 0) pts += 50 * G.combo * G.level;
    G.score += pts;
    G.lines += n;

    if (label) {
      const lines = [{ t: label, s: n === 4 || ts ? 1.25 : 1, c: ts ? COLORS.T : n === 4 ? '#2ee6f5' : '#fff' }];
      if (b2b) lines.push({ t: 'ENCHAÎNÉ ×1,5', s: 0.6, c: '#ffd23f' });
      if (G.combo > 0) lines.push({ t: 'COMBO ×' + G.combo, s: 0.75, c: '#ff9a3c' });
      if (pts) lines.push({ t: '+' + pts.toLocaleString('fr-FR'), s: 0.7, c: '#cfd5ff' });
      popup(lines);
    }

    if (n) {
      for (const y of full) for (let x = 0; x < COLS; x++) burst(x, y, COLORS[G.board[y][x]], n === 4 ? 6 : 3);
      fx.shake = Math.max(fx.shake, n === 4 ? 12 : n * 2.5 + (ts ? 5 : 0));
      fx.flash = n === 4 || ts ? 0.5 : 0.18; fx.flashColor = ts ? COLORS.T : n === 4 ? '#2ee6f5' : '#ffffff';
      SFX.clear(n, Math.max(0, G.combo), !!ts);
      vibrate(n === 4 ? [30, 40, 60] : 25);
      G.clearing = { rows: full, t: CLEAR_MS };
      bumpScore();
    } else {
      if (ts) { popup([{ t: label, s: 1, c: COLORS.T }, { t: '+' + pts, s: 0.7, c: '#cfd5ff' }]); SFX.tspinHint(); }
      if (!hard) { SFX.lock(); vibrate(6); }
      if (above) { endGame(false); return; }
      spawn();
    }

    if (G.mode === 'marathon') {
      const lv = Math.min(MAX_LEVEL, G.startLevel + Math.floor(G.lines / 10));
      if (lv > G.level) {
        G.level = lv; Music.bpm = 118 + Math.min(lv, 15) * 3; setGlow();
        setTimeout(() => { if (state === 'play') { popup([{ t: 'NIVEAU ' + lv, s: 1.2, c: lvColor() }], 0.72); SFX.level(); } }, 250);
      }
    }
  }

  function finishClear() {
    const rows = G.clearing.rows;
    G.board = G.board.filter((_, i) => !rows.includes(i));
    while (G.board.length < H) G.board.unshift(Array(COLS).fill(null));
    G.clearing = null;
    if (G.board.every((r) => r.every((c) => !c))) {
      const bonus = [0, 800, 1200, 1800, 2000][rows.length] * G.level;
      G.score += bonus;
      popup([{ t: 'ÉCRAN VIDÉ !', s: 1.3, c: '#ffd23f' }, { t: '+' + bonus.toLocaleString('fr-FR'), s: 0.8, c: '#fff' }], 0.55);
      fx.flash = 0.7; fx.flashColor = '#ffd23f';
      SFX.perfect();
    }
    if (G.mode === 'sprint' && G.lines >= SPRINT_LINES) { endGame(true); return; }
    spawn();
  }

  function endGame(won) {
    if (state === 'over') return;
    state = 'over'; G.won = won; G.overT = 0;
    Music.stop();
    input.left = input.right = input.down = false; input.dir = 0;
    let isRec = false;
    if (G.mode === 'sprint') { if (won && (!records.sprint || G.time < records.sprint)) { records.sprint = Math.round(G.time); isRec = true; } }
    else if (G.score > records[G.mode]) { records[G.mode] = G.score; isRec = G.score > 0; }
    G.newRecord = isRec;
    store.set('records', records);
    if (won) { SFX.win(); } else { SFX.over(); fx.shake = 10; vibrate([40, 60, 80]); }
    setTimeout(showOver, won ? 700 : 1100);
  }

  // ================================================================
  //  Effets
  // ================================================================
  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 0.05 + Math.random() * 0.25;
      fx.particles.push({
        x: x + 0.5, y: y - HID + 0.5, vx: Math.cos(a) * sp * (1.5 + Math.random()), vy: Math.sin(a) * sp - 0.12,
        life: 500 + Math.random() * 500, max: 1000, color, size: 0.12 + Math.random() * 0.22,
      });
    }
  }
  function popup(lines, y = 0.38) { for (const o of fx.popups) o.age = Math.max(o.age, o.life * 0.72); fx.popups.push({ lines, age: 0, life: 1300, y }); if (fx.popups.length > 3) fx.popups.shift(); }
  function vibrate(p) { if (navigator.vibrate && matchMedia('(pointer: coarse)').matches) try { navigator.vibrate(p); } catch { /* */ } }
  function updateFx(dt) {
    for (const p of fx.particles) { p.life -= dt; p.x += p.vx * dt / 16; p.y += p.vy * dt / 16; p.vy += 0.012 * dt / 16; p.vx *= 0.99; }
    fx.particles = fx.particles.filter((p) => p.life > 0 && p.y < ROWS + 2);
    for (const p of fx.popups) p.age += dt;
    fx.popups = fx.popups.filter((p) => p.age < p.life);
    for (const t of fx.trails) t.life -= dt;
    fx.trails = fx.trails.filter((t) => t.life > 0);
    fx.shake *= Math.pow(0.86, dt / 16); if (fx.shake < 0.1) fx.shake = 0;
    fx.flash *= Math.pow(0.88, dt / 16); if (fx.flash < 0.01) fx.flash = 0;
    if (fx.lockFlash) { fx.lockFlash.life -= dt; if (fx.lockFlash.life <= 0) fx.lockFlash = null; }
  }
  const lvColor = () => {
    if (!G || G.mode === 'sprint') return '#2ee6f5';
    if (G.mode === 'ultra') return '#ff9a3c';
    return ['#b26bff', '#4f7dff', '#2ee6f5', '#3ff08a', '#ffd23f', '#ff9a3c', '#ff4f6d'][(G.level - 1) % 7];
  };
  function setGlow() { document.documentElement.style.setProperty('--glow', lvColor()); }

  // ================================================================
  //  Boucle
  // ================================================================
  let lastCount = 4;
  function update(dt) {
    updateFx(dt);
    if (state === 'countdown') {
      countdown -= dt;
      const n = Math.ceil(countdown / 600);
      if (n !== lastCount && n > 0) { lastCount = n; SFX.count(false); popup([{ t: String(n), s: 2.2, c: '#fff' }], 0.45); fx.popups[fx.popups.length - 1].life = 600; }
      if (countdown <= 0) {
        state = 'play'; SFX.count(true);
        popup([{ t: 'GO !', s: 2, c: lvColor() }], 0.45); fx.popups[fx.popups.length - 1].life = 700;
        Music.start();
      }
      return;
    }
    if (state === 'over') { G.overT += dt; return; }
    if (state !== 'play') return;
    G.time += dt;
    if (G.mode === 'ultra' && G.time >= ULTRA_MS) { G.time = ULTRA_MS; endGame(true); return; }
    if (G.clearing) {
      G.clearing.t -= dt;
      if (G.clearing.t > 0) return;
      finishClear();
      if (state !== 'play') return;
    }
    if (!G.cur) return;
    // déplacement auto (touche maintenue)
    if (input.dir) {
      input.das += dt;
      if (input.das >= DAS) {
        input.arr += dt;
        while (input.arr >= ARR) { input.arr -= ARR; if (!move(input.dir, true)) { input.arr = 0; break; } }
      }
    }
    if (!G.cur) return;
    // gravité
    const g = gravityMs(G.level);
    const soft = input.down;
    const interval = soft ? Math.min(g, Math.max(g / 20, 16)) : g;
    G.gAcc += dt;
    let guard = 0;
    while (G.gAcc >= interval && guard++ < 30) {
      G.gAcc -= interval;
      if (!stepDown(soft)) { G.gAcc = 0; break; }
    }
    if (curCollides(0, 1)) {
      G.lockT += dt;
      if (G.lockT >= LOCK_MS) lock(false);
    }
  }

  // ================================================================
  //  Rendu
  // ================================================================
  const boardC = $('#board'), holdC = $('#hold'), nextC = $('#next');
  const bctx = boardC.getContext('2d'), hctx = holdC.getContext('2d'), nctx = nextC.getContext('2d');
  let CS = 30, DPR = 1;
  let sale = true; // le plateau doit être redessiné même si le jeu est arrêté
  const spriteCache = new Map();

  function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function shade(hex, t) { // t>0 éclaircit, t<0 assombrit
    const [r, g, b] = rgb(hex); const m = t > 0 ? 255 : 0; const k = Math.abs(t);
    return `rgb(${Math.round(r + (m - r) * k)},${Math.round(g + (m - g) * k)},${Math.round(b + (m - b) * k)})`;
  }
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function sprite(color, size) {
    const px = Math.max(4, Math.round(size * DPR));
    const key = color + px;
    let s = spriteCache.get(key);
    if (s) return s;
    s = document.createElement('canvas'); s.width = s.height = px;
    const c = s.getContext('2d');
    const i = Math.max(1, px * 0.045), w = px - i * 2, r = px * 0.17;
    const gr = c.createLinearGradient(0, 0, px, px);
    gr.addColorStop(0, shade(color, 0.38)); gr.addColorStop(0.45, color); gr.addColorStop(1, shade(color, -0.32));
    rrect(c, i, i, w, w, r); c.fillStyle = gr; c.fill();
    // reflet
    c.save(); rrect(c, i, i, w, w, r); c.clip();
    const hl = c.createLinearGradient(0, i, 0, i + w * 0.5);
    hl.addColorStop(0, 'rgba(255,255,255,.45)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hl; c.fillRect(i, i, w, w * 0.42);
    c.restore();
    // cœur
    rrect(c, px * 0.3, px * 0.3, px * 0.4, px * 0.4, px * 0.08);
    c.fillStyle = 'rgba(255,255,255,.13)'; c.fill();
    rrect(c, i + 0.5, i + 0.5, w - 1, w - 1, r); c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = Math.max(1, px * 0.03); c.stroke();
    spriteCache.set(key, s);
    return s;
  }
  function drawBlock(ctx, x, y, color, size, alpha = 1, base = size) {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite(color, base), x, y, size, size);
    ctx.globalAlpha = 1;
  }

  function render(now) {
    const W = COLS * CS, Hh = ROWS * CS;
    const ctx = bctx;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, Hh);
    ctx.save();
    if (fx.shake) ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);

    // grille
    ctx.strokeStyle = 'rgba(255,255,255,.045)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < COLS; x++) { ctx.moveTo(x * CS + 0.5, 0); ctx.lineTo(x * CS + 0.5, Hh); }
    for (let y = 1; y < ROWS; y++) { ctx.moveTo(0, y * CS + 0.5); ctx.lineTo(W, y * CS + 0.5); }
    ctx.stroke();

    if (G) {
      // danger
      let top = H;
      for (let y = 0; y < H; y++) if (G.board[y].some(Boolean)) { top = y; break; }
      if (top < HID + 5 && state !== 'over') {
        const a = (0.1 + 0.08 * Math.sin(now / 160)) * (1 - (top - HID) / 5);
        const gr = ctx.createLinearGradient(0, 0, 0, Hh * 0.6);
        gr.addColorStop(0, `rgba(255,40,70,${a})`); gr.addColorStop(1, 'rgba(255,40,70,0)');
        ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh);
      }

      // pile
      const clr = G.clearing;
      const greyRows = state === 'over' ? Math.floor(G.overT / 35) : 0;
      for (let y = HID; y < H; y++) {
        const isClr = clr && clr.rows.includes(y);
        const greyed = greyRows && (H - y) <= greyRows;
        for (let x = 0; x < COLS; x++) {
          const t = G.board[y][x]; if (!t) continue;
          const px = x * CS, py = (y - HID) * CS;
          if (isClr) {
            const p = 1 - clr.t / CLEAR_MS;
            const s = CS * (1 - p * p);
            const off = (CS - s) / 2;
            drawBlock(ctx, px + off, py + off, COLORS[t], s, 1, CS); // base CS : ne pas créer une image par taille
            ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - p)})`;
            ctx.fillRect(px + off, py + off, s, s);
          } else {
            drawBlock(ctx, px, py, greyed ? '#3a3f55' : COLORS[t], CS);
          }
        }
      }
      // flash du verrouillage
      if (fx.lockFlash) {
        ctx.fillStyle = `rgba(255,255,255,${0.45 * fx.lockFlash.life / 160})`;
        for (const [x, y] of fx.lockFlash.cells) if (y >= HID) ctx.fillRect(x * CS + 1, (y - HID) * CS + 1, CS - 2, CS - 2);
      }

      // traînées
      for (const t of fx.trails) {
        const a = t.life / t.max;
        const y0 = (t.y0 - HID) * CS, y1 = (t.y1 - HID) * CS;
        const gr = ctx.createLinearGradient(0, y0, 0, y1 + CS);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, t.color);
        ctx.globalAlpha = a * 0.5; ctx.fillStyle = gr;
        ctx.fillRect(t.x * CS + CS * 0.15, Math.max(0, y0), CS * 0.7, y1 + CS - Math.max(0, y0));
        ctx.globalAlpha = 1;
      }

      // pièce + fantôme
      const c = G.cur;
      if (c && state !== 'over') {
        const cells = ROT[c.t][c.r];
        let gd = 0; while (!curCollides(0, gd + 1)) gd++;
        const col = COLORS[c.t];
        if (gd > 0) {
          ctx.lineWidth = Math.max(1.5, CS * 0.07);
          for (const [cx, cy] of cells) {
            const y = c.y + gd + cy; if (y < HID) continue;
            const px = (c.x + cx) * CS, py = (y - HID) * CS, ins = CS * 0.1;
            rrect(ctx, px + ins, py + ins, CS - ins * 2, CS - ins * 2, CS * 0.15);
            ctx.fillStyle = col + '22'; ctx.fill();
            ctx.strokeStyle = col + 'aa'; ctx.stroke();
          }
        }
        const fade = curCollides(0, 1) ? 1 - 0.4 * Math.min(1, G.lockT / LOCK_MS) : 1;
        for (const [cx, cy] of cells) {
          const y = c.y + cy; if (y < HID) continue;
          drawBlock(ctx, (c.x + cx) * CS, (y - HID) * CS, col, CS, fade);
        }
      }

      // particules
      for (const p of fx.particles) {
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 400));
        ctx.fillStyle = p.color;
        const s = p.size * CS;
        ctx.fillRect(p.x * CS - s / 2, p.y * CS - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }

    // flash
    if (fx.flash) { ctx.globalAlpha = fx.flash * 0.6; ctx.fillStyle = fx.flashColor; ctx.fillRect(-20, -20, W + 40, Hh + 40); ctx.globalAlpha = 1; }

    // textes
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of fx.popups) {
      const k = p.age / p.life;
      const sc = k < 0.12 ? 0.6 + (k / 0.12) * 0.5 : k < 0.2 ? 1.1 - ((k - 0.12) / 0.08) * 0.1 : 1;
      const a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      let y = Hh * p.y - k * CS * 1.2;
      ctx.globalAlpha = a;
      for (const l of p.lines) {
        const fs = Math.min(CS * 1.05 * l.s, (W * 0.92) / Math.max(4, l.t.length * 0.62)) * sc;
        ctx.font = `${fs}px "Russo One", Inter, sans-serif`;
        ctx.lineWidth = Math.max(3, fs * 0.16); ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineJoin = 'round';
        ctx.strokeText(l.t, W / 2, y);
        ctx.fillStyle = l.c; ctx.fillText(l.t, W / 2, y);
        y += fs * 1.12;
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    renderSide();
    renderStats();
  }

  function drawPiece(ctx, t, x, y, w, h, maxCs, alpha = 1) {
    const cells = ROT[t][0];
    const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const bw = maxX - minX + 1, bh = maxY - minY + 1;
    const cs = Math.min(maxCs, (w * 0.9) / bw, (h * 0.85) / bh);
    const ox = x + (w - bw * cs) / 2, oy = y + (h - bh * cs) / 2;
    for (const [cx, cy] of cells) drawBlock(ctx, ox + (cx - minX) * cs, oy + (cy - minY) * cs, COLORS[t], cs, alpha);
  }
  let sideW = 100, holdH = 60, nextSlots = [], sideKey = null;
  function renderSide() {
    const key = G ? G.hold + '|' + G.holdUsed + '|' + G.queue.slice(0, 5) : '';
    if (key === sideKey) return; // rien n'a changé
    sideKey = key;
    hctx.setTransform(DPR, 0, 0, DPR, 0, 0); hctx.clearRect(0, 0, sideW, holdH);
    if (G && G.hold) drawPiece(hctx, G.hold, 0, 0, sideW, holdH, CS * 0.8, G.holdUsed ? 0.3 : 1);
    nctx.setTransform(DPR, 0, 0, DPR, 0, 0); nctx.clearRect(0, 0, nextC.width, nextC.height);
    if (!G) return;
    nextSlots.forEach((s, i) => { const t = G.queue[i]; if (t) drawPiece(nctx, t, 0, s.y, sideW, s.h, s.cs, i === 0 ? 1 : 0.85); });
  }

  const statEls = { score: $('#s-score'), best: $('#s-best'), level: $('#s-level'), lines: $('#s-lines'), time: $('#s-time'), ltime: $('#l-time'), llevel: $('#l-level') };
  const statCache = {};
  function setStat(k, v) {
    if (statCache[k] === v) return;
    statCache[k] = v; const el = statEls[k]; el.textContent = v;
    if (el.tagName === 'B') { // le texte rétrécit s'il déborde de la colonne
      el.style.fontSize = '';
      let fs = parseFloat(getComputedStyle(el).fontSize), guard = 0;
      while (el.scrollWidth > el.clientWidth && fs > 8 && guard++ < 20) { fs -= 1; el.style.fontSize = fs + 'px'; }
    }
  }
  const fmt = (n) => n.toLocaleString('fr-FR');
  function fmtTime(ms, cent) {
    ms = Math.max(0, ms); const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, c = Math.floor(ms / 10) % 100;
    return m + ':' + String(s).padStart(2, '0') + (cent ? ',' + String(c).padStart(2, '0') : '');
  }
  function bumpScore() { const el = statEls.score; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  function renderStats() {
    if (!G) return;
    setStat('score', fmt(G.score));
    const best = G.mode === 'sprint' ? (records.sprint ? fmtTime(records.sprint, true) : '—') : fmt(Math.max(records[G.mode], G.score));
    setStat('best', best);
    if (G.mode === 'sprint') { setStat('llevel', 'Reste'); setStat('level', String(Math.max(0, SPRINT_LINES - G.lines))); }
    else { setStat('llevel', 'Niveau'); setStat('level', String(G.level)); }
    setStat('lines', String(G.lines));
    if (G.mode === 'ultra') { setStat('ltime', 'Reste'); setStat('time', fmtTime(ULTRA_MS - G.time + 999)); }
    else { setStat('ltime', 'Temps'); setStat('time', fmtTime(G.time, G.mode === 'sprint')); }
  }

  // ================================================================
  //  Mise en page
  // ================================================================
  function layout() {
    DPR = Math.min(window.devicePixelRatio || 1, 2); // au-delà de 2, plus lent sans différence visible
    const vw = window.innerWidth, vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const header = document.querySelector('header').offsetHeight;
    const bar = document.querySelector('#touchbar');
    const barH = getComputedStyle(bar).display === 'none' ? 0 : bar.offsetHeight;
    const safe = (parseFloat(getComputedStyle($('#app')).paddingTop) || 0) + (parseFloat(getComputedStyle($('#app')).paddingBottom) || 0);
    const side = Math.round(vw < 520 ? Math.max(54, vw * 0.15) : Math.max(70, Math.min(150, vw * 0.17)));
    const gap = vw < 520 ? 6 : 10;
    const availW = vw - side * 2 - gap * 2 - (vw < 520 ? 8 : 16);
    const availH = vh - header - barH - safe - 14;
    CS = Math.max(10, Math.floor(Math.min(availW / COLS, availH / ROWS)));
    document.documentElement.style.setProperty('--side', side + 'px');
    boardC.style.width = COLS * CS + 'px'; boardC.style.height = ROWS * CS + 'px';
    boardC.width = COLS * CS * DPR; boardC.height = ROWS * CS * DPR;
    const pad = vw < 520 ? 10 : 16;
    sideW = side - pad;
    holdH = Math.round(sideW * 0.62);
    holdC.style.width = sideW + 'px'; holdC.style.height = holdH + 'px';
    holdC.width = sideW * DPR; holdC.height = holdH * DPR;
    nextSlots = []; let y = 0;
    for (let i = 0; i < 5; i++) {
      const h = Math.round(i === 0 ? sideW * 0.62 : sideW * 0.46);
      nextSlots.push({ y, h, cs: i === 0 ? CS * 0.8 : CS * 0.6 });
      y += h + 4;
    }
    const nh = Math.min(y, ROWS * CS - 40);
    if (nh < y) { const k = nh / y; nextSlots.forEach((s) => { s.y *= k; s.h *= k; }); }
    nextC.style.width = sideW + 'px'; nextC.style.height = nh + 'px';
    nextC.width = sideW * DPR; nextC.height = nh * DPR;
    spriteCache.clear(); sideKey = null; sale = true;
    for (const k in statCache) delete statCache[k];
  }

  // ================================================================
  //  Clavier
  // ================================================================
  function pressDir(d) {
    if (d < 0) input.left = true; else input.right = true;
    input.dir = d; input.das = 0; input.arr = 0;
    move(d);
  }
  function releaseDir(d) {
    if (d < 0) input.left = false; else input.right = false;
    if (input.dir === d) { input.dir = input.left ? -1 : input.right ? 1 : 0; input.das = 0; input.arr = 0; }
  }
  window.addEventListener('keydown', (e) => {
    const k = e.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(k)) e.preventDefault();
    if (state === 'menu') { if (k === 'Enter') startMode('marathon'); return; }
    if (state === 'over') { if ((k === 'Enter' || k === 'Space') && $('#ov-over').classList.contains('show')) startMode(G.mode); if (k === 'Escape') showMenu(); return; }
    if (k === 'Escape' || k === 'KeyP') { if (state === 'pause') resume(); else pause(); return; }
    if (k === 'KeyM') { toggleMusic(); return; }
    if (state === 'pause') { if (k === 'Enter') resume(); return; }
    if (e.repeat) return;
    switch (k) {
      case 'ArrowLeft': pressDir(-1); break;
      case 'ArrowRight': pressDir(1); break;
      case 'ArrowDown': input.down = true; break;
      case 'Space': hardDrop(); break;
      case 'ArrowUp': case 'KeyX': rotate(1); break;
      case 'KeyZ': case 'ControlLeft': case 'ControlRight': case 'KeyW': rotate(-1); break;
      case 'KeyA': rotate(2); break;
      case 'KeyC': case 'ShiftLeft': case 'ShiftRight': doHold(); break;
    }
  });
  window.addEventListener('keyup', (e) => {
    switch (e.code) {
      case 'ArrowLeft': releaseDir(-1); break;
      case 'ArrowRight': releaseDir(1); break;
      case 'ArrowDown': input.down = false; break;
    }
  });

  // ================================================================
  //  Tactile : gestes sur le plateau
  // ================================================================
  const stage = $('#play');
  let tp = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (state !== 'play' && state !== 'countdown') return;
    A.init();
    tp = { id: e.pointerId, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, t0: performance.now(), axis: null, hist: [], dropped: 0, piece: G.pieces };
    tp.hist.push({ x: e.clientX, y: e.clientY, t: tp.t0 });
    try { stage.setPointerCapture(e.pointerId); } catch { /* */ }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!tp || e.pointerId !== tp.id) return;
    const now = performance.now();
    tp.hist.push({ x: e.clientX, y: e.clientY, t: now });
    while (tp.hist.length > 2 && now - tp.hist[0].t > 200) tp.hist.shift();
    const thr = Math.max(14, CS * 0.9);
    if (!tp.axis) {
      const tx = e.clientX - tp.x0, ty = e.clientY - tp.y0;
      if (Math.hypot(tx, ty) > 12) tp.axis = Math.abs(tx) > Math.abs(ty) * 0.9 ? 'h' : 'v';
    }
    if (tp.axis === 'h') {
      let dx = e.clientX - tp.lx;
      while (dx >= thr) { move(1); tp.lx += thr; dx -= thr; }
      while (dx <= -thr) { move(-1); tp.lx -= thr; dx += thr; }
    } else if (tp.axis === 'v') {
      let dy = e.clientY - tp.ly;
      while (dy >= thr) { if (G.pieces === tp.piece) softStep(); tp.ly += thr; dy -= thr; tp.dropped++; }
      if (e.clientY < tp.ly) tp.ly = e.clientY; // remonter puis redescendre relance la descente
    }
  });
  function endTouch(e, cancelled) {
    if (!tp || e.pointerId !== tp.id) return;
    const now = performance.now();
    // vitesse sur les ~120 dernières ms (pointerup n'a pas toujours la dernière position)
    const lastP = tp.hist[tp.hist.length - 1];
    const ey = lastP && now - lastP.t < 60 ? lastP.y : e.clientY;
    let h0 = tp.hist[0];
    for (const h of tp.hist) if (now - h.t <= 120) { h0 = h; break; }
    const vy = (ey - h0.y) / Math.max(16, now - h0.t);
    const totY = ey - tp.y0;
    const dur = now - tp.t0;
    if (!cancelled) {
      if (!tp.axis && dur < 350) {
        const r = boardC.getBoundingClientRect();
        rotate(e.clientX < r.left + r.width / 3 ? -1 : 1);
      } else if (tp.axis === 'v') {
        const quick = dur < 300;
        if (totY > CS * 1.2 && (vy > 0.6 || (quick && totY > CS * 2))) { if (G.pieces === tp.piece) hardDrop(); }
        else if (totY < -CS * 1.2 && (vy < -0.5 || quick)) doHold();
      }
    }
    tp = null;
  }
  stage.addEventListener('pointerup', (e) => endTouch(e, false));
  stage.addEventListener('pointercancel', (e) => endTouch(e, true));
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

  // Boutons tactiles
  document.querySelectorAll('#touchbar button').forEach((b) => {
    const act = b.dataset.act;
    const down = (e) => {
      e.preventDefault(); A.init();
      b.classList.add('on');
      try { b.setPointerCapture(e.pointerId); } catch { /* */ }
      if (state !== 'play') return;
      if (act === 'left') pressDir(-1);
      else if (act === 'right') pressDir(1);
      else if (act === 'down') { input.down = true; softStep(); }
      else if (act === 'cw') rotate(1);
      else if (act === 'ccw') rotate(-1);
      else if (act === 'drop') hardDrop();
      else if (act === 'hold') doHold();
    };
    const up = () => {
      b.classList.remove('on');
      if (act === 'left') releaseDir(-1);
      else if (act === 'right') releaseDir(1);
      else if (act === 'down') input.down = false;
    };
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
  });

  // ================================================================
  //  Écrans
  // ================================================================
  function hideOverlays() { document.querySelectorAll('.overlay').forEach((o) => o.classList.remove('show')); }
  function show(id) { hideOverlays(); $(id).classList.add('show'); }
  function startMode(mode) { A.init(); newGame(mode); }
  function pause() {
    if (state !== 'play' && state !== 'countdown') return;
    state = 'pause'; Music.stop();
    input.left = input.right = input.down = false; input.dir = 0;
    show('#ov-pause');
  }
  function resume() {
    if (state !== 'pause') return;
    A.init(); hideOverlays();
    state = 'countdown'; countdown = 1200; lastCount = 3;
  }
  function showMenu() {
    state = 'menu'; Music.stop();
    refreshRecords();
    show('#ov-menu');
  }
  function refreshRecords() {
    $('#rec-marathon').textContent = records.marathon ? 'Record\n' + fmt(records.marathon) : '';
    $('#rec-sprint').textContent = records.sprint ? 'Record\n' + fmtTime(records.sprint, true) : '';
    $('#rec-ultra').textContent = records.ultra ? 'Record\n' + fmt(records.ultra) : '';
    document.querySelectorAll('.mode em').forEach((e) => { e.style.whiteSpace = 'pre-line'; });
    $('#lvl-val').textContent = settings.startLevel;
  }
  function showOver() {
    if (state !== 'over') return;
    const m = G.mode;
    $('#over-title').textContent = m === 'sprint' ? (G.won ? '40 lignes !' : 'Raté !') : m === 'ultra' ? (G.won ? 'Temps écoulé !' : 'Coincé !') : 'Partie terminée';
    $('#over-badge').classList.toggle('show', G.newRecord);
    if (m === 'sprint') {
      $('#over-main').textContent = G.won ? fmtTime(G.time, true) : G.lines + ' / 40';
      $('#over-sub').textContent = G.won ? 'Record : ' + fmtTime(records.sprint, true) : 'lignes';
    } else {
      $('#over-main').textContent = fmt(G.score);
      $('#over-sub').textContent = 'points · record ' + fmt(records[m]);
    }
    const pps = G.pieces / Math.max(1, G.time / 1000);
    const cells = [
      ['Lignes', G.lines], ['Temps', fmtTime(G.time, m === 'sprint')],
      m === 'sprint' ? ['Score', fmt(G.score)] : ['Niveau', G.level], ['Pièces / s', pps.toFixed(2).replace('.', ',')],
      ['Quadruples', G.quads], ['T-Spins', G.tspins], ['Meilleur combo', Math.max(0, G.maxCombo)], ['Pièces', G.pieces],
    ];
    $('#over-grid').innerHTML = cells.map(([l, v]) => `<div><label>${l}</label><b>${v}</b></div>`).join('');
    show('#ov-over');
  }

  document.querySelectorAll('.mode').forEach((b) => b.addEventListener('click', () => startMode(b.dataset.mode)));
  $('#lvl-minus').addEventListener('click', () => { settings.startLevel = Math.max(1, settings.startLevel - 1); saveSettings(); refreshRecords(); });
  $('#lvl-plus').addEventListener('click', () => { settings.startLevel = Math.min(15, settings.startLevel + 1); saveSettings(); refreshRecords(); });
  $('#btn-resume').addEventListener('click', resume);
  $('#btn-restart').addEventListener('click', () => startMode(G.mode));
  $('#btn-menu1').addEventListener('click', showMenu);
  $('#btn-menu2').addEventListener('click', showMenu);
  $('#btn-again').addEventListener('click', () => startMode(G.mode));
  $('#btn-pause').addEventListener('click', () => { if (state === 'pause') resume(); else pause(); });
  function syncSoundBtns() {
    $('#btn-music').classList.toggle('off', !settings.music);
    $('#btn-sfx').classList.toggle('off', !settings.sfx);
  }
  function toggleMusic() { A.init(); settings.music = !settings.music; saveSettings(); A.setVol(); syncSoundBtns(); }
  $('#btn-music').addEventListener('click', toggleMusic);
  $('#btn-sfx').addEventListener('click', () => { A.init(); settings.sfx = !settings.sfx; saveSettings(); A.setVol(); syncSoundBtns(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else sale = true; });
  window.addEventListener('blur', () => pause());
  window.addEventListener('resize', layout);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 200));

  // ================================================================
  //  Démarrage
  // ================================================================
  syncSoundBtns();
  refreshRecords();
  layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(50, now - last); last = now;
    // Menu, pause ou écran de fin : rien ne bouge, on ne redessine pas (batterie et fluidité).
    const actif = state === 'play' || state === 'countdown' || (state === 'over' && G.overT < 2500);
    if (actif) update(dt);
    if (actif || sale) { sale = false; render(now); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // Accès pour les tests automatisés
  window.__empilo = {
    get G() { return G; }, get state() { return state; }, startMode, hardDrop, move, rotate, doHold,
    setBoard(rows) { rows.forEach((r, i) => { G.board[H - rows.length + i] = r.split('').map((ch) => (ch === '.' ? null : ch)); }); },
  };
})();
