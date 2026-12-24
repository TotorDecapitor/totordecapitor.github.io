(function () {
  'use strict';
  const C = globalThis.Coeur, { FRITES, BOISSON, AMELIO, NB_NIVEAUX } = C;
  const $ = (id) => document.getElementById(id);
  const memoire = {
    get(k, d) { try { const v = localStorage.getItem('cuistot.' + k); return v == null ? d : JSON.parse(v) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('cuistot.' + k, JSON.stringify(v)); } catch { /* navigation privée */ } }
  };

  /* ---------- Dessins ---------- */
  const COUCHES = {
    bas: [9, '<path d="M8 0h44c0 6-4 9-10 9H18C12 9 8 6 8 0z" fill="#d99440"/><path d="M8 0h44v2H8z" fill="#f2c77e"/>'],
    steak: [8, '<rect x="7" y="0" width="46" height="8.5" rx="4.2" fill="#6b3a22"/><path d="M13 3h7M26 4.5h9M40 3h6" stroke="#8d5636" stroke-width="1.7" stroke-linecap="round"/>'],
    fromage: [4, '<path d="M6 0h48v3l-4 5-5-4-6 5-5-5-6 5-5-5-6 5-5-4-6 3z" fill="#ffc928"/>'],
    salade: [4, '<path d="M4 1c4-2 5 3 9 0s5 3 9 0 5 3 9 0 5 3 9 0 5 3 9 0 4 3 7 1v3c-3 3-5-1-8 1s-5-2-9 0-5-2-9 0-5-2-9 0-5-2-9 0-5-2-7 0z" fill="#5fb83a"/>'],
    tomate: [4, '<rect x="8" y="0" width="20" height="5" rx="2.5" fill="#e3392b"/><rect x="31" y="0" width="21" height="5" rx="2.5" fill="#e3392b"/><path d="M12 2.5h12M35 2.5h13" stroke="#ff8a7a" stroke-width="1.2"/>'],
    haut: [15, '<path d="M8 13C8 4 18-2 30-2s22 6 22 15c0 2-1 3-3 3H11c-2 0-3-1-3-3z" fill="#eaa547"/><path d="M14 8c3-5 9-7 16-7" stroke="#f6cf86" stroke-width="2.4" stroke-linecap="round" fill="none"/>' +
      [[20, 5], [28, 2], [36, 4], [24, 9], [33, 8], [42, 8]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.6" ry="1" fill="#fff4d6"/>`).join('')]
  };
  function burger(m, s = true, haut = true, pose = false) {
    const l = ['bas']; if (s) l.push('steak'); if (m & 1) l.push('fromage'); if (m & 2) l.push('salade'); if (m & 4) l.push('tomate'); if (s && haut) l.push('haut');
    const h = l.reduce((a, k) => a + COUCHES[k][0], 0); let y = pose ? 56 : 30 + h / 2, out = '';
    for (const k of l) { y -= COUCHES[k][0]; out += `<g transform="translate(0 ${y.toFixed(1)})">${COUCHES[k][1]}</g>`; }
    return `<svg class="d" viewBox="0 0 60 60" aria-hidden="true">${out}</svg>`;
  }
  const FRITES_SVG = '<svg class="d" viewBox="0 0 60 60" aria-hidden="true">' +
    [[20, 6, -8], [25, 3, -3], [30, 5, 2], [35, 2, 6], [40, 7, 10], [28, 8, 0], [33, 9, 4]].map(([x, y, r]) => `<rect x="${x - 2.2}" y="${y}" width="4.4" height="26" rx="1.5" fill="#ffd34d" stroke="#e8a92a" stroke-width="1" transform="rotate(${r} ${x} 30)"/>`).join('') +
    '<path d="M15 24h30l-4 32H19z" fill="#e0473a"/><path d="M15 24c5 5 25 5 30 0" fill="#c9372b"/><path d="M24 36c2 4 10 4 12 0" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>';
  const verreSvg = (niv = 1) => `<svg class="d" viewBox="0 0 60 60" aria-hidden="true"><path d="M33 2l-3 14" stroke="#e0473a" stroke-width="3" stroke-linecap="round"/>` +
    `<clipPath id="cv${Math.round(niv * 100)}"><path d="M17 14h26l-3 42H20z"/></clipPath><path d="M17 14h26l-3 42H20z" fill="#e8f2f8"/>` +
    `<rect x="10" y="${56 - 42 * niv}" width="40" height="60" fill="#7a3b1e" clip-path="url(#cv${Math.round(niv * 100)})"/><path d="M15 12h30v5H15z" fill="#3b8fd8"/><path d="M22 26v22" stroke="#fff" stroke-width="2" opacity=".5" stroke-linecap="round"/></svg>`;
  const icone = (x) => x === FRITES ? FRITES_SVG : x === BOISSON ? verreSvg(1) : burger(x);
  $('ic-steak').innerHTML = '<svg class="d" viewBox="0 0 60 48" aria-hidden="true"><rect x="4" y="18" width="52" height="28" rx="5" fill="#c8b08a"/><ellipse cx="30" cy="18" rx="20" ry="8" fill="#b84c4c"/><ellipse cx="30" cy="14" rx="20" ry="8" fill="#d9727a"/><ellipse cx="30" cy="10" rx="20" ry="8" fill="#e98a90"/><path d="M20 9h6M33 11h8" stroke="#f7b3b6" stroke-width="2" stroke-linecap="round"/></svg>';
  ['fromage', 'salade', 'tomate'].forEach((k, i) => { $('ic-g' + i).innerHTML = `<svg class="d" viewBox="0 0 60 48" aria-hidden="true"><rect x="4" y="22" width="52" height="24" rx="5" fill="#c8b08a"/><g transform="translate(0 14)">${COUCHES[k][1]}</g><g transform="translate(0 19)">${COUCHES[k][1]}</g></svg>`; });

  const PEAUX = ['#ffd9b8', '#f1bd8e', '#d99a68', '#a86b44', '#7a4a2e', '#ffe3c9'];
  const CHEVEUX = ['#2d1d16', '#5a3520', '#c8742d', '#e8c25a', '#8a8a8a', '#1d1d2b', '#b2442e'];
  const HAUTS = ['#e6533c', '#3b82c4', '#2f9a6a', '#8b5cc7', '#f2a93b', '#e0628f'];
  function tete(id, humeur) {
    const h = (k) => { let x = (id * 2654435761 + k * 40503) >>> 0; x ^= x >>> 13; x = Math.imul(x, 1274126177) >>> 0; return x; };
    const peau = PEAUX[h(1) % PEAUX.length], ch = CHEVEUX[h(2) % CHEVEUX.length], haut = HAUTS[h(3) % HAUTS.length], st = h(4) % 5;
    const coiffe = [
      `<path d="M14 30c-2-13 7-21 18-21s20 8 18 21c-3-6-9-9-18-9s-15 3-18 9z" fill="${ch}"/>`,
      `<path d="M11 40c-3-18 6-30 21-30s24 12 21 30c-1-8-3-13-5-15-4 3-10 4-16 4s-12-1-16-4c-2 2-4 7-5 15z" fill="${ch}"/>`,
      `<circle cx="32" cy="9" r="7" fill="${ch}"/><path d="M14 29c-1-12 7-19 18-19s19 7 18 19c-4-5-10-8-18-8s-14 3-18 8z" fill="${ch}"/>`,
      `<path d="M15 27c0-10 7-16 17-16s17 6 17 16c-5-3-11-4-17-4s-12 1-17 4z" fill="${ch}"/><path d="M13 26h38v-4c-4-6-10-9-19-9s-15 3-19 9z" fill="${haut}"/>`,
      `<path d="M13 31c-3-14 6-22 19-22s22 8 19 22l-3-8-5 5-4-7-7 6-7-6-4 7-5-5z" fill="${ch}"/>`
    ][st];
    const bouche = humeur === 'fache' ? '<path d="M27 41c3-3 7-3 10 0" stroke="#2b1d18" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M22 25l6 2M42 25l-6 2" stroke="#2b1d18" stroke-width="2" stroke-linecap="round"/>'
      : '<path d="M27.5 38.5c3 3 6 3 9 0" stroke="#2b1d18" stroke-width="2" fill="none" stroke-linecap="round"/>';
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 64c0-12 10-18 22-18s22 6 22 18z" fill="${haut}"/><rect x="27" y="40" width="10" height="9" fill="${peau}"/>` +
      `<circle cx="32" cy="30" r="17" fill="${peau}"/>${coiffe}<circle cx="25.5" cy="31" r="2.3" fill="#2b1d18"/><circle cx="38.5" cy="31" r="2.3" fill="#2b1d18"/>` +
      `<circle cx="22" cy="37" r="2.6" fill="#ff8a8a" opacity=".45"/><circle cx="42" cy="37" r="2.6" fill="#ff8a8a" opacity=".45"/>${bouche}</svg>`;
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
    pose: () => note(330, 0, .08, 'triangle', .1, 260), garni: () => note(620, 0, .06, 'triangle', .08, 760),
    cuit: () => note(1320, 0, .15, 'sine', .07), brule: () => note(160, 0, .35, 'sawtooth', .07, 110),
    sert: () => note(700, 0, .1, 'triangle', .1, 980), non: () => note(180, 0, .12, 'square', .05, 150),
    paye: () => { note(1568, .05, .1, 'square', .04); note(2093, .12, .2, 'square', .04); },
    part: () => note(300, 0, .5, 'triangle', .1, 150), jette: () => note(240, 0, .15, 'sawtooth', .05, 120),
    fin: (e) => [523, 659, 784, 1047].slice(0, 1 + e).forEach((f, i) => note(f, i * .12, .3, 'triangle', .11))
  };

  /* ---------- État ---------- */
  let P = null, pause = true, dernier = 0, servisFait = {};
  const etoiles = () => { const e = memoire.get('etoiles', []); return Array.from({ length: NB_NIVEAUX }, (_, i) => Math.max(0, Math.min(3, Number(e[i]) || 0))); };
  const ouvert = (et, n) => n === 1 || et[n - 2] > 0;
  const amelio = () => { const u = memoire.get('amelio', {}); return Object.fromEntries(AMELIO.map((a) => [a.id, Math.max(0, Math.min(2, u[a.id] | 0))])); };
  const banque = () => Math.max(0, memoire.get('banque', 0) | 0);

  /* ---------- Affichage ---------- */
  function dessiner() {
    const D = C.debloque(P.n), o = C.objectifs(P.n), echelle = o[2] * 1.12;
    $('h-niveau').innerHTML = `Niv. <b>${P.n}</b>`;
    $('h-n').textContent = P.argent;
    $('h-barre').style.width = Math.min(100, 100 * P.argent / echelle) + '%';
    o.forEach((x, i) => { const c = $('cran' + (i + 1)); c.style.left = (100 * x / echelle) + '%'; c.classList.toggle('ok', P.argent >= x); });
    $('h-c').textContent = P.file.length + P.sieges.filter(Boolean).length;
    $('places').innerHTML = P.sieges.map((c, i) => c
      ? `<div class="client" data-i="${i}" data-id="${c.id}"><div class="cmd">${c.cmd.map((x) => x).sort((a, b) => a - b).map((x) => `<div class="it" data-x="${x}">${icone(x)}</div>`).join('')}</div><div class="tete">${tete(c.id)}</div><div class="pat"><i></i></div></div>`
      : '<div class="client vide"><div class="tete"></div><div class="pat" style="visibility:hidden"></div></div>').join('');
    // Ce qui est déjà servi est grisé.
    P.sieges.forEach((c, i) => {
      if (!c) return; const reste = c.reste.slice();
      $('places').children[i].querySelectorAll('.it').forEach((e) => { const k = reste.indexOf(+e.dataset.x); if (k >= 0) reste.splice(k, 1); else e.classList.add('fait'); });
    });
    $('plats').innerHTML = P.plats.map((x, a) => `<button type="button" class="plat${x && x.s && C.pourQui(P, x.m) >= 0 ? ' pret' : ''}" data-a="${a}" aria-label="Assiette ${a + 1}">` +
      `<div class="burger">${x ? burger(x.m, x.s, true, true) : burger(0, false, true, true)}</div>${x ? `<span class="x" data-j="${a}" role="button" aria-label="Jeter l'assiette ${a + 1}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></span>` : ''}</button>`).join('');
    $('grill').style.setProperty('--g', P.grill.length);
    $('grill').innerHTML = P.grill.map((g, i) => {
      const cl = !g ? '' : g.c >= P.R.cuire + P.R.marge ? ' brule' : g.c >= P.R.cuire ? ' cuit' : '';
      return `<button type="button" class="case${cl}" data-g="${i}" aria-label="Grill ${i + 1}${cl ? (cl === ' cuit' ? ' : steak cuit' : ' : steak brûlé') : g ? ' : cuisson' : ' : libre'}">${g ? '<div class="steak"></div><div class="barre"><i></i></div>' : ''}</button>`;
    }).join('');
    document.querySelectorAll('.boite[data-g]').forEach((b) => b.classList.toggle('verrou', ![D.fromage, D.salade, D.tomate][+b.dataset.g]));
    const f = P.frit; $('friteuse').classList.toggle('inactif', !D.frites); $('friteuse').classList.toggle('pret', f.n > 0);
    $('friteuse').innerHTML = `<span class="ic">${FRITES_SVG}</span>${f.n ? `<span class="nb">×${f.n}</span>Servir` : f.c !== null ? '<div class="barre"><i></i></div>' : 'Faire des frites'}`;
    $('verres').classList.toggle('inactif', !D.boisson);
    $('verres').innerHTML = P.verres.map((v, i) => `<button type="button" class="verre${!v ? ' vide' : v.c >= P.R.verre ? ' pret' : ''}" data-v="${i}" aria-label="Boisson ${i + 1}"><span class="ic">${v ? verreSvg(Math.min(1, v.c / P.R.verre)) : verreSvg(0)}</span>${v ? (v.c >= P.R.verre ? 'Servir' : '<div class="barre"><i></i></div>') : 'Remplir'}</button>`).join('');
    conseil(); animer();
  }
  // Ce qui bouge à chaque image : patience, cuissons, remplissage.
  function animer() {
    P.sieges.forEach((c, i) => {
      if (!c) return; const e = $('places').children[i]?.querySelector('.pat i'); if (!e) return;
      const r = Math.max(0, c.pat / c.max); e.style.width = (100 * r) + '%'; e.style.background = r > .5 ? '#3fb34f' : r > .25 ? '#f2b630' : '#e0473a';
    });
    P.grill.forEach((g, i) => {
      if (!g) return; const e = $('grill').children[i]; if (!e) return;
      const k = Math.min(1, g.c / P.R.cuire), b = Math.min(1, Math.max(0, (g.c - P.R.cuire) / P.R.marge));
      const mix = (a, z, t) => a.map((x, j) => Math.round(x + (z[j] - x) * t));
      const col = b > 0 ? mix([122, 67, 38], [40, 26, 20], b) : mix([226, 120, 128], [122, 67, 38], k);
      e.querySelector('.steak').style.background = `rgb(${col})`;
      e.querySelector('.barre i').style.cssText = `width:${100 * (b > 0 ? b : k)}%;background:${b > 0 ? '#e0473a' : k >= 1 ? '#3fb34f' : '#ffb43b'}`;
    });
    const fb = $('friteuse').querySelector('.barre i'); if (fb && P.frit.c !== null) fb.style.width = (100 * P.frit.c / P.R.frites) + '%';
    P.verres.forEach((v, i) => {
      if (!v || v.c >= P.R.verre) return; const e = $('verres').children[i]; if (!e) return;
      e.querySelector('.barre i').style.width = (100 * v.c / P.R.verre) + '%';
      e.querySelector('.ic').innerHTML = verreSvg(Math.min(1, Math.round(10 * v.c / P.R.verre) / 10));
    });
  }

  // Petits conseils pour les premiers niveaux et à chaque nouveauté.
  const NOUVEAU = { 2: 'Nouveau : les boissons ! Touche un verre pour le remplir.', 3: 'Nouveau : les frites ! Touche la friteuse.', 5: 'Nouveau : le fromage !', 8: 'Nouveau : la salade !', 12: 'Nouveau : la tomate !', 15: 'Certains clients veulent deux burgers !' };
  function conseil() {
    let t = '';
    if (P.t < 6 && NOUVEAU[P.n]) t = NOUVEAU[P.n];
    else if (P.n === 1) {
      if (P.plats.some((x) => x && x.s)) t = 'Touche l’assiette pour servir le client.';
      else if (P.grill.some((g) => g && g.c >= P.R.cuire)) t = 'Le steak est cuit : touche-le !';
      else if (P.grill.some(Boolean)) t = 'Le steak cuit… attends la barre verte.';
      else if (P.sieges.some(Boolean)) t = 'Touche la boîte de steaks pour en mettre un sur le grill.';
    }
    if ($('conseil').textContent !== t) $('conseil').textContent = t;
  }

  function rect(e) { return e ? e.getBoundingClientRect() : null; }
  function voler(html, de, vers) {
    if (!de || !vers || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const e = document.createElement('div'); e.innerHTML = html; $('vol').append(e);
    const a = [de.x + de.width / 2 - 22, de.y + de.height / 2 - 22], b = [vers.x + vers.width / 2 - 22, vers.y + vers.height / 2 - 22];
    const an = e.animate([{ transform: `translate(${a[0]}px,${a[1]}px)` }, { transform: `translate(${b[0]}px,${b[1]}px) scale(.8)` }], { duration: 280, easing: 'ease-in' });
    an.onfinish = an.oncancel = () => e.remove();
  }

  // Applique un geste, puis montre ce qui s'est passé.
  function agir(f, bouton) {
    if (!P || pause || P.etat !== 'joue') return;
    const avant = { places: [...$('places').children].map(rect), plats: [...$('plats').children].map(rect), grill: [...$('grill').children].map(rect), frit: rect($('friteuse')), verres: [...$('verres').children].map(rect) };
    if (!f()) { SON.non(); bouton?.classList.remove('secoue'); void bouton?.offsetWidth; bouton?.classList.add('secoue'); return; }
    evenements(avant);
  }
  function evenements(avant) {
    const ev = P.ev.splice(0); if (!ev.length) return false;
    const partis = ev.filter((e) => e.type === 'part').map((e) => ({ e, r: avant.places[e.place], id: $('places').children[e.place]?.dataset.id }));
    dessiner();
    for (const e of ev) {
      if (e.type === 'steak') SON.pose();
      else if (e.type === 'pose') { if (e.quoi === 'steak') { SON.pose(); voler(`<div style="width:44px;height:44px">${COUCHES.steak && burger(0, true, false)}</div>`, avant.grill[e.de], rect($('plats').children[e.plat])); } else SON.garni(); }
      else if (e.type === 'sert') {
        SON.sert();
        const de = e.de === 'frites' ? avant.frit : e.de.startsWith('plat') ? avant.plats[+e.de.slice(4)] : avant.verres[+e.de.slice(5)];
        voler(`<div style="width:44px;height:44px">${icone(e.x)}</div>`, de, avant.places[e.place]);
      } else if (e.type === 'paye') {
        SON.paye(); const r = avant.places[e.place]; if (r) bulle(`+${e.base + e.pourboire}`, r, 'gain');
      } else if (e.type === 'part') SON.part();
      else if (e.type === 'jette') SON.jette();
      else if (e.type === 'cuit') SON.cuit();
      else if (e.type === 'brule') SON.brule();
      else if (e.type === 'arrive') { const c = $('places').children[e.place]; c?.classList.add('arrive'); }
      else if (e.type === 'fin') setTimeout(finir, 900);
    }
    for (const { r } of partis) if (r) bulle('×', r, 'fache');
    return true;
  }
  function bulle(txt, r, cl) {
    const e = document.createElement('div'); e.className = cl; e.textContent = txt;
    e.style.cssText = `position:fixed;left:${r.x + r.width / 2}px;top:${r.y + r.height * .3}px;z-index:6`; document.body.append(e); setTimeout(() => e.remove(), 1300);
  }

  /* ---------- Boucle ---------- */
  function boucle(t) {
    requestAnimationFrame(boucle);
    const dt = Math.min(.1, (t - dernier) / 1000 || 0); dernier = t;
    if (!P || pause || P.etat !== 'joue') return;
    const avant = { places: [...$('places').children].map(rect), plats: [], grill: [], verres: [] };
    C.avancer(P, dt);
    if (!evenements(avant)) { animer(); if (P.n === 1 || P.t < 7) conseil(); }
  }

  /* ---------- Écrans ---------- */
  function ecran(id) {
    for (const o of document.querySelectorAll('.overlay')) o.classList.toggle('show', o.id === id);
    $('app').inert = !!id; pause = !!id || !P || P.etat !== 'joue';
  }
  function titre() { $('t-banque').textContent = banque(); $('b-sons').setAttribute('aria-pressed', sons); ecran('ov-titre'); }
  function niveaux() {
    const et = etoiles(), dernierOuvert = et.findIndex((x) => !x) + 1 || NB_NIVEAUX;
    $('t-etoiles').textContent = `${et.reduce((a, b) => a + b, 0)} étoiles sur ${3 * NB_NIVEAUX}`;
    $('niveaux').innerHTML = et.map((e, i) => {
      const n = i + 1, ok = ouvert(et, n);
      return `<button type="button" class="niv${n === dernierOuvert ? ' actuel' : ''}" data-n="${n}" ${ok ? '' : 'disabled'} aria-label="Niveau ${n}${ok ? ', ' + e + ' étoiles' : ', fermé'}">${ok ? n : '🔒'}${ok ? `<small>${'★'.repeat(e)}<i>${'★'.repeat(3 - e)}</i></small>` : ''}</button>`;
    }).join('');
    ecran('ov-niveaux');
    $('niveaux').children[dernierOuvert - 1]?.scrollIntoView({ block: 'center' });
  }
  function boutique() {
    const u = amelio(), b = banque();
    $('t-banque2').textContent = b;
    $('amelios').innerHTML = AMELIO.map((a) => {
      const n = u[a.id], prix = a.prix[n];
      return `<div class="amelio"><b>${a.nom}</b><span>${a.texte}</span><span class="niveaux">${'●'.repeat(n)}${'○'.repeat(2 - n)}</span>${n >= 2 ? '<button type="button" disabled>Au max</button>' : `<button type="button" data-u="${a.id}" ${b >= prix ? '' : 'disabled'}><i class="piece"></i> ${prix}</button>`}</div>`;
    }).join('');
    ecran('ov-boutique');
  }
  function lancer(n) { P = C.creer(n, amelio()); P.ev.length = 0; dernier = performance.now(); dessiner(); ecran(null); }
  function finir() {
    if (!P || P.etat !== 'fini' || $('ov-fin').classList.contains('show')) return;
    const e = P.etoiles, et = etoiles(), o = C.objectifs(P.n);
    if (e > et[P.n - 1]) { et[P.n - 1] = e; memoire.set('etoiles', et); }
    memoire.set('banque', banque() + P.argent);
    $('f-etoiles').innerHTML = '★'.repeat(e) + `<i>${'★'.repeat(3 - e)}</i>`;
    $('f-titre').textContent = e ? `Niveau ${P.n} réussi !` : 'Pas assez de pièces…';
    $('f-texte').innerHTML = `Tu as gagné <i class="piece"></i> <b>${P.argent}</b> (objectif ${o[0]}, 3 étoiles à ${o[2]}).<br>${P.servis} client${P.servis > 1 ? 's' : ''} servi${P.servis > 1 ? 's' : ''}` + (P.partis ? `, ${P.partis} parti${P.partis > 1 ? 's' : ''} fâché${P.partis > 1 ? 's' : ''}.` : ', aucun parti fâché.') + (e ? '' : '<br>Améliore ton restaurant avec tes pièces, puis réessaie !');
    $('b-suivant').hidden = !e || P.n >= NB_NIVEAUX;
    SON.fin(e); ecran('ov-fin');
  }

  $('b-niveaux').onclick = niveaux; $('b-boutique').onclick = boutique;
  $('b-retour1').onclick = $('b-retour2').onclick = titre;
  $('b-niveaux2').onclick = niveaux;
  $('niveaux').onclick = (ev) => { const b = ev.target.closest('[data-n]'); if (b) lancer(+b.dataset.n); };
  $('amelios').onclick = (ev) => {
    const b = ev.target.closest('[data-u]'); if (!b) return;
    const u = amelio(), a = AMELIO.find((x) => x.id === b.dataset.u), prix = a.prix[u[a.id]];
    if (u[a.id] >= 2 || banque() < prix) return;
    u[a.id]++; memoire.set('amelio', u); memoire.set('banque', banque() - prix); SON.paye(); boutique();
  };
  $('b-sons').onclick = () => { sons = !sons; memoire.set('sons', sons); $('b-sons').setAttribute('aria-pressed', sons); SON.garni(); };
  $('b-menu').onclick = () => { if (P && P.etat === 'joue') ecran('ov-pause'); };
  $('b-continuer').onclick = () => { dernier = performance.now(); ecran(null); };
  $('b-recommencer').onclick = () => lancer(P.n);
  $('b-quitter').onclick = () => { P = null; titre(); };
  $('b-suivant').onclick = () => lancer(P.n + 1);
  $('b-rejouer').onclick = () => lancer(P.n);

  $('b-steak').onclick = (e) => agir(() => C.steak(P), e.currentTarget);
  document.querySelectorAll('.boite[data-g]').forEach((b) => { b.onclick = () => agir(() => C.garnir(P, +b.dataset.g), b); });
  $('grill').onclick = (e) => { const b = e.target.closest('[data-g]'); if (b) agir(() => C.grillTap(P, +b.dataset.g), b); };
  $('plats').onclick = (e) => {
    const j = e.target.closest('[data-j]'); if (j) return agir(() => C.jeter(P, +j.dataset.j));
    const b = e.target.closest('[data-a]'); if (b) agir(() => C.assiette(P, +b.dataset.a), b);
  };
  $('friteuse').onclick = (e) => agir(() => C.friteuse(P), e.currentTarget);
  $('verres').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) agir(() => C.verre(P, +b.dataset.v), b); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && P && P.etat === 'joue' && !pause) ecran('ov-pause'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && P && P.etat === 'joue' && !pause) ecran('ov-pause'); });

  C.enCours = () => P;   // pour les tests automatiques
  C.dessins = { burger, FRITES_SVG, verreSvg };
  // Téléphone couché : le jeu ne tient pas, on met en pause et on demande de le tourner.
  const couche = matchMedia('(orientation: landscape) and (max-height: 520px)');
  couche.addEventListener?.('change', () => { if (couche.matches && P && P.etat === 'joue' && !pause) ecran('ov-pause'); });
  titre(); requestAnimationFrame(boucle);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
