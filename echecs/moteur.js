// Dialogue avec Stockfish, qui tourne dans un « worker » pour ne pas figer l'écran. Une seule recherche à la fois.
(function (global) {
  'use strict';
  const NIVEAUX = {
    debutant: { nom: 'Débutant', texte: 'Se trompe souvent' },
    club:     { nom: 'Joueur de club', texte: 'Environ 1600 Elo', elo: 1600 },
    maitre:   { nom: 'Maître', texte: 'Environ 2200 Elo', elo: 2200 },
    gm:       { nom: 'Grand maître', texte: 'Environ 2600 Elo', elo: 2600 },
    max:      { nom: 'Imbattable', texte: 'Plus fort que le champion du monde' }
  };

  let w = null, pret = null, file = Promise.resolve(), ecoute = null, casse = null;

  function demarrer() {
    if (pret) return pret;
    pret = new Promise((ok, non) => {
      const rate = () => { const e = new Error('moteur'); if (casse) casse(e); non(e); if (w) w.terminate(); w = pret = null; };
      const JS = 'stockfish/stockfish-19-lite-single.js';
      // Le worker ne dit rien si son fichier .wasm manque : on le charge d'abord nous-mêmes pour s'en assurer.
      fetch(JS.replace('.js', '.wasm')).then((r) => { if (!r.ok) throw r; return r.arrayBuffer(); }).then(() => {
        const delai = setTimeout(rate, 30000);
        w = new Worker(JS);
        w.onerror = rate;
        w.onmessage = (ev) => {
          const l = String(ev.data);
          if (l === 'uciok') { w.postMessage('setoption name Hash value 16'); w.postMessage('isready'); }
          else if (l === 'readyok') { clearTimeout(delai); ok(); }
          else if (ecoute) ecoute(l);
        };
        w.postMessage('uci');
      }).catch(rate);
    });
    return pret;
  }

  // Renvoie { lignes: [{ cp | mat, pv }], coup }.
  function chercher(coups, options, go) {
    const tache = async () => {
      await demarrer();
      return new Promise((ok, non) => {
        const lignes = [];
        casse = non;
        ecoute = (l) => {
          const m = / multipv (\d+) .*?score (cp|mate) (-?\d+)(?! (?:lower|upper)bound).*? pv (.+)/.exec(l);
          if (m) lignes[m[1] - 1] = { [m[2] === 'cp' ? 'cp' : 'mat']: +m[3], pv: m[4].trim().split(' ').slice(0, 10) };
          const b = /^bestmove (\S+)/.exec(l);
          if (b) { ecoute = casse = null; ok({ lignes: lignes.filter(Boolean), coup: b[1] }); }
        };
        for (const k in options) w.postMessage(`setoption name ${k} value ${options[k]}`);
        w.postMessage('position startpos' + (coups.length ? ' moves ' + coups.join(' ') : ''));
        w.postMessage('go ' + go);
      });
    };
    const p = file.then(tache);
    file = p.catch(() => {});
    return p;
  }

  // Évalue une position à pleine force, avec les deux meilleurs coups. `actuel` : faux si le résultat ne sert plus.
  async function evaluer(coups, actuel, ms) {
    await file; if (!actuel()) return null;
    const { lignes: [a, b] } = await chercher(coups, { UCI_LimitStrength: false, MultiPV: 2 }, 'movetime ' + (ms || 700));
    if (!a) throw new Error('moteur');
    const e = { ...a };
    if (b) { if (b.mat != null) e.mat2 = b.mat; else e.cp2 = b.cp; }
    return e;
  }

  // Le coup de l'adversaire, selon son niveau.
  async function repondre(coups, niv, actuel) {
    await file; if (!actuel()) return null;
    const N = NIVEAUX[niv];
    if (niv === 'debutant') {
      // Il voit peu de choses et choisit au hasard parmi des coups corrects, parfois un mauvais.
      const { lignes, coup } = await chercher(coups, { UCI_LimitStrength: false, MultiPV: 12 }, 'depth 3');
      const val = (l) => l.mat != null ? (l.mat > 0 ? 9999 : -9999) : l.cp, marge = Math.random() < .25 ? 450 : 130;
      const choix = lignes.filter((l) => val(lignes[0]) - val(l) <= marge);
      return choix.length ? choix[Math.floor(Math.random() * choix.length)].pv[0] : coup;
    }
    const options = N.elo ? { UCI_LimitStrength: true, UCI_Elo: N.elo, MultiPV: 1 } : { UCI_LimitStrength: false, MultiPV: 1 };
    return (await chercher(coups, options, 'movetime ' + (N.elo ? 700 : 1000))).coup;
  }

  global.Moteur = { NIVEAUX, demarrer, evaluer, repondre };
})(globalThis);
