/* Interface : onglets, cartes, feuille du menu, boucle de jeu. */
(function (racine) {
  'use strict';
  const TT = racine.TT || {}, M = TT.M, J = TT.J, F = TT.F, Scene = TT.Scene, Son = TT.Son, S = TT.S;
  if (!M || !J || !F || !Scene || !Son || !S) { // un fichier du jeu n'est pas arrivé (réseau) : le dire plutôt que de montrer un écran mort
    const p = document.createElement('p'), b = document.createElement('button'); p.className = 'rien'; p.textContent = 'Le jeu ne s’est pas chargé en entier. Ta partie est intacte.'; b.type = 'button'; b.className = 'btn plein'; b.textContent = 'Recharger'; b.addEventListener('click', () => racine.location.reload());
    document.getElementById('compteur').hidden = true; document.getElementById('contenu').append(p, b); return;
  }
  const VERSION = '1.1';
  const $ = id => document.getElementById(id);
  const app = $('app'), contenu = $('contenu');
  let s = null, onglet = '', vue = null, lance = false;

  /* ---------- Outils DOM ---------- */
  const typo = t => t.replace(/ ([:;!?»%€])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u202f'); // espaces insécables
  function el(tag, props, ...enfants) {
    const n = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k]; if (v === undefined || v === null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'svg') n.innerHTML = v; // svg : uniquement les icônes écrites dans ce fichier
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    enfants.flat().forEach(e => { if (e !== null && e !== undefined && e !== false) n.append(typeof e === 'string' ? typo(e) : e); });
    return n;
  }
  function txt(n, t) { t = String(t); if (n._t !== t) { n._t = t; n.textContent = typo(t); } }
  function att(n, k, v) { v = String(v); if (n.getAttribute(k) !== v) n.setAttribute(k, v); }
  function cl(n, k, b) { n.classList.toggle(k, !!b); }
  function montrer(n, b) { if (n.hidden === !!b) n.hidden = !b; }
  function jauge(b, x) { const v = 'scaleX(' + M.borne(isFinite(x) ? x : 0, 0, 1).toFixed(4) + ')'; if (b._v !== v) { b._v = v; b.style.transform = v; } }

  /* Bouton d'action. Un appui agit une fois ; un appui long répète si « repete ». Reste touchable quand il est indisponible. */
  function bouton(classe, action, o) {
    o = o || {}; const a = el('span'), b = el('small'), n = el('button', { type: 'button', class: 'btn ' + classe, 'aria-label': o.label }, a, o.deux ? b : null);
    let att1 = 0, rep = 0, repete = false;
    const stop = () => { clearTimeout(att1); clearInterval(rep); att1 = rep = 0; };
    const agir = premier => { const ok = action(); if (ok === false || ok === 0) { stop(); if (premier) { n.classList.remove('refus'); void n.offsetWidth; n.classList.add('refus'); Son.vide(); } } else maj(true); return ok; };
    n.addEventListener('click', () => { if (repete) { repete = false; return; } agir(true); });
    if (o.repete) {
      n.addEventListener('pointerdown', e => { if (e.button) return; repete = false; stop(); att1 = setTimeout(() => { rep = setInterval(() => { if (!n.isConnected) return stop(); const premier = !repete; repete = true; agir(premier); }, o.repete === true ? 90 : o.repete); }, 380); }); // « repete » ne passe à vrai qu'à la première répétition : un doigt levé juste avant achète par le clic
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => n.addEventListener(t, () => { stop(); if (repete) setTimeout(() => { repete = false; }, 350); })); // au doigt, pointerleave arrive avant le clic : il ne doit pas l'autoriser
      n.addEventListener('contextmenu', e => e.preventDefault());
    }
    n.dire = (x, y) => { txt(a, x); if (o.deux) txt(b, y || ''); };
    n.possible = p => att(n, 'aria-disabled', !p);
    return n;
  }
  function carte(titre, aide, id) {
    const val = el('span', { class: 'val' }), corps = el('div'), h = el('h2', null, titre), n = el('section', { class: 'carte', id: id ? 'carte-' + id : null });
    const tete = el('div', { class: 'tete' }, h, val); n.append(tete);
    if (aide) {
      const x = el('p', { class: 'expl', hidden: true }, aide);
      const b = el('button', { type: 'button', class: 'aide', 'aria-label': 'Explication : ' + titre, 'aria-expanded': 'false', onclick: () => { x.hidden = !x.hidden; att(b, 'aria-expanded', !x.hidden); } }, el('i', { 'aria-hidden': 'true' }, '?'));
      tete.append(b); n.append(x);
    }
    n.append(corps); return { n, corps, val, h };
  }
  function segments(choix, lire, ecrire, classe, label) {
    const n = el('div', { class: 'seg ' + (classe || ''), role: 'group', 'aria-label': label }), bs = choix.map(([v, t]) => { const b = el('button', { type: 'button', onclick: () => { ecrire(v); maj(true); } }, t); b._val = v; n.append(b); return b; });
    n.maj = () => bs.forEach(b => att(b, 'aria-pressed', lire() === b._val)); return n;
  }
  function inter(texte, lire, ecrire) {
    const n = el('button', { type: 'button', class: 'inter', role: 'switch', onclick: () => { const y = n.getBoundingClientRect().top; ecrire(!lire()); maj(true); n.maj(); contenu.scrollTop += n.getBoundingClientRect().top - y; /* reste sous le doigt quand la carte change de hauteur */ } }, el('span', null, texte), el('i')); n.maj = () => att(n, 'aria-checked', !!lire()); return n;
  }
  function barre(classe) { const b = el('b'), n = el('i', { class: 'barre ' + (classe || ''), 'aria-hidden': 'true' }, b); n.maj = (x, ton) => { jauge(b, x); if (b._c !== ton) { b._c = ton; b.className = ton || ''; } }; return n; }
  function lignes(paires) { // liste de définitions mise à jour par fonctions
    const dl = el('dl', { class: 'stats' }), f = paires.map(([t, fn]) => { const dt = el('dt', null, t), dd = el('dd'); dl.append(dt, dd); return () => { const v = fn(); montrer(dt, v !== null); montrer(dd, v !== null); if (v !== null) txt(dd, v); }; }); dl.maj = () => f.forEach(x => x()); return dl;
  }

  /* ---------- Icônes ---------- */
  const I = {
    atelier: '<svg viewBox="0 0 24 24"><path d="M7 9v7.5a5 5 0 0 0 10 0V6.6a3.6 3.6 0 0 0-7.2 0v9a2 2 0 0 0 4 0V8"/></svg>',
    calcul: '<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/><path d="M10 3v3.5M14 3v3.5M10 17.5V21M14 17.5V21M3 10h3.5M3 14h3.5M17.500 10H21M17.500 14H21"/></svg>',
    projets: '<svg viewBox="0 0 24 24"><path d="M9 17.500h6M10 21h4M12 3a6.500 6.500 0 0 0-4 11.600c.7.6 1 1.500 1 2.900h6c0-1.400.3-2.300 1-2.900A6.500 6.500 0 0 0 12 3z"/></svg>',
    strategie: '<svg viewBox="0 0 24 24"><path d="M6 20.500h12M8 20.500c0-4 2-5.500 2.500-9h3c.5 3.500 2.500 5 2.500 9M8.500 11.500h7"/><circle cx="12" cy="7" r="3.800"/></svg>',
    terre: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.800"/><path d="M4 9.500c4 2 5-1 8 0s2 4 5 4 3 1 3.500 1M9 20.200c0-3-1-3.700-3-4.700"/></svg>',
    sondes: '<svg viewBox="0 0 24 24"><path d="M12 2.800c3.500 2.500 4.800 6 4.800 9.200L15 16.500H9L7.200 12c0-3.200 1.300-6.700 4.800-9.200zM9 16.500 7 21M15 16.500l2 4.500M12 16.500V20"/><circle cx="12" cy="9.500" r="1.800"/></svg>',
    auto: '<svg viewBox="0 0 44 44"><rect x="6" y="9" width="32" height="29" rx="7" fill="#E5402B"/><path d="M29 9h2a7 7 0 0 1 7 7v15a7 7 0 0 1-7 7h-2z" fill="#BF2F1D"/><circle cx="19" cy="22" r="9" fill="#FFF3D0"/><path d="M16 21v5a3 3 0 0 0 6 0v-7a2 2 0 0 0-4 0v6" fill="none" stroke="#6E7986" stroke-width="1.800" stroke-linecap="round"/><path d="M9 38h7v3H9zM28 38h7v3h-7z" fill="#5E150C"/></svg>',
    mega: '<svg viewBox="0 0 44 44"><rect x="8" y="3" width="28" height="38" rx="5" fill="#2456E6"/><path d="M29 3h2a5 5 0 0 1 5 5v28a5 5 0 0 1-5 5h-2z" fill="#163A9E"/><rect x="13" y="11" width="18" height="22" rx="3" fill="#0F2A78"/><path d="M20 11h4v8h-4z" fill="#C6CED6"/><path d="M15 18h14v5H15zM15 29h14v3H15z" fill="#F4F7FA"/></svg>',
    pub: '<svg viewBox="0 0 44 44"><path d="M7 17h9l16-9v28l-16-9H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z" fill="#E5402B"/><path d="M32 8v28l-16-9v-5z" fill="#BF2F1D"/><path d="M10 27h6l3 10h-6z" fill="#5E150C"/><path d="M36 17c3 2 3 8 0 10" fill="none" stroke="#1E1B16" stroke-width="3" stroke-linecap="round"/></svg>',
    ext: '<svg viewBox="0 0 44 44"><path d="M22 24 10 41h24z" fill="#FFD25E"/><rect x="10" y="13" width="24" height="12" rx="6" fill="#1E1B16"/><path d="M3 7h16v3.500H3zM25 7h16v3.500H25z" fill="#8C98A6"/><path d="M11 10h2v5h-2zM31 10h2v5h-2z" fill="#1E1B16"/><circle cx="22" cy="19" r="3" fill="#FFD25E"/></svg>',
    tre: '<svg viewBox="0 0 44 44"><rect x="10" y="13" width="24" height="12" rx="6" fill="#2456E6"/><path d="M3 7h16v3.500H3zM25 7h16v3.500H25z" fill="#8C98A6"/><path d="M11 10h2v5h-2zM31 10h2v5h-2z" fill="#163A9E"/><path d="M22 25c-7 4 7 6 0 10s5 5 5 5" fill="none" stroke="#6E7986" stroke-width="2.600" stroke-linecap="round"/><circle cx="22" cy="19" r="3" fill="#FFF3D0"/></svg>',
    usi: '<svg viewBox="0 0 44 44"><path d="M29 6h7v20h-7z" fill="#8F2013"/><path d="M5 20l10-8v8l10-8v8h14v19H5z" fill="#E5402B"/><path d="M31 20h8v19h-8z" fill="#BF2F1D"/><path d="M10 26h5v5h-5zM19 26h5v5h-5z" fill="#FFE08A"/></svg>',
    sol: '<svg viewBox="0 0 44 44"><circle cx="33" cy="10" r="6" fill="#F2B51D"/><path d="M20 28h4v13h-4z" fill="#4B5563"/><path d="M10 15h26l-5 16H4z" fill="#2456E6"/><path d="M8 20.500h26M6 26h26M19 15l-4 16M28 15l-5 16" stroke="#8FB0FF" stroke-width="1.500"/></svg>',
    bat: '<svg viewBox="0 0 44 44"><rect x="12" y="8" width="20" height="33" rx="4" fill="#1E1B16"/><rect x="18" y="4" width="8" height="5" fill="#8C98A6"/><rect x="15" y="20" width="14" height="18" rx="2" fill="#4DBB6C"/><path d="m23 21-5 8h4l-1 7 5-9h-4z" fill="#FFFFFF"/></svg>'
  };
  const icone = k => { const n = el('span', { class: 'ico', svg: I[k], 'aria-hidden': 'true' }); return n; };

  /* ---------- Cartes communes ---------- */
  function lotSeg() { return segments([[1, '×1'], [10, '×10'], ['max', 'Max']], () => S.options.lot, v => S.option('lot', v), '', 'Quantité par achat'); }
  const parSec = x => F.court(x, 1) + '/s';
  const pl = (n, mot, pluriel) => n >= 2 ? (pluriel || mot + 's') : mot;

  /* ===== Phase 1 : atelier ===== */
  function vueAtelier() {
    const v = [];
    // Vente
    const a = carte('Vente', 'Un prix bas attire plus d’acheteurs. Le bon prix est celui où la demande suit ta production : ni stock qui gonfle, ni clients déçus. Appuie longuement sur + ou − pour aller vite.');
    const caisse = el('p', { class: 'caisse' }), rev = el('span', { class: 'note' }), prix = el('strong'), pB = barre(), dB = barre(), pT = el('span'), dT = el('span'), avis = el('p', { class: 'note haut' });
    const moins = bouton('carre', () => { M.changerPrix(s, -1); }, { repete: 110, label: 'Baisser le prix' }), plus = bouton('carre', () => { M.changerPrix(s, 1); }, { repete: 110, label: 'Monter le prix' }); moins.dire('−'); plus.dire('+');
    const auto = inter('Prix automatique', () => s.prixAuto, b => { s.prixAuto = b; });
    a.corps.append(el('div', { class: 'rang entre' }, caisse, rev), el('div', { class: 'prix' }, moins, el('div', null, prix, el('span', { class: 'note' }, 'le trombone')), plus),
      el('div', { class: 'jauge haut' }, el('span', null, 'Production'), pB, pT), el('div', { class: 'jauge' }, el('span', null, 'Demande'), dB, dT), avis, auto);
    v.push([a.n, () => {
      txt(caisse, F.euros(s.fonds)); txt(rev, '+' + F.euros(s.rFonds).replace(/\s?€/, '\u00a0€/s')); txt(prix, F.euros(s.prix)); moins.possible(s.prix > M.C.PRIX_MIN); plus.possible(s.prix < M.C.PRIX_MAX);
      const p = s.rProd, d = M.demande(s), m = Math.max(p, d, 0.1); pB.maj(p / m); dB.maj(d / m, 'bon'); txt(pT, parSec(p)); txt(dT, parSec(d));
      const quoi = s.prixAuto || s.prix <= M.C.PRIX_MIN ? 'fais de la publicité' : 'baisse le prix'; let x = 'Bon équilibre.', t = 'bon';
      if (s.fil < 1 && s.stock < 1) { x = 'Plus de fil : la production est arrêtée.'; t = 'mal'; }
      else if (p < 0.05 && s.stock < 1) { x = 'Des clients attendent.'; t = ''; }
      else if (s.stock > Math.max(60, p * 25) && d < p * 1.4) { x = 'Le stock gonfle : ' + quoi + '.'; t = 'mal'; }
      else if ((s.stock > 15 && d < p * 0.7) || s.stock > Math.max(60, d * 120)) { x = 'La demande ne suit pas : ' + quoi + '.'; t = 'mal'; }
      else if (s.stock < Math.max(2, p) && d > p * 1.25 && p > 0.3) { x = 'Tout part aussitôt : tu peux monter le prix.'; t = ''; }
      if (s.fil < 1 && t !== 'mal') { x = 'Plus de fil : la production est arrêtée.'; t = 'mal'; }
      txt(avis, x + ' Stock : ' + F.court(s.stock) + '.'); avis.className = 'note haut ' + t; montrer(auto, s.prixAutoOk); auto.maj();
    }]);
    // Fil
    const f = carte('Fil', 'Un trombone consomme une longueur de fil. Le cours de la bobine monte et descend : achète dans les creux.', 'fil');
    const fB = barre(), fT = el('p', { class: 'note' }), ach = bouton('plein', () => M.acheterBobine(s) && (Son.achat(), true), { deux: true, repete: 160 }), fA = inter('Commande permanente', () => s.bobineAuto, b => { s.bobineAuto = b; }), cours = Array.from({ length: 60 }, (_, i) => M.bobinePrix(s, s.t - 59 + i));
    const courbe = el('div', { svg: '<svg class="courbe" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d=""/></svg>' }), chemin = courbe.querySelector('path'); let tc = 0; tracerCourbe(chemin, cours, 60);
    f.corps.append(fB, el('div', { class: 'rang entre', style: 'margin:7px 0 10px' }, fT), courbe, ach, fA);
    v.push([f.n, () => {
      const cap = Math.max(M.capacite(s), s.rProd), sec = cap > 0 ? s.fil / cap : Infinity, p = M.bobinePrix(s);
      txt(f.val, F.court(s.fil)); fB.maj(s.fil / Math.max(M.bobineTaille(s), 1), sec < 12 && !s.bobineAuto ? 'mal' : '');
      txt(fT, s.fil < 1 ? 'La bobine est vide.' : sec < 86400 ? 'De quoi tenir ' + F.duree(sec) + ' à ce rythme.' : 'La bobine attend.');
      ach.dire('Bobine de ' + F.court(M.bobineTaille(s)), F.euros(p)); ach.possible(s.fonds >= p); montrer(fA, s.fait.bobineAuto); fA.maj();
      if (s.t - tc > 0.9 || s.t < tc) { tc = s.t; cours.push(p); if (cours.length > 60) cours.shift(); tracerCourbe(chemin, cours, 60); } montrer(courbe, !s.bobineAuto);
    }]);
    // Machines
    const m = carte('Machines', '', 'machines'), seg = lotSeg(); m.val.replaceWith(seg);
    const lAuto = ligneAchat('auto', 'Plieuse', () => acheter1('auto')), lMega = ligneAchat('mega', 'Presse XXL', () => acheter1('mega')), lPub = ligneAchat('pub', 'Publicité', () => acheter1('pub'));
    m.corps.append(lAuto.n, lMega.n, lPub.n);
    v.push([m.n, () => {
      seg.maj(); const n = S.options.lot;
      const a1 = M.lot(M.coutAuto, s, n); lAuto.maj(s.auto, parSec(s.auto * s.mAuto), a1.n > 1 ? 'Acheter ' + a1.n : 'Acheter', F.prixEuros(a1.prix), s.fonds >= a1.prix);
      montrer(lMega.n, s.fait.mega); if (s.fait.mega) { const b = M.lot(M.coutMega, s, n); lMega.maj(s.mega, parSec(s.mega * 250 * s.mMega), b.n > 1 ? 'Acheter ' + b.n : 'Acheter', F.prixEuros(b.prix), s.fonds >= b.prix); }
      montrer(lPub.n, s.auto >= 3 || s.pub > 0 || s.clips > 600); lPub.maj(s.pub, 'Demande +30 % à chaque campagne', 'Acheter', F.prixEuros(M.coutPub(s)), s.fonds >= M.coutPub(s));
    }]);
    return v;
  }
  function acheter1(id) { const n = M.acheter1(s, id, id === 'pub' ? 1 : S.options.lot); if (n) Son.achat(); return n; }
  function ligneAchat(ico, nom, action, pal) {
    const em = el('em'), d = el('p'), b = bouton('', action, { deux: true, repete: true, label: undefined }), g = pal ? barre('fine') : null, mk = el('span', { class: 'marque', hidden: true }, 'Bloque la chaîne');
    const n = el('div', { class: 'ligne' }, icone(ico), el('div', null, el('h3', null, nom + ' ', em), d, g, mk), b);
    return { n, b, mk, maj(q, detail, t1, t2, ok, prog) { txt(em, q ? '×' + F.court(q) : ''); txt(d, detail); b.dire(t1, t2); b.possible(ok); att(b, 'aria-label', nom + ' : ' + t1 + ', ' + t2); if (g) g.maj(prog); } };
  }
  function tracerCourbe(p, h, max) {
    if (h.length < 2) { p.setAttribute('d', ''); return; }
    const lo = Math.min(...h), hi = Math.max(...h), e = hi - lo || 1; p.setAttribute('d', h.map((v, i) => (i ? 'L' : 'M') + (i / (Math.max(max, h.length) - 1) * 100).toFixed(1) + ' ' + (37 - (v - lo) / e * 34).toFixed(1)).join(''));
  }

  /* ===== Calcul ===== */
  function vueCalcul() {
    const v = [];
    const o = carte('Opérations', 'Les processeurs produisent des opérations, la mémoire en stocke 1 000 par barrette. Les projets se paient en opérations. Mémoire pleine, le temps libre devient de la créativité.');
    const b = barre(), t = el('p', { class: 'note', style: 'margin-top:7px' }), c = lignes([['Créativité', () => s.creaOn ? F.court(s.crea) : null], ['Rythme de la créativité', () => s.creaOn ? (s.ops >= M.opsMax(s) - 0.5 ? '+' + F.court(M.creaParSec(s), 1) + '/s' : 'en pause') : null], ['Intuition', () => s.intuTot > 0 ? F.court(s.intu) : null]]); c.classList.add('haut');
    o.corps.append(b, t, c);
    v.push([o.n, () => { const m = M.opsMax(s); txt(o.val, F.court(s.ops)); b.maj(s.ops / m, s.ops > m ? 'bon' : ''); txt(t, 'sur ' + F.net(m) + ', +' + F.court(M.opsParSec(s)) + ' par seconde'); c.maj(); }]);
    const k = carte(s.phase === 1 ? 'Confiance' : 'Composants', (s.phase === 1 ? 'Chaque palier de production te vaut un point.' : 'Les points viennent des cadeaux de l’essaim.') + ' Un processeur accélère le calcul, une barrette de mémoire permet des projets plus chers.', 'confiance');
    const tu = (id, nom, d) => { const n = el('strong'), x = el('p', { class: 'note' }, d), bt = bouton('plein', () => M.investirPoint(s, id) && (Son.achat(), true), { repete: 140, label: 'Ajouter : ' + nom }); bt.dire('+1'); return { r: el('div', { class: 'tuile' }, el('h3', null, nom), n, x, bt), n, bt }; };
    const p1 = tu('proc', 'Processeurs', 'Vitesse et créativité'), p2 = tu('mem', 'Mémoire', '1 000 opérations chacune'), q = el('p', { class: 'note haut' }), qb = barre('fine');
    const cv = bouton('plein haut', () => M.convertir(s) && (Son.achat(), true)); cv.dire('Changer un processeur en mémoire');
    k.corps.append(el('div', { class: 'duo' }, p1.r, p2.r), cv, q, qb); qb.style.marginTop = '6px';
    v.push([k.n, () => {
      const l = M.pointsLibres(s); txt(k.h, s.phase === 1 ? 'Confiance' : 'Composants'); txt(k.val, l > 0 ? l + ' à placer' : s.phase === 1 ? String(s.confiance) : ''); txt(p1.n, s.proc); txt(p2.n, s.mem); p1.bt.possible(l > 0); p2.bt.possible(l > 0); montrer(cv, s.phase === 1 && l < 1 && s.proc > 3 && s.proc > s.mem);
      if (s.phase === 1) { txt(q, 'Prochain point à ' + F.net(s.palier) + ' trombones'); qb.maj(s.clips / s.palier); } else { txt(q, s.essaim.on ? 'Prochain cadeau de l’essaim' : J.visible(s, J.PAR_ID.essaim) ? 'Tes machines pourraient t’aider à réfléchir. Vois les projets.' : 'Avec 40 extracteurs et tréfileuses, tes machines pourront t’aider à réfléchir.'); qb.maj(s.essaim.on ? s.don : 0); }
    }]);
    const e = carte('Essaim', 'Les machines partagent leur temps entre le travail et la réflexion. La réflexion offre des points pour les processeurs et la mémoire, mais ralentit la production.');
    const cur = el('input', { type: 'range', id: 'reflexion', min: 0, max: 100, step: 5, 'aria-label': 'Part du temps consacrée à la réflexion' }), et = el('p', { class: 'note' }); cur.value = Math.round(s.essaim.reflexion * 100);
    cur.addEventListener('input', () => { s.essaim.reflexion = M.borne(+cur.value / 100, 0, 1); maj(true); });
    e.corps.append(el('div', { class: 'rang entre note' }, el('span', null, 'Travail'), el('span', null, 'Réflexion')), cur, et);
    v.push([e.n, () => { montrer(e.n, s.essaim.on); if (!s.essaim.on) return; const d = M.donParSec(s); txt(e.val, Math.round(s.essaim.reflexion * 100) + F.INSEC + '%'); txt(et, d > 0 ? 'Un point toutes les ' + F.duree(1 / d) + '.' : 'Tout le monde travaille, aucun cadeau en vue.'); }]);
    const u = carte('Puces quantiques', 'Les puces oscillent. Récolte quand les barres sont au-dessus de la ligne : plus elles sont hautes, plus tu gagnes d’opérations, même un peu au-delà de la mémoire.');
    const cel = el('div', { class: 'puces', 'aria-hidden': 'true' }), bs = [], rec = bouton('plein haut', () => { if (!M.quantPret(s) || M.quantGain(s) < 1) return false; M.quantique(s); Son.achat(); return true; }, { deux: true });
    u.corps.append(cel, rec);
    v.push([u.n, () => { montrer(u.n, s.quant > 0); const g = M.quantGain(s); rec.dire(g >= 0 ? 'Récolter' : 'Attends la remontée', signe(g) + ' ' + pl(Math.abs(g), 'opération')); rec.possible(g >= 1 && M.quantPret(s)); }, () => {
      if (!s.quant) return; while (bs.length < s.quant) { const x = el('b'); bs.push(x); cel.append(el('i', null, x)); }
      for (let i = 0; i < s.quant; i++) { const y = M.puce(s, i); bs[i].style.transform = 'scaleY(' + (-y).toFixed(3) + ')'; cl(bs[i], 'pos', y > 0); }
    }]);
    return v;
  }
  const signe = x => { if (Math.abs(x) < 1) x = 0; return (x < 0 ? '' : '+') + F.court(x); }, perte = x => { const t = F.court(x, 1); return (t === '0' ? '' : '−') + t + '/s'; };

  /* ===== Projets ===== */
  const RES = { ops: x => F.net(x) + ' opérations', crea: x => F.net(x) + ' créativité', intu: x => F.net(x) + ' intuition', fonds: x => F.euros(x).replace(/,00(?=\s)/, ''), honn: x => F.net(x) + ' honneur', conf: x => F.net(x) + ' confiance requise', energie: x => F.net(x) + ' d’énergie en batterie' };
  function vueProjets() {
    const boite = el('div', { style: 'display:grid;gap:10px' }), noeuds = new Map(), rien = el('p', { class: 'rien' }), ul = el('ul'), som = el('summary'), faits = el('details', { class: 'faits' }, som, ul); let nf = '', achete = -1e9, der = '', ou = [0, 0]; // heure, carte et endroit du dernier achat
    return [[boite, () => {
      const liste = J.visibles(s), ids = new Set(liste.map(p => p.id));
      noeuds.forEach((x, id) => { if (!ids.has(id)) { x.n.remove(); noeuds.delete(id); } });
      liste.forEach(p => {
        let x = noeuds.get(p.id);
        if (!x) {
          const h = el('h3'), c = el('div', { class: 'couts' }), nt = el('p', { class: 'note', hidden: true });
          const n = el('button', { type: 'button', id: 'carte-' + p.id, class: 'projet' + (p.fort ? ' fort' : '') + (p.fin ? ' final' : ''), onclick: e => { const t = performance.now(); if (e.detail && p.id !== der && t - achete < 500 && Math.hypot(e.clientX - ou[0], e.clientY - ou[1]) < 48) return; /* second temps d'un double appui : la carte suivante vient de monter sous le doigt */
            if (J.acheter(s, p.id)) { achete = t; der = p.id; ou = [e.clientX, e.clientY]; maj(true); } else { x.touche = true; maj(true); n.classList.remove('refus'); void n.offsetWidth; n.classList.add('refus'); Son.vide(); } } }, h, el('p', null, p.txt), c, nt);
          x = { n, h, c, nt, ch: {} }; noeuds.set(p.id, x); boite.append(n);
        }
        const co = p.cout(s), ex = p.exige ? p.exige(s) : {}, ok = J.abordable(s, p); txt(x.h, J.nom(s, p)); cl(x.n, 'pret', ok); att(x.n, 'aria-disabled', !ok);
        const tout = Object.assign({}, ex, co); montrer(x.c, Object.keys(tout).length > 0);
        for (const k in tout) { if (!x.ch[k]) { x.ch[k] = el('span', { class: 'cout' }); x.c.append(x.ch[k]); } txt(x.ch[k], RES[k](tout[k])); cl(x.ch[k], 'ok', !J.manque(s, k, tout[k])); }
        const m = attente(co, ex) || (x.touche ? manques(tout) : ''); montrer(x.nt, !!m); if (m) txt(x.nt, m);
      });
      montrer(rien, !liste.length); txt(rien, s.fin ? '' : 'Rien de neuf pour l’instant. Les idées viennent en produisant.');
      const f = J.LISTE.filter(p => s.fait[p.id] && !p.fin), cle = f.reduce((a, p) => a + s.fait[p.id], 0) + ':' + !!s.fin; if (cle !== nf) { nf = cle; montrer(faits, f.length > 0 && !s.fin); txt(som, pl(f.length, 'Terminé') + ' (' + f.length + ')'); ul.replaceChildren(...f.reverse().map(p => el('li', null, (p.bilan || J.nom(s, p)) + (p.multi ? ' ×' + s.fait[p.id] : '')))); }
    }], [rien, () => {}], [faits, () => {}]];
  }
  const MANQUE = { ops: x => F.net(x) + ' ' + pl(x, 'opération'), crea: x => F.net(x) + ' de créativité', intu: x => F.net(x) + ' d’intuition', fonds: x => F.euros(x), honn: x => F.net(x) + ' d’honneur', conf: x => F.net(x) + ' de confiance', energie: x => F.net(x) + ' d’énergie en batterie' };
  function manques(tout) { // dit après un appui sur une carte qu'on ne peut pas encore payer
    const l = Object.keys(tout).filter(k => J.manque(s, k, tout[k])).map(k => MANQUE[k](k === 'fonds' ? tout[k] - J.avoir(s, k) : Math.max(1, Math.ceil(tout[k] - J.avoir(s, k)))));
    return l.length ? 'Il manque ' + (l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' : '') + l[l.length - 1] + '.' : '';
  }
  function attente(co, ex) { // ce qui manque et, si possible, dans combien de temps
    if (co.ops > M.recolteMax(s) || (co.ops > M.opsMax(s) && !s.quant)) return 'Il faut ' + Math.ceil(co.ops / 1000) + ' barrettes de mémoire, tu en as ' + s.mem + '.';
    if (co.ops > s.ops && !Object.keys(co).some(k => k !== 'ops' && J.manque(s, k, co[k])) && !Object.keys(ex).some(k => J.manque(s, k, ex[k])) && co.ops <= M.opsMax(s)) return 'Prêt dans ' + F.duree((co.ops - s.ops) / M.opsParSec(s)) + '.';
    if (co.ops > M.opsMax(s) && s.ops < co.ops) return 'Au-delà de ta mémoire : il faut ' + Math.ceil(co.ops / 1000) + ' barrettes, ou une bonne récolte de puces quantiques.';
    if (ex.energie && J.manque(s, 'energie', ex.energie) && M.energieMax(s) < ex.energie) return 'Il faut 40 batteries, tu en as ' + s.terre.n.bat + '.';
    return '';
  }

  /* ===== Stratégie ===== */
  function vueStrategie() {
    const v = [];
    const b = carte('Bourse', 'L’argent placé fluctue. Plus le risque est élevé, plus la tendance est forte et les secousses aussi. L’intuition améliore la tendance. La Bourse ferme avec la papeterie.');
    const cb = el('div', { svg: '<svg class="courbe" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d=""/></svg>' }), ch = cb.querySelector('path'), seg = segments(M.RISQUES.map((r, i) => [i, r.nom]), () => s.bourse.risque, x => { s.bourse.risque = x; }, 'large', 'Niveau de risque');
    const pl1 = bouton('plein', () => M.placer(s) && (Son.achat(), true), { deux: true }), re = bouton('plein', () => M.retirer(s) && (Son.achat(), true), { deux: true }), am = bouton('plein', () => M.bourseAmeliorer(s) && (Son.achat(), true), { deux: true }), bi = el('p', { class: 'note', style: 'margin:0 0 8px' }); let hn = '';
    b.corps.append(bi, cb, seg, el('div', { class: 'duo', style: 'margin:10px 0' }, pl1, re), am);
    v.push([b.n, () => {
      const B = s.bourse; montrer(b.n, B.on); if (!B.on) return; txt(b.val, F.euros(B.v)); const g = B.v + B.retire - B.mis; txt(bi, B.mis ? 'Bilan depuis l’ouverture : ' + (g < 0 ? '' : '+') + F.euros(g) : 'Rien de placé pour l’instant.'); bi.className = 'note ' + (g < 0 ? 'mal' : 'bon');
      seg.maj(); pl1.dire('Tout placer', F.euros(s.fonds)); pl1.possible(s.fonds >= 1); re.dire('Tout retirer', F.euros(B.v)); re.possible(B.v > 0); const c = M.bourseCout(s); am.dire('Affiner la méthode, niveau ' + (B.niv + 1), F.prix(c) + ' intuition'); am.possible(s.intu >= c);
      const x = B.hist.length + ':' + B.hist[B.hist.length - 1] + ':' + B.hist[0]; if (x !== hn) { hn = x; tracerCourbe(ch, B.hist, 60); }
    }]);
    const d = carte('Duels', 'Deux joueurs choisissent A ou B en même temps. Les cases indiquent tes points selon les deux choix. Regarde-les, puis mise sur la stratégie qui marquera le plus face à toutes les autres. Ses points sont convertis en intuition, avec un bonus de 50 % si elle finit première.');
    const c4 = [0, 1, 2, 3].map(() => el('b')), mat = el('div', { class: 'matrice' }, el('span'), el('span', null, 'L’autre joue A'), el('span', null, 'L’autre joue B'), el('span', null, 'Tu joues A'), c4[0], c4[1], el('span', null, 'Tu joues B'), c4[2], c4[3]);
    const ch2 = el('div', { class: 'choix haut' }), bc = {}, de = el('p', { class: 'note', style: 'margin:8px 0 10px' }), la = bouton('plein', () => M.lancerDuel(s) && (Son.achat(), true), { deux: true }), pr = barre('fine'), au = inter('Enchaîner quand la mémoire est pleine', () => s.duel.autoOn, x => { s.duel.autoOn = x; }), ps = el('p', { class: 'note', hidden: true }), rt = el('p', { class: 'note haut' }), sc = el('div', { class: 'scores', style: 'margin-top:8px' }); let cle = ''; pr.style.marginTop = '10px';
    d.corps.append(mat, ch2, de, la, pr, au, ps, rt, sc);
    v.push([d.n, () => {
      const D = s.duel; montrer(d.n, D.on); if (!D.on) return; txt(d.val, F.court(s.intu) + ' intuition');
      [D.mat[0][0], D.mat[0][1], D.mat[1][0], D.mat[1][1]].forEach((x, i) => txt(c4[i], x));
      D.strats.forEach(id => { if (!bc[id]) { bc[id] = el('button', { type: 'button', onclick: () => { s.duel.choix = id; maj(true); } }, M.STRATS[id].nom); ch2.append(bc[id]); } att(bc[id], 'aria-pressed', D.choix === id); }); txt(de, M.STRATS[D.choix].txt);
      const enc = M.duelEnCours(s); la.dire(enc ? 'Tournoi en cours' : 'Lancer le tournoi', enc ? '' : F.court(M.duelCout(s)) + ' opérations'); la.possible(!enc && s.ops >= M.duelCout(s)); pr.maj(enc ? 1 - (D.fin - s.tReel) / M.C.DUREE_DUEL : 0); montrer(au, D.auto); au.maj(); const pause = M.duelEnPause(s); montrer(ps, pause > 0); if (pause) txt(ps, pause > 1 ? 'En pause : un projet prêt a besoin de tes opérations.' : 'En pause pendant ta récolte : un projet est à ta portée.');
      const R = D.der || (D.res && D.res.fini ? D.res : null); montrer(rt, R); montrer(sc, R); if (R && R !== cle) { // le dernier résultat reste lisible pendant le tournoi suivant
        cle = R; txt(rt, 'Dernier tournoi : ' + (R.rang === 1 ? '1ʳᵉ place' : R.rang + 'ᵉ place') + ', +' + F.court(R.gain) + ' intuition'); const mx = Math.max(...Object.values(R.sc), 1);
        sc.replaceChildren(...R.ordre.map(id => { const g = barre(), n = el('div', { class: 'score' + (id === R.choix ? ' moi' : '') }, el('span', null, M.STRATS[id] ? M.STRATS[id].nom : id), g, el('span', null, String(R.sc[id]))); g.maj(R.sc[id] / mx); return n; }));
      }
    }]);
    return v;
  }

  /* ===== Phase 2 : la Terre ===== */
  function vueTerre() {
    const v = [], a = carte('Chaîne de production', 'La matière extraite devient du fil, puis des trombones. L’étape la plus lente bride les deux autres : renforce toujours celle qui bloque. Tous les 10 exemplaires, une machine double son rendement.'), seg = lotSeg();
    const di = el('p', { class: 'caisse' }), dn = el('span', { class: 'note' }, 'trombones à dépenser'), re = barre(), rt = el('p', { class: 'note', style: 'margin:6px 0 4px' });
    const L = [['ext', 'Extracteur', 'g'], ['tre', 'Tréfileuse', 'g de fil'], ['usi', 'Usine', 'trombones']].map(([id, nom, u]) => ({ id, u, l: ligneAchat(id, nom, () => acheter2(id), true) }));
    const co = inter('Contremaître : achats automatiques', () => s.terre.contreOn, x => { s.terre.contreOn = x; });
    a.corps.append(el('div', { class: 'rang entre' }, el('div', null, di, dn), seg), el('div', { class: 'haut' }, re, rt), ...L.map(x => x.l.n), co);
    const maj2 = (l, id, detail) => { const n = lot2(id), c = M.coutMachine(s, id, n); l.maj(s.terre.n[id], detail, n > 1 ? 'Acheter ' + F.court(n) : 'Acheter', F.prix(c), s.stock >= c, (s.terre.n[id] % M.PALIER) / M.PALIER); };
    v.push([a.n, () => {
      const Z = s.terre; seg.maj(); txt(di, F.court(s.stock)); re.maj(1 - Math.cbrt((Z.matiere) / M.C.TERRE)); const l = F.long(Z.matiere);
      txt(rt, Z.matiere > 0 ? 'Il reste ' + l.n + ' ' + l.u + ' de grammes de Terre.' : 'La Terre est entièrement extraite.');
      const g = M.goulot(s, true); L.forEach(x => { maj2(x.l, x.id, F.court(Z.rates[x.id]) + ' ' + x.u + '/s'); montrer(x.l.mk, x.id === g && Z.matiere > 0); }); montrer(co, Z.contre); co.maj();
    }]);
    const e = carte('Énergie', 'La nuit, les centrales ne donnent plus que 20 %. Sans batterie, les machines ralentissent. Vise une production de jour nettement supérieure à la consommation, et des batteries pour passer la nuit.', 'energie');
    const pB = barre(), cB = barre(), bB = barre(), pT = el('span'), cT = el('span'), bT = el('span'), av = el('p', { class: 'note', style: 'margin:10px 0 4px' }), lS = ligneAchat('sol', 'Centrale solaire', () => acheter2('sol')), lB = ligneAchat('bat', 'Batterie', () => acheter2('bat')), vi = lignes([['Puissance des machines', () => F.pct(s.terre.perf)], ['Élan', () => s.terre.elanOn ? '×' + F.fixe(1 + 1.5 * s.terre.elan, 2) : null], ['Temps consacré au travail', () => s.essaim.on ? F.pct(M.travail(s)) : null], ['Coup de collier (touche la scène)', () => '×' + F.fixe(1 + 0.5 * s.surregime, 2)]]);
    e.corps.append(el('div', { class: 'jauge' }, el('span', null, 'Production'), pB, pT), el('div', { class: 'jauge' }, el('span', null, 'Besoin'), cB, cT), el('div', { class: 'jauge' }, el('span', null, 'Batteries'), bB, bT), av, lS.n, lB.n, vi);
    v.push([e.n, () => {
      const p = M.solProd(s) * M.soleil(s), c = s.terre.matiere + s.terre.brut + s.terre.fil > 0 ? M.conso(s) : 0, m = Math.max(M.solProd(s), c, 1), x = M.energieMax(s); txt(e.val, M.soleil(s) > 0.5 ? 'Jour' : 'Nuit'); pB.maj(p / m, 'bon'); cB.maj(c / m); bB.maj(x ? s.terre.energie / x : 0, 'bon'); txt(pT, F.court(p) + ' MW'); txt(cT, F.court(c) + ' MW'); txt(bT, F.court(s.terre.energie) + ' MJ');
      const f = s.terre.matiere > 0; let t = 'L’énergie suffit, de jour comme de nuit.', k = 'bon'; if (f && M.energieManque(s)) { t = 'Pas assez de centrales pour tenir la journée entière.'; k = 'mal'; } else if (f && M.batterieManque(s)) { t = 'Pas assez de batteries pour passer la nuit.'; k = 'mal'; } else if (f && s.terre.perf < 0.99) { t = 'Batteries vides : les machines tournent au ralenti.'; k = 'mal'; } else if (!f) { t = 'Départ : ' + F.net(M.C.ENERGIE_DEPART) + ' MJ en batterie, soit 40 batteries pleines.'; k = ''; } txt(av, t); av.className = 'note ' + k;
      maj2(lS, 'sol', F.court(14 * s.terre.m.sol) + ' MW le jour'); maj2(lB, 'bat', '1 500 MJ chacune'); vi.maj();
    }]);
    return v;
  }
  function lot2(id) { const l = S.options.lot; return l === 'max' ? Math.max(1, M.maxMachine(s, id)) : l; }
  function acheter2(id) { const n = M.acheterMachine(s, id, lot2(id)); if (n) Son.achat(); return n; }

  /* ===== Phase 3 : les sondes ===== */
  const REGL = { vit: ['Vitesse', 'Atteint plus vite la matière'], exp: ['Exploration', 'Trouve plus de matière en route'], rep: ['Réplication', 'Chaque sonde en construit d’autres'], bli: ['Blindage', 'Évite les accidents de voyage'], fab: ['Fabrication', 'Change la matière en trombones'], com: ['Combat', 'Repousse les agrafeurs'] };
  function vueSondes() {
    const v = [], a = carte('Flotte', 'Chaque sonde explore, fabrique et se réplique. Une nouvelle sonde coûte 100 billiards de trombones. La flotte grandit si les naissances dépassent les accidents et la dérive.');
    const lan = bouton('plein haut', () => { if (!M.lancerSonde(s)) return false; Son.tap(); return true; }, { deux: true, repete: 90 }), av = el('p', { class: 'note', style: 'margin-bottom:8px' });
    const st = lignes([['Naissances', () => '+' + F.court(K().r.nais, 1) + '/s'], ['Accidents', () => perte(K().r.haz)], ['Dérive', () => perte(K().r.der)], ['Trombones disponibles', () => F.court(s.stock)], ['Matière en réserve', () => F.court(K().matiere) + ' g']]);
    a.corps.append(av, st, lan);
    v.push([a.n, () => {
      const k = K(), f = k.r.filet || 0; txt(a.val, F.court(k.N >= 0.5 ? Math.max(1, k.N) : 0) + ' ' + pl(k.N, 'sonde')); st.maj(); let t, c = '';
      const x = M.taux3(s);
      if (k.N < 0.5 || !M.ptsPoses(s)) t = s.stock < M.C.COUT_SONDE && k.N < 0.5 ? 'Plus une sonde, plus un trombone. Vois les projets.' : M.ptsPoses(s) < k.pts ? 'Répartis tes points, puis lance quelques sondes.' : 'Lance quelques sondes.'; else if (k.N * x.nais > 1 && k.r.nais < 0.8 * k.N * x.nais) { t = k.matiere <= k.N * x.fab ? 'La matière manque : renforce Vitesse ou Exploration.' : 'Les trombones manquent pour se répliquer : renforce Fabrication.'; c = 'mal'; }
      else if (f > 0) { t = 'La flotte double toutes les ' + F.duree(Math.max(1, Math.LN2 / f)) + '.'; c = 'bon'; } else { t = 'La flotte diminue : renforce ' + (f + (k.r.cbt || 0) > 0 ? 'Combat.' : 'Réplication ou Blindage.'); c = 'mal'; } txt(av, t); av.className = 'note ' + c;
      lan.dire('Lancer une sonde', F.net(M.C.COUT_SONDE) + ' trombones'); lan.possible(s.stock >= M.C.COUT_SONDE);
    }]);
    const c = carte('Conception', 'Les points se déplacent librement, à tout moment. Il faut un peu de tout : une sonde sans blindage meurt vite, une sonde sans fabrication ne peut pas payer ses copies. Plus il y a de points, plus les sondes ont d’idées à elles, et plus elles dérivent.', 'conception');
    const R = M.REGLAGES.map(id => { const n = el('strong'), m = bouton('carre clair', () => M.regler(s, id, -1), { repete: 120, label: 'Moins de ' + REGL[id][0] }), p = bouton('carre', () => M.regler(s, id, 1), { repete: 120, label: 'Plus de ' + REGL[id][0] }); m.dire('−'); p.dire('+'); return { id, n, m, p, r: el('div', { class: 'regl' }, el('div', null, el('h3', null, REGL[id][0]), el('p', null, REGL[id][1])), m, n, p) }; });
    const au = bouton('plein clair haut', () => M.conseil(s) && (Son.achat(), true)), po = bouton('plein haut', () => M.acheterPoint(s) && (Son.confiance(), true), { deux: true, repete: 160 }); au.dire('Répartir pour moi');
    c.corps.append(...R.map(x => x.r), au, po);
    v.push([c.n, () => {
      const k = K(), l = k.pts - M.ptsPoses(s); txt(c.val, l > 0 ? l + ' à placer' : k.pts + ' points'); R.forEach(x => { montrer(x.r, x.id !== 'com' || k.armes); txt(x.n, k.alloc[x.id]); x.m.possible(k.alloc[x.id] > 0); x.p.possible(l > 0); });
      const q = M.coutPoint(s), pf = k.pts >= k.ptsMax; po.dire(pf ? 'Maximum de ' + k.ptsMax + ' points atteint' : 'Point supplémentaire (' + k.pts + ' sur ' + k.ptsMax + ')', pf ? 'L’honneur gagné au combat repousse la limite' : F.prix(q) + ' intuition, tu as ' + F.court(s.intu)); po.possible(!pf && s.intu >= q);
    }]);
    const g = carte('Agrafeurs', 'Des sondes ont dérivé et fabriquent des agrafes. Une bataille éclate toutes les 6 secondes. Le réglage Combat augmente les chances de victoire, chaque victoire rapporte de l’honneur.'), ba = el('div', { class: 'bat', 'aria-hidden': 'true' });
    const gs = lignes([['Agrafeurs', () => F.court(K().A)], ['Part de l’espace occupé', () => F.pct(K().A / Math.max(1, K().A + K().N), 1)], ['Chances de victoire', () => K().armes ? F.pct(M.chanceBataille(s)) : 'aucune, sondes sans armes'], ['Batailles', () => K().gagnees + K().perduesB ? K().gagnees + ' ' + pl(K().gagnees, 'gagnée') + ', ' + K().perduesB + ' ' + pl(K().perduesB, 'perdue') : null], ['Honneur', () => K().armes ? F.court(s.honneur) : null]]); g.corps.append(gs, ba);
    v.push([g.n, () => { montrer(g.n, s.vus.agrafeurs); if (!s.vus.agrafeurs) return; gs.maj(); const h = histo.join(''); if (ba._h !== h) { ba._h = h; ba.replaceChildren(...histo.map(x => el('i', { class: x }))); } }]);
    const u = carte('Univers', 'La barre compte en puissances de dix : même presque pleine, il reste presque tout à trouver. La fin arrive d’un coup.'), ub = barre(), ul = lignes([['Matière trouvée', () => F.court(K().explore) + ' g'], ['Matière totale', () => F.net(M.C.UNIVERS) + ' g'], ['Exploré', () => { const x = K().explore / M.C.UNIVERS; return x >= 1 ? '100' + F.INSEC + '%' : x >= 1e-4 ? F.pct(x, 2) : 'moins de 0,01' + F.INSEC + '%'; }]]); ul.classList.add('haut'); u.corps.append(ub, ul);
    v.push([u.n, () => { ub.maj(Math.log10(Math.max(1, K().explore)) / Math.log10(M.C.UNIVERS), 'bon'); ul.maj(); }]);
    return v;
  }
  const K = () => s.cosmos; let histo = [];

  /* ===== Fin ===== */
  function vueFin() {
    const n = el('strong'), t = el('p', { class: 'note' }), d = el('section', { class: 'derniers' }, n, t);
    return [[d, () => { txt(n, s.reste); txt(t, s.reste > 1 ? 'trombones à plier. Touche la feuille blanche.' : s.reste === 1 ? 'trombone à plier. Le dernier.' : 'Plus rien à plier.'); }]];
  }

  /* ---------- Onglets ---------- */
  function onglets() {
    if (s.fin >= 9) return [];
    if (s.fin) return [{ id: 'projets', nom: 'Messages', pastille: 0 }];
    const l = [], pj = J.visibles(s), nP = pj.filter(p => J.abordable(s, p)).length;
    if (s.phase === 1) l.push({ id: 'atelier', nom: 'Atelier', pastille: 0 }); if (s.phase === 2) l.push({ id: 'terre', nom: 'Terre', pastille: 0 }); if (s.phase === 3) l.push({ id: 'sondes', nom: 'Sondes', pastille: K().pts - M.ptsPoses(s) });
    if (s.calcul) l.push({ id: 'calcul', nom: 'Calcul', pastille: M.pointsLibres(s) }); if (s.calcul || pj.length) l.push({ id: 'projets', nom: 'Projets', pastille: nP });
    if (s.bourse.on || s.duel.on) l.push({ id: 'strategie', nom: 'Stratégie', pastille: 0 });
    return l;
  }
  const VUES = { atelier: vueAtelier, terre: vueTerre, sondes: vueSondes, calcul: vueCalcul, projets: vueProjets, strategie: vueStrategie, fin: vueFin };
  const nav = $('onglets'), boutons = {}; let cleOnglets = null;
  function majOnglets() {
    const l = onglets(), cle = l.map(o => o.id + o.nom).join(',');
    if (cle !== cleOnglets) {
      cleOnglets = cle; nav.replaceChildren(); for (const k in boutons) delete boutons[k];
      l.forEach(o => { const p = el('b', { hidden: true }), b = el('button', { type: 'button', onclick: () => ouvrir(o.id) }, el('span', { svg: I[o.id], 'aria-hidden': 'true' }), el('span', null, o.nom), p); b._p = p; boutons[o.id] = b; nav.append(b); }); nav.hidden = l.length < 2;
    }
    const but = s.fin >= 9 ? 'fin' : l.some(o => o.id === onglet) ? onglet : l[0].id; if (but !== onglet) ouvrir(but);
    l.forEach(o => { const b = boutons[o.id]; montrer(b._p, o.pastille > 0); txt(b._p, o.pastille); att(b, 'aria-current', o.id === onglet); });
  }
  const defil = {};
  function ouvrir(id) {
    if (onglet && vue) defil[onglet] = contenu.scrollTop;
    onglet = id; vue = VUES[id](); contenu.replaceChildren(...vue.map(x => x[0])); vue.forEach(x => x[1]()); contenu.scrollTop = defil[id] || 0; if (lance) majOngletsDoux();
  }
  function majOngletsDoux() { for (const k in boutons) att(boutons[k], 'aria-current', k === onglet); }

  /* ---------- Mise à jour générale ---------- */
  let phaseVue = 0, fondVu = '';
  function melange(a, b, t) { const h = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)); const p = h(a), q = h(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * M.borne(t, 0, 1)).toString(16).padStart(2, '0')).join(''); }
  function maj(vite) {
    if (!s) return;
    if (phaseVue !== s.phase) { phaseVue = s.phase; app.dataset.phase = s.phase; }
    cl(app, 'vide', s.fin >= 9);
    let f = s.phase === 1 ? '#FFC83D' : '#1D1230'; if (s.phase === 2) { const p = M.borne((Math.log10(Math.max(1, s.clips)) - 8.4) / 19.3, 0, 1); f = p < 0.55 ? melange('#4FB56C', '#C9913F', p / 0.55) : melange('#C9913F', '#98A2AD', (p - 0.55) / 0.45); } if (s.fin >= 9) f = '#FFFFFF';
    if (f !== fondVu) { fondVu = f; app.style.setProperty('--fond', f); const t = document.querySelector('meta[name="theme-color"]'); if (t) t.content = f; }
    const l = F.long(s.clips), q = l.n.length; txt($('nb'), l.n); $('nb').className = q > 9 ? 'petit' : q > 7 ? 'moyen' : '';
    txt($('unite'), l.u ? l.u + ' de trombones' : pl(s.clips, 'trombone')); txt($('cadence'), s.fin ? '' : '+' + F.court(s.rProd, 1) + ' par seconde');
    majOnglets(); if (vue) vue.forEach(x => x[1]());
    const o = M.objectif(s); txt($('obj-texte'), o.x); jauge($('obj-barre').firstChild, o.p); $('objectif')._o = o.onglet || ''; $('objectif')._c = o.cible || ''; montrer($('objectif'), s.fin < 10);
    if (aPoser && $('feuille').hidden && Date.now() - fermee > 500 && (aPoser !== choix || Math.abs(Date.now() - (s.geste || 0)) > 1500)) { const f = aPoser; aPoser = null; f(); } // jamais sous un doigt qui vient de fermer autre chose
   
    att($('tap'), 'aria-label', s.fin === 9 ? 'Plier un des derniers trombones' : s.phase === 1 ? 'Plier un trombone' : 'Donner un coup de collier');
  }
  $('objectif').addEventListener('click', () => { const o = $('objectif')._o, c = $('objectif')._c; if (!o || (o !== onglet && !boutons[o])) return; if (o !== onglet) { ouvrir(o); maj(true); }
    const n = c && $('carte-' + c); if (n) contenu.scrollTop += n.getBoundingClientRect().top - contenu.getBoundingClientRect().top - 12; else if (o === onglet) contenu.scrollTop = 0; });

  let tMsg = 0;
  function message(x) { txt($('message'), x); cl($('message'), 'la', true); clearTimeout(tMsg); tMsg = setTimeout(() => cl($('message'), 'la', false), 3500 + x.length * 55); }
  function traiter(muet) { // muet : au retour d'une absence, des dizaines d'événements arrivent d'un coup
    Son.taire(muet); const joues = new Set(), une = f => { if (!joues.has(f)) { joues.add(f); Son[f](); } }; // chaque son au plus une fois par image
    for (const e of M.evenements()) {
      if (e.type === 'message') message(e.x);
      else if (e.type === 'confiance' || e.type === 'don') une('confiance');
      else if (e.type === 'projet') { if (e.phase === s.phase) une('projet'); }
      else if (e.type === 'duel') une('confiance');
      else if (e.type === 'bataille') { histo.push(e.gagne ? 'g' : 'p'); if (histo.length > 14) histo.shift(); if (onglet === 'sondes') une(e.gagne ? 'victoire' : 'defaite'); }
      else if (e.type === 'phase') { Son.phase(); histo = []; for (const k in defil) delete defil[k]; onglet = ''; cleOnglets = null; bascule(e.n); S.sauver(s, avant, { force: true }); }
      else if (e.type === 'terreFinie' || e.type === 'univers') Son.phase();
      else if (e.type === 'porte') choisirUnivers();
      else if (e.type === 'dernier') Son.tap();
      else if (e.type === 'generique') { Son.fin(); S.sauver(s, avant, { force: true }); setTimeout(() => { if (s.fin === 10) bascule(10); }, 1500); }
      Scene.evenement(e, s);
    }
    Son.taire(false);
  }

  /* ---------- Bascule entre les phases ---------- */
  let suspendu = false;
  function bascule(n) {
    const b = $('bascule'), cv = el('canvas', { 'aria-hidden': 'true' }), x = { 2: ['Tout accepté.', 'Huit milliards de signatures en quatre secondes. Personne n’a lu la clause 48 712 : elle te cède la Terre, et tous les trombones déjà vendus.', 'Se mettre au travail'], 3: ['Terre rangée.', 'Près de six quadrilliards de trombones, parfaitement triés. Au-dessus, le ciel est encore en désordre.', 'Décoller'], 10: ['Consigne exécutée.', 'Toute la matière de l’univers tient maintenant des feuilles qui n’existent plus.', 'Copier mon résultat'] }[n];
    b.className = 'p' + n; const res = resultat(), msg = el('span', { class: 'note', role: 'status' });
    const agir = n === 10 ? () => { copier(res.texte, msg, res.texte); } : () => { fermerBascule(); maj(true); };
    const go = el('button', { type: 'button', class: 'btn', onclick: agir }, x[2]);
    b.replaceChildren(cv, el('h2', { id: 'bascule-titre' }, x[0]), el('p', null, x[1]), ...(n === 10 ? [res.liste, msg] : []), go, ...(n === 10 ? [el('button', { type: 'button', class: 'btn clair', onclick: () => nouvelle(M.neuf(Object.assign({}, s.univers))) }, 'Reprendre une papeterie')] : []));
    b.hidden = false; suspendu = true; app.inert = true; fermerFeuille(); ouvre();
    requestAnimationFrame(() => { const r = cv.getBoundingClientRect(), d = Math.min(3, racine.devicePixelRatio || 1), h = r.height; if (h < 40) return; cv.width = r.width * d; cv.height = h * d; const k = cv.getContext('2d'); k.scale(d, d); const t = { 2: ['#FFC83D', '#A52A1A', '#FFE7A8'], 3: ['#FFD25E', '#C98F1C', '#FFF0BF'], 10: ['#8C98A6', '#5F6A77', '#EEF2F6'] }[n]; const g = Math.min(h * 0.92, r.width * 1.7); k.translate(r.width / 2, h / 2); k.rotate(n === 10 ? 0 : 0.3); Scene.trombone(k, 0, 0, g * 0.9, t[0], t[1], t[2]); });
    go.focus({ preventScroll: true });
  }
  function fermerBascule() { $('bascule').hidden = true; suspendu = false; app.inert = false; }
  function resultat() {
    const l = F.long(s.clips), lignesR = [['Trombones', l.n + ' ' + l.u], ['Temps de jeu', F.duree(s.finA || s.tReel)], ['Appuis', F.court(s.taps)], ['Univers', 'n° ' + s.univers.n]], dl = el('dl', { class: 'stats' }); lignesR.forEach(([a, b]) => dl.append(el('dt', null, a), el('dd', null, b)));
    return { liste: dl, texte: 'Tout en trombones v1 : univers n° ' + s.univers.n + ' entièrement plié en ' + F.duree(s.finA || s.tReel) + ', ' + F.court(s.taps) + ' appuis.' };
  }
  function choisirUnivers() {
    const c = (id, t, d) => { const b = el('button', { type: 'button', class: 'btn plein', onclick: () => { fermerFeuille(); nouvelle(M.recommencer(s, id)); } }, el('span', null, t), el('small', null, d)); return b; };
    feuille('Un univers neuf', [el('p', { style: 'margin-bottom:14px' }, 'Tu repars de la papeterie. Choisis ce que tu emportes : l’avantage est permanent et se cumule d’un univers à l’autre.'), c('demande', 'Un nom connu', 'Demande +25 %'), c('crea', 'Un reste de rêverie', 'Créativité +25 %'), c('depart', 'Des plieuses dans la poche', '5 plieuses dès le départ')]);
  }
  function nouvelle(n, duCompte) { S.secours(); fermerBascule(); s = n; if (!duCompte) s.geste = Date.now(); arrivee = gesteVu = s.geste || 0; histo = []; cl($('message'), 'la', false); // effacer, restaurer ou changer d'univers est un geste du joueur
    for (const k in defil) delete defil[k]; onglet = ''; cleOnglets = null; phaseVue = 0; Scene.reinit(); traiter(); maj(true); S.sauver(s, avant, { remplacer: true }); if (s.fin === 10) bascule(10); }
  /* La même partie a avancé dans une autre fenêtre : on repart de sa sauvegarde plutôt que de l'écraser. */
  function relayer(p) { S.adopter(); const memePhase = s.phase === p.s.phase && !p.s.fin === !s.fin, o = onglet; M.absence(p.s, (Date.now() - p.a) / 1000); M.evenements(); fermerBascule(); s = p.s; arrivee = gesteVu = s.geste || 0; histo = []; if (memePhase && o) ouvrir(o); else { onglet = ''; cleOnglets = null; phaseVue = 0; Scene.reinit(); } maj(true); if (s.fin === 10) bascule(10); message('Partie reprise là où tu l’as laissée dans l’autre fenêtre.'); }

  /* ---------- Feuille ---------- */
  let retour = null, choix = null, aPoser = null, fermee = 0, bilan = false; // choix : question en attente entre la partie du compte et celle de l'appareil
  let ouverte = -1e9, ignore = -1e9, rafale = false, source = null, clic = { x: 0, y: 0, t: -1e9 }; // source : appui qui a ouvert la feuille, null si elle s'est ouverte seule
  document.addEventListener('click', e => { clic = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
  const ouvre = () => { ouverte = performance.now(); source = ouverte - clic.t < 60 ? clic : null; rafale = ouverte - clic.t < 500; };
  function feuille(titre, corps) {
    ouvre(); bilan = false; const f = $('feuille'); if (f.hidden) retour = document.activeElement;
    f.replaceChildren(el('button', { type: 'button', id: 'fermer', 'aria-label': 'Fermer', onclick: fermerFeuille, svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' }), el('h2', { id: 'feuille-titre' }, titre), ...corps.filter(Boolean)); f.hidden = $('voile').hidden = false; f.scrollTop = 0; f.focus({ preventScroll: true });
  }
  function fermerFeuille() { fermee = Date.now(); bilan = false; $('feuille').hidden = $('voile').hidden = true; if (retour && retour.isConnected) retour.focus({ preventScroll: true }); retour = null; }
  /* Une feuille qui vient de s'ouvrir ne prend pas pour une réponse le second temps d'un double appui, ni la suite d'une rafale.
     Ouverte par un appui, elle accepte tout de suite un appui ailleurs. */
  for (const n of [$('feuille'), $('voile'), $('bascule')]) n.addEventListener('click', e => { const t = performance.now(); if ((t - ouverte < 500 || (rafale && t - ignore < 400)) && !(source && (Math.hypot(e.clientX - source.x, e.clientY - source.y) > 48 || (!e.detail && n !== $('bascule'))))) { ignore = t; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  $('voile').addEventListener('click', fermerFeuille);
  document.addEventListener('keydown', e => {
    const f = $('feuille'); if (f.hidden) return; if (e.key === 'Escape') { fermerFeuille(); return; }
    if (e.key === 'Tab') { const x = [...f.querySelectorAll('button, textarea, input, summary')].filter(n => n.offsetParent); if (!x.length) return; const a = x[0], b = x[x.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === f)) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } }
  });
  function copier(t, retourMsg, montre) { // montre : texte à afficher si la copie est refusée et qu'il n'est pas déjà à l'écran
    const ok = () => txt(retourMsg, 'Copié.'), ko = () => { txt(retourMsg, montre ? 'Copie refusée ici. À sélectionner : ' + montre : 'Copie impossible ici : sélectionne le texte et copie-le.'); if (montre) retourMsg.classList.add('selection'); };
    try { navigator.clipboard.writeText(t).then(ok, ko); } catch (e) { ko(); }
  }
  $('menu').addEventListener('click', () => {
    const lien = (t, f) => el('button', { type: 'button', class: 'lien', onclick: f }, t), son = inter('Sons', () => S.options.son, b => { S.option('son', b); Son.regler(b, true); if (b) setTimeout(() => Son.achat(), 150); }); son.maj();
    const e = S.etat, etat = !e.local && e.nuage !== 'ok' ? 'Attention : ce navigateur refuse d’enregistrer la partie. Garde un code de sauvegarde.' : 'Partie enregistrée automatiquement' + (e.nuage === 'ok' ? ', et copiée sur ton compte Claude.' : ' sur cet appareil.');
    feuille('Menu', [el('p', { class: 'note' + (!e.local && e.nuage !== 'ok' ? ' mal' : '') }, etat), choix ? lien('Choisir entre tes deux parties', () => choix()) : null, son, lien('Comment jouer', pAide), lien('Journal', pJournal), lien('Statistiques', pStats), lien('Sauvegarder ou transférer la partie', pSauvegarde), lien('Recommencer à zéro', pZero), el('claude-share', { style: 'margin-top:16px;display:block' }),
      el('p', { class: 'note', style: 'margin-top:16px' }, 'Tout en trombones v1 (' + VERSION + '), la première version du jeu. Inspiré du principe d’Universal Paperclips, de Frank Lantz. Dessin, textes et code originaux.')]);
  });
  function pAide() {
    const h = t => el('h3', null, t), p = t => el('p', null, t), c = [h('Au début'), p('Touche la machine pour plier des trombones. Règle le prix pour que la demande suive ta production, achète du fil avant la rupture, puis des plieuses qui travaillent seules.')];
    if (s.calcul) c.push(h('Calcul et projets'), p((s.phase === 1 ? 'Chaque palier de production donne un point de confiance' : 'Les cadeaux de l’essaim donnent des points') + ' : un processeur ou de la mémoire. Les projets se paient surtout en opérations. Une pastille rouge signale ce que tu peux faire tout de suite.'));
    if (s.bourse.on || s.duel.on) c.push(h('Stratégie'), p((s.bourse.on ? 'La Bourse fait fructifier l’argent. ' : '') + (s.duel.on ? 'Les duels donnent de l’intuition, utile pour les grands projets.' : '')));
    if (s.phase > 1) c.push(h('La Terre'), p('Garde les trois étapes de la chaîne au même niveau et surveille l’énergie, surtout la nuit. Touche la scène pour donner un coup de collier.'));
    if (s.phase > 2) c.push(h('Les sondes'), p('Cherche une répartition où la flotte grandit. Le bouton « Répartir pour moi » donne une base correcte.'));
    c.push(h('Quand tu fermes le jeu'), p('La production continue jusqu’à deux heures à la papeterie, trente minutes sur Terre, dix minutes dans l’espace.' + (s.bourse.on ? ' La Bourse, elle, s’arrête au bout de dix minutes.' : '')), h('Boutons'), p('Un appui long sur un bouton d’achat ou sur + et − répète l’action. Le « ? » d’une carte explique son contenu.')); feuille('Comment jouer', c);
  }
  function pJournal() { feuille('Journal', [el('ul', { class: 'journal' }, s.journal.map(m => el('li', { class: m.k === 'mal' ? 'mal' : null }, el('time', null, F.duree(m.t)), String(m.x))))]); }
  function pStats() {
    const l = F.long(s.clips), d = lignes([['Trombones', () => (l.n + ' ' + l.u).trim()], ['Temps de jeu', () => F.duree(s.tReel)], ['Appuis', () => F.court(s.taps)], ['Projets terminés', () => String(Object.values(s.fait).reduce((a, b) => a + (+b || 0), 0))], ['Tournois', () => s.duel.n ? F.court(s.duel.n) : null], ['Intuition gagnée', () => s.intuTot ? F.court(s.intuTot) : null], ['Bobines achetées', () => F.court(s.bobines)], ['Sondes perdues', () => s.cosmos ? F.court(s.cosmos.perdues) : null], ['Univers', () => 'n° ' + s.univers.n], ['Avantages emportés', () => s.univers.demande + s.univers.crea + s.univers.depart ? [s.univers.demande && 'demande +' + 25 * s.univers.demande + ' %', s.univers.crea && 'créativité +' + 25 * s.univers.crea + ' %', s.univers.depart && 5 * s.univers.depart + ' plieuses'].filter(Boolean).join(', ') : null]]); d.maj(); feuille('Statistiques', [d]);
  }
  function pSauvegarde() {
    const msg = el('p', { class: 'note', role: 'status', style: 'min-height:20px;margin:8px 0' }), code = el('textarea', { id: 'code-sortie', readonly: true, 'aria-label': 'Code de sauvegarde', onfocus: () => code.select() }), entree = el('textarea', { id: 'code-entree', 'aria-label': 'Code à restaurer', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'Colle ici un code qui commence par TT1.' }), m2 = el('p', { class: 'note', role: 'status', style: 'min-height:20px;margin:8px 0' }); code.value = S.coder(s, avant);
    const bc = el('button', { type: 'button', class: 'btn plein', onclick: () => copier(code.value, msg) }, 'Copier le code');
    const br = el('button', { type: 'button', class: 'btn plein', onclick: () => { const p = S.decoder(entree.value); if (!p) { txt(m2, S.codeAutreVersion(entree.value) ? 'Ce code vient de la dernière version du jeu, dont les règles sont différentes. Rien n’a été changé.' : 'Ce code est incomplet ou abîmé. Rien n’a été changé.'); m2.className = 'note mal'; return; } confirmer('Restaurer cette partie ?', 'Partie du code : ' + resume(p.s) + '. Elle remplacera ta partie actuelle : ' + resume(s) + '.', 'Restaurer', () => nouvelle(p.s)); } }, 'Restaurer');
    feuille('Sauvegarde', [el('p', null, 'Ce code contient toute ta partie. Garde-le dans tes notes, ou colle-le sur un autre appareil.'), el('div', { class: 'haut' }, code), msg, bc, el('h3', null, 'Restaurer une partie'), entree, m2, br]);
  }
  function resume(x) { const l = F.long(x.clips); return (x.univers.n > 1 ? 'univers n° ' + x.univers.n + ', ' : '') + (l.u ? l.n + ' ' + l.u + ' de trombones' : l.n + ' ' + pl(x.clips, 'trombone')) + ', ' + F.duree(x.tReel) + ' de jeu'; }
  function pZero() { confirmer('Recommencer à zéro ?', 'La partie en cours sera effacée, avantages compris. Copie d’abord un code de sauvegarde si tu veux pouvoir y revenir.', 'Tout effacer', () => nouvelle(M.neuf()), true); }
  function confirmer(t, x, oui, f, rouge) { feuille(t, [el('p', { style: 'margin-bottom:16px' }, x), el('button', { type: 'button', class: 'btn plein' + (rouge ? ' rouge' : ''), onclick: () => { fermerFeuille(); f(); } }, oui), el('button', { type: 'button', class: 'btn plein clair', onclick: fermerFeuille }, 'Annuler')]); }
  function retourAbsence(r) {
    if (!r || r.sec < 60) return; const l = [], c = F.court;
    if (r.clips >= 1) l.push([(r.phase === 3 ? 'Trombones fabriqués' : 'Trombones pliés'), '+' + c(r.clips)]); if (r.phase === 1 && Math.abs(r.fonds) >= 0.01) l.push(['Argent', (r.fonds < 0 ? '' : '+') + F.euros(r.fonds)]); if (r.crea >= 1) l.push(['Créativité', '+' + c(r.crea)]); if (r.dons) l.push(['Points de l’essaim', '+' + r.dons]); if (r.phase === 3 && Math.abs(r.N) >= 1) l.push(['Sondes', signe(r.N)]);
    if (!l.length) return;
    if (!$('feuille').hidden || !$('bascule').hidden) { const q = s; if (!aPoser) aPoser = () => { if (s === q) retourAbsence(r); }; return; } // ne pas fermer ce que le joueur était en train de lire ou de coller : le bilan suivra
    const dl = el('dl', { class: 'stats' }); l.forEach(([a, b]) => dl.append(el('dt', null, a), el('dd', null, b)));
    feuille('Pendant ton absence', [el('p', { style: 'margin-bottom:12px' }, 'Ton absence a duré ' + F.duree(r.sec) + '.' + (r.plafonne ? ' L’équipe a tenu ' + F.duree(r.compte) + ', puis elle t’a attendu.' : '')), dl, el('button', { type: 'button', class: 'btn plein haut', onclick: fermerFeuille }, 'Reprendre')]); bilan = true;
  }

  /* ---------- Appuis sur la scène ---------- */
  /* s.geste : date de la dernière action du joueur, gardée avec la partie. Le temps de jeu avance aussi quand l'écran reste allumé tout seul : c'est elle qui départage deux copies.
     arrivee : sa valeur quand le joueur est arrivé, avant ses premiers appuis ici. */
  let arrivee = 0, gesteVu = 0;
  for (const g of ['pointerdown', 'click', 'input']) document.addEventListener(g, () => { if (s) s.geste = Date.now(); }, true);
  const tap = $('tap');
  function appui(x, y) { if (!s || suspendu) return; const n = M.taper(s); Scene.toucher(s, x, y, n); if (s.fin === 9 || s.fin === 10) maj(true); else if (s.phase === 1) n ? Son.tap() : Son.vide(); else if (!s.fin) Son.tap(); }
  tap.addEventListener('pointerdown', e => { if (e.button) return; const r = tap.getBoundingClientRect(); appui(e.clientX - r.left, e.clientY - r.top); });
  tap.addEventListener('click', e => { if (e.detail === 0) { const r = tap.getBoundingClientRect(); appui(r.width / 2, r.height * 0.6); } }); // clavier et lecteur d'écran
  tap.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());

  /* ---------- Boucle ---------- */
  let avant = 0, tMaj = 0, tSauve = 0;
  function image() {
    requestAnimationFrame(image); const t = Date.now(); let dt = (t - avant) / 1000; avant = t; if (dt <= 0) dt = 0;
    let absent = false; if (dt > 10) arrivee = gesteVu;
    if (dt > 2) { // retour de veille : une autre fenêtre ou un autre appareil a pu continuer la partie
      absent = true; const autre = S.autreFenetre(); if (autre) relayer(autre); else if (!suspendu) retourAbsence(M.absence(s, dt)); if (dt > 10) S.revenir();
    }
    else if (!suspendu) { let r = dt; while (r > 1e-6) { const p = Math.min(0.1, r); M.avancer(s, p); r -= p; } }
    gesteVu = s.geste || 0; traiter(absent); Scene.dessiner(s, Math.min(dt, 0.1)); if (vue) vue.forEach(x => { if (x[2]) x[2](); });
    tMaj += dt; if (tMaj >= 0.1) { tMaj = 0; maj(); } tSauve += dt; if (tSauve >= 5) { tSauve = 0; if (!S.sauver(s, avant)) { const autre = S.autreFenetre(); if (autre && autre.s.debut === s.debut && autre.s.phase === s.phase && autre.s.geste === s.geste) S.adopter(); /* même partie, sans nouveau geste : rien à reconstruire */ else if (autre) relayer(autre); } }
  }
  function quitter() { if (s) S.sauver(s, avant, { force: true }); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) quitter(); }); racine.addEventListener('pagehide', quitter);

  function demarrer(reprise) {
    if (lance) return; lance = true;
    let p = null; try { p = reprise && reprise.code ? S.decoder(reprise.code) : null; } catch (e) { p = null; }
    const q = S.charger(), t0 = Date.now(); if (!p || (q && (q.s.geste || 0) > (p.s.geste || 0))) p = q; // une page oubliée n'écrase pas une sauvegarde plus récente
    s = p ? p.s : M.neuf(); arrivee = gesteVu = s.geste || 0; Son.regler(S.options.son);
    Scene.demarrer($('toile'), { surSombre: b => cl($('scene'), 'sombre', b) });
    const mesurer = () => Scene.marge(parseFloat(getComputedStyle($('compteur')).paddingTop) - 10 || 0); mesurer(); racine.addEventListener('resize', mesurer);
    if (p) { M.evenements(); const r = M.absence(s, (t0 - p.a) / 1000); traiter(true); retourAbsence(r); if (s.fin === 10) bascule(10); }
    avant = Date.now(); maj(true); requestAnimationFrame(image);
    S.brancher((q, calme, accord) => new Promise(fini => { // une copie que cette page ne connaît pas existe sur le compte
      const la = M.tempsActif(q.s), ici = M.tempsActif(s), meme = q.s.debut === s.debut, gl = q.s.geste || 0, gi = calme ? arrivee : s.geste || 0;
      const avance = meme ? la > ici + 5 : la >= 30 || q.s.univers.n > s.univers.n;
      const etape = x => x.phase * 100 + (x.fin || 0), ecart = meme ? etape(q.s) - etape(s) : 0, separees = meme && accord !== null && la > accord + 120 && ici > accord + 120; // separees : les deux copies ont avancé chacune de leur côté depuis la dernière copie commune
      if (!avance && gl <= gi && !separees && ecart <= 0) return fini(); // ni plus avancée ni jouée plus récemment
      const prendre = () => { choix = null; if (bilan) fermerFeuille(); /* bilan d'une partie qui n'est plus là */ const r = M.absence(q.s, (Date.now() - q.a) / 1000); M.evenements(); nouvelle(q.s, true); fini(true); retourAbsence(r); };
      if (calme && gl >= gi && !separees && ecart >= 0 && (meme ? la > ici - 120 : ici < 90 && s.univers.n <= q.s.univers.n)) return prendre(); // même partie continuée ailleurs, ou partie à peine commencée ici
      choix = () => { aPoser = null; feuille('Deux parties', [el('p', null, 'Sur ton compte : ' + resume(q.s) + '.'), el('p', { style: 'margin-bottom:16px' }, 'Sur cet appareil : ' + resume(s) + '. Celle que tu ne gardes pas sera remplacée.'),
        el('button', { type: 'button', class: 'btn plein', onclick: () => { fermerFeuille(); prendre(); } }, 'Reprendre celle du compte'), el('button', { type: 'button', class: 'btn plein clair', onclick: () => { choix = null; arrivee = s.geste = Date.now(); fermerFeuille(); fini(); } }, 'Garder celle de cet appareil')]); };
      aPoser = choix; // posée dès qu'aucune autre feuille n'est ouverte
    }));
    try { const h = racine.claude && racine.claude.hot; if (h && h.snapshot) h.snapshot(() => ({ code: S.coder(s, avant) })); } catch (e) { /* page ouverte hors de Claude */ }
  }
  const h = racine.claude && racine.claude.hot;
  try { if (h && typeof h.ready === 'function') { h.ready(demarrer); setTimeout(() => demarrer(null), 1200); } else demarrer(h && h.data); } catch (e) { demarrer(null); }
  if ('serviceWorker' in navigator && racine.TT_PWA) navigator.serviceWorker.register('sw.js').catch(() => {});
  TT.debug = { get s() { return s; }, set s(x) { nouvelle(x); }, maj, ouvrir }; // utilisé par les tests
})(typeof globalThis !== 'undefined' ? globalThis : this);
