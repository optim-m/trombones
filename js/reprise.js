/* Reprise d'une partie de la version 1 : ses règles étaient différentes, on la convertit une fois pour toutes.
   À la papeterie, chaque ressource et chaque projet est repris ; ensuite, la partie repart d'un état connu (jalons.js) au même avancement. */
(function (racine) {
  'use strict';
  const TT = racine.TT = racine.TT || {};
  const M = TT.M || (typeof require !== 'undefined' ? require('./moteur.js') : null);
  const JALONS = TT.JALONS || (typeof require !== 'undefined' ? require('./jalons.js') : []);
  const V1 = { TERRE: 5.972e27, UNIVERS: 1.5e56 };
  const nb = (x, d) => typeof x === 'number' && isFinite(x) ? x : d || 0;
  const ob = x => x && typeof x === 'object' ? x : {};

  function identite(o, s) { // ce qui appartient au joueur, quelle que soit la phase
    ['graine', 'debut', 'geste', 'tReel', 'tHors', 'taps', 'bobines'].forEach(k => { if (typeof o[k] === 'number' && isFinite(o[k])) s[k] = o[k]; });
    const u = ob(o.univers); s.univers = { n: Math.max(1, Math.floor(nb(u.n, 1))), demande: nb(u.demande) + nb(u.depart), crea: nb(u.crea) };
    s.journal = Array.isArray(o.journal) ? o.journal.filter(x => x && typeof x === 'object' && typeof x.t === 'number' && x.x).slice(0, 60) : [];
    s.vus.v1 = 1;
  }
  function calcul(o, s) {
    s.proc = Math.max(1, Math.floor(nb(o.proc, 1))); s.mem = Math.max(1, Math.floor(nb(o.mem, 1))); s.opsStd = Math.min(nb(o.ops), s.mem * 1000);
    s.crea = Math.max(0, nb(o.crea)); s.intu = Math.max(0, nb(o.intu)); s.intuTot = Math.max(s.intu, nb(o.intuTot)); s.creaV = M.vitesseCrea(s.proc);
  }
  const points = o => Math.max(0, nb(o.confiance) + nb(o.dons) - (nb(o.proc, 1) - 1) - (nb(o.mem, 1) - 1)); // points de la version 1 encore à placer

  function papeterie(o) {
    const s = M.neuf(), f = ob(o.fait), F = s.fait; M.evenements(); identite(o, s); calcul(o, s);
    s.calcul = !!o.calcul; ['clips', 'stock', 'fonds', 'fil'].forEach(k => { s[k] = Math.max(0, nb(o[k])); }); s.pub = Math.floor(nb(o.pub));
    ['depannage', 'auto1', 'auto2', 'auto3', 'auto4', 'creaOn', 'conf1', 'conf2', 'conf3', 'conf4', 'conf5', 'fil1', 'fil2', 'fil3', 'fil4', 'fil5', 'slogan', 'jingle', 'bobineAuto', 'bourse', 'quant', 'duels', 'mega', 'mega1', 'mega2', 'mega3', 'paix', 'climat', 'rachat', 'monopole', 'intu2', 'duelAuto'].forEach(k => { if (f[k]) F[k] = f[k]; });
    if (f.imprimantes) F.cancer = 1; if (f.reunions) F.calvitie = 1; if (f.cgu2) F.cgu = 1; if (s.calcul) F.revenus = 1; // les recettes étaient toujours affichées
    if (f.cadeau) { F.cadeau = 1; if (f.cadeau > 1) F.cadeaux = f.cadeau - 1; }
    [['auto1', 0.25], ['auto2', 0.5], ['auto3', 0.75], ['auto4', 5]].forEach(([k, x]) => { if (F[k]) s.mAuto += x; }); [['mega1', 0.25], ['mega2', 0.5], ['mega3', 1]].forEach(([k, x]) => { if (F[k]) s.mMega += x; });
    [['fil1', 1.5], ['fil2', 1.75], ['fil3', 2], ['fil4', 3], ['fil5', 11]].forEach(([k, x]) => { if (F[k]) s.bobineTaille *= x; });
    if (F.slogan) s.mPub *= 1.5; if (F.jingle) s.mPub *= 2; if (F.rachat) s.mDem *= 5; if (F.monopole) s.mDem *= 10;
    s.bobineAuto = !!(F.bobineAuto && o.bobineAuto); s.creaOn = !!F.creaOn;
    // Confiance : la version 2 compte aussi le premier processeur et la première barrette, et la calvitie y vaut 20 points au lieu de 10
    s.confiance = Math.floor(nb(o.confiance)) + 2 + (F.calvitie ? 10 : 0);
    while (s.clips >= s.palier) { const x = s.fib1 + s.fib2; s.palier = x * 1000; s.fib1 = s.fib2; s.fib2 = x; }
    // Machines : au moins la même production, les multiplicateurs ayant changé
    const auto = Math.floor(nb(o.auto)), mega = Math.floor(nb(o.mega)), prod = auto * nb(o.mAuto, 1) + mega * 250 * nb(o.mMega, 1);
    s.auto = auto; s.mega = F.mega ? mega : 0; const plafond = Math.max(auto, Math.floor(Math.log(20 * Math.pow(1.08, auto)) / Math.log(1.1)));
    if (auto) s.auto = M.borne(Math.ceil((prod - s.mega * 500 * s.mMega) / s.mAuto), auto, plafond);
    if (F.mega) while (M.capacite(s) < prod) s.mega++; else if (s.auto && prod > M.capacite(s)) s.mAuto *= prod / M.capacite(s);
    s.autoVu = s.auto > 0 || s.fonds >= 5;
    // Prix : le plus haut qui écoule la production. Les campagnes valaient plus cher en version 1 : le public est ajusté quand il ne suffit plus, ou quand il ne suffirait qu'à un centime sans les grosses bobines qui rendent ce prix rentable
    s.prixAuto = !!o.prixAuto; s.prix = 0.01; const cap = M.capacite(s), v = M.ventes(s); if (v < cap * (F.fil5 ? 1 : 2.3)) s.mPub *= 2 * Math.pow(cap * 1.05 / v, 1 / 1.15);
    const veut = Math.max(0.5, M.capacite(s)) + s.stock / 120; s.prix = 0.01; for (let p = 2; p <= 500; p++) if (M.ventes(s, p / 100) >= veut) s.prix = p / 100; else break;
    // La fin de la papeterie demande maintenant 70 barrettes de mémoire : les processeurs au-delà de 28 redeviennent des points à placer
    if (s.proc > 28) { s.vus.rendus = s.proc - 28; s.proc = 28; s.creaV = M.vitesseCrea(28); }
    s.quantOn = !!F.quant; s.quant = F.quant ? Math.floor(nb(o.quant)) : 0; if (s.quant) F.puces = s.quant;
    const b = ob(o.bourse), B = s.bourse; if (F.bourse) { B.on = true; B.vente = 5; B.caisse = Math.max(0, Math.floor(nb(b.v))); B.bilan = nb(b.retire) - nb(b.mis); B.risque = M.RISQUES[b.risque] ? b.risque : 0; B.niv = Math.floor(nb(b.niv)); }
    B.seuil = 0.5 + 0.01 * (B.niv + ['cancer', 'paix', 'climat', 'calvitie'].filter(k => F[k]).length);
    s.clipsAvant = s.clips; tournois(o, s); return s;
  }
  function tournois(o, s) {
    const d = ob(o.duel), D = s.duel, F = s.fait, l = Array.isArray(d.strats) ? d.strats : []; if (!F.duels) return;
    D.on = true; D.strats = M.TOUTES.filter((k, i) => !i || l.includes(k)); D.strats.forEach(k => { const i = M.TOUTES.indexOf(k); if (i) F['st' + i] = 1; }); D.cout = 1000 * D.strats.length;
    if (F.intu2) { s.mIntu = 2; D.cout *= 2; } D.choix = D.strats.includes(d.choix) ? d.choix : 'hasard'; D.auto = !!F.duelAuto; D.autoOn = false; if (D.auto && d.autoOn) s.vus.v1duels = 1; acquis(o, s); // en version 1, ils attendaient que la mémoire soit pleine ; ici ils mangeraient toutes les opérations
  }
  function acquis(o, s) { // tournois déjà joués, et gain de celui qui se terminait
    const d = ob(o.duel), r = ob(d.res); s.duel.n = Math.max(s.duel.auto ? 1 : 0, Math.floor(nb(d.n)));
    if (nb(d.fin) > 0 && !r.fini && nb(r.gain) > 0) { s.intu += r.gain; s.intuTot += r.gain; }
  }

  const L = x => Math.log10(Math.max(1, x)), copie = x => JSON.parse(JSON.stringify(x));
  function jalon(o) {
    const K = ob(o.cosmos), T = ob(o.terre), de = cle => JALONS.filter(j => j.cle === cle);
    if (o.fin) return de('fin')[0];
    if (o.phase === 2) { if (nb(T.matiere) <= 0) return de('terreFinie')[0]; const l = de('terre'); return l.filter(j => j.clips <= nb(o.clips)).pop() || l[0]; }
    // Dans l'espace, on se place entre deux photos, en puissances de dix
    const l = de('cosmos').concat(de('fin')), vu = j => L(nb(ob(j.cosmos).explore, M.C.TERRE)), p = (L(nb(K.explore)) - 27) / (L(V1.UNIVERS) - 27), q = 27 + Math.min(0.999, Math.max(0, p)) * (L(M.C.UNIVERS) - 27);
    let i = Math.max(0, l.filter(j => vu(j) <= q).length - 1); if (i > l.length - 2) i = l.length - 2; let t = Math.max(0, (q - vu(l[i])) / (vu(l[i + 1]) - vu(l[i])));
    if (!i) t = Math.max(t, (L(nb(K.N)) - L(l[0].cosmos.N)) / (L(l[1].cosmos.N) - L(l[0].cosmos.N))); // au début du voyage, la taille de la flotte dit mieux l'avancement
    if (t >= 1) { t = 0; i = Math.min(i + 1, l.length - 2); } return entre(l[i], l[i + 1], t);
  }
  function entre(a, b, t) {
    const x = copie(a), m = (u, v) => u === v ? u : Math.pow(10, L(u) + (L(v) - L(u)) * t), A = ob(a.cosmos), B = ob(b.cosmos), nA = ob(ob(a.terre).n), nB = ob(ob(b.terre).n); if (!(t > 0)) return x;
    ['N', 'A', 'nees', 'perdues', 'derives', 'tombees', 'tuees'].forEach(k => { x.cosmos[k] = m(nb(A[k]), nb(B[k])); }); x.cosmos.explore = m(nb(A.explore, M.C.TERRE), nb(B.explore, M.C.TERRE));
    ['ext', 'tre', 'usi'].forEach(k => { x.terre.n[k] = m(nb(nA[k]), nb(nB[k])); }); ['clips', 'stock'].forEach(k => { x[k] = m(nb(a[k]), nb(b[k])); }); return x;
  }
  function suite(o) { // Terre, cosmos et fin
    const j = jalon(o); if (!j) return null; const s = M.neuf(), base = M.exporter(s); M.evenements(); const x = copie(j); delete x.cle; delete x.duree;
    const mele = (a, b) => { for (const k in b) if (a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) && b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) mele(a[k], b[k]); else a[k] = b[k]; return a; };
    base.terre = M.neufTerre(); base.cosmos = x.phase === 3 ? M.neufCosmos() : null; mele(base, x); if (!base.cosmos) delete base.cosmos;
    identite(o, base); base.vus.v1 = 1; calcul({ proc: Math.max(base.proc, nb(o.proc)), mem: Math.max(base.mem, nb(o.mem)), ops: Math.max(nb(o.ops), base.mem * 800), crea: Math.max(base.crea, nb(o.crea)), intu: Math.max(base.intu, nb(o.intu)), intuTot: Math.max(base.intuTot, nb(o.intuTot)) }, base);
    base.essaim.dons += Math.floor(points(o)); base.quantOn = true; base.quant = Math.max(base.quant, Math.floor(nb(o.quant))); const d = ob(o.duel); if (base.duel.strats.includes(d.choix)) base.duel.choix = d.choix;
    const T = base.terre, avance = nb(o.clips) - base.clips; if (o.phase === 2 && avance > 0) { let z = avance; for (const [q, k] of [[T, 'matiere'], [T, 'brut'], [base, 'fil']]) { const x = Math.min(z, nb(q[k])); q[k] -= x; z -= x; base.clips += x; base.stock += x; } } // le compteur ne recule pas, et la matière consommée devient des trombones disponibles
    const f = ob(o.fait); if (f.intu2 && !base.fait.intu2) { base.fait.intu2 = 1; base.mIntu = 2; base.duel.cout = 16000; } if (f.duelAuto) { base.fait.duelAuto = 1; base.duel.auto = true; base.duel.autoOn = !!d.autoOn; } acquis(o, base);
    if (o.phase === 3 && !o.fin && nb(o.clips) > base.clips) base.clips = Math.min(nb(o.clips), base.cosmos.explore);
    base.contre = o.phase === 2 && !!(ob(o.terre).contre && ob(o.terre).contreOn); if (o.fin) fin(o, base); base.clipsAvant = base.clips; return base;
  }
  const FIN = { 1: 1, 2: 5, 3: 8, 4: 10, 5: 11, 6: 12, 7: 14, 8: 16, 9: 17, 10: 18 };
  function fin(o, s) {
    const n = s.fin = FIN[o.fin] || 1; s.finT = 2000; s.finA = nb(o.finA) || nb(o.tReel); if (n < 10) return; s.cosmos.A = 0;
    if (n >= 11) s.cosmos.N = 0; if (n >= 12) s.terre.n.ext = s.terre.n.tre = 0; if (n < 14) return; s.terre.n.usi = 0; s.duel.on = false; s.fil = 50; if (n < 16) return;
    s.quantOn = s.creaOn = false; s.quant = 0; s.proc = 0; s.creaV = 0; s.fil = 20; if (n < 17) return; s.mem = 0; s.opsStd = s.ops = 0; s.crea = 0; s.fil = n === 18 ? 0 : Math.max(1, Math.floor(nb(o.reste, 10)));
  }
  TT.migrer = o => { try { return o.phase === 1 ? M.exporter(papeterie(o)) : suite(o); } catch (e) { return null; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = TT.migrer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
