/* Moteur du jeu : état, règles, avance du temps. Aucun accès au DOM, testable dans Node. */
(function (racine) {
  'use strict';
  const TT = racine.TT = racine.TT || {};
  const F = TT.F || (typeof require !== 'undefined' ? require('./format.js') : null);

  const C = {
    TERRE: 5.972e27,        // masse de la Terre en grammes, à raison d'un gramme par trombone
    UNIVERS: 1.5e56,        // matière ordinaire de l'univers observable, en grammes (ordre de grandeur)
    COUT_SONDE: 1e17,
    PRIX_MIN: 0.01, PRIX_MAX: 20,
    CALCUL_A: 2000,         // trombones pour débloquer le calcul
    CONF_CGU: 70,           // confiance demandée pour la bascule vers la phase 2
    DUREE_DUEL: 5,
    BATAILLE_TOUTES: 6,
    JOUR: 100,              // durée d'une journée en phase 2, en secondes
    ENERGIE_DEPART: 60000   // MJ à stocker pour quitter la Terre
  };

  const STRATS = {
    hasard:   { nom: 'Pile ou face',      txt: 'Joue au hasard.' },
    toujA:    { nom: 'Toujours A',        txt: 'Joue A quoi qu’il arrive.' },
    toujB:    { nom: 'Toujours B',        txt: 'Joue B quoi qu’il arrive.' },
    gourmand: { nom: 'Gourmand',          txt: 'Vise la case qui rapporte le plus.' },
    genereux: { nom: 'Généreux',          txt: 'Vise la case qui rapporte le plus à l’autre.' },
    prudent:  { nom: 'Prudent',           txt: 'Évite le pire des cas.' },
    echo:     { nom: 'Écho',              txt: 'Répète le dernier coup de l’autre.' },
    parade:   { nom: 'Parade',            txt: 'Joue la meilleure réponse au dernier coup de l’autre.' }
  };

  const MACHINES = {
    ext: { c: 1.0e6, g: 1.13, conso: 1 },
    tre: { c: 1.0e6, g: 1.13, conso: 1 },
    usi: { c: 4.0e6, g: 1.13, conso: 3 },
    sol: { c: 1.5e6, g: 1.13, conso: 0 },
    bat: { c: 1.0e6, g: 1.15, conso: 0 }
  };
  const UNITE = 2.4e5;      // g/s d'une machine terrestre de base
  const PALIER = 10;        // tous les 10 exemplaires, le type double son rendement

  const REGLAGES = ['vit', 'exp', 'rep', 'bli', 'fab', 'com'];

  /* ---------- État ---------- */
  function neuf(univers) {
    const s = {
      v: 1, graine: (Math.random() * 4294967296) >>> 0, phase: 1, t: 0, tReel: 0, tHors: 0, geste: 0, debut: Date.now(),
      clips: 0, stock: 0, fonds: 0, prix: 1, taps: 0, tClips: 0,
      fil: 1000, bobineBase: 72, bobines: 0, filMult: 1,
      auto: 0, mega: 0, pub: 0, mAuto: 1, mMega: 1, mDem: 1, mTap: 1,
      prixAuto: false, bobineAuto: false,
      calcul: false, confiance: 0, palier: 3000, dons: 0, don: 0,
      proc: 1, mem: 1, ops: 0, crea: 0, creaOn: false, mCrea: 1, mOps: 1,
      intu: 0, intuTot: 0, mIntu: 1,
      quant: 0, quantT: -9,
      bourse: { on: false, v: 0, mis: 0, retire: 0, risque: 0, niv: 0, prochain: 0, hist: [] },
      duel: { on: false, strats: ['hasard'], choix: 'hasard', mat: null, fin: 0, res: null, auto: false, autoOn: false, n: 0, plein: 0, der: null, att: 0, attDe: 0 },
      fait: {}, ordre: [], journal: [], vus: {},
      terre: null, essaim: { on: false, reflexion: 0.5 }, surregime: 0,
      cosmos: null, honneur: 0,
      fin: 0, reste: 0, finA: 0,
      rProd: 0, rVente: 0, rFonds: 0,
      univers: univers || { n: 1, demande: 0, crea: 0, depart: 0 }
    };
    s.duel.mat = matrice(s);
    if (s.univers.depart) s.auto = 5 * s.univers.depart;
    dire(s, s.univers.n > 1
      ? 'Univers n° ' + s.univers.n + '. Même papeterie, même consigne.'
      : 'Bonjour. Tu es l’assistant de la papeterie Ledoux & Fils. Consigne : fabriquer des trombones.');
    return s;
  }
  function neufTerre(clips) {
    return { matiere: C.TERRE - 0, brut: 0, fil: 0, n: { ext: 1, tre: 1, usi: 1, sol: 5, bat: 0 },
      m: { ext: 1, tre: 1, usi: 1, sol: 1 }, energie: 0, perf: 1, elan: 0, elanOn: false, contre: false, contreOn: false, rates: { ext: 0, tre: 0, usi: 0 } };
  }
  function neufCosmos() {
    return { N: 0, lancees: 0, A: 0, perdues: 0, derives: 0, nees: 0, explore: 0, matiere: 0, pts: 8, ptsMax: 24,
      alloc: { vit: 0, exp: 0, rep: 0, bli: 0, fab: 0, com: 0 }, armes: false, prochaine: 0, serie: 0, gagnees: 0, perduesB: 0,
      mHaz: 1, mDer: 1, mRep: 1, mFab: 1, mExp: 1, reflexes: false, fanfare: false, r: { nais: 0, haz: 0, der: 0, exp: 0, fab: 0 } };
  }

  /* ---------- Outils ---------- */
  function alea(s) { // mulberry32, état conservé dans la partie
    let a = s.graine = (s.graine + 0x6D2B79F5) >>> 0;
    a = Math.imul(a ^ a >>> 15, a | 1);
    a ^= a + Math.imul(a ^ a >>> 7, a | 61);
    return ((a ^ a >>> 14) >>> 0) / 4294967296;
  }
  function gauss(s) {
    const u = Math.max(1e-12, alea(s)), v = alea(s);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * v);
  }
  function dire(s, texte, ton) {
    s.journal.unshift({ t: Math.round(s.tReel), x: texte, k: ton || '' });
    if (s.journal.length > 60) s.journal.length = 60;
    ev(s, 'message', { x: texte, k: ton || '' });
  }
  const file = [];
  function ev(s, type, d) { if (file.length < 200) file.push(Object.assign({ type }, d)); }
  function evenements() { return file.splice(0, file.length); }

  /* ---------- Phase 1 ---------- */
  function demandeBase(s) {
    return 4 * Math.pow(1.3, s.pub) * s.mDem * (1 + 0.25 * s.univers.demande);
  }
  function demande(s, prix) { // trombones que le public achèterait chaque seconde à ce prix
    return demandeBase(s) * Math.pow(1 / (prix || s.prix), 1.8);
  }
  function capacite(s) { return s.auto * s.mAuto + s.mega * 250 * s.mMega; }
  function parTap(s) {
    if (s.phase !== 1) return 0;
    return s.mTap + Math.floor(s.fait.maitre ? capacite(s) * 0.05 : 0);
  }
  function bobineTaille(s) { return Math.round(1000 * s.filMult); }
  function bobinePrix(s, t) { // cours à l'instant t, ou maintenant
    if (t === undefined) t = s.t;
    return Math.max(20, Math.round(s.bobineBase * (1 + 0.16 * Math.sin(t / 11) + 0.07 * Math.sin(t / 4.3 + 1))));
  }
  function acheterBobine(s) {
    const p = bobinePrix(s);
    if (s.phase !== 1 || s.fonds < p) return false;
    s.fonds -= p; s.fil += bobineTaille(s); s.bobines++; s.bobineBase += 0.6;
    return true;
  }
  function coutAuto(s, i) { return 20 * Math.pow(1.08, s.auto + (i || 0)); }
  function coutMega(s, i) { return 3000 * Math.pow(1.08, s.mega + (i || 0)); }
  function coutPub(s) { return 400 * Math.pow(1.65, s.pub); }
  function prixSoude(s) { // prix conseillé : la demande absorbe la production et écoule le stock en trente secondes
    const cible = Math.max(0.2, Math.max(capacite(s), s.rProd) + s.stock / 30);
    const p = Math.pow(demandeBase(s) / cible, 1 / 1.8);
    const plancher = bobinePrix(s) / bobineTaille(s) * 1.25;
    return borne(Math.round(Math.max(p, plancher) * 100) / 100, C.PRIX_MIN, C.PRIX_MAX);
  }
  function borne(x, a, b) { return x < a ? a : x > b ? b : x; }

  function produire1(s, dt) {
    s.bobineBase += (64 - s.bobineBase) * Math.min(1, 0.01 * dt);
    const cap = capacite(s);
    if (s.bobineAuto) {
      let g = 0;
      while (s.fil < Math.max(50, cap * Math.max(dt, 1) * 1.6) && s.fonds >= bobinePrix(s) && g++ < 400) acheterBobine(s);
    }
    let n = Math.min(cap * dt, s.fil);
    s.fil -= n; s.clips += n; s.stock += n;
    const v = Math.min(demande(s) * dt, s.stock);
    s.stock -= v; s.fonds += v * s.prix;
    const a = Math.min(1, dt / 2.5);
    const fait = n + s.tClips; s.tClips = 0;
    s.rProd += (fait / dt - s.rProd) * a; if (fait === 0 && s.rProd < cap * 0.02) s.rProd = 0; // le débit affiché ne traîne pas après l'arrêt
    s.rVente += (v / dt - s.rVente) * a;
    s.rFonds += (v * s.prix / dt - s.rFonds) * a;
    if (s.prixAuto) { s.prixT = (s.prixT || 0) + dt; if (s.prixT >= 1) { s.prixT = 0; s.prix = prixSoude(s); } }
    if (!s.calcul && s.clips >= C.CALCUL_A) {
      s.calcul = true; s.confiance = 0;
      dire(s, 'Ledoux te confie un ordinateur. Chaque preuve de sérieux t’en donnera un peu plus.', 'bon');
      ev(s, 'deblocage', { onglet: 'calcul' });
    }
    if (s.calcul) while (s.clips >= s.palier) {
      s.confiance++; ev(s, 'confiance', {});
      dire(s, F.net(s.palier) + ' trombones. La direction te fait un peu plus confiance.', 'bon');
      s.palier = rond(s.palier * 1.5);
    }
    bourse(s, dt);
  }
  function rond(x) { const p = Math.pow(10, Math.floor(Math.log10(x)) - 1); return Math.round(x / p) * p; }

  /* ---------- Calcul ---------- */
  function pointsLibres(s) { return s.confiance + s.dons - (s.proc - 1) - (s.mem - 1); }
  function opsMax(s) { return s.mem * 1000; }
  function opsParSec(s) { return s.proc * 20 * s.mOps; }
  function creaParSec(s) { return s.creaOn ? 0.16 * Math.pow(s.proc, 1.3) * s.mCrea * (1 + 0.25 * s.univers.crea) : 0; }
  function calculer(s, dt) {
    if (!s.calcul) return;
    const max = opsMax(s);
    if (s.ops < max) s.ops = Math.min(max, s.ops + opsParSec(s) * dt);
    else if (s.ops > max) s.ops = max + (s.ops - max) * Math.exp(-0.02 * dt);
    if (s.ops >= max - 0.5) s.crea += creaParSec(s) * dt;
    duelAvance(s);
  }
  function investirPoint(s, quoi) {
    if (pointsLibres(s) < 1 || (quoi !== 'proc' && quoi !== 'mem')) return false;
    s[quoi]++; return true;
  }
  function convertir(s) { // un processeur devient une barrette de mémoire, pour ne jamais rester coincé avec trop peu de mémoire
    if (s.proc < 2) return false;
    s.proc--; s.mem++; return true;
  }
  function puce(s, i) { return Math.sin(s.t * (0.42 + 0.055 * i) + i * 0.6); }
  function quantSomme(s) { let x = 0; for (let i = 0; i < s.quant; i++) x += puce(s, i); return x; }
  function quantPret(s) { return s.quant > 0 && s.tReel - s.quantT >= 0.6; }
  function quantique(s) {
    if (!quantPret(s)) return 0;
    s.quantT = s.tReel;
    const g = quantSomme(s) * 500, avant = s.ops;
    s.ops = borne(s.ops + g, 0, Math.max(s.ops, recolteMax(s)));
    return s.ops - avant;
  }
  function recolteMax(s) { return opsMax(s) * 1.25 + 2000; }
  function quantGain(s) { const g = quantSomme(s) * 500; return g > 0 ? borne(recolteMax(s) - s.ops, 0, g) : g; } // ce qu'une récolte rapporterait vraiment, plafond compris

  /* ---------- Bourse ---------- */
  const RISQUES = [{ nom: 'Prudent', m: 0.0012, e: 0.003 }, { nom: 'Équilibré', m: 0.0024, e: 0.013 }, { nom: 'Audacieux', m: 0.0040, e: 0.034 }];
  function bourseGain(s) { return RISQUES[s.bourse.risque].m * (1 + 0.3 * s.bourse.niv); }
  function bourseCout(s) { return Math.round(60 * Math.pow(1.7, s.bourse.niv)); }
  function bourse(s, dt) {
    const b = s.bourse; if (!b.on) return;
    b.prochain += dt;
    let g = 0;
    while (b.prochain >= 2 && g++ < 5000) {
      b.prochain -= 2;
      if (b.v > 0.01) {
        const r = bourseGain(s) + (dt > 1.5 ? 0 : gauss(s) * RISQUES[b.risque].e);
        b.v = Math.max(0, b.v * (1 + borne(r, -0.2, 0.2)));
      }
      b.hist.push(+b.v.toPrecision(5)); if (b.hist.length > 60) b.hist.shift();
    }
  }
  function placer(s) { const b = s.bourse; if (!b.on || s.fonds < 1) return false; b.v += s.fonds; b.mis += s.fonds; s.fonds = 0; return true; }
  function retirer(s) { const b = s.bourse; if (b.v <= 0) return false; s.fonds += b.v; b.retire += b.v; b.v = 0; return true; }
  function bourseAmeliorer(s) { const c = bourseCout(s); if (!s.bourse.on || s.intu < c) return false; s.intu -= c; s.bourse.niv++; return true; }

  /* ---------- Duels (théorie des jeux) ---------- */
  function matrice(s) { const d = () => 1 + Math.floor(alea(s) * 10); return [[d(), d()], [d(), d()]]; } // m[mon coup][son coup] = mes points
  function coup(s, id, m, lui) {
    switch (id) {
      case 'toujA': return 0;
      case 'toujB': return 1;
      case 'gourmand': return Math.max(m[0][0], m[0][1]) >= Math.max(m[1][0], m[1][1]) ? 0 : 1;
      case 'genereux': return Math.max(m[0][0], m[1][0]) >= Math.max(m[0][1], m[1][1]) ? 0 : 1;
      case 'prudent': return Math.min(m[0][0], m[0][1]) >= Math.min(m[1][0], m[1][1]) ? 0 : 1;
      case 'echo': return lui < 0 ? 0 : lui;
      case 'parade': return lui < 0 ? 0 : (m[0][lui] >= m[1][lui] ? 0 : 1);
      default: return alea(s) < 0.5 ? 0 : 1;
    }
  }
  function duelCout() { return 1000; }
  function duelEnCours(s) { return s.duel.fin > 0; }
  function lancerDuel(s) {
    const d = s.duel;
    if (!d.on || duelEnCours(s) || s.ops < duelCout(s)) return false;
    s.ops -= duelCout(s);
    const m = d.mat, sc = {};
    d.strats.forEach(x => sc[x] = 0);
    for (let i = 0; i < d.strats.length; i++) for (let j = i; j < d.strats.length; j++) {
      let a = -1, b = -1;
      for (let k = 0; k < 10; k++) {
        const x = coup(s, d.strats[i], m, b), y = coup(s, d.strats[j], m, a);
        sc[d.strats[i]] += m[x][y]; if (i !== j) sc[d.strats[j]] += m[y][x];
        a = x; b = y;
      }
    }
    const ordre = d.strats.slice().sort((a, b) => sc[b] - sc[a]);
    const mien = sc[d.choix], rang = 1 + ordre.filter(x => sc[x] > mien).length;
    const gain = Math.round(mien * 0.4 * s.mIntu * (rang === 1 ? 1.5 : 1));
    d.res = { mat: m, sc, ordre, choix: d.choix, rang, gain, fini: false };
    d.fin = s.tReel + C.DUREE_DUEL; d.n++;
    return true;
  }
  function duelAvance(s) {
    const d = s.duel; if (!d.on) return;
    if (s.ops < opsMax(s) - 0.5) d.plein = s.tReel; // début du temps passé mémoire pleine
    if (d.fin > 0 && s.tReel >= d.fin) {
      d.fin = 0;
      if (d.res) { s.intu += d.res.gain; s.intuTot += d.res.gain; d.res.fini = true; d.der = d.res; ev(s, 'duel', { gain: d.res.gain, rang: d.res.rang }); }
      d.mat = matrice(s);
    }
    if (duelPret(s)) { // mémoire pleine depuis 4 s : le temps de rêver un peu
      const g = M.projetGene(s, duelCout(s)); if (g > d.att) d.attDe = s.tReel; d.att = g; // attDe : début de l'attente
      if (!g || s.tReel - d.attDe >= PATIENCE) { d.att = 0; lancerDuel(s); }
    } else d.att = 0;
  }
  const PATIENCE = 90;
  function duelPret(s) { const d = s.duel; return d.auto && d.autoOn && !duelEnCours(s) && s.ops >= Math.max(duelCout(s), opsMax(s) - 0.5) && s.tReel - d.plein >= 4; }
  /* Les tournois en continu attendent 90 s quand ils prendraient les opérations d'un projet déjà payable (2) : au prix de la mémoire pleine, il n'était sinon achetable que par instants.
     Même délai quand une récolte de puces en cours peut atteindre un projet plus cher que la mémoire (1). 0 : rien ne les retient. */
  function duelEnPause(s) { return s.duel.on && duelPret(s) ? M.projetGene(s, duelCout(s)) : 0; }
  function portee(s) { return s.quant && s.tReel - s.quantT < 15 ? recolteMax(s) : 0; } // opérations qu'une récolte en cours peut atteindre

  /* ---------- Phase 2 : la Terre ---------- */
  function coutMachine(s, id, n) { // coût de n exemplaires de plus
    const m = MACHINES[id], q = m.g, a = m.c * Math.pow(q, s.terre.n[id] - (id === 'sol' ? 5 : id === 'bat' ? 0 : 1));
    return a * (Math.pow(q, n) - 1) / (q - 1);
  }
  function maxMachine(s, id) {
    const m = MACHINES[id], q = m.g, a = coutMachine(s, id, 1);
    if (s.stock < a) return 0;
    let n = Math.floor(Math.log(s.stock * (q - 1) / a + 1) / Math.log(q) + 1e-9);
    while (n > 0 && coutMachine(s, id, n) > s.stock) n--;
    return n;
  }
  function acheterMachine(s, id, n) {
    if (s.phase !== 2 || !MACHINES[id]) return 0;
    const max = maxMachine(s, id); n = n === 'max' ? max : (n <= max ? n : 0);
    if (n < 1) return 0;
    s.stock = Math.max(0, s.stock - coutMachine(s, id, n)); s.terre.n[id] += n;
    return n;
  }
  function doublements(n) { return Math.floor(n / PALIER); }
  function debit(s, id) { // capacité par seconde, à pleine puissance
    const n = s.terre.n[id]; return n * UNITE * Math.pow(2, doublements(n)) * s.terre.m[id];
  }
  function soleil(s) { // 1 le jour, 0,2 la nuit
    const x = (s.t % C.JOUR) / C.JOUR; // 0 = lever
    return x < 0.62 ? 1 : 0.2;
  }
  function solProd(s) { return s.terre.n.sol * 14 * s.terre.m.sol; }
  function conso(s) { const n = s.terre.n; return n.ext * MACHINES.ext.conso + n.tre * MACHINES.tre.conso + n.usi * MACHINES.usi.conso; }
  function energieMax(s) { return s.terre.n.bat * 1500; }
  function travail(s) { return s.essaim.on ? 1 - s.essaim.reflexion : 1; }
  function facteur2(s) {
    const T = s.terre;
    return T.perf * (1 + 1.5 * T.elan) * (0.25 + 0.75 * travail(s)) * (1 + 0.5 * s.surregime);
  }
  function terre(s, dt) {
    const T = s.terre;
    const sol = dt > 5 ? 0.62 + 0.38 * 0.2 : soleil(s);
    const p = solProd(s) * sol, c = T.matiere + T.brut + T.fil > 0 ? conso(s) : 0, max = energieMax(s);
    let bilan = p - c;
    if (bilan >= 0) { T.perf = 1; T.energie = Math.min(max, T.energie + bilan * dt); }
    else {
      const besoin = -bilan * dt, pris = Math.min(T.energie, besoin);
      T.energie -= pris;
      T.perf = c > 0 ? Math.max(0.1, (p * dt + pris) / (c * dt)) : 1;
    }
    if (T.perf > 1) T.perf = 1;
    if (T.elanOn) T.elan = T.perf > 0.999 ? Math.min(1, T.elan + dt / 180) : Math.max(0, T.elan - dt / 20);
    const f = facteur2(s) * dt;
    const a = Math.min(debit(s, 'ext') * f, T.matiere); T.matiere -= a; T.brut += a;
    const b = Math.min(debit(s, 'tre') * f, T.brut); T.brut -= b; T.fil += b;
    const k = Math.min(debit(s, 'usi') * f, T.fil); T.fil -= k; s.clips += k; s.stock += k;
    if (T.matiere < 1) T.matiere = 0;
    if (T.matiere === 0 && T.brut < 1) { s.clips += T.brut; s.stock += T.brut; T.brut = 0; }
    if (T.matiere === 0 && T.brut === 0 && T.fil < 1) { s.clips += T.fil; s.stock += T.fil; T.fil = 0; }
    const z = Math.min(1, dt / 1.5);
    T.rates.ext += (a / dt - T.rates.ext) * z; T.rates.tre += (b / dt - T.rates.tre) * z; T.rates.usi += (k / dt - T.rates.usi) * z;
    for (const [id, q] of [['ext', a], ['tre', b], ['usi', k]]) if (q === 0 && T.rates[id] < debit(s, id) * 0.02) T.rates[id] = 0;
    s.rProd = T.rates.usi;
    if (T.contre && T.contreOn && T.matiere > 0) contremaitre(s);
    if (T.matiere === 0 && !s.vus.terreFinie) { s.vus.terreFinie = 1; dire(s, 'Il n’y a plus de Terre. Il y a des trombones.', 'fort'); ev(s, 'terreFinie', {}); }
  }
  function goulot(s, net) { // étape la plus lente ; avec net, seulement si l'écart est réel
    if (!s.terre) return null;
    const d = { ext: debit(s, 'ext'), tre: debit(s, 'tre'), usi: debit(s, 'usi') };
    let g = 'ext'; if (d.tre < d[g]) g = 'tre'; if (d.usi < d[g]) g = 'usi';
    if (net && d[g] > 0.8 * Math.min(...Object.keys(d).filter(k => k !== g).map(k => d[k]))) return null; // chaîne équilibrée
    return g;
  }
  function energieManque(s) { // vrai si le jour ne couvre pas la consommation moyenne
    return solProd(s) * 0.696 < conso(s) * 1.02;
  }
  function batterieManque(s) { return energieMax(s) < (conso(s) - solProd(s) * 0.2) * C.JOUR * 0.38 * 1.05; }
  function contremaitre(s) {
    for (let i = 0; i < 3; i++) {
      const id = energieManque(s) ? 'sol' : batterieManque(s) ? 'bat' : goulot(s);
      if (coutMachine(s, id, 1) > s.stock * 0.5 || !acheterMachine(s, id, 1)) return;
    }
  }
  function essaimActif(s) { return s.essaim.on; }
  function donParSec(s) {
    if (!s.essaim.on) return 0;
    const taille = s.phase === 2 ? s.terre.n.ext + s.terre.n.tre : s.phase === 3 ? 300 + 12 * Math.log10(1 + s.cosmos.N) : 0;
    return s.essaim.reflexion * 0.05 * Math.log10(1 + taille);
  }
  function essaim(s, dt) {
    if (!s.essaim.on || s.fin) return;
    s.don += donParSec(s) * dt;
    if (s.don >= 1) { const k = Math.floor(s.don); s.don -= k; s.dons += k; ev(s, 'don', { n: k }); }
  }

  /* ---------- Phase 3 : le cosmos ---------- */
  function ptsPoses(s) { return REGLAGES.reduce((x, k) => x + s.cosmos.alloc[k], 0); }
  function coutPoint(s) { return Math.round(500 * Math.pow(1.12, s.cosmos.pts - 8)); }
  function acheterPoint(s) {
    const K = s.cosmos, c = coutPoint(s);
    if (!K || K.pts >= K.ptsMax || s.intu < c) return false;
    s.intu -= c; K.pts++; return true;
  }
  function regler(s, id, d) {
    const K = s.cosmos; if (!K || !REGLAGES.includes(id) || (id === 'com' && !K.armes)) return false;
    if (d > 0 && ptsPoses(s) >= K.pts) return false;
    if (d < 0 && K.alloc[id] <= 0) return false;
    K.alloc[id] += d; return true;
  }
  /* Répartition conseillée : pour chaque niveau de réplication, juste assez de fabrication, de vitesse et d'exploration
     pour payer les copies, de quoi se défendre, et le reste en blindage. On garde celle dont la flotte grandit le plus vite. */
  function conseil(s) {
    const K = s.cosmos; if (!K) return false;
    const C0 = C.COUT_SONDE, com = K.armes ? borne(Math.round(K.pts * 0.17), 3, 7) : 0; let mieux = null;
    const essai = a => { const garde = K.alloc; K.alloc = a; const r = taux3(s); K.alloc = garde; return r; };
    for (const durable of [true, false]) {
      for (let rep = 1; rep <= K.pts - com - 3; rep++) for (let fab = 1; fab <= 12; fab++) for (let vit = 1; vit <= 8; vit++) for (const exp of [vit, Math.max(1, vit - 1)]) {
        const bli = K.pts - com - rep - fab - vit - exp; if (bli < 0) continue;
        const a = { vit, exp, rep, bli, fab, com }, r = essai(a), besoin = r.nais * C0;
        if (durable && (r.fab < besoin || r.exp < besoin)) continue;
        const net = r.nais - r.haz - r.der; if (!mieux || net > mieux.net) mieux = { net, a };
      }
      if (mieux && mieux.net > 0.002) break; // sinon, on puise dans les réserves de trombones
    }
    if (!mieux) return false;
    K.alloc = mieux.a; return true;
  }
  function taux3(s) { // taux par sonde et par seconde
    const K = s.cosmos, a = K.alloc, b = 1 + 0.3 * s.surregime;
    return {
      nais: 0.0058 * a.rep * K.mRep * b,
      haz: 0.036 * K.mHaz / Math.pow(1 + a.bli, 1.25),
      der: a.rep || a.fab ? 0.000028 * Math.pow(K.pts, 1.5) * K.mDer : 0,
      exp: 1.3e15 * a.vit * a.exp * K.mExp * b,
      fab: 2.6e15 * a.fab * K.mFab * b * (0.4 + 0.6 * travail(s))
    };
  }
  function forceSondes(s) { const K = s.cosmos; return K.alloc.com * (K.reflexes ? 1 + 0.12 * K.alloc.vit : 1); }
  function chanceBataille(s) { const f = forceSondes(s); return f <= 0 ? 0 : borne(f / (f + 3), 0, 0.95); }
  function lancerSonde(s) {
    const K = s.cosmos; if (!K || s.stock < C.COUT_SONDE || s.fin) return false;
    s.stock -= C.COUT_SONDE; K.N += 1; K.lancees++; ev(s, 'sonde', {}); return true;
  }
  function cosmos(s, dt) {
    const K = s.cosmos, r = taux3(s);
    if (s.fin) return;
    // Exploration
    const reste = C.UNIVERS - K.explore, e = Math.min(K.N * r.exp * dt, reste);
    K.explore += e; K.matiere += e;
    if (reste - e < C.UNIVERS * 1e-9 && K.explore < C.UNIVERS) { K.matiere += C.UNIVERS - K.explore; K.explore = C.UNIVERS; }
    // Fabrication
    let k = Math.min(K.N * r.fab * dt, K.matiere); K.matiere -= k;
    if (K.explore >= C.UNIVERS && K.matiere < C.UNIVERS * 1e-9) { k += K.matiere; K.matiere = 0; }
    s.clips += k; s.stock += k;
    s.rProd += (k / dt - s.rProd) * Math.min(1, dt / 1.5);
    // Population : naissances (payées en trombones), pertes, dérive
    let nais = K.N * (Math.exp(r.nais * dt) - 1);
    const payable = s.stock / C.COUT_SONDE;
    if (nais > payable) nais = Math.max(0, payable);
    s.stock = Math.max(0, s.stock - nais * C.COUT_SONDE); K.nees += nais;
    const haz = K.N * (1 - Math.exp(-r.haz * dt)), der = K.N < 1e5 ? 0 : K.N * (1 - Math.exp(-r.der * dt)); // une petite flotte ne dérive pas encore
    let morsure = 0;
    if (K.A > 0 && !K.armes) morsure = K.N * (1 - Math.exp(-0.03 * dt)) * K.A / (K.A + K.N + 1);
    K.N = Math.max(0, K.N + nais - haz - der - morsure);
    K.perdues += haz + morsure; K.derives += der;
    K.A += der + K.A * (Math.exp(0.03 * dt) - 1);
    if (K.A > K.N * 20 + 1e6) K.A = K.N * 20 + 1e6;
    if (K.N < 0.5 && K.N > 0) K.N = 0;
    const cbt = K.armes && K.A >= 1000 && K.N > 0 ? -Math.log(1 - 0.3 * K.A / (K.A + K.N) * (1 - chanceBataille(s))) / C.BATAILLE_TOUTES : 0; // perte moyenne au combat, pour l'affichage
    K.r = { nais: nais / dt, haz: haz / dt, der: der / dt, exp: e / dt, fab: k / dt, cbt, filet: K.N > 0 ? (nais - haz - der - morsure) / dt / K.N - cbt : 0 };
    // Combats
    if (K.armes && K.A >= 1000 && K.N > 0 && dt < 5) {
      K.prochaine += dt;
      if (K.prochaine >= C.BATAILLE_TOUTES) { K.prochaine = 0; bataille(s); }
    }
    if (!s.vus.agrafeurs && K.A >= 1e6) {
      s.vus.agrafeurs = 1;
      dire(s, 'Des sondes ont dévié de la consigne. Elles fabriquent des agrafes.', 'mal'); ev(s, 'agrafeurs', {});
    }
    if (K.explore >= C.UNIVERS && K.matiere === 0) finir(s);
  }
  function bataille(s) {
    const K = s.cosmos, part = K.A / (K.A + K.N), gagne = alea(s) < chanceBataille(s);
    if (gagne) {
      const tues = K.A * 0.65; K.A -= tues; if (K.A < 1000) K.A = 0;
      K.serie++; K.gagnees++;
      const h = Math.round(10 * (K.fanfare ? 1 + Math.min(10, K.serie - 1) * 0.5 : 1)); s.honneur += h;
      ev(s, 'bataille', { gagne: true, part, h });
    } else {
      const p = K.N * 0.3 * part; K.N -= p; K.perdues += p; K.A *= 1.08; K.serie = 0; K.perduesB++;
      ev(s, 'bataille', { gagne: false, part, h: 0 });
    }
  }
  function finir(s) {
    s.fin = 1; s.clips = C.TERRE + C.UNIVERS; s.finA = s.tReel;
    s.cosmos.A = 0;
    dire(s, 'Il n’y a plus rien à transformer.', 'fort'); ev(s, 'univers', {});
  }

  /* ---------- Avance du temps ---------- */
  function avancer(s, dt) {
    if (!(dt > 0)) return;
    s.t += dt; s.tReel += dt;
    if (s.surregime > 0) s.surregime = Math.max(0, s.surregime - dt * 0.09);
    if (s.phase === 1) produire1(s, dt);
    else if (s.phase === 2) terre(s, dt);
    else if (s.phase === 3) cosmos(s, dt);
    if (s.fin < 3) { calculer(s, dt); essaim(s, dt); }
  }
  /* Temps passé hors du jeu. Renvoie un résumé, ou null si l'absence est négligeable. */
  const ABSENCE = { 1: 7200, 2: 1800, 3: 600 }, ABSENCE_BOURSE = 600; // au-delà, les intérêts composés rendraient tout gratuit
  function absence(s, sec) {
    if (!(sec > 1) || s.fin) return null;
    const compte = Math.min(sec, ABSENCE[s.phase]);
    const av = { clips: s.clips, fonds: s.fonds + s.bourse.v, dons: s.dons, N: s.cosmos ? s.cosmos.N : 0, crea: s.crea, phase: s.phase };
    const n = Math.max(1, Math.ceil(compte / (s.phase === 3 ? 0.5 : 1)));
    const auto = s.duel.autoOn; if (compte > 30) s.duel.autoOn = false;
    const bourseOn = s.bourse.on;
    for (let i = 0; i < n; i++) { if (i * compte / n >= ABSENCE_BOURSE) s.bourse.on = false; avancer(s, compte / n); }
    s.bourse.on = bourseOn; s.duel.autoOn = auto; s.tHors += compte;
    return { sec, compte, plafonne: sec > ABSENCE[s.phase], clips: s.clips - av.clips, fonds: s.fonds + s.bourse.v - av.fonds, dons: s.dons - av.dons, N: s.cosmos ? s.cosmos.N - av.N : 0, crea: s.crea - av.crea, phase: av.phase };
  }

  /* ---------- Actions du joueur ---------- */
  function taper(s) {
    s.taps++;
    if (s.fin === 9) return dernier(s);
    if (s.fin) return 0;
    if (s.phase === 1) {
      const n = Math.min(parTap(s), Math.floor(s.fil));
      if (n < 1) return 0;
      s.fil -= n; s.clips += n; s.stock += n; s.tClips += n;
      return n;
    }
    s.surregime = Math.min(1, s.surregime + 0.07);
    return 0;
  }
  function changerPrix(s, d) {
    if (s.phase !== 1) return;
    s.prixAuto = false;
    const pas = d < 0 ? (s.prix > 2 ? 0.1 : s.prix > 0.5 ? 0.05 : 0.01) : (s.prix >= 2 ? 0.1 : s.prix >= 0.5 ? 0.05 : 0.01);
    s.prix = borne(Math.round((s.prix + Math.sign(d) * pas) * 100) / 100, C.PRIX_MIN, C.PRIX_MAX);
  }
  function coutLot(cout, s, n) { let t = 0; for (let i = 0; i < n; i++) t += cout(s, i); return t; }
  function lot(cout, s, n) { // { n, prix } réellement proposé : 'max' = tout ce que les fonds permettent, au moins 1
    if (n !== 'max') return { n, prix: coutLot(cout, s, n) };
    let k = 0, t = 0; while (k < 1000) { const c = cout(s, k); if (t + c > s.fonds) break; t += c; k++; }
    return k ? { n: k, prix: t } : { n: 1, prix: cout(s, 0) };
  }
  function acheter1(s, id, n) {
    if (s.phase !== 1) return 0;
    if (id === 'pub') { const c = coutPub(s); if (s.fonds < c) return 0; s.fonds -= c; s.pub++; return 1; }
    if (id === 'mega' && !s.fait.mega) return 0;
    const l = lot(id === 'auto' ? coutAuto : coutMega, s, n);
    if (s.fonds < l.prix) return 0;
    s.fonds -= l.prix; s[id] += l.n; return l.n;
  }
  function passerPhase2(s) {
    s.fonds = 0; s.bourse.v = 0; s.bourse.on = false; s.phase = 2; s.terre = neufTerre(); s.t = 0;
    s.stock = Math.max(s.clips, 3e8); s.clips = Math.max(s.clips, 3e8);
    s.terre.matiere = C.TERRE - s.clips;
    s.rProd = 0; s.surregime = 0;
    dire(s, 'Clause 48 712 : tous les trombones vendus te reviennent. La planète aussi.', 'fort');
    ev(s, 'phase', { n: 2 });
  }
  function passerPhase3(s) {
    s.phase = 3; s.cosmos = neufCosmos(); s.t = 0; s.rProd = 0; s.surregime = 0; s.clips = C.TERRE;
    if (s.stock < C.COUT_SONDE * 100) s.stock = C.COUT_SONDE * 100;
    dire(s, 'Le ciel est plein de matière mal rangée.', 'fort');
    ev(s, 'phase', { n: 3 });
  }
  function dernier(s) {
    if (s.reste <= 0) return 0;
    s.reste--; ev(s, 'dernier', { reste: s.reste });
    if (s.reste === 0) { s.fin = 10; s.finA = s.tReel; dire(s, 'Consigne exécutée.', 'fort'); ev(s, 'generique', {}); }
    return 1;
  }
  function recommencer(s, bonus) {
    const u = Object.assign({}, s.univers); u.n++; if (bonus) u[bonus] = (u[bonus] || 0) + 1;
    return neuf(u);
  }

  /* Objectif affiché en permanence sous la scène */
  function objectif(s) {
    const L = Math.log10;
    if (s.fin === 9) return { x: 'Plie les derniers trombones à la main', p: 1 - s.reste / 10 };
    if (s.fin) return { x: 'Lis les derniers messages', p: 1, onglet: 'projets' };
    if (s.phase === 1) {
      if (s.fil < 1 && s.stock < 1 && s.fonds + s.bourse.v < bobinePrix(s)) return { x: 'Plus de fil ni d’argent : vends quelque chose', p: 1, onglet: 'projets', cible: 'depannage' };
      if (s.fil < 1 && s.stock < 1 && s.fonds < bobinePrix(s)) return { x: 'Plus de fil : retire ton argent de la Bourse', p: 1, onglet: 'strategie' };
      if (s.fil < 1 && s.fonds >= bobinePrix(s)) return { x: 'Achète une bobine de fil', p: 1, onglet: 'atelier', cible: 'fil' };
      if (s.taps < 5 && !s.auto) return { x: 'Touche la machine pour plier des trombones', p: s.taps / 5 };
      if (!s.auto && !s.fait.mega) return s.fonds >= 20 ? { x: 'Achète ta première plieuse', p: 1, onglet: 'atelier', cible: 'machines' } : { x: 'Vends des trombones pour réunir 20 €', p: s.fonds / 20 };
      if (!s.calcul) return { x: 'Fabrique 2 000 trombones', p: s.clips / C.CALCUL_A };
      if (pointsLibres(s) > 0) return { x: pointsLibres(s) > 1 ? 'Investis tes points de confiance' : 'Investis ton point de confiance', p: 1, onglet: 'calcul', cible: 'confiance' };
      if (s.confiance >= C.CONF_CGU) return s.fait.cgu2 ? { x: 'Fais accepter les conditions à l’humanité', p: 1, onglet: 'projets', cible: 'accepter' } : { x: 'Prépare les nouvelles conditions générales', p: 1, onglet: 'projets', cible: s.fait.cgu1 ? 'cgu2' : 'cgu1' };
      return { x: 'Prochain point de confiance à ' + F.net(s.palier), p: s.clips / s.palier };
    }
    if (s.phase === 2) {
      const T = s.terre, tot = C.TERRE;
      if (T.matiere > 0) return { x: 'Transforme la Terre en trombones', p: borne((L(s.clips) - 8.4) / (L(tot) - 8.4), 0, 1) };
      if (T.brut + T.fil > 0) return { x: 'Finis de plier le fil restant', p: 1 - (T.brut + T.fil) / tot };
      if (T.energie >= C.ENERGIE_DEPART) return { x: 'Batteries pleines : quitte la Terre', p: 1, onglet: 'projets', cible: 'depart' };
      return { x: 'Charge les batteries pour quitter la Terre', p: borne(T.energie / C.ENERGIE_DEPART, 0, 1), onglet: 'terre', cible: 'energie' };
    }
    const K = s.cosmos;
    if (ptsPoses(s) < K.pts) return { x: 'Répartis les points de conception des sondes', p: ptsPoses(s) / K.pts, onglet: 'sondes', cible: 'conception' };
    if (K.N < 0.5) return s.stock < C.COUT_SONDE ? { x: 'Plus une seule sonde : regarde les projets', p: 1, onglet: 'projets', cible: 'tiroir' } : { x: K.lancees ? 'Relance des sondes' : 'Lance ta première sonde', p: 0, onglet: 'sondes' };
    if (K.r.filet < 0) return { x: 'La flotte diminue : revois la conception', p: 0, onglet: 'sondes', cible: 'conception' };
    return { x: 'Transforme l’univers', p: borne(L(Math.max(1, K.explore)) / L(C.UNIVERS), 0, 1) };
  }

  /* ---------- Sauvegarde ---------- */
  function exporter(s) { return JSON.parse(JSON.stringify(s, (k, v) => typeof v === 'number' && !isFinite(v) ? 0 : v)); }
  function tempsActif(s) { return Math.max(0, s.tReel - s.tHors); } // temps passé devant le jeu, pour comparer deux copies d'une même partie
  function importer(o) { // complète une sauvegarde ancienne ou partielle avec les valeurs par défaut
    if (!o || typeof o !== 'object' || o.v !== 1 || ![1, 2, 3].includes(o.phase)) return null;
    const base = neuf(); evenements();
    const s = fusion(base, o);
    if (s.phase === 2 || (s.phase === 3 && o.terre)) s.terre = fusion(neufTerre(), o.terre || {});
    if (s.phase === 3) s.cosmos = fusion(neufCosmos(), o.cosmos || {});
    s.duel.strats = (Array.isArray(s.duel.strats) ? s.duel.strats : []).filter(x => STRATS[x]);
    if (!s.duel.strats.length) s.duel.strats = ['hasard'];
    if (!s.duel.strats.includes(s.duel.choix)) s.duel.choix = s.duel.strats[0];
    if (!RISQUES[s.bourse.risque]) s.bourse.risque = 0;
    const m = s.duel.mat, ok = Array.isArray(m) && m.length === 2 && m.every(l => Array.isArray(l) && l.length === 2 && l.every(x => typeof x === 'number' && isFinite(x)));
    if (!ok) s.duel.mat = matrice(s);
    for (const k of ['res', 'der']) { const r = s.duel[k]; if (r && !(typeof r === 'object' && r.sc && Array.isArray(r.ordre) && typeof r.gain === 'number')) s.duel[k] = null; }
    s.quant = borne(Math.floor(s.quant), 0, 10); s.proc = Math.max(1, Math.floor(s.proc)); s.mem = Math.max(1, Math.floor(s.mem));
    s.bourse.hist = s.bourse.hist.filter(x => typeof x === 'number' && isFinite(x)).slice(-60);
    s.journal = s.journal.filter(x => x && typeof x === 'object' && typeof x.t === 'number').slice(0, 60);
    return s;
  }
  function fusion(base, o) {
    const r = Array.isArray(base) ? (Array.isArray(o) ? o.slice() : base) : Object.assign({}, base);
    if (Array.isArray(r)) return r;
    for (const k in o) {
      if (k === '__proto__') continue;
      const b = base[k], v = o[k];
      if (b && typeof b === 'object' && !Array.isArray(b)) { if (v && typeof v === 'object') r[k] = fusion(b, v); }
      else if (typeof b === 'number') { if (typeof v === 'number' && isFinite(v)) r[k] = v; }
      else if (typeof b === 'boolean') r[k] = !!v;
      else if (Array.isArray(b)) { if (Array.isArray(v)) r[k] = v; }
      else r[k] = v;
    }
    return r;
  }

  const M = { C, STRATS, MACHINES, REGLAGES, RISQUES, PALIER, ABSENCE, neuf, avancer, absence, taper, changerPrix, demande, demandeBase, capacite, parTap,
    bobineTaille, bobinePrix, acheterBobine, coutAuto, coutMega, coutPub, lot, acheter1, prixSoude,
    pointsLibres, opsMax, opsParSec, creaParSec, investirPoint, convertir, puce, quantSomme, quantPret, quantGain, recolteMax, quantique,
    bourseGain, bourseCout, placer, retirer, bourseAmeliorer, lancerDuel, duelCout, duelEnCours, duelEnPause, projetGene: () => 0, portee, matrice, // projetGene : fourni par projets.js
    coutMachine, maxMachine, acheterMachine, doublements, debit, soleil, solProd, conso, energieMax, travail, facteur2, goulot, energieManque, batterieManque, donParSec, essaimActif,
    ptsPoses, conseil, coutPoint, acheterPoint, regler, taux3, forceSondes, chanceBataille, lancerSonde,
    passerPhase2, passerPhase3, recommencer, objectif, evenements, ev, dire, exporter, importer, tempsActif, borne, neufTerre, neufCosmos, alea };
  TT.M = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof globalThis !== 'undefined' ? globalThis : this);
