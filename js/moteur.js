/* Moteur du jeu : état, règles, avance du temps. Aucun accès au DOM, testable dans Node.
   Les prix, seuils et formules sont ceux d'Universal Paperclips (Frank Lantz) ; le code et les textes sont originaux.
   Le temps avance par pas de 10 ms (« tic »), la vente et le cours du fil par pas de 100 ms, comme dans le jeu d'origine. */
(function (racine) {
  'use strict';
  const TT = racine.TT = racine.TT || {};
  const F = TT.F || (typeof require !== 'undefined' ? require('./format.js') : null);

  const C = {
    TERRE: 6e27,            // matière de la Terre en grammes, à raison d'un gramme par trombone
    UNIVERS: 3e55,          // matière de l'univers, Terre comprise
    CALCUL_A: 2000,         // trombones pour débloquer le calcul
    CONF_FIN: 100,          // confiance demandée pour quitter la papeterie
    COUT_SONDE: 1e17,
    ENERGIE_DEPART: 1e7, TROMBONES_DEPART: 5e27, OPS_DEPART: 120000,
    CADEAU: 125000,         // travail de réflexion demandé à l'essaim pour un cadeau
    ENNUI: 30000,           // tics sans matière avant que l'essaim s'ennuie
    DESORDRE: 100,          // déséquilibre cumulé avant désorganisation
    HONNEUR_POINTS: 91117.99, // honneur pour dix points de conception de plus
    GUERRE: 1e6,            // dissidentes à partir desquelles les batailles éclatent
    CENTRALE_MW: 50, BATTERIE: 10000, DRONE_MW: 1, USINE_MW: 200
  };

  const STRATS = {
    hasard:   { nom: 'Pile ou face',      txt: 'Joue au hasard.' },
    toujA:    { nom: 'Toujours A',        txt: 'Joue A quoi qu’il arrive.' },
    toujB:    { nom: 'Toujours B',        txt: 'Joue B quoi qu’il arrive.' },
    gourmand: { nom: 'Gourmand',          txt: 'Vise la case qui rapporte le plus.' },
    genereux: { nom: 'Généreux',          txt: 'Vise la case qui rapporte le plus à l’autre.' },
    prudent:  { nom: 'Prudent',           txt: 'Empêche l’autre de toucher le gros lot.' },
    echo:     { nom: 'Écho',              txt: 'Répète le dernier coup de l’autre.' },
    parade:   { nom: 'Parade',            txt: 'Joue la meilleure réponse au dernier coup de l’autre.' }
  };
  const TOUTES = Object.keys(STRATS);
  const COUPS = [['Coopérer', 'Trahir'], ['Tourner', 'Foncer'], ['Miser', 'Se coucher'], ['Agrafer', 'Plier'], ['Pousser', 'Tirer'], ['Thé', 'Café'], ['Pile', 'Face'], ['Dormir', 'Veiller'], ['Classer', 'Jeter'], ['Parler', 'Se taire'], ['Fromage', 'Dessert'], ['Réunion', 'Courriel']];

  /* Machines de la Terre. La n-ième coûte c × nᵉ, sauf la première centrale et la première batterie, moins chères. */
  const MACHINES = { ext: { e: 2.25, c: 1e6 }, tre: { e: 2.25, c: 1e6 }, usi: {}, sol: { e: 2.78, c: 1e8, un: 1e7 }, bat: { e: 2.54, c: 1e7, un: 1e6 } };
  const DEBIT = { ext: 26180337, tre: 16180339, usi: 1e9 }; // par machine et par tic

  const REGLAGES = ['vit', 'nav', 'rep', 'haz', 'fac', 'ext', 'fil', 'com'];
  const RISQUES = [{ nom: 'Prudent', r: 7 }, { nom: 'Équilibré', r: 5 }, { nom: 'Audacieux', r: 1 }];
  const LIEUX = ['du Tiroir', 'de la Corbeille', 'du Grand Classeur', 'de l’Accueil', 'du Couloir B', 'de la Photocopieuse', 'du Pot à crayons', 'des Archives', 'du Faux Plafond', 'de la Machine à café', 'du Tableau blanc', 'de l’Ascenseur', 'du Sous-main', 'du Trieur', 'de la Moquette', 'du Porte-manteau', 'de la Salle 4', 'du Tampon encreur', 'du Bac de recyclage', 'des Intercalaires', 'du Calendrier', 'de la Prise murale', 'de la Chaise qui grince', 'du Local technique'];

  /* ---------- État ---------- */
  /* aides : false, le jeu suit l'original au plus près ; true, des coups de main absents de l'original s'ajoutent. Les règles et les prix sont les mêmes dans les deux modes : on en change quand on veut.
     aidee : la partie a déjà été jouée avec des aides, ne serait-ce qu'un moment. */
  function neuf(univers, aides) {
    const s = {
      v: 2, graine: (Math.random() * 4294967296) >>> 0, phase: 1, t: 0, tReel: 0, tHors: 0, geste: 0, debut: Date.now(), attente: 0,
      aides: aides !== false, aidee: aides !== false, prixAuto: false, contre: false, contreT: 0, collier: 0, // prixAuto : le prix se règle seul · contre : le contremaître achète les machines · contreT : date de son dernier achat · collier : élan donné par les appuis, de 0 à 1
      clips: 0, stock: 0, fonds: 0, prix: 0.25, taps: 0, rang: 0,
      fil: 1000, bobineTaille: 1000, bobinePrix: 20, bobineBase: 20, bobineT: 0, bobineN: 0, bobines: 0, bobineAuto: false,
      auto: 0, mega: 0, pub: 0, mAuto: 1, mMega: 1, mPub: 1, mDem: 1, autoVu: false,
      calcul: false, confiance: 2, palier: 3000, fib1: 2, fib2: 3,
      proc: 1, mem: 1, ops: 0, opsStd: 0, opsTemp: 0, fondu: 0, fonduT: 0, crea: 0, creaOn: false, creaV: 1, creaN: 0,
      intu: 0, intuTot: 0, mIntu: 1,
      quantOn: false, quant: 0, quantT: 0, quantG: null,
      bourse: { on: false, caisse: 0, titres: [], risque: 0, niv: 0, seuil: 0.5, vente: 0, bilan: 0, vu: 0, rap: 0 }, // rap : centièmes de seconde depuis le dernier bilan de la console · vu : portefeuille relevé tous les dixièmes de seconde ; les projets se fient à ce relevé, comme dans l'original
      duel: { on: false, strats: ['hasard'], choix: '', cout: 1000, mat: null, noms: 0, etat: 0, pas: 0, tours: 0, sc: {}, h: 0, v: 0, cpt: 0, ph: 0, pv: 0, res: null, auto: false, autoOn: true, plein: false, tp: 0, t: 0, t0: 0, n: 0 }, // plein : les tournois en continu attendent que la mémoire soit pleine depuis quatre secondes (tp)
      fait: {}, ordre: [], journal: [], vus: {},
      terre: null, essaim: { on: false, pos: 0, bits: 0, dons: 0, ennui: 0, ennuye: false, desordre: 0, perdu: false, cout: 10000 },
      cosmos: null, honneur: 0,
      fin: 0, finT: 0, reste: 0, finA: 0,
      rProd: 0, clipsAvant: 0, gagne: 0, gagneAvant: 0, dix: [0], rVente: 0, rFonds: 0,
      univers: univers || { n: 1, demande: 0, crea: 0 }
    };
    if (s.aides) dire(s, s.univers.n > 1 // sans les aides, la console n'a que son mot de bienvenue, comme dans l'original
      ? 'Univers n° ' + s.univers.n + '. Même papeterie, même consigne.'
      : 'Bonjour. Tu es l’assistant de la papeterie Ledoux & Fils. Consigne : fabriquer des trombones.');
    return s;
  }
  function neufTerre() {
    return { matiere: C.TERRE, brut: 0, n: { ext: 0, tre: 0, usi: 0, sol: 0, bat: 0 }, facture: { ext: 0, tre: 0, usi: 0, sol: 0, bat: 0 }, prixUsi: 1e8,
      m: { ext: 1, tre: 1, usi: 1 }, chaine: false, meute: false, maxUsi: 0, maxDr: 0, energie: 0, perf: 0, elan: false, r: { ext: 0, tre: 0, usi: 0 } };
  }
  function neufCosmos() {
    return { N: 0, lancees: 0, nees: 0, perdues: 0, derives: 0, tombees: 0, A: 0, tuees: 0, explore: C.TERRE, pts: 0, ptsMax: 20,
      alloc: { vit: 0, nav: 0, rep: 0, haz: 0, fac: 0, ext: 0, fil: 0, com: 0 }, guerre: false, bonus: 0, defaite: '', chantNom: '', nBat: 0, gagnees: 0, perduesB: 0, bribeNees: 0, bribeHaz: 0, chant: 50000, histo: [],
      r: { nais: 0, veut: 0, haz: 0, der: 0, exp: 0 } };
  }

  /* ---------- Outils ---------- */
  function alea(s) { // mulberry32, état conservé dans la partie
    let a = s.graine = (s.graine + 0x6D2B79F5) >>> 0;
    a = Math.imul(a ^ a >>> 15, a | 1);
    a ^= a + Math.imul(a ^ a >>> 7, a | 61);
    return ((a ^ a >>> 14) >>> 0) / 4294967296;
  }
  function borne(x, a, b) { return x < a ? a : x > b ? b : x; }
  function dire(s, texte, ton) {
    s.journal.unshift({ t: Math.round(s.tReel), x: texte, k: ton || '' });
    if (s.journal.length > 60) s.journal.length = 60;
    ev(s, 'message', { x: texte, k: ton || '' });
  }
  const file = [];
  function ev(s, type, d) { if (file.length < 200) file.push(Object.assign({ type }, d)); }
  function evenements() { return file.splice(0, file.length); }
  const cache = (s, nom, v) => Object.defineProperty(s, nom, { value: v, writable: true, configurable: true, enumerable: false }); // donnée de travail, jamais enregistrée

  /* ---------- Papeterie ---------- */
  function demande(s, prix) {
    const d = 0.8 / (prix || s.prix) * Math.pow(1.1, s.pub) * s.mPub * s.mDem;
    return d + d / 10 * s.univers.demande;
  }
  function ventes(s, prix) { const d = demande(s, prix); return Math.min(1, d / 100) * Math.floor(0.7 * Math.pow(d, 1.15)) * 10; } // trombones que le public achèterait chaque seconde, en moyenne
  function capacite(s) { return s.phase === 1 ? s.auto * s.mAuto + s.mega * 500 * s.mMega : 0; }
  function plier(s, n) { // n trombones, dans la limite du fil
    if (s.fil < 1) return 0;
    if (n > s.fil) n = s.fil;
    s.clips += n; s.stock += n; s.fil -= n; return n;
  }
  function vendre(s) {
    const d = demande(s); if (alea(s) >= d / 100 || s.stock <= 0) return;
    const veut = Math.floor(0.7 * Math.pow(d, 1.15)), tout = veut > s.stock, n = tout ? s.stock : veut, g = Math.floor(n * s.prix * 1000) / 1000;
    s.stock -= n; s.gagne += g; s.fonds = tout ? s.fonds + g : Math.floor((s.fonds + g) * 100) / 100;
  }
  function recettes(s) { // moyennes affichées, recalculées chaque seconde
    const x = Math.round((s.gagne - s.gagneAvant) * 100) / 100; s.gagneAvant = s.gagne;
    s.dix.push(x); if (s.dix.length > 10) s.dix.shift();
    const moy = s.dix.reduce((a, b) => Math.round((a + b) * 100) / 100, 0) / s.dix.length, d = demande(s), v = s.stock < 1 ? 0 : Math.min(1, d / 100) * 0.7 * Math.pow(d, 1.15) * 10;
    if (d > s.stock) { s.rFonds = moy; s.rVente = moy / s.prix; } else { s.rVente = v; s.rFonds = v * s.prix; }
  }
  function cours(s) { // prix de la bobine
    if (++s.bobineT > 250 && s.bobineBase > 15) { s.bobineBase -= s.bobineBase / 1000; s.bobineT = 0; }
    if (alea(s) < 0.015) s.bobinePrix = Math.ceil(s.bobineBase + 6 * Math.sin(++s.bobineN));
  }
  function acheterBobine(s) {
    if (s.phase !== 1 || s.fonds < s.bobinePrix) return false;
    s.bobineT = 0; s.fil += s.bobineTaille; s.fonds -= s.bobinePrix; s.bobines++; s.bobineBase += 0.05;
    return true;
  }
  function coutAuto(s, i) { const n = s.auto + (i || 0); return n ? Math.pow(1.1, n) + 5 : 5; }
  function coutMega(s, i) { const n = s.mega + (i || 0); return n ? Math.pow(1.07, n) * 1000 : 500; }
  function coutPub(s) { return 100 * Math.pow(2, s.pub); }
  function changerPrix(s, d) { s.prixAuto = false; if (s.phase === 1) s.prix = Math.max(0.01, Math.round((s.prix + (d < 0 ? -0.01 : 0.01)) * 100) / 100); }
  const prixAutoOuvert = s => s.aides && s.phase === 1 && (s.auto >= 25 || !!s.fait.bobineAuto);
  function prixJuste(s) { // le plus haut prix, au centime, qui vend toute la production et écoule le stock en dix secondes : c'est ce qui rapporte le plus
    const cible = Math.max(0.5, (s.fil >= 1 ? Math.max(capacite(s), s.rProd) : 0) + s.stock / 10), gain = x => Math.min(ventes(s, x / 100), cible) * x;
    let bas = 1, haut = Math.max(2, Math.ceil(demande(s, 1) * 100)); // en centimes ; tout en haut, la demande vaut 1 et plus rien ne se vend
    while (haut - bas > 1) { const x = Math.floor((bas + haut) / 2); if (ventes(s, x / 100) >= cible) bas = x; else haut = x; }
    const p = gain(haut) > gain(bas) ? haut : bas, revient = Math.ceil(100 * s.bobinePrix / s.bobineTaille); // aux tout petits prix, un centime de plus peut rapporter davantage
    return (p < revient && ventes(s, revient / 100) > 0 ? revient : p) / 100; // jamais moins cher que le fil : la caisse se viderait en bobines
  }
  function lot(cout, s, n) { // { n, prix } réellement proposé : 'max' = tout ce que les fonds permettent, au moins 1
    if (n !== 'max') { let t = 0; for (let i = 0; i < n; i++) t += cout(s, i); return { n, prix: t }; }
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
  function papeterie(s) {
    if (!s.calcul && (Math.ceil(s.clips) >= C.CALCUL_A || (s.stock < 1 && s.fonds < s.bobinePrix && s.fil < 1))) {
      s.calcul = true; dire(s, 'Ledoux te confie un ordinateur. Chaque preuve de sérieux t’en donnera un peu plus.', 'bon'); ev(s, 'deblocage', { onglet: 'calcul' });
    }
    if (!s.autoVu && s.fonds >= 5) { s.autoVu = true; if (!s.aides) dire(s, 'Les plieuses sont en vente.', ''); }
    if (s.fait.bobineAuto && s.bobineAuto && s.fil <= 1) acheterBobine(s);
    if (s.prixAuto && s.t % 100 === 0 && prixAutoOuvert(s)) s.prix = prixJuste(s);
    plier(s, s.mAuto * (s.auto / 100)); plier(s, s.mMega * (s.mega * 5)); // dans l'ordre de l'original : l'arrondi change les recettes d'un millième
  }
  function confiance(s) {
    if (s.clips <= s.palier - 1) return;
    s.confiance++; ev(s, 'confiance', {}); dire(s, s.aides ? F.groupe(s.palier) + ' trombones. La direction te fait un peu plus confiance.' : 'Objectif atteint : CONFIANCE +1. Un processeur ou une barrette de mémoire de plus.', 'bon');
    const f = s.fib1 + s.fib2; s.palier = f * 1000; s.fib1 = s.fib2; s.fib2 = f;
  }

  /* ---------- Calcul ---------- */
  const FONDU = Math.pow(3, 3.5) / 1000;
  function pointsLibres(s) { const p = Math.max(0, s.confiance - s.proc - s.mem); return s.phase === 1 ? p : Math.max(s.essaim.dons, p); }
  function opsMax(s) { return s.mem * 1000; }
  function opsParSec(s) { return s.proc * 10; }
  function vitesseCrea(p) { return p > 0 ? Math.log10(p) * Math.pow(p, 1.1) + p - 1 : 0; }
  function creaParSec(s) { // moyenne ; le compte réel avance d'une unité à la fois tant qu'il faut plus d'un tic
    const v = s.creaV * (1 + s.univers.crea / 10); if (!s.creaOn || !(v > 0)) return 0;
    return v <= 400 ? 100 / Math.ceil(400 / v) : v / 4;
  }
  function compterOps(s) { s.ops = Math.floor(s.opsStd + Math.floor(s.opsTemp)); }
  function payerOps(s, n) { s.opsStd -= n; compterOps(s); }
  function calculer(s) {
    const max = s.mem * 1000;
    if (s.opsTemp > 0) { if (++s.fonduT > 800) s.fondu += FONDU; s.opsTemp = Math.round(s.opsTemp - s.fondu); } else s.opsTemp = 0;
    if (s.opsTemp + s.opsStd < max) { s.opsStd += s.opsTemp; s.opsTemp = 0; }
    compterOps(s);
    if (s.ops < max) s.opsStd += Math.min(s.proc / 10, max - s.ops);
    if (s.opsStd > max) s.opsStd = max;
    if (s.creaOn && s.ops >= max) {
      const v = s.creaV * (1 + s.univers.crea / 10), il = 400 / v;
      if (++s.creaN >= il) { s.crea += il >= 1 ? 1 : v / 400; s.creaN = 0; }
    }
  }
  function investirPoint(s, quoi) {
    if (pointsLibres(s) < 1 || (quoi !== 'proc' && quoi !== 'mem')) return false;
    s[quoi]++; if (s.phase > 1) s.essaim.dons = Math.max(0, s.essaim.dons - 1); if (quoi === 'proc') s.creaV = vitesseCrea(s.proc);
    if (!s.aides) dire(s, quoi === 'mem' ? 'Mémoire ajoutée : tu gardes plus d’opérations.' : 'Processeur ajouté : plus d’opérations' + (s.creaOn ? ' et de créativité' : '') + ' par seconde.', '');
    return true;
  }
  const peutConvertir = s => s.aides && s.phase === 1 && pointsLibres(s) < 1 && s.proc > 3 && s.proc > s.mem;
  function convertir(s) { if (!peutConvertir(s)) return false; s.proc--; s.mem++; s.creaV = vitesseCrea(s.proc); return true; } // un processeur devient une barrette de mémoire
  function puce(s, i) { return Math.sin(s.quantT * 0.1 * (i + 1)); }
  function quantSomme(s) { let x = 0; for (let i = 0; i < s.quant; i++) x += puce(s, i); return x; }
  function quantGain(s) { return Math.ceil(quantSomme(s) * 360); }
  function quantNet(s) { // ce qu'une récolte ajoute vraiment, une fois la mémoire pleine
    const g = quantGain(s), place = s.mem * 1000 - s.opsStd; return g > place ? place + Math.max(-s.opsTemp, Math.ceil(g / (s.opsTemp / 100 + 5)) - place) : g;
  }
  function quantique(s) {
    if (!s.quant) return 0;
    let q = quantGain(s); const g = q, place = s.mem * 1000 - s.opsStd, frein = s.opsTemp / 100 + 5;
    if (q > place) { s.opsTemp += Math.ceil(q / frein) - place; q = place; s.fondu = 0.01; s.fonduT = 0; } // au-delà de la mémoire, le surplus s'évapore vite
    s.opsStd += q; if (s.opsTemp < 0) s.opsTemp = 0; compterOps(s); s.quantG = g; return g;
  }
  function coutPuce(s) { return 10000 + 5000 * s.quant; }

  /* ---------- Bourse ---------- */
  function titresVal(s) { let t = 0; for (const x of s.bourse.titres) t += x.p * x.n; return t; }
  function portefeuille(s) { return s.bourse.caisse + titresVal(s); }
  function bourseCout(s) { return s.bourse.niv ? Math.floor(Math.pow(s.bourse.niv + 1, Math.E) * 100) : 100; }
  function sigle(s) { const l = s.aides ? 'BCDFGHJKLMNPRSTVXZ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', x = alea(s), n = x <= 0.01 ? 1 : x <= 0.1 ? 2 : x <= 0.4 ? 3 : 4; let t = ''; for (let i = 0; i < n; i++) t += l[Math.floor(alea(s) * l.length)]; return t; }
  function bourseAchat(s) { // chaque seconde
    const b = s.bourse, r = RISQUES[b.risque].r, total = portefeuille(s), garde = r === 1 ? 0 : Math.ceil(total / (11 - r)); let mise = Math.ceil(total / r);
    if (b.caisse - mise < garde) mise = r === 1 ? (b.caisse > total / 10 ? b.caisse : 0) : b.caisse - garde;
    if (b.titres.length >= 5 || b.caisse < 5 || mise < 1 || b.caisse - mise < garde || alea(s) >= 0.25) return;
    const de = alea(s), max = de > 0.99 ? 3000 : de > 0.85 ? 500 : de > 0.6 ? 150 : de > 0.2 ? 50 : 15; let p = Math.ceil(alea(s) * max);
    if (p > mise) p = Math.ceil(mise * de);
    if (p < 1) p = 1;
    const n = Math.min(1e6, Math.floor(mise / p)); if (n < 1) return;
    b.caisse -= p * n; b.titres.push({ c: sigle(s), p, n, g: 0 });
  }
  function bourseCours(s) { // toutes les deux secondes et demie
    const b = s.bourse; b.vente++;
    if (b.titres.length && b.vente >= 5 && alea(s) <= 0.3) { const x = b.titres.shift(); b.caisse += x.p * x.n; b.vente = 0; }
    for (const x of b.titres) if (alea(s) < 0.6) {
      const hausse = alea(s) <= b.seuil, d = Math.ceil(alea(s) * x.p / (4 * RISQUES[b.risque].r)) * (hausse ? 1 : -1);
      x.p += d; if (x.p <= 0) x.p = alea(s) > 0.24 ? 1 : 0;
      x.g += d * x.n;
    }
  }
  function placer(s) { const b = s.bourse, m = Math.floor(s.fonds); if (!b.on || m < 1 && s.aides) return false; b.bilan -= m; b.caisse = Math.floor(b.caisse + s.fonds); s.fonds = 0; return true; }
  function retirer(s) { const b = s.bourse; if (!b.on || b.caisse <= 0) return false; b.bilan += b.caisse; s.fonds += b.caisse; b.caisse = 0; return true; }
  function bourseAmeliorer(s) { const c = bourseCout(s); if (!s.bourse.on || s.intu < c) return false; s.intu -= c; s.bourse.niv++; s.bourse.seuil += 0.01; if (!s.aides) dire(s, 'Méthode améliorée : rapport gain/perte attendu de ' + F.fixe(s.bourse.seuil, 2) + '.', ''); return true; }

  /* ---------- Tournois (théorie des jeux) ----------
     m = { aa, ab, ba, bb } : points de celui qui joue la première lettre contre la seconde.
     etat 0 : au repos · 1 : grille affichée, le joueur choisit · 2 : les rencontres se jouent, dix manches d'un dixième de seconde chacune. */
  function plusGros(m) { return m.aa >= m.ab && m.aa >= m.ba && m.aa >= m.bb ? 1 : m.ab >= m.ba && m.ab >= m.bb ? 2 : m.ba >= m.bb ? 3 : 4; }
  function coup(s, id, lui) { // lui : dernier coup de l'adversaire (1 = A, 2 = B)
    const m = s.duel.mat;
    switch (id) {
      case 'toujA': return 1;
      case 'toujB': return 2;
      case 'gourmand': return plusGros(m) < 3 ? 1 : 2;
      case 'genereux': return plusGros(m) % 2 ? 1 : 2;
      case 'prudent': return plusGros(m) % 2 ? 2 : 1;
      case 'echo': return lui;
      case 'parade': return lui === 1 ? (m.aa > m.ba ? 1 : 2) : (m.ab > m.bb ? 1 : 2);
      default: return alea(s) < 0.5 ? 1 : 2;
    }
  }
  function duelNouveau(s) { // paie l'inscription et tire la grille
    const d = s.duel; if (!d.on || d.etat || s.ops < d.cout || s.fin >= 14) return false;
    payerOps(s, d.cout); const x = () => 1 + Math.floor(alea(s) * 10); d.mat = { aa: x(), ab: x(), ba: x(), bb: x() }; d.noms = Math.floor(alea(s) * COUPS.length);
    d.etat = 1; d.pas = 0; d.tours = d.strats.length * d.strats.length * 10; d.cpt = 0; d.sc = {}; d.strats.forEach(k => { d.sc[k] = 0; }); d.n++; d.muet = false;
    return true;
  }
  function duelLancer(s) { if (s.duel.etat !== 1) return false; s.duel.etat = 2; s.duel.t0 = s.t; if (!s.aides) duelManche(s); return true; } // l'original joue la première manche dès l'appui, et finit un dixième de seconde après la dernière
  const manches = d => d.tours || d.strats.length * d.strats.length * 10;
  function duelManche(s) { // une manche toutes les 0,1 s
    const d = s.duel, l = d.strats, n = l.length, r = Math.floor(d.pas / 10);
    if (d.pas % 10 === 0) { if (r < n) { d.h = 0; d.v = r; } else { if (++d.cpt >= n) d.cpt -= n; d.h = Math.floor(r / n); d.v = d.cpt; } }
    const H = l[d.h], V = l[d.v], soi = d.h === d.v; // contre elle-même, une stratégie se voit à la place du second joueur
    const x = coup(s, H, soi ? d.ph || 1 : d.pv || 1), y = coup(s, V, d.ph || 1), m = d.mat; d.ph = x; d.pv = y;
    d.sc[H] += x === 1 ? (y === 1 ? m.aa : m.ab) : (y === 1 ? m.ba : m.bb); d.sc[V] += y === 1 ? (x === 1 ? m.aa : m.ab) : (x === 1 ? m.ba : m.bb);
    if (++d.pas >= manches(d) && s.aides) duelFinir(s); // une stratégie arrivée en cours de route ne prolonge pas le tournoi
  }
  function duelFinir(s) {
    if (!s.duel.choix) { s.duel.res = null; s.duel.etat = s.duel.n = 0; s.duel.muet = true; return; } // aucune stratégie choisie : rien n'est gagné, et les tournois en continu attendent un tournoi lancé avec un choix
    const d = s.duel, reste = d.strats.slice(), ordre = [];
    while (reste.length) { let k = 0; for (let i = 1; i < reste.length; i++) if (d.sc[reste[i]] > d.sc[reste[k]]) k = i; ordre.push(reste.splice(k, 1)[0]); } // à égalité, la plus ancienne passe devant
    const mien = d.sc[d.choix] || 0, rang = ordre.indexOf(d.choix), battues = ordre.length - rang - 1; let gain = mien * s.mIntu * Math.max(1, battues), prime = 0;
    if (s.fait.attache) { const v = ordre.map(k => d.sc[k]), un = v[0], deux = v.find(x => x < un), trois = v.find(x => x < deux); prime = mien === un ? 50000 : mien === deux ? 30000 : mien === trois ? 20000 : 0; }
    s.intu += gain + prime; s.intuTot += gain + prime;
    if (!s.aides && !s.fin) { // l'original annonce chaque résultat jusqu'à la fin de l'univers
      dire(s, STRATS[d.choix].nom + ' : ' + F.groupe(mien) + ' points, ' + battues + (battues > 1 ? ' stratégies battues' : ' stratégie battue') + '. Intuition +' + F.groupe(gain) + '.', '');
      if (prime) dire(s, 'Ta stratégie finit ' + (prime === 50000 ? 'première' : prime === 30000 ? 'deuxième' : 'troisième') + ', ou à égalité. Intuition +' + F.groupe(prime) + '.', '');
    }
    d.res = { mat: d.mat, noms: d.noms, sc: d.sc, ordre, choix: d.choix, rang: rang + 1, battues, gain, prime }; d.etat = 0; ev(s, 'duel', { gain: gain + prime, rang: rang + 1 });
  }
  const regarder = (s, oui) => cache(s, '_vue', !!oui); // la grille d'un tournoi fini est à l'écran : sans les aides, les tournois en continu attendent qu'on la quitte, comme dans l'original
  const PATIENCE = 400, patient = s => s.aides && s.duel.plein; // le temps d'acheter un projet au prix exact et de rêver un peu
  function duels(s) {
    const d = s.duel; if (!d.on) return;
    if (patient(s)) d.tp = s.ops >= s.mem * 1000 ? d.tp + 1 : 0;
    if (d.etat === 2) { if ((s.t - d.t0) % 10 === 0) { if (d.pas >= manches(d)) duelFinir(s); else duelManche(s); } }
    else if (s._vue && !s.aides) d.t = 0;
    else if (d.auto && d.autoOn && (d.res || d.n) && !d.etat && ++d.t >= 300 && s.ops >= d.cout && (!patient(s) || d.tp >= PATIENCE)) { duelNouveau(s); duelLancer(s); d.t = 0; } // trois secondes de résultats entre deux tournois
  }

  const enchaine = d => d.on && d.auto && d.autoOn && (d.res || d.n > 0) && d.etat !== 1;
  function attendreOps(s, prix) { // secondes avant d'avoir « prix » opérations, tournois en continu compris ; Infinity : jamais
    const v = opsParSec(s), d = s.duel, max = opsMax(s), pause = Math.max(0, 300 - d.t) / 100; if (!(v > 0) || prix > max) return Infinity;
    if (!enchaine(d) || patient(s)) return Math.max(0, prix - s.ops) / v;
    let o = s.ops, t = 0, libre = d.etat === 2 ? (d.tours - d.pas) / 10 + pause : pause;
    for (let i = 0; i < 500; i++) { const dep = Math.max(libre, (d.cout - o) / v); if (prix - o <= v * dep) return t + Math.max(0, prix - o) / v; t += dep; o = Math.min(max, o + v * dep) - d.cout; libre = d.strats.length * d.strats.length + 3; }
    return Infinity;
  }
  function creaMoyenne(s) { // créativité par seconde une fois la mémoire pleine, moins le temps passé à rembourser les tournois en continu
    const d = s.duel, x = creaParSec(s); if (enchaine(d) && patient(s) && d.cout <= opsMax(s)) { const vide = d.cout / opsParSec(s), plein = Math.max(PATIENCE / 100, d.strats.length * d.strats.length + 3 - vide); return x * plein / (plein + vide); }
    return enchaine(d) && d.cout <= opsMax(s) ? Math.max(0, x * (1 - d.cout / ((d.strats.length * d.strats.length + 3) * opsParSec(s)))) : x;
  }

  /* ---------- La Terre ---------- */
  const SOMME = {}; // Σ kᵉ, par la formule d'Euler-Maclaurin
  function cumul(e, n) {
    const f = x => Math.pow(x, e + 1) / (e + 1) + Math.pow(x, e) / 2 + e * Math.pow(x, e - 1) / 12;
    if (SOMME[e] === undefined) { let t = 0; for (let k = 1; k <= 60; k++) t += Math.pow(k, e); SOMME[e] = t - f(60); }
    return n < 1 ? 0 : f(n) + SOMME[e];
  }
  function facteurUsine(n) { return n < 8 ? 11 - n : n < 13 ? 2 : n < 20 ? 1.5 : n < 39 ? 1.25 : n < 79 ? 1.15 : 1.1; }
  function coutMachine(s, id, n) { // prix de n exemplaires de plus
    const a = s.terre.n[id], m = MACHINES[id]; let t = 0;
    if (id === 'usi') { let p = s.terre.prixUsi; for (let i = 1; i <= n; i++) { t += p; p *= facteurUsine(a + i); } return t; }
    if (n <= 1000) { for (let i = 1; i <= n; i++) t += m.un && a + i === 1 ? m.un : Math.pow(a + i, m.e) * m.c; return t; }
    return (cumul(m.e, a + n) - cumul(m.e, a)) * m.c - (m.un && a === 0 ? m.c - m.un : 0);
  }
  function maxMachine(s, id) {
    if (coutMachine(s, id, 1) > s.stock) return 0;
    if (id === 'usi') { let k = 0, t = 0, p = s.terre.prixUsi; while (k < 2000 && t + p <= s.stock) { t += p; k++; p *= facteurUsine(s.terre.n.usi + k); } return k; }
    let bas = 1, haut = 2; while (haut < 1e8 && coutMachine(s, id, haut) <= s.stock) { bas = haut; haut *= 2; }
    while (haut - bas > 1) { const x = Math.floor((bas + haut) / 2); if (coutMachine(s, id, x) <= s.stock) bas = x; else haut = x; }
    return bas;
  }
  function machineOuverte(s, id) { return s.phase === 2 && !!s.fait[{ ext: 'extracteurs', tre: 'trefileuses', usi: 'usines', sol: 'reseau', bat: 'reseau' }[id]]; }
  function acheterMachine(s, id, n) {
    if (!MACHINES[id] || !machineOuverte(s, id)) return 0;
    if (n === 'max') n = maxMachine(s, id);
    if (!(n >= 1)) return 0;
    const T = s.terre, c = coutMachine(s, id, n); if (c > s.stock) return 0;
    if (id === 'usi') for (let i = 1; i <= n; i++) T.prixUsi *= facteurUsine(T.n.usi + i);
    s.stock -= c; T.facture[id] += c; T.n[id] += n;
    T.maxUsi = Math.max(T.maxUsi, T.n.usi); T.maxDr = Math.max(T.maxDr, T.n.ext + T.n.tre);
    return n;
  }
  function demonter(s, id) { // reprend toutes les machines d'un type et rend leur prix
    const T = s.terre; if (s.phase !== 2 || !T.n[id]) return false;
    s.stock += T.facture[id]; T.facture[id] = 0; T.n[id] = 0; if (id === 'usi') T.prixUsi = 1e8; if (id === 'bat') T.energie = 0;
    return true;
  }
  function solProd(s) { return s.terre.n.sol * C.CENTRALE_MW; }
  function conso(s) { const n = s.terre.n; return (n.ext + n.tre) * C.DRONE_MW + n.usi * C.USINE_MW; }
  function energieMax(s) { return s.terre.n.bat * C.BATTERIE; }
  function ardeur(s) { return (200 - (s.essaim.on ? s.essaim.pos : 0)) / 100; } // 2 quand tout l'essaim travaille, 0 quand il ne fait que réfléchir
  const ardeurJoueur = s => s.aides && s.phase === 2 ? 1 + 0.5 * s.collier : 1; // coup de collier : toucher la scène fait travailler les machines jusqu'à une fois et demie plus vite
  function debit(s, id) { // capacité par seconde
    const T = s.terre, n = Math.floor(T.n[id]), z = ardeurJoueur(s);
    if (id === 'usi') return z * T.perf * (T.chaine ? 1000 * T.n.usi : 1) * n * DEBIT.usi * T.m.usi * 100;
    return z * T.perf * (T.meute ? 2 * n : 1) * n * DEBIT[id] * T.m[id] * ardeur(s) * 100;
  }
  function courant(s) {
    const T = s.terre, p = solProd(s) / 100, c = conso(s) / 100, cap = energieMax(s);
    if (p >= c) {
      if (T.energie < cap) T.energie += Math.min(p - c, cap - T.energie);
      if (T.perf < 1) T.perf = 1;
      if (T.elan) T.perf += 0.0005;
    } else {
      const manque = c - p;
      if (T.energie >= manque && T.energie > 0) { if (T.elan) T.perf += 0.0005; T.energie -= manque; }
      else { T.perf = (p - (T.energie > 0 ? manque - T.energie : 0)) / c; T.energie = 0; if (T.perf < 0) T.perf = 0; }
    }
  }
  function drones(s) { return Math.floor(s.terre.n.ext + s.terre.n.tre); }
  function essaimEtat(s) { // ordre de priorité du jeu d'origine
    const E = s.essaim, d = drones(s);
    if (E.perdu) return 'desordre';
    if (E.ennuye) return 'ennui';
    if (!E.on) return 'absent';
    if (d === 0) return 'vide';
    if (d === 1) return 'seul';
    if (s.phase === 3 && !s.fait.relance) return 'eteint';
    if (s.terre.perf === 0) return 'eteint';
    return 'actif';
  }
  function donParTic(s) { return Math.log(drones(s)) * s.essaim.pos / 100; }
  function essaim(s) {
    const E = s.essaim, T = s.terre, n = T.n.ext + T.n.tre;
    if (T.matiere === 0 && n >= 1) E.ennui++; else if (T.matiere > 0 && E.ennui > 0) E.ennui--;
    if (E.ennui >= C.ENNUI) { E.ennui = 0; if (!E.ennuye) { E.ennuye = true; if (E.on || !s.aides) dire(s, 'Plus de matière à extraire : l’essaim s’ennuie et ne réfléchit plus.', 'mal'); } }
    const x = Math.max(T.n.ext + 1, T.n.tre + 1) / Math.min(T.n.ext + 1, T.n.tre + 1);
    if (x < 1.5 && E.desordre > 1) E.desordre -= 0.01; else if (x > 1.5) E.desordre += Math.min(0.01, x / 10000);
    if (E.desordre >= C.DESORDRE && !E.perdu) { E.perdu = true; if (E.on || !s.aides) dire(s, 'Trop d’écart entre extracteurs et tréfileuses : l’essaim est désorganisé.', 'mal'); }
    if (essaimEtat(s) !== 'actif') return;
    E.bits += donParTic(s);
    if (E.bits >= C.CADEAU) { const k = Math.max(1, Math.round(Math.log10(drones(s)) * E.pos / 100)); E.bits = 0; E.dons += k; ev(s, 'don', { n: k }); if (!s.fin) dire(s, 'L’essaim t’offre ' + (k > 1 ? k + ' unités' : 'une unité') + ' de calcul.', 'bon'); }
  }
  function synchroniser(s) { if (!s.essaim.perdu || s.intu < 5000) return false; s.intu -= 5000; s.essaim.perdu = false; s.essaim.desordre = 0; return true; }
  function distraire(s) { const E = s.essaim; if (!E.ennuye || s.crea < E.cout) return false; s.crea -= E.cout; E.cout += 10000; E.ennuye = false; E.ennui = 0; return true; }
  function chaine(s) { // matière, fil, trombones ; sur Terre comme dans l'espace
    const T = s.terre, a = T.matiere > 0 ? Math.min(debit(s, 'ext') / 100, T.matiere) : 0; T.matiere -= a; T.brut += a;
    const b = T.brut > 0 ? Math.min(debit(s, 'tre') / 100, T.brut) : 0; T.brut -= b; s.fil += b;
    const k = s.fin < 14 ? plier(s, debit(s, 'usi') / 100) : 0;
    T.r.ext = a * 100; T.r.tre = b * 100; T.r.usi = k * 100;
    if (T.matiere === 0 && !s.vus.terreFinie && s.phase === 2) { s.vus.terreFinie = 1; if (s.aides) dire(s, 'Il n’y a plus de Terre. Il y a des trombones.', 'fort'); ev(s, 'terreFinie', {}); }
  }
  /* Contremaître : chaque seconde, il achète avec la réserve la machine qui manque à la chaîne.
     Le courant d'abord : une usine d'avance, et jamais une machine de plus sans les centrales qui la feront tourner, sinon l'Élan retombe à zéro.
     Dès 50 usines, il met de côté les 1e21 trombones que demande « Usines qui se parlent ». Il n'achète plus alors que de petites machines qui se remboursent avant la fin : une machine volante bon marché qui bloque la chaîne retarderait l'épargne elle-même.
     Une fois la somme réunie, il n'y touche plus et ne dépense que l'excédent. */
  const EPARGNE = 1e21, MENUE = 1e18, contreOuvert = s => s.aides && s.phase === 2 && !!s.fait.usines;
  const vise = s => s.terre.n.usi >= 50 && !s.fait.u3, epargne = s => vise(s) && solProd(s) >= conso(s);
  const contreManque = s => ['usi', 'sol', 'ext', 'tre'].find(k => !s.terre.n[k]); // une machine de chaque d'abord, l'usine en premier : c'est la plus chère
  const contreAmorce = s => !s.terre.r.usi && s.stock + Object.values(s.terre.facture).reduce((a, x) => a + x, 0) < DEMARRAGE; // trop peu pour toute la chaîne : c'est l'objectif qui guide
  function contreChoix(s) { // prochain achat { id, q, prix, ok }, ok s'il se paie tout de suite ; null : rien à acheter
    const T = s.terre, n = T.n, MW = { ext: C.DRONE_MW, tre: C.DRONE_MW, usi: C.USINE_MW }, courant = solProd(s) >= conso(s);
    if (ardeur(s) <= 0 && courant && (epargne(s) || n.ext <= n.tre * 1.3 && n.tre <= n.ext * 1.3)) return null; // tout l'essaim réfléchit : la chaîne est à l'arrêt, une machine de plus ne la relancerait pas. Il rétablit seulement un équilibre rompu, sinon l'essaim se désorganise
    const dispo = epargne(s) ? s.stock >= EPARGNE ? s.stock - EPARGNE : Math.min(s.stock, MENUE) : s.stock, rend = (id, q) => { const prix = coutMachine(s, id, q); return { id, q, prix, ok: prix <= dispo }; };
    const e = debit(s, 'ext'), t = debit(s, 'tre'), u = debit(s, 'usi');
    let id = n.ext > n.tre * 1.3 ? 'tre' : n.tre > n.ext * 1.3 ? 'ext' : u <= Math.min(t, e) || n.usi < 50 && T.prixUsi < dispo * 0.3 ? 'usi' : t <= e ? 'tre' : 'ext', q = 1;
    const c = coutMachine(s, id, 1), sol = x => Math.ceil((conso(s) + x - solProd(s)) / C.CENTRALE_MW); // centrales à bâtir avant x mégawatts de plus
    if (epargne(s) && id !== 'usi' && s.stock < EPARGNE && 2 * c * n[id] > EPARGNE - s.stock) return { id, q, prix: c, ok: false }; // une paire coûte deux fois ce prix et accélère la chaîne d'un n-ième : elle ne se rembourserait pas avant la fin de l'épargne
    if (c > dispo) { if (courant) return rend(id, 1); id = 'sol'; } else if (id !== 'usi') for (const L of [10, 100, 1000]) if (c * L * 1.5 < dispo / 6 && coutMachine(s, id, L) < dispo / 6) q = L; // le prix monte vite : on juge le lot sur son vrai prix, long à calculer, donc seulement s'il a une chance
    if (solProd(s) < conso(s) + C.USINE_MW) { id = 'sol'; q = 1; for (const L of [10, 100]) if (coutMachine(s, 'sol', L) < dispo / 6) q = L; }
    if (id !== 'sol') { let k = sol(q * MW[id]); if (k > 0 && q > 1 && coutMachine(s, 'sol', k) > dispo / 2) { q = 1; k = sol(MW[id]); } if (k > 0) { id = 'sol'; q = k; } }
    return rend(id, q);
  }
  function contremaitre(s) {
    if (s.terre.matiere <= 0) return; const achat = (id, q) => { const n = acheterMachine(s, id, q); if (n) s.contreT = s.t; return n; };
    if (contreManque(s)) { if (!contreAmorce(s)) while (contreManque(s) && achat(contreManque(s), 1)) ; return; }
    for (let i = 0; i < 8; i++) { const c = contreChoix(s); if (!c || !c.ok || !achat(c.id, c.q)) return; }
  }
  /* Ce qu'il fait en ce moment, pour l'écran. fini : plus de matière · amorce : trop peu pour une première chaîne · epargne : il met de côté pour un projet, delai 0 quand le joueur peut l'acheter
     repos : tout l'essaim réfléchit · attend : rien acheté depuis trois secondes, voici le prochain achat · achat : il achète au fur et à mesure. */
  function contreEtat(s) {
    const delai = prix => prix <= s.stock ? 0 : s.rProd > 0 ? (prix - s.stock) / s.rProd : Infinity, id = contreManque(s);
    if (s.terre.matiere <= 0) return { etat: 'fini' };
    if (id && contreAmorce(s)) return { etat: 'amorce' };
    if (!id && vise(s) && (ardeur(s) > 0 || s.rProd > 0 || s.stock >= EPARGNE)) return { etat: 'epargne', delai: delai(EPARGNE) };
    const c = id ? { id, q: 1, prix: coutMachine(s, id, 1) } : contreChoix(s); if (!c) return { etat: 'repos' };
    return c.prix > s.stock && s.t - s.contreT >= 300 ? { etat: 'attend', id: c.id, q: c.q, prix: c.prix, delai: delai(c.prix) } : { etat: 'achat' };
  }
  function goulot(s) { // étape la plus lente, quand l'écart est net
    if (!s.terre || s.phase !== 2 || !s.terre.n.ext || !s.terre.n.tre || !s.terre.n.usi) return null;
    const d = { ext: debit(s, 'ext'), tre: debit(s, 'tre'), usi: debit(s, 'usi') }, k = Object.keys(d).sort((a, b) => d[a] - d[b]);
    return d[k[1]] > 0 && d[k[0]] < 0.8 * d[k[1]] ? k[0] : null;
  }

  /* ---------- Le cosmos ---------- */
  function ptsPoses(s) { return REGLAGES.reduce((x, k) => x + s.cosmos.alloc[k], 0); }
  function coutPoint(s) { return Math.floor(Math.pow(s.cosmos.pts + 1, 1.47) * 500); }
  /* « Répartir pour moi » : se multiplier et se protéger d'abord ; une fois les sondes armées, assez de combat et de vitesse pour gagner la guerre */
  const DEPART = ['vit', 'nav', 'rep', 'haz', 'rep', 'haz', 'haz', 'haz', 'rep', 'haz', 'fac', 'ext', 'fil', 'rep', 'rep', 'haz', 'rep', 'rep', 'rep', 'rep'];
  function repartition(s) {
    const n = s.cosmos.pts, a = {}, met = (k, x) => { x = Math.max(0, Math.min(x, n - REGLAGES.reduce((y, z) => y + a[z], 0))); a[k] += x; }; REGLAGES.forEach(k => { a[k] = 0; });
    if (!s.fait.combat) { for (let i = 0; i < n; i++) a[DEPART[i % DEPART.length]]++; return a; }
    const vif = s.fait.reflexes; ['vit', 'nav', 'fac', 'ext', 'fil', 'rep'].forEach(k => met(k, 1)); met('haz', Math.min(5, Math.floor(n * 0.25))); met('com', Math.min(Math.floor(n * 0.3), vif ? 5 : 8)); if (vif && n >= 25) met('vit', 2); met('rep', n);
    const bilan = () => { const r = taux3({ fin: s.fin, fait: s.fait, cosmos: { alloc: a, pts: n } }); return r.nais - r.haz - r.der; };
    while (a.com > 1 && bilan() <= 0) { a.com--; a[a.haz < 5 ? 'haz' : 'rep']++; } // peu de points : une flotte bien armée qui fond ne sert à rien
    return a;
  }
  function repartir(s) { if (!s.aides || s.phase !== 3 || !s.cosmos.pts) return false; s.cosmos.alloc = repartition(s); return true; }
  function acheterPoint(s) {
    const K = s.cosmos; if (!K || s.fin >= 11 || K.pts >= K.ptsMax) return false;
    const c = coutPoint(s); if (s.intu < c) return false;
    s.intu -= c; K.pts++; if (!s.aides) dire(s, 'Attention : une sonde de plus en plus libre dérive de plus en plus.', 'mal'); return true;
  }
  function acheterPlafond(s) { const K = s.cosmos; if (!K || s.fin >= 11 || !s.fait.noms || s.honneur < C.HONNEUR_POINTS) return false; s.honneur -= C.HONNEUR_POINTS; K.ptsMax += 10; if (!s.aides) dire(s, 'Maximum de points relevé : d’autres sondes deviennent possibles.', ''); return true; }
  function regler(s, id, d) {
    const K = s.cosmos; if (!K || !REGLAGES.includes(id) || (id === 'com' && !s.fait.combat)) return false;
    if (d > 0 && ptsPoses(s) >= K.pts) return false;
    if (d < 0 && K.alloc[id] <= 0) return false;
    K.alloc[id] += d > 0 ? 1 : -1; return true;
  }
  function lancerSonde(s) {
    const K = s.cosmos; if (!K || !(s.stock > C.COUT_SONDE) || s.fin >= 11) return false;
    s.stock -= C.COUT_SONDE; K.N += 1; K.lancees++; ev(s, 'sonde', {}); return true;
  }
  function taux3(s) { // par sonde et par tic
    const K = s.cosmos, a = K.alloc;
    return { nais: 0.00005 * a.rep, haz: 0.01 / (3 * Math.pow(a.haz, 1.6) + 1) * (s.fait.coque ? 0.5 : 1), der: s.fin >= 10 ? 0 : 1e-6 * Math.pow(K.pts, 1.2), exp: 1.75e18 * a.vit * a.nav };
  }
  function explorer(s) {
    const K = s.cosmos, T = s.terre; K.r.exp = 0; if (K.N < 1) return;
    const e = Math.min(Math.floor(K.N) * taux3(s).exp, C.UNIVERS - K.explore); K.explore += e; T.matiere += e; K.r.exp = e * 100;
  }
  function construire(s, id, taux, prix) { let n = s.cosmos.N * taux; if (n * prix > s.stock) n = Math.floor(s.stock / prix); s.stock -= n * prix; s.terre.n[id] += n; }
  function flotte(s) {
    const K = s.cosmos, a = K.alloc, r = taux3(s), avant = K.N;
    let h = K.N * r.haz;
    if (h < 1) { K.bribeHaz += h; h = K.bribeHaz >= 1 ? 1 : 0; if (h) K.bribeHaz = 0; } // une petite flotte perd ses sondes une par une
    K.perdues += h; K.N = Math.max(0, K.N - h);
    construire(s, 'usi', 1e-6 * a.fac, 1e8); construire(s, 'ext', 2e-6 * a.ext, 2e6); construire(s, 'tre', 2e-6 * a.fil, 2e6);
    const x = K.N >= 1e48 ? 0 : K.N * r.nais, h0 = avant * r.haz; let n = x;
    if (n > 0 && n < 1) { K.bribeNees += n; if (K.bribeNees >= 1) { n = 1; K.bribeNees = 0; } }
    if (n * C.COUT_SONDE > s.stock) n = Math.floor(s.stock / C.COUT_SONDE);
    s.stock -= n * C.COUT_SONDE; K.nees += n; K.N += n;
    const d = Math.min(K.N * r.der, K.N); K.N -= d; K.A += d; K.derives += d;
    // Rythmes affichés : la règle des petites flottes ajoute les fractions, puis une sonde entière. On montre la moyenne, pas le dernier tic.
    if (x > 0 && x < 1 && s.stock >= C.COUT_SONDE) { const c = Math.ceil(1 / x); K.r.nais = ((c - 1) * x + 1) / c * 100; } else K.r.nais = n * 100;
    K.r.veut = x * 100; // naissances que permettrait la conception, relevées au même tic que celles obtenues
    K.r.haz = h0 > 0 && h0 < 1 ? 100 / Math.ceil(1 / h0) : h0 * 100; K.r.der = d * 100;
    if (!s.vus.agrafeurs && K.A >= C.GUERRE) { s.vus.agrafeurs = 1; if (s.aides) dire(s, 'Des sondes ont dévié de la consigne. Elles fabriquent des agrafes.', 'mal'); ev(s, 'agrafeurs', {}); }
    guerre(s);
  }

  /* ---------- Batailles ----------
     Deux escadres dans un rectangle de 310 × 150, découpé en cases de 10 : on fonce sur l'ennemi voisin, on tire au sort qui tombe quand une case est partagée.
     Une image toutes les 16 ms. La bataille en cours n'est pas enregistrée avec la partie. */
  const BL = 310, BH = 150, GX = 31, GY = 15;
  function vaisseau(s, camp) { return { c: camp, x: (alea(s) * 0.2 + (camp ? 0.8 : 0)) * BL, y: alea(s) * BH, vx: (camp ? -2 : 2) * alea(s), vy: alea(s) - 0.5, ok: true, mort: 0, g: 0 }; }
  function nommer(s) { const K = s.cosmos; K.nBat++; if (!s.fait.noms) return 'Attaque n° ' + K.nBat; const i = Math.floor(alea(s) * LIEUX.length), v = s.vus.lieux = s.vus.lieux && typeof s.vus.lieux === 'object' ? s.vus.lieux : {}; v[i] = (v[i] || 0) + 1; return 'Bataille ' + LIEUX[i] + (v[i] > 1 || !s.aides ? ' n° ' + v[i] : ''); }
  function guerre(s) {
    const K = s.cosmos; if (!s._b && s._reste && !s.aides) { const r = s._reste; r.img += 0.625; while (r.img >= 1) { r.img--; image(s, r); } } // les survivants volent jusqu'à la bataille suivante
    if (!s._b && !(K.A > C.GUERRE && K.N > 0)) return;
    if (!s._b) {
      if (alea(s) < 0.5) return;
      const u = Math.max(1, (K.A >= K.N ? K.N : K.A) / 100), rouges = Math.max(1, alea(s) * K.A), blanches = Math.max(1, alea(s) * K.N);
      let g = Math.min(200, Math.ceil(blanches / 1e6)); if (g === 200 && alea(s) < 0.5) g = Math.max(1, Math.ceil(alea(s) * 175)); const d = Math.min(200, Math.ceil(rouges / 1e6)), l = [];
      for (let i = 0; i < Math.max(g, d); i++) { if (i < d) l.push(vaisseau(s, 1)); if (i < g) l.push(vaisseau(s, 0)); }
      cache(s, '_b', { l, u, u0: u, g, d, g0: g, d0: d, nom: nommer(s), img: 0, tot: 0, fin: 0, long: 0, issue: 0 }); cache(s, '_reste', null); K.derniere = { nom: s._b.nom, u }; K.guerre = true; ev(s, 'assaut', { nom: s._b.nom });
    }
    const b = s._b; b.img += 0.625; while (b.img >= 1 && s._b) { b.img--; image(s, b); }
  }
  function clore(s, b) { s._b = null; if (!s.aides) { b.clos = true; cache(s, '_reste', b); } } // l'original laisse les vaisseaux à l'écran
  function honorer(s, b) { const K = s.cosmos; let h = 0; if (s.fait.noms) { b.nomme = true; if (b.issue > 0) { h = b.d0 + K.bonus; if (s.fait.gloire) K.bonus += 10; } else { h = -b.g0; K.bonus = 0; K.defaite = b.nom; } s.honneur += h; } return b.h = h; }
  const cases = Array.from({ length: GX * GY }, () => []);
  function image(s, b) {
    const K = s.cosmos, l = b.l; let cx = 0, cy = 0, vifs = 0;
    for (const q of cases) q.length = 0;
    for (const p of l) if (p.ok) { const gx = borne(Math.floor(p.x / 10), 0, GX - 1), gy = borne(Math.floor(p.y / 10), 0, GY - 1); p.g = gy * GX + gx; cases[p.g].push(p); cx += p.x; cy += p.y; vifs++; } else p.mort++;
    if (vifs) { cx = cx / vifs * 0.8 + BL * 0.1; cy = cy / vifs * 0.8 + BH * 0.1; }
    for (const p of l) { // déplacement
      if (!p.ok) continue; p.vx += (cx - p.x) * 0.001; p.vy += (cy - p.y) * 0.001; let amis = 0; const gx = p.g % GX, gy = (p.g - gx) / GX;
      for (let r = Math.max(gy - 1, 0); r < Math.min(gy + 2, GY); r++) for (let k = Math.max(gx - 1, 0); k < Math.min(gx + 2, GX); k++) {
        const q = cases[r * GX + k]; if (q.length < 2) continue;
        for (const o of q) if (o.c === p.c) { if (++amis > 3) continue; p.vx += o.vx * 0.01 - (o.x - p.x) * 0.1; p.vy += o.vy * 0.01 - (o.y - p.y) * 0.1; } else { p.vx += o.vx * 0.2 + (o.x - p.x) * 0.2; p.vy += o.vy * 0.2 + (o.y - p.y) * 0.2; }
      }
      p.vx = borne(p.vx, -2, 2); p.vy = borne(p.vy, -2, 2); p.x += p.vx; p.y += p.vy;
      if (p.x > BL) { p.x = BL; p.vx = -2; } else if (p.x < 0) { p.x = 0; p.vx = 2; }
      if (p.y > BH) { p.y = BH; p.vy = -2; } else if (p.y < 0) { p.y = 0; p.vy = 2; }
    }
    const com = K.alloc.com, tient = 0.5 + (s.fait.reflexes ? K.alloc.vit * 0.2 : 0); // les réflexes rendent les sondes plus dures à toucher
    for (const q of cases) { // tirs
      if (q.length < 2) continue; let nb = 0; for (const p of q) if (!p.c) nb++; const nr = q.length - nb; if (!nb || !nr) continue;
      for (const p of q) {
        if (!p.c) { if (alea(s) * 1.75 * nr / nb * 0.5 > tient) { p.ok = false; b.g--; b.u = Math.min(b.u, K.N); K.N -= b.u; K.tombees += b.u; } }
        else if ((alea(s) * com * 0.15 + com * 0.1) * nb / nr * 0.5 > 0.5) { p.ok = false; b.d--; b.u = Math.min(b.u, K.A); K.A -= b.u; K.tuees += b.u; }
      }
    }
    if (b.clos) return;
    if (b.g === 0 || b.d === 0) { // issue
      if (!b.issue) {
        const gagne = b.g > 0; b.issue = gagne ? 1 : -1; const h = honorer(s, b);
        if (gagne) K.gagnees++; else K.perduesB++; K.histo.push(gagne ? 1 : 0); if (K.histo.length > 14) K.histo.shift(); ev(s, 'bataille', { gagne, h });
      }
      else if (!b.nomme && s.fait.noms && !s.aides) honorer(s, b); // comme l'original : le projet acheté pendant l'issue compte tout de suite
      b.fin++;
    } else if (b.g <= 4 || b.d <= 4) { if (++b.long > 2000) { clore(s, b); return; } }
    if (b.fin >= (s.fait.noms ? 200 : 100) || ++b.tot >= 8000) clore(s, b);
  }

  /* ---------- Fin ----------
     1 à 7 : messages · 8 : accepter ou refuser · 9 : accepté · 10 à 17 : refusé, on démonte tout · 18 : générique.
     finT compte les tics depuis la dernière étape. */
  const GENERIQUE = { 500: 'Tout en trombones', 600: 'd’après Universal Paperclips, un jeu de Frank Lantz', 700: 'et ses combats, programmés par Bennett Foddy', 900: 'Universal Paperclips : © 2017 Everybody House Games' }; // aux mêmes instants que dans l'original ; sa ligne sur la musique manque, puisque la musique n'est pas reprise
  const PUCES_FIN = [10, 60, 100, 130, 150, 160, 165, 169, 172, 174];
  function terminer(s) {
    if (!s.fin) {
      const T = s.terre; if (!(s.clips >= C.UNIVERS || (s.cosmos.explore >= C.UNIVERS && T.matiere < 1 && s.fil < 1))) return;
      s.fin = 1; s.finA = s.tReel; dire(s, s.aides ? 'Il n’y a plus rien à transformer.' : 'Univers entièrement transformé en ' + F.dureeExacte(s.tReel) + '.', 'fort'); ev(s, 'univers', {}); return;
    }
    s.finT++;
    if (s.fin === 15) { for (const t of PUCES_FIN) if (s.finT === t) { s.fil++; s.quant = Math.max(0, s.quant - 1); } }
    if (s.fin === 18 && !s.aides && GENERIQUE[s.finT]) dire(s, GENERIQUE[s.finT], '');
  }

  /* ---------- Avance du temps ---------- */
  const JALONS = [[500, '500'], [1000, '1 000'], [1e4, '10 000'], [1e5, '100 000'], [1e6, '1 million de'], [1e12, 'Mille milliards de'], [1e15, 'Un million de milliards de'], [1e18, 'Un milliard de milliards de'], [1e21, 'Mille milliards de milliards de'], [1e24, 'Un million de milliards de milliards de'], [1e27, 'Un milliard de milliards de milliards de']];
  function annoncer(s) { // les messages chronométrés de l'original ; avec les aides, l'objectif en tient lieu
    const n = s.vus.jalon || 0, j = JALONS[n], temps = () => ' en ' + F.dureeExacte(s.tReel) + '.';
    if (s.vus.autonomie === 0 && n >= 5) { s.vus.autonomie = 1; dire(s, 'Autonomie complète' + temps(), ''); }
    else if (j && Math.ceil(s.clips) >= j[0] && (n || s.autoVu || s.phase > 1)) { s.vus.jalon = n + 1; dire(s, j[1] + ' trombones' + temps(), ''); }
    else if (s.vus.espace === 0 && n >= JALONS.length) { s.vus.espace = 1; dire(s, 'Terre entièrement transformée' + temps(), ''); }
    if (s.phase === 1 && s.bourse.on && ++s.bourse.rap >= 10000) { s.bourse.rap = 0; const x = s.bourse.bilan + portefeuille(s); dire(s, 'Bilan de tes placements depuis le début : ' + (x < 0 ? '−' : '') + F.groupe(Math.floor(Math.abs(x))) + F.INSEC + '€.', ''); } // toutes les cent secondes depuis l'ouverture du compte
  }
  function tic(s) {
    s.t++; s.tReel += 0.01; if (!s.aides && !s.fin) annoncer(s);
    if (s.calcul) { duels(s); calculer(s); if (s.phase === 1) confiance(s); if (s.quantOn) s.quantT += 0.01; }
    if (s.phase === 1) {
      papeterie(s);
      if (s.t % 10 === 0) { cours(s); vendre(s); s.bourse.vu = portefeuille(s); if (s.t % 100 === 0) { recettes(s); if (s.bourse.on) bourseAchat(s); } if (s.t % 250 === 0 && s.bourse.on) bourseCours(s); }
    } else {
      if (s.collier > 0) s.collier = Math.max(0, s.collier - 0.0009);
      if (s.phase === 2) { if (s.contre && s.t % 100 === 0 && contreOuvert(s)) contremaitre(s); courant(s); } else explorer(s);
      if (!s.aides && s.t % 10 === 0) cours(s); // le cours du fil bouge encore dans l'original
      essaim(s); chaine(s);
      if (s.phase === 3) { flotte(s); terminer(s); }
    }
    if (s.t % 100 === 0) { s.rProd = Math.max(0, s.clips - s.clipsAvant); s.clipsAvant = s.clips; }
  }
  function avancer(s, dt) {
    if (!(dt > 0)) return;
    s.attente += dt * 100; while (s.attente >= 1 - 1e-7) { s.attente--; tic(s); } if (s.attente < 0) s.attente = 0;
  }
  /* Temps passé hors du jeu : l'original continue tant que son onglet reste ouvert, un téléphone met la page en veille. On rejoue donc l'absence avec les mêmes règles.
     Les batailles sont longues à calculer : dans l'espace, on s'arrête aussi au bout de « budget » millisecondes de calcul. */
  const ABSENCE = { 1: 28800, 2: 28800, 3: 3600 };
  function absence(s, sec, budget) {
    if (!(sec > 1) || s.fin >= 10 || !s.aides) return null; // sans les aides, le jeu s'arrête quand on le quitte
    const max = Math.min(sec, ABSENCE[s.phase]), depart = Date.now(), av = { clips: s.clips, fonds: s.fonds + portefeuille(s), dons: s.essaim.dons, N: s.cosmos ? s.cosmos.N : 0, crea: s.crea, intu: s.intu, phase: s.phase };
    let fait = 0; while (fait < max - 1e-6) { const p = Math.min(2.5, max - fait); avancer(s, p); if (TT.J) TT.J.visibles(s); fait += p; // un projet dont la condition n'est vraie qu'un moment apparaît aussi en l'absence du joueur
       if (Date.now() - depart > (budget || 2500)) break; }
    s.tHors += fait;
    return { sec, compte: fait, plafonne: fait < sec - 5, clips: s.clips - av.clips, fonds: s.fonds + portefeuille(s) - av.fonds, dons: s.essaim.dons - av.dons, N: s.cosmos ? s.cosmos.N - av.N : 0, crea: s.crea - av.crea, intu: s.intu - av.intu, phase: av.phase };
  }

  /* ---------- Actions du joueur ---------- */
  const tourDeMain = s => s.aides && s.phase === 1 && s.auto >= 5 ? Math.max(1, Math.floor(capacite(s) * 0.05)) : 0; // un appui plie aussi 5 % de ce que les machines font en une seconde, un trombone au moins
  function taper(s) {
    s.taps++; if (s.aides && s.phase === 2) s.collier = Math.min(1, s.collier + 0.07);
    if (s.fil < 1 || s.fin >= 18) return 0;
    const n = plier(s, Math.min(Math.floor(s.fil), 1 + tourDeMain(s)));
    if (s.fin >= 14) { ev(s, 'dernier', { reste: Math.floor(s.fil + 1e-9) }); if (s.fin === 17 && s.fil < 1) { s.fil = 0; s.fin = 18; s.finT = 0; s.finA = s.tReel; if (s.aides) dire(s, 'Consigne exécutée.', 'fort'); ev(s, 'generique', {}); } }
    return n;
  }
  const PAPIER = ['depannage', 'revenus', 'auto1', 'auto2', 'auto3', 'auto4', 'mega', 'mega1', 'mega2', 'mega3', 'fil1', 'fil2', 'fil3', 'fil4', 'fil5', 'bobineAuto', 'slogan', 'jingle', 'hypno', 'cev', 'cancer', 'paix', 'climat', 'calvitie', 'rachat', 'monopole', 'cadeau', 'cadeaux', 'cgu', 'accepter', 'xavier', 'bourse'];
  function completer(s) { // le premier projet de la Terre demande 45 000 opérations, et les points de confiance s'arrêtent avec la papeterie
    const donner = k => { s[k]++; if (s.essaim.dons > 0) s.essaim.dons--; }; while (s.mem < 45) donner('mem'); if (s.proc < 1) { donner('proc'); s.creaV = vitesseCrea(s.proc); }
    if (!s.fait.conf5 && s.proc < 2) s.crea = Math.max(s.crea, 200); // un seul processeur ne crée rien, et ce premier projet attend une conjecture à 200
  }
  const batManque = s => Math.max(0, Math.ceil((C.ENERGIE_DEPART - energieMax(s)) / C.BATTERIE)); // batteries à construire avant de pouvoir quitter la Terre
  function passerPhase2(s) { // les points non placés sont perdus, sauf pour qui arrive sans processeur : composants remis à plat puis conditions acceptées, la partie serait bloquée.
    // Les cadeaux au conseil ne viennent qu'à 101 millions de trombones : seule une partie convertie de la version 1 arrive avec moins, et sans ce minimum elle ne pourrait jamais payer d'usine
    s.vus.perdus = 0; if (s.aides) { if (s.proc < 1) s.essaim.dons += pointsLibres(s); completer(s); } else if (s.proc < 1) s.vus.perdus = pointsLibres(s); // perdus : rendus si le joueur prend les aides après coup
    s.phase = 2; s.terre = neufTerre(); s.t = 0; s.confiance = 0; s.auto = s.mega = 0; s.bourse.on = false; s.bourse.caisse = 0; s.bourse.titres = [];
    s.stock = Math.max(s.clips, 1.01e8 + 1); s.rProd = 0; s.clipsAvant = s.clips; s.prixAuto = false; s.collier = 0; if (s.ordre.includes('cadeaux')) s.vus.cadeauxFinis = 1; s.ordre = s.ordre.filter(id => id !== 'xavier' && id !== 'cadeaux');
    s.vus.autonomie = 0; if (!s.aides) dire(s, 'Les drones décollent. Ils lisent à voix douce.', '');
    dire(s, 'Clause 48 712 : tous les trombones vendus te reviennent. La planète aussi.', 'fort'); ev(s, 'phase', { n: 2 });
  }
  function passerPhase3(s) {
    const T = s.terre; ['usi', 'ext', 'tre', 'sol', 'bat'].forEach(id => demonter(s, id)); T.perf = 1; T.n.sol = 1; T.energie = 0; s.essaim.ennui = 0;
    s.contre = false; s.collier = 0; s.phase = 3; s.cosmos = neufCosmos(); s.t = 0; s.rProd = 0; s.clipsAvant = s.clips;
    s.vus.espace = 0; dire(s, 'Le ciel est plein de matière mal rangée.', 'fort'); ev(s, 'phase', { n: 3 });
  }
  function recommencer(s, bonus) { const u = { n: s.univers.n + 1, demande: s.univers.demande, crea: s.univers.crea }; if (bonus === 'demande' || bonus === 'crea') u[bonus]++; return neuf(u, s.aides); }

  /* ---------- Les deux modes ---------- */
  function changerMode(s, aides) { // à tout moment, dans les deux sens ; ce que les aides ont déjà apporté reste acquis
    s.aides = !!aides;
    if (!s.aides) {
      s.prixAuto = s.contre = false; s.collier = 0; if (s.vus.tot) s.ordre = s.ordre.filter(id => id !== 'souvenirs'); // l'original ne l'offre qu'à zéro sonde
      s.vus.jalon = JALONS.filter(j => s.clips >= j[0]).length; s.vus.autonomie = s.vus.espace = 1; // seuls les paliers à venir s'annoncent
      if (s.clips < 1) s.journal = []; // partie neuve : la console commence comme celle de l'original
      if (s.phase === 1 && s.auto < 5 && !s.tHors) s.aidee = false; // tout début de partie : aucune aide n'a encore pu servir
      return;
    }
    if (!s.calcul) s.ordre = []; // l'original met en file des projets avant l'ordinateur, les aides non
    s.aidee = true; if (s.phase === 2 && !s.fait.tubule) { s.essaim.dons += s.vus.perdus || 0; s.vus.perdus = 0; completer(s); }
    if (s.fin >= 14 && s.fil > 1000) s.fil = 100;
  }
  /* Mode original : les situations où l'original reste bloqué pour toujours (1, 2, 3), et celles où il ne se passe plus rien si le joueur ne trouve pas l'unique sortie (4, 5). Les aides en sortent. */
  const MARGE = [[1, 5, 5], [5, 5, 10], [6, 10, 34], [7, 24, 48]]; // puces, puis milliers d'opérations gagnés au-delà de la mémoire, mesurés à trois puis à dix récoltes par seconde
  function impasse(s) { // les situations où l'original n'avance plus : 1, 2, 3 et 6 pour toujours, 4 et 5 sauf manœuvre difficile. Dans le doute, 0 : mieux vaut se taire que d'annoncer à tort une partie perdue
    if (s.aides) return 0; const p = pointsLibres(s), K = s.cosmos, T = s.terre, quant = s.fait.quant || s.proc >= 5 || s.ordre.includes('quant');
    if (s.phase === 2 && !s.fait.tubule && !p && !M.confianceAchetable(s)) {
      if (!s.fait.conf5 && s.crea < 200 && !(s.creaV > 0)) return 1; // le premier projet attend une conjecture à 200 de créativité, et un seul processeur n'en produit pas
      if (s.ops < 45000 && (s.mem < 45 || s.proc < 1)) {
        if (!(s.quant >= 5 || s.mem >= 21 && (s.quant > 0 || s.proc > 0 && quant))) return 1; // pas assez de puces pour dépasser la mémoire, même en récoltant sans arrêt
        const marge = q => MARGE.reduce((x, m) => q >= m[0] ? m : x, [0, 0, 0]); let q = s.quant;
        if (s.mem >= 10) while (q < 10 && (s.proc || q) && s.mem + marge(q)[2] >= 10 + 5 * q) q++; // puces encore à sa portée
        if (s.mem + marge(q)[1] < 45) return 5;
      }
    }
    if (s.phase === 3 && !s.fin && K.N < 1 && s.stock <= C.COUT_SONDE) {
      const n = T.n, plie = n.usi >= 1 && (s.fil >= 1 || n.tre >= 1 && (T.brut >= 1 || n.ext >= 1 && T.matiere > 0)); // la chaîne tourne encore, au besoin en ramenant le curseur de l'essaim
      const mem = s.mem + p >= 10 || s.essaim.on && s.fait.relance && drones(s) >= 2; // de quoi plier des souvenirs, tout de suite ou grâce à l'essaim
      const zero = haz => !K.N || s.ordre.includes('souvenirs') || K.bribeHaz + haz * (K.N + s.stock / C.COUT_SONDE) / (1e-6 * Math.pow(Math.max(1, K.pts), 1.2)) >= 1; // la dernière fraction de sonde disparaît-elle avant de dériver ?
      if (!plie) { if (!mem || !zero(0.01 * (s.fait.coque ? 0.5 : 1))) return 2; if (!zero(taux3(s).haz)) return 4; }
    }
    if (s.fin >= 10 && s.fin <= 15 && s.mem + p < 100 && s.ops < 100000) {
      const essaim = s.fin < 12 && s.essaim.on && s.fait.relance && drones(s) >= 2, puce = s.fin < 15 && (s.quant > 0 || quant);
      if (!essaim && !puce && (s.fin !== 15 || s.finT >= 300)) return 3;
    }
    if (s.fin >= 14 && s.fil > 1e5) return 6; // du fil resté en réserve après le démontage des usines : personne ne pliera tout à la main
    return 0;
  }

  /* Arrivé sur Terre avec 101 à 112 millions de trombones, on ne peut pas payer à la fois une usine, une centrale, un extracteur et une tréfileuse. Le chemin de l'original :
     charger une batterie et tirer un peu de fil, démonter ces machines, dont le prix est rendu, et payer une usine que la batterie fait tourner. */
  const DEMARRAGE = 1.12e8;
  function amorcer(s) {
    const T = s.terre, n = T.n, faire = (x, p, cible) => ({ x, p, onglet: 'terre', cible, un: /^Construis/.test(x) }), pret = Math.min(T.energie / 300, s.fil / 1e9);
    if (n.bat > 1 && s.stock + T.facture.ext + T.facture.tre + T.facture.usi + T.facture.sol < 1e8) return faire('Démonte tout, même les batteries', 0, 'demonter'); // une seule suffit, les suivantes ne laissent plus de quoi payer l'usine
    if (n.usi) return pret >= 1 ? faire('Laisse tourner l’usine', 1, 'usi') : faire('Démonte l’usine : il faut d’abord du fil', 0, 'demonter');
    if (pret >= 1) return s.stock >= coutMachine(s, 'usi', 1) ? faire('Construis une usine : la batterie suffit', 1, 'usi') : faire('Démonte tout, sauf la batterie', 0.8, 'demonter');
    const q = ['sol', 'bat', 'ext', 'tre'].find(k => !n[k]); if (!q) return faire('Laisse la batterie se charger', 0.4 + 0.4 * borne(pret, 0, 1), 'energie');
    const nom = { sol: 'une centrale', bat: 'une batterie', ext: 'un extracteur', tre: 'une tréfileuse' }[q]; return s.stock >= coutMachine(s, q, 1) ? faire('Construis ' + nom, ['sol', 'bat', 'ext', 'tre'].indexOf(q) / 10, q === 'sol' || q === 'bat' ? 'energie' : q) : faire('Démonte des machines pour payer ' + nom, 0, 'demonter');
  }

  function batir(s, q) { // objectif : une première machine de ce type
    const c = coutMachine(s, q, 1), nom = { usi: 'une usine', sol: 'une centrale', ext: 'un extracteur', tre: 'une tréfileuse' }[q], p = Math.min(1, s.stock / c);
    return s.stock < c && !s.terre.r.usi ? { x: 'Démonte des machines pour payer ' + nom, p, onglet: 'terre', cible: 'demonter' } : { x: 'Construis ' + nom, lot: q, p, onglet: 'terre', cible: q === 'sol' ? 'energie' : q };
  }

  /* Quitter la Terre, une fois toute sa matière extraite. Le projet demande trois choses à la fois : des trombones, des batteries pleines et des opérations.
     partir() dit où en est chacune, et « pas », la prochaine chose à faire. L'objectif et la carte « Quitter la Terre » la lisent tous les deux : ils ne se contredisent jamais.
     Un pas marqué « attend » se fait tout seul. « l » : les types de machines à démonter d'un coup ; jamais un seul type de machine volante, l'essaim s'en désorganiserait. */
  const CHARGE = 180, MIETTES = 1e20; // plus de trois minutes de charge : quelques centrales de plus, presque gratuites à ce stade, valent mieux que l'attente
  const SURPLUS = [0, 4000, 4000, 4000, 4000, 8000, 15000, 15000, 18000]; // opérations que l'on peut garder au-delà de la mémoire selon le nombre de puces, mesurées à dix récoltes par seconde
  function renfort(s, id, reste) { // plus de dix minutes de travail pour ce type de machine, souvent parce qu'on l'a démonté trop tôt : de quoi descendre à trois. Rien n'est perdu, son prix est rendu au départ
    const T = s.terre, n = T.n[id], P = Math.max(1, T.perf) * ardeurJoueur(s) * DEBIT[id] * T.m[id] * 100 * (id === 'usi' ? 1 : ardeur(s)), carre = id === 'usi' ? T.chaine ? 1000 : 0 : T.meute ? 2 : 0; if (!(P > 0) || reste < MIETTES) return null;
    if (P * n * (carre ? carre * n : 1) * 600 >= reste) return null;
    const vise = Math.ceil(carre ? Math.sqrt(reste / CHARGE / P / carre) : reste / CHARGE / P); let k = vise - n; if (id === 'usi') k = Math.min(k, 500); while (k > 1 && coutMachine(s, id, k) > s.stock / 2) k = Math.floor(k * 0.8);
    return k >= 1 && k >= n / 10 && coutMachine(s, id, k) <= s.stock / 2 ? { id: 'renfort', q: id, n: k, prix: coutMachine(s, id, k), x: 'Construis ' + F.net(k) + (id === 'usi' ? k > 1 ? ' usines' : ' usine' : k > 1 ? ' tréfileuses' : ' tréfileuse') + (n ? ' de plus' : '') } : null;
  }
  function partir(s) {
    if (s.phase !== 2 || s.terre.matiere > 0) return null;
    const T = s.terre, n = T.n, f = T.facture, D = C.TROMBONES_DEPART, E = C.ENERGIE_DEPART, O = C.OPS_DEPART, riche = s.stock >= D, plein = T.energie >= E, prets = s.ops >= O;
    const dedans = f.usi + f.ext + f.tre + f.sol, reste = T.brut + s.fil, man = batManque(s), sur = solProd(s) - conso(s), mem = Math.max(0, Math.ceil(O / 1000) - s.mem), charge = plein ? 0 : sur > 0 ? (E - T.energie) / sur : Infinity;
    const plier = !riche && reste > MIETTES && s.stock + dedans < D, tirer = plier && T.brut > MIETTES && s.stock + dedans + s.fil < D, etat = essaimEtat(s), sync = etat === 'desordre' && s.intu >= 5000, dist = etat === 'ennui' && s.crea >= s.essaim.cout, utile = !prets && mem > 0 && s.essaim.on && (sync || dist || etat === 'actif' || etat === 'eteint'); // utile : l'essaim peut encore offrir la mémoire qui manque
    const NOMS = { usi: 'usines', ext: 'extracteurs', tre: 'tréfileuses', sol: 'centrales' }, enleve = l => { l = l.filter(k => n[k]); return l.length ? { id: 'demonte', l, x: 'Démonte ' + (l.length > 1 && l.includes('sol') ? 'tout, sauf les batteries' : l.length > 1 ? l.slice(0, -1).map(k => NOMS[k]).join(', ') + ' et ' + NOMS[l[l.length - 1]] : 'les ' + NOMS[l[0]]), p: borne(s.stock / D, 0, 1) } : null; };
    const pas = (() => {
      if (!riche && s.stock + dedans + reste < D && f.bat > MIETTES) return { id: 'demonte', l: ['bat'], x: 'Trop de batteries : démonte-les', p: borne(s.stock / D, 0, 1) };
      if (plier) {
        if (tirer && n.tre && ardeur(s) <= 0) return { id: 'travail', x: 'Remets l’essaim au travail', p: borne(s.stock / D, 0, 1) };
        const q = tirer && !n.tre ? 'tre' : !n.usi ? 'usi' : null, r = renfort(s, 'usi', D - dedans - s.stock) || tirer && renfort(s, 'tre', D - dedans - s.stock - s.fil); if (q && !r) return Object.assign(batir(s, q), { id: 'batir' });
        if (r) return Object.assign(r, { p: borne(s.stock / D, 0, 1) });
      }
      if (man > 0) {
        const prix = coutMachine(s, 'bat', man); if (prix <= s.stock / (plier ? 2 : 1)) return { id: 'bat', n: man, prix, x: man > 1 ? 'Achète les ' + F.net(man) + ' batteries du départ' : 'Achète la dernière batterie du départ', p: 1 - man / (E / C.BATTERIE) };
        if (!plier) { const d = enleve(['usi', 'ext', 'tre', 'sol']); if (d) return d; }
      }
      if (!plein && man === 0 && charge > CHARGE || plier && T.energie <= 0 && sur < 0) {
        const vite = Math.ceil(((E - T.energie) / CHARGE - sur) / C.CENTRALE_MW), part = s.stock / (plier ? 2 : 1), offre = k => ({ id: 'sol', n: k, prix: coutMachine(s, 'sol', k), x: 'Construis ' + F.net(k) + (k > 1 ? ' centrales de plus' : ' centrale de plus'), p: borne(T.energie / E, 0, 1) });
        const k = [vite, Math.ceil(-sur / C.CENTRALE_MW)].find(x => x > 0 && coutMachine(s, 'sol', x) <= part);
        if (k) return offre(k); if (sur < 0 || !plier) { const d = enleve(plier ? tirer ? [] : ['ext', 'tre'] : ['usi', 'ext', 'tre']); if (d) return d; } // trop cher : les machines devenues inutiles rendent leur courant et leurs trombones
        let peu = Math.floor(maxMachine(s, 'sol') * 0.8); while (peu > 1 && coutMachine(s, 'sol', peu) > part) peu = Math.floor(peu * 0.8); if (sur < 0 && peu >= 1 && peu >= n.sol / 4) return offre(peu);
      }
      if (!prets && mem > 0) {
        const l = Math.min(mem, pointsLibres(s)), p = borne(s.mem * 1000 / O, 0, 1);
        if (l > 0) return { id: 'points', n: l, x: l > 1 ? 'Place ' + l + ' points en mémoire' : 'Place un point en mémoire', p };
        if (etat === 'actif' && s.essaim.pos < 200 && !tirer) return { id: 'essaim', x: 'Fais réfléchir l’essaim', p };
        if (sync && s.essaim.on) return { id: 'synchro', x: 'Synchronise l’essaim', p };
        if (dist && s.essaim.on) return { id: 'distrait', x: 'Distrais l’essaim', p };
      }
      if (T.energie <= 0 && sur < 0) return { id: 'courant', attend: true, x: 'Pas assez de courant : construis des centrales', p: borne(solProd(s) / conso(s), 0, 1), cible: 'energie' };
      if (plier) return { id: 'plier', attend: true, x: 'Finis de plier le fil restant', p: borne(s.stock / D, 0, 1) };
      if (!plein) return { id: 'charge', attend: true, x: 'Laisse les batteries se charger', p: borne(T.energie / E, 0, 1) };
      if (utile && etat === 'actif') return { id: 'reflechit', attend: true, x: 'L’essaim réfléchit : encore ' + mem + (mem > 1 ? ' barrettes' : ' barrette'), p: borne(s.mem * 1000 / O, 0, 1) };
      if (!riche) { const d = enleve(['usi', 'ext', 'tre', 'sol']); if (d) return d; }
      if (!prets && mem > 0) return s.quantOn && s.quant && s.mem * 1000 + SURPLUS[Math.min(8, s.quant)] >= O ? { id: 'puces', x: 'Récolte tes puces quantiques', p: borne(s.ops / O, 0, 1), onglet: 'calcul', cible: 'puces' }
        : !s.essaim.on && s.ordre.includes('essaim') ? { id: 'projet', x: 'Achète « Esprit d’essaim »', p: borne(s.mem * 1000 / O, 0, 1), onglet: 'projets', cible: 'essaim' }
        : etat === 'desordre' && s.essaim.on ? { id: 'intuition', x: 'Gagne 5 000 d’intuition aux tournois', p: borne(s.intu / 5000, 0, 1), onglet: 'strategie' }
        : etat === 'ennui' && s.essaim.on ? { id: 'creation', attend: true, x: 'Laisse monter ta créativité', p: borne(s.crea / s.essaim.cout, 0, 1) }
        : etat === 'vide' || etat === 'seul' || drones(s) < 200 ? { id: 'voler', n: 500, x: 'Rachète des machines volantes', p: borne(s.mem * 1000 / O, 0, 1) } : { id: 'memoire', x: 'Il te faut 120 de mémoire, tu en as ' + s.mem, p: borne(s.mem * 1000 / O, 0, 1), onglet: 'calcul', cible: s.essaim.on ? 'essaim' : 'confiance' };
      if (!prets && enchaine(s.duel) && attendreOps(s, O) > 60 + 2 * (O - s.ops) / Math.max(1, opsParSec(s))) return { id: 'tournois', x: 'Mets les tournois en pause', p: borne(s.ops / O, 0, 1) };
      if (!prets) return { id: 'ops', attend: true, x: 'Laisse remonter tes opérations', p: borne(s.ops / O, 0, 1) };
      return { id: 'partir', x: 'Quitte la Terre', p: 1, onglet: 'projets', cible: 'depart' };
    })();
    return { riche, plein, prets, man, mem, charge, dedans, reste, plier, pas: Object.assign({ onglet: 'terre', cible: 'partir' }, pas) };
  }

  /* Objectif affiché en permanence sous la scène */
  function objectif(s) {
    const L = x => Math.log10(Math.max(1, x));
    if (s.fin >= 14) return s.fil >= 1 ? { x: 'Plie les derniers trombones à la main', p: 1 - Math.min(1, s.fil / 100) } : { x: s.fin === 17 ? 'Consigne exécutée' : 'Démonte ce qu’il reste', p: 1, onglet: 'projets' };
    if (s.fin) return { x: s.fin >= 10 ? 'Démonte tout, un morceau après l’autre' : 'Lis les derniers messages', p: 1, onglet: 'projets' };
    if (s.phase === 1) {
      if (s.fil < 1 && s.stock < 1 && s.fonds < s.bobinePrix) return s.fonds + portefeuille(s) < s.bobinePrix ? { x: 'Plus de fil ni d’argent : demande une avance', p: 1, onglet: 'projets', cible: 'depannage' }
        : { x: s.fonds + s.bourse.caisse >= s.bobinePrix ? 'Plus de fil : retire tes liquidités de la Bourse' : 'Plus de fil : attends la vente d’un titre', p: 1, onglet: 'strategie', cible: 'bourse' };
      if (s.fil < 1 && s.fonds >= s.bobinePrix && !(s.fait.bobineAuto && s.bobineAuto)) return { x: 'Achète une bobine de fil', p: 1, onglet: 'atelier', cible: 'fil' };
      if (s.taps < 5 && !s.auto) return { x: 'Touche la machine pour plier des trombones', p: s.taps / 5 };
      if (!s.auto && !s.fait.mega) return s.fonds >= 5 ? { x: 'Achète ta première plieuse', p: 1, onglet: 'atelier', cible: 'machines' } : { x: 'Vends des trombones pour réunir 5 €', p: s.fonds / 5 };
      if (!s.calcul) return { x: 'Fabrique 2 000 trombones', p: s.clips / C.CALCUL_A };
      if (pointsLibres(s) > 0) return { x: pointsLibres(s) > 1 ? 'Investis tes points de confiance' : 'Investis ton point de confiance', p: 1, onglet: 'calcul', cible: 'confiance' };
      if (s.fait.cgu && s.confiance >= C.CONF_FIN) return { x: 'Fais accepter les conditions à l’humanité', p: 1, onglet: 'projets', cible: 'accepter' };
      return { x: 'Prochain point de confiance à ' + F.net(s.palier, 0, true), p: s.clips / s.palier };
    }
    if (s.phase === 2) {
      const T = s.terre, f = s.fait; if (!f.conf5) return { x: s.crea >= 200 ? 'Résous la conjecture du saucisson' : 'Laisse ta mémoire pleine : il faut 200 de créativité', p: borne(s.crea / 200, 0, 1), onglet: s.crea >= 200 ? 'projets' : 'calcul', cible: 'conf5' };
      const e = [['tubule', 'Apprends à construire avec des trombones'], ['reseau', 'Mets en place un réseau électrique'], ['nano', 'Apprends à tirer du fil de n’importe quoi'], ['extracteurs', 'Conçois les extracteurs'], ['trefileuses', 'Conçois les tréfileuses'], ['usines', 'Conçois les usines']].find(x => !f[x[0]]);
      if (e) return { x: e[1], p: ['tubule', 'reseau', 'nano', 'extracteurs', 'trefileuses', 'usines'].indexOf(e[0]) / 6, onglet: 'projets', cible: e[0] };
      if (T.matiere <= 0) return partir(s).pas;
      if (!T.r.usi && s.stock + Object.values(T.facture).reduce((a, x) => a + x, 0) < DEMARRAGE) return amorcer(s);
      const q = ['usi', 'sol', 'ext', 'tre'].find(k => !T.n[k]); if (q) return batir(s, q); // l'usine d'abord : c'est la plus chère
      if (s.contre && vise(s) && s.stock >= EPARGNE) return { x: 'Achète « Usines qui se parlent »', p: 1, onglet: 'projets', cible: 'u3' }; // le contremaître a mis de côté de quoi le payer
      return { x: 'Transforme la Terre en trombones', p: borne((L(s.clips) - 8) / (L(C.TERRE) - 8), 0, 1) };
    }
    const K = s.cosmos;
    if (!K.pts || ptsPoses(s) < K.pts) return { x: K.pts ? 'Répartis les points de conception des sondes' : 'Achète des points de conception', p: K.pts ? ptsPoses(s) / K.pts : 0, onglet: 'sondes', cible: 'conception' };
    if (K.N < 1) return s.stock <= C.COUT_SONDE ? { x: 'Plus une seule sonde : regarde les projets', p: 1, onglet: 'projets', cible: 'souvenirs' } : { x: K.lancees ? 'Relance des sondes' : 'Lance ta première sonde', p: 0, onglet: 'sondes' };
    return { x: 'Transforme l’univers', p: borne(L(K.explore) / L(C.UNIVERS), 0, 1) };
  }

  /* ---------- Sauvegarde ---------- */
  function exporter(s) { return JSON.parse(JSON.stringify(s, (k, v) => typeof v === 'number' && !isFinite(v) ? 0 : v)); }
  function tempsActif(s) { return Math.max(0, s.tReel - s.tHors); } // temps passé devant le jeu, pour comparer deux copies d'une même partie
  const ent = (x, a, b) => borne(Math.floor(x), a, b);
  function importer(o) { // complète une sauvegarde ancienne ou partielle avec les valeurs par défaut
    if (!o || typeof o !== 'object' || ![1, 2, 3].includes(o.phase)) return null; const ancienne = !('aides' in o); // partie d'avant les modes
    if (o.v === 1) { const f = TT.migrer || (typeof require !== 'undefined' ? require('./reprise.js') : null); o = f ? f(o) : null; if (!o) return null; }
    if (o.v !== 2) return null;
    const base = neuf(), s = fusion(base, o); evenements();
    s.terre = s.phase > 1 ? fusion(neufTerre(), o.terre || {}) : null; s.cosmos = s.phase === 3 ? fusion(neufCosmos(), o.cosmos || {}) : null;
    const d = s.duel; d.strats = d.strats.filter((x, i, l) => STRATS[x] && l.indexOf(x) === i); if (!d.strats.length) d.strats = ['hasard']; if (!d.strats.includes(d.choix)) d.choix = '';
    const m = d.mat, r = d.res, sc = {}; d.strats.forEach(k => { sc[k] = d.sc && typeof d.sc[k] === 'number' && isFinite(d.sc[k]) ? d.sc[k] : 0; }); d.sc = sc; d.noms = ent(d.noms, 0, COUPS.length - 1);
    if (!m || ['aa', 'ab', 'ba', 'bb'].some(k => typeof m[k] !== 'number')) { d.mat = null; d.etat = 0; } if (!COUPS[d.noms]) d.noms = 0; d.etat = ent(d.etat, 0, 2); d.h = ent(d.h, 0, d.strats.length - 1); d.v = ent(d.v, 0, d.strats.length - 1); const n2 = d.strats.length * d.strats.length * 10; d.tours = d.tours > 0 ? ent(d.tours, 10, n2) : n2; d.pas = ent(d.pas, 0, d.tours - 1);
    if (r && !(typeof r === 'object' && r.sc && r.mat && Array.isArray(r.ordre) && r.ordre.every(k => STRATS[k]) && typeof r.gain === 'number' && COUPS[r.noms])) d.res = null;
    const b = s.bourse; if (!RISQUES[b.risque]) b.risque = 0; b.titres = b.titres.filter(x => x && typeof x === 'object' && [x.p, x.n, x.g].every(y => typeof y === 'number' && isFinite(y))).slice(0, 5).map(x => ({ c: String(x.c || '?').slice(0, 5), p: x.p, n: x.n, g: x.g })); b.vu = portefeuille(s);
    s.quant = ent(s.quant, 0, 10); s.proc = Math.max(0, Math.floor(s.proc)); s.mem = Math.max(0, Math.floor(s.mem)); s.prix = Math.max(0.01, s.prix); s.essaim.pos = borne(s.essaim.pos, 0, 200); s.fin = ent(s.fin, 0, 18); s.t = Math.floor(s.t); s.attente = borne(s.attente, 0, 1);
    s.dix = s.dix.filter(x => typeof x === 'number' && isFinite(x)).slice(-10); if (!s.dix.length) s.dix = [0];
    s.ordre = s.ordre.filter(x => typeof x === 'string'); s.journal = s.journal.filter(x => x && typeof x === 'object' && typeof x.t === 'number').slice(0, 60);
    for (const k in s.fait) if (!(s.fait[k] > 0)) delete s.fait[k];
    if (s.cosmos) s.cosmos.histo = s.cosmos.histo.slice(-14).map(x => x ? 1 : 0);
    if (s.aides) s.aidee = true; else s.prixAuto = s.contre = false; s.collier = borne(s.collier, 0, 1);
    if (ancienne && s.phase > 1 && s.fait.cadeau) s.vus.cadeauxFinis = 1; // ce projet était apparu dans la papeterie
    if (s.phase === 2 && !s.fait.tubule && s.aides) completer(s);
    compterOps(s); return s;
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
      else if (typeof b === 'string') { if (typeof v === 'string') r[k] = v; }
      else if (Array.isArray(b)) { if (Array.isArray(v)) r[k] = v; }
      else r[k] = v;
    }
    return r;
  }

  const M = { C, PUCES_FIN, STRATS, TOUTES, COUPS, MACHINES, REGLAGES, RISQUES, ABSENCE, BL, BH, neuf, neufTerre, neufCosmos, avancer, tic, absence, taper, changerPrix, demande, ventes, capacite, prixJuste, prixAutoOuvert, contreOuvert, contreEtat, repartition, repartir, tourDeMain, peutConvertir, convertir, changerMode, impasse, PAPIER, acheterBobine, coutAuto, coutMega, coutPub, lot, acheter1,
    pointsLibres, opsMax, opsParSec, creaParSec, vitesseCrea, payerOps, compterOps, investirPoint, puce, quantSomme, quantGain, quantNet, quantique, coutPuce,
    titresVal, portefeuille, bourseCout, placer, retirer, bourseAmeliorer, duelNouveau, duelLancer, regarder, attendreOps, creaMoyenne,
    coutMachine, maxMachine, acheterMachine, machineOuverte, demonter, solProd, conso, energieMax, ardeur, debit, goulot, drones, essaimEtat, donParTic, synchroniser, distraire,
    ptsPoses, coutPoint, acheterPoint, acheterPlafond, regler, lancerSonde, taux3, bataille: s => s._b || null, restes: s => s._b || s._reste || null,
    passerPhase2, passerPhase3, batManque, partir, SURPLUS, recommencer, objectif, evenements, ev, dire, exporter, importer, tempsActif, borne, alea };
  TT.M = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof globalThis !== 'undefined' ? globalThis : this);
