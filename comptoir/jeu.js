(function () {
  'use strict';
  const C = globalThis.Coeur, { PLATS } = C;
  const $ = (id) => document.getElementById(id);
  const memoire = {
    get(k, d) { try { const v = localStorage.getItem('comptoir.' + k); return v == null ? d : JSON.parse(v) ?? d; } catch { return d; } },
    set(k, v) { try { if (v === undefined) localStorage.removeItem('comptoir.' + k); else localStorage.setItem('comptoir.' + k, JSON.stringify(v)); } catch { /* navigation privée */ } }
  };
  const RETOURS = 3;

  /* ---------- Dessins des plats ---------- */
  const riz = '<ellipse cx="24" cy="33" rx="17" ry="8.5" fill="#e8dfcc"/><ellipse cx="24" cy="31" rx="17" ry="8.5" fill="#fffbf2"/><path d="M12 31h3M20 34h3M29 32h3" stroke="#e8e0cf" stroke-width="1.6" stroke-linecap="round"/>';
  const tranche = (c, c2) => `<path d="M6.5 27c0-8 9-12 18-12s17.5 4 17.5 11c0 3-3 4.5-6 4.8-7 .8-17 .8-24 .2-3.5-.4-5.5-1.6-5.5-4z" fill="${c2}"/><path d="M6.5 25.5c0-8 9-12 18-12s17.5 4 17.5 11c0 3-3 4.5-6 4.8-7 .8-17 .8-24 .2-3.5-.4-5.5-1.6-5.5-4z" fill="${c}"/>`;
  const DESSINS = {
    saumon: riz + tranche('#ff8b4e', '#e5662f') + '<path d="M15 16c3 3 3.5 8 2 13M23.5 14.5c3 3.5 3.5 9 2 15M32 15.5c3 3 3.5 8 2 13.5" stroke="#ffd6bd" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
    thon: riz + tranche('#e23a4f', '#b8273b') + '<path d="M13 19c5-3 14-3.5 21-1" stroke="#ff8d9a" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    crevette: riz + '<path d="M9 27c-1-7 6-12 15-12 7 0 12 3 14 7l5-4c1 3 0 7-2 9l3 4c-3 1-6 0-8-1-3 2-8 3-14 3-7 0-12-2-13-6z" fill="#e9573b"/><path d="M9 26c0-6 6-10 15-10 7 0 12 3 14 7-2 4-8 6-15 6-7 0-12-1-14-3z" fill="#ffa07a"/><path d="M16 17c1 3 1 7 0 10M22 16c1 3 1 8 0 11M28 16.5c1 3 1 7.5 0 10.5" stroke="#fff2ea" stroke-width="2" fill="none" stroke-linecap="round"/>',
    tamago: riz + '<rect x="7" y="13" width="34" height="15" rx="4" fill="#e8b21c"/><rect x="7" y="11.5" width="34" height="14" rx="4" fill="#ffd84a"/><path d="M11 16h26" stroke="#fff0a6" stroke-width="2" stroke-linecap="round"/><rect x="20" y="10" width="8" height="26" rx="1.5" fill="#203a2c"/>',
    onigiri: '<path d="M24 6c3 0 5 2 7 5l11 19c2 4 0 9-5 9H11c-5 0-7-5-5-9l11-19c2-3 4-5 7-5z" fill="#e6dcc8"/><path d="M24 5c3 0 5 2 7 5l11 18c2 4 0 9-5 9H11c-5 0-7-5-5-9l11-18c2-3 4-5 7-5z" fill="#fffbf2"/><rect x="15" y="25" width="18" height="13" rx="2" fill="#203a2c"/><path d="M17 27h14" stroke="#3d5c48" stroke-width="1.5"/><circle cx="19" cy="15" r="1.3" fill="#e8e0cf"/><circle cx="28" cy="18" r="1.3" fill="#e8e0cf"/>',
    maki: '<circle cx="24" cy="26" r="17" fill="#18271f"/><circle cx="24" cy="24" r="17" fill="#2b4636"/><circle cx="24" cy="24" r="13" fill="#fffbf2"/><circle cx="22" cy="22" r="5" fill="#ff8b4e"/><circle cx="27.5" cy="27" r="4" fill="#6cc04a"/><circle cx="27.5" cy="27" r="2" fill="#b6e59b"/><path d="M14 18h2M31 16h2M16 31h2" stroke="#e8e0cf" stroke-width="1.6" stroke-linecap="round"/>',
    poulpe: riz + tranche('#f7d4dc', '#d6a0ae') + '<path d="M7 26c4 3 30 3 34-1" stroke="#b5405a" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="15" cy="19" r="2" fill="#e3a0b0"/><circle cx="23" cy="17" r="2" fill="#e3a0b0"/><circle cx="31" cy="18.5" r="2" fill="#e3a0b0"/><rect x="21" y="12" width="6" height="24" rx="1.5" fill="#203a2c"/>',
    oeufs: '<path d="M8 20v13c0 4 7 6 16 6s16-2 16-6V20z" fill="#203a2c"/><path d="M8 26c5 3 27 3 32 0" stroke="#3d5c48" stroke-width="1.5" fill="none"/><ellipse cx="24" cy="20" rx="16" ry="7" fill="#c63c1c"/>' +
      [[14, 19], [19, 16], [24, 19], [29, 16], [34, 19], [19, 22], [29, 22], [24, 15]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#ff6a2c"/><circle cx="${x - 1}" cy="${y - 1}" r="1" fill="#ffd2b0"/>`).join('') +
      '<ellipse cx="11.5" cy="19" rx="3" ry="4" fill="#6cc04a" transform="rotate(-20 11.5 19)"/>'
  };
  $('defs').innerHTML = PLATS.map((p) => `<symbol id="p-${p.id}" viewBox="0 0 48 48">${DESSINS[p.id]}</symbol>`).join('');
  const plat = (t) => `<svg class="plat" viewBox="0 0 48 48" aria-hidden="true"><use href="#p-${PLATS[t].id}"/></svg>`;

  /* ---------- Têtes des clients (toujours la même pour un même client) ---------- */
  const PEAUX = ['#ffd9b8', '#f1bd8e', '#d99a68', '#a86b44', '#7a4a2e', '#ffe3c9'];
  const CHEVEUX = ['#2d1d16', '#5a3520', '#c8742d', '#e8c25a', '#8a8a8a', '#1d1d2b', '#b2442e'];
  const HAUTS = ['#e6533c', '#3b82c4', '#2f9a6a', '#8b5cc7', '#f2a93b', '#e0628f'];
  function tete(id) {
    const h = (k) => { let x = (id * 2654435761 + k * 40503) >>> 0; x ^= x >>> 13; x = Math.imul(x, 1274126177) >>> 0; return x; };
    const peau = PEAUX[h(1) % PEAUX.length], ch = CHEVEUX[h(2) % CHEVEUX.length], haut = HAUTS[h(3) % HAUTS.length], st = h(4) % 5;
    const coiffe = [
      `<path d="M14 30c-2-13 7-21 18-21s20 8 18 21c-3-6-9-9-18-9s-15 3-18 9z" fill="${ch}"/>`,
      `<path d="M11 40c-3-18 6-30 21-30s24 12 21 30c-1-8-3-13-5-15-4 3-10 4-16 4s-12-1-16-4c-2 2-4 7-5 15z" fill="${ch}"/>`,
      `<circle cx="32" cy="9" r="7" fill="${ch}"/><path d="M14 29c-1-12 7-19 18-19s19 7 18 19c-4-5-10-8-18-8s-14 3-18 8z" fill="${ch}"/>`,
      `<path d="M15 27c0-10 7-16 17-16s17 6 17 16c-5-3-11-4-17-4s-12 1-17 4z" fill="${ch}"/><path d="M13 26h38v-4c-4-6-10-9-19-9s-15 3-19 9z" fill="${haut}"/>`,
      `<path d="M13 31c-3-14 6-22 19-22s22 8 19 22l-3-8-5 5-4-7-7 6-7-6-4 7-5-5z" fill="${ch}"/>`
    ][st];
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 64c0-12 10-18 22-18s22 6 22 18z" fill="${haut}"/><rect x="27" y="40" width="10" height="9" fill="${peau}"/>` +
      `<circle cx="32" cy="30" r="17" fill="${peau}"/>${coiffe}<circle cx="25.5" cy="31" r="2.3" fill="#2b1d18"/><circle cx="38.5" cy="31" r="2.3" fill="#2b1d18"/>` +
      `<circle cx="22" cy="37" r="2.6" fill="#ff8a8a" opacity=".45"/><circle cx="42" cy="37" r="2.6" fill="#ff8a8a" opacity=".45"/><path d="M27.5 38.5c3 3 6 3 9 0" stroke="#2b1d18" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
  }

  /* ---------- Sons ---------- */
  let sons = memoire.get('sons', true) !== false, ac = null;
  function note(f, t, d, type = 'sine', vol = .1, vers = f) {
    if (!sons) return;
    try {
      ac ??= new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state !== 'running') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), q = ac.currentTime + t;
      o.type = type; o.frequency.setValueAtTime(f, q); o.frequency.exponentialRampToValueAtTime(vers, q + d);
      g.gain.setValueAtTime(vol, q); g.gain.exponentialRampToValueAtTime(.0001, q + d);
      o.connect(g).connect(ac.destination); o.start(q); o.stop(q + d);
    } catch { /* pas de son */ }
  }
  const SON = {
    sert: (i) => note(520 + i * 45, .25 + i * .05, .09, 'triangle', .09, 700 + i * 45),
    pose: (i) => note(200, .25 + i * .05, .1, 'sine', .14, 140),
    part: (d) => [784, 988, 1175].forEach((f, i) => note(f, d + i * .07, .18, 'triangle', .08)),
    perdu: () => { note(260, .2, .45, 'sawtooth', .1, 90); note(200, .35, .5, 'square', .05, 70); },
    gagne: () => [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, .3 + i * .1, .3, 'triangle', .1)),
    clic: () => note(600, 0, .05, 'triangle', .06, 700)
  };
  const vibre = (ms) => { if (navigator.vibrate) try { navigator.vibrate(ms); } catch { /* */ } };

  /* ---------- État ---------- */
  let P = null, historique = [], retours = RETOURS;
  const niveau = () => Math.max(1, memoire.get('niveau', 1) | 0);
  function sauver() { if (P && P.etat === 'joue') memoire.set('partie', { p: { ...P, ev: [] }, retours }); else memoire.set('partie', undefined); }

  /* ---------- Affichage ---------- */
  function dessinerPlaces(nouveaux = []) {
    $('places').style.setProperty('--n', P.places.length);
    $('places').innerHTML = P.places.map((c, i) => c
      ? `<div class="client${nouveaux.includes(i) ? ' arrive' : ''}" data-i="${i}"><div class="bulle" aria-label="Veut ${c.reste} ${PLATS[c.t].nom}">${plat(c.t)}<b>${c.reste}</b></div><div class="tete">${tete(c.id)}</div></div>`
      : `<div class="client vide" data-i="${i}"><div class="tete"></div></div>`).join('');
  }
  function dessinerPlateau(arrivees = {}) {
    const n = P.plateau.length, libre = P.cap - n;
    $('plateau').innerHTML = Array.from({ length: P.cap }, (_, j) => j < n
      ? `<div class="case plein${j in arrivees ? ' pop' : ''}" style="${j in arrivees ? `animation-delay:${arrivees[j]}ms;animation-fill-mode:backwards` : ''}">${plat(P.plateau[j])}</div>`
      : '<div class="case"></div>').join('');
    $('plateau').classList.toggle('danger', libre <= 2 && libre > 0);
    $('plateau').classList.toggle('plein-plein', libre === 0);
    $('plateau-info').textContent = libre === 0 ? 'Plateau plein !' : `Plateau : ${libre} place${libre > 1 ? 's' : ''} libre${libre > 1 ? 's' : ''}`;
  }
  function dessinerColonnes() {
    const z = $('colonnes'), h = z.clientHeight - 8, w = z.clientWidth / P.cols.length - 8;
    const L = Math.max(1, ...P.cols.map((c) => c.length)), t = Math.max(18, Math.min(52, w));
    const m = L > 1 && L * t > h ? Math.max(-t * .72, (h - t) / (L - 1) - t) : 0;
    z.style.setProperty('--c', P.cols.length); z.style.setProperty('--t', t + 'px'); z.style.setProperty('--m', m + 'px');
    z.innerHTML = P.cols.map((col, c) => {
      const k = C.dessus(col), it = col.map((x, j) => `<div class="it${j >= col.length - k ? ' haut' : ''}" style="z-index:${j}">${plat(x)}</div>`).reverse().join('');
      const nom = col.length ? `${k} ${PLATS[col[col.length - 1]].nom} en haut` : 'vide';
      return `<button type="button" class="col${col.length ? '' : ' vide'}" data-c="${c}" ${col.length && P.etat === 'joue' ? '' : 'disabled'} aria-label="Colonne ${c + 1} : ${nom}">${it}</button>`;
    }).join('');
  }
  function dessinerHud() {
    $('h-niveau').innerHTML = `Niveau <b>${P.n}</b>`;
    $('h-n').textContent = P.servis; $('h-total').textContent = P.total;
    $('h-barre').style.width = (100 * P.servis / P.total) + '%';
    $('h-annuler').textContent = retours;
    $('b-annuler').disabled = !retours || !historique.length;
  }
  function tout() { finir(); dessinerHud(); dessinerPlaces(); dessinerPlateau(); dessinerColonnes(); }

  // Un plat qui vole d'un endroit à un autre.
  function voler(t, de, vers, delai, taille) {
    if (!de || !vers || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const v = document.createElement('div'); v.innerHTML = plat(t); const e = v.firstChild;
    e.style.width = e.style.height = taille + 'px'; $('vol').append(e);
    const a = [de.x + de.width / 2 - taille / 2, de.y + de.height / 2 - taille / 2], b = [vers.x + vers.width / 2 - taille / 2, vers.y + vers.height / 2 - taille / 2];
    const anim = e.animate([
      { transform: `translate(${a[0]}px,${a[1]}px) scale(1)`, opacity: 1 },
      { transform: `translate(${(a[0] + b[0]) / 2}px,${Math.min(a[1], b[1]) - 30}px) scale(1.1)`, opacity: 1, offset: .5 },
      { transform: `translate(${b[0]}px,${b[1]}px) scale(.8)`, opacity: 1 }
    ], { duration: 300, delay: delai, easing: 'ease-in-out', fill: 'backwards' });
    anim.onfinish = anim.oncancel = () => e.remove();
  }

  /* ---------- Jouer ---------- */
  function toucher(c) {
    if (!P || P.etat !== 'joue' || !P.cols[c] || !P.cols[c].length) return;
    // Positions avant le coup : les plats du haut de la colonne et les cases du plateau.
    const its = [...$('colonnes').children[c].querySelectorAll('.it')].map((e) => e.getBoundingClientRect());
    const casesAvant = [...$('plateau').children].map((e) => e.getBoundingClientRect());
    const taille = its[0] ? its[0].width : 40;
    historique.push(C.copie(P)); if (historique.length > 30) historique.shift();
    C.jouer(P, c);
    const ev = P.ev.splice(0);
    const nouveaux = ev.filter((e) => e.type === 'arrive').map((e) => e.place);
    const arrivees = {}; let n = 0, s = 0, sp = 0;
    dessinerHud(); dessinerColonnes(); dessinerPlaces(nouveaux);
    const bulles = [...$('places').children].map((e) => e.querySelector('.bulle')?.getBoundingClientRect() || e.getBoundingClientRect());
    ev.filter((e) => e.type === 'pose').forEach((e) => { arrivees[e.case] = 60 + 40 * ev.indexOf(e) + 240; });
    dessinerPlateau(arrivees);
    const casesApres = [...$('plateau').children].map((e) => e.getBoundingClientRect());
    for (const e of ev) {
      if (e.type === 'sert') {
        const de = e.de === 'plateau' ? casesAvant[e.case] || casesApres[e.case] : its[n++];
        voler(e.t, de, bulles[e.place], 40 * ev.indexOf(e), taille); SON.sert(s++);
      } else if (e.type === 'pose') { voler(e.t, its[n++], casesApres[e.case], 40 * ev.indexOf(e), taille); SON.pose(sp++); }
      else if (e.type === 'deborde') { voler(e.t, its[n++], $('plateau').getBoundingClientRect(), 40 * ev.indexOf(e), taille); }
      else if (e.type === 'part') SON.part(.3 + 0.04 * ev.indexOf(e));
    }
    const servis = new Set(ev.filter((e) => e.type === 'sert').map((e) => e.place));
    servis.forEach((i) => { if (nouveaux.includes(i)) return; const cl = $('places').children[i]; cl?.classList.add('content'); cl?.querySelector('.bulle')?.classList.add('tilt'); });
    if (P.etat === 'perdu') { SON.perdu(); vibre([60, 40, 120]); $('plateau').classList.add('secoue'); }
    if (P.etat === 'gagne') { SON.gagne(); memoire.set('niveau', Math.max(niveau(), P.n + 1)); }
    sauver(); finir(); if (P.etat !== 'joue') dessinerColonnes();
  }

  function annuler() {
    if (!retours || !historique.length) return;
    P = historique.pop(); retours--; SON.clic(); tout(); sauver();
  }

  function finir() {
    const f = $('fin'); f.hidden = P.etat === 'joue';
    if (P.etat === 'gagne') {
      $('f-titre').textContent = `Bravo ! Niveau ${P.n} réussi`;
      $('f-texte').textContent = 'Tous les clients sont servis.';
      $('b-fin-annuler').hidden = true; $('b-fin').textContent = `Niveau ${P.n + 1}`;
    } else if (P.etat === 'perdu') {
      $('f-titre').textContent = 'Le plateau déborde !';
      $('f-texte').textContent = retours && historique.length ? `Annule ce coup (${retours} retour${retours > 1 ? 's' : ''}).` : 'Chaque niveau peut être gagné.';
      $('b-fin-annuler').hidden = !(retours && historique.length); $('b-fin').textContent = 'Rejouer';
    }
  }

  function lancer(n) { P = C.creer(n); historique = []; retours = RETOURS; tout(); sauver(); }

  /* ---------- Accueil ---------- */
  function montreSons() { $('b-sons').setAttribute('aria-pressed', sons); }
  function accueil() {
    const s = P && P.etat === 'joue' && (P.servis > 0 || historique.length);
    $('b-jouer').textContent = s ? `Continuer · niveau ${P.n}` : `Jouer · niveau ${P && P.etat === 'joue' ? P.n : niveau()}`;
    $('b-recommencer').hidden = !s;
    montreSons(); $('app').inert = true; $('ov-titre').classList.add('show');
  }
  function fermer() { $('ov-titre').classList.remove('show'); $('app').inert = false; }

  $('b-jouer').onclick = () => { fermer(); if (!P || P.etat !== 'joue') lancer(niveau()); else { tout(); sauver(); } };
  $('b-recommencer').onclick = () => { fermer(); lancer(P.n); };
  $('b-menu').onclick = accueil;
  $('b-annuler').onclick = annuler; $('b-fin-annuler').onclick = annuler;
  $('b-fin').onclick = () => lancer(P.etat === 'gagne' ? P.n + 1 : P.n);
  $('b-sons').onclick = () => { sons = !sons; memoire.set('sons', sons); montreSons(); SON.clic(); };
  $('colonnes').addEventListener('click', (e) => { const b = e.target.closest('.col'); if (b && !b.disabled) toucher(+b.dataset.c); });
  document.addEventListener('keydown', (e) => {
    if ($('ov-titre').classList.contains('show')) return;
    if (/^[1-5]$/.test(e.key)) toucher(+e.key - 1);
    else if (e.key === 'Backspace' || e.key.toLowerCase() === 'z') annuler();
    else if (e.key === 'Escape') accueil();
  });
  let attente = 0; addEventListener('resize', () => { cancelAnimationFrame(attente); attente = requestAnimationFrame(() => P && $('colonnes') && dessinerColonnes()); });

  // Reprise de la partie en cours, sinon le niveau atteint.
  const s = memoire.get('partie', null), q = s && C.relire(s.p);
  if (q) { P = q; retours = Math.max(0, Math.min(RETOURS, s.retours | 0)); } else P = C.creer(niveau());
  tout(); accueil();

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
