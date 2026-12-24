// Interface de Croquis : galerie, gestes, outils et panneaux.
'use strict';
const $ = (i) => document.getElementById(i);
const { borne } = Moteur;

/* ---------- Réglages gardés d'une fois à l'autre ---------- */
const R = { outil: 'crayon', couleur: [222, 62, 30], recents: [], tailles: {}, opacites: {}, doigt: null, formes: true, gaucher: false, lissage: 15, pression: 1 };
try { Object.assign(R, JSON.parse(localStorage.getItem('croquis.reglages'))); } catch { /* réglages illisibles : on garde ceux d'origine */ }
const memo = (cle, v) => { try { v === null ? localStorage.removeItem(cle) : localStorage.setItem(cle, JSON.stringify(v)); } catch { /* stockage plein ou bloqué */ } };
const garder = () => memo('croquis.reglages', R);

const SPECIAUX = {
  estompe: { nom: 'Estompe', min: 10, max: 260, taille: 60, opacite: .7 },
  pot: { nom: 'Remplir', opacite: 1 }, pipette: { nom: 'Pipette' }, deplacer: { nom: 'Déplacer le calque' }
};
const OUTILS = { ...Moteur.PINCEAUX, ...SPECIAUX };
const ORDRE = ['crayon', 'plume', 'feutre', 'pinceau', 'aquarelle', 'pastel', 'aero', 'estompe', 'gomme', 'pot', 'pipette', 'deplacer'];
if (!OUTILS[R.outil]) R.outil = 'crayon';
const outil = () => OUTILS[R.outil];
const taille = () => borne(R.tailles[R.outil] || outil().taille || 1, outil().min || 1, outil().max || 1);
const opacite = () => R.opacites[R.outil] ?? outil().opacite ?? 1;

/* ---------- Petits services ---------- */
let minuterieMessage;
function message(t, duree = 2600) { const m = $('message'); m.textContent = t; m.classList.add('vu'); clearTimeout(minuterieMessage); minuterieMessage = setTimeout(() => m.classList.remove('vu'), duree); }
const el = (balise, attrs = {}, ...enfants) => {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(attrs)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (v !== null && v !== undefined) e.setAttribute(k, v); }
  e.append(...enfants); return e;
};
const svg = (contenu, boite = '0 0 24 24') => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="${boite}" aria-hidden="true">${contenu}</svg>`; return t.content.firstChild; };
document.querySelectorAll('[data-fermer]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close('')));
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(''); } }));
// Question avec ou sans champ de texte. Renvoie le texte, true, ou null si on annule.
function demander({ titre, texte = '', ok, valeur }) {
  const d = $('d-question'), c = $('dq-champ');
  $('dq-t').textContent = titre; $('dq-p').textContent = texte; $('dq-ok').textContent = ok; c.hidden = valeur === undefined; c.value = valeur || ''; d.returnValue = '';
  d.showModal(); if (valeur !== undefined) { c.focus(); c.select(); }
  return new Promise((r) => d.addEventListener('close', () => r(d.returnValue !== 'ok' ? null : valeur === undefined ? true : c.value.trim() || null), { once: true }));
}
function telecharger(fichier) { const u = URL.createObjectURL(fichier); const a = el('a', { href: u, download: fichier.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
const partageable = (f) => { try { return !!(navigator.canShare && navigator.canShare({ files: [f] })); } catch { return false; } };
async function partager(f) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name !== 'AbortError') telecharger(f); return false; } }
const nomFichier = (n) => (n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim() || 'dessin');

/* ---------- Galerie ---------- */
let adresses = [];
async function montrerGalerie() {
  $('atelier').hidden = true; $('galerie').hidden = false; document.title = 'Croquis';
  let liste; try { liste = await Stockage.liste(); } catch { message('Impossible de lire tes dessins. Vérifie que la navigation privée est désactivée.', 6000); return; }
  memo('croquis.nombre', liste.length);
  adresses.forEach((u) => URL.revokeObjectURL(u)); adresses = [];
  const dates = new Intl.DateTimeFormat('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' });
  $('g-liste').replaceChildren(...liste.map((f) => {
    const im = el('img', { alt: '', width: f.largeur, height: f.hauteur, draggable: 'false', style: `width:auto;height:auto;aspect-ratio:${f.largeur}/${f.hauteur}` });
    if (f.vignette) { const u = URL.createObjectURL(new Blob([f.vignette], { type: 'image/jpeg' })); adresses.push(u); im.src = u; }
    return el('li', {}, el('button', { type: 'button', class: 'feuille', 'aria-label': 'Ouvrir ' + f.nom, onclick: () => ouvrir(f.id) }, im),
      el('div', { class: 'legende' }, el('div', {}, el('b', {}, f.nom), el('span', {}, dates.format(f.modifie))),
        el('button', { type: 'button', class: 'ic', 'aria-label': 'Options de ' + f.nom, onclick: () => options(f) }, svg('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2"/>'))));
  }));
  $('g-vide').hidden = liste.length > 0;
  const installe = navigator.standalone || matchMedia('(display-mode: standalone)').matches, apple = 'standalone' in navigator;
  $('g-conseil').hidden = installe || !apple; $('g-conseil-vide').hidden = liste.length > 0; $('g-conseil-plein').hidden = !liste.length; $('g-deja').hidden = !(installe && apple);
}
function options(f) {
  const d = $('d-dessin'); $('dd-t').textContent = f.nom; d.showModal();
  d.onclick = async (e) => {
    const a = e.target.dataset && e.target.dataset.action; if (!a) return; d.close('');
    try {
      if (a === 'renommer') { const n = await demander({ titre: 'Renommer le dessin', ok: 'Renommer', valeur: f.nom }); if (n) await Stockage.renommer(f.id, n); }
      if (a === 'dupliquer') await Stockage.dupliquer(f.id);
      if (a === 'supprimer' && await demander({ titre: `Supprimer « ${f.nom} » ?`, texte: 'Le dessin sera perdu pour toujours.', ok: 'Supprimer' })) await Stockage.supprimer(f.id);
    } catch { message('Ça n’a pas marché. La place manque peut-être sur l’appareil.', 5000); }
    if (!D && !ouverture) montrerGalerie();
  };
}

const ecran = () => { const k = Math.min(devicePixelRatio || 1, 2), a = innerWidth * k, b = innerHeight * k, f = Math.min(1, 2732 / Math.max(a, b)) * Math.max(1, 1600 / Math.max(a, b)); return [Math.round(Math.min(a * f, 2732)), Math.round(Math.min(b * f, 2732))]; };
let format = 0;
const formats = () => [['Écran', ...ecran()], ['Carré', 2048, 2048], ['A4 portrait', 1654, 2339], ['A4 paysage', 2339, 1654]];
function choisirFormat() {
  $('formats').replaceChildren(...formats().map(([n, l, h], i) => {
    const k = 54 / Math.max(l, h);
    return el('button', { type: 'button', class: 'format', role: 'radio', 'aria-checked': i === format, onclick: () => { format = i; choisirFormat(); } }, el('i', { style: `width:${l * k}px;height:${h * k}px` }), n, el('small', {}, `${l} × ${h}`));
  }));
}
$('g-nouveau').onclick = () => { choisirFormat(); $('d-nouveau').showModal(); };
$('dn-ok').onclick = async () => {
  $('d-nouveau').close(''); const [, l, h] = formats()[format];
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    const noms = new Set((await Stockage.liste()).map((f) => f.nom)); let n = 1; while (noms.has('Dessin ' + n)) n++;
    const f = Dessin.fiche('Dessin ' + n, l, h); await Stockage.ecrire(f, new Map()); await ouvrir(f.id);
  } catch { message('Impossible de créer le dessin. La place manque peut-être sur l’appareil.', 5000); }
};

/* Sauvegarde : préparée d'abord, partagée au toucher suivant (iPadOS exige un toucher juste avant le partage). */
let sauvegarde = null;
$('g-options').onclick = async () => {
  sauvegarde = null; $('ds-exporter').textContent = 'Préparer la sauvegarde'; $('ds-exporter').disabled = false; $('ds-place').textContent = ''; $('d-sauvegarde').showModal();
  try { const e = await navigator.storage.estimate(); $('ds-place').textContent = `Place utilisée : ${Math.max(1, Math.round(e.usage / 1e6))} Mo.`; } catch { /* information facultative */ }
};
$('ds-exporter').onclick = async () => {
  const b = $('ds-exporter');
  if (sauvegarde) { if (partageable(sauvegarde)) await partager(sauvegarde); else telecharger(sauvegarde); return; }
  b.disabled = true; b.textContent = 'Préparation…';
  try {
    const ids = (await Stockage.liste()).map((f) => f.id); if (!ids.length) { message('Il n’y a encore aucun dessin à sauvegarder.'); b.textContent = 'Préparer la sauvegarde'; return; }
    sauvegarde = new File([await Stockage.exporter(ids)], `Croquis ${new Date().toLocaleDateString('sv')}.croquis`, { type: 'application/octet-stream' });
    b.textContent = `Enregistrer le fichier (${Math.max(1, Math.round(sauvegarde.size / 1e6))} Mo)`;
  } catch { b.textContent = 'Préparer la sauvegarde'; message('La sauvegarde n’a pas pu être préparée.', 5000); } finally { b.disabled = false; }
};
$('ds-importer').onclick = () => $('f-sauvegarde').click();
$('f-sauvegarde').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; $('d-sauvegarde').close('');
  $('galerie').inert = true; message('Restauration en cours…', 600000);
  try { const n = await Stockage.importer(f); message(n > 1 ? `${n} dessins restaurés.` : 'Dessin restauré.'); } catch (x) {
    message(x.place ? `La place manque sur l’appareil : ${x.restaures} dessin(s) restauré(s) sur ${x.total}.` : 'Ce fichier n’est pas une sauvegarde de Croquis, ou il est abîmé.', 6000);
  } finally { $('galerie').inert = false; }
  montrerGalerie();
};

/* ---------- Ouvrir, enregistrer, fermer ---------- */
let D = null, ouverture = false;
async function ouvrir(id) {
  if (ouverture) return; ouverture = true;
  try {
    // Effacé pendant l'ouverture : si un dessin fait planter la page, on ne retombe pas dessus en boucle.
    memo('croquis.ouvert', null);
    if (D) { finirTrait(); await enregistrer(); D.fermer(); D = null; }
    D = await Dessin.ouvrir(id, $('vue')); saleDepuis = 0; opaciteAvant = null;
    D.change = () => { programmer(); majHistorique(); majCalques(); demanderImage(); };
    $('galerie').hidden = true; $('atelier').hidden = false; $('nom').textContent = D.nom; document.title = D.nom + ' – Croquis';
    etat('Enregistré'); cadrer(); majHistorique(); majOutil(); demanderImage(); memo('croquis.ouvert', id);
  } catch (e) { console.error(e); if (D) D.fermer(); D = null; message('Ce dessin ne s’ouvre pas.', 4000); montrerGalerie(); } finally { ouverture = false; }
}
const etat = (t) => { $('etat').textContent = t; };
// On attend une petite pause pour enregistrer, mais jamais plus de 15 secondes quand on dessine sans s'arrêter.
let minuterie, saleDepuis = 0;
function programmer(delai = 1800) {
  const t = performance.now(); if (!saleDepuis) saleDepuis = t;
  etat('Modifié'); clearTimeout(minuterie); minuterie = setTimeout(enregistrer, Math.max(0, Math.min(delai, saleDepuis + 15000 - t)));
}
async function enregistrer() {
  clearTimeout(minuterie); const d = D; if (!d || !d.aEnregistrer) return true;
  if (d.enTrait) { minuterie = setTimeout(enregistrer, 250); return false; }
  if (d.perdu) { recuperer(); return false; }
  saleDepuis = 0; etat('Enregistrement…');
  try { await d.enregistrer(); if (d === D) { if (d.aEnregistrer) programmer(); else etat('Enregistré'); } return !d.aEnregistrer; } catch (e) {
    if (d === D && d.perdu) { recuperer(); return false; }
    console.error(e); if (d === D) { etat('Pas enregistré'); message('Enregistrement impossible : la place manque peut-être. Exporte ton image pour ne pas la perdre.', 7000); clearTimeout(minuterie); minuterie = setTimeout(enregistrer, 15000); } return false;
  }
}
// iPadOS a vidé les calques en arrière-plan : on repart de la dernière version enregistrée, sans rien écraser.
async function recuperer() {
  const d = D; if (!d || ouverture) return; clearTimeout(minuterie); if (T) { clearTimeout(T.minuterie); T = null; } D = null; d.fermer();
  await ouvrir(d.id); message('L’iPad avait libéré la mémoire : le dessin a été rechargé.', 4000);
}
const verifier = () => { if (D && !document.hidden && D.perdu) recuperer(); };
window.addEventListener('pageshow', verifier);
let retour = false;
$('b-galerie').onclick = async () => {
  if (retour) return; retour = true; $('atelier').inert = true;
  try {
    finirTrait(); fermerPanneaux();
    if (!await enregistrer() && !await enregistrer() && !await demander({ titre: 'Quitter sans enregistrer ?', texte: 'Les dernières modifications n’ont pas pu être enregistrées.', ok: 'Quitter' })) return;
    clearTimeout(minuterie); const d = D; D = null; memo('croquis.ouvert', null); if (d) d.fermer(); await montrerGalerie();
  } finally { retour = false; $('atelier').inert = false; }
};
document.addEventListener('visibilitychange', () => { if (document.hidden && D) { finirTrait(); enregistrer(); } else verifier(); });
window.addEventListener('pagehide', () => { if (D) { finirTrait(); enregistrer(); } });
$('b-nom').onclick = async () => { const n = await demander({ titre: 'Renommer le dessin', ok: 'Renommer', valeur: D.nom }); if (n && D) { D.nom = n; D.version++; $('nom').textContent = n; document.title = n + ' – Croquis'; programmer(100); } };

/* ---------- Vue : déplacer, zoomer, tourner ---------- */
const V = { x: 0, y: 0, z: 1, a: 0, libre: false };
let imageDemandee = false;
function demanderImage() {
  if (imageDemandee) return; imageDemandee = true;
  requestAnimationFrame(() => { imageDemandee = false; if (!D) return; redresser(); D.rafraichir(); });
}
function appliquerVue() { $('vue').style.transform = `translate(${V.x}px, ${V.y}px) rotate(${V.a}rad) scale(${V.z})`; $('b-cadrer').disabled = !V.libre; }
function cadrer() {
  if (!D) return; const s = getComputedStyle($('haut')), haut = parseFloat(s.top) + 58, bas = $('plateau').offsetHeight + 12, l = innerWidth - 24, h = innerHeight - haut - bas;
  // Assez de place sur les côtés : la feuille évite les réglettes. Sinon elle passe dessous.
  const marge = 64, z1 = Math.min(l / D.l, h / D.h), z2 = Math.min((innerWidth - 2 * marge) / D.l, h / D.h);
  V.z = z2 > z1 * .8 ? z2 : z1; V.a = 0; V.x = (innerWidth - D.l * V.z) / 2; V.y = haut + (h - D.h * V.z) / 2; V.libre = false; appliquerVue();
}
$('b-cadrer').onclick = cadrer;
window.addEventListener('resize', () => { if (D && !V.libre) cadrer(); });
function versFeuille(x, y) { const dx = x - V.x, dy = y - V.y, c = Math.cos(V.a), s = Math.sin(V.a); return { x: (dx * c + dy * s) / V.z, y: (dy * c - dx * s) / V.z }; }
// Garde le point (px, py) de la feuille sous le point (ex, ey) de l'écran.
function ancrer(p, ex, ey) {
  const c = Math.cos(V.a) * V.z, s = Math.sin(V.a) * V.z; V.x = ex - (p.x * c - p.y * s); V.y = ey - (p.x * s + p.y * c);
  // La feuille ne peut pas sortir complètement de l'écran.
  const m = versFeuille(innerWidth / 2, innerHeight / 2), q = { x: borne(m.x, 0, D.l), y: borne(m.y, 0, D.h) };
  V.x += (m.x - q.x) * c - (m.y - q.y) * s; V.y += (m.x - q.x) * s + (m.y - q.y) * c;
  V.libre = true; appliquerVue();
}

/* ---------- Dessin : un trait en cours à la fois ---------- */
let T = null; // { id, type, pts, dernier, ... }
const hsvRvb = ([t, s, v]) => { s /= 100; v /= 100; const f = (n) => { const k = (n + t / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255); }; return [f(5), f(3), f(1)]; };
const rvbHsv = ([r, v, b]) => { const M = Math.max(r, v, b), d = M - Math.min(r, v, b); let t = 0; if (d) t = M === r ? ((v - b) / d + 6) % 6 : M === v ? (b - r) / d + 2 : (r - v) / d + 4; return [Math.round(t * 60) % 360, M ? Math.round(d / M * 100) : 0, Math.round(M / 255 * 100)]; };
const hexa = (c) => '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('');
const rvb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function lirePoint(e, t) {
  const q = versFeuille(e.clientX, e.clientY), stylet = e.pointerType === 'pen'; let p, i = .3, az = 0;
  if (stylet) {
    let alt = e.altitudeAngle, a = e.azimuthAngle;
    if (alt === undefined) { // anciens Safari : seulement tiltX / tiltY
      const tx = Math.tan((e.tiltX || 0) * Math.PI / 180), ty = Math.tan((e.tiltY || 0) * Math.PI / 180);
      alt = Math.atan(1 / Math.max(1e-6, Math.hypot(tx, ty))); a = Math.atan2(ty, tx);
    }
    i = borne(1 - alt / (Math.PI / 2)); az = (a || 0) - V.a; p = e.pressure;
    // L'Apple Pencil USB-C ne mesure pas la pression : sa valeur ne varie jamais.
    if (t.pMin === undefined) { t.pMin = t.pMax = p; } t.pMin = Math.min(t.pMin, p); t.pMax = Math.max(t.pMax, p); t.lus = (t.lus || 0) + 1;
    if (t.pMax - t.pMin > 1e-4) { pressionVue = true; sansPression = false; } else if (!pressionVue && t.lus > 12) sansPression = true;
    if (!sansPression) p = Math.pow(borne(p), R.pression);
  }
  if (!stylet || sansPression) { // doigt, souris : on simule la pression avec la vitesse
    const d = t.ecran ? Math.hypot(e.clientX - t.ecran.x, e.clientY - t.ecran.y) / Math.max(1, e.timeStamp - t.ecran.t) : 0;
    t.vitesse = (t.vitesse || 0) * .8 + d * .2; p = borne(.68 - t.vitesse * .16, .28, .68);
  }
  t.ecran = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  return { ...q, p, i, az };
}
let sansPression = false, pressionVue = false;
const reglagesTrait = () => ({ taille: taille(), opacite: opacite(), couleur: hsvRvb(R.couleur), lissage: R.lissage / 100, graine: (Math.random() * 1e9) | 0 });

function commencerTrait(e) {
  if (D.perdu) { recuperer(); return; }
  const nom = R.outil, o = outil(), panneau = Object.keys(PANNEAUX).some((p) => !$(p).hidden); fermerPanneaux();
  if (nom !== 'pipette' && !D.actif.visible) { message('Ce calque est masqué. Affiche-le ou choisis-en un autre.'); return; }
  if (nom === 'gomme' && D.actif.verrou) { message('« Garder les contours » est activé sur ce calque : la gomme est bloquée.', 3600); return; }
  const t = { id: e.pointerId, type: e.pointerType, nom, pts: [], debut: e.timeStamp, sx: e.clientX, sy: e.clientY, chemin: 0, panneau };
  const p = lirePoint(e, t); t.pts.push(p);
  if (nom === 'pipette') { t.couleurAvant = R.couleur; T = t; pipette(p); return; }
  if (nom === 'pot') { t.attente = p; T = t; return; } // versé au lever, pour ne pas gêner un geste à deux doigts
  if (nom === 'estompe') { D.commencerEstompe(); D.enTrait.moteur.point(p, taille(), .35 + .6 * opacite(), D.actif.verrou); }
  else if (nom === 'deplacer') D.commencerDeplacement();
  else { t.reglages = reglagesTrait(); D.commencerTrait(o, t.reglages); D.trait.point(p); if (!o.gomme) noterCouleur(); }
  T = t; armerForme(e.clientX, e.clientY); demanderImage();
}
function suivreTrait(e) {
  const t = T, tous = e.getCoalescedEvents ? e.getCoalescedEvents() : [], evs = tous.length ? tous : [e];
  for (const v of evs) {
    const p = lirePoint(v, t), a = t.pts[t.pts.length - 1]; t.chemin += Math.hypot(p.x - a.x, p.y - a.y) * V.z; t.pts.push(p);
    if (t.nom === 'pipette') { t.pts.length = 1; continue; }
    if (t.nom === 'pot' || t.nom === 'deplacer' || t.forme) continue;
    if (t.nom === 'estompe') D.enTrait.moteur.point(p, taille(), .35 + .6 * opacite(), D.actif.verrou); else D.trait.point(p);
  }
  const p = t.pts[t.pts.length - 1];
  if (t.nom === 'pipette') { pipette(lirePoint(e, t)); return; }
  if (t.nom === 'deplacer') D.deplacer(p.x - t.pts[0].x, p.y - t.pts[0].y);
  if (t.forme === 'ligne') t.bout = p; // redressé une seule fois par image, voir redresser()
  if (t.ancre && Math.hypot(e.clientX - t.ancre.x, e.clientY - t.ancre.y) > 4) armerForme(e.clientX, e.clientY);
  demanderImage();
}
function redresser() { if (T && T.bout) { const b = T.bout; T.bout = null; D.rejouer(ligne(T.pts[0], b, T.pression), T.reglages); } }
function finirTrait() {
  const t = T; if (!t) return; if (D) redresser();
  // Un simple toucher qui sert à fermer un panneau ne laisse pas de marque.
  if (t.panneau && t.chemin < 8 && t.nom !== 'pipette') { abandonnerTrait(); return; } T = null; clearTimeout(t.minuterie);
  if (!D) return;
  if (t.nom === 'pipette') { choisirOutil(avantPipette); outilCouleur(); return; }
  if (t.nom === 'pot') { noterCouleur(); D.remplir(t.attente.x, t.attente.y, hsvRvb(R.couleur), opacite()); return; }
  if (D.enTrait && D.enTrait.pinceau && !t.forme) D.trait.finir();
  D.validerTrait(); demanderImage();
}
function abandonnerTrait() { const t = T; if (!t) return; T = null; clearTimeout(t.minuterie); if (t.couleurAvant) { R.couleur = t.couleurAvant; majCouleur(); } if (D) { D.annulerTrait(); demanderImage(); } }
const ligne = (a, b, p) => [{ ...a, p }, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, p, i: a.i, az: a.az }, { ...b, p, i: a.i, az: a.az }];
function armerForme(x, y) {
  const t = T; if (!t || !t.reglages || !R.formes || t.forme) return;
  clearTimeout(t.minuterie); t.ancre = { x, y };
  t.minuterie = setTimeout(() => {
    if (T !== t || t.chemin < 50) return;
    const f = Moteur.reconnaitre(t.pts); if (!f) return;
    const c = t.pts.slice(t.pts.length >> 3), a = t.pts[0]; t.pression = c.reduce((s, q) => s + q.p, 0) / c.length; t.forme = f.type;
    if (f.type === 'ligne') D.rejouer(ligne(a, t.pts[t.pts.length - 1], t.pression), t.reglages);
    else {
      const n = 96, pts = []; for (let k = 0; k <= n + 1; k++) { const u = k / n * 2 * Math.PI, x = f.ra * Math.cos(u), y = f.rb * Math.sin(u); pts.push({ x: f.cx + x * Math.cos(f.an) - y * Math.sin(f.an), y: f.cy + x * Math.sin(f.an) + y * Math.cos(f.an), p: t.pression, i: a.i, az: a.az }); }
      D.rejouer(pts, t.reglages);
    }
    demanderImage();
  }, 520);
}
let avantPipette = 'crayon';
function pipette(p) { const c = D.couleurEn(p.x, p.y); if (c) { R.couleur = rvbHsv(c); majCouleur(); } }

/* ---------- Pointeurs : le crayon dessine, les doigts bougent la feuille ---------- */
const zone = $('zone'), doigts = new Map();
let geste = null, dernierStylet = -1e9, panSouris = null, espace = false;
// Bloque la loupe, le défilement et le double toucher d'iPadOS au-dessus de la feuille.
for (const n of ['touchstart', 'touchmove', 'touchend']) zone.addEventListener(n, (e) => e.preventDefault(), { passive: false });
for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, (e) => e.preventDefault(), { passive: false });
for (const n of ['contextmenu', 'dblclick']) document.addEventListener(n, (e) => { if (!$('atelier').hidden) e.preventDefault(); }, { passive: false });

zone.addEventListener('pointerdown', (e) => {
  if (!D || retour) return; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  try { zone.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
  if (e.pointerType === 'touch') return doigtPose(e);
  if (e.pointerType === 'mouse' && (e.button === 1 || (e.button === 0 && espace))) { panSouris = { id: e.pointerId, p: versFeuille(e.clientX, e.clientY) }; return; }
  if (e.button !== 0) return;
  if (e.pointerType === 'pen') {
    dernierStylet = e.timeStamp;
    if (R.doigt === null) { R.doigt = false; garder(); majReglages(); message('Crayon détecté : ta main peut se poser sur l’écran. Déplace la feuille à deux doigts.', 5000); }
    // Le crayon a priorité : ce que la paume avait commencé est oublié.
    if (T && T.type === 'touch') abandonnerTrait(); geste = null; for (const d of doigts.values()) d.ignore = true;
  }
  if (T) return; commencerTrait(e);
});
zone.addEventListener('pointermove', (e) => {
  if (!D) return;
  if (e.pointerType === 'touch') { doigtBouge(e); return; }
  if (e.pointerType === 'pen') dernierStylet = e.timeStamp;
  if (panSouris && panSouris.id === e.pointerId) { ancrer(panSouris.p, e.clientX, e.clientY); return; }
  montrerCurseur(e);
  if (T && T.id === e.pointerId) suivreTrait(e);
});
function lever(e) {
  if (e.pointerType === 'touch') { doigtLeve(e); return; }
  if (panSouris && panSouris.id === e.pointerId) panSouris = null;
  if (e.pointerType === 'pen') { dernierStylet = e.timeStamp; $('curseur').hidden = true; }
  if (T && T.id === e.pointerId) finirTrait();
}
zone.addEventListener('pointerup', lever); zone.addEventListener('pointercancel', lever);
zone.addEventListener('pointerleave', () => { $('curseur').hidden = true; });
function montrerCurseur(e) {
  const c = $('curseur'), o = outil(); if (!o.max) { c.hidden = true; return; }
  const d = Math.max(4, taille() * V.z); c.hidden = false; c.style.width = c.style.height = d + 'px'; c.style.transform = `translate(${e.clientX - d / 2}px, ${e.clientY - d / 2}px)`;
}

function doigtPose(e) {
  const styletActif = (T && T.type === 'pen') || e.timeStamp - dernierStylet < 350;
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, ignore: styletActif });
  if (styletActif) return;
  if (R.doigt === false) fermerPanneaux();
  const libres = [...doigts.values()].filter((d) => !d.ignore);
  if (libres.length === 1) { geste = { debut: e.timeStamp, max: 1, bouge: false }; if (R.doigt !== false) commencerTrait(e); return; }
  // Un deuxième doigt arrive : si le premier dessinait depuis longtemps, on le laisse finir.
  if (T && T.type === 'touch') { if (T.chemin > 40 || e.timeStamp - T.debut > 450) { doigts.get(e.pointerId).ignore = true; return; } abandonnerTrait(); }
  if (!geste) geste = { debut: e.timeStamp, max: 0, bouge: false };
  geste.max = Math.max(geste.max, libres.length); prise();
}
const actifs = () => [...doigts.values()].filter((d) => !d.ignore).slice(0, 2);
// Mémorise la position des deux doigts et la vue : point de départ du geste.
function prise() {
  const [a, b] = actifs(); if (!geste) return; if (!b) { geste.ref = null; return; }
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  geste.ref = { p: versFeuille(mx, my), d: Math.max(20, Math.hypot(b.x - a.x, b.y - a.y)), an: Math.atan2(b.y - a.y, b.x - a.x), z: V.z, a: V.a };
}
function doigtBouge(e) {
  if (T && T.id === e.pointerId) { suivreTrait(e); return; }
  const d = doigts.get(e.pointerId); if (!d) return; d.x = e.clientX; d.y = e.clientY;
  if (d.ignore || !geste || !geste.ref) return;
  if (!geste.bouge) { if (Math.hypot(d.x - d.x0, d.y - d.y0) < 10) return; geste.bouge = true; prise(); }
  const [a, b] = actifs(); if (!b) return; const r = geste.ref;
  V.z = borne(r.z * Math.hypot(b.x - a.x, b.y - a.y) / r.d, Math.min(.08, r.z), 12);
  let an = r.a + Math.atan2(b.y - a.y, b.x - a.x) - r.an; const quart = Math.round(an / (Math.PI / 2)) * Math.PI / 2; if (Math.abs(an - quart) < .1) an = quart; // se cale à l'horizontale
  V.a = an; ancrer(r.p, (a.x + b.x) / 2, (a.y + b.y) / 2);
}
function doigtLeve(e) {
  const d = doigts.get(e.pointerId); doigts.delete(e.pointerId);
  if (T && T.id === e.pointerId) { if (e.type === 'pointercancel') abandonnerTrait(); else finirTrait(); geste = null; return; }
  if (!d || d.ignore || !geste) return;
  if (e.type === 'pointercancel') geste.bouge = true;
  if (actifs().length) { prise(); return; }
  const g = geste; geste = null;
  if (!g.bouge && g.max > 1 && e.timeStamp - g.debut < 350 && e.timeStamp - dernierStylet > 350) { if (g.max === 2) annuler(); else if (g.max === 3) refaire(); }
}
zone.addEventListener('wheel', (e) => {
  if (!D) return; e.preventDefault(); const p = versFeuille(e.clientX, e.clientY);
  if (e.ctrlKey || e.metaKey || !e.deltaX) { V.z = borne(V.z * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), .05, 12); ancrer(p, e.clientX, e.clientY); } else ancrer(p, e.clientX - e.deltaX, e.clientY - e.deltaY);
}, { passive: false });

function annuler() { if (!D || T || retour) return; opaciteAvant = null; if (D.annuler()) apresHistorique('Annulé'); else message('Rien à annuler.', 1200); }
function refaire() { if (!D || T || retour) return; opaciteAvant = null; if (D.refaire()) apresHistorique('Refait'); else message('Rien à refaire.', 1200); }
const apresHistorique = (t) => { message(t, 700); demanderImage(); };
$('b-annuler').onclick = annuler; $('b-refaire').onclick = refaire;
function majHistorique() { $('b-annuler').disabled = !D.passe.length; $('b-refaire').disabled = !D.futur.length; }
document.addEventListener('keydown', (e) => {
  if (!D || $('atelier').hidden || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) refaire(); else annuler(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT)$/.test(e.target.tagName)) return;
  if (k === ' ' && e.target === document.body) { espace = true; e.preventDefault(); }
  if (k === 'escape') fermerPanneaux();
  const raccourci = { b: 'pinceau', c: 'crayon', p: 'plume', e: 'gomme', i: 'pipette' }[k]; if (raccourci) choisirOutil(raccourci);
});
document.addEventListener('keyup', (e) => { if (e.key === ' ') espace = false; });

/* ---------- Plateau d'outils ---------- */
const BOIS = '#d9a873', GRIS = '#9aa0a8', NOIR = '#33373d';
const corps = (c, y, x = 9, l = 18) => `<rect x="${x}" y="${y}" width="${l}" height="${96 - y}" fill="${c}"/><rect x="${x}" y="${y}" width="${l * .28}" height="${96 - y}" fill="#fff" opacity=".22"/><rect x="${x + l * .74}" y="${y}" width="${l * .26}" height="${96 - y}" fill="#000" opacity=".14"/>`;
const DESSINS = {
  crayon: `<path d="M18 2l9 25H9z" fill="${BOIS}"/><path d="M18 2l3.2 9h-6.4z" fill="var(--c)"/>${corps('#3f6fae', 27)}`,
  plume: `<path d="M18 2c2 9 7 13 7 24l-3 8h-8l-3-8c0-11 5-15 7-24z" fill="#c8ccd2"/><path d="M18 4v18" stroke="${NOIR}" stroke-width="1.2"/><circle cx="18" cy="23" r="2" fill="${NOIR}"/><path d="M18 2c.8 3.5 2 6.5 3.3 9h-6.6c1.3-2.5 2.5-5.5 3.3-9z" fill="var(--c)"/>${corps(NOIR, 34, 10, 16)}`,
  feutre: `<path d="M13 8l10-5v14H13z" fill="var(--c)"/><path d="M11 16h14l3 12H8z" fill="${GRIS}"/>${corps('#e8e9eb', 28, 7, 22)}<rect x="7" y="38" width="22" height="9" fill="var(--c)"/>`,
  pinceau: `<path d="M18 2c3 7 8 12 7 20-.5 4-2 6-2 8H13c0-2-1.5-4-2-8-1-8 4-13 7-20z" fill="var(--c)"/><rect x="12" y="29" width="12" height="17" fill="#c9a24b"/><path d="M12 34h12M12 41h12" stroke="#8e6d25" stroke-width="1"/>${corps('#7b3b2a', 46, 13, 10)}`,
  aquarelle: `<path d="M18 1c1.5 9 9 15 9 23 0 5-4 8-9 8s-9-3-9-8c0-8 7.5-14 9-23z" fill="var(--c)" opacity=".8"/><rect x="12" y="31" width="12" height="13" fill="#b9bec5"/>${corps('#3c7a6d', 44, 12, 12)}`,
  pastel: `<path d="M9 12l4-5 11 1 3 5v84H9z" fill="var(--c)"/><path d="M9 12l4-5 11 1 3 5z" fill="#fff" opacity=".28"/><rect x="8" y="40" width="20" height="56" fill="#efeae0"/><rect x="8" y="46" width="20" height="3" fill="${GRIS}"/>`,
  aero: `<path d="M18 3l3 13h-6z" fill="${GRIS}"/><rect x="13" y="15" width="10" height="12" fill="#c8ccd2"/>${corps('#aeb4bc', 27, 11, 14)}<circle cx="18" cy="38" r="4.5" fill="var(--c)"/>`,
  estompe: `<path d="M18 3c3 0 6 14 8 24H10c2-10 5-24 8-24z" fill="#bfc3c9"/>${corps('#e6e2da', 27, 10, 16)}<path d="M10 40l16-7M10 54l16-7M10 68l16-7" stroke="#b9b3a6" stroke-width="1.2"/>`,
  gomme: `<path d="M8 14a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v22H8z" fill="#ef9aa2"/>${corps('#4d73b8', 34, 7, 22)}<rect x="7" y="44" width="22" height="5" fill="#fff" opacity=".7"/>`,
  pot: '<path d="M11 3.5l8 8-7.5 7.5a2 2 0 0 1-2.8 0L3.5 13.8a2 2 0 0 1 0-2.8zM4 12h14.5M21 15.5s-1.7 2-1.7 3.3a1.7 1.7 0 0 0 3.4 0c0-1.3-1.7-3.3-1.7-3.3z"/>',
  pipette: '<path d="M13 7l4 4M4 20l1-4 8.5-8.5 3 3L8 19zM14.5 6.5l2-2a2.1 2.1 0 0 1 3 3l-2 2"/>',
  deplacer: '<path d="M12 3v18M3 12h18M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5"/>'
};
$('outils').append(...ORDRE.map((n) => { const plat = !OUTILS[n].max; return el('button', { type: 'button', class: 'outil' + (plat ? ' plat' : ''), role: 'radio', 'data-outil': n, 'aria-label': OUTILS[n].nom, title: OUTILS[n].nom, onclick: () => { choisirOutil(n); message(OUTILS[n].nom, 900); } }, svg(DESSINS[n], plat ? undefined : '0 0 36 96')); }));
function choisirOutil(n) { if (T) return; if (n === 'pipette' && R.outil !== 'pipette') avantPipette = R.outil; if (Moteur.PINCEAUX[n] && n !== 'gomme') dernierPinceau = n; if (n !== 'deplacer' && D) D.poserFlottant(); R.outil = n; garder(); majOutil(); }
function majOutil() {
  document.querySelectorAll('.outil').forEach((b) => b.setAttribute('aria-checked', b.dataset.outil === R.outil));
  $('r-taille').hidden = !outil().max; $('r-opacite').hidden = outil().opacite === undefined; reglettes.forEach((r) => r.maj()); majCouleur();
}

/* ---------- Réglettes taille et opacité ---------- */
function reglette(id, lire, ecrire, texte) {
  const e = $(id), i = e.firstElementChild; let prise = null;
  const maj = () => { const v = lire(); i.style.bottom = `calc(16px + (100% - 32px) * ${v})`; e.setAttribute('aria-valuemin', 0); e.setAttribute('aria-valuemax', 100); e.setAttribute('aria-valuenow', Math.round(v * 100)); e.setAttribute('aria-valuetext', texte()); };
  const poser = (v) => { ecrire(borne(v)); maj(); bulle(texte()); };
  const lireY = (ev) => { const r = e.getBoundingClientRect(); return 1 - (ev.clientY - r.top - 16) / (r.height - 32); };
  e.addEventListener('pointerdown', (ev) => { if (prise) return; fermerPanneaux(); e.setPointerCapture(ev.pointerId); const v = lireY(ev), a = lire(); prise = { id: ev.pointerId, ecart: Math.abs(v - a) < .12 ? a - v : 0 }; poser(v + prise.ecart); });
  e.addEventListener('pointermove', (ev) => { if (prise && prise.id === ev.pointerId) poser(lireY(ev) + prise.ecart); });
  const fin = (ev) => { if (!prise || prise.id !== ev.pointerId) return; prise = null; $('bulle').hidden = true; garder(); };
  e.addEventListener('pointerup', fin); e.addEventListener('pointercancel', fin);
  e.addEventListener('keydown', (ev) => { const s = { ArrowUp: .02, ArrowRight: .02, ArrowDown: -.02, ArrowLeft: -.02, PageUp: .1, PageDown: -.1 }[ev.key]; if (s) { ev.preventDefault(); ecrire(borne(lire() + s)); maj(); garder(); } });
  return { maj };
}
const reglettes = [
  // Échelle au carré : plus de précision pour les petites tailles.
  reglette('r-taille', () => { const o = outil(); return o.max ? Math.sqrt((taille() - o.min) / (o.max - o.min)) : 0; }, (v) => { const o = outil(), t = o.min + (o.max - o.min) * v * v; R.tailles[R.outil] = t < 10 ? Math.round(t * 10) / 10 : Math.round(t); }, () => taille().toLocaleString('fr-BE') + ' px'),
  reglette('r-opacite', opacite, (v) => { R.opacites[R.outil] = Math.max(.02, Math.round(v * 100) / 100); }, () => Math.round(opacite() * 100) + ' %')
];
function bulle(t) {
  const b = $('bulle'), i = b.querySelector('i'), d = outil().max ? Math.max(1, taille() * V.z) : 90; b.hidden = false; b.querySelector('b').textContent = t;
  i.style.cssText = `width:${d}px;height:${d}px;opacity:${opacite()};background:${outil().gomme || R.outil === 'estompe' ? '#8b9098' : hexa(hsvRvb(R.couleur))}`;
}

/* ---------- Panneaux ---------- */
const PANNEAUX = { 'p-couleur': 'b-couleur', 'p-calques': 'b-calques', 'p-reglages': 'b-reglages' };
function fermerPanneaux(sauf) { for (const [p, b] of Object.entries(PANNEAUX)) if (p !== sauf) { $(p).hidden = true; $(b).setAttribute('aria-expanded', false); } }
for (const [p, b] of Object.entries(PANNEAUX)) $(b).onclick = () => { fermerPanneaux(p); const o = $(p).hidden; $(p).hidden = !o; $(b).setAttribute('aria-expanded', o); if (o) { if (p === 'p-calques') majCalques(); if (p === 'p-reglages') majReglages(); if (p === 'p-couleur') majCouleur(); } };

/* Couleur */
const PALETTES = {
  Essentiels: ['#1b1b1f', '#7a7d85', '#ffffff', '#d7322b', '#f28a1e', '#f7cf3c', '#2f8f4e', '#2457c5'],
  Aquarelle: ['#26415e', '#3d7ea6', '#7fb7be', '#5d8c5a', '#b7b34c', '#e0a030', '#c65b3f', '#8a3b5c'],
  'Peaux et terres': ['#fbe0cb', '#f0bf9b', '#d99a6c', '#b06f45', '#82492b', '#553021', '#a8573a', '#c9a26b'],
  Pastels: ['#f7c6cf', '#f9d8b5', '#f8edb0', '#cfe8c4', '#bfe3e4', '#c3d3f3', '#dccbf0', '#e6e2dc']
};
const pastille = (c, choisir, actif) => el('button', { type: 'button', class: 'pastille', style: `--p:${c}`, 'aria-label': 'Couleur ' + c, 'aria-pressed': actif, onclick: () => choisir(c) }, el('i'));
const prendre = (c) => { R.couleur = rvbHsv(rvb(c)); garder(); majCouleur(); outilCouleur(); };
// Choisir une couleur avec la gomme en main : on veut sûrement peindre, pas effacer.
function outilCouleur() { if (['gomme', 'pipette', 'estompe', 'deplacer'].includes(R.outil)) choisirOutil(dernierPinceau); }
let dernierPinceau = Moteur.PINCEAUX[R.outil] && !outil().gomme ? R.outil : 'crayon';
function noterCouleur() {
  const c = hexa(hsvRvb(R.couleur)); if (R.recents[0] === c) return; R.recents = [c, ...R.recents.filter((x) => x !== c)].slice(0, 8); garder();
}
$('palettes').append(...Object.entries(PALETTES).flatMap(([n, cs]) => [el('h3', {}, n), el('div', { class: 'pastilles' }, ...cs.map((c) => pastille(c, prendre)))]));
function majCouleur() {
  const [t, s, v] = R.couleur, c = hexa(hsvRvb(R.couleur)), st = document.documentElement.style; st.setProperty('--c', c); st.setProperty('--t', t);
  if ($('p-couleur').hidden) return;
  Object.assign($('sv').firstElementChild.style, { left: s + '%', top: 100 - v + '%' }); $('teinte').firstElementChild.style.left = `calc(16px + (100% - 32px) * ${t / 360})`; $('teinte').setAttribute('aria-valuenow', t);
  $('recents').replaceChildren(...R.recents.map((x) => pastille(x, prendre, x === c)));
}
function glisser(e, f) {
  let id = null; const lire = (ev) => { const r = e.getBoundingClientRect(); f((ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height, r); majCouleur(); };
  e.addEventListener('pointerdown', (ev) => { if (id !== null) return; id = ev.pointerId; e.setPointerCapture(id); lire(ev); });
  e.addEventListener('pointermove', (ev) => { if (ev.pointerId === id) lire(ev); });
  for (const n of ['pointerup', 'pointercancel']) e.addEventListener(n, (ev) => { if (ev.pointerId === id) { id = null; garder(); outilCouleur(); } });
}
glisser($('sv'), (x, y) => { R.couleur = [R.couleur[0], Math.round(borne(x) * 100), Math.round(100 - borne(y) * 100)]; });
glisser($('teinte'), (x, y, r) => { R.couleur = [Math.round(borne((x * r.width - 16) / (r.width - 32)) * 359), R.couleur[1], R.couleur[2]]; });
const fleches = (e, f) => e.addEventListener('keydown', (ev) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key]; if (d) { ev.preventDefault(); f(...d); garder(); majCouleur(); } });
fleches($('sv'), (x, y) => { const [t, s, v] = R.couleur; R.couleur = [t, borne(s + x * 2, 0, 100), borne(v + y * 2, 0, 100)]; });
fleches($('teinte'), (x, y) => { R.couleur = [(R.couleur[0] + (x + y) * 3 + 360) % 360, R.couleur[1], R.couleur[2]]; });

/* Calques */
$('c-melange').append(...Object.entries(MELANGES).map(([v, n]) => el('option', { value: v }, n)));
const OEIL = '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>', OEIL_BARRE = '<path d="M4 4l16 16M9.5 6c8-2 12 6 12 6a18 18 0 0 1-2.5 3.3M6 8a17 17 0 0 0-3.5 4S6 18.5 12 18.5c1.5 0 2.8-.4 4-1"/>';
function majCalques() {
  if ($('p-calques').hidden || !D) return; const a = D.actif, i = D.calques.indexOf(a);
  $('c-liste').querySelectorAll('canvas').forEach(liberer);
  $('c-liste').replaceChildren(...D.calques.map((c) => {
    const v = D.reduire(c.c, 124); if (!c.visible) v.className = 'cache';
    return el('li', { class: c === a ? 'actif' : '' }, el('button', { type: 'button', class: 'choix', 'aria-pressed': c === a, onclick: () => { if (D.actif === c) renommerCalque(c); else { D.actif = c; majCalques(); } } }, v, el('span', {}, c.nom)),
      el('button', { type: 'button', class: 'ic', 'aria-label': (c.visible ? 'Masquer ' : 'Afficher ') + c.nom, onclick: () => D.regler(c, 'visible', !c.visible) }, svg(c.visible ? OEIL : OEIL_BARRE)));
  }).reverse());
  $('c-ajouter').disabled = $('c-dupliquer').disabled = D.calques.length >= MAX_CALQUES; $('c-supprimer').disabled = D.calques.length < 2; $('c-fusionner').disabled = $('c-descendre').disabled = i === 0; $('c-monter').disabled = i === D.calques.length - 1;
  $('c-opacite').value = Math.round(a.opacite * 100); $('c-opacite-v').textContent = Math.round(a.opacite * 100) + ' %'; $('c-melange').value = a.melange; $('c-verrou').checked = a.verrou;
  const c = hexa(hsvRvb(R.couleur)), papiers = ['#ffffff', '#f6efe0', '#c9a77c', '#8f949b', '#1d2430']; if (!papiers.includes(c)) papiers.push(c);
  if (!papiers.includes(D.papier)) papiers[5] = D.papier; // le papier actuel est toujours montré
  $('c-papier').replaceChildren(...papiers.map((x) => pastille(x, (y) => D.changerPapier(y), x === D.papier)));
}
async function renommerCalque(c) { const n = await demander({ titre: 'Renommer le calque', ok: 'Renommer', valeur: c.nom }); if (n && D) { const k = D.calque(c.id); if (k) D.regler(k, 'nom', n); } }
$('c-ajouter').onclick = () => D.ajouterCalque(); $('c-dupliquer').onclick = () => D.dupliquerCalque(); $('c-supprimer').onclick = () => D.supprimerCalque(); $('c-fusionner').onclick = () => { const i = D.calques.indexOf(D.actif); if (!D.actif.visible || !D.calques[i - 1].visible) message('Affiche les deux calques avant de les fusionner.', 3500); else D.fusionner(); };
$('c-vider').onclick = () => D.viderCalque(); $('c-monter').onclick = () => D.monter(1); $('c-descendre').onclick = () => D.monter(-1);
let opaciteAvant = null;
$('c-opacite').oninput = (e) => { const a = D.actif; if (!opaciteAvant || opaciteAvant.c !== a) opaciteAvant = { c: a, v: a.opacite }; a.opacite = e.target.value / 100; $('c-opacite-v').textContent = e.target.value + ' %'; D.salir(); demanderImage(); };
$('c-opacite').onchange = () => { const o = opaciteAvant; opaciteAvant = null; if (o) D.regler(o.c, 'opacite', o.c.opacite, o.v); };
$('c-melange').onchange = (e) => D.regler(D.actif, 'melange', e.target.value);
$('c-verrou').onchange = (e) => D.regler(D.actif, 'verrou', e.target.checked);

/* Réglages */
function majReglages() { $('o-doigt').checked = R.doigt !== false; $('o-formes').checked = R.formes; $('o-gaucher').checked = R.gaucher; $('o-lissage').value = R.lissage; $('o-pression').value = String(R.pression); $('atelier').classList.toggle('gaucher', R.gaucher); }
$('o-doigt').onchange = (e) => { R.doigt = e.target.checked; garder(); };
$('o-formes').onchange = (e) => { R.formes = e.target.checked; garder(); };
$('o-gaucher').onchange = (e) => { R.gaucher = e.target.checked; garder(); majReglages(); };
$('o-lissage').oninput = (e) => { R.lissage = +e.target.value; garder(); };
$('o-pression').onchange = (e) => { R.pression = +e.target.value; garder(); };

/* ---------- Photo importée sur un nouveau calque ---------- */
$('b-photo').onclick = () => { fermerPanneaux(); if (D.calques.length >= MAX_CALQUES) { message('Il y a déjà 6 calques. Fusionnes-en deux pour ajouter une photo.', 4000); return; } $('f-photo').click(); };
$('f-photo').onchange = async (e) => {
  const f = e.target.files[0], d = D; e.target.value = ''; if (!f || !d) return;
  try {
    const im = await chargerImage(f); if (d !== D) return; finirTrait();
    const l = im.naturalWidth || d.l, h = im.naturalHeight || d.h, k = Math.min(d.l / l, d.h / h);
    D.ajouterCalque('Photo', (x) => { x.imageSmoothingQuality = 'high'; x.drawImage(im, (d.l - l * k) / 2, (d.h - h * k) / 2, l * k, h * k); });
    message('Photo ajoutée sur son propre calque.');
  } catch { message('Cette image ne peut pas être lue.', 4000); }
};

/* ---------- Export ---------- */
let exporte = null, adresseExport = null, demandeExport = 0;
async function preparerExport() {
  const n = ++demandeExport; exporte = null; $('de-partager').disabled = $('de-telecharger').disabled = true;
  try {
    const b = await D.image($('de-transparent').checked); if (n !== demandeExport) return;
    exporte = new File([b], nomFichier(D.nom) + '.png', { type: 'image/png' });
    if (adresseExport) URL.revokeObjectURL(adresseExport); adresseExport = URL.createObjectURL(exporte); $('de-apercu').firstElementChild.src = adresseExport;
    const p = partageable(exporte); $('de-partager').hidden = $('de-aide').hidden = !p; $('de-partager').disabled = $('de-telecharger').disabled = false; $('de-telecharger').classList.toggle('fort', !p);
  } catch { message('L’image n’a pas pu être créée.', 4000); }
}
$('b-exporter').onclick = () => { finirTrait(); fermerPanneaux(); $('de-apercu').firstElementChild.removeAttribute('src'); $('d-exporter').showModal(); preparerExport(); };
$('de-transparent').onchange = preparerExport;
$('de-partager').onclick = () => { if (exporte) partager(exporte); };
$('de-telecharger').onclick = () => { if (exporte) telecharger(exporte); };
$('d-exporter').addEventListener('close', () => { demandeExport++; exporte = null; if (adresseExport) { URL.revokeObjectURL(adresseExport); adresseExport = null; } });

/* ---------- Démarrage ---------- */
majReglages(); majOutil();
(async () => {
  let id = null; try { id = JSON.parse(localStorage.getItem('croquis.ouvert')); } catch { /* rien à rouvrir */ }
  if (id) await ouvrir(id); else await montrerGalerie();
  setTimeout(Moteur.textures, 300); // prépare le grain du papier avant le premier trait
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
