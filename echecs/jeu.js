(function () {
  'use strict';
  const { CLASSES, NOM, chances, enFrancais, lireUci } = Coeur, { NIVEAUX } = Moteur;
  const $ = (id) => document.getElementById(id);
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  const memoire = {
    get(k, d) { try { const v = localStorage.getItem('echecs.' + k); return v == null ? d : JSON.parse(v) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('echecs.' + k, JSON.stringify(v)); } catch { /* navigation privée */ } }
  };

  // Partie : coul (joueur), niv, coups [{ uci, san, m, avis?, recit? }], evals (une par position), fin ('' | texte), res ('' | v | n | d)
  let P = null;
  let chess = new Chess();   // position actuelle de la partie
  let vue = 0;               // nombre de coups joués dans la position affichée
  let mieux = false;         // on montre la position d'avant, avec le bon coup
  let sel = '', indice = '', promo = null, panne = false, pense = false;
  let tour = 0;              // change à chaque retour en arrière : les calculs en cours sont alors ignorés
  let sons = memoire.get('sons', true) !== false;
  let conseils = memoire.get('conseils', true) !== false;
  let niv = Object.hasOwn(NIVEAUX, memoire.get('niveau', 'gm')) ? memoire.get('niveau', 'gm') : 'gm';
  let choixCoul = ['w', 'b', 'x'].includes(memoire.get('couleur', 'w')) ? memoire.get('couleur', 'w') : 'w';

  /* ---------- Sons ---------- */
  let ac = null;
  function note(f, t, d, vol = .11) {
    if (!sons) return;
    try {
      ac ??= new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state !== 'running') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), q = ac.currentTime + t;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(vol, q); g.gain.exponentialRampToValueAtTime(.0001, q + d);
      o.connect(g).connect(ac.destination); o.start(q); o.stop(q + d);
    } catch { /* pas de son sur cet appareil */ }
  }
  const SON = {
    pose: () => note(330, 0, .08, .16), prise: () => { note(330, 0, .06, .16); note(220, .05, .12, .16); },
    echec: () => { note(587, 0, .1); note(784, .09, .16); }, faux: () => note(165, 0, .22, .16),
    fin: (ok) => (ok ? [523, 659, 784, 1047] : [440, 370, 294]).forEach((f, i) => note(f, i * .13, .3, .13))
  };

  /* ---------- Partie et sauvegarde ---------- */
  const ucis = (n = P.coups.length) => P.coups.slice(0, n).map((c) => c.uci);
  const aMoi = (i) => (i % 2 === 0) === (P.coul === 'w'); // le demi-coup i est-il au joueur ?
  function positionApres(n) { const c = new Chess(); for (const x of P.coups.slice(0, n)) c.move(lireUci(x.uci)); return c; }
  const abrege = (m) => ({ from: m.from, to: m.to, captured: m.captured });

  function sauver() { memoire.set('partie', P && { coul: P.coul, niv: P.niv, coups: ucis(), evals: P.evals, res: P.res, fin: P.fin, compte: P.compte }); }
  function relire() {
    const s = memoire.get('partie', null);
    if (!s || !Object.hasOwn(NIVEAUX, s.niv) || !['w', 'b'].includes(s.coul) || !Array.isArray(s.coups)) return null;
    try {
      const c = new Chess(), coups = s.coups.map((u) => { const fen = c.fen(), m = c.move(lireUci(u)); return { uci: u, san: enFrancais(m.san), m: abrege(m), fen }; });
      const evals = coups.concat(0).map((_, i) => { const e = (s.evals || [])[i]; return e && (Number.isFinite(e.cp) || Number.isFinite(e.mat)) && Array.isArray(e.pv) ? e : null; });
      chess = c;
      return { coul: s.coul, niv: s.niv, coups, evals, res: ['v', 'n', 'd'].includes(s.res) ? s.res : '', fin: String(s.fin || ''), compte: !!s.compte };
    } catch { return null; }
  }

  function terminer(res, fin) {
    P.res = res; P.fin = fin; sel = ''; indice = '';
    if (!P.compte) {
      P.compte = true;
      const lus = memoire.get('scores', {}), sc = lus && typeof lus === 'object' ? lus : {}, a = sc[P.niv] || {};
      a[res] = (Number(a[res]) || 0) + 1; sc[P.niv] = a; memoire.set('scores', sc);
    }
    SON.fin(res === 'v');
  }
  function verifierFin() {
    if (P.res || !chess.isGameOver()) return;
    if (chess.isCheckmate()) { const gagne = chess.turn() !== P.coul; terminer(gagne ? 'v' : 'd', gagne ? 'Échec et mat, tu as gagné !' : 'Échec et mat, tu as perdu.'); }
    else terminer('n', chess.isStalemate() ? 'Partie nulle : pat.' : chess.isThreefoldRepetition() ? 'Partie nulle : même position trois fois.'
      : chess.isInsufficientMaterial() ? 'Partie nulle : plus assez de pièces pour mater.' : 'Partie nulle : 50 coups sans prise ni pion.');
  }

  function poser(uci) {
    const fen = chess.fen(), m = chess.move(lireUci(uci));
    P.coups.push({ uci, san: enFrancais(m.san), m: abrege(m), fen });
    vue = P.coups.length; mieux = false; sel = ''; indice = ''; promo = null;
    if (chess.isCheck()) SON.echec(); else if (m.captured) SON.prise(); else SON.pose();
    verifierFin(); sauver(); peindre(true);
  }

  /* ---------- Le fil de la partie : évaluer, juger, répondre ---------- */
  async function evalDe(i, actuel) {
    if (!P.evals[i]) {
      const c = i === P.coups.length ? chess : positionApres(i);
      const e = c.isCheckmate() ? { mat: 0, pv: [] } : c.isGameOver() ? { cp: 0, pv: [] } : await Moteur.evaluer(ucis(i), actuel);
      if (!actuel()) return null;
      P.evals[i] = e;
    }
    return P.evals[i];
  }
  function commenter(i) {
    const c = P.coups[i], a = P.evals[i], b = P.evals[i + 1], der = i ? P.coups[i - 1].m : null;
    if (!a || !b || c.avis || c.recit) return;
    if (aMoi(i)) c.avis = Coeur.juger(c.fen, c.uci, a, b, i, der); else c.recit = Coeur.raconter(c.fen, c.uci, a, b, der);
  }
  async function avancer() {
    const t = ++tour, actuel = () => t === tour;
    try {
      for (;;) {
        // D'abord tout ce qui manque d'évaluations, dans l'ordre, puis la réponse de l'adversaire.
        for (let i = 0; i <= P.coups.length; i++) {
          await evalDe(i, actuel); if (!actuel()) return;
          if (i) commenter(i - 1);
        }
        panne = false; sauver(); peindre();
        if (P.res || chess.turn() === P.coul) return;
        pense = true; peindre();
        const [uci] = await Promise.all([Moteur.repondre(ucis(), P.niv, actuel), pause(400)]);
        if (!actuel()) return;
        pense = false; poser(uci);
      }
    } catch { if (actuel()) { panne = true; pense = false; peindre(); } }
  }

  function jouer(uci) { poser(uci); avancer(); }

  function nouvelle() {
    P = { coul: choixCoul === 'x' ? (Math.random() < .5 ? 'w' : 'b') : choixCoul, niv, coups: [], evals: [], res: '', fin: '', compte: false };
    chess = new Chess(); vue = 0; mieux = false; sel = ''; indice = ''; promo = null; pense = false;
    sauver(); fermer('ov-titre'); peindre(); avancer();
  }

  // Revient à la position après n coups, et repart de là.
  function repartir(n) {
    P.coups.length = n; P.evals.length = Math.min(P.evals.length, n + 1);
    P.res = ''; P.fin = ''; chess = positionApres(n);
    vue = n; mieux = false; sel = ''; indice = ''; promo = null; pense = false; note(440, 0, .08);
    verifierFin(); sauver(); peindre(); avancer();
  }
  function reprendre() {
    let i = P.coups.length - 1;
    while (i >= 0 && !aMoi(i)) i--;
    if (i >= 0) repartir(i);
  }

  /* ---------- Échiquier ---------- */
  const COL = 'abcdefgh';
  const caseDe = (k) => P && P.coul === 'b' ? COL[7 - k % 8] + (1 + (k >> 3)) : COL[k % 8] + (8 - (k >> 3));
  const rang = (c) => { const x = COL.indexOf(c[0]), y = 8 - c[1]; return P && P.coul === 'b' ? [7 - x, 7 - y] : [x, y]; };
  const cases = Array.from({ length: 64 }, (_, k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'c ' + ((k + (k >> 3)) % 2 ? 'fonce' : 'clair'); b.dataset.k = k; b.tabIndex = k ? -1 : 0;
    b.innerHTML = '<span></span>';
    return b;
  });
  $('cases').append(...cases);

  const enDirect = () => vue === P.coups.length && !mieux;
  const peutJouer = () => P && enDirect() && !P.res && !promo && chess.turn() === P.coul;
  const dernierAMoi = () => { for (let i = P.coups.length - 1; i >= 0; i--) if (aMoi(i)) return i; return -1; };

  function fleche(uci, coul) {
    const [a, b] = rang(uci.slice(0, 2)), [c, d] = rang(uci.slice(2, 4)), n = Math.hypot(c - a, d - b), r = 1 - .28 / n;
    return `<path d="M${a + .5} ${b + .5}L${a + .5 + (c - a) * r} ${b + .5 + (d - b) * r}" stroke="${coul === 'vert' ? '#1f8a4c' : '#c2182b'}" marker-end="url(#pt-${coul})"/>`;
  }

  function peindre(anime) {
    const montre = mieux ? vue - 1 : vue, direct = enDirect();
    const pos = direct ? chess : positionApres(montre), dernier = montre ? P.coups[montre - 1].m : null;
    const echec = pos.isCheck() ? pos.turn() : '';
    const cibles = sel ? new Map(chess.moves({ square: sel, verbose: true }).map((m) => [m.to, m])) : new Map();
    cases.forEach((b, k) => {
      const c = caseDe(k), p = pos.get(c), s = b.firstChild;
      b.dataset.c = c;
      s.className = p ? 'piece ' + p.color + p.type : '';
      s.style.transform = '';
      b.classList.toggle('dernier', !!dernier && (dernier.from === c || dernier.to === c));
      b.classList.toggle('sel', sel === c);
      b.classList.toggle('va', cibles.has(c) && !p); b.classList.toggle('prend', cibles.has(c) && !!p);
      b.classList.toggle('echec', !!p && p.type === 'k' && p.color === echec);
      s.dataset.l = k >= 56 ? c[0] : ''; b.dataset.r = k % 8 === 0 ? c[1] : '';
      b.setAttribute('aria-label', c + (p ? ` ${NOM[p.type]} ${p.color === 'w' ? 'blanc' : 'noir'}${p.type === 'r' || p.type === 'q' ? (p.color === 'w' ? 'he' : 'e') : ''}` : ' vide') + (cibles.has(c) ? ', coup possible' : ''));
    });
    if (anime && dernier && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const [a, b] = rang(dernier.from), [c, d] = rang(dernier.to), el = cases[d * 8 + c].firstChild;
      if (el.animate) el.animate([{ transform: `translate(${(a - c) * 100}%, ${(b - d) * 100}%)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 170, easing: 'ease-out' });
    }

    // Flèches : le bon coup en vert ; la punition d'un mauvais coup en rouge.
    let t = '';
    const vu = vue ? P.coups[vue - 1] : null;
    if (mieux && vu && vu.avis && vu.avis.mieux) t = fleche(vu.avis.mieux, 'vert');
    else if (indice && direct) t = fleche(indice, 'vert');
    else if (!direct && vu && vu.avis && !CLASSES[vu.avis.classe].bon && (conseils || P.res)) { const e = P.evals[vue]; if (e && e.pv[0]) t = fleche(e.pv[0], 'rouge'); }
    $('traits').innerHTML = t;

    $('promo').hidden = !promo;
    $('h-pense').classList.toggle('actif', pense);
    $('h-etat').textContent = P.fin || (pense ? NIVEAUX[P.niv].nom + ' réfléchit…' : !direct ? 'Tu revois la partie' : chess.turn() === P.coul ? (chess.isCheck() ? 'Échec ! À toi' : 'À toi de jouer') : 'J’analyse ton coup…');
    peindreCarte(); peindreCoups();
    $('b-avant').disabled = !montre && !mieux; $('b-apres').disabled = vue >= P.coups.length && !mieux;
    $('b-reprendre').disabled = dernierAMoi() < 0;
    $('b-indice').hidden = !!P.res; $('b-bilan').hidden = !P.res;
    $('b-indice').disabled = !peutJouer();
    $('b-continuer').hidden = !P; $('b-abandon').hidden = !P || !!P.res || !P.coups.length;
  }

  const echap = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  function blocAvis(i) {
    const c = P.coups[i], a = c.avis;
    const num = (i >> 1) + 1 + (i % 2 ? '…' : '.');
    if (!a) return `<p class="gris">${num} ${c.san} : ${panne ? 'pas d’analyse.' : 'analyse en cours…'}</p>`;
    const K = CLASSES[a.classe];
    const boutons = [];
    if (a.mieux) boutons.push(`<button type="button" data-fait="${mieux ? 'coup' : 'mieux'}" data-n="${i + 1}">${mieux ? 'Revoir ton coup' : 'Voir le meilleur coup'}</button>`);
    if (!K.bon) boutons.push(`<button type="button" data-fait="rejouer" data-n="${i}">Rejouer ce coup</button>`);
    return `<p class="titre"><span class="note ${a.classe}">${K.signe}</span><b>${c.san}</b> ${K.nom}</p>${boutons.length ? `<div class="actions">${boutons.join('')}</div>` : ''}<p>${echap(a.textes.join(' '))}</p>`;
  }
  function peindreCarte() {
    let h = '';
    if (panne) h += '<p><b>Le moteur ne démarre pas.</b> Vérifie ta connexion, puis réessaie.</p><div class="actions"><button type="button" data-fait="reessayer">Réessayer</button></div>';
    const cacher = !conseils && !P.res;
    if (indice && enDirect()) h += `<p><b>Indice :</b> suis la flèche verte, ${Coeur.ligne(chess.fen(), [indice], 1)}.</p>`;
    if (!vue) h += P.coups.length ? '<p class="gris">Début de la partie.</p>' : panne ? '' : `<p>${P.coul === 'w' ? 'Tu as les blancs : à toi de commencer. Essaie de prendre le centre avec un pion.' : 'Tu as les noirs : l’adversaire commence.'}</p>`;
    else if (cacher) h += '<p class="gris">Les explications sont coupées. Tu les verras à la fin, ou remets-les dans le menu.</p>';
    else {
      const i = vue - 1, c = P.coups[i];
      if (aMoi(i)) h += blocAvis(i);
      else {
        if (i && vue === P.coups.length) h += blocAvis(i - 1);
        h += `<p class="adv"><b>Adversaire :</b> ${echap(c.recit || c.san + '.')}</p>`;
      }
    }
    if (!enDirect() && !P.res && !mieux) h += `<div class="actions"><button type="button" data-fait="direct">Revenir au présent</button>${aMoi(vue) ? `<button type="button" data-fait="rejouer" data-n="${vue}">Repartir d’ici</button>` : ''}</div>`;
    else if (!enDirect() && P.res && !mieux && aMoi(vue)) h += `<div class="actions"><button type="button" data-fait="rejouer" data-n="${vue}">Repartir d’ici</button></div>`;
    if ($('carte').dataset.h !== h) { $('carte').dataset.h = h; $('carte').innerHTML = h; $('carte').scrollTop = 0; }
  }
  function peindreCoups() {
    $('coups').innerHTML = P.coups.map((c, i) => {
      const cl = c.avis && (conseils || P.res) ? c.avis.classe : '';
      return (i % 2 ? '' : `<i>${(i >> 1) + 1}.</i>`) + `<button type="button" data-n="${i + 1}"${i + 1 === vue ? ' aria-current="true"' : ''}>${c.san}${cl ? `<span class="pt ${cl}"><span class="lu">${CLASSES[cl].nom}</span></span>` : ''}</button>`;
    }).join('');
    const a = $('coups').querySelector('[aria-current]');
    $('coups').scrollLeft = a ? a.offsetLeft - $('coups').clientWidth / 2 + a.offsetWidth / 2 : 0;
  }

  function voir(n, avecMieux) {
    vue = Math.max(0, Math.min(P.coups.length, n)); mieux = !!avecMieux; sel = ''; indice = ''; promo = null; peindre();
  }

  /* ---------- Toucher ou glisser une pièce ---------- */
  function tenter(de, vers) {
    const l = chess.moves({ square: de, verbose: true }).filter((m) => m.to === vers);
    if (!l.length) return false;
    if (l[0].promotion) {
      promo = de + vers; sel = '';
      $('promo').innerHTML = ['q', 'r', 'b', 'n'].map((t) => `<button type="button" data-p="${t}" class="${P.coul}${t}" aria-label="${NOM[t]}"></button>`).join('');
      peindre(); $('promo').firstChild.focus();
    } else jouer(de + vers);
    return true;
  }
  function choisir(c) {
    if (promo) { promo = null; peindre(); return; }
    if (!P) return;
    if (!enDirect()) { if (!P.res) voir(P.coups.length); return; }
    if (!peutJouer()) return;
    if (sel && sel !== c && tenter(sel, c)) return;
    const p = chess.get(c);
    sel = p && p.color === P.coul && sel !== c ? c : '';
    peindre();
  }

  let glisse = null, ignorer = false;
  $('cases').addEventListener('pointerdown', (ev) => {
    ignorer = false;
    const b = ev.target.closest('.c');
    if (!b || !peutJouer() || !ev.isPrimary || ev.button) return;
    const p = chess.get(b.dataset.c);
    if (!p || p.color !== P.coul) return;
    glisse = { b, id: ev.pointerId, x: ev.clientX, y: ev.clientY, actif: false };
  });
  window.addEventListener('pointermove', (ev) => {
    if (!glisse || ev.pointerId !== glisse.id) return;
    const dx = ev.clientX - glisse.x, dy = ev.clientY - glisse.y;
    if (!glisse.actif) {
      if (Math.hypot(dx, dy) < 8) return;
      if (!peutJouer()) { glisse = null; return; }
      glisse.actif = true; sel = glisse.b.dataset.c; peindre(); glisse.b.classList.add('tenue');
    }
    glisse.b.firstChild.style.transform = `translate(${dx}px, ${dy}px) scale(1.25)`;
  });
  function lacher(ev, annule) {
    if (!glisse || ev.pointerId !== glisse.id) return;
    const g = glisse; glisse = null;
    if (!g.actif) return;
    ignorer = true; setTimeout(() => { ignorer = false; }, 50); // le clic qui suit un glissement ne compte pas
    g.b.classList.remove('tenue'); g.b.firstChild.style.transform = '';
    const sous = annule ? null : document.elementsFromPoint(ev.clientX, ev.clientY).find((e) => e.classList.contains('c'));
    const de = g.b.dataset.c;
    if (!peutJouer() || !sous || sous === g.b || !tenter(de, sous.dataset.c)) { sel = ''; peindre(); }
  }
  window.addEventListener('pointerup', (ev) => lacher(ev, false));
  window.addEventListener('pointercancel', (ev) => lacher(ev, true));
  $('cases').addEventListener('click', (ev) => { const b = ev.target.closest('.c'); if (b && !ignorer) choisir(b.dataset.c); });
  $('cases').addEventListener('keydown', (ev) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key], b = ev.target.closest('.c');
    if (!d || !b) return;
    ev.preventDefault(); ev.stopPropagation();
    const k = +b.dataset.k, x = (k % 8 + d[0] + 8) % 8, y = ((k >> 3) + d[1] + 8) % 8, v = cases[y * 8 + x];
    b.tabIndex = -1; v.tabIndex = 0; v.focus();
  });
  $('promo').addEventListener('click', (ev) => { const b = ev.target.closest('[data-p]'); if (b && promo) { const u = promo + b.dataset.p; promo = null; jouer(u); } });

  /* ---------- Bilan ---------- */
  function courbe() {
    const v = P.evals.map((e, i) => { if (!e) return 50; const w = chances(e); return (i % 2 === 0) === (P.coul === 'w') ? w : 100 - w; });
    if (v.length < 3) return '';
    const pts = v.map((y, i) => `${(i / (v.length - 1) * 300).toFixed(1)},${(60 - y * .6).toFixed(1)}`).join(' ');
    return `<figure><svg viewBox="0 -2 300 64" preserveAspectRatio="none" role="img" aria-label="Tes chances de gagner au fil de la partie"><polygon points="0,60 ${pts} 300,60"/><path d="M0 30H300"/><polyline points="${pts}"/></svg><figcaption>Tes chances de gagner, du début à la fin</figcaption></figure>`;
  }
  function ouvrirBilan() {
    const miens = P.coups.map((c, i) => ({ ...c, i })).filter((c) => aMoi(c.i)), faits = miens.filter((c) => c.avis);
    const B = Coeur.bilan(faits.map((c) => c.avis));
    const ligne = (c) => `<button type="button" class="moment" data-n="${c.i + 1}"><span class="note ${c.avis.classe}">${CLASSES[c.avis.classe].signe}</span><span><b>${(c.i >> 1) + 1}. ${c.san}</b> ${echap(c.avis.textes[0] || '')}</span></button>`;
    const pires = faits.filter((c) => !CLASSES[c.avis.classe].bon).sort((a, b) => b.avis.perte - a.avis.perte).slice(0, 3);
    const beaux = faits.filter((c) => c.avis.classe === 'excellent').slice(0, 3);
    $('bilan').innerHTML = `<h1>Bilan</h1><p class="accroche">${P.fin}</p>`
      + (faits.length < miens.length ? '<p>L’analyse n’est pas finie. Rouvre le bilan dans quelques secondes.</p>' : '')
      + (faits.length ? `<p class="precision"><b>${B.precision} %</b> de précision</p>${courbe()}
        <ul class="comptes">${Object.entries(CLASSES).map(([k, K]) => `<li><span class="note ${k}">${K.signe}</span>${K.nom}<b>${B.n[k]}</b></li>`).join('')}</ul>
        ${pires.length ? '<h2>À revoir</h2>' + pires.map(ligne).join('') : ''}${beaux.length ? '<h2>Bien vu</h2>' + beaux.map(ligne).join('') : ''}
        <h2>Conseil</h2><p class="conseil">${B.conseil}</p>` : '')
      + '<button type="button" class="gros" data-f="menu">Nouvelle partie</button><button type="button" class="discret" data-f="fermer">Revoir la partie</button>';
    ouvrir('ov-bilan');
  }

  /* ---------- Menus ---------- */
  function ouvrir(id) { $('app').inert = true; $(id).classList.add('show'); $(id).firstElementChild.scrollTop = 0; }
  function fermer(id) { $(id).classList.remove('show'); $('app').inert = false; }
  function reglages() {
    const sc = memoire.get('scores', {}) || {};
    $('niveaux').innerHTML = Object.entries(NIVEAUX).map(([k, N]) => {
      const v = Number(sc[k] && sc[k].v) || 0;
      return `<button type="button" data-niv="${k}" aria-pressed="${k === niv}"><b>${N.nom}</b><span>${N.texte}${v ? ` · ${v} victoire${v > 1 ? 's' : ''}` : ''}</span></button>`;
    }).join('');
    $('couleurs').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.coul === choixCoul));
    for (const id of ['b-sons', 'b-sons-jeu']) $(id).setAttribute('aria-pressed', sons);
    $('b-conseils').setAttribute('aria-pressed', conseils);
  }
  function menu() { reglages(); ouvrir('ov-titre'); }

  $('b-menu').onclick = menu;
  $('b-continuer').onclick = () => fermer('ov-titre');
  $('b-nouvelle').onclick = nouvelle;
  $('niveaux').onclick = (ev) => { const b = ev.target.closest('[data-niv]'); if (b) { niv = b.dataset.niv; memoire.set('niveau', niv); reglages(); } };
  $('couleurs').onclick = (ev) => { const b = ev.target.closest('[data-coul]'); if (b) { choixCoul = b.dataset.coul; memoire.set('couleur', choixCoul); reglages(); } };
  $('b-sons').onclick = $('b-sons-jeu').onclick = () => { sons = !sons; memoire.set('sons', sons); reglages(); SON.pose(); };
  $('b-conseils').onclick = () => { conseils = !conseils; memoire.set('conseils', conseils); reglages(); if (P) peindre(); };
  $('b-abandon').onclick = () => { fermer('ov-titre'); pense = false; terminer('d', 'Tu as abandonné.'); sauver(); peindre(); avancer(); };
  $('b-avant').onclick = () => voir(vue - 1);
  $('b-apres').onclick = () => voir(mieux ? vue : vue + 1);
  $('b-reprendre').onclick = reprendre;
  $('b-bilan').onclick = ouvrirBilan;
  $('b-indice').onclick = async () => {
    if (!peutJouer()) return;
    const n = P.coups.length;
    for (let k = 0; k < 40 && !P.evals[n] && !panne; k++) await pause(100); // l'analyse de la position arrive
    if (peutJouer() && P.coups.length === n && P.evals[n]) { indice = P.evals[n].pv[0]; sel = ''; peindre(); }
  };
  $('coups').onclick = (ev) => { const b = ev.target.closest('[data-n]'); if (b) voir(+b.dataset.n); };
  $('carte').onclick = (ev) => {
    const b = ev.target.closest('[data-fait]'); if (!b) return;
    const n = +b.dataset.n;
    ({ mieux: () => voir(n, true), coup: () => voir(n), rejouer: () => repartir(n), direct: () => voir(P.coups.length), reessayer: () => { panne = false; peindre(); avancer(); } })[b.dataset.fait]();
  };
  $('bilan').onclick = (ev) => {
    const m = ev.target.closest('[data-n]'), f = ev.target.closest('[data-f]');
    if (m) { fermer('ov-bilan'); voir(+m.dataset.n); } else if (f) { fermer('ov-bilan'); if (f.dataset.f === 'menu') menu(); }
  };
  document.addEventListener('keydown', (ev) => {
    if (!P || document.querySelector('.overlay.show')) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); reprendre(); }
    else if (ev.key === 'ArrowLeft') $('b-avant').click();
    else if (ev.key === 'ArrowRight') $('b-apres').click();
    else if (ev.key === 'Escape') { sel = ''; promo = null; peindre(); }
  });

  P = relire();
  if (P) { for (let i = 0; i < P.coups.length; i++) commenter(i); vue = P.coups.length; peindre(); avancer(); }
  else Moteur.demarrer().catch(() => {}); // on charge le moteur pendant que le joueur choisit
  menu();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
