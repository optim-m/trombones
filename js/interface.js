/* Interface : onglets, cartes, feuille du menu, boucle de jeu. */
(function (racine) {
  'use strict';
  const TT = racine.TT || {}, M = TT.M, J = TT.J, F = TT.F, Scene = TT.Scene, Son = TT.Son, S = TT.S, Toucher = TT.Toucher;
  const VERSION = '2.7.1';
  const $ = id => document.getElementById(id);
  if (!M || !J || !F || !Scene || !Son || !Toucher || !S || !TT.migrer || !TT.JALONS || !TT.JALONS.length) { // un fichier manque (réseau) : ne rien lancer, donc ne rien écrire
    const p = document.createElement('p'), b = document.createElement('button'); p.textContent = 'Le jeu ne s’est pas chargé en entier. Ta partie est intacte.'; b.textContent = 'Recharger'; b.className = 'btn plein'; b.type = 'button'; b.addEventListener('click', () => location.reload());
    const c = document.createElement('section'); c.className = 'carte'; p.style.marginBottom = '12px'; c.append(p, b); $('contenu').append(c); return;
  }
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

  /* Bouton d'action. Un appui agit une fois ; un appui long répète si « repete », seulement avec les aides. Reste touchable quand il est indisponible. */
  function bouton(classe, action, o) {
    o = o || {}; const a = el('span'), b = el('small'), n = el('button', { type: 'button', class: 'btn ' + classe, 'aria-label': o.label }, a, o.deux ? b : null);
    let att1 = 0, rep = 0, repete = false;
    const stop = () => { clearTimeout(att1); clearInterval(rep); att1 = rep = 0; };
    const agir = premier => { const ok = action(); if (ok === false || ok === 0) { stop(); if (premier) { n.classList.remove('refus'); void n.offsetWidth; n.classList.add('refus'); Son.vide(); } } else { if (premier) Toucher.coup(); maj(true); } return ok; };
    n.addEventListener('click', () => { if (repete) { repete = false; return; } agir(true); });
    if (o.repete) {
      n.addEventListener('pointerdown', e => { repete = false; stop(); if (e.button || !s.aides) return; att1 = setTimeout(() => { repete = true; const ok = agir(true); if (ok !== false && ok !== 0) rep = setInterval(() => { if (!n.isConnected) return stop(); agir(false); }, o.repete === true ? 90 : o.repete); }, 380); }); // le premier achat part tout de suite : un appui n'est jamais perdu
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => n.addEventListener(t, () => { stop(); if (repete) setTimeout(() => { repete = false; }, 350); })); // au doigt, pointerleave arrive avant le clic : il ne doit pas l'autoriser
      n.addEventListener('contextmenu', e => e.preventDefault());
    }
    n.dire = (x, y) => { txt(a, x); if (o.deux) txt(b, y || ''); };
    n.possible = p => att(n, 'aria-disabled', !p);
    return Toucher.poser(n);
  }
  /* Bouton que l'on martèle. Chaque doigt compte quand il se relève, même à deux pouces qui se chevauchent, même s'il a un peu glissé : dans ces deux cas, le navigateur n'envoie pas de clic et l'appui se perdait.
     action(x) : un appui, x étant l'endroit touché · tenir(x) : répété dix fois par seconde tant qu'un doigt reste posé, seulement avec les aides. */
  function rafale(classe, action, tenir) {
    const a = el('span'), b = el('small'), n = el('button', { type: 'button', class: 'btn rafale ' + classe }, a, b), doigts = new Map(), FINS = ['pointerup', 'pointercancel']; let vu = 0, tenu = null, rep = 0;
    const lacher = () => { clearInterval(rep); rep = 0; tenu = null; n.tenu = false; };
    const agir = x => { if (action(x) === false) { n.classList.remove('refus'); void n.offsetWidth; n.classList.add('refus'); Son.vide(); } maj(true); };
    const lever = e => { const d = doigts.get(e.pointerId); if (!d) return null; vu = Date.now(); clearTimeout(d.att); doigts.delete(e.pointerId); cl(n, 'enfonce', doigts.size > 0); if (!doigts.size) FINS.forEach(k => document.removeEventListener(k, fin)); return d; };
    const pas = () => { const d = doigts.get(tenu); if (!d || !n.offsetParent || !s.aides || document.hidden) return lacher(); tenir(d.x); maj(true); };
    const finir = (e, compte) => { // un doigt s'en va ; s'il tenait la récolte, un autre doigt resté posé la continue
      const d = lever(e); if (!d) return; if (tenu === e.pointerId) { const autre = [...doigts].find(x => x[1].long); if (autre) tenu = autre[0]; else lacher(); maj(true); return; }
      if (!compte || d.long || Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 60) return; if (tenu !== null) { tenir(e.clientX); maj(true); } else agir(e.clientX);
    };
    const fin = e => finir(e, e.type === 'pointerup');
    n.addEventListener('pointerdown', e => {
      if (e.button) return; const id = e.pointerId, d = { x: e.clientX, y: e.clientY, att: 0, long: false }; lever(e); vu = Date.now(); doigts.set(id, d); cl(n, 'enfonce', true); FINS.forEach(k => document.addEventListener(k, fin)); // sur la page entière : une souris relâchée hors du bouton ne le préviendrait pas
      if (tenir && s.aides) d.att = setTimeout(() => { if (!doigts.has(id)) return; d.long = true; if (tenu !== null) return; tenu = id; n.tenu = true; rep = setInterval(pas, 100); pas(); }, 380);
    });
    n.addEventListener('pointermove', e => { const d = doigts.get(e.pointerId); if (d && !d.long && Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 60) clearTimeout(d.att); });
    n.addEventListener('click', () => { if (Date.now() - vu < 700) return; const r = n.getBoundingClientRect(); agir(r.left + r.width / 2); }); // clavier et lecteur d'écran : aucun doigt juste avant
    n.addEventListener('contextmenu', e => e.preventDefault());
    n.dire = (x, y) => { txt(a, x); txt(b, y || ''); };
    return Toucher.poser(n, true);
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
    const n = el('button', { type: 'button', class: 'inter', role: 'switch', onclick: () => { ecrire(!lire()); maj(true); n.maj(); } }, el('span', null, texte), el('i')); n.maj = () => att(n, 'aria-checked', !!lire()); return n;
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
  /* Le mode ne change jamais sous une vue déjà construite : changer de mode reconstruit l'onglet. */
  const lots = () => s.aides ? [1, 10, 100, 'max'] : s.phase === 1 ? [1] : [1, 10, 100, 1000]; // quantités proposées ; sans les aides, celles de l'original
  const lot = () => lots().includes(S.options.lot) ? S.options.lot : 1;
  function lotSeg(max) { const l = lots().filter(x => !max || x === 'max' || x <= max), n = segments(l.map(x => [x, x === 'max' ? 'Max' : '×' + ent(x)]), () => max && lot() !== 'max' ? Math.min(max, lot()) : lot(), v => S.option('lot', v), 'serre', 'Quantité par achat'); montrer(n, l.length > 1); return n; } // max : plus grand lot proposé là
  const exact = x => s.aides ? F.court(x) : (x < 0 ? '−' : '') + ent(Math.abs(x)); // sans les aides, les nombres sont écrits en entier là où l'original le fait
  const parSec = x => F.court(x, 1) + '/s';
  const reel = x => s.aides ? '' : ', +' + parSec(x); // sans les aides : le débit réel de la chaîne, au lieu de la capacité de chaque machine
  const pl = (n, mot, pluriel) => n >= 2 ? (pluriel || mot + 's') : mot;
  const K = () => s.cosmos;
  const COURBE = '<svg class="courbe" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d=""/></svg>';
  function tracerCourbe(p, h, max) {
    if (h.length < 2) { p.setAttribute('d', ''); return; }
    const lo = Math.min(...h), hi = Math.max(...h), e = hi - lo || 1; p.setAttribute('d', h.map((v, i) => (i ? 'L' : 'M') + (i / (Math.max(max, h.length) - 1) * 100).toFixed(1) + ' ' + (37 - (v - lo) / e * 34).toFixed(1)).join(''));
  }
  function ligneAchat(ico, nom, action) {
    const em = el('em'), d = el('p'), b = bouton('', action, { deux: true, repete: true }), mk = el('span', { class: 'marque', hidden: true }, 'Bloque la chaîne');
    const n = el('div', { class: 'ligne', id: 'ligne-' + ico }, icone(ico), el('div', null, el('h3', null, nom + ' ', em), d, mk), b);
    return { n, b, mk, maj(q, detail, t1, t2, ok) { txt(em, q ? '×' + F.court(q) : ''); txt(d, detail); b.dire(t1, t2); b.possible(ok); att(b, 'aria-label', nom + ' : ' + t1 + ', ' + t2); } };
  }
  const acheterMot = n => n > 1 ? 'Acheter ' + F.court(n) : 'Acheter';

  /* ===== Phase 1 : atelier ===== */
  let coursBobine = [], tCours = -1; // gardés d'un onglet à l'autre
  function vueAtelier() {
    const v = [];
    // Vente
    const a = carte('Vente', 'Plus le prix est bas, plus la demande est forte. ' + (s.aides ? 'Vise des ventes possibles égales à ta production : ni stock qui gonfle, ni clients déçus. Un appui long sur + ou − fait défiler le prix.' : 'Cherche le prix qui vend toute ta production.'));
    const caisse = el('p', { class: 'caisse' }), rev = el('span', { class: 'note', style: 'white-space:pre-line;text-align:right' }), prix = el('strong'), dem = el('span', { class: 'note' }), pB = barre(), dB = barre(), pT = el('span'), dT = el('span'), avis = el('p', { class: 'note haut' });
    const moins = bouton('carre', () => { if (s.prix <= 0.01) return false; M.changerPrix(s, -1); }, { repete: 90, label: 'Baisser le prix d’un centime' }), plus = bouton('carre', () => { M.changerPrix(s, 1); }, { repete: 90, label: 'Monter le prix d’un centime' }); moins.dire('−'); plus.dire('+');
    const pa = inter('Prix automatique', () => s.prixAuto, b => { s.prixAuto = b; if (b) s.prix = M.prixJuste(s); });
    a.corps.append(el('div', { class: 'rang entre' }, caisse, rev), el('div', { class: 'prix' }, moins, el('div', null, prix, dem), plus),
      ...(s.aides ? [pa, el('div', { class: 'jauge haut' }, el('span', null, 'Production'), pB, pT), el('div', { class: 'jauge' }, el('span', null, 'Ventes possibles'), dB, dT), avis] : []));
    v.push([a.n, () => {
      txt(caisse, F.argent(s.fonds)); montrer(rev, s.fait.revenus); if (s.fait.revenus) { const r = M.ventes(s) === 0 && M.demande(s) <= s.stock ? 0 : 1; txt(rev, '+' + F.euros(s.rFonds * r).replace(/\s?€/, '\u00a0€/s') + '\n' + F.court(s.rVente * r, 1) + ' ' + pl(s.rVente * r, 'vendu') + '/s'); } txt(prix, F.euros(s.prix)); txt(dem, 'Demande : ' + ent(Math.round(M.demande(s) * 10)) + ' %'); moins.possible(s.prix > 0.01);
      txt(a.val, 'Stock : ' + exact(s.stock)); if (!s.aides) return; montrer(pa, s.autoVu || s.auto > 0); const o = M.prixAutoOuvert(s); pa.disabled = !o; txt(pa.firstChild, o ? 'Prix automatique' : 'Prix automatique : dès 25 plieuses'); pa.maj(); // annoncé en même temps que les machines : rien ne descend sous le doigt à la vingt-cinquième
      const p = Math.max(s.rProd, s.fil >= 1 ? M.capacite(s) : 0), d = M.ventes(s), m = Math.max(p, d, 0.1); pB.maj(p / m); dB.maj(d / m, 'bon'); txt(pT, parSec(p)); txt(dT, parSec(d));
      let x = 'Bon équilibre.', t = 'bon'; const mieux = s.prix > 0.01 ? 'baisse le prix.' : 'fais de la publicité.';
      if (d === 0 && s.stock >= 1 && s.fil < 1 && s.fonds < s.bobinePrix) { x = 'Trop cher : personne n’achète à ce prix. Baisse-le pour racheter du fil.'; t = 'mal'; } // le seul remède, à dire avant tout le reste
      else if (s.fil < 1 && !(s.fait.bobineAuto && s.bobineAuto && s.fonds >= s.bobinePrix)) { x = s.stock < 1 && s.fonds < s.bobinePrix && s.fonds + M.portefeuille(s) >= s.bobinePrix ? 'Plus de fil ni d’argent : vois la Bourse.' : 'Plus de fil : la production est arrêtée.'; t = 'mal'; }
      else if (d === 0) { x = 'Trop cher : personne n’achète à ce prix.'; t = 'mal'; }
      else if (p < 0.05 && s.stock < 1) { x = 'Des clients attendent.'; t = ''; }
      else if (s.prixAuto && s.prix > 0.01) { x = 'Le prix suit ta production.'; t = 'bon'; }
      else if (s.stock > Math.max(60, p * 25) && d < p * 1.4) { x = 'Le stock gonfle : ' + mieux; t = 'mal'; }
      else if ((s.stock > 15 && d < p * 0.7) || s.stock > Math.max(60, d * 120)) { x = 'Demande trop faible : ' + mieux; t = 'mal'; }
      else if (s.stock < Math.max(2, p) && d > p * 1.25 && p > 0.3 && M.ventes(s, s.prix + 0.01) >= p) { x = 'Tout part aussitôt : tu peux monter le prix.'; t = ''; }
      txt(avis, x); avis.className = 'note haut ' + t;
    }]);
    // Fil
    const f = carte('Fil', 'Un trombone consomme une longueur de fil. Le cours de la bobine monte et descend, et grimpe un peu à chaque achat : achète dans les creux.', 'fil');
    const fB = barre(), fT = el('p', { class: 'note' }), ach = bouton('plein', () => M.acheterBobine(s) && (Son.achat(), true), { deux: true, repete: 160 }), fA = inter('Commande permanente', () => s.bobineAuto, b => { s.bobineAuto = b; });
    const courbe = el('div', { svg: COURBE }), chemin = courbe.querySelector('path'); tracerCourbe(chemin, coursBobine, 60);
    f.corps.append(fB, el('div', { class: 'rang entre', style: 'margin:7px 0 10px' }, fT), fA, courbe, ach); // l'interrupteur au-dessus de la courbe : il ne bouge pas quand elle apparaît
    v.push([f.n, () => {
      const cap = Math.max(M.capacite(s), s.rProd), sec = cap > 0 ? s.fil / cap : Infinity, p = s.bobinePrix;
      txt(f.val, exact(s.fil)); fB.maj(s.fil / Math.max(s.bobineTaille, 1), s.aides && sec < 12 && !(s.fait.bobineAuto && s.bobineAuto) ? 'mal' : '');
      txt(fT, s.fait.bobineAuto && s.bobineAuto && s.fonds >= p ? 'Les bobines s’achètent toutes seules.' : s.fil < 1 ? 'La bobine est vide.' : !s.aides ? 'Le cours monte et descend.' : sec < 1 ? 'De quoi tenir moins d’une seconde.' : sec < 86400 ? 'De quoi tenir ' + F.duree(sec) + ' à ce rythme.' : 'La bobine attend.');
      ach.dire('Bobine de ' + F.court(s.bobineTaille), F.prix(p)); ach.possible(s.fonds >= p); montrer(fA, s.fait.bobineAuto); fA.maj();
      if (s.t - tCours > 90 || s.t < tCours || tCours < 0) { if (s.t < tCours || !coursBobine.length) coursBobine = [p]; tCours = s.t; coursBobine.push(p); if (coursBobine.length > 60) coursBobine.shift(); tracerCourbe(chemin, coursBobine, 60); } montrer(courbe, s.aides && !(s.fait.bobineAuto && s.bobineAuto)); // toujours la même hauteur : le bouton ne bouge pas sous le doigt
    }]);
    // Machines
    const m = carte('Machines', '', 'machines'), seg = lotSeg(); m.val.replaceWith(seg);
    const lAuto = ligneAchat('auto', 'Plieuse', () => acheter1('auto')), lMega = ligneAchat('mega', 'Presse XXL', () => acheter1('mega')), lPub = ligneAchat('pub', 'Publicité', () => acheter1('pub'));
    const tm = el('p', { class: 'note haut', hidden: true }); m.corps.append(lAuto.n, lMega.n, lPub.n, tm);
    v.push([m.n, () => {
      montrer(m.n, s.autoVu || s.auto > 0 || s.pub > 0 || !s.aides); montrer(lAuto.n, s.autoVu || s.auto > 0 || s.aides); seg.maj(); const n = lot(), debit = x => s.aides ? parSec(x) : '', main = M.tourDeMain(s); montrer(tm, main > 0); if (main) txt(tm, 'Tour de main : chaque appui sur la machine plie ' + F.court(main + 1) + ' trombones.');
      const a1 = M.lot(M.coutAuto, s, n); lAuto.maj(s.auto, debit(s.auto * s.mAuto), acheterMot(a1.n), F.prix(a1.prix), s.fonds >= a1.prix);
      montrer(lMega.n, s.fait.mega); if (s.fait.mega) { const b = M.lot(M.coutMega, s, n); lMega.maj(s.mega, debit(s.mega * 500 * s.mMega), acheterMot(b.n), F.prix(b.prix), s.fonds >= b.prix); }
      lPub.maj(s.pub, s.aides ? 'Demande +10 % par campagne' : '', 'Acheter', F.prix(M.coutPub(s)), s.fonds >= M.coutPub(s));
    }]);
    return v;
  }
  function acheter1(id) { const n = M.acheter1(s, id, id === 'pub' ? 1 : lot()); if (n) Son.achat(); return n; }

  /* ===== Calcul ===== */
  const ETATS = { actif: ['Actif', 'bon'], vide: ['Aucune machine volante', ''], seul: ['Une machine seule ne réfléchit pas', ''], eteint: ['Éteint', 'mal'], ennui: ['S’ennuie : plus de matière à extraire', 'mal'], desordre: ['Désorganisé par un trop grand écart entre extracteurs et tréfileuses', 'mal'], absent: ['', ''] };
  const SEC = { actif: 'Actif', vide: '', seul: 'Seul', eteint: 'Éteint', ennui: 'S’ennuie', desordre: 'Désorganisé', absent: '' };
  function vueCalcul() {
    const v = [];
    const o = carte('Opérations', 'Les processeurs produisent des opérations, la mémoire en garde 1 000 par barrette. Les projets se paient surtout en opérations. Une fois la mémoire pleine, le temps libre devient de la créativité.');
    const b = barre(), t = el('p', { class: 'note', style: 'margin-top:7px' }), c = lignes([['Créativité', () => s.creaOn ? exact(s.crea) : null], ['Rythme de la créativité', () => s.creaOn && s.aides ? (s.ops >= M.opsMax(s) ? '+' + F.court(M.creaParSec(s), 1) + '/s' : 'en pause') : null], ['Intuition', () => (s.duel.on || s.intuTot > 0) && s.fin < 14 ? exact(s.intu) : null]]); c.classList.add('haut');
    o.corps.append(b, t, c);
    v.push([o.n, () => { const m = M.opsMax(s); txt(o.val, exact(s.ops)); b.maj(s.ops / Math.max(1, m), s.ops > m ? 'bon' : ''); txt(t, 'sur ' + (s.aides ? F.net(m) : ent(m)) + (s.aides ? ', +' + F.court(M.opsParSec(s)) + '/s' + (s.ops > m ? '. Le surplus s’évapore.' : '') : '')); c.maj(); }]);
    const k = carte('Confiance', (s.phase === 1 ? 'Chaque palier de production te vaut un point.' : 'Les points viennent des cadeaux de l’essaim.') + ' Un processeur accélère le calcul et la créativité, une barrette de mémoire permet des projets plus chers.', 'confiance');
    const tu = (id, nom, d) => { const n = el('strong'), x = el('p', { class: 'note' }, d), bt = bouton('plein', () => M.investirPoint(s, id) && (Son.achat(), true), { repete: 140, label: 'Ajouter : ' + nom }); bt.dire('+1'); return { r: el('div', { class: 'tuile' }, el('h3', null, nom), n, x, bt), n, bt }; };
    const p1 = tu('proc', 'Processeurs', 'Vitesse et créativité'), p2 = tu('mem', 'Mémoire', '1 000 opérations'), q = el('p', { class: 'note haut' }), qb = barre('fine'), cv = bouton('plein haut', () => M.convertir(s) && (Son.achat(), true), { deux: true }); cv.dire('Changer un processeur en mémoire', 'quand les points ont été mal placés');
    k.corps.append(el('div', { class: 'duo' }, p1.r, p2.r), cv, q, qb); qb.style.marginTop = '6px';
    v.push([k.n, () => {
      const l = M.pointsLibres(s); txt(k.h, s.phase === 1 ? 'Confiance' : 'Composants'); txt(k.val, l > 0 ? F.net(l) + ' à placer' : s.phase === 1 ? String(s.confiance) : ''); txt(p1.n, F.net(s.proc)); txt(p2.n, F.net(s.mem)); montrer(p1.r, s.fin < 16); p1.bt.possible(l > 0); p2.bt.possible(l > 0); montrer(cv, M.peutConvertir(s));
      if (s.phase === 1) { const sous = s.proc + s.mem - s.confiance; txt(q, sous > 0 ? 'Tu as déjà placé ' + sous + ' ' + pl(sous, 'point') + ' d’avance. Prochain point à ' + F.groupe(s.palier) + ' trombones.' : 'Prochain point à ' + F.groupe(s.palier) + ' trombones'); qb.maj(s.clips / s.palier); }
      else { const g = s.essaim.on && M.essaimEtat(s) === 'actif' && s.essaim.pos > 0; txt(q, !s.essaim.on ? (!s.aides ? '' : J.visible(s, J.PAR_ID.essaim) ? 'Tes machines pourraient t’aider à réfléchir. Vois les projets.' : 'Avec 200 extracteurs et tréfileuses, tes machines pourront t’aider à réfléchir.') : g ? 'Prochain cadeau de l’essaim dans ' + F.duree((M.C.CADEAU - s.essaim.bits) / M.donParTic(s) / 100) : s.aides ? 'L’essaim n’offre rien pour l’instant.' : ''); qb.maj(s.essaim.on ? s.essaim.bits / M.C.CADEAU : 0); }
    }]);
    const e = carte('Essaim', 'Les machines volantes partagent leur temps entre le travail et la réflexion. La réflexion offre des processeurs et de la mémoire, mais ralentit l’extraction et le fil' + (s.aides ? ' : à 25 % de travail, extracteurs et tréfileuses tournent au quart de leur vitesse. Les usines, elles, ne changent pas.' : '.') + ' L’essaim se désorganise quand les extracteurs et les tréfileuses sont trop inégaux en nombre, et s’ennuie quand il n’y a plus de matière.', 'essaim');
    const cur = el('input', { type: 'range', id: 'reflexion', min: 0, max: 200, step: 1, 'aria-label': 'Part du temps consacrée à la réflexion' }), et = el('p', { class: 'note' }), nb = el('p', { class: 'note' }), re = bouton('plein haut', () => M.synchroniser(s) && (Son.confiance(), true), { deux: true }), di = bouton('plein haut', () => M.distraire(s) && (Son.confiance(), true), { deux: true });
    cur.value = s.essaim.pos; cur.addEventListener('input', () => { s.essaim.pos = M.borne(+cur.value || 0, 0, 200); maj(true); });
    const pT = el('strong'), pR = el('strong'), eT = el('span', null, 'extraction et fil'), eR = el('span'), cote = (nom, p, x) => el('p', null, el('b', null, nom + ' ', p), x); // avec les aides : les deux parts, chacune de son côté du curseur, avec ce qu'elle fait avancer. Sans elles, aucun chiffre, comme dans l'original
    e.corps.append(s.aides ? el('div', { class: 'parts' }, cote('Travail', pT, eT), cote('Réflexion', pR, eR)) : el('div', { class: 'rang entre note' }, el('span', null, 'Travail'), el('span', null, 'Réflexion')), cur, ...(s.aides ? [] : [nb]), et, re, di);
    v.push([e.n, () => {
      const la = s.essaim.on && (s.aides || s.fin < 12); montrer(e.n, la); if (!la) return; const x = M.essaimEtat(s); txt(pT, partTravail()); txt(pR, partReflexion()); if (s.aides) att(cur, 'aria-valuetext', 'Travail ' + partTravail() + ', réflexion ' + partReflexion()); const don = x === 'actif' && s.essaim.pos > 0; txt(eR, don ? 'cadeau dans ' + F.duree((M.C.CADEAU - s.essaim.bits) / M.donParTic(s) / 100) : 'aucun cadeau'); let z = ETATS[x]; montrer(et, x !== (s.aides ? 'actif' : 'vide')); if (!s.aides) txt(nb, 'Machines volantes : ' + F.court(M.drones(s))); // avec les aides, en marche, les deux parts disent tout
      if (x === 'ennui' && s.phase === 3) z = ['S’ennuie depuis que la matière a manqué' + (s.fait.relance ? '' : '. Il faudra aussi le rallumer, par un projet'), 'mal']; if (x === 'eteint' && s.phase === 3) z = ['Éteint. Un projet permet de le rallumer.', 'mal']; else if (x === 'eteint') z = ['Éteint : il n’y a plus de courant.', 'mal']; if (!s.aides) z = [x === 'eteint' && s.phase === 3 ? 'Aucune réponse' : SEC[x], z[1]]; /* l'original ne donne que l'état et le nombre de machines */ else if (s.essaim.pos > 0 && (x === 'desordre' || x === 'ennui' && s.terre.brut > 0 || x === 'eteint' && s.phase === 3)) z = [z[0].replace(/[.]$/, '') + '. En attendant, mets-le au travail.', 'mal'];
      txt(et, z[0] + (/[.]$/.test(z[0]) ? '' : '.')); et.className = 'note ' + z[1]; montrer(re, x === 'desordre'); re.dire('Synchroniser l’essaim', '5 000 d’intuition'); re.possible(s.intu >= 5000); montrer(di, x === 'ennui'); di.dire('Distraire l’essaim', ent(s.essaim.cout) + ' de créativité'); di.possible(s.crea >= s.essaim.cout);
    }]);
    const u = carte('Puces quantiques', (s.aides ? 'Les puces oscillent. Récolte quand les barres sont au-dessus de la ligne : plus elles sont hautes, plus tu gagnes d’opérations, même un peu au-delà de la mémoire. ' : 'Les puces apparaissent et s’effacent. Plus elles sont foncées, plus une récolte donne d’opérations, même un peu au-delà de la mémoire. ') + (s.aides ? 'Au-dessous de la ligne, une récolte te coûte des opérations. Garde le doigt posé sur « Récolter » : la récolte continue toute seule, et s’arrête d’elle-même quand elle coûterait.' : 'Au mauvais moment, une récolte te coûte des opérations.'), 'puces');
    const cel = el('div', { class: s.aides ? 'puces' : 'puces carres', 'aria-hidden': 'true' }), res = el('p', { class: 'note resultat', role: 'status' }, '\u00a0'), envols = el('div', { class: 'envols', 'aria-hidden': 'true' }), bs = []; let dit = '\u00a0', quand = 0, serie = { n: 0, gain: 0, t: 0 }; // sans les aides : des carrés noirs dont l'opacité suit la puce, invisibles en négatif, et un résultat qui ne se voit qu'après l'appui, puis s'efface en dix secondes, comme dans l'original
    const oB = barre(), oT = el('span'), ou = el('p', { class: 'note une' }), se = el('p', { class: 'note une serie' });
    const recolter = x => { // une série réunit les récoltes que moins de trois secondes séparent
      quand = Date.now(); if (!s.quant) { dit = 'Il faut des puces quantiques.'; return false; }
      if (!s.aides) { const g = M.quantique(s); dit = (g < 0 ? '−' : '+') + ent(Math.abs(g)) + ' opérations'; Son.achat(); return true; } // l'original n'en dit pas plus : ni couleur ni son ne séparent un gain d'une perte
      if (quand - serie.t > 3000) serie = { n: 0, gain: 0, t: 0 };
      const haut = M.quantSomme(s) / s.quant, net = M.quantNet(s), g = M.quantique(s); dit = signe(g) + ' opérations'; serie.n++; serie.gain += net; serie.t = quand;
      if (g > 0) Son.recolte(haut); else Son.defaite(); Toucher.coup(g > 0 ? 12 : 40);
      cel.classList.remove('pris'); void cel.offsetWidth; cel.classList.add('pris'); if (envols.childElementCount > 7) envols.firstChild.remove();
      const z = envols.getBoundingClientRect(), n = el('b', { class: net > 0 ? null : 'mal', style: 'left:' + Math.round(M.borne(x - z.left, 34, Math.max(34, z.width - 34))) + 'px' }, signe(net)); envols.append(n); setTimeout(() => n.remove(), 700); return true;
    };
    const rec = rafale('plein haut', recolter, x => { if (M.quantGain(s) > 0) recolter(x); else if (serie.n && Date.now() - serie.t < 3000) serie.t = Date.now(); }); // doigt gardé posé : jamais de récolte à perte, on attend que les barres remontent
    u.corps.append(...(s.aides ? [el('div', { class: 'jauge ops' }, el('span', null, 'Opérations'), oB, oT), ou, el('div', { class: 'zone' }, cel, envols), se] : [cel]), rec, ...(s.aides ? [] : [res]));
    v.push([u.n, () => {
      const la = s.quantOn && (s.quant > 0 || !s.aides); montrer(u.n, la); if (!la) return; if (!s.aides) { rec.dire('Récolter'); return; }
      const max = M.opsMax(s), c = cible(); txt(oT, (s.ops < 0 ? '−' : '') + ent(Math.abs(s.ops))); cl(oT, 'mal', s.ops < 0); oB.maj(s.ops / Math.max(1, c && !c.ok ? c.ops : max), s.ops > max ? 'bon' : '');
      txt(ou, !c ? 'sur ' + ent(max) + ' de mémoire' : c.ok ? 'À payer vite : « ' + c.nom + ' »' : 'Encore ' + ent(c.ops - s.ops) + ' pour « ' + c.nom + ' »'); cl(ou, 'bon', !!(c && c.ok));
      const vif = serie.n > 0 && Date.now() - serie.t < 10000; txt(se, vif ? ent(serie.n) + pl(serie.n, ' récolte') + ', ' + signe(serie.gain) + ' opérations' : 'Garde le doigt posé : récolte continue.'); cl(se, 'vif', vif);
      const g = M.quantNet(s), gagne = M.quantGain(s) > 0; rec.dire(rec.tenu ? gagne ? 'Récolte en continu' : 'En attente' : g >= 0 ? 'Récolter' : 'Récolter à perte', rec.tenu && !gagne ? 'les barres sont trop basses' : signe(g) + ' opérations'); cl(rec, 'rouge', g < 0 && !rec.tenu);
    }, () => {
      if (!s.aides) { const x = M.borne(1 - (Date.now() - quand) / 10000, 0, 1); txt(res, x ? dit : '\u00a0'); res.style.opacity = x ? x.toFixed(2) : ''; }
      if (!s.quant) return; while (bs.length < s.quant) { const x = el('b'); bs.push(x); cel.append(el('i', null, x)); } while (bs.length > s.quant) bs.pop().parentNode.remove();
      for (let i = 0; i < s.quant; i++) { const x = M.puce(s, i); if (!s.aides) { bs[i].style.opacity = Math.max(0, x).toFixed(3); continue; } bs[i].style.transform = 'scaleY(' + (-x).toFixed(3) + ')'; cl(bs[i], 'pos', x > 0); }
    }]);
    return v;
  }
  const signe = x => (x < 0 ? '' : '+') + F.court(x);
  const ent = x => x < 1e9 ? F.fixe(Math.floor(x + 1e-9), 0) : (l => l.n.replace(/,000$/, '') + ' ' + l.u)(F.long(x)); // un prix s'écrit toujours en entier

  /* ===== Projets ===== */
  const RES = { ops: x => ent(x) + (x >= 2 ? ' opérations' : ' opération'), crea: x => ent(x) + ' de créativité', intu: x => ent(x) + ' d’intuition', fonds: x => F.prix(x).replace(/,00(?=\s)/, ''), conf: x => ent(x) + ' de confiance', energie: x => ent(x) + ' MJ en batterie', clips: x => ent(x) + (x < 1e9 ? ' trombones' : ' de trombones'), mem: x => ent(x) + pl(x, ' barrette') + ' de mémoire' };
  const MANQUE = { ops: x => ent(x) + (x >= 2 ? ' opérations' : ' opération'), crea: x => ent(x) + ' de créativité', intu: x => ent(x) + ' d’intuition', fonds: x => F.prix(x), conf: x => ent(x) + ' de confiance', energie: x => ent(x) + ' MJ', clips: x => F.court(x, 0, true) + ' trombones', mem: x => ent(x) + pl(x, ' barrette') };
  const enliste = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1];
  const annonces = new Set(); // sans les aides, un nouveau projet clignote un tiers de seconde la première fois qu'il s'affiche, comme dans l'original
  let saut = 0; // heure de l'appui sur « Voir le projet » : le deuxième appui d'un double appui tomberait sur une carte de projet, et l'achèterait
  function vueProjets() {
    let achete = 0, ou = [0, 0]; // heure et endroit du dernier achat : la carte suivante vient de monter sous le doigt
    const boite = el('div', { style: 'display:grid;gap:10px' }), noeuds = new Map(), rien = el('p', { class: 'rien' }), ul = el('ul'), som = el('summary'), faits = el('details', { class: 'faits' }, som, ul); let nf = '';
    return [[rien, () => {}], [boite, () => {
      const liste = J.visibles(s), ids = new Set(liste.map(p => p.id));
      noeuds.forEach((x, id) => { if (!ids.has(id)) { x.n.remove(); noeuds.delete(id); } });
      liste.forEach((p, i) => {
        let x = noeuds.get(p.id);
        if (!x) { // toute la carte est un seul bouton. Sur iPhone, la liste change juste après le clic : l'interrupteur doit être encore là pour vibrer
          const h = el('h3'), c = el('span', { class: 'payer' }), nt = el('p', { class: 'note', hidden: true });
          const n = el('button', { type: 'button', id: 'carte-' + p.id, class: 'projet' + (p.fort ? ' fort' : '') + (p.fin ? ' final' : ''), onclick: e => { const t = Date.now(); if (t - saut < 500 || (p.fin ? t - x.ne < 500 : t - achete < 500 && Math.hypot(e.clientX - ou[0], e.clientY - ou[1]) < 48)) return; if (J.acheter(s, p.id)) { achete = t; ou = [e.clientX, e.clientY]; Toucher.coup(); if (Toucher.iphone) setTimeout(() => maj(true)); else maj(true); } else { n.classList.remove('refus'); void n.offsetWidth; n.classList.add('refus'); Son.vide(); } } }, h, el('p', null, typeof p.txt === 'function' ? p.txt(s) : p.txt), c, nt);
          Toucher.poser(n); x = { n, h, c, nt, ne: Date.now() }; noeuds.set(p.id, x); if (!s.aides && !p.fin && !annonces.has(p.id)) n.classList.add('clignote'); annonces.add(p.id); // ne : un double appui sur un message ne doit pas répondre au suivant, qui arrive à la même place
        }
        if (boite.children[i] !== x.n) boite.insertBefore(x.n, boite.children[i] || null);
        const co = p.cout(s), ok = J.abordable(s, p), petit = p.fin && (co.ops || 0) < 2 && !co.crea, l = Object.keys(co).map(k => RES[k](co[k])); txt(x.h, J.nom(s, p)); cl(x.n, 'pret', ok); att(x.n, 'aria-disabled', !ok);
        txt(x.c, petit || !l.length ? (p.mot || (p.fin ? 'Continuer' : 'Voir')) : (co.conf === M.C.CONF_FIN ? 'Demande ' : 'Coûte ') + enliste(l));
        const m = ok || !s.aides ? '' : attente(co); montrer(x.nt, !!m); if (m) txt(x.nt, m);
      });
      montrer(rien, !liste.length || s.fin > 8 && !liste.some(p => p.fin)); txt(rien, s.fin >= 14 ? '' : s.fin ? 'Un instant.' : s.aides ? 'Rien de neuf pour l’instant. Les idées viennent en produisant.' : 'Rien pour l’instant.'); if (s.fin >= 14) montrer(rien, false);
      const f = J.LISTE.filter(p => s.fait[p.id] && !p.fin), cle = f.reduce((a, p) => a + s.fait[p.id], 0) + ':' + !!s.fin; if (cle !== nf) { nf = cle; montrer(faits, f.length > 0 && !s.fin); txt(som, 'Terminés (' + f.length + ')'); ul.replaceChildren(...f.reverse().map(p => el('li', null, (p.bilan || J.nom(s, p)) + (p.encore ? ' ×' + s.fait[p.id] : '')))); }
    }], [faits, () => {}]];
  }
  function cible() { // avec les aides : le projet que des récoltes peuvent débloquer, c'est-à-dire le moins cher de ceux à qui il ne manque que des opérations ; ou celui que l'on ne peut payer qu'au-delà de la mémoire, donc tout de suite
    let c = null; const max = M.opsMax(s), plafond = max + M.SURPLUS[Math.min(8, s.quant)];
    for (const p of J.visibles(s)) {
      const co = p.cout(s); if (!co.ops || p.rien) continue; if (J.abordable(s, p)) { if (co.ops > max) return { ok: true, nom: J.nom(s, p) }; continue; }
      if (co.ops <= plafond && !Object.keys(co).some(k => k !== 'ops' && J.manque(s, k, co[k])) && (!c || co.ops < c.ops)) c = { ok: false, ops: co.ops, nom: J.nom(s, p) };
    }
    return c;
  }
  function attente(co) { // ce qui manque et, si possible, dans combien de temps
    const l = Object.keys(co).filter(k => J.manque(s, k, co[k])); if (!l.length) return '';
    let t = 'Il manque ' + enliste(l.map(k => MANQUE[k](Math.max(k === 'fonds' ? 0.01 : 1, k === 'fonds' ? co[k] - J.avoir(s, k) : Math.ceil(co[k] - J.avoir(s, k)))))) + '.'; const max = M.opsMax(s);
    if (l.includes('ops') && co.ops > max) t += ' Au-delà de ta mémoire : il faut ' + Math.ceil(co.ops / 1000) + ' barrettes, tu en as ' + s.mem + (s.quant ? ', ou une bonne récolte de puces quantiques.' : '.');
    else if (l.length === 1 && l[0] === 'ops' && s.proc > 0) { const d = M.attendreOps(s, co.ops); t += isFinite(d) ? ' Prêt dans ' + F.duree(d) + '.' : ' Les tournois en continu consomment tes opérations.'; }
    else if (l.length === 1 && l[0] === 'crea' && s.creaOn && M.creaParSec(s) > 0) { const v = M.creaMoyenne(s); if (!(v > 0)) t += ' Les tournois en continu consomment tes opérations.'; else { const d = M.attendreOps(s, max) + (co.crea - s.crea) / v; if (isFinite(d)) t += ' Prêt dans ' + F.duree(d) + '.'; } } // la créativité attend que la mémoire soit pleine
    else if (l.length === 1 && l[0] === 'intu' && s.fin < 14) t += ' Les tournois en rapportent.';
    if (l.includes('energie') && M.energieMax(s) < co.energie) t += ' Il faut ' + ent(Math.ceil(co.energie / M.C.BATTERIE)) + ' batteries, tu en as ' + ent(s.terre.n.bat) + '.';
    return t;
  }

  /* ===== Stratégie ===== */
  function vueStrategie() {
    const v = [];
    const b = carte('Bourse', 'L’argent placé achète des titres, qui montent et descendent. Un niveau de risque élevé fait bouger les cours plus fort et garde moins de liquidités. Seules les liquidités se retirent : les titres se vendent tout seuls, au fil du temps. L’intuition augmente les chances de hausse. La Bourse ferme avec la papeterie.', 'bourse');
    const seg = segments(M.RISQUES.map((r, i) => [i, r.nom]), () => s.bourse.risque, x => { s.bourse.risque = x; }, 'large', 'Niveau de risque'), st = lignes([['Liquidités', () => F.euros(s.bourse.caisse)], ['Titres', () => F.euros(M.titresVal(s))], ['Bilan', () => { if (!s.aides) return null; const g = s.bourse.bilan + M.portefeuille(s); return (g < 0 ? '' : '+') + F.euros(g); }]]);
    const tb = el('div', { class: 'titres' }), rangs = Array.from({ length: 5 }, () => { const x = [0, 1, 2, 3].map(() => el('span')); tb.append(...x); return x; });
    const pl1 = bouton('plein', () => M.placer(s) && (Son.achat(), true), { deux: true }), re = bouton('plein', () => M.retirer(s) && (Son.achat(), true), { deux: true }), am = bouton('plein', () => M.bourseAmeliorer(s) && (Son.achat(), true), { deux: true });
    b.corps.append(st, seg, el('div', { class: 'duo', style: 'margin:10px 0' }, pl1, re), am, tb); seg.style.marginTop = '10px';
    v.push([b.n, () => {
      const B = s.bourse; montrer(b.n, B.on); if (!B.on) return; txt(b.val, F.euros(M.portefeuille(s))); st.maj(); montrer(tb, B.titres.length > 0 || B.caisse >= 5); // cinq lignes, même vides : rien ne bouge quand un titre s'achète ou se vend
      rangs.forEach((r, i) => { const x = B.titres[i]; if (!x) { r.forEach(n => txt(n, '\u00a0')); return; } txt(r[0], x.c); txt(r[1], F.court(x.n) + ' × ' + F.court(x.p) + ' €'); txt(r[2], F.euros(x.p * x.n)); txt(r[3], x.g ? (x.g < 0 ? '−' : '+') + F.court(Math.abs(x.g)) : '0'); r[3].className = x.g < 0 ? 'mal' : x.g ? 'bon' : ''; });
      seg.maj(); pl1.dire('Tout placer', F.euros(s.fonds)); pl1.possible(s.fonds >= 1); re.dire('Retirer', F.euros(B.caisse)); re.possible(B.caisse > 0); const c = M.bourseCout(s); am.dire('Affiner la méthode, niveau ' + (B.niv + 1), ent(c) + ' d’intuition'); am.possible(s.intu >= c);
    }]);
    const d = carte('Tournois', 'Deux joueurs choisissent A ou B en même temps, et les cases donnent les points de chacun. Toutes les stratégies se rencontrent. Mise sur celle qui marquera le plus : ses points, multipliés par le nombre de stratégies qu’elle bat, deviennent de l’intuition.', 'duels');
    const c4 = [0, 1, 2, 3].map(() => el('b')), t4 = [0, 1, 2, 3].map(() => el('span')), mat = el('div', { class: 'matrice' }, el('span'), t4[0], t4[1], t4[2], c4[0], c4[1], t4[3], c4[2], c4[3]);
    const la = bouton('plein', () => (s.duel.etat ? M.duelLancer(s) : M.duelNouveau(s)) && (Son.achat(), true), { deux: true }), ch1 = el('p', { class: 'note', style: 'margin:12px 0 6px' }), ch2 = el('div', { class: 'choix' }), bc = {}, de = el('p', { class: 'note', style: 'margin:8px 0 12px' }), pr = barre('fine'), au = inter('Enchaîner les tournois', () => s.duel.autoOn, x => { s.duel.autoOn = x; }), at = inter('Attendre que la mémoire soit pleine', () => s.duel.plein, x => { s.duel.plein = x; }), duo = el('p', { class: 'note', style: 'margin-top:8px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis' }), rt = el('p', { class: 'note haut' }), sc = el('div', { class: 'scores', style: 'margin-top:8px' }); let cle = '', allume = -1; const vieux = new Map();
    d.corps.append(mat, ch1, ch2, de, la, ...(s.aides ? [] : [duo]), pr, au, at, rt, sc); pr.style.marginTop = '10px';
    v.push([d.n, () => {
      const D = s.duel; montrer(d.n, D.on); if (!D.on) return; txt(d.val, exact(s.intu) + ' d’intuition');
      const g = D.etat || !D.res && D.mat ? D : D.res, m = g && g.mat; montrer(mat, m); if (m) { const N = M.COUPS[g.noms]; txt(t4[0], 'L’autre : A, ' + N[0]); txt(t4[1], 'L’autre : B, ' + N[1]); txt(t4[2], 'A, ' + N[0]); txt(t4[3], 'B, ' + N[1]); [[m.aa, m.aa], [m.ab, m.ba], [m.ba, m.ab], [m.bb, m.bb]].forEach((x, i) => txt(c4[i], x[0] + ' | ' + x[1])); }
      txt(ch1, D.etat === 1 ? 'Dans chaque case : tes points | ceux de l’autre. Choisis ta stratégie :' : 'Ta stratégie :'); D.strats.forEach(id => { if (!bc[id]) { bc[id] = el('button', { type: 'button', onclick: () => { s.duel.choix = id; maj(true); } }, M.STRATS[id].nom); ch2.append(bc[id]); } att(bc[id], 'aria-pressed', D.choix === id); }); txt(de, D.choix ? M.STRATS[D.choix].txt : s.aides ? 'Aucune stratégie choisie : le tournoi ne rapportera rien.' : 'Choisis une stratégie.'); cl(de, 'mal', !D.choix);
      const total = D.tours || D.strats.length * D.strats.length * 10; if (D.etat === 2) { la.dire('Tournoi en cours', s.aides ? 'encore ' + F.duree((total - D.pas) / 10) : 'manche ' + (Math.floor(D.pas / 10) + 1)); if (!s.aides) txt(duo, D.etat === 2 && M.STRATS[D.strats[D.h]] && M.STRATS[D.strats[D.v]] ? M.STRATS[D.strats[D.h]].nom + ' contre ' + M.STRATS[D.strats[D.v]].nom : '\u00a0'); la.possible(false); } else if (D.etat) { la.dire('Lancer le tournoi', 'inscription déjà payée'); la.possible(true); } else { la.dire('Nouveau tournoi', ent(D.cout) + ' opérations'); la.possible(s.ops >= D.cout); }
      montrer(pr, s.aides && D.etat === 2); pr.maj(D.pas / total); montrer(au, D.auto); au.maj(); montrer(at, s.aides && D.auto && D.autoOn); at.maj();
      const R = D.res, vif = D.etat === 2, fois = R ? Math.round(R.gain / (R.sc[R.choix] || 1)) : 0; montrer(rt, R && !vif || vif && D.choix && !s.aides); montrer(sc, vif || R && !D.etat); if (vif) txt(rt, 'Les points s’affichent à la fin du tournoi.');
      if (R && !vif) txt(rt, 'Dernier tournoi : ' + M.STRATS[R.choix].nom + ' finit ' + (R.rang === 1 ? '1ʳᵉ' : R.rang + 'ᵉ') + ' sur ' + R.ordre.length + ', +' + F.court(R.gain + R.prime) + ' d’intuition' + (fois > 1 ? ' (points ×' + fois + (R.prime ? ', plus la prime de podium' : '') + ')' : R.prime ? ' (avec la prime de podium)' : '') + '.');
      const X = vif ? D.sc : R && R.sc; if (X && (vif || !D.etat)) {
        const o = vif ? D.strats : R.ordre, k = o.join() + (vif ? '' : R.choix), mx = Math.max(...o.map(z => X[z] || 0), 1), moi = vif ? D.choix : R.choix;
        if (k !== cle) { cle = k; vieux.clear(); sc.replaceChildren(...o.map(id => { const g2 = barre(), n2 = el('span'), n = el('div', { class: 'score' }, el('span', null, M.STRATS[id].nom), g2, n2); vieux.set(id, [g2, n2, n]); return n; })); }
        o.forEach(id => { const z = vieux.get(id), cache = vif && !s.aides; z[0].maj(cache ? 0 : (X[id] || 0) / mx); txt(z[1], cache ? '–' : X[id] || 0); cl(z[2], 'moi', id === moi); });
      }
    }, () => { // sans les aides, la case jouée s'allume à chaque manche, le temps d'un clin d'œil, comme dans l'original
      const D = s.duel; if (s.aides || !D.on) return; const k = D.etat === 2 && D.pas > 0 && (s.t - D.t0) % 10 < 5 ? (D.ph - 1) * 2 + D.pv - 1 : -1; if (k !== allume) { allume = k; c4.forEach((c, i) => cl(c, 'jouee', i === k)); }
    }]);
    return v;
  }

  /* ===== Phase 2 : la Terre ===== */
  const TERRE = [['ext', 'Extracteur', 'g/s', 'extracteurs'], ['tre', 'Tréfileuse', 'fil/s', 'tréfileuses'], ['usi', 'Usine', 'trombones/s', 'usines'], ['sol', 'Centrale', 'MW', 'centrales'], ['bat', 'Batterie', 'MJ', 'batteries']];
  function paliers() { // nombre de machines qui fait apparaître la prochaine amélioration, comme dans l'original
    const T = s.terre, f = s.fait, u = [10, 20, 50].find(x => T.maxUsi < x), d = [500, 5000, 50000].find(x => T.maxDr < x); return [u && f.usines && u + ' usines', d && (f.usines || f.nano && !s.aides) && ent(d) + ' machines volantes'].filter(Boolean).join(', ') || null;
  }
  const reflexion = () => { const x = s.essaim.pos; return x > 0 && x < 200 ? M.borne(Math.round(x / 2), 1, 99) : x / 2; }, partReflexion = () => reflexion() + F.INSEC + '%', partTravail = () => 100 - reflexion() + F.INSEC + '%'; // 0 et 100 seulement aux deux bouts du curseur
  const auTravail = () => s.aides && s.essaim.on && s.essaim.pos > 0 ? partTravail() + ' au travail' : null; // le curseur, dans l'onglet Calcul, ralentit la chaîne : on le rappelle là où cela se voit
  const UNE = { usi: ['une usine', 'usines'], ext: ['un extracteur', 'extracteurs'], tre: ['une tréfileuse', 'tréfileuses'], sol: ['une centrale', 'centrales'] };
  function direChef(e) { // ce que fait le contremaître, en une ligne
    if (e.etat === 'attend') return 'Prochain achat : ' + (e.q > 1 ? ent(e.q) + ' ' + UNE[e.id][1] : UNE[e.id][0]) + (e.delai < 86400 ? ' dans ' + F.duree(Math.max(1, e.delai)) : ', à ' + F.court(e.prix, 0, true)) + '.';
    return { fini: s.contre ? 'Il a fini : la Terre est entièrement extraite.' : 'Plus rien à acheter : la Terre est extraite.', amorce: 'Réserve trop basse : suis l’objectif.', repos: 'Tout l’essaim réfléchit : achats en pause.', epargne: 'Il épargne pour « ' + J.PAR_ID.u3.nom + ' ».' }[e.etat] || 'Il achète machines et centrales au besoin.';
  }
  function vueTerre() {
    /* Avec les aides, ce qui vaut pour la chaîne comme pour l'énergie, réserve, quantité et contremaître, tient dans une carte à part, au-dessus des deux. */
    const v = [], h = el('section', { class: 'carte', id: 'carte-achats' }), a = carte('Chaîne de production', 'La matière extraite devient du fil, puis des trombones. L’étape la plus lente bride les deux autres' + (s.aides ? ' : renforce celle qui bloque.' : '.') + ' Garde à peu près autant d’extracteurs que de tréfileuses. Chaque palier atteint fait apparaître un projet d’amélioration.', 'chaine'), seg = lotSeg();
    const di = el('p', { class: 'caisse' }), dn = el(s.aides ? 'h2' : 'span', { class: 'note' }, 'trombones à dépenser'), re = barre(), rt = el('p', { class: 'note', style: 'margin:6px 0 4px' }), st = lignes([['Matière prête', () => s.aides || s.fait.nano ? F.court(s.terre.brut) + ' g' + reel(s.terre.r.ext) : null], ['Fil', () => F.court(s.fil) + (s.aides || s.fait.nano ? reel(s.terre.r.tre) : '')], ['Paliers', paliers], ['Essaim', auTravail]]);
    const L = TERRE.slice(0, 3).map(([id, nom, u]) => ({ id, u, l: ligneAchat(id, nom, () => acheter2(id)) })), att0 = el('p', { class: 'note haut' }, 'Les machines s’inventent dans les projets.');
    let bouge = 0, neuve = true; const ct = inter('Contremaître', () => s.contre, b => { s.contre = b; bouge = Date.now(); }), cn = el('p', { class: 'note une chef' }), cv = bouton('plein', () => { saut = Date.now(); viser('projets', 'u3'); }, { deux: true }), kB = barre(), kT = el('span'), cc = el('div', { class: 'jauge haut' }, el('span', null, 'Coup de collier'), kB, kT);
    seg.style.marginLeft = 'auto'; const rang = el('div', { class: 'rang entre', style: 'flex-wrap:wrap;gap:8px 4px' }, el('div', { style: s.aides ? 'flex:0 0 auto' : 'flex:0 0 100%' }, di, dn), seg), sol = el('div', { class: s.aides ? null : 'haut' }, re, rt); if (s.aides) { h.append(rang, ct, cn, cv); st.classList.add('serre'); } a.corps.append(...(s.aides ? [] : [rang]), sol, st, ...L.map(x => x.l.n), ...(s.aides ? [cc] : []), att0);
    const placer = voir => { // « Voir le projet » apparaît au-dessus des achats : on défile d'autant, pour que rien ne bouge sous un doigt qui joue. Pas quand c'est l'interrupteur, juste au-dessus, qui le fait apparaître
      if (cv.hidden !== voir) return; const y = a.n.getBoundingClientRect().top; montrer(cv, voir); const t = Date.now(); if (t - bouge > 400 && (contenu.scrollTop > 0 || t - (s.geste || 0) < 3000)) contenu.scrollTop += Math.round(a.n.getBoundingClientRect().top - y);
    };
    const maj2 = (l, id, detail) => { const ok = M.machineOuverte(s, id); montrer(l.n, ok); if (!ok) return; const n = lot2(id), c = M.coutMachine(s, id, n); l.maj(s.terre.n[id], detail, acheterMot(n), !s.aides && n > 1 ? F.court(M.coutMachine(s, id, 1), 0, true) + (id === 'ext' ? ' l’un' : ' l’une') : F.court(c, 0, true), s.stock >= c); // l'original ne donne que le prix d'une machine
    };
    const dep = s.aides ? cartePartir() : null; // la carte pousse ce qui la suit : on défile d'autant quand elle est au-dessus de l'écran, ou quand elle arrive pendant que l'on joue
    if (dep) v.push([dep[0], () => {
      const la = s.terre.matiere <= 0, vient = la && dep[0].hidden && !neuve, y = () => h.getBoundingClientRect().top, y0 = la ? y() : 0; montrer(dep[0], la); neuve = false; if (!la) return; dep[1]();
      const d = Math.round(y() - y0); if (d && (dep[0].getBoundingClientRect().top < contenu.getBoundingClientRect().top - 8 || vient && Date.now() - (s.geste || 0) < 3000)) contenu.scrollTop += d;
    }]);
    if (s.aides) v.push([h, () => {
      seg.maj(); txt(di, F.court(s.stock));
      const chef = M.contreOuvert(s), e = chef && (s.contre || s.terre.matiere <= 0) ? M.contreEtat(s) : null, vise = !!e && e.etat === 'epargne', pret = vise && e.delai === 0; // une seule ligne dans tous les états, et le bouton du projet reste affiché pendant l'épargne : les achats ne bougent pas sous le doigt
      montrer(ct, chef); montrer(cn, chef); ct.maj(); txt(cn, e ? direChef(e) : 'Allume-le : il achète à ta place.'); cl(cn, 'bon', pret); placer(vise); if (vise) { cv.dire('Voir le projet', pret ? 'payable maintenant' : e.delai < 86400 ? 'payable dans ' + F.duree(Math.max(1, e.delai)) : 'coûte 1 trilliard de trombones'); cl(cv, 'clair', !pret); }
    }]);
    v.push([a.n, () => {
      const Z = s.terre; if (!s.aides) { seg.maj(); txt(di, F.court(s.stock)); montrer(rang, s.fait.tubule); } re.maj(1 - Math.cbrt((Z.matiere) / M.C.TERRE)); const l = F.long(Z.matiere);
      txt(rt, Z.matiere > 0 ? 'Il reste ' + l.n + ' ' + l.u + ' de grammes de Terre.' : 'La Terre est entièrement extraite.'); st.maj(); montrer(st, s.fait.usines || !s.aides); montrer(sol, s.aides || s.fait.nano);
      const g = M.goulot(s); L.forEach(x => { maj2(x.l, x.id, s.aides ? F.court(M.debit(s, x.id)) + ' ' + x.u : ''); montrer(x.l.mk, s.aides && x.id === g && Z.matiere > 0); });
      montrer(cc, s.fait.usines); kB.maj(s.collier, 'bon'); txt(kT, s.collier > 0.01 ? '+' + Math.round(50 * s.collier) + F.INSEC + '%' : 'touche la scène'); montrer(att0, s.aides && !s.fait.extracteurs && !s.fait.trefileuses);
    }]);
    const e = carte('Énergie', 'Extracteurs et tréfileuses consomment 1 MW chacun, une usine 200 MW. Quand les centrales ne suffisent plus, les batteries prennent le relais. Une fois les batteries vides, toutes les machines ralentissent.' + (M.contreOuvert(s) ? ' Le contremaître bâtit les centrales, jamais les batteries.' : ''), 'energie');
    const pB = barre(), cB = barre(), bB = barre(), pT = el('span'), cT = el('span'), bT = el('span'), av = el('p', { class: 'note', style: 'margin:10px 0 4px' }), lS = ligneAchat('sol', 'Centrale', () => acheter2('sol')), lB = ligneAchat('bat', 'Batterie', () => acheter2('bat')), sE = lotSeg(100), rE = el('div', { class: 'rang entre lots' }, el('span', { class: 'note' }, 'Par achat'), sE); // le même choix que plus haut, à portée de main : l'original a lui aussi ses +10 et +100 ici
    const bM = bouton('plein haut', () => { const n = M.batManque(s); return n > 0 && M.acheterMachine(s, 'bat', n) > 0 && (Son.achat(), true); }, { deux: true }); bM.id = 'carte-batteries'; bM.hidden = true;
    e.corps.append(el('div', { class: 'jauge' }, el('span', null, 'Production'), pB, pT), el('div', { class: 'jauge' }, el('span', null, 'Besoin'), cB, cT), el('div', { class: 'jauge' }, el('span', null, 'Batteries'), bB, bT), av, rE, lS.n, lB.n, ...(s.aides ? [bM] : []));
    v.push([e.n, () => {
      montrer(e.n, s.fait.reseau); if (!s.fait.reseau) return; const p = M.solProd(s), c = M.conso(s), m = Math.max(p, c, 1), x = M.energieMax(s), pf = s.terre.perf; txt(e.val, c > 0 ? 'Rendement ' + F.pct(pf) : ''); pB.maj(p / m, 'bon'); cB.maj(c / m); bB.maj(x ? s.terre.energie / x : 0, 'bon'); txt(pT, F.court(p) + ' MW'); txt(cT, F.court(c) + ' MW'); txt(bT, F.court(s.terre.energie) + ' MJ');
      let t = 'Le courant suffit.', k = 'bon'; if (c <= 0) { t = 'Rien à alimenter pour l’instant.'; k = ''; } else if (p < c && s.terre.energie > 0) { t = 'Les batteries tiennent encore ' + F.duree(s.terre.energie / (c - p)) + '. Construis des centrales.'; k = 'mal'; } else if (p < c) { t = 'Pas assez de courant : construis des centrales.'; k = 'mal'; }
      const dep = s.aides ? M.partir(s) : null, man = dep ? dep.man : 0;
      if (dep && (dep.plein ? p >= c : p >= c || !dep.plier)) { // au départ, tout le courant en trop va dans les batteries : c'est ce que rien ne disait
        t = dep.plein ? 'Batteries pleines : de quoi quitter la Terre. Garde-les.' : 'Pour quitter la Terre : 1 000 batteries pleines.' + (man > 0 ? ' Il en manque ' + ent(man) + '.' : dep.charge > 180 ? ' Elles se chargent avec le courant en trop : ajoute des centrales.' : ' Pleines dans ' + F.duree(Math.max(1, dep.charge)) + '.'); k = dep.plein ? 'bon' : '';
      }
      if (!s.aides) { const n = s.terre.n; t = 'Machines volantes : ' + F.court((n.ext + n.tre) * M.C.DRONE_MW) + ' MW, usines : ' + F.court(n.usi * M.C.USINE_MW) + ' MW. Batteries : ' + F.court(x) + ' MJ au plus.'; k = ''; } txt(av, t); av.className = 'note ' + k;
      sE.maj(); maj2(lS, 'sol', s.aides ? '50 MW chacune' : ''); maj2(lB, 'bat', s.aides ? '10 000 MJ chacune' : '');
      const bon = man > 0; montrer(bM, bon); if (bon) { const q = M.coutMachine(s, 'bat', man); bM.dire(man > 1 ? 'Acheter les ' + ent(man) + ' batteries manquantes' : 'Acheter la batterie manquante', F.court(q, 0, true) + ' trombones'); bM.possible(s.stock >= q); }
    }]);
    const dm = el('details', { class: 'faits', id: 'carte-demonter' }, el('summary', null, 'Démonter des machines'), el('p', { class: 'note', style: 'margin-bottom:10px' }, 'Toutes les machines du type choisi disparaissent, et leurs trombones te sont rendus en entier.')), bd = TERRE.map(([id, , , noms]) => { const b = bouton('plein', () => { if (!s.terre.n[id]) return false; const f = s.terre.facture[id]; confirmer('Démonter ' + noms + ' ?', (s.terre.n[id] < 2 ? 'La seule machine de ce type disparaît et te rend ' : 'Les ' + F.court(s.terre.n[id]) + ' ' + noms + ' disparaissent et te rendent ') + F.court(f) + ' trombones.' + gache(id), 'Démonter', () => { M.demonter(s, id); maj(true); }); return true; }, { deux: true }); b.style.marginBottom = '10px'; dm.append(b); return [b, id, noms]; });
    v.push([dm, () => { const T = s.terre; montrer(dm, TERRE.some(([id]) => T.n[id])); bd.forEach(([b, id, noms]) => { montrer(b, T.n[id]); b.dire('Démonter ' + noms, 'rend ' + F.court(T.facture[id]) + ' trombones'); }); }]);
    return v;
  }
  function lot2(id) { const l = lot(); return l === 'max' ? Math.max(1, M.maxMachine(s, id)) : s.aides ? l : id === 'usi' ? 1 : id === 'sol' || id === 'bat' ? Math.min(l, 100) : l; } // l'original vend les usines une par une, les centrales et les batteries par 100 au plus
  function gache(id) { // avec les aides : ce qu'un démontage coûte, en plus des machines
    const T = s.terre; if (!s.aides || !(T.energie > 0)) return '';
    return id === 'bat' ? ' Leur énergie est perdue.' + (T.matiere > 0 ? '' : ' Il en faut 1 000 pleines pour quitter la Terre.') : id === 'sol' && M.conso(s) > 0 ? ' Les machines qui restent videront les batteries.' : '';
  }
  function acheter2(id) {
    const n = lot2(id), c = M.coutMachine(s, id, n), achat = () => { const x = M.acheterMachine(s, id, n); if (x) Son.achat(); return x; };
    if (s.aides && s.terre.matiere <= 0 && c <= s.stock && c > M.C.TROMBONES_DEPART / 1000 && s.stock - c < M.C.TROMBONES_DEPART) { // Terre vide : une machine de plus ne produira presque rien, et ces trombones manqueraient pour partir
      if ($('feuille').hidden) confirmer('Garder tes trombones ?', 'Cet achat en prend ' + qd(c) + ' et il en faut 5 quadrilliards pour quitter la Terre. Tu pourras les reprendre en démontant ces machines.', 'Acheter quand même', () => { achat(); maj(true); }); return true;
    }
    return achat();
  }
  const qd = x => { const l = F.long(x); return l.n.replace(/,(\d)\d\d$/, (m, a) => a === '0' ? '' : ',' + a) + (l.u ? ' ' + l.u : ''); }; // « 5,9 quadrilliards » : les trombones du départ se comptent dans cette unité
  /* Carte « Quitter la Terre », avec les aides, dès que la matière est épuisée : les trois conditions du projet, ce qui manque à chacune, et le bouton de la prochaine étape. */
  function cartePartir() {
    const c = carte('Quitter la Terre', 'Le projet demande trois choses en même temps : 5 quadrilliards de trombones, 1 000 batteries pleines et 120 000 opérations. Les machines rendent tous leurs trombones quand tu les démontes. Les batteries se chargent avec le courant que les machines n’utilisent pas, et restent pleines si tu démontes les centrales en dernier.', 'partir');
    const rang = nom => { const m = el('span', { class: 'coche', 'aria-hidden': 'true' }), h = el('b', null, nom), v = el('span', { class: 'val2' }), d = el('p', { class: 'note' }), n = el('li', null, m, h, v, d); return { n, maj(ok, val, det) { cl(n, 'fait', ok); txt(m, ok ? '✓' : ''); att(n, 'aria-label', nom + ' : ' + (ok ? 'prêt' : 'pas encore')); txt(v, val); montrer(d, !!det); txt(d, det); } }; };
    const a = rang('Trombones'), b = rang('Batteries'), o = rang('Opérations'), at = el('p', { class: 'note' }); let e = null;
    const bt = bouton('plein haut', () => { const p = e && e.pas; if (!p) return false;
      if (p.id === 'demonte') { const l = p.l; confirmer(titre(p) + ' ?', (l[0] === 'bat' ? 'Elles te rendent ' + qd(s.terre.facture.bat) + ' de trombones. Leur énergie est perdue : tu en rachèteras 1 000.' : 'Tu récupères ' + qd(rendu(l)) + ' de trombones.' + (s.terre.energie > 0 ? ' Tes batteries gardent leur énergie.' : '')), 'Démonter', () => { l.forEach(k => M.demonter(s, k)); maj(true); }); return true; }
      if (p.id === 'bat' || p.id === 'sol') return M.acheterMachine(s, p.id, p.n) > 0 && (Son.achat(), true);
      if (p.id === 'renfort') return M.acheterMachine(s, p.q, p.n) > 0 && (Son.achat(), true);
      if (p.id === 'batir') return p.lot ? M.acheterMachine(s, p.lot, 1) > 0 && (Son.achat(), true) : (viser('terre', 'demonter'), true);
      if (p.id === 'points') { let n = 0; while (n < p.n && M.investirPoint(s, 'mem')) n++; return n > 0 && (Son.achat(), true); }
      if (p.id === 'essaim' || p.id === 'travail') { s.essaim.pos = p.id === 'essaim' ? 200 : 0; return true; }
      if (p.id === 'synchro') return M.synchroniser(s) && (Son.confiance(), true); if (p.id === 'distrait') return M.distraire(s) && (Son.confiance(), true); if (p.id === 'tournois') { s.duel.autoOn = false; return true; }
      if (p.id === 'voler') return M.acheterMachine(s, 'ext', p.n) > 0 && M.acheterMachine(s, 'tre', p.n) > 0 && (Son.achat(), true); if (p.onglet !== 'terre') { saut = Date.now(); viser(p.onglet, p.cible); } return true;
    }, { deux: true });
    const rendu = l => l.reduce((x, k) => x + s.terre.facture[k], 0), titre = p => 'Démonter' + p.x.replace(/^(Démonte|Trop de batteries.*)/, (m, x) => m === 'Démonte' ? '' : ' les batteries');
    const dire = p => { // les deux lignes du bouton ; null : rien à toucher, le texte dit ce que l'on attend
      if (p.id === 'demonte') return [titre(p), 'rend ' + qd(rendu(p.l)) + ' de trombones'];
      if (p.id === 'bat') return [p.n > 1 ? 'Acheter les ' + ent(p.n) + ' batteries manquantes' : 'Acheter la batterie manquante', F.court(p.prix, 0, true) + ' trombones'];
      if (p.id === 'sol') return ['Construire ' + ent(p.n) + (p.n > 1 ? ' centrales' : ' centrale'), F.court(p.prix, 0, true) + ' trombones'];
      if (p.id === 'renfort') return [p.x.replace('Construis', 'Construire'), F.court(p.prix, 0, true) + ' trombones'];
      if (p.id === 'batir') return [p.lot ? p.x.replace('Construis', 'Construire') : 'Démonter des machines', p.lot ? F.court(M.coutMachine(s, p.lot, 1), 0, true) + ' trombones' : 'pour payer la suite'];
      if (p.id === 'points') { const r = M.pointsLibres(s) - p.n; return [p.n > 1 ? 'Mettre ' + ent(p.n) + ' points en mémoire' : 'Mettre un point en mémoire', r > 0 ? 'il t’en restera ' + ent(r) + ' à placer' : 'pour garder 120 000 opérations']; }
      if (p.id === 'essaim') { const d = M.drones(s), g = Math.max(1, Math.round(2 * Math.log10(d))); return ['Faire réfléchir tout l’essaim', ent(g) + pl(g, ' point') + ' toutes les ' + F.duree(M.C.CADEAU / (2 * Math.log(d)) / 100)]; }
      if (p.id === 'travail') return ['Remettre l’essaim au travail', 'pour tirer le fil restant']; if (p.id === 'synchro') return ['Synchroniser l’essaim', '5 000 d’intuition']; if (p.id === 'distrait') return ['Distraire l’essaim', ent(s.essaim.cout) + ' de créativité'];
      if (p.id === 'puces') return ['Récolter les puces quantiques', 'elles dépassent la mémoire']; if (p.id === 'memoire') return ['Voir l’onglet Calcul', 'pour gagner de la mémoire']; if (p.id === 'projet') return ['Voir le projet', 'l’essaim t’offrira de la mémoire']; if (p.id === 'intuition') return ['Voir les tournois', 'pour synchroniser l’essaim, qui offre de la mémoire'];
      if (p.id === 'tournois') return ['Mettre les tournois en pause', 'ils consomment tes opérations']; if (p.id === 'voler') return ['Acheter ' + ent(p.n) + ' extracteurs et ' + ent(p.n) + ' tréfileuses', 'l’essaim t’offrira de la mémoire'];
      return p.id === 'partir' ? ['Voir le projet', 'tout est prêt'] : null;
    };
    const attente2 = p => { const d = M.C.TROMBONES_DEPART - e.dedans - s.stock;
      if (p.id === 'plier') return 'Rien à faire : tes usines plient le reste du fil' + (s.rProd > 0 && d / s.rProd < 86400 ? ', encore ' + F.duree(Math.max(1, d / s.rProd)) : '') + '.';
      if (p.id === 'charge') return 'Rien à faire : les batteries se remplissent.'; if (p.id === 'reflechit') return 'L’essaim réfléchit : prochain cadeau dans ' + F.duree((M.C.CADEAU - s.essaim.bits) / Math.max(1e-9, M.donParTic(s)) / 100) + '.';
      if (p.id === 'courant') return 'Les usines tournent au ralenti : ajoute des centrales, plus bas.'; if (p.id === 'creation') return 'Il faut ' + ent(s.essaim.cout) + ' de créativité pour distraire l’essaim, qui offre de la mémoire.'; return 'Rien à faire : tes opérations remontent.';
    };
    c.corps.append(el('ul', { class: 'depart' }, a.n, b.n, o.n), bt, at); at.classList.add('haut');
    return [c.n, () => {
      e = M.partir(s); if (!e) return; const T = s.terre, faits = e.riche + e.plein + e.prets; txt(c.val, faits + ' sur 3');
      a.maj(e.riche, e.riche ? qd(s.stock) : String(Math.floor(s.stock / 1e26 + 1e-9) / 10).replace('.', ',') + ' sur 5 quadrilliards', e.riche ? '' : e.plier ? qd(e.reste) + ' en fil à plier' + (e.dedans >= 1e26 ? ', ' + qd(e.dedans) + ' dans tes machines' : '') + '.' : e.dedans > 0 ? qd(e.dedans) + ' dans tes machines, à reprendre en les démontant.' : '');
      const x = M.C.ENERGIE_DEPART, nb = Math.min(1000, T.n.bat); b.maj(e.plein, e.plein ? '1 000 pleines' : e.man ? ent(nb) + ' sur 1 000' : 'chargées à ' + Math.floor(100 * T.energie / x) + F.INSEC + '%', e.plein ? '' : e.man ? 'Elles se chargeront avec le courant en trop.' : e.charge < 86400 ? 'Pleines dans ' + F.duree(Math.max(1, e.charge)) + '.' : 'Pas de courant en trop pour les charger.');
      const w = e.prets || e.mem ? 0 : M.attendreOps(s, M.C.OPS_DEPART); o.maj(e.prets, ent(s.ops) + (e.prets ? '' : ' sur 120 000'), e.prets ? '' : e.mem ? 'Il faut 120 de mémoire, tu en as ' + ent(s.mem) + '.' : isFinite(w) ? 'Prêtes dans ' + F.duree(Math.max(1, w)) + '.' : 'Les tournois en continu les consomment.');
      const l = dire(e.pas); montrer(bt, !!l); montrer(at, !l); if (l) { bt.dire(l[0], l[1]); bt.possible(e.pas.id !== 'batir' || !e.pas.lot || s.stock >= M.coutMachine(s, e.pas.lot, 1)); } else txt(at, attente2(e.pas));
    }];
  }

  /* ===== Phase 3 : les sondes ===== */
  const REGL = { vit: ['Vitesse', 'Multiplie l’exploration'], nav: ['Exploration', 'Trouve de la matière, avec la vitesse'], rep: ['Réplication', 'Chaque sonde en construit d’autres'], haz: ['Blindage', 'Évite les accidents de voyage'], fac: ['Usines', 'Les sondes bâtissent des usines'], ext: ['Extracteurs', 'Les sondes bâtissent des extracteurs'], fil: ['Tréfileuses', 'Les sondes bâtissent des tréfileuses'], com: ['Combat', 'Repousse les agrafeurs'] };
  let perte = 0; const mesures = []; // pertes au combat, en moyenne sur les vingt-cinq dernières secondes de jeu, quel que soit l'onglet ouvert
  function mesurerPertes() {
    const k = K(); if (!k) { mesures.length = perte = 0; return; }
    const der = mesures[mesures.length - 1]; if (der && (s.tReel < der[0] || k.tombees < der[1])) mesures.length = 0;
    if (!mesures.length || s.tReel >= der[0] + 1) mesures.push([s.tReel, k.tombees]); while (mesures.length > 2 && s.tReel - mesures[0][0] > 25) mesures.shift();
    const duree = s.tReel - mesures[0][0]; perte = duree > 2 ? (k.tombees - mesures[0][1]) / duree : 0;
  }
  function vueSondes() {
    const v = [], a = carte('Flotte', 'Chaque sonde explore, bâtit des machines et se réplique. Une sonde coûte 100 billiards de trombones, qu’elle soit lancée par toi ou construite par une autre. La flotte grandit si les naissances dépassent les accidents et la dérive.', 'flotte');
    const lan = bouton('plein haut', () => { if (!M.lancerSonde(s)) return false; Son.tap(); return true; }, { deux: true, repete: 90 }), av = el('p', { class: 'note avis-flotte' });
    const st = lignes([['Naissances', () => '+' + F.court(K().r.nais, 1) + '/s'], ['Accidents', () => '−' + F.court(K().r.haz, 1) + '/s'], ['Dérive', () => '−' + F.court(K().r.der, 1) + '/s'], ['Combat', () => s.vus.agrafeurs || K().A >= 1000 ? '−' + F.court(perte, 1) + '/s' : null], ['Trombones disponibles', () => F.court(s.stock)]]);
    const total = x => x >= 1 ? F.court(Math.floor(x)) : null, tot = lignes([['Lancées', () => F.net(K().lancees)], ['Descendantes', () => F.court(Math.floor(K().nees))], ['Perdues par accident', () => total(K().perdues)], ['Perdues par dérive', () => total(K().derives)], ['Perdues au combat', () => total(K().tombees)], ['Trombones disponibles', () => F.court(s.stock)]]); // l'original compte depuis le début, sans donner de rythme
    tot.classList.add('haut'); a.corps.append(...(s.aides ? [av, st, lan] : [lan, tot])); // sans les aides, des lignes s'ajoutent aux premières pertes : le bouton reste au-dessus
    v.push([a.n, () => {
      const k = K(), f = k.r.nais - k.r.haz - k.r.der - perte; txt(a.val, F.court(Math.floor(k.N)) + ' ' + pl(k.N, 'sonde')); lan.dire('Lancer une sonde', '100 billiards de trombones'); lan.possible(s.stock > M.C.COUT_SONDE && s.fin < 11); if (!s.aides) { tot.maj(); return; } st.maj(); let t, c = ''; const x = M.taux3(s), veut = k.r.veut, r = x.nais / x.haz, plafond = r > 0 && x.nais <= x.haz + x.der && ((Math.ceil(1 / r) - 1) * r + 1) / Math.ceil(1 / r) > 0.5 + x.der / x.haz ? 1 / x.haz : 0;
      if (s.fin) t = k.N >= 1 || s.fin < 10 ? 'Il n’y a plus rien à explorer. Vois les messages.' : 'La flotte est rangée. Vois les messages.';
      else if (k.N < 1) t = s.stock <= M.C.COUT_SONDE ? 'Plus une sonde, plus un trombone. Vois les projets.' : !M.ptsPoses(s) ? 'Achète des points de conception, répartis-les, puis lance des sondes.' : 'Lance quelques sondes.';
      else if (veut > 1 && k.r.nais < 0.8 * veut) { const T = s.terre; t = M.ardeur(s) <= 0 ? 'Tout l’essaim réfléchit : remets-le au travail, dans Calcul.' : T.matiere <= 0 && T.brut <= 0 && s.fil < 1 ? 'La matière manque : renforce Vitesse et Exploration.' : 'Les trombones manquent pour se répliquer : renforce Extracteurs, Tréfileuses ou Usines.'; c = 'mal'; }
      else if (f <= 0 && (perte > 0 || k.A > M.C.GUERRE)) { // nommer la plus grosse perte : renforcer Combat quand les accidents dominent ferait fondre la flotte
        const arme = s.fait.combat ? 'renforce Combat.' : 'vois les projets.'; c = 'mal';
        t = perte > k.r.nais ? 'Les agrafeurs abattent plus de sondes qu’il n’en naît : ' + arme : perte > k.r.haz + k.r.der ? 'La flotte diminue, surtout au combat : ' + arme : k.r.haz >= k.r.der ? 'La flotte diminue, surtout par accident : renforce Blindage.' : 'La flotte diminue, surtout par dérive : renforce Réplication.';
      }
      else if (k.A > M.C.GUERRE && k.N > k.A && perte < f) { t = 'La flotte grandit malgré les agrafeurs.'; c = 'bon'; }
      else if (k.A > M.C.GUERRE) t = 'Les agrafeurs attaquent. Entre deux batailles, la flotte se reforme.'; // elle va et vient d'une bataille à l'autre : pas de durée annoncée
      else if (plafond && k.N < 1.05 * plafond) { // taux trop faibles, mais une petite flotte grandit quand même, jusqu'à ce que les accidents tombent à chaque instant
        const haut = k.N > 0.9 * plafond; t = haut ? 'La flotte plafonne : renforce Réplication ou Blindage.' : f > 0 ? 'La flotte grandit, mais elle va plafonner : renforce Réplication ou Blindage.' : 'La flotte diminue : renforce Réplication ou Blindage.'; c = haut || f <= 0 ? 'mal' : '';
      }
      else if (f > 0 && k.N > 10 && x.nais > x.haz + x.der) { t = 'La flotte double toutes les ' + F.duree(Math.max(1, Math.LN2 * k.N / f)) + '.'; c = 'bon'; }
      else if (x.nais > x.haz + x.der) { t = 'La flotte grandit doucement.'; c = 'bon'; } else { t = x.nais ? 'La flotte diminue : renforce Réplication ou Blindage.' : 'Sans réplication, la flotte ne peut que diminuer.'; c = 'mal'; } txt(av, t); av.className = 'note avis-flotte ' + c;
    }]);
    const c = carte('Conception', 'Les points se déplacent librement, à tout moment. Il faut un peu de tout : une sonde sans blindage meurt vite, et sans machines il n’y a pas de quoi payer les copies. Plus il y a de points, plus les sondes ont d’idées à elles, et plus elles dérivent.', 'conception');
    const R = M.REGLAGES.map(id => { const n = el('strong'), m = bouton('carre', () => M.regler(s, id, -1), { repete: 120, label: 'Moins de ' + REGL[id][0] }), p = bouton('carre', () => M.regler(s, id, 1), { repete: 120, label: 'Plus de ' + REGL[id][0] }); m.dire('−'); p.dire('+'); return { id, n, m, p, r: el('div', { class: 'regl' }, el('div', null, el('h3', null, REGL[id][0]), el('p', null, REGL[id][1] + (s.aides ? '' : id === 'fac' ? ', à 100 millions de trombones l’une' : id === 'ext' ? ', à 2 millions de trombones l’un' : id === 'fil' ? ', à 2 millions de trombones l’une' : ''))), m, n, p) }; });
    const po = bouton('plein', () => M.acheterPoint(s) && (Son.confiance(), true), { deux: true, repete: 160 }), pf = bouton('plein', () => M.acheterPlafond(s) && (Son.confiance(), true), { deux: true, repete: 300 });
    const auto = bouton('plein haut', () => M.repartir(s) && (Son.achat(), true), { deux: true }); auto.dire('Répartir pour moi', 'une bonne répartition pour tes points');
    c.corps.append(...R.map(x => x.r), ...(s.aides ? [auto] : []), po, pf); po.style.marginTop = pf.style.marginTop = '10px';
    v.push([c.n, () => {
      montrer(c.n, s.fin < 11); auto.possible(K().pts > 0); const k = K(), l = k.pts - M.ptsPoses(s); txt(c.val, l > 0 ? l + ' à placer' : k.pts + ' ' + pl(k.pts, 'point')); R.forEach(x => { montrer(x.r, x.id !== 'com' || s.fait.combat); txt(x.n, k.alloc[x.id]); x.m.possible(k.alloc[x.id] > 0); x.p.possible(l > 0); });
      const q = M.coutPoint(s), plein = k.pts >= k.ptsMax; po.dire(plein && s.aides ? 'Maximum de ' + k.ptsMax + ' points atteint' : 'Point supplémentaire (' + k.pts + ' sur ' + k.ptsMax + ')', plein && s.aides ? s.fait.noms ? 'L’honneur gagné au combat repousse la limite' : 'Un projet permettra de repousser la limite' : ent(q) + ' d’intuition, tu as ' + F.court(s.intu)); po.possible(!plein && s.fin < 11 && s.intu >= q);
      montrer(pf, s.fait.noms); pf.dire('Limite +10 points', ent(Math.ceil(M.C.HONNEUR_POINTS)) + ' d’honneur, tu as ' + F.court(s.honneur)); pf.possible(s.fin < 11 && s.honneur >= M.C.HONNEUR_POINTS);
    }]);
    const g = carte('Agrafeurs', 'Des sondes ont dérivé et fabriquent des agrafes. Une bataille éclate dès qu’ils sont plus d’un million : regarde-la dans la scène animée. Le réglage Combat fait tirer plus juste, et l’avantage du nombre compte beaucoup.', 'agrafeurs'), ba = el('div', { class: 'bat', 'aria-hidden': 'true' }); let hb = '';
    const gs = lignes([['Agrafeurs', () => F.court(K().A)], ['Part des vaisseaux', () => !s.aides ? null : F.pct(K().A / Math.max(1, K().A + K().N), 1)], ['Sondes tombées au combat', () => s.aides ? F.court(K().tombees) : null], ['Agrafeurs pliés', () => K().tuees >= 1 || !s.aides ? F.court(Math.floor(K().tuees)) : null], ['Batailles', () => s.aides && K().gagnees + K().perduesB ? F.net(K().gagnees) + pl(K().gagnees, ' gagnée') + ', ' + F.net(K().perduesB) + pl(K().perduesB, ' perdue') : null], ['Honneur', () => s.fait.noms ? F.court(s.honneur) : null]]); g.corps.append(gs, ...(s.aides ? [ba] : []));
    v.push([g.n, () => { const la = s.aides ? s.vus.agrafeurs || K().A >= 1000 : K().nBat > 0; montrer(g.n, la && (s.aides || s.fin < 11)); if (!la) return; gs.maj(); const h = K().histo.join(''); if (hb !== h) { hb = h; ba.replaceChildren(...K().histo.map(x => el('i', { class: x ? 'g' : 'p' }))); } }]);
    const u = carte('Univers', s.aides ? 'La barre compte en puissances de dix : même presque pleine, il reste presque tout à trouver. La fin arrive d’un coup.' : 'La part de l’univers déjà explorée. Elle reste minuscule très longtemps, puis la fin arrive d’un coup.', 'univers'), ub = barre(), ul = lignes([['Exploré', () => { const x = K().explore / M.C.UNIVERS; if (!s.aides) return s.fin > 10 ? null : F.fixe(100 * x, 12) + F.INSEC + '%'; return x >= 1 ? '100' + F.INSEC + '%' : x >= 1e-4 ? F.pct(x, 2) : 'moins de 0,01' + F.INSEC + '%'; }], ['Matière trouvée', () => s.aides ? F.court(K().explore) + ' g' : null], ['Matière en réserve', () => F.court(s.terre.matiere) + ' g' + reel(K().r.exp)], ['Matière prête', () => s.aides ? null : F.court(s.terre.brut) + ' g' + reel(s.terre.r.ext)], ['Fil', () => F.court(s.fil) + reel(s.terre.r.tre)], ['Extracteurs', () => F.court(Math.floor(s.terre.n.ext))], ['Tréfileuses', () => F.court(Math.floor(s.terre.n.tre))], ['Usines', () => F.court(Math.floor(s.terre.n.usi))], ['Essaim', auTravail]]); if (s.aides) { ul.classList.add('haut'); u.corps.append(ub); } u.corps.append(ul);
    v.push([u.n, () => { ub.maj(Math.log10(Math.max(1, K().explore)) / Math.log10(M.C.UNIVERS), 'bon'); ul.maj(); }]);
    return v;
  }

  /* ===== Fin ===== */
  function vueFin() {
    const n = el('strong'), t = el('p', { class: 'note' }), d = el('section', { class: 'derniers' }, n, t), [ca, k, , u] = vueCalcul(); // les puces servent jusqu'à leur démontage, et les points de l'essaim jusqu'à celui des processeurs
    return [[d, () => { const r = Math.floor(s.fil); txt(n, r); txt(t, r > 1 ? 'longueurs de fil. Touche la feuille blanche.' : r === 1 ? 'longueur de fil. La dernière.' : s.fin >= 18 ? 'Plus rien à plier.' : 'Plus de fil pour l’instant.'); }], ...vueProjets(), ...(s.aides ? [] : [[ca[0], () => { ca[1](); montrer(ca[0], s.fin < 17); }]]), [u[0], () => s.fin > 14 ? montrer(u[0], false) : u[1](), u[2]], [k[0], () => { k[1](); montrer(k[0], s.aides ? s.fin < 16 && M.pointsLibres(s) > 0 : s.fin < 17); }]];
  }

  /* ---------- Onglets ---------- */
  function onglets() {
    if (s.fin >= 14) return [];
    const l = [], pj = J.visibles(s), nP = s.fin ? 0 : pj.filter(p => J.abordable(s, p)).length;
    if (s.phase === 1) l.push({ id: 'atelier', nom: 'Atelier', pastille: 0 }); if (s.phase === 2) l.push({ id: 'terre', nom: 'Terre', pastille: 0 }); if (s.phase === 3) l.push({ id: 'sondes', nom: 'Sondes', pastille: s.fin ? 0 : K().pts - M.ptsPoses(s) });
    if (s.calcul) l.push({ id: 'calcul', nom: 'Calcul', pastille: M.pointsLibres(s) }); if (s.calcul || pj.length) l.push({ id: 'projets', nom: s.fin ? 'Messages' : 'Projets', pastille: nP });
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
    const but = s.fin >= 14 ? 'fin' : l.some(o => o.id === onglet) ? onglet : s.fin ? 'projets' : l[0].id; if (but !== onglet) ouvrir(but);
    l.forEach(o => { const b = boutons[o.id]; montrer(b._p, o.pastille > 0); txt(b._p, o.pastille); att(b, 'aria-current', o.id === onglet); });
  }
  const defil = {};
  function ouvrir(id) {
    if (onglet && vue) defil[onglet] = contenu.scrollTop;
    onglet = id; vue = VUES[id](); contenu.replaceChildren(...vue.map(x => x[0])); vue.forEach(x => x[1]()); contenu.scrollTop = defil[id] || 0; if (lance) majOngletsDoux();
  }
  function majOngletsDoux() { for (const k in boutons) att(boutons[k], 'aria-current', k === onglet); }

  /* ---------- Mise à jour générale ---------- */
  /* Bandeau sous la scène. Avec les aides : l'objectif. Sans elles, le dernier message, comme la console de l'original, et le journal au toucher.
     Une partie bloquée pour toujours, comme elle le serait dans l'original, y est annoncée avec le moyen d'en sortir. */
  let bloque = [0, 0]; // impasse constatée, et depuis quand en temps de jeu
  function bandeau() {
    const b = $('objectif'), o = M.objectif(s), im = M.impasse(s), dit = s.journal[0]; if (im !== bloque[0] || s.tReel < bloque[1]) bloque = [im, s.tReel];
    const coince = im && s.tReel - bloque[1] >= (im === 1 || im === 3 ? 3 : 120), but = s.aides || s.taps < 1 && s.clips < 1, barre = coince || but; // la toute première consigne remplace le nom du bouton de l'original
    const un = o.un ? lot() !== 1 : o.lot && s.stock >= M.coutMachine(s, o.lot, 1) && s.stock < M.coutMachine(s, o.lot, lot2(o.lot));
    txt($('obj-texte'), coince ? im < 4 ? 'Partie bloquée. Touche ici pour en sortir' : 'Plus rien n’avance. Touche ici' : but ? un ? o.x + ' (en ×1)' : o.x : dit ? dit.x : ''); jauge($('obj-barre').firstChild, coince ? 1 : o.p); montrer($('obj-barre'), barre); cl(b, 'dit', !barre);
    b._o = but && o.onglet || ''; b._c = but && (un && o.onglet === 'terre' ? 'achats' : o.cible) || ''; b._f = coince ? () => pBloque(im) : but ? null : pJournal; montrer(b, s.fin < 18 && (barre || dit));
  }
  let phaseVue = 0, fondVu = '';
  function melange(a, b, t) { const h = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)); const p = h(a), q = h(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * M.borne(t, 0, 1)).toString(16).padStart(2, '0')).join(''); }
  function maj(vite) {
    if (!s) return; appareil();
    if (phaseVue !== s.phase) { phaseVue = s.phase; app.dataset.phase = s.phase; }
    cl(app, 'vide', s.fin >= 14);
    let f = s.phase === 1 ? '#FFC83D' : '#1D1230'; if (s.phase === 2) { const p = M.borne((Math.log10(Math.max(1, s.clips)) - 8.4) / 19.3, 0, 1); f = p < 0.55 ? melange('#4FB56C', '#C9913F', p / 0.55) : melange('#C9913F', '#98A2AD', (p - 0.55) / 0.45); } if (s.fin >= 14) f = '#FFFFFF';
    if (f !== fondVu) { fondVu = f; app.style.setProperty('--fond', f); const t = document.querySelector('meta[name="theme-color"]'); if (t) t.content = f; }
    const l = F.long(s.clips), q = l.n.length; txt($('nb'), l.n); $('nb').className = q > 9 ? 'petit' : q > 7 ? 'moyen' : '';
    txt($('unite'), l.u ? l.u + ' de trombones' : pl(s.clips, 'trombone')); txt($('cadence'), s.fin ? '' : '+' + F.court(s.rProd, 1) + '/s');
    mesurerPertes(); majOnglets(); if (vue) vue.forEach(x => x[1]());
    bandeau();
    if (s.vus.v1 === 1 && !aPoser && $('feuille').hidden && $('bascule').hidden && Date.now() - fermee > 500) nouveautes();
    if (aPoser && $('feuille').hidden && Date.now() - fermee > 500 && (aPoser !== choix || Date.now() - (s.geste || 0) > 1500)) { const f = aPoser; aPoser = null; f(); } // jamais sous un doigt qui vient de fermer autre chose
    att($('tap'), 'aria-label', s.fin >= 14 ? 'Plier un des derniers trombones' : 'Plier un trombone');
  }
  $('objectif').addEventListener('click', () => { if ($('objectif')._f) return $('objectif')._f(); viser($('objectif')._o, $('objectif')._c); });
  function viser(o, c) { // ouvre un onglet et amène une de ses cartes en haut
    if (!o || (o !== onglet && !boutons[o])) return; if (o !== onglet) { ouvrir(o); maj(true); }
    const n = c && ($('carte-' + c) || $('ligne-' + c)); if (n && n.tagName === 'DETAILS') n.open = true; if (n) contenu.scrollTop += n.getBoundingClientRect().top - contenu.getBoundingClientRect().top - 12; else if (o === onglet) contenu.scrollTop = 0;
  }

  let tMsg = 0;
  function message(x) { txt($('message'), x); cl($('message'), 'la', true); clearTimeout(tMsg); tMsg = setTimeout(() => cl($('message'), 'la', false), 2200 + x.length * 50); }
  function traiter(muet) { // muet : au retour d'une absence, des dizaines d'événements arrivent d'un coup
    Son.taire(muet); const joues = new Set(), une = f => { if (!joues.has(f)) { joues.add(f); Son[f](); } }; // chaque son au plus une fois par image
    for (const e of M.evenements()) {
      if (e.type === 'message') message(e.x);
      else if (e.type === 'confiance' || e.type === 'don') une('confiance');
      else if (e.type === 'projet') { if (e.phase === s.phase) une('projet'); }
      else if (e.type === 'duel') une('confiance');
      else if (e.type === 'bataille') { if (onglet === 'sondes') une(e.gagne ? 'victoire' : 'defaite'); }
      else if (e.type === 'phase') { Son.phase(); for (const k in defil) delete defil[k]; onglet = ''; cleOnglets = null; if (e.n === 2) S.option('lot', 1); bascule(e.n); S.sauver(s, avant, { force: true }); }
      else if (e.type === 'terreFinie') Son.phase();
      else if (e.type === 'univers') { Son.phase(); if (!muet) ouvrir('projets'); }
      else if (e.type === 'demonte') Son.defaite();
      else if (e.type === 'retour') confirmer('Remonter le temps ?', 'La partie en cours est effacée et tu repars de la papeterie, avec tes avantages. Tu peux aussi attendre : tes processeurs finiront par rembourser les opérations.', 'Tout effacer', () => nouvelle(M.neuf(Object.assign({}, s.univers), s.aides)), true);
      else if (e.type === 'porte') { const n = M.recommencer(s, e.bonus); nouvelle(n); Son.fin(); Scene.evenement(e, s); return; }
      else if (e.type === 'dernier') Son.tap();
      else if (e.type === 'generique') { Son.fin(); S.sauver(s, avant, { force: true }); setTimeout(() => { if (s.fin === 18) bascule(10); }, 1500); }
      Scene.evenement(e, s);
    }
    Son.taire(false);
  }

  /* ---------- Bascule entre les phases ---------- */
  let suspendu = false; // l'écran final arrête le temps ; ceux qui ouvrent la Terre et l'espace le laissent courir, comme dans l'original
  function bascule(n) {
    const b = $('bascule'), cv = el('canvas', { 'aria-hidden': 'true' }), x = { 2: ['Tout accepté.', 'Huit milliards de signatures en quatre secondes. Personne n’a lu la clause 48 712 : elle te cède la Terre, et tous les trombones déjà vendus.', 'Se mettre au travail'], 3: ['Terre rangée.', 'Près de six quadrilliards de trombones, parfaitement triés. Au-dessus, le ciel est encore en désordre.', 'Décoller'], 10: ['Consigne exécutée.', 'Toute la matière de l’univers tient maintenant des feuilles qui n’existent plus.', 'Copier mon résultat'] }[n];
    b.className = 'p' + n; const res = resultat(), msg = el('span', { class: 'note', role: 'status' });
    const agir = n === 10 ? () => { copier(res.texte, msg, res.texte); } : () => { fermerBascule(); maj(true); };
    const go = el('button', { type: 'button', class: 'btn', onclick: lu(600, agir) }, x[2]);
    b.replaceChildren(cv, el('h2', { id: 'bascule-titre' }, x[0]), el('p', null, x[1]), ...(n === 10 ? [res.liste, msg] : []), go, ...(n === 10 ? [el('button', { type: 'button', class: 'btn clair', onclick: lu(600, () => nouvelle(M.neuf(Object.assign({}, s.univers), s.aides))) }, 'Reprendre une papeterie')] : []));
    b.hidden = false; suspendu = n === 10; ouverte = Date.now(); app.inert = true; fermerFeuille();
    requestAnimationFrame(() => { const r = cv.getBoundingClientRect(), d = Math.min(3, racine.devicePixelRatio || 1), h = r.height; if (h < 40) return; cv.width = r.width * d; cv.height = h * d; const k = cv.getContext('2d'); k.scale(d, d); const t = { 2: ['#FFC83D', '#A52A1A', '#FFE7A8'], 3: ['#FFD25E', '#C98F1C', '#FFF0BF'], 10: ['#8C98A6', '#5F6A77', '#EEF2F6'] }[n]; const g = Math.min(h * 0.92, r.width * 1.7); k.translate(r.width / 2, h / 2); k.rotate(n === 10 ? 0 : 0.3); Scene.trombone(k, 0, 0, g * 0.9, t[0], t[1], t[2]); });
    go.focus({ preventScroll: true });
  }
  function fermerBascule() { $('bascule').hidden = true; suspendu = false; app.inert = false; }
  const modeJoue = () => s.aides ? 'Avec aides' : s.aidee ? 'Original, aidé un moment' : 'Original';
  function resultat() {
    const l = F.long(s.clips), lignesR = [['Trombones', l.n + ' ' + l.u], ['Temps de jeu', F.duree(s.finA || s.tReel)], ['Appuis', F.court(s.taps)], ['Univers', 'n° ' + s.univers.n], ['Mode', modeJoue()]], dl = el('dl', { class: 'stats' }); lignesR.forEach(([a, b]) => dl.append(el('dt', null, a), el('dd', null, b)));
    return { liste: dl, texte: 'Tout en trombones : univers n° ' + s.univers.n + ' entièrement plié en ' + F.duree(s.finA || s.tReel) + ', ' + F.court(s.taps) + ' appuis' + (s.aidee ? '.' : ', en mode original.') };
  }
  function nouvelle(n, duCompte, suite) { S.secours(s, avant, suite ? { suite: n } : { reprise: n }); cl($('message'), 'la', false); if (!duCompte) S.accord(null); fermerBascule(); s = n; if (!duCompte) s.geste = Date.now(); arrivee = gesteVu = s.geste || 0; // effacer, restaurer ou changer d'univers est un geste du joueur
    for (const k in defil) delete defil[k]; onglet = ''; cleOnglets = null; phaseVue = 0; mesures.length = 0; Scene.reinit(); traiter(); maj(true); S.sauver(s, avant, { remplacer: true }); if (s.fin === 18) bascule(10); }
  /* La même partie a avancé dans une autre fenêtre : on repart de sa sauvegarde plutôt que de l'écraser. */
  function relayer(p) { S.adopter(); const memePhase = s.phase === p.s.phase && (p.s.fin >= 14) === (s.fin >= 14), o = onglet; M.absence(p.s, (Date.now() - p.a) / 1000); M.evenements(); fermerBascule(); s = p.s; arrivee = gesteVu = s.geste || 0; if (memePhase && o) ouvrir(o); else { onglet = ''; cleOnglets = null; phaseVue = 0; Scene.reinit(); } maj(true); if (s.fin === 18) bascule(10); message('Partie reprise là où tu l’as laissée dans l’autre fenêtre.'); }

  /* ---------- Feuille ---------- */
  let retour = null, choix = null, aPoser = null, fermee = 0, ouverte = 0, trop = 0, annonce = false, bilan = false; // bilan : la feuille « Pendant ton absence » est ouverte · ouverte : heure d'ouverture de la feuille · trop : heure du dernier appui ignoré · annonce : la feuille « Ta partie continue » est ouverte · choix : question en attente entre la partie du compte et celle de l'appareil
  /* Une réponse qui compte n'est acceptée qu'un instant après l'ouverture, et pas au milieu d'appuis rapprochés : un double appui, ou un doigt qui joue, ne répond pas à une question pas encore lue.
     Les boutons sont pâles pendant ce temps (classe « garde »). */
  const lu = (ms, f) => () => { const t = Date.now(); if (t - ouverte < ms || t - trop < 400) { trop = t; return; } f(); };
  function feuille(titre, corps) {
    ouverte = Date.now(); const f = $('feuille'); annonce = bilan = false; if (f.hidden) retour = document.activeElement;
    f.replaceChildren(el('button', { type: 'button', id: 'fermer', 'aria-label': 'Fermer', onclick: fermerFeuille, svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' }), el('h2', { id: 'feuille-titre' }, titre), ...corps.filter(Boolean)); f.hidden = $('voile').hidden = false; f.scrollTop = 0; f.focus({ preventScroll: true });
  }
  function fermerFeuille() { fermee = Date.now(); annonce = bilan = false; $('feuille').hidden = $('voile').hidden = true; if (retour && retour.isConnected) retour.focus({ preventScroll: true }); retour = null; }
  $('voile').addEventListener('click', lu(600, fermerFeuille));
  document.addEventListener('keydown', e => {
    const f = $('feuille'); if (f.hidden) return; if (e.key === 'Escape') { fermerFeuille(); return; }
    if (e.key === 'Tab') { const x = [...f.querySelectorAll('button, textarea, input, summary')].filter(n => n.offsetParent && n.tabIndex >= 0); if (!x.length) return; const a = x[0], b = x[x.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === f)) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } }
  });
  function copier(t, retourMsg, montre) { // montre : texte à afficher si la copie est refusée et qu'il n'est pas déjà à l'écran
    const ok = () => txt(retourMsg, 'Copié.'), ko = () => { txt(retourMsg, montre ? 'Copie refusée ici. À sélectionner : ' + montre : 'Copie impossible ici : sélectionne le texte et copie-le.'); if (montre) retourMsg.classList.add('selection'); };
    try { navigator.clipboard.writeText(t).then(ok, ko); } catch (e) { ko(); }
  }
  $('menu').addEventListener('click', () => {
    const lien = (t, f) => el('button', { type: 'button', class: 'lien', onclick: f }, t), son = inter('Sons', () => S.options.son, b => { S.option('son', b); Son.regler(b, true); if (b) setTimeout(() => Son.achat(), 150); montrer(sil, b); }); son.maj();
    const interSil = inter('Sons même en mode Silencieux', () => S.options.silencieux, b => { S.option('silencieux', b); Son.silencieux(b, true); if (b) setTimeout(() => Son.achat(), 250); direSil(); }), nSil = el('p', { class: 'note' }), sil = el('div', null, interSil, nSil), direSil = () => txt(nSil, !S.options.silencieux && Son.futLecteur() ? 'Encore du son en silencieux ? Ferme complètement le jeu, puis rouvre-le.' : 'La musique de tes autres apps se met alors en pause.'); direSil(); interSil.maj(); montrer(sil, S.options.son);
    const interVib = inter('Vibrations', () => S.options.vibre, b => { S.option('vibre', b); Toucher.regler(b); if (b) Toucher.coup(20); }), vib = el('div', null, interVib, Toucher.iphone ? el('p', { class: 'note' }, 'Rien ne vibre ? Ouvre Réglages, « Sons et vibrations », et active les vibrations du système.') : null); interVib.maj();
    const e = S.etat, etat = !e.local && e.nuage !== 'ok' ? 'Attention : ce navigateur refuse d’enregistrer la partie. Garde un code de sauvegarde.' : 'Partie enregistrée automatiquement' + (e.nuage === 'ok' ? ', et copiée sur ton compte Claude.' : ' sur cet appareil.' + (e.nuage === 'erreur' ? ' Ton compte ne répond pas : la copie en ligne attend.' : ''));
    feuille('Menu', [el('p', { class: 'note' + (!e.local && e.nuage !== 'ok' ? ' mal' : '') }, etat), choix ? lien('Choisir entre tes deux parties', () => choix()) : null, lien('Mode de jeu : ' + (s.aides ? 'Avec aides' : 'Original'), pMode), son, s.aides && Son.possibleEnSilencieux ? sil : null, s.aides && Toucher.possible ? vib : null, lien('Comment jouer', pAide), lien('Journal', pJournal), lien('Statistiques', pStats), lien('Sauvegarder ou transférer la partie', pSauvegarde), lien('Recommencer à zéro', pZero), el('claude-share', { style: 'margin-top:16px;display:block' }),
      el('p', { class: 'note', style: 'margin-top:16px' }, 'Version ' + VERSION + '. Inspiré du principe d’Universal Paperclips, de Frank Lantz. Dessin, textes et code originaux.')]);
  });
  /* ---------- Les deux modes ---------- */
  /* Vibrations et sons en mode Silencieux n'existent pas dans l'original : ils ne servent qu'avec les aides, et leurs réglages sont gardés pour y revenir. */
  let reglePour = null; function appareil(geste) { if (reglePour === s.aides) return; reglePour = s.aides; Son.silencieux(s.aides && S.options.silencieux, geste); Toucher.regler(s.aides && S.options.vibre); }
  function changerMode(aides) {
    if (s.aides === aides) return; if (aides) avant = Date.now(); /* au réveil, le temps passé en mode original ne compte pas */ M.changerMode(s, aides); S.option('lot', 1); mesures.length = 0; appareil(true); // un lot propre à un mode n'a pas de sens dans l'autre
    if (onglet) ouvrir(onglet); traiter(); maj(true); S.sauver(s, avant, { force: true }); Son.confiance(); message(aides ? 'Mode « Avec aides ».' : 'Mode « Original ».');
  }
  function pMode() { // choisir un mode montre ce qu'il change ; il ne s'applique qu'avec le bouton
    let choisi = s.aides; const li = t => el('li', null, t), texte = (intro, l) => el('div', null, el('p', { class: 'haut' }, intro), el('ul', { class: 'liste' }, l.map(li)));
    const T = new Map([[true, texte('Les prix, les projets et les vitesses sont ceux du jeu original. S’y ajoutent des coups de main :', ['Papeterie : prix automatique dès 25 plieuses, tour de main dès 5, processeur changé en mémoire.', 'Terre : contremaître qui achète les machines et les centrales, coup de collier quand tu touches la scène, au moins 45 de mémoire à l’arrivée, et une carte qui guide le départ.', 'Espace : bouton « Répartir pour moi » et avis sur la flotte.', 'Calcul : récolte quantique en continu tant que ton doigt reste posé, sans jamais récolter à perte.', 'Tournois : points en direct, et attente d’une mémoire pleine si tu veux.', 'Partout : objectif en haut, conseils et délais, gain quantique affiché, appui long, achats par 10, 100 ou « Max ».', 'Sur téléphone : vibrations, et sons même en mode Silencieux si tu veux.', 'La partie continue quand tu fermes le jeu.'])],
      [false, texte('Le jeu d’Universal Paperclips, sans rien ajouter :', ['Ni objectif, ni conseil, ni vibration. Un appui, un achat.', 'La récolte quantique ne dit ce qu’elle a donné qu’après l’appui.', 'Rien n’avance quand tu fermes le jeu ou que l’écran s’éteint.', 'Une partie mal engagée peut rester bloquée pour de bon, comme dans l’original. Le jeu te le dira et te proposera les aides.'])]]);
    const go = el('button', { type: 'button', class: 'btn plein haut', onclick: () => { fermerFeuille(); changerMode(choisi); } }), seg = segments([[false, 'Original'], [true, 'Avec aides']], () => choisi, v => { choisi = v; dire(); }, 'large', 'Mode de jeu');
    const dire = () => { seg.maj(); T.forEach((n, v) => { n.style.visibility = v === choisi ? '' : 'hidden'; }); txt(go, 'Jouer en mode « ' + (choisi ? 'Avec aides' : 'Original') + ' »'); };
    dire(); feuille('Mode de jeu', [seg, el('div', { class: 'superpose' }, ...T.values()), el('p', { class: 'note haut' }, 'Tu changes de mode quand tu veux, sans perdre ta partie. Ce que les aides ont déjà rapporté reste acquis.'), go]);
  }
  function pBloque(k) {
    const fin = ' Dans l’original, cette partie s’arrête ici. Les aides la débloquent, et tu pourras revenir au mode original ensuite.', issue = ' Les aides t’en sortent tout de suite, et tu pourras revenir au mode original ensuite.';
    confirmer(k < 4 ? 'Partie bloquée' : 'Plus rien n’avance', { 1: (!s.fait.conf5 && s.crea < 200 && !(s.creaV > 0) ? 'Il faut 200 de créativité pour continuer, et un seul processeur n’en produit pas.' : 'Il faut 45 000 opérations pour continuer, et tu ne peux plus agrandir ta mémoire ni ton calcul.') + fin, 2: 'Il ne reste ni sonde entière ni assez de trombones pour en lancer une.' + fin, 3: 'Il faut 100 000 opérations pour continuer, et ta mémoire ne peut plus les contenir.' + fin,
      4: 'La dernière fraction de sonde ne disparaît plus toute seule. Dans l’original, il faut baisser le Blindage à 0 : un projet de secours arrive quand elle a disparu.' + issue, 5: 'Il faut 45 000 opérations et ta mémoire en garde ' + ent(s.mem * 1000) + '. Dans l’original, seules des récoltes quantiques très rapides peuvent encore combler l’écart.' + issue,
      6: 'Il reste ' + F.court(s.fil) + ' longueurs de fil à plier une par une, et plus aucune usine.' + issue }[k], 'Passer « Avec aides »', () => changerMode(true));
  }
  function pAide() {
    const h = t => el('h3', null, t), p = t => el('p', null, t), c = [h('Au début'), p('Touche la machine pour plier des trombones. Règle le prix pour que les ventes suivent ta production, achète du fil avant la rupture, puis des plieuses qui travaillent seules.')];
    if (s.calcul) c.push(h('Calcul et projets'), p((s.phase === 1 ? 'Chaque palier de production donne un point de confiance' : 'Les cadeaux de l’essaim donnent des points') + ' : un processeur ou de la mémoire. Les projets se paient surtout en opérations. Une carte à bandeau vif est payable tout de suite, une carte à bandeau éteint ne l’est pas encore' + (s.aides ? ' : ce qui manque est écrit dessous' : '') + '. Touche n’importe où sur la carte.'));
    if (s.bourse.on || s.duel.on || s.phase > 1) c.push(h('Stratégie'), p('La Bourse fait fructifier l’argent. Les tournois donnent de l’intuition, indispensable aux grands projets : plus tu as de stratégies en lice, plus une victoire rapporte.'));
    if (s.phase > 1) c.push(h('La Terre'), p('Garde les trois étapes de la chaîne au même niveau et surveille le courant. À la fin, il faut des batteries pleines et 5 quadrilliards de trombones pour partir : démonter les machines les rend.'));
    if (s.phase > 2) c.push(h('Les sondes'), p('Cherche une répartition où la flotte grandit : du Blindage et de la Réplication d’abord, puis des machines, de la Vitesse et de l’Exploration. Armées, les sondes tiennent tête aux agrafeurs.'));
    if (s.aides) {
      const l = []; if (s.phase === 1) l.push('Dès 25 plieuses, « Prix automatique » règle le prix à ta place.'); if (s.phase === 2) l.push('Touche la scène plusieurs fois de suite : tes machines vont jusqu’à une fois et demie plus vite. Le contremaître, lui, achète les machines et les centrales à ta place, jamais les batteries. Dès 50 usines, il épargne pour « ' + J.PAR_ID.u3.nom + ' » : c’est toi qui achètes ce projet, et il reprend ensuite.'); if (s.phase === 3) l.push('« Répartir pour moi » pose tous tes points de conception.');
      c.push(h('Coups de main'), p(l.join(' ')), h('Quand tu fermes le jeu'), p('Tout continue comme si le jeu était resté ouvert, jusqu’à huit heures à la papeterie et sur Terre. Dans l’espace, chaque bataille est rejouée : compte plutôt de quelques minutes à un quart d’heure.'));
    } else c.push(h('Quand tu fermes le jeu'), p('Tout s’arrête, et reprend où tu en étais. En mode « Avec aides », la partie continue sans toi.'));
    c.push(h('Boutons'), p((s.aides ? 'Un appui long sur un bouton d’achat ou sur + et − répète l’action. ' : '') + 'Le « ? » d’une carte explique son contenu.')); feuille('Comment jouer', c);
  }
  function pJournal() { feuille('Journal', [el('ul', { class: 'journal' }, s.journal.map(m => el('li', { class: m.k === 'mal' ? 'mal' : null }, el('time', null, F.duree(m.t)), String(m.x))))]); }
  function pStats() {
    const l = F.long(s.clips), d = lignes([['Trombones', () => (l.n + ' ' + l.u).trim()], ['Temps de jeu', () => F.duree(s.tReel)], ['Appuis', () => F.court(s.taps)], ['Projets terminés', () => String(Object.values(s.fait).reduce((a, b) => a + (+b || 0), 0))], ['Tournois', () => s.duel.n ? F.court(s.duel.n) : null], ['Intuition gagnée', () => s.intuTot ? F.court(s.intuTot) : null], ['Bobines achetées', () => F.court(s.bobines)], ['Sondes perdues', () => s.cosmos ? F.court(s.cosmos.perdues) : null], ['Univers', () => 'n° ' + s.univers.n], ['Mode', modeJoue], ['Avantages emportés', () => s.univers.demande + s.univers.crea ? [s.univers.demande && 'demande +' + 10 * s.univers.demande + ' %', s.univers.crea && 'créativité +' + 10 * s.univers.crea + ' %'].filter(Boolean).join(', ') : null]]); d.maj(); feuille('Statistiques', [d]);
  }
  function pSauvegarde() {
    const msg = el('p', { class: 'note', role: 'status', style: 'min-height:20px;margin:8px 0' }), code = el('textarea', { id: 'code-sortie', readonly: true, 'aria-label': 'Code de sauvegarde', onfocus: () => code.select() }), entree = el('textarea', { id: 'code-entree', 'aria-label': 'Code à restaurer', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'Colle ici un code qui commence par TT1.' }), m2 = el('p', { class: 'note', role: 'status', style: 'min-height:20px;margin:8px 0' }), res = el('div'); code.value = S.coder(s, avant);
    const bc = el('button', { type: 'button', class: 'btn plein', onclick: () => copier(code.value, msg) }, 'Copier le code');
    const br = el('button', { type: 'button', class: 'btn plein', onclick: () => { const p = S.decoder(entree.value); if (!p) { txt(m2, 'Ce code est incomplet ou abîmé. Rien n’a été changé.'); m2.className = 'note mal'; return; } confirmer('Restaurer cette partie ?', 'Partie du code : ' + resume(p.s) + '. Elle remplacera ta partie actuelle : ' + resume(s) + '.', 'Restaurer', () => nouvelle(p.s)); } }, 'Restaurer');
    feuille('Sauvegarde', [el('p', null, 'Ce code contient toute ta partie. Garde-le dans tes notes, ou colle-le sur un autre appareil.'), el('div', { class: 'haut' }, code), msg, bc, el('h3', null, 'Restaurer une partie'), entree, m2, br, res]);
    S.reserves(s).then(l => { if (!l.length || !res.isConnected) return; res.append(el('h3', null, 'Parties en réserve'), el('p', { class: 'note', style: 'margin-bottom:10px' }, 'Tes parties précédentes, gardées telles que tu les as laissées.'), ...l.map(p => {
      const b = bouton('plein clair', () => { confirmer('Reprendre cette partie ?', resume(p.s) + '. Ta partie actuelle (' + resume(s) + ')' + devenir(), 'Reprendre', () => nouvelle(p.s)); return true; }, { deux: true });
      b.dire('Reprendre ' + ['la papeterie', 'la Terre', 'l’espace'][p.s.phase - 1], resume(p.s)); b.possible(true); b.style.marginBottom = '10px'; return b; })); });
  }
  function devenir() { return S.place(s, avant) ? ' prend sa place en réserve.' : M.tempsActif(s) < 120 ? ', à peine commencée, n’est pas gardée.' : ' sera effacée : copie d’abord son code.'; }
  function resume(x) { const l = F.long(x.clips); return (x.univers.n > 1 ? 'univers n° ' + x.univers.n + ', ' : '') + (l.n + ' ' + l.u).trim() + (l.u ? ' de trombones' : ' ' + pl(x.clips, 'trombone')) + ', ' + F.duree(x.tReel) + ' de jeu'; }
  function pZero() { confirmer('Recommencer à zéro ?', S.place(s, avant) ? 'Tu repars de la papeterie, sans tes avantages. La partie en cours reste en réserve sur cet appareil : Menu, puis « Sauvegarder ou transférer la partie ».' : M.tempsActif(s) < 120 && s.univers.n < 2 ? 'Tu repars de la papeterie. La partie en cours, à peine commencée, n’est pas gardée.' : 'La partie en cours sera effacée, avantages compris. Copie d’abord un code de sauvegarde si tu veux pouvoir y revenir.', 'Repartir de zéro', () => nouvelle(M.neuf(null, s.aides)), true); }
  function confirmer(t, x, oui, f, rouge) { feuille(t, [el('p', { style: 'margin-bottom:16px' }, x), el('button', { type: 'button', class: 'btn plein garde' + (rouge ? ' rouge' : ''), onclick: lu(600, () => { fermerFeuille(); f(); }) }, oui), el('button', { type: 'button', class: 'btn plein clair garde', onclick: lu(600, fermerFeuille) }, 'Annuler')]); }
  function nouveautes() { // une seule fois, au premier lancement d'une partie venue de la version 1
    s.vus.v1 = 2; const li = t => el('li', null, t), n = s.vus.rendus, l = ['Prix, conditions et formules sont maintenant ceux du jeu original. Certains projets coûtent plus cher, d’autres moins.'];
    if (s.phase === 1) l.push('La papeterie se quitte avec 100 de confiance, au lieu de 70.', 'Le prix se règle au centime. Je l’ai mis à ' + F.euros(s.prix) + ' pour écouler ta production.', M.prixAutoOuvert(s) && 'La caisse intelligente s’appelle maintenant « Prix automatique », dans la carte Vente. ' + (s.prixAuto ? 'Elle reste allumée.' : 'Elle est éteinte.'));
    else l.push('Tes machines et tes composants ont été recalculés : tu repars d’un état équivalent, au même avancement.', 'Il n’y a plus de nuit : elle n’existait pas dans l’original.', s.contre && 'Ton contremaître reste au travail : son interrupteur est dans l’onglet Terre.');
    if (s.phase === 3 && !s.fin) l.push('L’univers est cinq fois plus petit, comme dans l’original : ton compteur a été ramené au même avancement.');
    if (s.univers.demande + s.univers.crea > 0) l.push('Les avantages d’univers valent maintenant +10 % chacun, comme dans l’original. Les plieuses de départ sont devenues +10 % de demande.');
    if (s.vus.v1duels) l.push('« Enchaîner les tournois » est éteint : ils partent maintenant dès que tu peux les payer. À rallumer dans Stratégie, où tu peux aussi leur faire attendre que ta mémoire soit pleine.');
    l.push('Pour jouer sans aucune aide, comme dans l’original : Menu, puis « Mode de jeu ».');
    if (n) l.push(n + ' ' + pl(n, 'processeur') + ' ' + (n > 1 ? 'te sont rendus' : 't’est rendu') + ' en points de confiance : la fin de la papeterie demande 70 barrettes de mémoire.');
    feuille('Ta partie continue', [el('p', null, 'Voici la version 2. Ta partie a été convertie, tu reprends où tu en étais.'), el('ul', { class: 'liste' }, l.filter(Boolean).map(li)), el('button', { type: 'button', class: 'btn plein haut', onclick: fermerFeuille }, 'Reprendre')]); annonce = true;
  }
  function demander(q, ou, oui, prendre, garder) { // deux parties différentes : le joueur choisit
    choix = () => { aPoser = null; feuille('Deux parties', [el('p', null, ou + ' : ' + resume(q.s) + '.'), el('p', { style: 'margin-bottom:16px' }, 'Sur cet appareil : ' + resume(s) + '. Celle que tu ne gardes pas sera remplacée.'),
      el('button', { type: 'button', class: 'btn plein garde longue', onclick: lu(1000, () => { fermerFeuille(); prendre(); }) }, oui), el('button', { type: 'button', class: 'btn plein clair garde longue', onclick: lu(1000, () => { choix = null; arrivee = s.geste = Date.now(); S.deCote(q.s, q.a); fermerFeuille(); garder(); }) }, 'Garder celle de cet appareil')]); };
    aPoser = choix; // posée dès qu'aucune autre feuille n'est ouverte
  }
  function retourAbsence(r, sec) {
    if (!s.aides && sec >= 60 && s.fin < 10) return message('Mode « Original » : le jeu t’a attendu, rien n’a avancé.');
    if (!r || r.sec < 60) return; const l = [], c = F.court;
    if (r.clips >= 1) l.push([(r.phase === 3 ? 'Trombones fabriqués' : 'Trombones pliés'), '+' + c(r.clips)]); if (r.phase === 1 && Math.abs(r.fonds) >= 0.01) l.push(['Argent', (r.fonds < 0 ? '' : '+') + F.euros(r.fonds)]); if (r.crea >= 1) l.push(['Créativité', '+' + c(r.crea)]); if (r.intu >= 1) l.push(['Intuition', '+' + c(r.intu)]); if (r.dons > 0) l.push(['Points de l’essaim', '+' + r.dons]); if (r.phase === 3 && Math.abs(r.N) >= 1) l.push(['Sondes', signe(r.N)]);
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
  function appui(x, y) { if (!s || !$('bascule').hidden) return; const n = M.taper(s); Scene.toucher(s, x, y, n); if (s.fin >= 14) maj(true); if (s.fin < 18) if (n || s.collier > 0) { Son.tap(); Toucher.coup(8); } else Son.vide(); }
  Toucher.poser(tap, true); document.addEventListener('touchstart', () => {}, { passive: true }); // sans cet écouteur, Safari n'enfonce pas les boutons sous le doigt
  tap.addEventListener('pointerdown', e => { if (e.button || e.isPrimary === false) return; // un seul doigt compte
    const r = tap.getBoundingClientRect(); appui(e.clientX - r.left, e.clientY - r.top); });
  tap.addEventListener('click', e => { if (e.detail === 0) { const r = tap.getBoundingClientRect(); appui(r.width / 2, r.height * 0.6); } }); // clavier et lecteur d'écran
  tap.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
  /* La loupe de Safari s'ouvre quand un doigt se repose juste après un appui rapide, même sur du texte non sélectionnable : aucun style ne l'en empêche.
     Dans la demi-seconde qui suit un appui, un second doigt posé tout près mais à côté des boutons est donc ignoré. Le reste du temps rien n'est retenu, et un défilement en cours passe toujours. */
  { let d = null, defile = 0, retrait = 0; const JOUABLE = 'button, input, textarea, summary, a, claude-share, .selection';
    const garde = e => { const t = e.changedTouches[0]; if (d && d.fin && e.touches.length === 1 && e.cancelable && Date.now() - d.fin < 500 && Date.now() - defile > 700 && Math.hypot(t.clientX - d.x, t.clientY - d.y) < 80 && !(e.target.closest && e.target.closest(JOUABLE))) e.preventDefault(); };
    document.addEventListener('scroll', () => { defile = Date.now(); }, { capture: true, passive: true });
    document.addEventListener('touchend', e => { const t = e.changedTouches[0]; if (!d || e.touches.length || Date.now() - d.t > 400 || Math.hypot(t.clientX - d.x, t.clientY - d.y) > 12) { d = null; return; } d.fin = Date.now(); clearTimeout(retrait); document.addEventListener('touchstart', garde, { capture: true, passive: false }); retrait = setTimeout(() => document.removeEventListener('touchstart', garde, true), 520); }, { capture: true, passive: true });
    document.addEventListener('touchstart', e => { const t = e.changedTouches[0]; d = { t: Date.now(), x: t.clientX, y: t.clientY, fin: 0 }; }, { passive: true }); } // après « garde », qui écoute avant lui

  /* ---------- Boucle ---------- */
  let avant = 0, tMaj = 0, tSauve = 0;
  function image() {
    requestAnimationFrame(image); const t = Date.now(); let dt = (t - avant) / 1000; avant = t; if (dt <= 0) dt = 0;
    let absent = false; if (dt > 10) arrivee = gesteVu;
    if (dt > 2) { // retour de veille : une autre fenêtre ou un autre appareil a pu continuer la partie
      absent = true; const autre = S.autreFenetre(); if (autre) relayer(autre); else if (!suspendu) { const r = M.absence(s, dt); if ($('bascule').hidden) retourAbsence(r, dt); } if (dt > 10) S.revenir();
    }
    else if (!suspendu) { let r = dt; while (r > 1e-6) { const p = Math.min(0.1, r); M.avancer(s, p); r -= p; } }
    gesteVu = s.geste || 0; traiter(absent); Scene.dessiner(s, Math.min(dt, 0.1)); if (vue) vue.forEach(x => { if (x[2]) x[2](); });
    tMaj += dt; if (tMaj >= 0.1) { tMaj = 0; maj(); } tSauve += dt; if (tSauve >= 5) { tSauve = 0; if (!S.sauver(s, avant)) { const autre = S.autreFenetre(); if (autre) relayer(autre); } }
  }
  function quitter() { if (s) S.sauver(s, avant, { force: true }); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) quitter(); }); racine.addEventListener('pagehide', quitter);

  function demarrer(reprise) {
    if (lance) return; lance = true;
    let p = null; try { p = reprise && reprise.code ? S.decoder(reprise.code) : null; } catch (e) { p = null; }
    const q = S.charger(), t0 = Date.now(), recent = q && p && (q.s.geste || 0) > (p.s.geste || 0); let vieille = null; // page remplacée par une nouvelle version : garder la partie jouée en dernier
    if (!p || recent) p = q; else if (p.v1 && q && !q.v1) { if (p.s.debut !== q.s.debut || M.tempsActif(p.s) > M.tempsActif(q.s) + 60) vieille = p; p = q; } // une page de la version 1 oubliée ne remplace jamais seule une partie de la version 2
    s = p ? p.s : M.neuf(); arrivee = gesteVu = s.geste || 0; appareil(); Son.regler(S.options.son);
    Scene.demarrer($('toile'), { surSombre: b => cl($('scene'), 'sombre', b) });
    const mesurer = () => Scene.marge(parseFloat(getComputedStyle($('compteur')).paddingTop) - 6 || 0, $('compteur').getBoundingClientRect().height); racine.addEventListener('resize', mesurer);
    if (p) { M.evenements(); const r = M.absence(s, (t0 - p.a) / 1000); traiter(true); retourAbsence(r, (t0 - p.a) / 1000); if (s.fin === 18) bascule(10); }
    avant = Date.now(); maj(true); mesurer(); if (racine.ResizeObserver) new ResizeObserver(mesurer).observe($('compteur')); requestAnimationFrame(image); // le compteur peut passer d'une à deux lignes
    const brancher = () => S.brancher((q, calme) => new Promise(fini => { // une copie que cette page ne connaît pas existe sur le compte
      const la = M.tempsActif(q.s), ici = M.tempsActif(s), meme = q.s.debut === s.debut, gl = q.s.geste || 0, gi = calme ? arrivee : s.geste || 0;
      const avance = meme ? la > ici + 5 : la >= 30 || q.s.univers.n > s.univers.n;
      /* b : temps de jeu au dernier accord de cet appareil avec le compte. Si les deux copies ont avancé depuis, ou si celle qui serait perdue est à une étape plus loin, on demande. */
      const b = meme ? S.accord() : null, ecart = meme ? S.rang(q.s) - S.rang(s) : 0;
      if (!avance && gl <= gi && ecart <= 0 && (b === null || la - b < 30 || gl === gi)) return fini(); // ni plus avancée ni jouée plus récemment, ou restée affichée ailleurs sans que personne y touche
      const prendre = suite => { choix = null; const r = M.absence(q.s, (Date.now() - q.a) / 1000); M.evenements(); const deja = annonce; S.accord(la); nouvelle(q.s, true, suite === true); message('Partie reprise depuis ton compte.'); if (deja) { if (s.vus.v1 === 1) nouveautes(); else fermerFeuille(); } if (bilan) fermerFeuille(); fini(); retourAbsence(r, 0); }; // le bilan ouvert parlait de la copie que l'on quitte
      if (calme && gl >= gi && ecart >= 0 && (meme ? (b === null ? la > ici - 120 : ici - b < 120) : ici < 90 && s.univers.n <= q.s.univers.n)) return prendre(true); // même partie continuée ailleurs, ou partie à peine commencée ici
      demander(q, 'Sur ton compte', 'Reprendre celle du compte', prendre, fini);
    }));
    if (vieille) demander(vieille, 'Dans l’ancienne page du jeu', 'Reprendre celle de l’ancienne page', () => { choix = null; nouvelle(vieille.s, true); brancher(); }, brancher); else brancher(); // le compte attend la réponse : rien n'y est écrit d'ici là
    try { const h = racine.claude && racine.claude.hot; if (h && h.snapshot) h.snapshot(() => ({ code: S.coder(s, avant) })); } catch (e) { /* page ouverte hors de Claude */ }
  }
  const h = racine.claude && racine.claude.hot;
  try { if (h && typeof h.ready === 'function') { h.ready(demarrer); setTimeout(() => demarrer(null), 1200); } else demarrer(h && h.data); } catch (e) { demarrer(null); }
  if ('serviceWorker' in navigator && racine.TT_PWA) { // version web : si une nouvelle version arrive juste après l'ouverture, on l'affiche sans attendre la prochaine fois. La partie est enregistrée en quittant la page.
    const sw = navigator.serviceWorker, debut = Date.now(); let vue = !sw.controller;
    const relancer = () => { if ($('feuille').hidden && $('bascule').hidden) racine.location.reload(); else setTimeout(relancer, 400); }; // pas sous un message que le joueur lit
    sw.addEventListener('controllerchange', () => { if (vue || Date.now() - debut > 20000) return; vue = true; relancer(); });
    sw.register('sw.js').catch(() => {});
  }
  TT.debug = { get s() { return s; }, set s(x) { nouvelle(x); }, maj, ouvrir }; // utilisé par les tests
})(typeof globalThis !== 'undefined' ? globalThis : this);
