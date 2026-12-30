// Le « prof » : juge un coup et l'explique en français, à partir des calculs de Stockfish. Sans affichage.
// Une évaluation : { cp } ou { mat }, du point de vue de celui qui a le trait ; pv = suite conseillée ; cp2/mat2 = deuxième meilleur coup.
(function (global) {
  'use strict';
  const Chess = global.Chess;

  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const NOM = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' };
  const fem = (t) => t === 'r' || t === 'q';
  const un = (t) => (fem(t) ? 'une ' : 'un ') + NOM[t];
  const ton = (t) => (fem(t) ? 'ta ' : 'ton ') + NOM[t];
  const son = (t) => (fem(t) ? 'sa ' : 'son ') + NOM[t];
  const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const liste = (l) => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1];
  const autre = (c) => c === 'w' ? 'b' : 'w';

  const LETTRES = { K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C' };
  const enFrancais = (san) => san.replace(/[KQRBN]/g, (l) => LETTRES[l]);
  const lireUci = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  function essai(chess, uci) { try { return chess.move(lireUci(uci)); } catch { return null; } }
  function ligne(fen, pv, n) {
    const c = new Chess(fen), l = [];
    for (const u of pv.slice(0, n)) { const m = essai(c, u); if (!m) break; l.push(enFrancais(m.san)); }
    return l.join(' ');
  }

  /* ---------- Notes ---------- */
  // Chances de gagner, de 0 à 100 (formule publique de Lichess).
  function chances(e) {
    if (e.mat != null) return e.mat > 0 ? 100 : 0; // mat 0 : celui qui a le trait est maté
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * e.cp)) - 1);
  }
  const precision = (perte) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * perte) - 3.1669));

  const CLASSES = {
    excellent:   { nom: 'Excellent', signe: '!!', bon: true },
    meilleur:    { nom: 'Meilleur coup', signe: '★', bon: true },
    bon:         { nom: 'Bon coup', signe: '✓', bon: true },
    imprecision: { nom: 'Imprécision', signe: '?!', bon: false },
    erreur:      { nom: 'Erreur', signe: '?', bon: false },
    gaffe:       { nom: 'Gaffe', signe: '??', bon: false }
  };

  function classer(uci, avant, apres, reprise, forces) {
    const perte = Math.max(0, chances(avant) - (100 - chances(apres)));
    const premier = avant.pv && avant.pv[0] === uci;
    const second = avant.mat2 != null || avant.cp2 != null ? chances({ mat: avant.mat2, cp: avant.cp2 }) : null;
    let classe;
    if (apres.mat === 0) classe = 'meilleur';
    else if (premier) classe = !reprise && !forces && second != null && chances(avant) - second >= 15 && chances(avant) > 30 ? 'excellent' : 'meilleur';
    else if (perte >= 15) classe = 'gaffe';
    else if (perte >= 10) classe = 'erreur';
    else if (perte >= 5) classe = 'imprecision';
    else if (avant.mat > 0 && avant.mat <= 5 && !(apres.mat < 0)) classe = 'imprecision'; // mat court laissé passer
    else classe = 'bon';
    return { classe, perte: premier ? 0 : perte };
  }

  /* ---------- Outils de lecture de l'échiquier ---------- */
  const pieces = (chess, coul) => chess.board().flat().filter((p) => p && p.color === coul);

  // Pièces de `coul` que l'adversaire peut prendre avec profit : sans défense, ou attaquées par moins cher.
  function enPrise(chess, coul) {
    return pieces(chess, coul).filter((p) => {
      if (p.type === 'k') return false;
      const att = chess.attackers(p.square, autre(coul));
      if (!att.length) return false;
      const def = chess.attackers(p.square, coul);
      return !def.length || Math.min(...att.map((s) => VAL[chess.get(s).type])) < VAL[p.type];
    });
  }

  // Ce que la pièce arrivée en `de` attaque de vraiment intéressant (roi compris).
  function cibles(chess, de) {
    const moi = chess.get(de);
    return pieces(chess, autre(moi.color)).filter((p) => {
      if (!chess.attackers(p.square, moi.color).includes(de)) return false;
      return p.type === 'k' || VAL[p.type] > VAL[moi.type] || (p.type !== 'p' && !chess.attackers(p.square, p.color).length);
    });
  }

  // Bilan de matériel de la suite `coups`, pour celui qui joue le premier. On ne compte qu'une fois les échanges terminés.
  function materiel(fen, coups) {
    const c = new Chess(fen), moi = c.turn(), pris = [], perdus = [], stables = [];
    let net = 0, i = 0;
    const suite = coups.slice(0, 10);
    const prise = (u) => { const { from, to } = lireUci(u), p = c.get(from); return !!c.get(to) || u.length > 4 || (p && p.type === 'p' && from[0] !== to[0]); };
    let premiere = -1;
    for (const u of suite) {
      const m = essai(c, u);
      if (!m) break;
      const s = m.color === moi ? 1 : -1;
      if (m.captured) { net += s * VAL[m.captured]; (s > 0 ? pris : perdus).push(m.captured); if (s < 0 && premiere < 0) premiere = i; }
      if (m.promotion) net += s * (VAL[m.promotion] - 1);
      i++;
      const calme = i < suite.length ? !prise(suite[i]) : !m.captured || !c.attackers(m.to, autre(m.color)).length;
      if (calme && i > 1 && !c.isCheck()) stables.push({ net, pris: pris.slice(), perdus: perdus.slice(), premiere });
      else if (calme && c.isCheckmate()) stables.push({ net, pris: pris.slice(), perdus: perdus.slice(), premiere });
    }
    const rien = { net: 0, pris: [], perdus: [], premiere: -1 };
    const fin = stables[stables.length - 1];
    if (!fin || !fin.net) return rien;
    return stables.find((x) => Math.sign(x.net) === Math.sign(fin.net)) || fin;
  }
  // « un cavalier contre un pion », une fois retirés les échanges égaux.
  function echange(a, b) {
    a = a.slice().sort((x, y) => VAL[y] - VAL[x]); b = b.slice();
    a = a.filter((t) => { const k = b.findIndex((u) => VAL[u] === VAL[t]); if (k < 0) return true; b.splice(k, 1); return false; });
    const dire = (l) => {
      const n = {}; l.forEach((t) => { n[t] = (n[t] || 0) + 1; });
      const mots = ['', '', 'deux ', 'trois ', 'quatre '];
      return liste(Object.keys(n).sort((x, y) => VAL[y] - VAL[x]).map((t) => n[t] === 1 ? un(t) : (mots[n[t]] || n[t] + ' ') + NOM[t] + 's'));
    };
    return a.length ? dire(a) + (b.length ? ' contre ' + dire(b) : '') : '';
  }

  /* ---------- Ce qu'un coup apporte ---------- */
  // Renvoie des bouts de phrase au présent : « développe ton cavalier », « donne échec »… `aToi` : est-ce le joueur qui bouge ?
  function decrire(fen, uci, pv, aToi, dernier) {
    const av = new Chess(fen), c = new Chess(fen), m = essai(c, uci);
    if (!m) return [];
    const mien = aToi ? ton : son, sien = aToi ? son : ton, l = [];
    if (c.isCheckmate()) return ['fait échec et mat'];
    const roque = /^O-O/.test(m.san);
    if (roque) l.push(`met ${mien('k')} à l’abri et fait entrer la tour en jeu`);
    if (m.promotion) l.push('transforme le pion en ' + NOM[m.promotion]);
    const menacee = enPrise(av, m.color).some((p) => p.square === m.from);
    const sauvee = menacee && !enPrise(c, m.color).some((p) => p.square === m.to);
    if (m.captured) {
      const b = materiel(fen, [uci, ...(pv || [])]);
      if (dernier && dernier.captured && dernier.to === m.to) l.push('reprend ' + sien(m.captured));
      else if (b.net >= 1 && echange(b.pris, b.perdus)) l.push('gagne ' + echange(b.pris, b.perdus));
      else if (b.net === 0 && c.attackers(m.to, c.turn()).length) l.push(VAL[m.captured] === VAL[m.piece] ? `échange ${mien(m.piece)} contre ${sien(m.captured)}` : 'prend ' + sien(m.captured));
      else l.push('prend ' + sien(m.captured));
    } else if (sauvee && m.piece !== 'p') l.push(`met ${mien(m.piece)} à l’abri d’une attaque`);
    // Une pièce qui se ferait prendre ne menace pas grand-chose.
    const solide = !enPrise(c, m.color).some((p) => p.square === m.to);
    const vus = solide ? cibles(c, m.to) : [];
    if (vus.length > 1) l.push('attaque en même temps ' + liste(vus.slice(0, 3).map((p) => sien(p.type))));
    else if (c.isCheck()) l.push('donne échec');
    else if (vus.length) {
      const deja = av.attackers(vus[0].square, m.color).length;
      if (!deja) l.push(`attaque ${sien(vus[0].type)} en ${vus[0].square}`);
    }
    const base = m.color === 'w' ? '1' : '8';
    if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === base && m.to[1] !== base && !m.captured) l.push('développe ' + mien(m.piece));
    if (m.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(m.to)) l.push('prend de la place au centre');
    if (m.piece === 'r' && !roque) {
      const col = c.board().flat().filter((p) => p && p.type === 'p' && p.square[0] === m.to[0]);
      const avantCol = m.from[0] !== m.to[0];
      if (avantCol && !col.some((p) => p.color === m.color)) l.push(`place ${mien('r')} sur une colonne ${col.length ? 'à moitié ouverte' : 'ouverte'}`);
    }
    if (m.piece === 'p' && !m.promotion && (m.color === 'w' ? +m.to[1] >= 6 : +m.to[1] <= 3)) l.push('rapproche un pion de la promotion');
    if (m.piece !== 'p') {
      // Une pièce amie en prise que ce coup vient défendre.
      const aide = enPrise(av, m.color).find((p) => p.square !== m.from && !av.attackers(p.square, m.color).length
        && c.get(p.square) && c.attackers(p.square, m.color).includes(m.to));
      if (aide) l.push(`défend ${mien(aide.type)} en ${aide.square}`);
    }
    return l;
  }

  const situation = (w) => w >= 99 ? 'gagnante' : w >= 80 ? 'nettement gagnante' : w >= 60 ? 'meilleure' : w > 40 ? 'équilibrée' : w > 20 ? 'difficile' : w > 1 ? 'presque perdue' : 'perdue';
  const enN = (n) => n === 1 ? 'mat au coup suivant' : `mat en ${n} coups`;

  /* ---------- Pourquoi un coup est mauvais ---------- */
  function perteMateriel(fen, m, apresFen, pv, b) {
    const av = new Chess(fen), ap = new Chess(apresFen), moi = m.color;
    const quoi = echange(b.perdus, b.pris);
    const c = new Chess(apresFen), r = essai(c, pv[0]);
    if (!r || !quoi) return null;
    const coup = enFrancais(r.san), le = fem(r.captured) ? 'la' : 'le';
    if (r.captured) {
      const s = r.to, e = fem(r.captured) ? 'e' : '';
      const sansDef = !ap.attackers(s, moi).length;
      const bilan = ` Au bout du compte, tu perds ${quoi}.`;
      if (s === m.to) {
        if (m.captured) return { motif: 'case', t: `Tu prends ${son(m.captured)}, mais ${coup} reprend.` + bilan };
        return { motif: 'case', t: `Tu poses ${ton(m.piece)} sur une case attaquée : ${coup} ${fem(m.piece) ? 'la' : 'le'} prend` + (sansDef ? ', et rien ne ' + (fem(m.piece) ? 'la' : 'le') + ' protège.' : '.') + bilan };
      }
      const attaquait = av.attackers(s, autre(moi)).includes(r.from);
      if (!attaquait) return { motif: 'ligne', t: `En bougeant, tu ouvres le passage vers ${ton(r.captured)} en ${s} : ${coup} ${le} prend.` + bilan };
      if (av.attackers(s, moi).includes(m.from) && !ap.attackers(s, moi).includes(m.to))
        return { motif: 'defense', t: `${maj(ton(m.piece))} protégeait ${ton(r.captured)} en ${s}. Maintenant, ${coup} ${le} prend.` + bilan };
      if (enPrise(av, moi).some((p) => p.square === s))
        return { motif: 'menace', t: `${maj(ton(r.captured))} en ${s} était déjà attaqué${e}, et ton coup n’y répond pas : ${coup} ${le} prend.` + bilan };
      return { motif: 'menace', t: `L’adversaire a une combinaison : ${coup} prend ${ton(r.captured)} (${ligne(apresFen, pv, 5)}).` + bilan };
    }
    const vus = cibles(c, r.to);
    if (vus.length > 1) return { motif: 'fourchette', t: `Tu permets ${coup}, qui attaque en même temps ${liste(vus.slice(0, 3).map((p) => ton(p.type)))} : c’est une fourchette. Tu perds ${quoi}.` };
    return { motif: 'menace', t: `Après ${coup}, tu ne peux pas tout défendre et tu perds ${quoi} (${ligne(apresFen, pv, 5)}).` };
  }

  function raisonPosition(fen, m, apresFen, pv, demi, perte) {
    const av = new Chess(fen), ap = new Chess(apresFen);
    const base = m.color === 'w' ? '1' : '8';
    const dorment = pieces(ap, m.color).filter((p) => (p.type === 'n' || p.type === 'b') && p.square[1] === base).length;
    const droits = av.getCastlingRights(m.color), peut = droits.k || droits.q;
    const debut = demi < 24;
    if (m.piece === 'k' && peut && !/^O-O/.test(m.san)) return { motif: 'roi', t: 'Ton roi bouge sans roquer : il ne pourra plus se mettre à l’abri et reste exposé au centre.' };
    const d = pv && pv[0] ? decrire(apresFen, pv[0], pv.slice(1), false, m) : [];
    const reponse = { motif: 'position', t: `L’adversaire peut répondre ${ligne(apresFen, pv, 1)}, qui ${d.slice(0, 2).join(' et ')}.` };
    // Une grosse faute vient d'une réponse précise, pas d'un principe général.
    if (perte >= 15 && d.length) return { ...reponse, motif: 'menace' };
    if (debut && m.piece === 'q' && dorment >= 3) return { motif: 'developpement', t: 'Ta dame sort trop tôt : l’adversaire va gagner du temps en l’attaquant pendant qu’il sort ses pièces.' };
    if (debut && m.piece === 'p' && 'ah'.includes(m.to[0]) && dorment >= 2) return { motif: 'developpement', t: 'Un pion du bord n’aide pas à contrôler le centre, et tu as encore des pièces à sortir.' };
    if (m.piece === 'p' && 'fg'.includes(m.from[0]) && !m.captured && demi < 40) {
      const roi = pieces(ap, m.color).find((p) => p.type === 'k').square;
      if ('efgh'.includes(roi[0]) && roi[1] === base) return { motif: 'roi', t: 'Ce pion protégeait ton roi : en l’avançant, tu ouvres des lignes contre lui.' };
    }
    if (debut && 'nb'.includes(m.piece) && m.from[1] !== base && dorment >= 2 && !m.captured) return { motif: 'developpement', t: 'Tu bouges encore une pièce déjà sortie, alors que d’autres attendent sur la première rangée.' };
    if (m.piece === 'n' && 'ah'.includes(m.to[0]) && !m.captured) return { motif: 'position', t: 'Un cavalier au bord contrôle moitié moins de cases qu’au centre.' };
    if (d.length) return reponse;
    return { motif: 'position', t: 'Ce coup ne perd rien tout de suite, mais il laisse l’adversaire améliorer sa position sans problème.' };
  }

  // Juge le coup du joueur. demi = numéro du demi-coup (0 pour le premier de la partie), dernier = coup précédent de l'adversaire.
  function juger(fen, uci, avant, apres, demi, dernier) {
    const av = new Chess(fen), nb = av.moves().length, c = new Chess(fen), m = essai(c, uci), apresFen = c.fen();
    const reprise = !!(dernier && dernier.captured && dernier.to === m.to);
    const { classe, perte } = classer(uci, avant, apres, reprise, nb < 2);
    const r = { classe, perte, motif: '', textes: [], mieux: null };
    const pvAp = apres.pv || [], pvAv = avant.pv || [];
    const w = chances(avant), w2 = 100 - chances(apres);

    if (CLASSES[classe].bon) {
      const d = decrire(fen, uci, pvAp, true, dernier);
      if (nb < 2) r.textes.push('C’était le seul coup possible.');
      else {
        if (d.length) r.textes.push(`Ce coup ${d.slice(0, 2).join(' et ')}.`);
        if (classe === 'excellent') r.textes.push('C’était le seul bon coup : les autres te laissaient nettement moins bien.');
        else if (!d.length) r.textes.push(classe === 'meilleur' ? 'C’est le coup que le moteur préfère : il améliore ta position sans rien laisser en prise.' : perte >= 2 ? 'Un coup jouable, mais il y avait un peu mieux.' : 'Un coup solide.');
      }
      if (apres.mat < 0) r.textes.push(`Tu forces ${enN(-apres.mat)}.`);
      else if (apres.mat > 0) r.textes.push('Mais la position est déjà perdue.');
      if (classe === 'bon' && perte >= 2 && pvAv[0]) r.mieux = pvAv[0];
      return r;
    }

    r.mieux = pvAv[0] || null;
    const joue = materiel(fen, [uci, ...pvAp]), ideal = materiel(fen, pvAv);
    const court = ligne(fen, pvAv, 1);
    let cause = null, rate = false;
    if (apres.mat > 0) cause = { motif: 'mat', t: `Tu laisses l’adversaire faire ${enN(apres.mat)}, en commençant par ${ligne(apresFen, pvAp, 1)}.` };
    else if (avant.mat > 0 && !(apres.mat < 0)) { cause = { motif: 'matRate', t: `Tu avais ${enN(avant.mat)} avec ${ligne(fen, pvAv, Math.min(5, avant.mat * 2 - 1))}.` }; rate = true; }
    else if (joue.net <= -1 && joue.net < ideal.net) cause = perteMateriel(fen, m, apresFen, pvAp, joue);
    if (!cause && ideal.net >= 1 && ideal.net > joue.net && echange(ideal.pris, ideal.perdus)) {
      cause = { motif: 'occasion', t: `Tu laisses passer une occasion : ${court} gagnait ${echange(ideal.pris, ideal.perdus)}.` }; rate = true;
    }
    if (!cause) cause = raisonPosition(fen, m, apresFen, pvAp, demi, perte);
    r.motif = cause.motif; r.textes.push(cause.t);
    if (!rate && r.mieux) {
      const d = decrire(fen, r.mieux, pvAv.slice(1), true, dernier);
      r.textes.push(`Mieux : ${court}${d.length ? ', qui ' + d.slice(0, 2).join(' et ') : pvAv.length > 1 ? ` (suite possible : ${ligne(fen, pvAv, 5)})` : ''}.`);
    }
    if (situation(w) !== situation(w2)) r.textes.push(`Ta position était ${situation(w)}, elle devient ${situation(w2)}.`);
    return r;
  }

  // Une phrase sur le coup de l'adversaire. `erreur` : il vient de donner une chance au joueur.
  function raconter(fen, uci, avant, apres, dernier) {
    const d = decrire(fen, uci, (apres && apres.pv) || [], false, dernier), nom = ligne(fen, [uci], 1);
    let t = d.length ? `${nom} ${d.slice(0, 2).join(' et ')}.` : `${nom} améliore sa position.`;
    if (avant && apres) {
      const perte = chances(avant) - (100 - chances(apres));
      if (perte >= 10 && chances(apres) > 45) t += ' Mais c’est une erreur : cherche comment en profiter !';
      else if (apres.mat < 0 && apres.mat >= -3) t += ` Attention, il menace un ${enN(-apres.mat)}.`;
    }
    return t;
  }

  /* ---------- Bilan de la partie ---------- */
  const CONSEILS = {
    case: 'Avant de poser une pièce, regarde si la case est attaquée, et par quoi.',
    ligne: 'Avant de bouger une pièce, regarde ce qu’il y a derrière elle : elle bouchait peut-être une ligne.',
    defense: 'Avant de bouger une pièce, demande-toi laquelle elle protégeait.',
    menace: 'Après chaque coup adverse, demande-toi : « qu’est-ce qu’il menace ? »',
    fourchette: 'Méfie-toi des fourchettes : repère les cases d’où un cavalier ou une dame touche deux pièces.',
    mat: 'Surveille ton roi : vérifie les échecs possibles de l’adversaire avant de jouer.',
    matRate: 'Quand tu attaques, regarde d’abord tous les échecs possibles : le mat était là.',
    occasion: 'Cherche d’abord les échecs et les prises : tu as laissé passer du matériel gratuit.',
    roi: 'Roque tôt et garde les pions devant ton roi.',
    developpement: 'Au début, sors cavaliers et fous et roque avant de bouger la dame ou les pions du bord.',
    position: 'Quand rien n’est à prendre, améliore ta pièce la moins bien placée.'
  };
  function bilan(avis) {
    const n = {}, poids = {};
    Object.keys(CLASSES).forEach((k) => { n[k] = 0; });
    let p = 0;
    for (const a of avis) {
      n[a.classe]++; p += precision(a.perte);
      if (a.motif) poids[a.motif] = (poids[a.motif] || 0) + Math.max(5, a.perte);
    }
    const pire = Object.keys(poids).sort((x, y) => poids[y] - poids[x])[0];
    return { n, precision: avis.length ? Math.round(p / avis.length) : 0, conseil: pire ? CONSEILS[pire] : avis.length ? 'Aucune faute sérieuse. Bravo !' : '' };
  }

  global.Coeur = { CLASSES, NOM, chances, enFrancais, lireUci, ligne, juger, raconter, bilan, materiel };
})(globalThis);
