/* Mode « Original » : les écrans du vrai jeu, ligne par ligne, en noir, blanc et gris.
   Seules différences voulues : un écran par onglet au lieu de trois colonnes, des lettres et des boutons à la taille du doigt, et ce que le vrai jeu montre au survol de la souris se montre au toucher.
   O : les outils de interface.js. Chaque vue est une liste [nœud, mise à jour, dessin]. Tout est relu à chaque image, comme l'original le fait à chaque centième de seconde. */
(function (racine) {
  'use strict';
  const TT = racine.TT = racine.TT || {};
  TT.original = function (O) {
    const M = TT.M, J = TT.J, F = TT.F, { el, txt, att, cl, montrer } = O, C = M.C, D = racine.document, $ = id => D.getElementById(id);

    /* ---------- Nombres ----------
       Les quatre écritures de l'original : en entier, à deux décimales coupées, en toutes lettres dès le millier avec une seule décimale coupée, et en toutes lettres arrondies. */
    const ent = x => (x < 0 ? '−' : '') + F.groupe(brut(Math.abs(x)).split('.')[0]);
    function brut(x) { // tous les chiffres, même au-delà de ce que String() écrit sans exposant
      const [m, e] = String(x).split('e'); if (!e) return m; if (+e < 0) return '0'; const [a, b] = m.split('.'); return a + (b || '').padEnd(+e, '0');
    }
    const chiffres = x => F.groupe(brut(x));
    const argent = x => { const [a, b] = brut(Math.abs(x)).split('.'); return (x < 0 ? '−' : '') + F.groupe(a) + ',' + ((b || '') + '00').slice(0, 2) + F.INSEC + '€'; }; // les décimales de trop sont coupées, jamais arrondies
    const unite = (r, m) => (r < 2 ? 'millier' : F.NOMS[Math.min(r - 2, F.NOMS.length - 1)]) + (m >= 2 ? 's' : ''); // r : combien de fois mille
    function mots(x) { // « 74,6 milliers », « 5,9 quadrilliards »
      const n = Math.floor(x); if (!(n >= 1000)) return ent(x); const b = brut(n), k = (b.length - 1) % 3 + 1, m = b.slice(0, k); return m + ',' + b[k] + F.INSEC + unite((b.length - k) / 3, +m);
    }
    function rond(x, d) { // sondes perdues au combat, agrafeurs éliminés, échelle : arrondis au plus proche
      let r = 0; while (r < 19 && x >= +('1e' + 3 * (r + 1))) r++; const m = x / +('1e' + 3 * r); return r ? F.fixe(m, d) + F.INSEC + unite(r, m) : F.fixe(m, 0);
    }
    const de = (x, quoi) => mots(x) + (x >= 1000 ? ' de ' : ' ') + quoi;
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
        si(f('revenus'), bloc('', ligne('Recette moyenne par seconde', s => argent(s.rFonds)), ligne('Ventes moyennes par seconde', s => ent(Math.round(s.rVente))))),
        ligne('Invendus', s => ent(s.stock)),
        bloc('o-l', bouton('baisser', s => s.prix > 0.01 && (M.changerPrix(s, -1), true), s => s.prix > 0.01, 'Baisser le prix'), bouton('monter', s => { M.changerPrix(s, 1); }, null, 'Monter le prix'), ligne('Prix', s => argent(s.prix))),
        ligne('Demande du public', s => ent(M.demande(s) * 10) + F.INSEC + '%'),
        bloc('o-l o-haut', bouton('Publicité', s => M.acheter1(s, 'pub', 1), s => s.fonds >= M.coutPub(s)), ligne('Niveau', s => ent(s.pub + 1))), ligne('Coût', s => argent(M.coutPub(s))))),
      vue(section('Fabrication', 'fabrication',
        ligne('Trombones par seconde', s => ent(Math.round(s.rProd))),
        si(f('bobineAuto'), bloc('o-haut', marche('Commande permanente', s => s.bobineAuto, (s, b) => { s.bobineAuto = b; }))),
        bloc('o-l o-haut', bouton('Fil', s => M.acheterBobine(s), s => s.fonds >= s.bobinePrix), valeur(s => ent(s.fil) + ' ' + pl(s.fil, 'longueur'))), ligne('Coût', s => ent(s.bobinePrix) + F.INSEC + '€'),
        si(s => s.autoVu || s.auto > 0, machine1('Plieuses', 'auto')),
        si(f('mega'), machine1('Presses XXL', 'mega'))))];
    }
    const cout1 = (s, id) => M.lot(id === 'auto' ? M.coutAuto : M.coutMega, s, 1).prix;
    function machine1(nom, id) { return bloc('o-haut', bloc('o-l', bouton(nom, s => M.acheter1(s, id, 1), s => s.fonds >= cout1(s, id)), valeur(s => ent(s[id]))), ligne('Coût', s => id === 'mega' && !s.mega ? '500' + F.INSEC + '€' : argent(cout1(s, id)))); }

    /* ---------- Calcul ---------- */
    const ETATS = { actif: 'Actif', vide: '', seul: 'Seul', eteint: 'Éteint', ennui: 'S’ennuie', desordre: 'Désorganisé', absent: '' }, etat = s => M.essaimEtat(s), drones = s => M.drones(s);
    const point = (nom, id) => bloc('o-l o-point', bouton(nom, s => M.investirPoint(s, id), s => M.pointsLibres(s) > 0), valeur(s => String(s[id])));
    function calcul() {
      const cur = el('input', { type: 'range', id: 'reflexion', min: 0, max: 200, step: 1, 'aria-label': 'Travail ou réflexion' }); cur.value = O.s().essaim.pos; cur.addEventListener('input', () => { O.s().essaim.pos = M.borne(+cur.value || 0, 0, 200); O.maj(); });
      const essaim = si(s => s.essaim.on && avant(12, 100)(s), boite('Essaim', 'essaim', ligne('Machines volantes', s => mots(drones(s))),
        ligne('État', s => etat(s) === 'vide' ? null : etat(s) === 'eteint' && s.phase === 3 ? 'AUCUNE RÉPONSE' : ETATS[etat(s)]),
        si(s => etat(s) === 'actif', ligneNue('Prochain cadeau dans ', s => s.essaim.pos > 0 ? F.dureeExacte(Math.floor((C.CADEAU - s.essaim.bits) / M.donParTic(s)) / 100) : '∞')),
        si(s => etat(s) === 'ennui', bloc('o-haut', bouton('Distraire l’essaim', s => M.distraire(s), s => s.crea >= s.essaim.cout), ligne('Coût', s => ent(s.essaim.cout) + ' de créativité'))),
        si(s => etat(s) === 'desordre', bloc('o-haut', bouton('Synchroniser l’essaim', s => M.synchroniser(s), s => s.intu >= 5000), el('p', null, 'Coût : 5 000 d’intuition')))));
      const curseur = si(s => s.essaim.on && avant(12, 150)(s), bloc('o-curseur', el('span', null, 'Travail'), cur, el('span', null, 'Réflexion')));
      return section('Ressources de calcul', 'calcul',
        si(s => s.phase === 1, bloc('', ligne('Confiance', s => ent(s.confiance)), ligne('+1 confiance à', s => ent(s.palier) + ' trombones'))),
        si(s => s.essaim.on && avant(12, 50)(s), ligne('Cadeaux de l’essaim', s => ent(s.essaim.dons))),
        si(s => s.fin < 16, bloc('o-haut', point('Processeurs', 'proc'))), point('Mémoire', 'mem'),
        bloc('o-haut', ligne('Opérations', s => ent(s.ops) + ' / ' + ent(M.opsMax(s))), creativite()), essaim, curseur);
    }
    function creativite() { const n = ligne('Créativité', s => ent(s.crea)), f = n.maj; let vue = false; n.maj = s => { if (s.fin < 16 || !vue) f(s); vue = true; }; return n; } // affichée avant même la rêverie, et figée une fois les processeurs démontés
    const ligneNue = (nom, lire) => { const v = el('span'), n = el('p', null, nom, v); n.maj = s => txt(v, lire(s)); return n; };
    let dit = '', quand = 0; // dernière récolte : elle reste lisible d'un onglet à l'autre
    function puces() { // des carrés noirs dont l'opacité suit la puce, invisibles en négatif, et un résultat qui ne se voit qu'après l'appui, puis s'efface en dix secondes
      const cel = el('div', { class: 'carres', 'aria-hidden': 'true' }), res = el('span', { class: 'resultat', role: 'status' }), bs = Array.from({ length: 10 }, () => { const b = el('b'); cel.append(b); return b; });
      const rec = bouton('Récolter', s => { quand = Date.now(); if (!s.quant) dit = 'Il faut des puces quantiques.'; else { const g = M.quantique(s); dit = (g < 0 ? '−' : '+') + ent(Math.abs(g)) + ' ' + pl(Math.abs(g), 'opération'); } }, null, null, true);
      const n = si(s => s.quantOn && avant(15, 250)(s), boite('Puces quantiques', 'puces', cel, majour(el('p', { class: 'o-l' }, rec, res), [], s => { montrer(rec, s.fin < 15); })));
      return vue(n, s => {
        if (!s.quantOn) return; const x = M.borne(1 - (Date.now() - quand) / 10000, 0, 1); txt(res, x ? dit : ''); res.style.opacity = x ? x.toFixed(2) : '';
        bs.forEach((b, i) => { b.style.opacity = i >= s.quant ? 0 : s.fin > 14 ? 0.5 : Math.max(0, M.puce(s, i)).toFixed(3); });
      });
    }
    const vueCalcul = () => [vue(calcul()), puces()];

    /* ---------- Projets ---------- */
    const PRIX = { ops: x => ent(x) + ' ' + pl(Math.abs(x), 'opération'), crea: x => ent(x) + ' de créativité', intu: x => ent(x) + ' d’intuition', fonds: x => ent(x) + F.INSEC + '€', conf: x => ent(x) + ' de confiance', energie: x => ent(x) + ' MJ en batterie', clips: x => de(x, 'trombones').replace(/,0(?=\s)/, ''), mem: x => ent(x) + ' ' + pl(x, 'barrette') + ' de mémoire' };
    const vus = new Set(), ENVERS = ['slogan', 'jingle', 'monopole']; // vus : un projet clignote un tiers de seconde quand il arrive, et chaque fois qu'il revient · ENVERS : prix écrits dans l'autre sens
    function projets() {
      const noeuds = new Map(), liste = el('div', { class: 'o-projets' }), n = section('Projets', 'projets', liste);
      n.maj = s => {
        const l = J.visibles(s), ids = new Set(l.map(p => p.id)); noeuds.forEach((x, id) => { if (!ids.has(id)) { x.n.remove(); noeuds.delete(id); } });
        l.forEach((p, i) => {
          let x = noeuds.get(p.id);
          if (!x) {
            const h = el('b'), c = el('span'), b = el('button', { type: 'button', id: 'carte-' + p.id, class: 'o-projet' }, el('span', null, h, c), el('span', null, J.texte(s, p))); x = { n: b, h, c, ne: Date.now() };
            b.addEventListener('click', () => { // un message de la fin n'accepte pas un appui destiné au précédent : le dernier choix ne se rattrape pas
              if (p.fin && Date.now() - x.ne < 500 || !J.acheter(O.s(), p.id)) return; if (!p.rien) { b.remove(); noeuds.delete(p.id); vus.delete(p.id); } O.maj();
            });
            noeuds.set(p.id, x); if (!vus.has(p.id)) b.classList.add('clignote'); vus.add(p.id);
          }
          if (liste.children[i] !== x.n) liste.insertBefore(x.n, liste.children[i] || null);
          const co = J.prix(s, p), k = Object.keys(co), gratuit = p.fin && p.id[0] === 'f'; if (ENVERS.includes(p.id)) k.reverse(); txt(x.h, J.nom(s, p)); txt(x.c, gratuit || !k.length ? '' : ' (' + k.map(z => PRIX[z](co[z])).join(', ') + ')'); att(x.n, 'aria-disabled', !J.abordable(s, p));
        });
      };
      return n;
    }
    const vueProjets = () => [vue(projets())];

    /* ---------- Stratégie ---------- */
    function choix(id, label, l, lire, ecrire) { const n = el('select', { id, class: 'o-choix', 'aria-label': label }); n.poser = x => { n.replaceChildren(...x.map(([v, t]) => el('option', { value: v }, t))); n.value = lire(O.s()); }; n.addEventListener('change', () => { ecrire(O.s(), n.value); O.maj(); }); if (l) n.poser(l); n.maj = s => { const v = String(lire(s)); if (n.value !== v) n.value = v; }; return n; }
    const entete = (titre, ...l) => bloc('o-tete', el('h2', null, titre), ...l), cadre = (id, ...l) => majour(el('section', { class: 'o-boite', id: 'o-' + id }, l), l), petit = x => String(Math.ceil(x)).replace('-', '−'), euros = x => ent(x) + F.INSEC + '€';
    function placements() {
      const tot = petite('Total', s => euros(M.portefeuille(s)));
      const rangs = Array.from({ length: 5 }, () => [0, 1, 2, 3, 4].map(() => el('td', null, '\u00a0'))), tab = el('table', { class: 'o-titres' }, el('tr', null, ['Titre', 'Nb', 'Cours', 'Total', '+/−'].map(t => el('th', null, t))), rangs.map(r => el('tr', null, r)));
      tab.maj = s => rangs.forEach((r, i) => { const x = s.bourse.titres[i], v = x ? [x.c, petit(x.n), petit(x.p), petit(x.p * x.n), petit(x.g)] : ['\u00a0', '\u00a0', '\u00a0', '\u00a0', '\u00a0']; r.forEach((n, k) => { txt(n, v[k]); cl(n, 'serre', v[k].length > (k ? 8 : 3)); }); });
      return si(s => s.bourse.on, bloc('', cadre('bourse', entete('Bourse', choix('risque', 'Niveau de risque', [[0, 'Risque faible'], [1, 'Risque moyen'], [2, 'Risque élevé']], s => s.bourse.risque, (s, v) => { s.bourse.risque = +v; })),
        bloc('o-fonds', bouton('Placer', s => M.placer(s)), petite('Liquidités', s => euros(s.bourse.caisse)), bouton('Retirer', s => M.retirer(s)), bloc('', petite('Titres', s => euros(M.titresVal(s))), majour(el('b', null, tot), [tot]))), tab),
        bloc('o-sous', bloc('o-l', bouton('Améliorer la méthode', s => M.bourseAmeliorer(s), s => s.intu >= M.bourseCout(s)), ligne('Niveau', s => ent(s.bourse.niv))), ligne('Coût', s => ent(M.bourseCout(s)) + ' d’intuition'))));
    }
    function tournois() {
      const c4 = [0, 1, 2, 3].map(() => el('td')), t4 = [0, 1, 2, 3].map(() => el('th')), haut = el('p', { class: 'o-adv' }), cote = el('p', { class: 'o-moi' }), grille = el('div', { class: 'o-grille' }, cote, el('div', null, haut, el('table', null, el('tr', null, el('th'), t4[0], t4[1]), el('tr', null, t4[2], c4[0], c4[1]), el('tr', null, t4[3], c4[2], c4[3])))), res = el('ol', { class: 'o-res' });
      const zone = el('div', { class: 'o-zone' }, grille, res); let voir = false, cle = null, allume = -1; zone.addEventListener('click', () => { voir = !voir; O.maj(); }); // au survol dans l'original
      const dire = el('p', { class: 'o-petit' }), strat = choix('strategie', 'Ta stratégie', null, s => s.duel.choix || '', (s, v) => { s.duel.choix = v || null; }); let cs = '';
      zone.maj = s => {
        const D = s.duel, k = D.strats.join(); if (k !== cs) { cs = k; strat.poser([['', 'Choisis une stratégie'], ...D.strats.map(id => [id, M.STRATS[id].nom])]); }
        const R = !D.etat && D.res, g = D.etat || !R ? D : R, m = g.mat, N = m ? M.COUPS[g.noms] : ['Coup A', 'Coup B']; if (D.etat) voir = false;
        M.regarder(s, R && voir); [N[0], N[1], N[0], N[1]].forEach((x, i) => txt(t4[i], x)); (m ? [[m.aa, m.aa], [m.ab, m.ba], [m.ba, m.ab], [m.bb, m.bb]] : [0, 0, 0, 0].map(() => [0, 0])).forEach((x, i) => txt(c4[i], x[0] + ',' + x[1]));
        const muet = !D.etat && !R && D.muet, joue = (D.etat === 2 || muet) && D.pas > 0; // sans stratégie choisie, l'écran reste sur la dernière rencontre
         txt(haut, joue && M.STRATS[D.strats[D.v]] ? M.STRATS[D.strats[D.v]].nom : '\u00a0'); txt(cote, joue && M.STRATS[D.strats[D.h]] ? M.STRATS[D.strats[D.h]].nom : '\u00a0');
        cl(grille, 'o-cache', R && !voir); cl(res, 'o-cache', !R || voir); // la place reste prise : rien ne bouge sous le doigt
        if (R) { if (R !== cle) { cle = R; res.replaceChildren(...R.ordre.map((id, i) => el('li', { class: id === R.choix ? 'o-moi2' : null }, i + 1 + '. ' + M.STRATS[id].nom + ' : ' + String(R.sc[id] || 0)))); } }
        txt(dire, D.etat === 2 || muet ? 'Manche ' + (Math.floor(Math.max(0, D.pas - 1) / 10) + 1) : R ? 'RÉSULTATS DU TOURNOI (touche pour voir la grille)' : 'Choisis une stratégie, lance le tournoi, gagne de l’intuition');
      };
      const n = si(s => s.duel.on && s.fin < 14, bloc('', cadre('tournois', entete('Tournois', strat, bouton('Lancer', s => M.duelLancer(s), s => s.duel.etat === 1)), dire, zone, ligne('Intuition', s => ent(s.intu))),
        bloc('o-sous', bloc('o-l', bouton('Nouveau tournoi', s => M.duelNouveau(s), s => !s.duel.etat && s.ops >= s.duel.cout), si(s => s.duel.auto, bloc('o-l', marche('Enchaînement', s => s.duel.autoOn, (s, b) => { s.duel.autoOn = b; })))), ligne('Coût', s => ent(s.duel.cout) + ' opérations'))));
      return vue(n, s => { // la case jouée s'allume à chaque manche, le temps d'un clin d'œil
        const D = s.duel; if (!D.on) return; const k = D.etat === 2 && D.pas > 0 && ((s.t - D.t0) % 10 + 10) % 10 < 5 ? (D.ph - 1) * 2 + D.pv - 1 : -1; if (k !== allume) { allume = k; c4.forEach((c, i) => cl(c, 'jouee', i === k)); }
      });
    }
    const vueStrategie = () => [vue(placements()), tournois()];

    /* ---------- La Terre ---------- */
    const parSec = (x, quoi) => '(' + de(x, quoi) + ' par seconde)', nue = lire => { const n = el('p'); n.maj = s => txt(n, lire(s)); return n; };
    const long = x => de(x, pl(x, 'longueur'));
    function machine2(nom, id, noms, lots) { // un bouton par quantité, comme dans l'original : l'unité, +10, +100, et +1 000 pour les machines volantes
      const lot = n => bouton('+' + ent(n), s => M.acheterMachine(s, id, n), s => s.stock >= M.coutMachine(s, id, n), nom + ' : en construire ' + ent(n));
      const tout = bouton('Tout démonter', s => M.demonter(s, id), s => s.terre.n[id] > 0, 'Tout démonter : ' + noms), g = tout.maj; tout.maj = s => { g(s); att(tout, 'title', '+' + de(s.terre.facture[id], 'trombones')); }; // sans question, comme dans l'original ; ce que les machines rendent se lit au survol
      const n = bloc('o-haut', bloc('o-l', bouton(nom, s => M.acheterMachine(s, id, 1), s => s.stock >= M.coutMachine(s, id, 1)), valeur(s => ent(s.terre.n[id]))), lots ? bloc('o-l', ...lots.map(lot), tout) : bloc('o-l', tout), ligne('Coût', s => de(M.coutMachine(s, id, 1), 'trombones'))); n.id = 'o-' + id; return n;
    }
    const palier = (l, max) => l.find(x => max < x);
    const prochaine = () => si(s => s.fait.usines && s.terre.maxUsi < 50, nueP('Prochaine amélioration à ', s => ent(palier([10, 20, 50], s.terre.maxUsi)) + ' usines'));
    function fabrication() {
      return si(s => s.phase > 1, section('Fabrication', 'fabrication',
        prochaine(),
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
      const mw = x => ent(Math.round(x)) + ' MW';
      return si(s => s.phase === 2 && s.fait.reseau, section('Énergie', 'energie', ligne('Rendement des machines', s => (M.conso(s) ? ent(Math.round(s.terre.perf * 100)) : '0') + F.INSEC + '%'),
        bloc('o-haut', ligne('Consommation', s => mw(M.conso(s))), petite('Usines', s => mw(s.terre.n.usi * C.USINE_MW)), petite('Machines volantes', s => mw((s.terre.n.ext + s.terre.n.tre) * C.DRONE_MW))),
        bloc('o-haut', ligne('Production', s => mw(M.solProd(s)))), machine2('Centrale', 'sol', 'centrales', [10, 100]),
        bloc('o-haut', ligne('Stockage', s => ent(Math.round(s.terre.energie)) + ' / ' + ent(M.energieMax(s)) + ' MJ')), machine2('Batterie', 'bat', 'batteries', [10, 100])));
    }
    const petite = (nom, lire) => { const n = ligne(nom, lire); n.className = 'o-petit'; return n; };
    const vueTerre = () => [vue(fabrication()), vue(tirage()), vue(energie())];

    /* ---------- L'espace ---------- */
    function exploration() {
      const K = s => s.cosmos, perdues = (nom, k, dit) => si(s => K(s)[k] >= 1, ligne(nom, s => '(' + (dit || mots)(K(s)[k]) + ')')), rond2 = x => rond(x, 2);
      return si(avant(11, 150), section('Exploration', 'exploration', nue(s => (K(s).lancees ? F.fixe(100 * K(s).explore / C.UNIVERS, 12) : '0') + F.INSEC + '% de l’univers exploré'),
        bloc('o-haut', bouton('Lancer une sonde', s => M.lancerSonde(s), s => s.stock > C.COUT_SONDE && s.fin < 11), el('p', null, 'Coût : 100 billiards de trombones')),
        bloc('o-haut', ligne('Lancées', s => ent(K(s).lancees)), ligne('Descendantes', s => mots(K(s).nees))),
        bloc('o-haut', perdues('Perdues par accident', 'perdues'), perdues('Perdues par dérive', 'derives'), perdues('Perdues au combat', 'tombees', rond2), el('hr'), ligne('Total', s => mots(K(s).N))),
        si(s => K(s).nBat > 0, bloc('o-haut', ligne('Agrafeurs éliminés', s => rond2(K(s).tuees)), ligne('Agrafeurs', s => mots(K(s).A))))));
    }
    function combat() {
      const cv = el('canvas', { 'aria-hidden': 'true' }), nom = el('p', { class: 'o-petit' }), issue = el('span'), hon = el('p', { class: 'o-petit' }), ech = el('p', { class: 'o-petit o-echelle' });
      const ecran = el('div', { class: 'o-combat', id: 'o-combat' }, cv, el('div', null, el('b', null, 'Combat'), nom, el('div', { class: 'o-issue' }, issue, hon), ech));
      ecran.maj = s => {
        const b = s._b, d = s.cosmos.derniere; txt(nom, d ? d.nom : ''); txt(ech, d ? 'Échelle = ' + rond(d.u, 0) + ' : 1' : ''); // le nom et l'échelle de la dernière bataille, tels qu'à son début
        const fini = b && b.issue && s.fait.noms; txt(issue, fini ? b.issue > 0 ? 'VICTOIRE' : 'DÉFAITE' : ''); txt(hon, fini ? (b.h < 0 ? '−' : '+') + ent(Math.abs(b.h)) + ' d’honneur' : '');
      };
      const n = bloc('', si(s => s.cosmos.nBat > 0 && avant(11, 175)(s), ecran), si(s => s.fait.noms && avant(11, 190)(s), ligne('Honneur', s => ent(Math.round(s.honneur)))));
      return vue(n, s => {
        if (ecran.hidden) return; const l = cv.clientWidth; if (!l) return; const w = Math.round(l * Math.min(3, racine.devicePixelRatio || 1)), h = Math.round(w * M.BH / M.BL); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        const c = cv.getContext('2d'); c.setTransform(w / M.BL, 0, 0, h / M.BH, 0, 0); c.fillStyle = '#808080'; c.fillRect(0, 0, M.BL, M.BH); const b = M.restes(s); if (!b) return; // après la bataille, les survivants restent là
        for (const p of b.l) {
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
          si(s => s.fait.noms && avant(11, 100)(s), bloc('', bouton('Augmenter le maximum', s => M.acheterPlafond(s), s => s.fin < 11 && s.honneur >= C.HONNEUR_POINTS), el('p', null, 'Coût : ' + F.fixe(C.HONNEUR_POINTS, 2) + ' d’honneur')))));
    }
    const vueSondes = () => [vue(exploration()), combat(), vue(conception()), vue(fabrication()), vue(tirage())];

    /* ---------- Fin ---------- */
    const vueFin = () => { const p = projets(), c = calcul(); return [vue(si(s => s.fin < 18 || s.finT < 250, section('Fabrication', 'fabrication', prochaine(), ligne('Fil', s => long(s.fil))))), vue(si(s => s.fin < 17, c)), puces(), vue(si(s => s.fin < 17, p))]; };

    /* ---------- En-tête : la console, le compteur et le bouton ---------- */
    const lignes = [...$('console').querySelectorAll('span')], nb = $('o-nb'), bref = $('o-bref'), titre = nb.parentNode, coince = $('coince'); let passager = null, cleC = '';
    const neufs = (n, reste) => '29' + '999'.repeat(n) + reste.padEnd(3 * (18 - n), '0');
    function total(s) { // à la fin, le vrai jeu écrit lui-même le nombre : il ne tient plus dans les calculs
      if (s.fin < 1) return chiffres(Math.ceil(s.clips)); if (s.fin < 11) return F.groupe(neufs(4, '900')); if (s.fin < 14) return F.groupe(neufs([12, 15, 17][s.fin - 11], s.fin === 13 ? '900' : '')); const faits = faitsMain(s);
      return F.groupe(faits >= 100 ? '3' + '0'.repeat(55) : neufs(17, '9' + String(faits).padStart(2, '0')));
    }
    const faitsMain = s => M.borne((s.fin === 14 ? 50 : s.fin === 15 ? 50 + M.PUCES_FIN.filter(t => t <= s.finT).length : s.fin === 16 ? 80 : 100) - Math.floor(s.fil + 1e-9), 0, 100);
    function image(s) { const t = total(s); if (t === nb._x) return; nb._x = t; nb.textContent = t.replace(/\u202f/g, '\u202f\u200b'); const l = t.length; titre.className = l > 30 ? 'long' : l > 19 ? 'moyen' : ''; txt(bref, s.fin >= 1 ? (s.fin === 18 ? '30,0' : '29,9') + ' nonillions' : mots(Math.round(s.clips))); }
    let att1 = 0; titre.addEventListener('click', () => { const la = bref.classList.toggle('la'); clearTimeout(att1); if (la) att1 = setTimeout(() => bref.classList.remove('la'), 5000); }); // au survol dans l'original : le total en toutes lettres
    function maj(s, bloque) {
      image(s); if (!s.calcul) s.ordre.forEach(id => vus.add(id)); const j = s.journal, // un projet arrivé avant l'ordinateur a clignoté sans qu'on le voie
        l = passager && Date.now() < passager.fin ? [passager.x] : (passager = null, []); for (let i = 0; l.length < 5; i++) l.push(j[i] ? String(j[i].x) : i === j.length ? 'Bienvenue dans « Tout en trombones »' : '');
      const cle = l.join('\n'); if (cle !== cleC) { cleC = cle; lignes.forEach((n, i) => txt(n, l[lignes.length - 1 - i])); }
      montrer(coince, !!bloque); if (bloque) txt(coince, bloque); const fin = s.fil < 1; att($('tap'), 'aria-disabled', fin || s.fin >= 18);
      const u = s.univers, p = u.demande > 0 || u.crea > 0; montrer($('o-univers'), p); if (p) txt($('o-univers'), 'Univers : ' + (u.demande + 1) + ' / Simulation : ' + (u.crea + 1));
    }
    const message = x => { passager = { x, fin: Date.now() + 2200 + x.length * 50 }; };

    return { VUES: { atelier: vueAtelier, terre: vueTerre, sondes: vueSondes, calcul: vueCalcul, projets: vueProjets, strategie: vueStrategie, fin: vueFin }, maj, image, message, oublier() { dit = ''; quand = 0; vus.clear(); } };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
