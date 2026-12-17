(function () {
  'use strict';
  const { NIVEAUX, voisines, chiffres, ouvrir, creer } = Coeur;
  const $ = (id) => document.getElementById(id);

  const memoire = {
    get(k, d) { try { const v = localStorage.getItem('demineur.' + k); return v == null ? d : JSON.parse(v) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('demineur.' + k, JSON.stringify(v)); } catch { /* navigation privée */ } }
  };
  const duree = (ms) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  let P = null;          // partie en cours
  let cases = [];        // boutons de la grille
  let modeDrapeau = false;
  let depuis = 0;        // instant de reprise du chrono, 0 = arrêté
  let sons = memoire.get('sons', true) !== false;

  /* ---------- Sons ---------- */
  let ac = null;
  function note(f, t, d, type = 'sine', vol = .12, vers = f) {
    if (!sons) return;
    try {
      ac ??= new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state !== 'running') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), q = ac.currentTime + t;
      o.type = type; o.frequency.setValueAtTime(f, q); o.frequency.exponentialRampToValueAtTime(vers, q + d);
      g.gain.setValueAtTime(vol, q); g.gain.exponentialRampToValueAtTime(.0001, q + d);
      o.connect(g).connect(ac.destination); o.start(q); o.stop(q + d);
    } catch { /* pas de son sur cet appareil */ }
  }
  const SON = {
    creuse: () => note(420, 0, .07, 'triangle', .12, 560),
    zone: () => [392, 494, 587].forEach((f, i) => note(f, i * .045, .12, 'triangle', .1)),
    drapeau: () => note(760, 0, .08, 'square', .04, 900),
    boum: () => { note(150, 0, .6, 'sawtooth', .22, 32); note(90, 0, .7, 'square', .12, 28); },
    gagne: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * .11, .3, 'triangle', .13))
  };
  const vibre = (ms) => { if (navigator.vibrate) navigator.vibrate(ms); };

  /* ---------- Chrono ---------- */
  const temps = () => P ? P.temps + (depuis ? Date.now() - depuis : 0) : 0;
  function marche() { if (P && P.etat === 'joue' && !depuis && !document.hidden && !$('ov-titre').classList.contains('show')) depuis = Date.now(); }
  function arrete() { if (P && depuis) P.temps = temps(); depuis = 0; }
  setInterval(() => { if (depuis) $('h-temps').textContent = duree(temps()); }, 250);

  /* ---------- Sauvegarde de la partie ---------- */
  function sauver() {
    if (!P || P.etat !== 'joue') { memoire.set('partie', null); return; }
    memoire.set('partie', { niv: P.niv, c: P.c, l: P.l, mine: P.mine.join(''), ouvert: P.ouvert.join(''), drap: P.drap.join(''), temps: temps() });
  }
  function relire() {
    const s = memoire.get('partie', null), N = s && NIVEAUX[s.niv];
    if (!N || !((s.c === N.c && s.l === N.l) || (s.c === N.l && s.l === N.c))) return null;
    const n = s.c * s.l, lis = (t) => typeof t === 'string' && t.length === n && /^[01]+$/.test(t) ? [...t].map(Number) : null;
    const mine = lis(s.mine), ouvert = lis(s.ouvert), drap = lis(s.drap);
    if (!mine || !ouvert || !drap || mine.some((m, i) => m && ouvert[i]) || mine.reduce((a, b) => a + b, 0) !== N.mines) return null;
    const V = voisines(s.c, s.l);
    return { niv: s.niv, c: s.c, l: s.l, mines: N.mines, V, mine, nb: chiffres(V, mine), ouvert, drap, temps: Number(s.temps) || 0, etat: 'joue' };
  }

  /* ---------- Affichage ---------- */
  function taille() {
    if (!P) return;
    const s = $('scene'), t = Math.floor(Math.min((s.clientWidth - 12) / P.c, (s.clientHeight - 12) / P.l, 56));
    if (t > 0) $('grille').style.setProperty('--t', t + 'px');
  }
  function construire() {
    const g = $('grille');
    g.className = ''; g.style.setProperty('--c', P.c);
    g.replaceChildren(...(cases = P.V.map((_, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.i = i; b.tabIndex = i ? -1 : 0;
      return b;
    })));
    cases.forEach((_, i) => peindre(i));
    taille(); bandeau();
  }
  function peindre(i) {
    const b = cases[i], x = i % P.c, y = (i / P.c) | 0;
    let cl = (x + y) % 2 ? 'k a' : 'k', txt = '', dit = 'cachée';
    if (P.ouvert[i]) {
      cl += ' o'; dit = 'vide';
      if (P.nb[i]) { cl += ' n' + P.nb[i]; txt = P.nb[i]; dit = P.nb[i] + (P.nb[i] > 1 ? ' mines autour' : ' mine autour'); }
    } else if (P.etat === 'perdu' && P.mine[i] && !P.drap[i]) {
      cl += i === P.boum ? ' m boum' : ' m'; dit = 'mine';
    } else if (P.drap[i]) {
      cl += ' d'; dit = 'drapeau';
      if (P.etat === 'perdu' && !P.mine[i]) { cl += ' faux'; dit = 'drapeau mal placé'; }
    }
    b.className = cl; b.textContent = txt;
    b.setAttribute('aria-label', `Ligne ${y + 1}, colonne ${x + 1} : ${dit}`);
  }
  function bandeau() {
    $('h-mines').textContent = P.mines - P.drap.reduce((a, b) => a + b, 0);
    $('h-temps').textContent = duree(temps());
    const fini = P.etat === 'gagne' || P.etat === 'perdu';
    $('outils').hidden = fini; $('fin').hidden = !fini;
  }
  function mode(d) {
    modeDrapeau = d;
    $('b-creuser').setAttribute('aria-pressed', !d); $('b-drapeau').setAttribute('aria-pressed', d);
  }
  function montreSons() { for (const id of ['b-sons', 'b-sons-jeu']) $(id).setAttribute('aria-pressed', sons); }

  function titre() {
    arrete(); sauver();
    const sc = memoire.get('scores', {});
    $('niveaux').innerHTML = Object.entries(NIVEAUX).map(([k, N]) => {
      const r = Number(sc[k] && sc[k].record);
      return `<button type="button" class="niv ${k}" data-niv="${k}"><b>${N.nom}</b><span>${N.mines} mines</span><em>${r ? 'Record ' + duree(r) : 'Pas encore gagné'}</em></button>`;
    }).join('');
    const enCours = P && P.etat === 'joue';
    $('b-continuer').hidden = !enCours;
    if (enCours) $('b-continuer').textContent = `Continuer · ${NIVEAUX[P.niv].nom} ${duree(temps())}`;
    $('app').inert = true;
    $('ov-titre').classList.add('show');
  }
  function fermerTitre() { $('ov-titre').classList.remove('show'); $('app').inert = false; taille(); marche(); }

  /* ---------- Jeu ---------- */
  function nouvelle(niv) {
    arrete();
    const N = NIVEAUX[niv], s = $('scene');
    // Écran couché : on couche aussi la grille, pour garder de grandes cases.
    const couche = s.clientWidth > s.clientHeight * 1.15, c = couche ? N.l : N.c, l = couche ? N.c : N.l, n = c * l;
    P = { niv, c, l, mines: N.mines, V: voisines(c, l), mine: null, nb: new Array(n).fill(0), ouvert: new Array(n).fill(0), drap: new Array(n).fill(0), temps: 0, etat: 'pret' };
    mode(false); construire(); sauver(); fermerTitre();
  }

  function creuser(i) {
    if ((P.etat !== 'pret' && P.etat !== 'joue') || P.drap[i]) return;
    if (P.etat === 'pret') {
      Object.assign(P, creer(P.c, P.l, P.mines, i));
      P.etat = 'joue'; marche();
    }
    let cibles = [i];
    if (P.ouvert[i]) {
      // Toucher un chiffre déjà entouré du bon nombre de drapeaux ouvre le reste autour.
      const v = P.V[i];
      if (!P.nb[i] || v.reduce((a, j) => a + P.drap[j], 0) !== P.nb[i]) return;
      cibles = v.filter((j) => !P.ouvert[j] && !P.drap[j]);
      if (!cibles.length) return;
    }
    const touchee = cibles.find((j) => P.mine[j]);
    if (touchee !== undefined) return perdre(touchee);
    const faits = cibles.flatMap((j) => ouvrir(P.V, P.nb, P.ouvert, j, P.drap));
    faits.forEach(peindre);
    if (P.ouvert.reduce((a, b) => a + b, 0) === P.V.length - P.mines) return gagner();
    if (faits.length > 3) SON.zone(); else SON.creuse();
    sauver();
  }

  function drapeau(i) {
    if ((P.etat !== 'pret' && P.etat !== 'joue') || P.ouvert[i]) return;
    P.drap[i] = P.drap[i] ? 0 : 1;
    peindre(i); bandeau(); SON.drapeau(); vibre(15); sauver();
  }

  function perdre(i) {
    arrete(); P.etat = 'perdu'; P.boum = i;
    cases.forEach((_, k) => peindre(k));
    $('grille').classList.add('secoue');
    finir('Boum !', 'Tu as touché une mine.'); SON.boum(); vibre([60, 40, 120]);
  }

  function gagner() {
    arrete(); P.etat = 'gagne';
    P.mine.forEach((m, k) => { P.drap[k] = m; });
    cases.forEach((b, k) => { peindre(k); b.style.setProperty('--r', (k % P.c + ((k / P.c) | 0)) * 25 + 'ms'); });
    $('grille').classList.add('fete');
    const lus = memoire.get('scores', {}), sc = lus && typeof lus === 'object' ? lus : {}, a = sc[P.niv] || {};
    const avant = Number(a.record) || 0, bat = !avant || P.temps < avant;
    sc[P.niv] = { gagnes: (Number(a.gagnes) || 0) + 1, record: Math.max(1, bat ? P.temps : avant) };
    memoire.set('scores', sc);
    finir('Gagné !', duree(P.temps) + (bat ? ' · nouveau record' : ' · record ' + duree(avant)));
    SON.gagne(); vibre(40);
  }

  function finir(t, s) { $('f-titre').textContent = t; $('f-texte').textContent = s; bandeau(); sauver(); }

  /* ---------- Commandes ---------- */
  const grille = $('grille');
  const caseDe = (ev) => { const b = ev.target.closest('.k'); return b ? +b.dataset.i : -1; };
  let appui = null, ignoreClic = false, souris = false;
  const lache = () => { if (appui) clearTimeout(appui.t); appui = null; };

  grille.addEventListener('pointerdown', (ev) => {
    lache(); ignoreClic = false; souris = ev.pointerType === 'mouse';
    const i = caseDe(ev);
    if (i < 0 || souris) return;
    // Appui long au doigt : drapeau, quel que soit l'outil choisi.
    appui = { x: ev.clientX, y: ev.clientY, t: setTimeout(() => { appui = null; ignoreClic = true; drapeau(i); }, 350) };
  });
  grille.addEventListener('pointermove', (ev) => { if (appui && Math.hypot(ev.clientX - appui.x, ev.clientY - appui.y) > 12) lache(); });
  for (const e of ['pointerup', 'pointercancel', 'pointerleave']) grille.addEventListener(e, lache);
  grille.addEventListener('contextmenu', (ev) => { ev.preventDefault(); const i = caseDe(ev); if (souris && i >= 0) drapeau(i); });
  grille.addEventListener('click', (ev) => {
    const i = caseDe(ev);
    if (ignoreClic) { ignoreClic = false; return; }
    if (i < 0) return;
    if (modeDrapeau && !P.ouvert[i]) drapeau(i); else creuser(i);
  });
  grille.addEventListener('keydown', (ev) => {
    const i = caseDe(ev);
    if (i < 0) return;
    ignoreClic = false;
    if (ev.key.toLowerCase() === 'f' && !ev.ctrlKey && !ev.metaKey) { drapeau(i); return; }
    const x = i % P.c, y = (i / P.c) | 0;
    const va = { ArrowLeft: x > 0 && i - 1, ArrowRight: x < P.c - 1 && i + 1, ArrowUp: y > 0 && i - P.c, ArrowDown: y < P.l - 1 && i + P.c }[ev.key];
    if (va === undefined) return;
    ev.preventDefault();
    if (va !== false) { cases[i].tabIndex = -1; cases[va].tabIndex = 0; cases[va].focus(); }
  });

  $('b-creuser').onclick = () => mode(false);
  $('b-drapeau').onclick = () => mode(true);
  $('b-menu').onclick = $('b-niveaux').onclick = titre;
  $('b-rejouer').onclick = () => nouvelle(P.niv);
  $('b-continuer').onclick = fermerTitre;
  $('niveaux').onclick = (ev) => { const b = ev.target.closest('[data-niv]'); if (b) nouvelle(b.dataset.niv); };
  $('b-sons').onclick = $('b-sons-jeu').onclick = () => { sons = !sons; memoire.set('sons', sons); montreSons(); SON.creuse(); };

  document.addEventListener('visibilitychange', () => { if (document.hidden) { arrete(); if (P) sauver(); } else marche(); });
  window.addEventListener('pagehide', () => { arrete(); if (P) sauver(); });
  window.addEventListener('pageshow', marche);
  new ResizeObserver(taille).observe($('scene'));

  montreSons(); mode(false);
  P = relire();
  if (P) construire();
  titre();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
