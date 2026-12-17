(function () {
  'use strict';
  const C = Coeur, D = Dessin, { L, H, TOURS, ENNEMIS, CARTES } = C;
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
  const etoiles = () => { const e = memoire.get('etoiles', []); return CARTES.map((_, i) => Math.min(3, Math.max(0, Number(Array.isArray(e) && e[i]) || 0))); };

  /* ---------- Sons ---------- */
  let ac = null; const dernier = {};
  function note(f, t, d, type = 'triangle', vol = .1, vers = f) {
    const o = ac.createOscillator(), g = ac.createGain(), q = ac.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, q); o.frequency.exponentialRampToValueAtTime(vers, q + d);
    g.gain.setValueAtTime(vol, q); g.gain.exponentialRampToValueAtTime(.0001, q + d);
    o.connect(g).connect(ac.destination); o.start(q); o.stop(q + d);
  }
  const SONS = {
    archers: () => note(900, 0, .05, 'triangle', .03, 500), canon: () => note(120, 0, .14, 'square', .05, 60),
    boum: () => note(90, 0, .25, 'sawtooth', .06, 35), eclair: () => note(1200, 0, .12, 'sawtooth', .025, 300),
    givre: () => note(1500, 0, .12, 'sine', .03, 2200), mort: () => note(300, 0, .08, 'square', .025, 140),
    passe: () => { note(220, 0, .2, 'sawtooth', .1, 110); note(165, .15, .25, 'sawtooth', .1, 80); },
    construit: () => { note(330, 0, .08); note(495, .07, .12); }, ameliore: () => [440, 554, 659].forEach((f, i) => note(f, i * .06, .13)),
    vend: () => note(500, 0, .12, 'triangle', .08, 300), vague: () => { note(196, 0, .25, 'sawtooth', .06); note(262, .2, .4, 'sawtooth', .06); },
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
      b.type = 'button'; b.dataset.i = i; Object.assign(b.style, { left: ox + x * e + 'px', top: oy + (y - (P.tours[i] ? 8 : 0)) * e + 'px', width: t + 'px', height: t + 'px' });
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
      g.beginPath(); g.ellipse(x, y, 24, 20, 0, 0, 7); g.lineWidth = 4; g.strokeStyle = '#ffc42e'; g.stroke();
    }
    P.tours.forEach((t, i) => {
      if (t) return;
      const [x, y] = m(...C0.places[i]); g.lineWidth = 3.5; g.lineCap = 'round'; g.strokeStyle = i === choix ? '#c77d00' : '#7d766a';
      g.beginPath(); g.moveTo(x - 5, y - 1); g.lineTo(x + 5, y - 1); g.moveTo(x, y - 6); g.lineTo(x, y + 4); g.stroke();
    });
    for (const f of effets) if (f.t === 'givre') { const [x, y] = m(f.x, f.y), k = f.age / f.dure; g.globalAlpha = .35 * (1 - k); g.beginPath(); g.arc(x, y, f.r * (.3 + .7 * k), 0, 7); g.fillStyle = '#8fe0ff'; g.fill(); g.globalAlpha = 1; }
    // Tours et ennemis au sol mélangés, du fond vers l'avant ; les ballons passent au-dessus.
    const liste = [];
    for (const t of P.tours) if (t) { const [x, y] = m(t.x, t.y); liste.push({ y, x, t }); }
    for (const n of P.ennemis) { const [x, y] = m(n.x, n.y); liste.push({ y: y + (ENNEMIS[n.type].vole ? 1000 : 0), x, Y: y, n }); }
    liste.sort((a, b) => a.y - b.y);
    for (const o of liste) {
      if (o.t) {
        D.poser(g, D.tour(o.t.type, o.t.niv), o.x, o.y);
        if (o.t.type === 'canon') { const s = D.tube(o.t.niv); g.save(); g.translate(o.x, o.y - 20); g.rotate(o.t.angle - (couche ? Math.PI / 2 : 0)); g.drawImage(s.c, -s.cx, -s.cy, s.w, s.h); g.restore(); }
        continue;
      }
      const n = o.n, vole = ENNEMIS[n.type].vole, saut = vole ? Math.sin(n.d / 14) * 2.5 - 14 : -Math.abs(Math.sin(n.d / 5)) * 2.2;
      if (n.gel > 0) { g.beginPath(); g.ellipse(o.x, o.Y + (vole ? 4 : 11), 13, 6, 0, 0, 7); g.fillStyle = 'rgba(90,200,255,.75)'; g.fill(); }
      D.poser(g, D.perso(n.type), o.x, o.Y + saut - 2, couche ? false : n.sens < 0);
      if (n.pv < n.max) {
        const l = n.type === 'chef' ? 40 : n.type === 'geant' ? 30 : 20, hy = o.Y + saut - (n.type === 'chef' ? 54 : n.type === 'geant' ? 38 : vole ? 34 : 31);
        g.fillStyle = D.ENCRE; g.fillRect(o.x - l / 2 - 1, hy - 1, l + 2, 6); const k = Math.max(0, n.pv / n.max); g.fillStyle = k > .5 ? '#4cd964' : k > .25 ? '#ffc42e' : '#ff4757'; g.fillRect(o.x - l / 2, hy, l * k, 4);
      }
    }
    for (const s of P.tirs) {
      const [x, y] = m(s.x, s.y);
      if (s.rayon) { g.beginPath(); g.arc(x, y - 8, 5, 0, 7); g.fillStyle = D.ENCRE; g.fill(); continue; }
      const [X, Y] = m(s.X, s.Y), d = Math.hypot(X - x, Y - y) || 1, dx = (X - x) / d * 10, dy = (Y - y) / d * 10;
      g.beginPath(); g.moveTo(x - dx, y - dy - 8); g.lineTo(x, y - 8); g.lineWidth = 3; g.strokeStyle = '#5a3417'; g.stroke();
    }
    for (const f of effets) {
      const k = f.age / f.dure, [x, y] = m(f.x, f.y); g.globalAlpha = 1 - k;
      if (f.t === 'boum') { g.beginPath(); g.arc(x, y, f.r * (.4 + .6 * k), 0, 7); g.fillStyle = k < .35 ? '#fff0b0' : '#ff9a3c'; g.fill(); }
      else if (f.t === 'eclair') {
        const [X, Y] = m(f.X, f.Y), a = y - 44;
        for (const [w, c] of [[6, '#ff77d0'], [2.5, '#fff']]) { g.beginPath(); g.moveTo(x, a); g.lineTo(x + (X - x) * .35 + 6, a + (Y - 8 - a) * .35 - 5); g.lineTo(x + (X - x) * .65 - 6, a + (Y - 8 - a) * .65 + 5); g.lineTo(X, Y - 8); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
      } else if (f.t === 'mort') {
        g.fillStyle = '#fff'; for (let a = 0; a < 6; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.05) * (5 + 14 * k), y - 6 + Math.sin(a * 1.05) * (5 + 14 * k), (f.gros ? 6 : 4) * (1 - k * .6), 0, 7); g.fill(); }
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
  const decrire = (ci, n) => C.vague(ci, n).map(([t, k]) => `${k} ${k > 1 ? ENNEMIS[t].pluriel : ENNEMIS[t].nom}`).join(', ');
  const ecrire = (el, t) => { t = String(t); if (el.textContent !== t) el.textContent = t; };
  function panneau() {
    if (!P) return;
    const N = CARTES[P.ci].vagues, t = choix >= 0 ? P.tours[choix] : null, vu = choix < 0 ? 0 : t ? 2 : 1;
    ecrire($('h-vies'), P.vies); ecrire($('h-or'), P.or); ecrire($('h-vague'), `${P.vague}/${N}`);
    PANNEAUX.forEach((id, k) => { $(id).hidden = k !== vu; });
    if (vu === 0) {
      const reste = P.file.length + P.ennemis.length, peut = C.peutLancer(P), avance = peut && P.ennemis.length > 0;
      $('b-lancer').disabled = !peut;
      ecrire($('b-lancer'), peut ? (avance ? `Vague ${P.vague + 1} tout de suite (+20)` : `Lancer la vague ${P.vague + 1}`) : P.vague >= N ? 'Dernière vague !' : 'La vague arrive…');
      ecrire($('v-texte'), peut ? 'Prochaine vague : ' + decrire(P.ci, P.vague + 1) + '.' : `${reste} ennemi${reste > 1 ? 's' : ''} à arrêter.`);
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
      const dure = { boum: .3, eclair: .18, mort: .6, givre: .45, passe: .5 }[v.t];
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
      const ouvert = i === 0 || et[i - 1] > 0;
      return `<button type="button" class="niv ${c.theme}" data-c="${i}" ${ouvert ? '' : 'disabled'}><b>${c.nom}</b><span class="et" role="img" aria-label="${et[i]} étoiles sur 3">${ouvert ? '★★★'.slice(0, et[i]) + '<i>' + '★★★'.slice(et[i]) + '</i>' : '🔒'}</span><em>${ouvert ? c.vagues + ' vagues' : 'Gagne la carte précédente pour l’ouvrir'}</em></button>`;
    }).join('');
    $('b-continuer').hidden = !s;
    if (s) $('b-continuer').textContent = `Continuer · ${CARTES[s.ci].nom}, vague ${s.vague + 1}`;
    ecran('ov-titre');
  }
  function commencer(p) {
    P = p; choix = -1; effets = []; cumul = 0; $('app').dataset.theme = CARTES[P.ci].theme;
    ecran(null); mesurer(); panneau();
    if (P.vague === 0 && P.tours.every((t) => !t)) message('Touche un emplacement + pour construire.');
  }
  function finir() {
    memoire.set('partie', null);
    const gagne = P.etat === 'gagne', n = C.etoiles(P), et = etoiles();
    if (gagne) { et[P.ci] = Math.max(et[P.ci], n); memoire.set('etoiles', et); }
    son(gagne ? 'gagne' : 'perdu');
    $('f-titre').textContent = gagne ? 'Victoire !' : 'Le château est tombé';
    $('f-etoiles').innerHTML = gagne ? '★★★'.slice(0, n) + '<i>' + '★★★'.slice(n) + '</i>' : '';
    $('f-texte').textContent = gagne ? `Il te reste ${P.vies} vie${P.vies > 1 ? 's' : ''} sur 20.` + (n < 3 ? ' Garde au moins 18 vies pour avoir 3 étoiles.' : '') : `Tu as tenu jusqu’à la vague ${P.vague} sur ${CARTES[P.ci].vagues}. Améliore tes tours plus tôt et mélange les types.`;
    $('b-suivante').hidden = !gagne || P.ci + 1 >= CARTES.length;
    ecran('ov-fin');
  }

  /* ---------- Commandes ---------- */
  $('places').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b || P.etat !== 'joue') return; choix = choix === +b.dataset.i ? -1 : +b.dataset.i; rafraichir(); });
  toile.addEventListener('click', () => { choix = -1; rafraichir(); });
  $('tours').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-t]');
    if (b && C.construire(P, choix, b.dataset.t)) { son('construit'); if (!TOURS[b.dataset.t].air) message('Le canon ne touche pas les ballons.'); choix = -1; garder(); rafraichir(); }
  });
  $('b-ameliorer').onclick = () => { if (C.ameliorer(P, choix)) { son('ameliore'); garder(); rafraichir(); } };
  $('b-vendre').onclick = () => { if (C.vendre(P, choix)) { son('vend'); choix = -1; garder(); rafraichir(); } };
  for (const b of document.querySelectorAll('.fermer')) b.onclick = () => { choix = -1; rafraichir(); };
  $('b-lancer').onclick = () => { if (!C.enCours(P)) garder(); if (C.lancer(P)) { son('vague'); panneau(); reveiller(); } };
  $('b-vitesse').onclick = () => { vitesse = vitesse % 3 + 1; panneau(); };
  $('b-menu').onclick = () => ecran('ov-pause');
  $('b-reprendre').onclick = () => ecran(null);
  $('b-recommencer').onclick = $('b-rejouer').onclick = () => commencer(C.creer(P.ci));
  $('b-suivante').onclick = () => commencer(C.creer(P.ci + 1));
  $('b-cartes').onclick = $('b-cartes2').onclick = accueil;
  $('b-continuer').onclick = () => { const s = C.relire(memoire.get('partie', null)); if (s) commencer(s); };
  $('cartes').onclick = (ev) => { const b = ev.target.closest('[data-c]'); if (b) commencer(C.creer(+b.dataset.c)); };
  const boutonsSon = [$('b-sons'), $('b-sons2')], montreSons = () => boutonsSon.forEach((b) => b.setAttribute('aria-pressed', sons));
  boutonsSon.forEach((b) => { b.onclick = () => { sons = !sons; memoire.set('sons', sons); montreSons(); son('construit'); }; });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && P && !$('ov-titre').classList.contains('show') && P.etat === 'joue') { if (choix >= 0) { choix = -1; rafraichir(); } else ecran(pause ? null : 'ov-pause'); } });
  // Si on quitte l'application au milieu d'une vague, le jeu se met en pause.
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (P && !pause && P.etat === 'joue' && C.enCours(P)) ecran('ov-pause'); } else reveiller(); });
  new ResizeObserver(mesurer).observe($('scene'));

  montreSons(); accueil();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
