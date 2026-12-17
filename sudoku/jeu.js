(function () {
  'use strict';
  const { NIVEAUX, PAIRS, creer } = Coeur;
  const $ = (id) => document.getElementById(id);

  const memoire = {
    get(k, d) { try { const v = localStorage.getItem('sudoku.' + k); return v == null ? d : JSON.parse(v) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('sudoku.' + k, JSON.stringify(v)); } catch { /* navigation privée */ } }
  };
  const duree = (ms) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  let P = null;        // partie en cours : depart, solution, g (chiffres), notes (9 bits par case)
  let sel = -1;        // case choisie
  let notesOn = false;
  let depuis = 0;      // instant de reprise du chrono, 0 = arrêté
  let sons = memoire.get('sons', true) !== false;
  let erreurs = memoire.get('erreurs', true) !== false;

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
    pose: () => note(523, 0, .1), note: () => note(720, 0, .05, .06), faux: () => note(165, 0, .22, .16),
    gagne: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * .11, .3, .13))
  };

  /* ---------- Chrono ---------- */
  const temps = () => P ? P.temps + (depuis ? Date.now() - depuis : 0) : 0;
  function marche() { if (P && !P.fini && !depuis && !document.hidden && !$('ov-titre').classList.contains('show')) depuis = Date.now(); }
  function arrete() { if (P && depuis) P.temps = temps(); depuis = 0; }
  setInterval(() => { if (depuis) $('h-temps').textContent = duree(temps()); }, 250);

  /* ---------- Sauvegarde de la partie ---------- */
  function sauver() {
    if (!P || P.fini) { memoire.set('partie', null); return; }
    memoire.set('partie', { niv: P.niv, depart: P.depart.join(''), solution: P.solution.join(''), g: P.g.join(''), notes: P.notes, temps: temps(), aides: P.aides });
  }
  function relire() {
    const s = memoire.get('partie', null);
    if (!s || !Object.hasOwn(NIVEAUX, s.niv)) return null;
    const lis = (t, re) => typeof t === 'string' && re.test(t) ? [...t].map(Number) : null;
    const depart = lis(s.depart, /^[0-9]{81}$/), solution = lis(s.solution, /^[1-9]{81}$/), g = lis(s.g, /^[0-9]{81}$/);
    if (!depart || !solution || !g || depart.some((v, i) => v && (v !== solution[i] || v !== g[i]))) return null;
    const notes = Array.isArray(s.notes) && s.notes.length === 81 ? s.notes.map((n) => n & 511) : new Array(81).fill(0);
    return { niv: s.niv, depart, solution, g, notes, temps: Number(s.temps) || 0, aides: Number(s.aides) || 0, avant: [], fini: false };
  }

  /* ---------- Affichage ---------- */
  const cases = Array.from({ length: 81 }, (_, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.i = i; b.tabIndex = -1;
    return b;
  });
  $('grille').append(...cases);
  const touches = Array.from({ length: 9 }, (_, k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.v = k + 1; b.innerHTML = `<b>${k + 1}</b><small></small>`;
    return b;
  });
  $('pave').append(...touches);

  function taille() {
    const s = $('scene'), t = Math.floor(Math.min((s.clientWidth - 14) / 9, (s.clientHeight - 14) / 9, 62));
    if (t > 0) $('grille').style.setProperty('--t', t + 'px');
  }
  const fausse = (i) => P.g[i] && !P.depart[i] && P.g[i] !== P.solution[i];

  function peindre() {
    const v = sel >= 0 ? P.g[sel] : 0;
    cases.forEach((b, i) => {
      const x = i % 9, y = (i / 9) | 0, n = P.g[i];
      let cl = 'k';
      if (x % 3 === 2 && x < 8) cl += ' dr';
      if (y % 3 === 2 && y < 8) cl += ' ba';
      if (P.depart[i]) cl += ' fixe';
      if (i === sel) cl += ' sel'; else if (v && n === v) cl += ' meme'; else if (sel >= 0 && PAIRS[sel].includes(i)) cl += ' lie';
      const faux = erreurs && fausse(i);
      if (faux) cl += ' faux';
      b.className = cl; b.tabIndex = i === Math.max(sel, 0) ? 0 : -1;
      let dit = 'vide', html = '';
      if (n) { html = n; dit = n + (P.depart[i] ? ', donné' : '') + (faux ? ', faux' : ''); }
      else if (P.notes[i]) {
        const l = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((c) => P.notes[i] >> (c - 1) & 1);
        html = '<span class="notes">' + l.map((c) => `<i class="${c === v ? 'vu' : ''}" style="grid-area:${((c - 1) / 3 | 0) + 1}/${(c - 1) % 3 + 1}">${c}</i>`).join('') + '</span>';
        dit = 'notes ' + l.join(' ');
      }
      b.innerHTML = html;
      b.setAttribute('aria-label', `Ligne ${y + 1}, colonne ${x + 1} : ${dit}`);
    });
    touches.forEach((b, k) => {
      const reste = 9 - P.g.filter((n) => n === k + 1).length;
      b.lastChild.textContent = reste > 0 ? reste : '';
      b.classList.toggle('fini', reste <= 0);
      b.setAttribute('aria-label', `${k + 1}, reste ${Math.max(0, reste)}`);
    });
    $('b-notes').setAttribute('aria-pressed', notesOn);
    $('b-annuler').disabled = !P.avant.length;
    $('h-niv').textContent = NIVEAUX[P.niv].nom;
    $('h-temps').textContent = duree(temps());
    $('outils').hidden = $('pave').hidden = P.fini; $('fin').hidden = !P.fini;
  }

  let minuteur = 0;
  function message(t) { $('toast').textContent = t; $('toast').classList.add('show'); clearTimeout(minuteur); minuteur = setTimeout(() => $('toast').classList.remove('show'), 2600); }

  function montreReglages() {
    for (const id of ['b-sons', 'b-sons-jeu']) $(id).setAttribute('aria-pressed', sons);
    $('b-erreurs').setAttribute('aria-pressed', erreurs);
  }

  function titre() {
    arrete(); sauver();
    const sc = memoire.get('scores', {});
    $('niveaux').innerHTML = Object.entries(NIVEAUX).map(([k, N]) => {
      const n = Number(sc[k] && sc[k].gagnes) || 0, r = Number(sc[k] && sc[k].record) || 0;
      return `<button type="button" class="niv ${k}" data-niv="${k}"><b>${N.nom}</b><span>${n ? n + (n > 1 ? ' réussies' : ' réussie') : ''}</span><em>${r ? 'Record ' + duree(r) : 'Pas encore de record'}</em></button>`;
    }).join('');
    const enCours = P && !P.fini;
    $('b-continuer').hidden = !enCours;
    if (enCours) $('b-continuer').textContent = `Continuer · ${NIVEAUX[P.niv].nom} ${duree(temps())}`;
    $('app').inert = true;
    $('ov-titre').classList.add('show');
  }
  function fermerTitre() { $('ov-titre').classList.remove('show'); $('app').inert = false; taille(); marche(); }

  /* ---------- Jeu ---------- */
  function nouvelle(niv) {
    arrete();
    const { depart, solution } = creer(niv);
    P = { niv, depart, solution, g: depart.slice(), notes: new Array(81).fill(0), temps: 0, aides: 0, avant: [], fini: false };
    sel = -1; notesOn = false; $('grille').classList.remove('fete');
    peindre(); sauver(); fermerTitre();
  }

  const retenir = () => { P.avant.push([P.g.slice(), P.notes.slice()]); if (P.avant.length > 200) P.avant.shift(); };

  function mettre(i, v) {
    P.g[i] = v; P.notes[i] = 0;
    for (const j of PAIRS[i]) P.notes[j] &= ~(1 << (v - 1)); // ce chiffre n'est plus possible autour
  }

  function jouer(v) {
    if (!P || P.fini) return;
    if (sel < 0) { message('Choisis d’abord une case.'); return; }
    if (P.depart[sel]) { message('Ce chiffre est donné, il ne change pas.'); return; }
    if (notesOn) {
      if (P.g[sel]) { message('Efface d’abord le chiffre de cette case.'); return; }
      retenir(); P.notes[sel] ^= 1 << (v - 1); SON.note();
    } else if (P.g[sel] === v) return effacer();
    else {
      retenir(); mettre(sel, v);
      if (erreurs && fausse(sel)) SON.faux(); else SON.pose();
    }
    suite();
  }
  function effacer() {
    if (!P || P.fini || sel < 0 || P.depart[sel] || !(P.g[sel] || P.notes[sel])) return;
    retenir(); P.g[sel] = 0; P.notes[sel] = 0; SON.note(); suite();
  }
  function annuler() {
    if (!P || P.fini || !P.avant.length) return;
    [P.g, P.notes] = P.avant.pop(); SON.note(); suite();
  }
  function aide() {
    if (!P || P.fini) return;
    // La case choisie si elle n'est pas juste, sinon une erreur, sinon une case vide au hasard.
    let i = sel >= 0 && P.g[sel] !== P.solution[sel] ? sel : P.g.findIndex((_, k) => fausse(k));
    if (i < 0) { const vides = cases.map((_, k) => k).filter((k) => !P.g[k]); i = vides[Math.floor(Math.random() * vides.length)]; }
    retenir(); sel = i; mettre(i, P.solution[i]); P.aides++; SON.pose(); suite();
  }
  function suite() {
    if (P.g.every((n, i) => n === P.solution[i])) return gagner();
    peindre(); sauver();
    if (P.g.every(Boolean)) message('La grille est remplie, mais il reste une erreur.');
  }
  function gagner() {
    arrete(); P.fini = true; sel = -1; peindre();
    cases.forEach((b, k) => b.style.setProperty('--r', (k % 9 + ((k / 9) | 0)) * 30 + 'ms'));
    $('grille').classList.add('fete');
    const lus = memoire.get('scores', {}), sc = lus && typeof lus === 'object' ? lus : {}, a = sc[P.niv] || {};
    const avant = Number(a.record) || 0, bat = !P.aides && (!avant || P.temps < avant);
    // Avec une aide, la grille compte comme réussie mais pas pour le record.
    sc[P.niv] = { gagnes: (Number(a.gagnes) || 0) + 1, record: bat ? Math.max(1, P.temps) : avant };
    memoire.set('scores', sc);
    $('f-texte').textContent = duree(P.temps) + (bat ? ' · nouveau record' : P.aides ? ` · ${P.aides} aide${P.aides > 1 ? 's' : ''}` : ' · record ' + duree(avant));
    sauver(); SON.gagne(); if (navigator.vibrate) navigator.vibrate(40);
  }

  /* ---------- Commandes ---------- */
  $('grille').addEventListener('click', (ev) => {
    const b = ev.target.closest('.k');
    if (b && P && !P.fini) { sel = +b.dataset.i; peindre(); }
  });
  $('pave').addEventListener('click', (ev) => { const b = ev.target.closest('[data-v]'); if (b) jouer(+b.dataset.v); });
  document.addEventListener('keydown', (ev) => {
    if (!P || P.fini || $('ov-titre').classList.contains('show')) return;
    const t = ev.key.toLowerCase();
    if ((ev.ctrlKey || ev.metaKey) && t === 'z') { ev.preventDefault(); annuler(); return; }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    // ev.code : sur un clavier belge, la rangée du haut donne &, é, "… sans la touche Maj.
    const c = /^[1-9]$/.test(t) ? t : (/^Digit([1-9])$/.exec(ev.code) || [])[1];
    if (c) { ev.preventDefault(); jouer(+c); return; }
    if (t === 'backspace' || t === 'delete') { ev.preventDefault(); effacer(); return; }
    if (t === 'n') { notesOn = !notesOn; peindre(); return; }
    const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[t];
    if (!d) return;
    ev.preventDefault();
    if (sel < 0) sel = 40;
    else sel = ((sel / 9 | 0) + d[1] + 9) % 9 * 9 + (sel % 9 + d[0] + 9) % 9;
    peindre(); cases[sel].focus();
  });

  $('b-notes').onclick = () => { notesOn = !notesOn; peindre(); };
  $('b-effacer').onclick = effacer;
  $('b-annuler').onclick = annuler;
  $('b-aide').onclick = aide;
  $('b-menu').onclick = $('b-niveaux').onclick = titre;
  $('b-rejouer').onclick = () => nouvelle(P.niv);
  $('b-continuer').onclick = fermerTitre;
  $('niveaux').onclick = (ev) => { const b = ev.target.closest('[data-niv]'); if (b) nouvelle(b.dataset.niv); };
  $('b-sons').onclick = $('b-sons-jeu').onclick = () => { sons = !sons; memoire.set('sons', sons); montreReglages(); SON.pose(); };
  $('b-erreurs').onclick = () => { erreurs = !erreurs; memoire.set('erreurs', erreurs); montreReglages(); if (P) peindre(); };

  document.addEventListener('visibilitychange', () => { if (document.hidden) { arrete(); if (P) sauver(); } else marche(); });
  window.addEventListener('pagehide', () => { arrete(); if (P) sauver(); });
  window.addEventListener('pageshow', marche);
  new ResizeObserver(taille).observe($('scene'));

  montreReglages();
  P = relire();
  if (P) peindre();
  titre();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
