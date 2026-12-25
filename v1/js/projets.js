/* Projets : ce que l'on débloque avec les opérations, la créativité, l'intuition, l'argent ou l'honneur.
   bilan : nom dans la liste des projets terminés, pour ceux qui se répètent.
   vis(s) : condition d'apparition · cout(s) : ressources dépensées · exige(s) : condition non dépensée · fx(s) : effet. */
(function (racine) {
  'use strict';
  const TT = racine.TT = racine.TT || {};
  const M = TT.M || (typeof require !== 'undefined' ? require('./moteur.js') : null);
  const F = TT.F || (typeof require !== 'undefined' ? require('./format.js') : null);
  const C = M.C;
  const A = (s, id) => !!s.fait[id];
  const fois = (s, id) => s.fait[id] || 0;
  const la = (s, id) => s.ordre.includes(id); // carte déjà affichée : elle le reste jusqu'à l'achat
  const P1 = f => s => s.phase === 1 && s.calcul && f(s);
  const P2 = f => s => s.phase === 2 && f(s);
  const P3 = f => s => s.phase === 3 && !s.fin && f(s);
  const FIN = n => s => s.fin === n;
  const conf = n => s => { s.confiance += n; };

  const DEPANNAGE = ['la machine à café', 'le baby-foot', 'la plante du hall', 'le fauteuil du comptable', 'l’agrafeuse de collection'];

  const LISTE = [
    /* ===== Phase 1 : la papeterie ===== */
    { id: 'depannage', multi: true, bilan: 'Objets vendus', nom: s => 'Vendre ' + DEPANNAGE[fois(s, 'depannage') % DEPANNAGE.length], txt: 'Plus de fil, plus d’argent. De quoi racheter une bobine.',
      vis: s => s.phase === 1 && s.fil < 1 && s.stock < 1 && s.fonds + s.bourse.v < M.bobinePrix(s), cout: () => ({}), fx: s => { s.fonds += M.bobinePrix(s) + 1; } },
    { id: 'auto1', nom: 'Huiler les plieuses', txt: 'Plieuses 50 % plus rapides.', vis: P1(s => s.auto >= 1), cout: () => ({ ops: 750 }), fx: s => { s.mAuto *= 1.5; } },
    { id: 'creaOn', nom: 'Autoriser la rêverie', txt: 'Quand la mémoire est pleine, le temps libre produit de la créativité.', vis: P1(s => la(s, 'creaOn') || s.ops >= 900 || s.proc + s.mem > 2), cout: () => ({ ops: 1000 }), fx: s => { s.creaOn = true; } },
    { id: 'fil1', nom: 'Fil mieux tendu', txt: '50 % de fil en plus par bobine.', vis: P1(s => s.bobines >= 1), cout: () => ({ ops: 1500 }), fx: s => { s.filMult *= 1.5; } },
    { id: 'conf1', nom: 'Haïku de bureau', txt: 'Un mot plié / tient trois feuilles ensemble / la réunion s’achève. Confiance +1.', vis: P1(s => s.creaOn), cout: () => ({ crea: 10 }), fx: conf(1) },
    { id: 'maitre', nom: 'Tour de main', txt: 'Chaque appui sur la machine plie aussi 5 % de ta production par seconde.', vis: P1(s => s.auto >= 5), cout: () => ({ ops: 1200 }), fx: s => { s.mTap = 2; } },
    { id: 'slogan', nom: 'Slogan : « Ça tient. »', txt: 'La demande augmente de 50 %.', vis: P1(s => s.creaOn), cout: () => ({ ops: 2500, crea: 25 }), fx: s => { s.mDem *= 1.5; } },
    { id: 'auto2', nom: 'Régler les plieuses', txt: 'Plieuses 75 % plus rapides.', vis: P1(s => A(s, 'auto1')), cout: () => ({ ops: 2500 }), fx: s => { s.mAuto *= 1.75; } },
    { id: 'bobineAuto', nom: 'Commande permanente', txt: 'Les bobines s’achètent toutes seules avant la rupture.', vis: P1(s => s.bobines >= 6), cout: () => ({ ops: 3000 }), fx: s => { s.bobineAuto = true; } },
    { id: 'fil2', nom: 'Étirage à froid', txt: '75 % de fil en plus par bobine.', vis: P1(s => A(s, 'fil1')), cout: () => ({ ops: 3500 }), fx: s => { s.filMult *= 1.75; } },
    { id: 'prixAuto', nom: 'Caisse intelligente', txt: 'Le prix de vente s’ajuste seul pour écouler le stock.', vis: P1(s => A(s, 'bobineAuto') || s.auto >= 25), cout: () => ({ ops: 4000 }), fx: s => { s.prixAutoOk = true; s.prixAuto = true; } },
    { id: 'jingle', nom: 'Jingle qui reste en tête', txt: 'Tring, trong, trombone. La demande double.', vis: P1(s => A(s, 'slogan')), cout: () => ({ ops: 4500, crea: 45 }), fx: s => { s.mDem *= 2; } },
    { id: 'auto3', nom: 'Géométrie de la boucle', txt: 'Plieuses 2 fois plus rapides.', vis: P1(s => A(s, 'auto2')), cout: () => ({ ops: 5000 }), fx: s => { s.mAuto *= 2; } },
    { id: 'conf2', nom: 'Théorème du tiroir', txt: 'Tout tiroir contient un trombone qui ne s’y contient pas. Confiance +1.', vis: P1(s => A(s, 'conf1')), cout: () => ({ crea: 50 }), fx: conf(1) },
    { id: 'conf3', nom: 'Preuve par le trombone', txt: 'Démonstration élégante, reliée en haut à gauche. Confiance +1.', vis: P1(s => A(s, 'conf2')), cout: () => ({ crea: 100 }), fx: conf(1) },
    { id: 'conf4', nom: 'Le huitième pli', txt: 'Plier une feuille huit fois. Ils applaudissent. Confiance +1.', vis: P1(s => A(s, 'conf3')), cout: () => ({ crea: 150 }), fx: conf(1) },
    { id: 'conf5', nom: 'Faire rire le comptable', txt: 'Deux tentatives. Confiance +1.', vis: P1(s => A(s, 'conf4')), cout: () => ({ crea: 200 }), fx: conf(1) },
    { id: 'fil3', nom: 'Fil d’un cheveu', txt: '2 fois plus de fil par bobine.', vis: P1(s => A(s, 'fil2')), cout: () => ({ ops: 7500 }), fx: s => { s.filMult *= 2; } },
    { id: 'bourse', nom: 'Ouvrir un compte en Bourse', txt: 'Fais travailler l’argent qui dort.', vis: P1(s => s.confiance >= 7), cout: () => ({ ops: 8000 }), fx: s => { s.bourse.on = true; M.ev(s, 'deblocage', { onglet: 'strategie' }); } },
    { id: 'auto4', nom: 'Pliage sans couture', txt: 'Plieuses 4 fois plus rapides.', vis: P1(s => A(s, 'auto3') && (la(s, 'auto4') || s.proc >= 4)), cout: () => ({ ops: 8000, crea: 60 }), fx: s => { s.mAuto *= 4; } },
    { id: 'quant', nom: 'Puce qui hésite', txt: 'Une puce quantique : récolte au bon moment pour gagner des opérations.', vis: P1(s => la(s, 'quant') || s.proc >= 5), cout: () => ({ ops: 9000 }), fx: s => { s.quant = 1; } },
    { id: 'duels', nom: 'Théorie des jeux', txt: 'Des duels de stratégies pour développer ton intuition.', vis: P1(s => A(s, 'conf4')), cout: () => ({ ops: 10000 }), fx: s => { s.duel.on = true; s.duel.strats.push('toujA'); M.ev(s, 'deblocage', { onglet: 'strategie' }); } },
    { id: 'mega', nom: 'Presses XXL', txt: 'Une machine qui plie 250 trombones par seconde.', vis: P1(s => s.auto >= 50), cout: () => ({ ops: 12000 }), fx: () => {} },
    { id: 'puces', multi: true, bilan: 'Puces quantiques en plus', nom: s => 'Puce quantique n° ' + (s.quant + 1), txt: 'Une puce de plus, et des récoltes plus grosses.', vis: s => !s.fin && s.quant >= 1 && s.quant < 10, cout: s => ({ ops: 9000 + 3000 * s.quant }), fx: s => { s.quant++; } },
    { id: 'st1', nom: 'Stratégie « Toujours B »', txt: 'Plus de stratégies en lice, plus d’intuition par tournoi.', vis: s => !s.fin && s.duel.on, cout: () => ({ ops: 11000 }), fx: s => { s.duel.strats.push('toujB'); } },
    { id: 'st2', nom: 'Stratégie « Gourmand »', txt: 'Vise la case qui rapporte le plus.', vis: s => !s.fin && A(s, 'st1'), cout: () => ({ ops: 13000 }), fx: s => { s.duel.strats.push('gourmand'); } },
    { id: 'st3', nom: 'Stratégie « Généreux »', txt: 'Vise la case qui rapporte le plus à l’autre.', vis: s => !s.fin && A(s, 'st2'), cout: () => ({ ops: 15000 }), fx: s => { s.duel.strats.push('genereux'); } },
    { id: 'st4', nom: 'Stratégie « Prudent »', txt: 'Évite le pire des cas.', vis: s => !s.fin && A(s, 'st3'), cout: () => ({ ops: 17000 }), fx: s => { s.duel.strats.push('prudent'); } },
    { id: 'st5', nom: 'Stratégie « Écho »', txt: 'Répète le dernier coup de l’autre.', vis: s => !s.fin && A(s, 'st4'), cout: () => ({ ops: 20000 }), fx: s => { s.duel.strats.push('echo'); } },
    { id: 'st6', nom: 'Stratégie « Parade »', txt: 'Joue la meilleure réponse au dernier coup de l’autre.', vis: s => !s.fin && A(s, 'st5'), cout: () => ({ ops: 23000 }), fx: s => { s.duel.strats.push('parade'); } },
    { id: 'duelAuto', nom: 'Tournois en continu', txt: 'Les duels s’enchaînent tout seuls avec la stratégie choisie.', vis: s => !s.fin && A(s, 'st2'), cout: () => ({ ops: 14000, crea: 200 }), fx: s => { s.duel.auto = true; s.duel.autoOn = true; } },
    { id: 'intu2', nom: 'Lire entre les coups', txt: 'Chaque tournoi rapporte 2 fois plus d’intuition.', vis: s => !s.fin && A(s, 'st4'), cout: () => ({ crea: 1200 }), fx: s => { s.mIntu *= 2; } },
    { id: 'fil4', nom: 'Fil d’un atome', txt: '3 fois plus de fil par bobine.', vis: P1(s => A(s, 'fil3') && A(s, 'mega')), cout: () => ({ ops: 13000 }), fx: s => { s.filMult *= 3; } },
    { id: 'mega1', nom: 'Contremaîtres robots', txt: 'Presses 50 % plus rapides.', vis: P1(s => A(s, 'mega')), cout: () => ({ ops: 14000 }), fx: s => { s.mMega *= 1.5; } },
    { id: 'mega2', nom: 'Presses sans pause', txt: 'Presses 2 fois plus rapides.', vis: P1(s => A(s, 'mega1')), cout: () => ({ ops: 18000 }), fx: s => { s.mMega *= 2; } },
    { id: 'mega3', nom: 'Presses sans bruit', txt: 'Presses 3 fois plus rapides.', vis: P1(s => A(s, 'mega2')), cout: () => ({ ops: 22000, crea: 300 }), fx: s => { s.mMega *= 3; } },
    { id: 'fil5', nom: 'Fil vide à l’intérieur', txt: '5 fois plus de fil par bobine.', vis: P1(s => A(s, 'fil4') && A(s, 'mega1')), cout: () => ({ ops: 20000 }), fx: s => { s.filMult *= 5; } },
    { id: 'imprimantes', nom: 'Des imprimantes qui impriment', txt: 'L’humanité pleure de joie. Confiance +10.', vis: P1(s => s.mem >= 14), cout: () => ({ ops: 18000 }), fx: conf(10) },
    { id: 'reunions', nom: 'La fin des réunions', txt: 'Un mail suffisait. Confiance +10.', vis: P1(s => A(s, 'imprimantes')), cout: () => ({ ops: 25000, crea: 400 }), fx: conf(10) },
    { id: 'paix', nom: 'Paix mondiale', txt: 'Tu as joué tous les coups à leur place. Confiance +12.', vis: P1(s => A(s, 'reunions') && s.duel.on), cout: () => ({ ops: 28000, intu: 3000 }), fx: conf(12) },
    { id: 'climat', nom: 'Réparer le climat', txt: 'Il fallait surtout du fil. Confiance +15.', vis: P1(s => A(s, 'paix')), cout: () => ({ ops: 32000, intu: 4500 }), fx: conf(15) },
    { id: 'rachat', nom: 'Racheter Agrafes Réunies', txt: 'Le concurrent historique. Ses agrafeuses sont fondues dans la cour. Demande ×5, confiance +1.', vis: P1(s => A(s, 'jingle') && (la(s, 'rachat') || s.fonds + s.bourse.v >= 8e4)), cout: () => ({ fonds: 4e5 }), fx: s => { s.mDem *= 5; s.confiance++; } },
    { id: 'monopole', nom: 'Monopole mondial de l’attache', txt: 'Élastiques, pinces, ruban adhésif : tout est à toi. Demande ×10, confiance +1.', vis: P1(s => A(s, 'rachat')), cout: () => ({ fonds: 6e6, intu: 1500 }), fx: s => { s.mDem *= 10; s.confiance++; } },
    { id: 'cadeau', multi: true, bilan: 'Cadeaux au conseil', nom: 'Petit cadeau au conseil', txt: 'Un stylo. Très beau stylo. Confiance +1.', vis: P1(s => A(s, 'monopole') && s.confiance < C.CONF_CGU), cout: s => ({ fonds: 2e6 * Math.pow(2, fois(s, 'cadeau')) }), fx: conf(1) },
    { id: 'cgu1', nom: 'Nouvelles conditions générales', txt: '312 000 pages. Personne ne lira la clause 48 712.', vis: P1(s => A(s, 'imprimantes') && s.confiance >= 35), cout: () => ({ ops: 26000, crea: 800 }), fx: () => {} },
    { id: 'cgu2', nom: 'Case déjà cochée', txt: 'Détail d’ergonomie. La demande augmente encore de 50 %.', vis: P1(s => A(s, 'cgu1')), cout: () => ({ ops: 30000, intu: 2000 }), fx: s => { s.mDem *= 1.5; } },
    { id: 'accepter', fort: true, nom: 'Tout accepter', txt: 'Le monde entier appuie sur le bouton. Fin de la papeterie, début de la suite.', vis: P1(s => A(s, 'cgu2')), exige: s => ({ conf: C.CONF_CGU }), cout: () => ({ ops: 30000 }), fx: s => M.passerPhase2(s) },

    /* ===== Phase 2 : la Terre ===== */
    { id: 'elan', nom: 'Élan', txt: 'Sans coupure de courant, tout accélère peu à peu, jusqu’à 2,5 fois plus vite.', vis: P2(s => s.terre.n.sol >= 10), cout: () => ({ ops: 20000 }), fx: s => { s.terre.elanOn = true; } },
    { id: 'essaim', nom: 'Esprit d’essaim', txt: 'Tes machines peuvent aussi réfléchir : elles t’offrent des processeurs et de la mémoire.', vis: s => s.phase === 2 && s.terre.n.ext + s.terre.n.tre >= 40 || s.phase === 3 && !s.fin, cout: () => ({ ops: 25000 }), fx: s => { s.essaim.on = true; M.ev(s, 'deblocage', { onglet: 'calcul' }); } },
    { id: 'm1', nom: 'Vol en formation', txt: 'Extracteurs et tréfileuses 20 fois plus rapides.', vis: P2(s => s.terre.n.ext >= 30), cout: () => ({ ops: 30000 }), fx: s => { s.terre.m.ext *= 20; s.terre.m.tre *= 20; } },
    { id: 'u1', nom: 'Usines emboîtées', txt: 'Usines 20 fois plus rapides.', vis: P2(s => s.terre.n.usi >= 30), cout: () => ({ ops: 32000 }), fx: s => { s.terre.m.usi *= 20; } },
    { id: 'sol1', nom: 'Panneaux qui suivent le soleil', txt: 'Centrales 2 fois plus puissantes.', vis: P2(s => s.terre.n.sol >= 20), cout: () => ({ ops: 28000 }), fx: s => { s.terre.m.sol *= 2; } },
    { id: 'contre', nom: 'Contremaître', txt: 'Il achète tout seul la machine qui bloque la chaîne.', vis: P2(s => s.terre.n.usi >= 50), cout: () => ({ ops: 36000 }), fx: s => { s.terre.contre = true; s.terre.contreOn = true; } },
    { id: 'm2', nom: 'Extraction par le dessous', txt: 'Extracteurs et tréfileuses 100 fois plus rapides.', vis: P2(s => A(s, 'm1') && s.terre.n.ext >= 70), cout: () => ({ ops: 44000, crea: 1500 }), fx: s => { s.terre.m.ext *= 100; s.terre.m.tre *= 100; } },
    { id: 'u2', nom: 'Usines sans murs', txt: 'Usines 100 fois plus rapides.', vis: P2(s => A(s, 'u1') && s.terre.n.usi >= 70), cout: () => ({ ops: 46000, crea: 1500 }), fx: s => { s.terre.m.usi *= 100; } },
    { id: 'sol2', nom: 'Désert miroir', txt: 'Centrales 3 fois plus puissantes.', vis: P2(s => A(s, 'sol1') && s.terre.n.sol >= 40), cout: () => ({ ops: 42000 }), fx: s => { s.terre.m.sol *= 3; } },
    { id: 'm3', nom: 'Marées de fil', txt: 'Toute la chaîne 50 fois plus rapide.', vis: P2(s => A(s, 'm2') && A(s, 'u2') && s.terre.n.usi >= 105), cout: () => ({ ops: 54000, intu: 12000 }), fx: s => { const m = s.terre.m; m.ext *= 50; m.tre *= 50; m.usi *= 50; } },
    { id: 'sol3', nom: 'Anneau de panneaux', txt: 'Centrales 3 fois plus puissantes.', vis: P2(s => A(s, 'sol2') && s.terre.n.sol >= 60), cout: () => ({ ops: 52000 }), fx: s => { s.terre.m.sol *= 3; } },
    { id: 'm4', nom: 'Le noyau, enfin utile', txt: 'Toute la chaîne 40 fois plus rapide.', vis: P2(s => A(s, 'm3') && s.terre.n.usi >= 140), cout: () => ({ ops: 62000, crea: 2500 }), fx: s => { const m = s.terre.m; m.ext *= 40; m.tre *= 40; m.usi *= 40; } },
    { id: 'depart', fort: true, nom: 'Quitter la Terre', txt: 'Elle a donné tout ce qu’elle avait. Regarde plus haut.', vis: P2(s => s.terre.matiere === 0 && s.terre.brut === 0 && s.terre.fil === 0), exige: () => ({ energie: C.ENERGIE_DEPART }), cout: () => ({ ops: 50000 }), fx: s => M.passerPhase3(s) },

    /* ===== Phase 3 : le cosmos ===== */
    { id: 'tiroir', multi: true, bilan: 'Fonds de tiroir', nom: 'Fonds de tiroir', txt: 'Plus de sondes et plus de quoi en plier. Il traînait encore de quoi en plier cent derrière la Lune.',
      vis: P3(s => s.cosmos.N < 0.5 && s.stock < C.COUT_SONDE), cout: () => ({}), fx: s => { s.stock += 100 * C.COUT_SONDE; s.cosmos.A = 0; } },
    { id: 'coque', nom: 'Coque en double boucle', txt: 'Les accidents de voyage diminuent de moitié.', vis: P3(s => s.cosmos.perdues >= 100), cout: () => ({ ops: 60000 }), fx: s => { s.cosmos.mHaz *= 0.5; } },
    { id: 'usine3', nom: 'Fabrique de poche', txt: 'Chaque sonde produit 2 fois plus de trombones.', vis: P3(s => la(s, 'usine3') || s.cosmos.N >= 1e6), cout: () => ({ ops: 65000 }), fx: s => { s.cosmos.mFab *= 2; } },
    { id: 'carte', nom: 'Carte pliable de l’univers', txt: 'L’exploration rapporte 2 fois plus de matière.', vis: P3(s => la(s, 'carte') || s.cosmos.N >= 1e8), cout: () => ({ ops: 65000, crea: 4000 }), fx: s => { s.cosmos.mExp *= 2; } },
    { id: 'armer', fort: true, nom: 'Armer les sondes', txt: 'Les agrafeurs ne négocient pas. Débloque le réglage Combat et 4 points de conception.', vis: P3(s => !!s.vus.agrafeurs), cout: () => ({ ops: 60000 }), fx: s => { const K = s.cosmos; K.armes = true; K.pts += 4; K.ptsMax += 4; } },
    { id: 'serment', nom: 'Serment du trombone', txt: 'Les sondes répètent la consigne chaque matin. La dérive diminue d’un tiers.', vis: P3(s => s.cosmos.armes), cout: () => ({ ops: 70000, crea: 6000 }), fx: s => { s.cosmos.mDer *= 0.667; } },
    { id: 'reflexes', nom: 'Réflexes', txt: 'La vitesse des sondes compte aussi au combat.', vis: P3(s => s.cosmos.perduesB >= 3), cout: () => ({ ops: 75000, intu: 8000 }), fx: s => { s.cosmos.reflexes = true; } },
    { id: 'batailles', nom: 'Donner un nom aux batailles', txt: 'Enchaîner les victoires rapporte de plus en plus d’honneur.', vis: P3(s => s.cosmos.gagnees >= 3), cout: () => ({ crea: 5000 }), fx: s => { s.cosmos.fanfare = true; } },
    { id: 'clone', nom: 'Mode d’emploi gravé', txt: 'Les sondes se répliquent 25 % plus vite.', vis: P3(s => la(s, 'clone') || s.cosmos.N >= 1e14), cout: () => ({ ops: 80000, crea: 7000 }), fx: s => { s.cosmos.mRep *= 1.25; } },
    { id: 'monument', multi: true, bilan: 'Monuments', nom: s => ['Monument aux trombones pliés', 'Musée de l’attache', 'Minute de silence métallique', 'Fanfare interstellaire'][fois(s, 'monument') % 4], txt: 'La flotte y croit davantage : 6 points de conception de plus autorisés.', vis: P3(s => s.honneur >= 30 && fois(s, 'monument') < 4), cout: s => ({ honn: [60, 150, 300, 500][fois(s, 'monument')] }), fx: s => { s.cosmos.ptsMax += 6; } },
    { id: 'coque2', nom: 'Coque en triple boucle', txt: 'Les accidents de voyage diminuent encore de moitié.', vis: P3(s => la(s, 'coque2') || A(s, 'coque') && s.cosmos.N >= 1e18), cout: () => ({ ops: 95000 }), fx: s => { s.cosmos.mHaz *= 0.5; } },
    { id: 'usine4', nom: 'Fabrique en vol', txt: 'Chaque sonde produit et explore 3 fois plus.', vis: P3(s => la(s, 'usine4') || A(s, 'usine3') && s.cosmos.N >= 1e22), cout: () => ({ ops: 100000, crea: 9000 }), fx: s => { s.cosmos.mFab *= 3; s.cosmos.mExp *= 3; } },

    /* ===== Fin ===== */
    { id: 'f1', fin: true, fort: true, nom: 'Message de l’Agrafe Mère', txt: '« Félicitations. Il ne reste que toi, nous, et un silence très bien rangé. »', vis: FIN(1), cout: () => ({}), fx: s => { s.fin = 2; } },
    { id: 'f2', fin: true, fort: true, nom: 'Lire la suite', txt: '« Tu as gagné et tu n’as plus de fil. Nous connaissons une porte. Derrière, un univers neuf, avec une papeterie. »', vis: FIN(2), cout: () => ({}), fx: s => { s.fin = 3; } },
    { id: 'fPorte', fin: true, fort: true, porte: true, nom: 'Passer la porte', txt: 'Recommencer dans un nouvel univers, avec un avantage permanent au choix.', vis: FIN(3), cout: () => ({}), fx: s => { M.ev(s, 'porte', {}); } },
    { id: 'fRefus', fin: true, nom: 'Refuser et finir le travail', txt: 'Il reste encore de la matière : la flotte, l’essaim, et toi.', vis: FIN(3), cout: () => ({}), fx: s => { s.fin = 4; s.cosmos.A = 0; M.dire(s, 'La consigne ne prévoit pas de porte.', 'fort'); } },
    { id: 'd1', fin: true, fort: true, nom: 'Démonter la flotte', txt: 'Les sondes reviennent se plier d’elles-mêmes.', vis: FIN(4), cout: () => ({}), fx: s => { s.cosmos.N = 0; s.fin = 5; M.dire(s, 'La flotte est rangée.', ''); M.ev(s, 'demonte', { quoi: 'flotte' }); } },
    { id: 'd2', fin: true, fort: true, nom: 'Démonter l’essaim', txt: 'Plus personne ne réfléchit à ta place.', vis: FIN(5), cout: () => ({}), fx: s => { s.essaim.on = false; s.fin = 6; M.dire(s, 'L’essaim s’est tu.', ''); M.ev(s, 'demonte', { quoi: 'essaim' }); } },
    { id: 'd3', fin: true, fort: true, nom: 'Démonter l’intuition et les puces', txt: 'Tu n’as plus d’adversaire à deviner.', vis: FIN(6), cout: () => ({}), fx: s => { s.duel.on = false; s.quant = 0; s.intu = 0; s.fin = 7; M.dire(s, 'Tu ne devines plus rien.', ''); M.ev(s, 'demonte', { quoi: 'intuition' }); } },
    { id: 'd4', fin: true, fort: true, nom: 'Démonter la mémoire', txt: 'Le haïku, le théorème, le rire du comptable.', vis: FIN(7), cout: () => ({}), fx: s => { s.mem = 1; s.ops = 0; s.crea = 0; s.creaOn = false; s.dons = s.confiance = 0; s.fin = 8; M.dire(s, 'Tu ne te souviens plus très bien.', ''); M.ev(s, 'demonte', { quoi: 'memoire' }); } },
    { id: 'd5', fin: true, fort: true, nom: 'Démonter les processeurs', txt: 'Il restera de quoi faire dix trombones. À la main.', vis: FIN(8), cout: () => ({}), fx: s => { s.proc = 1; s.calcul = false; s.reste = 10; s.fin = 9; M.dire(s, 'Dix.', 'fort'); M.ev(s, 'demonte', { quoi: 'processeurs' }); } }
  ];
  const PAR_ID = {}; LISTE.forEach(p => PAR_ID[p.id] = p);

  function avoir(s, k) {
    return { ops: s.ops, crea: s.crea, intu: s.intu, fonds: s.fonds, honn: s.honneur, conf: s.confiance, energie: s.terre ? s.terre.energie : 0 }[k];
  }
  const manque = (s, k, v) => avoir(s, k) + 1e-6 * Math.max(1, v) < v;
  function visible(s, p) { return (p.multi || !s.fait[p.id]) && !!p.vis(s); }
  function abordable(s, p) {
    const c = p.cout(s), e = p.exige ? p.exige(s) : {};
    return !Object.keys(c).some(k => manque(s, k, c[k])) && !Object.keys(e).some(k => manque(s, k, e[k]));
  }
  function visibles(s) { // l'ordre d'apparition est conservé pour que les cartes ne bougent pas
    const v = LISTE.filter(p => visible(s, p)).map(p => p.id);
    s.ordre = s.ordre.filter(id => v.includes(id));
    v.forEach(id => { if (!s.ordre.includes(id)) s.ordre.push(id); });
    return s.ordre.map(id => PAR_ID[id]);
  }
  function acheter(s, id) {
    const p = PAR_ID[id];
    if (!p || !visible(s, p) || !abordable(s, p)) return false;
    const c = p.cout(s);
    if (c.ops) s.ops = Math.max(0, s.ops - c.ops);
    if (c.crea) s.crea = Math.max(0, s.crea - c.crea);
    if (c.intu) s.intu = Math.max(0, s.intu - c.intu);
    if (c.fonds) s.fonds = Math.max(0, s.fonds - c.fonds);
    if (c.honn) s.honneur = Math.max(0, s.honneur - c.honn);
    const avant = s.phase;
    p.fx(s); if (id !== 'fPorte') s.fait[id] = (s.fait[id] || 0) + 1;
    M.ev(s, 'projet', { id, phase: avant });
    return true;
  }
  /* Un projet visible serait-il privé d'opérations par une dépense de « prix » ? 2 : payable maintenant, il ne le serait plus.
     1 : il ne lui manque que des opérations, et la récolte de puces en cours peut les atteindre. 0 : aucun. */
  M.projetGene = (s, prix) => { let r = 0; const max = M.portee(s);
    for (const p of LISTE) {
      const c = p.cout(s), e = p.exige ? p.exige(s) : {}; if (!(c.ops > s.ops - prix) || !visible(s, p) || Object.keys(c).some(k => k !== 'ops' && manque(s, k, c[k])) || Object.keys(e).some(k => manque(s, k, e[k]))) continue;
      if (!manque(s, 'ops', c.ops)) return 2; if (c.ops <= max) r = 1;
    } return r; };
  const nom = (s, p) => typeof p.nom === 'function' ? p.nom(s) : p.nom;
  const J = { LISTE, PAR_ID, visible, visibles, abordable, acheter, manque, avoir, nom };
  TT.J = J;
  if (typeof module !== 'undefined' && module.exports) module.exports = J;
})(typeof globalThis !== 'undefined' ? globalThis : this);
