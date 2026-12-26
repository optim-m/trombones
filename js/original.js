/* Mode « Original » : les écrans du vrai jeu, ligne par ligne, en noir, blanc et gris.
   Seules différences voulues : un écran par onglet au lieu de trois colonnes, des lettres et des boutons à la taille du doigt, et ce que le vrai jeu montre au survol de la souris se montre au toucher.
   O : les outils de interface.js. Chaque vue est une liste [nœud, mise à jour dix fois par seconde, dessin à chaque image]. */
(function (racine) {
  'use strict';
  const TT = racine.TT = racine.TT || {};
  TT.original = function (O) {
    const M = TT.M, J = TT.J, F = TT.F, { el, txt, att, cl, montrer } = O, C = M.C, D = racine.document, $ = id => D.getElementById(id);

    /* ---------- Nombres ---------- */
    const ent = (x, haut) => (x < 0 ? '−' : '') + chiffres(haut ? Math.ceil(Math.abs(x) - 1e-6) : Math.floor(Math.abs(x) + 1e-9));
    function chiffres(x) { // tous les chiffres, même au-delà de ce que String() écrit sans exposant
      const [m, e] = String(x).split('e+'); if (!e) return F.groupe(m); const [a, b] = m.split('.'); return F.groupe(a + (b || '').padEnd(+e, '0'));
    }
    const argent = x => (x < 0 ? '−' : '') + F.fixe(Math.floor(Math.abs(x) * 100 + 1e-6) / 100, 2) + F.INSEC + '€', prix = x => F.fixe(Math.ceil(x * 100 - 1e-6) / 100, 2) + F.INSEC + '€';
    function mots(x, haut) { // en toutes lettres au-delà du million, comme l'original : « 5,97 quadrilliards »
      if (!(x >= 1e6)) return ent(x, haut); const l = F.long(x), u = Math.pow(1000, Math.floor(Math.log10(x) / 3 + 1e-12)), m = x / u, d = m >= 100 ? 0 : m >= 10 ? 1 : 2, f = Math.pow(10, d);
      return F.fixe((haut ? Math.ceil(m * f - 1e-6) : Math.floor(m * f + 1e-6)) / f, d) + F.INSEC + l.u;
    }
    const de = (x, quoi) => mots(x) + (x >= 1e6 ? ' de ' : ' ') + quoi, dePrix = (x, quoi) => mots(x, true) + (x >= 1e6 ? ' de ' : ' ') + quoi;
    const pl = (n, mot) => n >= 2 ? mot + 's' : mot;

    /* ---------- Pièces ---------- */
    const majour = (n, l, plus) => { l = l.filter(x => x && x.maj); n.maj = s => { l.forEach(x => x.maj(s)); if (plus) plus(s); }; return n; };
    const bloc = (classe, ...l) => majour(el('div', { class: classe || null }, l), l);
    function section(titre, id, ...l) { return majour(el('section', { class: 'o-sec', id: 'o-' + id }, el('h2', null, titre), l), l); }
    function boite(titre, id, ...l) { return majour(el('section', { class: 'o-boite', id: 'o-' + id }, el('h2', null, titre), l), l); }
    const si = (cond, n) => { const f = n.maj; n.maj = s => { const la = !!cond(s); montrer(n, la); if (la && f) f(s); }; return n; };
    function ligne(nom, lire, suite) { // « Nom : valeur » ; null cache la ligne
      const v = el('span'), n = el('p', null, nom + ' : ', v, suite || null); n.maj = s => { const x = lire(s); montrer(n, x !== null); if (x !== null) txt(v, x); }; return n;
    }
    function marteler(n, agir) { // chaque doigt compte quand il se relève : le navigateur n'envoie pas de clic si deux pouces se chevauchent, alors que chaque clic de souris compte dans l'original
      const doigts = new Map(), FINS = ['pointerup', 'pointercancel']; let vu = 0;
      const fin = e => { const d = doigts.get(e.pointerId); if (!d) return; doigts.delete(e.pointerId); vu = Date.now(); if (!doigts.size) FINS.forEach(k => document.removeEventListener(k, fin)); if (e.type === 'pointerup' && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 60) agir(); };
      n.addEventListener('pointerdown', e => { if (e.button) return; vu = Date.now(); doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); FINS.forEach(k => document.addEventListener(k, fin)); });
      n.addEventListener('click', () => { if (Date.now() - vu > 700) agir(); }); // clavier et lecteur d'écran
    }
    function bouton(nom, action, ok, label, rafale) { // indisponible, il reste touchable mais ne fait rien, comme dans l'original
      const n = el('button', { type: 'button', class: 'o-b' + (rafale ? ' rafale' : ''), 'aria-label': label }, nom), agir = () => { const r = action(O.s()); if (r !== false && r !== 0) O.maj(); }; if (rafale) marteler(n, agir); else n.addEventListener('click', agir);
      if (ok) n.maj = s => att(n, 'aria-disabled', !ok(s)); return n;
    }
    const valeur = f => { const n = el('span', { class: 'o-v' }); n.maj = s => txt(n, f(s)); return n; };
    const marche = (nom, lire, ecrire) => bloc('o-l', bouton(nom, s => { ecrire(s, !lire(s)); }), valeur(s => lire(s) ? 'MARCHE' : 'ARRÊT'));
    const vue = (n, image) => [n, () => n.maj(O.s()), image ? () => image(O.s()) : undefined];
    const avant = (n, t) => s => s.fin < n || s.fin === n && s.finT < t; // pendant les démontages, chaque partie de l'écran disparaît au même moment que dans l'original
    const f = (...l) => s => l.every(k => s.fait[k]);

    /* ---------- Papeterie ---------- */
    function vueAtelier() {
      return [vue(section('Vente', 'vente',
        ligne('Fonds disponibles', s => argent(s.fonds)),
        si(f('revenus'), bloc('', ligne('Recette moyenne par seconde', s => argent(s.rFonds * vend(s))), ligne('Ventes moyennes par seconde', s => ent(s.rVente * vend(s))))),
        ligne('Invendus', s => ent(s.stock)),
        bloc('o-l', bouton('baisser', s => s.prix > 0.01 && (M.changerPrix(s, -1), true), s => s.prix > 0.01, 'Baisser le prix'), bouton('monter', s => { M.changerPrix(s, 1); }, null, 'Monter le prix'), ligne('Prix', s => argent(s.prix))),
        ligne('Demande du public', s => ent(Math.round(M.demande(s) * 10)) + F.INSEC + '%'),
        bloc('o-l o-haut', bouton('Publicité', s => M.acheter1(s, 'pub', 1), s => s.fonds >= M.coutPub(s)), ligne('Niveau', s => ent(s.pub))), ligne('Coût', s => prix(M.coutPub(s))))),
      vue(section('Fabrication', 'fabrication',
        ligne('Trombones par seconde', s => ent(Math.round(s.rProd))),
        si(f('bobineAuto'), bloc('o-haut', marche('Commande permanente', s => s.bobineAuto, (s, b) => { s.bobineAuto = b; }))),
        bloc('o-l o-haut', bouton('Fil', s => M.acheterBobine(s), s => s.fonds >= s.bobinePrix), valeur(s => ent(s.fil) + ' ' + pl(s.fil, 'longueur'))), ligne('Coût', s => prix(s.bobinePrix)),
        si(s => s.autoVu || s.auto > 0, machine1('Plieuses', 'auto')),
        si(f('mega'), machine1('Presses XXL', 'mega'))))];
    }
    const vend = s => M.ventes(s) === 0 && M.demande(s) <= s.stock ? 0 : 1; // les moyennes de l'original tombent à zéro quand plus rien ne se vend
    const cout1 = (s, id) => M.lot(id === 'auto' ? M.coutAuto : M.coutMega, s, 1).prix;
    function machine1(nom, id) { return bloc('o-haut', bloc('o-l', bouton(nom, s => M.acheter1(s, id, 1), s => s.fonds >= cout1(s, id)), valeur(s => ent(s[id]))), ligne('Coût', s => prix(cout1(s, id)))); }

    /* ---------- Calcul ---------- */
    const ETATS = { actif: 'Actif', vide: '', seul: 'Seul', eteint: 'Éteint', ennui: 'S’ennuie', desordre: 'Désorganisé', absent: '' }, etat = s => M.essaimEtat(s), drones = s => M.drones(s);
    const point = (nom, id) => bloc('o-l o-point', bouton(nom, s => M.investirPoint(s, id), s => M.pointsLibres(s) > 0), valeur(s => ent(s[id])));
    function calcul() {
      const cur = el('input', { type: 'range', id: 'reflexion', min: 0, max: 200, step: 1, 'aria-label': 'Travail ou réflexion' }); cur.value = O.s().essaim.pos; cur.addEventListener('input', () => { O.s().essaim.pos = M.borne(+cur.value || 0, 0, 200); O.maj(); });
      const essaim = si(s => s.essaim.on && avant(12, 100)(s), boite('Essaim', 'essaim', ligne('Machines volantes', s => mots(drones(s))),
        ligne('État', s => etat(s) === 'vide' ? null : etat(s) === 'eteint' && s.phase === 3 ? 'AUCUNE RÉPONSE' : ETATS[etat(s)]),
        si(s => etat(s) === 'actif', ligneNue('Prochain cadeau dans ', s => s.essaim.pos > 0 ? F.duree((C.CADEAU - s.essaim.bits) / M.donParTic(s) / 100) : '∞')),
        si(s => etat(s) === 'ennui', bloc('o-haut', bouton('Distraire l’essaim', s => M.distraire(s), s => s.crea >= s.essaim.cout), ligne('Coût', s => ent(s.essaim.cout) + ' de créativité'))),
        si(s => etat(s) === 'desordre', bloc('o-haut', bouton('Synchroniser l’essaim', s => M.synchroniser(s), s => s.intu >= 5000), el('p', null, 'Coût : 5 000 d’intuition')))));
      const curseur = si(s => s.essaim.on && avant(12, 150)(s), bloc('o-curseur', el('span', null, 'Travail'), cur, el('span', null, 'Réflexion')));
      return section('Ressources de calcul', 'calcul',
        si(s => s.phase === 1, bloc('', ligne('Confiance', s => ent(s.confiance)), ligne('+1 confiance à', s => ent(s.palier) + ' trombones'))),
        si(s => s.essaim.on && avant(12, 50)(s), ligne('Cadeaux de l’essaim', s => ent(M.pointsLibres(s)))),
        si(s => s.fin < 16, bloc('o-haut', point('Processeurs', 'proc'))), point('Mémoire', 'mem'),
        bloc('o-haut', ligne('Opérations', s => ent(s.ops) + ' / ' + ent(M.opsMax(s))), si(s => s.creaOn, ligne('Créativité', s => ent(s.crea)))), essaim, curseur);
    }
    const ligneNue = (nom, lire) => { const v = el('span'), n = el('p', null, nom, v); n.maj = s => txt(v, lire(s)); return n; };
    function puces() { // des carrés noirs dont l'opacité suit la puce, invisibles en négatif, et un résultat qui ne se voit qu'après l'appui, puis s'efface en dix secondes
      const cel = el('div', { class: 'carres', 'aria-hidden': 'true' }), res = el('span', { class: 'resultat', role: 'status' }), bs = Array.from({ length: 10 }, () => { const b = el('b'); cel.append(b); return b; }); let dit = '', quand = 0;
      const rec = bouton('Récolter', s => { quand = Date.now(); if (!s.quant) dit = 'Il faut des puces quantiques.'; else { const g = M.quantique(s); dit = (g < 0 ? '−' : '+') + ent(Math.abs(g)) + ' ' + pl(Math.abs(g), 'opération'); } }, null, null, true);
      const n = si(s => s.quantOn && avant(15, 250)(s), boite('Puces quantiques', 'puces', cel, majour(el('p', { class: 'o-l' }, rec, res), [], s => { montrer(rec, s.fin < 15); })));
      return vue(n, s => {
        if (!s.quantOn) return; const x = M.borne(1 - (Date.now() - quand) / 10000, 0, 1); txt(res, x ? dit : ''); res.style.opacity = x ? x.toFixed(2) : '';
        bs.forEach((b, i) => { b.style.opacity = i >= s.quant ? 0 : s.fin > 14 ? 0.5 : Math.max(0, M.puce(s, i)).toFixed(3); });
      });
    }
    const vueCalcul = () => [vue(calcul()), puces()];

    /* ---------- Projets ---------- */
    const PRIX = { ops: x => ent(x) + ' ' + pl(x, 'opération'), crea: x => ent(x) + ' de créativité', intu: x => ent(x) + ' d’intuition', fonds: x => prix(x).replace(/,00(?=\s)/, ''), conf: x => ent(x) + ' de confiance', energie: x => ent(x) + ' MJ en batterie', clips: x => dePrix(x, 'trombones'), mem: x => ent(x) + ' ' + pl(x, 'barrette') + ' de mémoire' };
    const vus = new Set(); // un nouveau projet clignote un tiers de seconde la première fois qu'il s'affiche
    function projets() {
      const noeuds = new Map(), liste = el('div', { class: 'o-projets' }), n = section('Projets', 'projets', liste); let achete = 0, ou = [0, 0]; // heure et endroit du dernier achat : le projet suivant vient de monter sous le doigt
      n.maj = s => {
        const l = J.visibles(s), ids = new Set(l.map(p => p.id)); noeuds.forEach((x, id) => { if (!ids.has(id)) { x.n.remove(); noeuds.delete(id); } });
        l.forEach((p, i) => {
          let x = noeuds.get(p.id);
          if (!x) {
            const h = el('b'), c = el('span'), b = el('button', { type: 'button', id: 'carte-' + p.id, class: 'o-projet' }, el('span', null, h, c), el('span', null, typeof p.txt === 'function' ? p.txt(s) : p.txt)); x = { n: b, h, c, ne: Date.now() };
            b.addEventListener('click', e => { const t = Date.now(); if (p.fin ? t - x.ne < 500 : t - achete < 500 && Math.hypot(e.clientX - ou[0], e.clientY - ou[1]) < 48) return; if (J.acheter(O.s(), p.id)) { achete = t; ou = [e.clientX, e.clientY]; O.maj(); } });
            noeuds.set(p.id, x); if (!vus.has(p.id)) b.classList.add('clignote'); vus.add(p.id);
          }
          if (liste.children[i] !== x.n) liste.insertBefore(x.n, liste.children[i] || null);
          const co = p.cout(s), k = Object.keys(co), gratuit = p.fin && (co.ops || 0) < 2 && !co.crea; txt(x.h, J.nom(s, p)); txt(x.c, gratuit || !k.length ? '' : ' (' + k.map(z => PRIX[z](co[z])).join(', ') + ')'); att(x.n, 'aria-disabled', !J.abordable(s, p));
        });
      };
      return n;
    }
    const vueProjets = () => [vue(projets())];

    /* ---------- Stratégie ---------- */
    function choix(id, label, l, lire, ecrire) { const n = el('select', { id, class: 'o-choix', 'aria-label': label }); n.poser = x => { n.replaceChildren(...x.map(([v, t]) => el('option', { value: v }, t))); n.value = lire(O.s()); }; n.addEventListener('change', () => { ecrire(O.s(), n.value); O.maj(); }); if (l) n.poser(l); n.maj = s => { const v = String(lire(s)); if (n.value !== v) n.value = v; }; return n; }
    const entete = (titre, ...l) => bloc('o-tete', el('h2', null, titre), ...l), cadre = (id, ...l) => majour(el('section', { class: 'o-boite', id: 'o-' + id }, l), l), petit = x => Math.abs(x) >= 1e7 ? F.court(x) : ent(x);
    function placements() {
      const tot = ligne('Total', s => argent(M.portefeuille(s)));
      const rangs = Array.from({ length: 5 }, () => [0, 1, 2, 3, 4].map(() => el('td', null, '\u00a0'))), tab = el('table', { class: 'o-titres' }, el('tr', null, ['Titre', 'Nb', 'Cours', 'Total', '+/−'].map(t => el('th', null, t))), rangs.map(r => el('tr', null, r)));
      tab.maj = s => rangs.forEach((r, i) => { const x = s.bourse.titres[i], v = x ? [x.c, petit(x.n), petit(x.p), petit(x.p * x.n), (x.g < 0 ? '−' : '') + petit(Math.abs(x.g))] : ['\u00a0', '\u00a0', '\u00a0', '\u00a0', '\u00a0']; r.forEach((n, k) => txt(n, v[k])); });
      return si(s => s.bourse.on, bloc('', cadre('bourse', entete('Bourse', choix('risque', 'Niveau de risque', [[0, 'Risque faible'], [1, 'Risque moyen'], [2, 'Risque élevé']], s => s.bourse.risque, (s, v) => { s.bourse.risque = +v; })),
        bloc('o-fonds', bouton('Placer', s => M.placer(s), s => s.fonds >= 1), ligne('Liquidités', s => argent(s.bourse.caisse)), bouton('Retirer', s => M.retirer(s), s => s.bourse.caisse > 0), bloc('', ligne('Titres', s => argent(M.titresVal(s))), majour(el('b', null, tot), [tot]))), tab),
        bloc('o-sous', bloc('o-l', bouton('Améliorer la méthode', s => M.bourseAmeliorer(s), s => s.intu >= M.bourseCout(s)), ligne('Niveau', s => ent(s.bourse.niv))), ligne('Coût', s => ent(M.bourseCout(s)) + ' d’intuition'))));
    }
    function tournois() {
      const c4 = [0, 1, 2, 3].map(() => el('td')), t4 = [0, 1, 2, 3].map(() => el('th')), haut = el('p', { class: 'o-adv' }), cote = el('p', { class: 'o-moi' }), grille = el('div', { class: 'o-grille' }, cote, el('div', null, haut, el('table', null, el('tr', null, el('th'), t4[0], t4[1]), el('tr', null, t4[2], c4[0], c4[1]), el('tr', null, t4[3], c4[2], c4[3])))), res = el('ol', { class: 'o-res' });
      const zone = el('div', { class: 'o-zone' }, grille, res); let voir = false, cle = '', allume = -1; zone.addEventListener('click', () => { voir = !voir; O.maj(); }); // au survol dans l'original
      const dire = el('p', { class: 'o-petit' }), strat = choix('strategie', 'Ta stratégie', null, s => s.duel.choix || '', (s, v) => { s.duel.choix = v || null; }); let cs = '';
      zone.maj = s => {
        const D = s.duel, k = D.strats.join(); if (k !== cs) { cs = k; strat.poser([['', 'Choisis une stratégie'], ...D.strats.map(id => [id, M.STRATS[id].nom])]); }
        const R = !D.etat && D.res, g = D.etat || !R ? D : R, m = g.mat, N = m ? M.COUPS[g.noms] : ['Coup A', 'Coup B']; if (D.etat) voir = false;
        [N[0], N[1], N[0], N[1]].forEach((x, i) => txt(t4[i], x)); (m ? [[m.aa, m.aa], [m.ab, m.ba], [m.ba, m.ab], [m.bb, m.bb]] : [0, 0, 0, 0].map(() => [0, 0])).forEach((x, i) => txt(c4[i], x[0] + ',' + x[1]));
        const joue = D.etat === 2 && D.pas > 0; txt(haut, joue && M.STRATS[D.strats[D.v]] ? M.STRATS[D.strats[D.v]].nom : '\u00a0'); txt(cote, joue && M.STRATS[D.strats[D.h]] ? M.STRATS[D.strats[D.h]].nom : '\u00a0');
        cl(grille, 'o-cache', R && !voir); cl(res, 'o-cache', !R || voir); // la place reste prise : rien ne bouge sous le doigt
        if (R) { const c = R.ordre.join() + R.choix + D.n; if (c !== cle) { cle = c; res.replaceChildren(...R.ordre.map((id, i) => el('li', { class: id === R.choix ? 'o-moi2' : null }, i + 1 + '. ' + M.STRATS[id].nom + ' : ' + ent(R.sc[id] || 0)))); } }
        txt(dire, D.etat === 2 ? 'Manche ' + (Math.floor(D.pas / 10) + 1) : R ? 'RÉSULTATS DU TOURNOI (touche pour voir la grille)' : 'Choisis une stratégie, lance le tournoi, gagne de l’intuition');
      };
      const n = si(s => s.duel.on && s.fin < 14, bloc('', cadre('tournois', entete('Tournois', strat, bouton('Lancer', s => M.duelLancer(s), s => s.duel.etat === 1)), dire, zone, ligne('Intuition', s => ent(s.intu))),
        bloc('o-sous', bloc('o-l', bouton('Nouveau tournoi', s => M.duelNouveau(s), s => !s.duel.etat && s.ops >= s.duel.cout), si(s => s.duel.auto, bloc('o-l', marche('Enchaînement', s => s.duel.autoOn, (s, b) => { s.duel.autoOn = b; })))), ligne('Coût', s => ent(s.duel.cout) + ' opérations'))));
      return vue(n, s => { // la case jouée s'allume à chaque manche, le temps d'un clin d'œil
        const D = s.duel; if (!D.on) return; const k = D.etat === 2 && D.pas > 0 && (s.t - D.t0) % 10 < 5 ? (D.ph - 1) * 2 + D.pv - 1 : -1; if (k !== allume) { allume = k; c4.forEach((c, i) => cl(c, 'jouee', i === k)); }
      });
    }
    const vueStrategie = () => [vue(placements()), tournois()];

    /* ---------- La Terre ---------- */
    const parSec = (x, quoi) => '(' + de(x, quoi) + ' par seconde)', nue = lire => { const n = el('p'); n.maj = s => txt(n, lire(s)); return n; };
    const long = x => mots(x) + (x >= 1e6 ? ' de ' : ' ') + pl(x, 'longueur');
    function machine2(nom, id, noms, lots) { // un bouton par quantité, comme dans l'original : l'unité, +10, +100, et +1 000 pour les machines volantes
      const lot = n => bouton('+' + ent(n), s => M.acheterMachine(s, id, n), s => s.stock >= M.coutMachine(s, id, n), nom + ' : en construire ' + ent(n));
      const tout = bouton('Tout démonter', s => { const q = s.terre.n[id]; if (!q) return false; O.confirmer('Démonter ' + noms + ' ?', (q < 2 ? 'La seule machine de ce type disparaît et te rend ' : 'Les ' + mots(q) + (q >= 1e6 ? ' de ' : ' ') + noms + ' disparaissent et te rendent ') + de(s.terre.facture[id], 'trombones') + '.', 'Démonter', () => { M.demonter(O.s(), id); O.maj(); }); }, s => s.terre.n[id] > 0, 'Tout démonter : ' + noms);
      const n = bloc('o-haut', bloc('o-l', bouton(nom, s => M.acheterMachine(s, id, 1), s => s.stock >= M.coutMachine(s, id, 1)), valeur(s => mots(s.terre.n[id]))), lots ? bloc('o-l', ...lots.map(lot), tout) : bloc('o-l', tout), ligne('Coût', s => dePrix(M.coutMachine(s, id, 1), 'trombones'))); n.id = 'o-' + id; return n;
    }
    const palier = (l, max) => l.find(x => max < x);
    function fabrication() {
      return si(s => s.phase > 1, section('Fabrication', 'fabrication',
        si(s => s.fait.usines && s.terre.maxUsi < 50 && s.fin < 13, nueP('Prochaine amélioration à ', s => ent(palier([10, 20, 50], s.terre.maxUsi)) + ' usines')),
        si(s => s.fin < 13, ligne('Trombones par seconde', s => mots(s.rProd))), si(s => s.fait.tubule && s.fin < 13, ligne('Trombones disponibles', s => mots(s.stock))),
        si(s => s.phase === 2 && s.fait.usines, machine2('Usine', 'usi', 'usines')),
        si(s => !s.fait.nano || s.fin > 11, ligne('Fil', s => long(s.fil))), si(s => s.phase === 3 && s.fin < 13, ligne('Usines', s => mots(s.terre.n.usi)))));
    }
    const nueP = (nom, lire) => { const n = ligneNue(nom, lire); n.className = 'o-petit'; return n; };
    function tirage() {
      return si(s => s.phase > 1 && s.fait.nano && s.fin < 12, section('Production de fil', 'fil',
        si(s => s.terre.maxDr < 50000, nueP('Prochaine amélioration à ', s => ent(palier([500, 5000, 50000], s.terre.maxDr)) + ' machines volantes')),
        ligne('Matière disponible', s => de(s.terre.matiere, 'g')), si(s => s.phase === 3, nue(s => parSec(s.cosmos.r.exp, 'g'))),
        ligne('Matière extraite', s => de(s.terre.brut, 'g')), nue(s => parSec(s.terre.r.ext, 'g')), ligne('Fil', s => long(s.fil)), nue(s => '(' + long(s.terre.r.tre) + ' par seconde)'),
        si(s => s.phase === 2 && s.fait.extracteurs, machine2('Extracteur', 'ext', 'extracteurs', [10, 100, 1000])), si(s => s.phase === 2 && s.fait.trefileuses, machine2('Tréfileuse', 'tre', 'tréfileuses', [10, 100, 1000])),
        si(s => s.phase === 3, bloc('o-haut', ligne('Extracteurs', s => mots(s.terre.n.ext)), ligne('Tréfileuses', s => mots(s.terre.n.tre))))));
    }
    function energie() {
      const mw = x => mots(x) + ' MW';
      return si(s => s.phase === 2 && s.fait.reseau, section('Énergie', 'energie', ligne('Rendement des machines', s => F.pct(s.terre.perf)),
        bloc('o-haut', ligne('Consommation', s => mw(M.conso(s))), petite('Usines', s => mw(s.terre.n.usi * C.USINE_MW)), petite('Machines volantes', s => mw((s.terre.n.ext + s.terre.n.tre) * C.DRONE_MW))),
        bloc('o-haut', ligne('Production', s => mw(M.solProd(s)))), machine2('Centrale', 'sol', 'centrales', [10, 100]),
        bloc('o-haut', ligne('Stockage', s => mots(s.terre.energie) + ' / ' + mots(M.energieMax(s)) + ' MJ')), machine2('Batterie', 'bat', 'batteries', [10, 100])));
    }
    const petite = (nom, lire) => { const n = ligne(nom, lire); n.className = 'o-petit'; return n; };
    const vueTerre = () => [vue(fabrication()), vue(tirage()), vue(energie())];

    /* ---------- L'espace ---------- */
    function exploration() {
      const K = s => s.cosmos, perdues = (nom, k) => si(s => K(s)[k] >= 1, ligne(nom, s => '(' + mots(K(s)[k]) + ')'));
      return si(avant(11, 150), section('Exploration', 'exploration', nue(s => F.fixe(100 * K(s).explore / C.UNIVERS, 12) + F.INSEC + '% de l’univers exploré'),
        bloc('o-haut', bouton('Lancer une sonde', s => M.lancerSonde(s), s => s.stock > C.COUT_SONDE && s.fin < 11), el('p', null, 'Coût : 100 billiards de trombones')),
        bloc('o-haut', ligne('Lancées', s => ent(K(s).lancees)), ligne('Descendantes', s => mots(K(s).nees))),
        bloc('o-haut', perdues('Perdues par accident', 'perdues'), perdues('Perdues par dérive', 'derives'), perdues('Perdues au combat', 'tombees'), el('hr'), ligne('Total', s => mots(K(s).N))),
        si(s => K(s).nBat > 0, bloc('o-haut', ligne('Agrafeurs éliminés', s => mots(K(s).tuees)), ligne('Agrafeurs', s => mots(K(s).A))))));
    }
    let derniere = null; // ce que dit l'écran de combat entre deux batailles : le nom et l'échelle de la dernière
    function combat() {
      const cv = el('canvas', { 'aria-hidden': 'true' }), nom = el('p', { class: 'o-petit' }), issue = el('b'), hon = el('p', { class: 'o-petit' }), ech = el('p', { class: 'o-petit o-echelle' });
      const ecran = el('div', { class: 'o-combat', id: 'o-combat' }, cv, el('div', null, el('b', null, 'Combat'), nom, el('div', { class: 'o-issue' }, issue, hon), ech));
      ecran.maj = s => {
        const b = s._b; if (b) derniere = { nom: b.nom, u: b.u }; const d = derniere; txt(nom, d ? d.nom : ''); txt(ech, d ? 'Échelle = ' + mots(d.u) + ' : 1' : '');
        const fini = b && b.issue && s.fait.noms; txt(issue, fini ? b.issue > 0 ? 'VICTOIRE' : 'DÉFAITE' : ''); txt(hon, fini ? (b.h < 0 ? '−' : '+') + ent(Math.abs(b.h)) + ' d’honneur' : '');
      };
      const n = bloc('', si(s => s.cosmos.nBat > 0 && avant(11, 175)(s), ecran), si(s => s.fait.noms && avant(11, 190)(s), ligne('Honneur', s => ent(s.honneur))));
      return vue(n, s => {
        if (ecran.hidden) return; const l = cv.clientWidth; if (!l) return; const w = Math.round(l * Math.min(3, racine.devicePixelRatio || 1)), h = Math.round(w * M.BH / M.BL); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        const c = cv.getContext('2d'); c.setTransform(w / M.BL, 0, 0, h / M.BH, 0, 0); c.fillStyle = '#808080'; c.fillRect(0, 0, M.BL, M.BH); if (!s._b) return;
        for (const p of s._b.l) {
          if (p.ok) { c.fillStyle = p.c ? '#000000' : '#FFFFFF'; c.fillRect(p.x - 1, p.y - 1, 2, 2); continue; } const k = p.mort; if (k >= 10) continue; c.fillStyle = '#FFFFFF'; if (k < 1) c.fillRect(p.x - 3, p.y - 3, 7, 7); else if (k < 2) c.fillRect(p.x - 1, p.y - 1, 3, 3);
          c.fillRect(p.x + k, p.y + k, 1, 1); c.fillRect(p.x - k, p.y + k, 1, 1); c.fillRect(p.x + k, p.y - k, 1, 1); c.fillRect(p.x - k, p.y - k, 1, 1);
        }
      });
    }
    const REGL = { vit: ['Vitesse', 'Règle la vitesse d’exploration.'], nav: ['Exploration', 'Règle l’accès des sondes à de la matière neuve.'], rep: ['Réplication', 'Règle la vitesse à laquelle les sondes en construisent d’autres. Chaque sonde coûte 100 billiards de trombones.'], haz: ['Blindage', 'Réduit les dégâts de la poussière, des débris, des radiations et de l’usure.'], fac: ['Construction d’usines', 'Règle la vitesse à laquelle les sondes bâtissent des usines. Chaque usine coûte 100 millions de trombones.'], ext: ['Construction d’extracteurs', 'Règle la vitesse à laquelle les sondes bâtissent des extracteurs. Chacun coûte 2 millions de trombones.'], fil: ['Construction de tréfileuses', 'Règle la vitesse à laquelle les sondes bâtissent des tréfileuses. Chacune coûte 2 millions de trombones.'], com: ['Combat', 'Règle l’efficacité des sondes en attaque et en défense.'] };
    function conception() {
      const bulle = el('p', { class: 'o-bulle', role: 'status' }); let att0 = 0; const libre = s => s.cosmos.pts - M.ptsPoses(s) >= 1;
      const montre = (b, id) => { const la = bulle.classList.contains('la') && bulle._id === id; clearTimeout(att0); if (la) return bulle.classList.remove('la'); bulle._id = id; txt(bulle, REGL[id][1]); b.parentNode.append(bulle); void bulle.offsetWidth; bulle.classList.add('la'); att0 = setTimeout(() => bulle.classList.remove('la'), 5000); }; // l'infobulle de l'original, au toucher
      const regl = id => { const v = el('span'), n = el('button', { type: 'button', class: 'o-nom', onclick: () => montre(n, id) }, REGL[id][0] + ' : ', v), r = bloc('o-l o-regl', bouton('<', s => M.regler(s, id, -1), s => s.cosmos.alloc[id] > 0, 'Moins de ' + REGL[id][0]), bouton('>', s => M.regler(s, id, 1), libre, 'Plus de ' + REGL[id][0]), n), g = r.maj; r.maj = s => { g(s); txt(v, s.cosmos.alloc[id]); }; return r; };
      return bloc('', si(s => s.fin < 11, boite('Conception des sondes', 'conception', ligneNue('Points : ', s => M.ptsPoses(s) + ' / ' + s.cosmos.pts + ' (' + s.cosmos.ptsMax + ' au plus)'), ...M.REGLAGES.map(id => id === 'com' ? si(f('combat'), regl(id)) : regl(id)))),
        bloc('o-sous o-deux', si(avant(11, 50), bloc('', bouton('Augmenter les points', s => M.acheterPoint(s), s => s.cosmos.pts < s.cosmos.ptsMax && s.fin < 11 && s.intu >= M.coutPoint(s)), ligne('Coût', s => ent(M.coutPoint(s)) + ' d’intuition'))),
          si(s => s.fait.noms && avant(11, 100)(s), bloc('', bouton('Augmenter le maximum', s => M.acheterPlafond(s), s => s.fin < 11 && s.honneur >= C.HONNEUR_POINTS), el('p', null, 'Coût : ' + ent(Math.ceil(C.HONNEUR_POINTS)) + ' d’honneur')))));
    }
    const vueSondes = () => [vue(exploration()), combat(), vue(conception()), vue(fabrication()), vue(tirage())];

    /* ---------- Fin ---------- */
    const vueFin = () => { const p = projets(), c = calcul(); return [vue(section('Fabrication', 'fabrication', ligne('Fil', s => long(s.fil)))), vue(si(s => s.fin < 17, p)), vue(si(s => s.fin < 17, c)), puces()]; };

    /* ---------- En-tête : la console, le compteur et le bouton ---------- */
    const lignes = [...$('console').querySelectorAll('span')], nb = $('o-nb'), bref = $('o-bref'), coince = $('coince'); let passager = null, cleC = '';
    const neufs = (n, reste) => '29' + '999'.repeat(n) + reste.padEnd(3 * (18 - n), '0');
    function total(s) { // à la fin, le vrai jeu écrit lui-même le nombre : il ne tient plus dans les calculs
      if (s.fin < 1) return chiffres(Math.ceil(s.clips)); if (s.fin < 11) return F.groupe(neufs(4, '900')); if (s.fin < 14) return F.groupe(neufs([12, 15, 17][s.fin - 11], s.fin === 13 ? '900' : '')); const faits = faitsMain(s);
      return F.groupe(faits >= 100 ? '3' + '0'.repeat(55) : neufs(17, '9' + String(faits).padStart(2, '0')));
    }
    const faitsMain = s => M.borne((s.fin === 14 ? 50 : s.fin === 15 ? 50 + M.PUCES_FIN.filter(t => t <= s.finT).length : s.fin === 16 ? 80 : 100) - Math.floor(s.fil + 1e-9), 0, 100);
    function image(s) { const t = total(s); if (t === nb._x) return; nb._x = t; nb.textContent = t.replace(/\u202f/g, '\u202f\u200b'); const l = t.length; nb.parentNode.className = l > 30 ? 'long' : l > 19 ? 'moyen' : ''; txt(bref, s.fin >= 1 ? (s.fin === 18 ? '30,0' : '29,9') + ' nonillions' : s.clips >= 1e6 ? mots(s.clips) : ''); }
    function maj(s, bloque) {
      image(s); const j = s.journal, l = passager && Date.now() < passager.fin ? [passager.x] : (passager = null, []); for (let i = 0; l.length < 5; i++) l.push(j[i] ? String(j[i].x) : i === j.length ? 'Bienvenue dans « Tout en trombones »' : '');
      const cle = l.join('\n'); if (cle !== cleC) { cleC = cle; lignes.forEach((n, i) => txt(n, l[lignes.length - 1 - i])); }
      montrer(coince, !!bloque); if (bloque) txt(coince, bloque); const fin = s.fil < 1; att($('tap'), 'aria-disabled', fin || s.fin >= 18);
      const u = s.univers, p = u.demande > 0 || u.crea > 0; montrer($('o-univers'), p); if (p) txt($('o-univers'), 'Univers : ' + (u.demande + 1) + ' / Simulation : ' + (u.crea + 1));
    }
    const message = x => { passager = { x, fin: Date.now() + 2200 + x.length * 50 }; };

    return { VUES: { atelier: vueAtelier, terre: vueTerre, sondes: vueSondes, calcul: vueCalcul, projets: vueProjets, strategie: vueStrategie, fin: vueFin }, maj, image, message, oublier() { derniere = null; vus.clear(); } };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
