(function () {
  'use strict';
  const C = Coeur, D = Dessin, { L, H, TOURS, ENNEMIS, CARTES, MISSIONS } = C;
  const $ = (id) => document.getElementById(id);

  const memoire = {
    get(k, d) { try { const v = localStorage.getItem('rempart.' + k); return v == null ? d : JSON.parse(v) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('rempart.' + k, JSON.stringify(v)); } catch { /* navigation privée */ } }
  };

  let P = null;              // partie en cours
  let choix = -1;            // emplacement touché
  let vitesse = 1;
  let pause = true;
  let effets = [];
  let sons = memoire.get('sons', true) !== false;
  // Étoiles gagnées : une liste de 10 missions par carte. (La toute première version gardait un seul nombre par carte.)
  const etoiles = () => {
    const e = memoire.get('etoiles', []);
    return CARTES.map((_, i) => { const l = Array.isArray(e) ? e[i] : 0; return MISSIONS.map((_, k) => Math.min(3, Math.max(0, Number(Array.isArray(l) ? l[k] : k ? 0 : l) || 0))); });
  };
  const POUR_OUVRIR = 5;     // missions à gagner pour ouvrir la carte suivante
  const gagnees = (l) => l.filter(Boolean).length;
  const carteOuverte = (et, i) => i === 0 || gagnees(et[i - 1]) >= POUR_OUVRIR || gagnees(et[i]) > 0;
  const missionOuverte = (et, i, k) => carteOuverte(et, i) && (k === 0 || et[i][k - 1] > 0 || et[i][k] > 0);

  /* ---------- Sons ---------- */
  let ac = null; const dernier = {};
  function note(f, t, d, type = 'triangle', vol = .1, vers = f) {
    const o = ac.createOscillator(), g = ac.createGain(), q = ac.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, q); o.frequency.exponentialRampToValueAtTime(vers, q + d);
    g.gain.setValueAtTime(vol, q); g.gain.exponentialRampToValueAtTime(.0001, q + d);
    o.connect(g).connect(ac.destination); o.start(q); o.stop(q + d);
  }
  let souffle = null;
  // Bruit filtré : coups de feu, explosions, fumée.
  function bruit(d, f, vol) {
    if (!souffle) { souffle = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const t = souffle.getChannelData(0); for (let i = 0; i < t.length; i++) t[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), p = ac.createBiquadFilter(), g = ac.createGain(), q = ac.currentTime;
    s.buffer = souffle; p.type = 'lowpass'; p.frequency.setValueAtTime(f, q); p.frequency.exponentialRampToValueAtTime(Math.max(40, f / 8), q + d);
    g.gain.setValueAtTime(vol, q); g.gain.exponentialRampToValueAtTime(.0001, q + d);
    s.connect(p).connect(g).connect(ac.destination); s.start(q, Math.random() * .5, d);
  }
  const SONS = {
    mitrailleuse: () => bruit(.06, 2600, .07), mortier: () => { bruit(.16, 700, .12); note(130, 0, .12, 'sine', .08, 60); },
    boum: () => { bruit(.4, 900, .16); note(80, 0, .25, 'sine', .1, 35); }, tir: () => { bruit(.2, 3200, .12); note(110, 0, .12, 'sine', .08, 45); },
    fumee: () => bruit(.35, 1400, .03), mort: () => bruit(.12, 1200, .05),
    passe: () => { note(220, 0, .2, 'sawtooth', .1, 110); note(165, .15, .25, 'sawtooth', .1, 80); },
    construit: () => { note(330, 0, .08); note(495, .07, .12); }, ameliore: () => [440, 554, 659].forEach((f, i) => note(f, i * .06, .13)),
    vend: () => note(500, 0, .12, 'triangle', .08, 300), vague: () => { note(440, 0, .9, 'sawtooth', .045, 620); note(620, .85, .8, 'sawtooth', .045, 420); },
    finvague: () => [523, 659].forEach((f, i) => note(f, i * .09, .18)),
    gagne: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * .12, .35, 'triangle', .12)), perdu: () => [330, 262, 196].forEach((f, i) => note(f, i * .2, .35, 'triangle', .12))
  };
  function son(n) {
    if (!sons) return;
    // Beaucoup de tirs en même temps : on ne joue pas cent fois le même bruit.
    const t = performance.now(); if (t - (dernier[n] || 0) < 70) return; dernier[n] = t;
    try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); SONS[n](); } catch { /* pas de son sur cet appareil */ }
  }

  /* ---------- Écran ---------- */
  const toile = $('c'), g = toile.getContext('2d', { alpha: false });
  let e = 1, ech = 1, ox = 0, oy = 0, couche = false, fond = null;
  const m = (x, y) => couche ? [y, L - x] : [x, y]; // écran couché : la carte tourne d'un quart de tour
  function mesurer() {
    const s = $('scene'), w = s.clientWidth, h = s.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!P || !w || !h) return;
    couche = w > h; const W = couche ? H : L, Hh = couche ? L : H;
    e = Math.min(w / W, h / Hh); ech = e * dpr; ox = (w - W * e) / 2; oy = (h - Hh * e) / 2;
    toile.width = Math.round(W * ech); toile.height = Math.round(Hh * ech);
    Object.assign(toile.style, { width: W * e + 'px', height: Hh * e + 'px', left: ox + 'px', top: oy + 'px' });
    D.regler(ech); fond = D.decor(P.ci, toile.width, toile.height, ech, m);
    placer(); dessiner();
  }
  function placer() {
    const t = Math.max(44, Math.min(60, 46 * e));
    $('places').replaceChildren(...CARTES[P.ci].places.map((p, i) => {
      const b = document.createElement('button'), [x, y] = m(p[0], p[1]);
      b.type = 'button'; b.dataset.i = i; Object.assign(b.style, { left: ox + x * e + 'px', top: oy + y * e + 'px', width: t + 'px', height: t + 'px' });
      return b;
    }));
    nommer();
  }
  function nommer() { [...$('places').children].forEach((b, i) => { const t = P.tours[i]; b.setAttribute('aria-label', t ? `${TOURS[t.type].nom}, niveau ${t.niv + 1}` : `Emplacement libre ${i + 1}`); }); }

  function dessiner() {
    if (!fond) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(fond, 0, 0); g.setTransform(ech, 0, 0, ech, 0, 0);
    const C0 = CARTES[P.ci];
    if (choix >= 0) {
      const [x, y] = m(...C0.places[choix]), t = P.tours[choix];
      if (t) { g.beginPath(); g.arc(x, y, TOURS[t.type].portee[t.niv], 0, 7); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }
      g.beginPath(); g.arc(x, y, 24, 0, 7); g.lineWidth = 4; g.strokeStyle = '#ffc42e'; g.stroke();
    }
    P.tours.forEach((t, i) => {
      if (t) return;
      const [x, y] = m(...C0.places[i]); g.lineWidth = 3.5; g.lineCap = 'round'; g.strokeStyle = i === choix ? '#ffc42e' : '#efe3c3';
      g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x + 6, y); g.moveTo(x, y - 6); g.lineTo(x, y + 6); g.stroke();
    });
    for (const f of effets) if (f.t === 'fumee') {
      const [x, y] = m(f.x, f.y), k = f.age / f.dure; g.globalAlpha = .34 * (1 - k); g.fillStyle = '#f1f1ea';
      for (let a = 0; a < 9; a++) { const d = f.r * (.25 + .6 * k) * (a % 2 ? 1 : .6); g.beginPath(); g.arc(x + Math.cos(a * .7) * d, y + Math.sin(a * .7) * d, f.r * (.2 + .13 * k), 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    const quart = couche ? Math.PI / 2 : 0;
    for (const t of P.tours) if (t) {
      const [x, y] = m(t.x, t.y);
      D.poser(g, D.base(t.type, t.niv), x, y); D.poser(g, D.canon(t.type, t.niv), x, y, t.angle - quart);
      if (t.niv) D.poser(g, D.grades(t.niv), x, y + 20);
    }
    // Du fond vers l'avant ; les avions passent au-dessus.
    const liste = P.ennemis.map((n) => { const [x, y] = m(n.x, n.y), vole = ENNEMIS[n.type].vole; return { n, x, y, vole, ordre: y + (vole ? 1000 : 0) }; }).sort((a, b) => a.ordre - b.ordre);
    for (const { n, x, y, vole } of liste) {
      if (n.gel > 0 && !vole) { g.globalAlpha = .6; g.fillStyle = '#f1f1ea'; for (const d of [-9, 0, 9]) { g.beginPath(); g.arc(x + d, y + 8, 7, 0, 7); g.fill(); } g.globalAlpha = 1; }
      let haut = y;
      if (D.TOURNE[n.type]) {
        // Le véhicule regarde un peu plus loin sur la route : il tourne en douceur dans les virages.
        const T = C0.traces[n.voie], [X, Y] = m(...C.position(T, Math.min(T.long, n.d + 9))), [U, V] = m(...C.position(T, Math.max(0, n.d - 9))), an = Math.atan2(Y - V, X - U);
        if (vole) { D.poser(g, D.ombreAvion(), x + 9, y + 14, an); haut = y - 8; }
        D.poser(g, D.perso(n.type), x, haut, an);
      } else D.poser(g, D.perso(n.type), x, y - 2 - Math.abs(Math.sin(n.d / 5)) * 2.2, 0, !couche && n.sens < 0);
      if (n.pv < n.max) {
        const l = { lourd: 44, char: 32 }[n.type] || 20, hy = haut - ({ lourd: 34, char: 26, avion: 24, fantassin: 28 }[n.type] || 20);
        g.fillStyle = D.ENCRE; g.fillRect(x - l / 2 - 1, hy - 1, l + 2, 6); const k = Math.max(0, n.pv / n.max); g.fillStyle = k > .5 ? '#4cd964' : k > .25 ? '#ffc42e' : '#ff4757'; g.fillRect(x - l / 2, hy, l * k, 4);
      }
    }
    for (const s of P.tirs) {
      const [x, y] = m(s.x, s.y);
      if (s.rayon) { g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fillStyle = D.ENCRE; g.fill(); continue; }
      const [X, Y] = m(s.X, s.Y), d = Math.hypot(X - x, Y - y) || 1;
      g.beginPath(); g.moveTo(x - (X - x) / d * 11, y - (Y - y) / d * 11); g.lineTo(x, y); g.lineWidth = 2.5; g.strokeStyle = '#ffe27a'; g.stroke();
    }
    for (const f of effets) {
      const k = f.age / f.dure, [x, y] = m(f.x, f.y); g.globalAlpha = 1 - k;
      if (f.t === 'boum') {
        g.beginPath(); g.arc(x, y, f.r * (.4 + .6 * k), 0, 7); g.fillStyle = k < .3 ? '#fff0b0' : k < .6 ? '#ff9a3c' : '#6d655c'; g.fill();
      } else if (f.t === 'tir') {
        const [X, Y] = m(f.X, f.Y), d = Math.hypot(X - x, Y - y) || 1, bx = x + (X - x) / d * 38, by = y + (Y - y) / d * 38;
        if (d > 38) { g.beginPath(); g.moveTo(bx, by); g.lineTo(X, Y); g.lineWidth = 3; g.strokeStyle = '#ffe9a3'; g.stroke(); }
        for (const [a, b, r] of [[bx, by, 7], [X, Y, 10]]) { g.beginPath(); g.arc(a, b, r * (1 - k * .5), 0, 7); g.fillStyle = '#ffb03a'; g.fill(); g.beginPath(); g.arc(a, b, r * .5, 0, 7); g.fillStyle = '#fff6cf'; g.fill(); }
      } else if (f.t === 'mort') {
        g.fillStyle = f.gros ? '#ff9a3c' : '#d9d4c8'; for (let a = 0; a < 6; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.05) * (5 + 14 * k), y - 6 + Math.sin(a * 1.05) * (5 + 14 * k), (f.gros ? 10 : 4.5) * (1 - k * .6), 0, 7); g.fill(); }
        g.font = '700 13px Fredoka, system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3.5; g.strokeStyle = D.ENCRE; g.fillStyle = '#ffd54a'; g.strokeText('+' + f.or, x, y - 18 - 16 * k); g.fillText('+' + f.or, x, y - 18 - 16 * k);
      } else if (f.t === 'passe') { g.beginPath(); g.arc(x, y, 20 + 30 * k, 0, 7); g.lineWidth = 6; g.strokeStyle = '#ff4757'; g.stroke(); }
      g.globalAlpha = 1;
    }
  }

  /* ---------- Panneau du bas ---------- */
  const PANNEAUX = ['p-vague', 'p-construire', 'p-tour'];
  for (const [k, T] of Object.entries(TOURS)) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.t = k; b.className = 'carte-tour';
    b.innerHTML = `<canvas width="112" height="112"></canvas><b>${T.nom}</b><span class="or"><i class="piece"></i>${T.prix[0]}</span>`;
    b.setAttribute('aria-label', `${T.nom}, ${T.prix[0]} pièces. ${T.info}`);
    D.vignetteTour(b.firstChild, k, 0); $('tours').append(b);
  }
  const decrire = (ci, ni, n) => C.vague(ci, ni, n).map(([t, k]) => `${k} ${k > 1 ? ENNEMIS[t].pluriel : ENNEMIS[t].nom}`).join(', ');
  const ecrire = (el, t) => { t = String(t); if (el.textContent !== t) el.textContent = t; };
  function panneau() {
    if (!P) return;
    const N = MISSIONS[P.ni].vagues, t = choix >= 0 ? P.tours[choix] : null, vu = choix < 0 ? 0 : t ? 2 : 1;
    ecrire($('h-vies'), P.vies); ecrire($('h-or'), P.or); ecrire($('h-vague'), `${P.vague}/${N}`);
    PANNEAUX.forEach((id, k) => { $(id).hidden = k !== vu; });
    if (vu === 0) {
      const reste = P.file.length + P.ennemis.length, peut = C.peutLancer(P), avance = peut && P.ennemis.length > 0;
      $('b-lancer').disabled = !peut;
      ecrire($('b-lancer'), peut ? (avance ? `Vague ${P.vague + 1} tout de suite (+20)` : `Lancer la vague ${P.vague + 1}`) : P.vague >= N ? 'Dernière vague !' : 'La vague arrive…');
      ecrire($('v-texte'), peut ? 'Prochaine vague : ' + decrire(P.ci, P.ni, P.vague + 1) + '.' : `${reste} ennemi${reste > 1 ? 's' : ''} à arrêter.`);
      ecrire($('b-vitesse'), '×' + vitesse); $('b-vitesse').setAttribute('aria-label', 'Vitesse ' + vitesse);
    } else if (vu === 1) for (const b of $('tours').children) b.disabled = P.or < TOURS[b.dataset.t].prix[0];
    else {
      const T = TOURS[t.type], c = C.prixSuivant(t), n = t.niv;
      ecrire($('t-nom'), `${T.nom} · niveau ${n + 1}`);
      ecrire($('t-info'), c ? `Dégâts ${T.degats[n]} → ${T.degats[n + 1]}, portée ${T.portee[n]} → ${T.portee[n + 1]}` : `Niveau maximum. Dégâts ${T.degats[n]}, portée ${T.portee[n]}`);
      $('b-ameliorer').hidden = !c; $('b-ameliorer').disabled = P.or < c; ecrire($('t-prix'), c); ecrire($('t-vente'), C.revente(t));
    }
  }
  let minuteur = 0;
  function message(t) { $('toast').textContent = t; $('toast').classList.add('show'); clearTimeout(minuteur); minuteur = setTimeout(() => $('toast').classList.remove('show'), 2200); }

  /* ---------- Boucle ---------- */
  let avant = 0, cumul = 0, boucle = 0;
  const DT = 1 / 60;
  function reveiller() { if (!boucle && P && !pause && !document.hidden) { avant = performance.now(); boucle = requestAnimationFrame(tour); } }
  function tour(t) {
    boucle = 0;
    if (pause || !P) return;
    const dt = Math.min(.1, (t - avant) / 1000); avant = t;
    if (P.etat === 'joue' && C.enCours(P)) { cumul += dt * vitesse; while (cumul >= DT) { C.avancer(P, DT); cumul -= DT; if (P.etat !== 'joue') break; } }
    for (const v of P.ev) {
      son(v.t);
      const dure = { boum: .35, tir: .16, mort: .6, fumee: .9, passe: .5 }[v.t];
      if (dure) effets.push({ ...v, age: 0, dure });
      if (v.t === 'finvague') { message(`Vague ${P.vague} repoussée !`); garder(); }
      if (v.t === 'passe' && navigator.vibrate) navigator.vibrate(60);
    }
    P.ev.length = 0;
    for (const f of effets) f.age += dt; effets = effets.filter((f) => f.age < f.dure);
    dessiner(); panneau();
    if (P.etat !== 'joue') { if (effets.length) boucle = requestAnimationFrame(tour); else finir(); return; }
    // Entre deux vagues, rien ne bouge : on arrête de dessiner pour épargner la batterie.
    if (C.enCours(P) || effets.length) boucle = requestAnimationFrame(tour);
  }
  const rafraichir = () => { nommer(); panneau(); dessiner(); };
  // La partie est gardée entre deux vagues : si on ferme au milieu d'une vague, elle recommence au début de celle-ci.
  function garder() { if (P && P.etat === 'joue' && !C.enCours(P)) memoire.set('partie', C.sauver(P)); }

  /* ---------- Écrans ---------- */
  function ecran(id) { for (const o of document.querySelectorAll('.overlay')) o.classList.toggle('show', o.id === id); $('app').inert = !!id; pause = !!id; if (!id) reveiller(); }
  function accueil() {
    const et = etoiles(), s = C.relire(memoire.get('partie', null));
    $('cartes').innerHTML = CARTES.map((c, i) => {
      const ouvert = carteOuverte(et, i), n = gagnees(et[i]), t = et[i].reduce((a, b) => a + b, 0);
      return `<button type="button" class="niv ${c.theme}" data-c="${i}" ${ouvert ? '' : 'disabled'}><b>${c.nom}</b><span class="et">${ouvert ? `★ ${t}<small>/30</small>` : '🔒'}</span><em>${ouvert ? `${n} mission${n > 1 ? 's' : ''} sur ${MISSIONS.length}` : `Gagne ${POUR_OUVRIR} missions : ${CARTES[i - 1].nom}`}</em></button>`;
    }).join('');
    $('b-continuer').hidden = !s;
    if (s) $('b-continuer').textContent = `Continuer · ${CARTES[s.ci].nom} ${s.ni + 1}, vague ${s.vague + 1}`;
    ecran('ov-titre');
  }
  let carteVue = 0;
  function missions(ci) {
    const et = etoiles(); carteVue = ci;
    $('m-titre').textContent = CARTES[ci].nom;
    $('missions').innerHTML = MISSIONS.map((M, k) => {
      const ouvert = missionOuverte(et, ci, k), n = et[ci][k];
      return `<button type="button" class="niv mission ${CARTES[ci].theme}" data-m="${k}" ${ouvert ? '' : 'disabled'}><i class="num">${k + 1}</i><b>${M.nom}</b><span class="et" role="img" aria-label="${ouvert ? n + ' étoiles sur 3' : 'fermée'}">${ouvert ? '★★★'.slice(0, n) + '<i>' + '★★★'.slice(n) + '</i>' : '🔒'}</span><em>${M.vagues} vagues</em></button>`;
    }).join('');
    ecran('ov-missions');
    // On montre directement la première mission pas encore gagnée.
    const k = et[ci].findIndex((n) => !n); if (k > 3) $('missions').children[k].scrollIntoView({ block: 'center' });
  }
  // Mission d'après, ou première de la carte suivante ; null s'il n'y en a pas d'ouverte.
  function suivante() {
    const et = etoiles(), [ci, ni] = P.ni + 1 < MISSIONS.length ? [P.ci, P.ni + 1] : [P.ci + 1, 0];
    return ci < CARTES.length && missionOuverte(et, ci, ni) ? [ci, ni] : null;
  }
  function commencer(p) {
    P = p; choix = -1; effets = []; cumul = 0; $('app').dataset.theme = CARTES[P.ci].theme;
    ecran(null); mesurer(); panneau();
    if (P.vague === 0 && P.tours.every((t) => !t)) message(P.ci + P.ni ? `Mission ${P.ni + 1} : ${MISSIONS[P.ni].nom}` : 'Touche un emplacement + pour construire.');
  }
  function finir() {
    memoire.set('partie', null);
    const gagne = P.etat === 'gagne', n = C.etoiles(P), et = etoiles();
    if (gagne) { et[P.ci][P.ni] = Math.max(et[P.ci][P.ni], n); memoire.set('etoiles', et); }
    son(gagne ? 'gagne' : 'perdu');
    $('f-titre').textContent = gagne ? 'Victoire !' : 'Le QG est tombé';
    $('f-etoiles').innerHTML = gagne ? '★★★'.slice(0, n) + '<i>' + '★★★'.slice(n) + '</i>' : '';
    $('f-texte').textContent = gagne ? `Il te reste ${P.vies} vie${P.vies > 1 ? 's' : ''} sur 20.` + (n < 3 ? ' Garde au moins 18 vies pour avoir 3 étoiles.' : '') : `Tu as tenu jusqu’à la vague ${P.vague} sur ${MISSIONS[P.ni].vagues}. Améliore tes défenses plus tôt et mélange les types.`;
    const s = gagne && suivante(); $('b-suivante').hidden = !s; if (s) $('b-suivante').textContent = s[0] === P.ci ? 'Mission suivante' : 'Carte suivante';
    ecran('ov-fin');
  }

  /* ---------- Commandes ---------- */
  $('places').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b || P.etat !== 'joue') return; choix = choix === +b.dataset.i ? -1 : +b.dataset.i; rafraichir(); });
  toile.addEventListener('click', () => { choix = -1; rafraichir(); });
  $('tours').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-t]');
    if (b && C.construire(P, choix, b.dataset.t)) { son('construit'); if (!TOURS[b.dataset.t].air) message('Le mortier ne touche pas les avions.'); choix = -1; garder(); rafraichir(); }
  });
  $('b-ameliorer').onclick = () => { if (C.ameliorer(P, choix)) { son('ameliore'); garder(); rafraichir(); } };
  $('b-vendre').onclick = () => { if (C.vendre(P, choix)) { son('vend'); choix = -1; garder(); rafraichir(); } };
  for (const b of document.querySelectorAll('.fermer')) b.onclick = () => { choix = -1; rafraichir(); };
  $('b-lancer').onclick = () => { if (!C.enCours(P)) garder(); if (C.lancer(P)) { son('vague'); panneau(); reveiller(); } };
  $('b-vitesse').onclick = () => { vitesse = vitesse % 3 + 1; panneau(); };
  $('b-menu').onclick = () => ecran('ov-pause');
  $('b-reprendre').onclick = () => ecran(null);
  $('b-recommencer').onclick = $('b-rejouer').onclick = () => commencer(C.creer(P.ci, P.ni));
  $('b-suivante').onclick = () => { const s = suivante(); if (s) commencer(C.creer(...s)); };
  $('b-cartes').onclick = $('b-cartes2').onclick = () => missions(P.ci);
  $('b-retour').onclick = accueil;
  $('missions').onclick = (ev) => { const b = ev.target.closest('[data-m]'); if (b) commencer(C.creer(carteVue, +b.dataset.m)); };
  $('b-continuer').onclick = () => { const s = C.relire(memoire.get('partie', null)); if (s) commencer(s); };
  $('cartes').onclick = (ev) => { const b = ev.target.closest('[data-c]'); if (b) missions(+b.dataset.c); };
  const boutonsSon = [$('b-sons'), $('b-sons2')], montreSons = () => boutonsSon.forEach((b) => b.setAttribute('aria-pressed', sons));
  boutonsSon.forEach((b) => { b.onclick = () => { sons = !sons; memoire.set('sons', sons); montreSons(); son('construit'); }; });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && P && P.etat === 'joue' && (!pause || $('ov-pause').classList.contains('show'))) { if (choix >= 0) { choix = -1; rafraichir(); } else ecran(pause ? null : 'ov-pause'); } });
  // Si on quitte l'application au milieu d'une vague, le jeu se met en pause.
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (P && !pause && P.etat === 'joue' && C.enCours(P)) ecran('ov-pause'); } else reveiller(); });
  new ResizeObserver(mesurer).observe($('scene'));

  montreSons(); accueil();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
