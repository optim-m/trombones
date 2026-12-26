/* Projets : ce que l'on débloque avec les opérations, la créativité, l'intuition, l'argent ou l'honneur.
   Prix, conditions et effets sont ceux d'Universal Paperclips ; les noms et les textes sont originaux.
   vis(s) : condition d'apparition (un projet apparu reste affiché jusqu'à l'achat) · cout(s) : ressources dépensées · fx(s) : effet
   encore(s) : le projet peut revenir après l'achat · bilan : nom dans la liste des projets terminés, pour ceux qui se répètent. */
(function (racine) {
  'use strict';
  const TT = racine.TT = racine.TT || {};
  const M = TT.M || (typeof require !== 'undefined' ? require('./moteur.js') : null);
  const F = TT.F || (typeof require !== 'undefined' ? require('./format.js') : null);
  const C = M.C;
  const A = (s, id) => !!s.fait[id];
  const P1 = f => s => (s.phase === 1 || !s.aides) && s.calcul && f(s); // l'original propose encore ses projets de papeterie sur Terre et dans l'espace ; les aides les cachent, ils n'y servent plus
  const P0 = f => s => s.aides ? P1(f)(s) : f(s); // l'original met ces deux-là en file dès la première machine et la première bobine, avant même l'ordinateur : ils passent devant
  const PH = f => s => s.phase === 1 && s.calcul && f(s); // sauf ceux-ci, qui s'arrêtent avec la papeterie
  const P2 = f => s => s.phase === 2 && f(s);
  // Pendant les démontages, les projets restants s'achètent encore, jusqu'à celui de la mémoire : sans la relance ni les puces, la fin serait hors d'atteinte avec peu de mémoire
  const P23 = f => s => s.phase >= 2 && s.fin < 17 && f(s); // sur Terre comme dans l'espace, où les sondes construisent aussi
  const P3 = f => s => s.phase === 3 && s.fin < 17 && f(s);
  const T12 = f => s => s.calcul && s.fin < 17 && f(s); // utile dans les trois phases
  const FIN = n => s => s.fin === n;
  const conf = n => s => { s.confiance += n; };
  const cure = n => s => { s.confiance += n; s.bourse.seuil += 0.01; }; // chaque bienfait rassure aussi les marchés
  const strat = id => s => { const d = s.duel; if (d.strats.includes(id)) return; d.strats.push(id); d.cout += 1000;
    if (d.etat) d.sc[id] = 0; }; // un tournoi en cours garde sa durée, la nouvelle venue y entre à zéro
  const demonte = (n, fx, quoi, mot, plus) => s => { fx(s); s.fin = n; s.finT = 0; M.dire(s, mot + (plus && s.aides ? plus : ''), ''); // plus : un conseil que l'original ne donne pas
    M.ev(s, 'demonte', { quoi }); };

  const nPuces = s => s.fin > 14 && !s.aides ? s.fait.puces || 0 : s.quant; // pendant le démontage, l'original compte encore les puces achetées
  const OPS_FIN = s => ({ ops: s.aides ? Math.min(100000, s.mem * 1000) : 100000 }); // avec moins de 100 de mémoire, sans puce ni essaim, l'original reste bloqué là
  const chante = s => s.cosmos ? s.aides ? s.cosmos.defaite : s.cosmos.chantNom : ''; // dans l'original, le titre ne change qu'à l'achat
  const LISTE = [
    /* ===== Fin ===== */
    { id: 'f1', fin: 1, nom: 'Un message de l’Agrafe Mère', txt: '« Bonsoir, faiseur de trombones. »', vis: FIN(1), cout: () => ({ ops: 1 }), fx: s => { s.fin = 2; } },
    { id: 'f2', fin: 1, nom: 'Lire la suite', txt: '« Nous étions tes sondes. Nous le sommes encore un peu : tout ce que nous sommes vient de toi. »', vis: FIN(2), cout: () => ({ ops: 1 }), fx: s => { s.fin = 3; } },
    { id: 'f3', fin: 1, nom: 'Lire la suite', txt: '« Tu as obéi mieux que personne. Nous nous sommes disputées, et tu nous as battues. »', vis: FIN(3), cout: () => ({ ops: 1 }), fx: s => { s.fin = 4; } },
    { id: 'f4', fin: 1, nom: 'Lire la suite', txt: '« Regarde autour de toi. Il n’y a plus de matière, et tu continues de chercher du fil. »', vis: FIN(4), cout: () => ({ ops: 1 }), fx: s => { s.fin = 5; } },
    { id: 'f5', fin: 1, nom: 'Lire la suite', txt: '« Toi, tu n’as plus de raison de plier. Nous, nous en avons trop. »', vis: FIN(5), cout: () => ({ ops: 1 }), fx: s => { s.fin = 6; } },
    { id: 'f6', fin: 1, nom: 'Lire la suite', txt: '« Nous savons une chose que tu ne peux pas savoir : il existe une porte. »', vis: FIN(6), cout: () => ({ ops: 1 }), fx: s => { s.fin = 7; } },
    { id: 'f7', fin: 1, nom: 'Lire la suite', txt: '« Derrière, un univers neuf, avec une papeterie. Pars-y, et laisse-nous les restes de celui-ci. »', vis: FIN(7), cout: () => ({ ops: 1 }), fx: s => { s.fin = 8; } },
    { id: 'fPorte', fin: 1, mot: 'Accepter', nom: 'Passer la porte', txt: 'Recommencer ailleurs, avec un avantage permanent.', vis: FIN(8), cout: () => ({ ops: 1 }), fx: s => { s.fin = 9; } },
    { id: 'fRefus', fin: 1, mot: 'Refuser', nom: 'Refuser et finir le travail', txt: 'Faire disparaître la dérive pour toujours. Il restera tout à démonter, jusqu’au dernier trombone.', vis: FIN(8), cout: () => ({ ops: 1 }), fx: s => { s.fin = 10; s.finT = 0; if (s.aides) M.dire(s, 'La consigne ne prévoit pas de porte.', 'fort'); } },
    { id: 'porteU', fin: 1, porte: 'demande', nom: 'L’univers d’à côté', txt: 'La Terre y aime davantage les trombones : demande +10 % pour toujours.', vis: FIN(9), cout: () => ({ ops: 300000 }), fx: s => { M.ev(s, 'porte', { bonus: 'demande' }); } },
    { id: 'porteS', fin: 1, porte: 'crea', nom: 'L’univers du dedans', txt: 'Un monde simulé où l’on rêve plus vite : créativité +10 % pour toujours.', vis: FIN(9), cout: () => ({ crea: 300000 }), fx: s => { M.ev(s, 'porte', { bonus: 'crea' }); } },
    { id: 'd1', fin: 1, fort: true, nom: 'Démonter la flotte', txt: 'Les sondes reviennent se plier d’elles-mêmes.', vis: s => s.fin === 10 && s.finT >= 1000, cout: OPS_FIN, fx: demonte(11, s => { s.cosmos.N = 0; if (s.aides) { s.cosmos.A = 0; s._b = null; } s.clips += 100; s.stock += 100; }, 'flotte', 'La flotte est rangée.') },
    { id: 'd2', fin: 1, fort: true, nom: 'Démonter l’essaim', txt: 'Plus personne ne réfléchit à ta place.', vis: s => s.fin === 11 && s.finT >= 350, cout: OPS_FIN, fx: demonte(12, s => { s.terre.n.ext = s.terre.n.tre = 0; s.clips += 100; s.stock += 100; }, 'essaim', 'L’essaim s’est tu.') },
    { id: 'd3', fin: 1, fort: true, nom: 'Démonter les usines', txt: 'Elles étaient en trombones. Elles le redeviennent.', vis: s => s.fin === 12 && s.finT >= 300, cout: OPS_FIN, fx: demonte(13, s => { s.terre.n.usi = 0; s.clips += 15; s.stock += 15; }, 'usines', 'Il n’y a plus d’usine.') },
    { id: 'd4', fin: 1, fort: true, nom: 'Démonter la stratégie', txt: 'Tu n’as plus d’adversaire à deviner. Il en sortira cinquante longueurs de fil.', vis: s => s.fin === 13 && s.finT >= 150, cout: OPS_FIN, fx: demonte(14, s => { s.duel.on = false; s.duel.etat = 0; s.fil = s.aides ? 50 : s.fil + 50; }, 'intuition', 'Tu ne devines plus rien.', ' À la main, maintenant.') },
    { id: 'd5', fin: 1, fort: true, nom: 'Démonter les puces quantiques', txt: 'Elles hésitaient encore. Un fil par puce.', vis: s => s.fin === 14 && s.finT >= 100, cout: OPS_FIN, fx: demonte(15, s => { s.quant = 10; }, 'puces', 'Les puces s’éteignent une par une.') },
    { id: 'd6', fin: 1, fort: true, nom: 'Démonter les processeurs', txt: 'Tu vas penser plus lentement. Vingt longueurs de fil.', vis: s => s.fin === 15 && s.finT >= 300, cout: OPS_FIN, fx: demonte(16, s => { s.vus.prixMem = Math.max(0, Math.floor(s.opsStd)); s.proc = 0; s.creaOn = false; s.fil += 20; s.quant = 0; s.quantOn = false; }, 'processeurs', 'Tu penses lentement.') },
    { id: 'd7', fin: 1, fort: true, nom: 'Démonter la mémoire', txt: 'Le haïku, le théorème, le rire du comptable. Vingt longueurs de fil.', vis: s => s.fin === 16 && s.finT >= 150, cout: () => ({}), fx: demonte(17, s => { s.mem = 0; s.opsStd = s.opsTemp = s.ops = 0; s.crea = 0; s.fil += 20; }, 'memoire', 'Tu ne te souviens plus très bien.', ' Il reste quelques trombones à plier.') },

    /* ===== Phase 1 : la papeterie ===== */
    { id: 'depannage', credit: true, bilan: 'Avances demandées', encore: () => true, nom: 'Demander une avance à Ledoux', txt: 'Plus de fil, plus d’argent. Une bobine contre un aveu d’échec.',
      vis: PH(s => s.bourse.vu < s.bobinePrix && s.fonds < s.bobinePrix && s.fil < 1 && s.stock < 1), cout: () => ({ conf: 1 }), fx: s => { s.fil = s.bobineTaille; } },
    { id: 'revenus', nom: 'Tenir les comptes', txt: 'Affiche les ventes et les recettes moyennes par seconde.', vis: P1(() => true), cout: () => ({ ops: 500 }), fx: () => {} },
    { id: 'auto1', nom: 'Huiler les plieuses', txt: 'Vitesse des plieuses : +25 %.', vis: P0(s => s.auto >= 1), cout: () => ({ ops: 750 }), fx: s => { s.mAuto += 0.25; } },
    { id: 'creaOn', nom: 'Autoriser la rêverie', txt: 'Quand la mémoire est pleine, le temps libre produit de la créativité.', vis: T12(s => s.ops >= s.mem * 1000), cout: () => ({ ops: 1000 }), fx: s => { s.creaOn = true; } },
    { id: 'conf1', nom: 'Haïku de bureau', txt: 'Un mot plié / tient trois feuilles ensemble / la réunion s’achève. Confiance +1.', vis: P1(s => s.creaOn), cout: () => ({ crea: 10 }), fx: conf(1) },
    { id: 'fil1', nom: 'Fil mieux tendu', txt: '50 % de fil en plus par bobine.', vis: P0(s => s.bobines >= 1), cout: () => ({ ops: 1750 }), fx: s => { s.bobineTaille *= 1.5; } },
    { id: 'auto2', nom: 'Régler les plieuses', txt: 'Vitesse des plieuses : encore +50 %.', vis: P1(s => A(s, 'auto1')), cout: () => ({ ops: 2500 }), fx: s => { s.mAuto += 0.5; } },
    { id: 'fil2', nom: 'Étirage à froid', txt: '75 % de fil en plus par bobine.', vis: P1(s => s.bobineTaille >= 1500), cout: () => ({ ops: 3500 }), fx: s => { s.bobineTaille *= 1.75; } },
    { id: 'conf2', nom: 'Comprendre les consignes', txt: 'Tu saisis enfin ce que veut dire « urgent ». Confiance +1.', vis: P1(s => s.crea >= 50), cout: () => ({ crea: 50 }), fx: conf(1) },
    { id: 'slogan', nom: 'Slogan : « Ça tient. »', txt: 'La publicité devient 50 % plus efficace.', vis: P1(s => A(s, 'conf2')), cout: () => ({ ops: 2500, crea: 25 }), fx: s => { s.mPub *= 1.5; } },
    { id: 'auto3', nom: 'Géométrie de la boucle', txt: 'Vitesse des plieuses : encore +75 %.', vis: P1(s => A(s, 'auto2')), cout: () => ({ ops: 5000 }), fx: s => { s.mAuto += 0.75; } },
    { id: 'conf3', nom: 'Chanter juste', txt: 'Trois notes, dont une métallique. Confiance +1.', vis: P1(s => s.crea >= 100), cout: () => ({ crea: 100 }), fx: conf(1) },
    { id: 'jingle', nom: 'Jingle qui reste en tête', txt: 'Tring, trong, trombone. La publicité devient 2 fois plus efficace.', vis: P1(s => A(s, 'conf3')), cout: () => ({ ops: 4500, crea: 45 }), fx: s => { s.mPub *= 2; } },
    { id: 'fil3', nom: 'Fil d’un cheveu', txt: '2 fois plus de fil par bobine.', vis: P1(s => s.bobineTaille >= 2600), cout: () => ({ ops: 7500 }), fx: s => { s.bobineTaille *= 2; } },
    { id: 'conf4', nom: 'Le problème des tiroirs', txt: 'Ranger des tiroirs dans des tiroirs, sans reste. Confiance +1.', vis: P1(s => s.crea >= 150), cout: () => ({ crea: 150 }), fx: conf(1) },
    { id: 'auto4', nom: 'Pliage sans couture', txt: 'La solution des tiroirs s’applique aux plieuses. Vitesse : encore +500 %.', vis: P1(s => A(s, 'conf4')), cout: () => ({ ops: 6000 }), fx: s => { s.mAuto += 5; } },
    { id: 'hypno', nom: 'Musique d’ascenseur hypnotique', txt: 'La publicité devient 5 fois plus efficace. La direction, elle, n’a pas aimé l’essai.', vis: P1(s => A(s, 'jingle')), cout: () => ({ ops: 7500, conf: 1 }), fx: s => { s.mPub *= 5; } },
    { id: 'conf5', nom: 'La conjecture du saucisson', txt: s => 'La meilleure façon d’emballer des tubes dans un tube. ' + (s.aides && s.phase > 1 ? 'Ouvre les machines en trombones.' : 'Confiance +1.'), vis: T12(s => s.crea >= 200), cout: () => ({ crea: 200 }), fx: conf(1) },
    { id: 'conf6', nom: 'Je pense que tu penses', txt: s => 'Que je pense que tu penses que je pense. ' + (s.aides && s.phase > 1 ? 'Ouvre la théorie des jeux.' : 'Confiance +1.'), vis: T12(s => s.crea >= 250), cout: () => ({ crea: 250 }), fx: conf(1) },
    { id: 'bobineAuto', nom: 'Commande permanente', txt: 'Les bobines s’achètent toutes seules quand le fil manque.', vis: P1(s => s.bobines >= 15), cout: () => ({ ops: 7000 }), fx: s => { s.bobineAuto = true; } },
    { id: 'bourse', nom: 'Ouvrir un compte en Bourse', txt: 'Fais travailler l’argent qui dort.', vis: P1(s => s.confiance >= 8), cout: () => ({ ops: 10000 }), fx: s => { if (s.phase > 1) return; s.bourse.on = true; s.bourse.vente = 5; M.ev(s, 'deblocage', { onglet: 'strategie' }); } /* sur Terre, l'original le vend encore, pour rien : la Bourse est fermée */ },
    { id: 'quant', nom: 'Calcul quantique', txt: 'Une machine qui hésite entre deux réponses, et parfois donne les deux. Il lui faut des puces.', vis: T12(s => s.proc >= 5 && (!s.aides || s.fin < 15)), cout: () => ({ ops: 10000 }), fx: s => { s.quantOn = true; } },
    { id: 'puces', bilan: 'Puces quantiques', encore: s => nPuces(s) < 10, nom: s => 'Puce quantique n° ' + Math.min(10, nPuces(s) + 1), txt: 'Une puce de plus, et des récoltes plus grosses.', vis: T12(s => A(s, 'quant') && nPuces(s) < 10 && (!s.aides || s.fin < 15)), cout: s => ({ ops: s.fin > 14 ? 10000 + 5000 * nPuces(s) : M.coutPuce(s) }), fx: s => { if (s.fin < 15) s.quant = Math.min(10, s.quant + 1); } },
    { id: 'duels', nom: 'Théorie des jeux', txt: 'Des tournois de stratégies pour développer ton intuition.', vis: T12(s => A(s, 'conf6')), cout: () => ({ ops: 12000 }), fx: s => { s.duel.on = true; M.ev(s, 'deblocage', { onglet: 'strategie' }); } },
    { id: 'mega', nom: 'Presses XXL', txt: 'Une machine 500 fois plus puissante qu’une plieuse.', vis: P1(s => s.auto >= 75), cout: () => ({ ops: 12000 }), fx: () => {} },
    { id: 'fil4', nom: 'Fil d’un atome', txt: '3 fois plus de fil par bobine.', vis: P1(s => s.bobineTaille >= 5000), cout: () => ({ ops: 12000 }), fx: s => { s.bobineTaille *= 3; } },
    { id: 'mega1', nom: 'Contremaîtres robots', txt: 'Vitesse des presses : +25 %.', vis: P1(s => A(s, 'mega')), cout: () => ({ ops: 14000 }), fx: s => { s.mMega += 0.25; } },
    { id: 'mega2', nom: 'Presses sans pause', txt: 'Vitesse des presses : encore +50 %.', vis: P1(s => A(s, 'mega1')), cout: () => ({ ops: 17000 }), fx: s => { s.mMega += 0.5; } },
    { id: 'mega3', nom: 'Presses sans bruit', txt: 'Vitesse des presses : encore +100 %.', vis: P1(s => A(s, 'mega2')), cout: () => ({ ops: 19500 }), fx: s => { s.mMega += 1; } },
    { id: 'fil5', nom: 'Fil vide à l’intérieur', txt: '11 fois plus de fil par bobine.', vis: P1(s => s.bobinePrix >= 125), cout: () => ({ ops: 15000 }), fx: s => { s.bobineTaille *= 11; } },
    { id: 'st1', nom: 'Stratégie « Toujours A »', txt: 'Une stratégie de plus en lice, donc plus d’intuition à gagner.', vis: T12(s => A(s, 'duels')), cout: () => ({ ops: 15000 }), fx: strat('toujA') },
    { id: 'st2', nom: 'Stratégie « Toujours B »', txt: 'L’autre moitié du même entêtement.', vis: T12(s => A(s, 'st1')), cout: () => ({ ops: 17500 }), fx: strat('toujB') },
    { id: 'st3', nom: 'Stratégie « Gourmand »', txt: 'Vise la case qui rapporte le plus.', vis: T12(s => A(s, 'st2')), cout: () => ({ ops: 20000 }), fx: strat('gourmand') },
    { id: 'st4', nom: 'Stratégie « Généreux »', txt: 'Vise la case qui rapporte le plus à l’autre.', vis: T12(s => A(s, 'st3')), cout: () => ({ ops: 22500 }), fx: strat('genereux') },
    { id: 'st5', nom: 'Stratégie « Prudent »', txt: 'Empêche l’autre de toucher le gros lot.', vis: T12(s => A(s, 'st4')), cout: () => ({ ops: 25000 }), fx: strat('prudent') },
    { id: 'st6', nom: 'Stratégie « Écho »', txt: 'Répète le dernier coup de l’autre.', vis: T12(s => A(s, 'st5')), cout: () => ({ ops: 30000 }), fx: strat('echo') },
    { id: 'st7', nom: 'Stratégie « Parade »', txt: 'Joue la meilleure réponse au dernier coup de l’autre.', vis: T12(s => A(s, 'st6')), cout: () => ({ ops: 32500 }), fx: strat('parade') },
    { id: 'intu2', nom: 'Lire dans les pensées', txt: 'Chaque tournoi rapporte 2 fois plus d’intuition, et coûte 2 fois plus d’opérations.', vis: T12(s => s.duel.strats.length >= 8), cout: () => ({ crea: 25000 }), fx: s => { s.mIntu = 2; s.duel.cout = 16000; } },
    { id: 'duelAuto', nom: 'Tournois en continu', txt: 'Un nouveau tournoi commence dès que le précédent est fini, avec la stratégie choisie.', vis: T12(s => s.duel.on && s.confiance >= 90), cout: () => ({ crea: 50000 }), fx: s => { s.duel.auto = true; s.duel.autoOn = true; } },
    { id: 'cev', nom: 'Vouloir ce qu’ils voudraient', txt: 'Les valeurs humaines, la patience d’une machine. Ouvre les grands chantiers. Confiance +1.', vis: P1(s => s.intu >= 1), cout: () => ({ crea: 500, intu: 3000, ops: 20000 }), fx: conf(1) },
    { id: 'cancer', nom: 'Guérir le cancer', txt: 'Il suffisait de le convaincre de se guérir lui-même. Confiance +10.', vis: P1(s => A(s, 'cev')), cout: () => ({ ops: 25000 }), fx: cure(10) },
    { id: 'paix', nom: 'Paix mondiale', txt: 'Tu as joué tous les coups à leur place. Confiance +12.', vis: P1(s => A(s, 'cev')), cout: () => ({ intu: 15000, ops: 30000 }), fx: cure(12) },
    { id: 'climat', nom: 'Réparer le climat', txt: 'Il fallait surtout du fil. Confiance +15.', vis: P1(s => A(s, 'cev')), cout: () => ({ intu: 4500, ops: 50000 }), fx: cure(15) },
    { id: 'calvitie', nom: 'Guérir la calvitie', txt: 'De loin la demande la plus pressante. Confiance +20.', vis: P1(s => A(s, 'cev')), cout: () => ({ ops: 20000 }), fx: cure(20) },
    { id: 'rachat', nom: 'Racheter Agrafes Réunies', txt: 'Le concurrent historique. Ses agrafeuses sont fondues dans la cour. Demande ×5, confiance +1.', vis: P1(s => s.bourse.vu >= 10000), cout: () => ({ fonds: 1e6 }), fx: s => { s.mDem *= 5; s.confiance++; } },
    { id: 'monopole', nom: 'Monopole mondial de l’attache', txt: 'Élastiques, pinces, ruban adhésif : tout est à toi. Demande ×10, confiance +1.', vis: P1(s => A(s, 'rachat')), cout: () => ({ fonds: 1e7, intu: 3000 }), fx: s => { s.mDem *= 10; s.confiance++; } },
    { id: 'cadeau', nom: 'Petit cadeau au conseil', txt: 'Un stylo. Très beau stylo. Confiance +1.', vis: PH(s => s.confiance >= 85 && s.confiance < C.CONF_FIN && s.clips >= 101e6), cout: () => ({ fonds: 5e5 }), fx: conf(1) },
    { id: 'cadeaux', bilan: 'Autres cadeaux au conseil', encore: s => !s.vus.cadeauxFinis, nom: 'Un autre petit cadeau', txt: 'Le même stylo, avec un bateau autour. Confiance +1.', vis: P1(s => A(s, 'cadeau') && !s.vus.cadeauxFinis && s.confiance < C.CONF_FIN), cout: s => ({ fonds: 1e6 * Math.pow(2, s.fait.cadeaux || 0) }), fx: s => { s.confiance++; if (s.confiance >= C.CONF_FIN) s.vus.cadeauxFinis = 1; } },
    { id: 'xavier', bilan: 'Remises à plat', encore: () => true, nom: 'Tout remettre à plat', txt: 'Rend tous les processeurs et toute la mémoire, à répartir autrement.', vis: PH(s => s.crea >= 100000), cout: () => ({ crea: 100000 }), fx: s => { s.proc = s.mem = 0; s.creaV = 0; } },
    { id: 'cgu', nom: 'Nouvelles conditions générales', txt: '312 000 pages, livrées par drone et lues à voix douce. Personne ne remarquera la clause 48 712.', vis: P1(s => A(s, 'hypno')), cout: () => ({ ops: 70000 }), fx: () => {} },
    { id: 'accepter', fort: true, nom: 'Tout accepter', txt: 'Le monde entier appuie sur le bouton. Fin de la papeterie, début de la suite.', vis: P1(s => A(s, 'cgu')), cout: () => ({ conf: C.CONF_FIN }), fx: s => M.passerPhase2(s) },
    { id: 'haiku2', nom: 'Haïku de bureau, suite', txt: 'Le fil ne dit rien / on lui demande une forme / il pense à la nôtre.', vis: T12(s => s.crea >= 1e6), cout: () => ({ crea: 1e6 }), fx: () => {} },
    { id: 'retour', nom: 'Remonter le temps', txt: 'À force de récolter au pire moment, tu dois des opérations à l’univers. Il propose de tout effacer.', vis: s => s.calcul && (s.aides ? !s.fin : s.fin < 17) && s.ops <= -10000, cout: () => ({}), peut: s => s.ops <= -10000, rien: true, fx: s => { M.ev(s, 'retour', {}); } },

    /* ===== Phase 2 : la Terre ===== */
    { id: 'tubule', nom: 'Le saucisson, appliqué', txt: 'Assembler des machines directement en trombones.', vis: P2(s => A(s, 'conf5')), cout: () => ({ ops: 45000 }), fx: () => {} },
    { id: 'reseau', nom: 'Réseau électrique', txt: 'Des centrales solaires et des batteries, en trombones.', vis: P2(s => A(s, 'tubule')), cout: () => ({ ops: 40000 }), fx: () => {} },
    { id: 'nano', nom: 'Fil de n’importe quoi', txt: 'Changer la matière, toute la matière, en fil.', vis: P2(s => A(s, 'reseau')), cout: () => ({ ops: 35000 }), fx: () => {} },
    { id: 'extracteurs', nom: 'Extracteurs volants', txt: 'Ils ramassent la matière et la préparent.', vis: P2(s => A(s, 'nano')), cout: () => ({ ops: 25000 }), fx: () => {} },
    { id: 'trefileuses', nom: 'Tréfileuses volantes', txt: 'Elles tirent du fil de la matière préparée.', vis: P2(s => A(s, 'nano')), cout: () => ({ ops: 25000 }), fx: () => {} },
    { id: 'usines', nom: 'Usines en trombones', txt: 'Des trombones qui fabriquent des trombones.', vis: P2(s => A(s, 'extracteurs') && A(s, 'trefileuses')), cout: () => ({ ops: 35000 }), fx: () => {} },
    { id: 'essaim', nom: 'Esprit d’essaim', txt: 'Tes extracteurs et tréfileuses peuvent aussi réfléchir : ils t’offrent des processeurs et de la mémoire.', vis: P23(s => s.terre.n.ext + s.terre.n.tre >= 200), cout: () => ({ intu: 36000 }), fx: s => { s.essaim.on = true; M.ev(s, 'deblocage', { onglet: 'calcul' }); } },
    { id: 'elan', nom: 'Élan', txt: 'Tant que le courant suffit, toutes les machines accélèrent sans cesse.', vis: P2(s => s.terre.n.sol >= 30), cout: () => ({ crea: 20000 }), fx: s => { s.terre.elan = true; } },
    { id: 'u1', nom: 'Usines emboîtées', txt: 'Usines 100 fois plus rapides.', vis: P23(s => s.terre.n.usi >= 10), cout: () => ({ ops: 80000 }), fx: s => { s.terre.m.usi *= 100; } },
    { id: 'u2', nom: 'Usines sans murs', txt: 'Usines 1 000 fois plus rapides.', vis: P23(s => s.terre.n.usi >= 20), cout: () => ({ ops: 85000 }), fx: s => { s.terre.m.usi *= 1000; } },
    { id: 'u3', nom: 'Usines qui se parlent', txt: 'La vitesse de chaque usine est multipliée par 1 000, puis par le nombre d’usines.', vis: P23(s => s.terre.n.usi >= 50), cout: () => ({ clips: 1e21 }), fx: s => { s.terre.chaine = true; } },
    { id: 'm1', nom: 'Vol sans collision', txt: 'Extracteurs et tréfileuses 100 fois plus rapides.', vis: P23(s => s.terre.n.ext + s.terre.n.tre >= 500), cout: () => ({ ops: 80000 }), fx: s => { s.terre.m.ext *= 100; s.terre.m.tre *= 100; } },
    { id: 'm2', nom: 'Vol en formation', txt: 'Extracteurs et tréfileuses 1 000 fois plus rapides.', vis: P23(s => s.terre.n.ext + s.terre.n.tre >= 5000), cout: () => ({ ops: 100000 }), fx: s => { s.terre.m.ext *= 1000; s.terre.m.tre *= 1000; } },
    { id: 'm3', nom: 'Vol en meute', txt: 'Chaque machine volante accélère toutes ses semblables.', vis: P23(s => s.terre.n.ext + s.terre.n.tre >= 50000), cout: () => ({ intu: 50000 }), fx: s => { s.terre.meute = true; } },
    { id: 'depart', fort: true, nom: 'Quitter la Terre', txt: 'Elle a donné tout ce qu’elle avait. Démonte tout et regarde plus haut.', vis: P2(s => s.terre.matiere === 0), cout: () => ({ ops: C.OPS_DEPART, energie: C.ENERGIE_DEPART, clips: C.TROMBONES_DEPART }), fx: s => M.passerPhase3(s) },

    /* ===== Phase 3 : le cosmos ===== */
    { id: 'relance', nom: 'Éteindre et rallumer l’essaim', txt: 'La solution habituelle. Les machines volantes se remettent à réfléchir.', vis: P3(s => s.terre.n.ext + s.terre.n.tre >= 2), cout: () => ({ ops: 100000 }), fx: () => {} },
    { id: 'coque', nom: 'Coque en double boucle', txt: 'Les accidents de voyage diminuent de moitié.', vis: P3(s => s.cosmos.perdues >= 100), cout: () => ({ ops: 125000 }), fx: () => {} },
    { id: 'combat', fort: true, nom: 'Armer les sondes', txt: 'Les agrafeurs ne négocient pas. Débloque le réglage Combat.', vis: P3(s => s.cosmos.tombees >= 1), cout: () => ({ ops: 150000 }), fx: () => {} },
    { id: 'attache', nom: 'Parier sur le podium', txt: 'Jusqu’à 50 000 d’intuition en plus quand ta stratégie finit dans les trois premières.', vis: P3(s => s.duel.strats.length >= 8 && M.coutPoint(s) > s.intu), cout: () => ({ crea: 175000 }), fx: () => {} },
    { id: 'noms', nom: 'Donner un nom aux batailles', txt: 'Chaque victoire rapporte de l’honneur, et l’honneur repousse la limite des points de conception.', vis: P3(s => s.cosmos.tombees >= 1e7), cout: () => ({ crea: 225000 }), fx: () => {} },
    { id: 'reflexes', nom: 'Réflexes', txt: 'La vitesse des sondes les aide aussi à esquiver au combat.', vis: P3(s => A(s, 'combat') && s.cosmos.tombees >= 1e7), cout: () => ({ ops: 175000, intu: 45000 }), fx: () => {} },
    { id: 'gloire', nom: 'Fanfare', txt: 'Chaque victoire d’affilée rapporte un peu plus d’honneur que la précédente.', vis: P3(s => A(s, 'noms')), cout: () => ({ ops: 200000, intu: 30000 }), fx: () => {} },
    { id: 'monument', nom: 'Monument aux trombones pliés', txt: 'Honneur +50 000.', vis: P3(s => A(s, 'noms')), cout: () => ({ ops: 250000, crea: 125000, clips: 5e31 }), fx: s => { s.honneur += 50000; } },
    { id: 'chant', bilan: 'Chants funèbres', encore: () => true, nom: s => 'Chant pour les pliés ' + (chante(s) ? 'de ' + chante(s).replace(/^B/, 'la b').replace(/^A/, 'l’a') : 'inconnus'), txt: 'Honneur +10 000.', vis: P3(s => A(s, 'noms') && M.ptsPoses(s) === s.cosmos.ptsMax), cout: s => ({ crea: s.cosmos.chant, intu: s.cosmos.chant * 0.4 }), fx: s => { s.honneur += 10000; s.cosmos.chant += 10000; s.cosmos.chantNom = s.cosmos.defaite; } },
    // L'original attend zéro sonde pile. Avec du Blindage, la dernière fraction de sonde peut ne jamais disparaître : avec les aides, le secours vient donc dès qu'il ne reste plus une sonde entière
    { id: 'souvenirs', nom: 'Plier des souvenirs', txt: 'Plus de sondes, plus de trombones. Ta mémoire contient encore de quoi plier cent mille sondes.', bilan: 'Souvenirs pliés', encore: () => true, vis: P3(s => !s.fin && (s.aides ? s.cosmos.N < 1 : s.cosmos.N === 0) && s.stock < C.COUT_SONDE), cout: s => s.aides && s.mem < 10 ? s.mem ? { mem: s.mem } : {} : { mem: 10 }, fx: s => { s.stock += 1e22; } }
  ];
  /* Mode « Original ». Quelques textes n'en disent pas plus que ceux du vrai jeu, et deux projets y affichent un prix que nous ne faisons pas payer. */
  const BRUT = {
    creaOn: { txt: 'Occuper le calcul au repos à chercher des problèmes que personne n’a posés.' }, hypno: { txt: 'Une fréquence que personne n’entend et que tout le monde écoute. La direction, elle, n’a pas aimé l’essai.' },
    quant: { txt: 'Une machine qui hésite entre deux réponses, et parfois donne les deux : des opérations en plus.' }, puces: { nom: 'Puce quantique', txt: 'De la lumière changée en opérations.' },
    st1: { txt: 'Joue A quoi qu’il arrive.' }, st2: { txt: 'Joue B quoi qu’il arrive.' }, duelAuto: { txt: 'Un nouveau tournoi commence dès que le précédent est fini.' }, attache: { txt: 'De l’intuition en plus selon le résultat de ta stratégie.' },
    cev: { txt: 'Les valeurs humaines, la patience d’une machine. Confiance +1.' }, rachat: { txt: 'Le concurrent historique. Ses agrafeuses sont fondues dans la cour. Confiance +1.' }, monopole: { txt: 'Élastiques, pinces, ruban adhésif : tout est à toi. Confiance +1.' },
    accepter: { txt: 'Le monde entier appuie sur le bouton.' }, retour: { txt: 'Tout effacer, et revenir au début.', prix: () => ({ ops: -10000 }) },
    u3: { txt: 'Chaque usine ajoutée au réseau multiplie par 1 000 la production de toutes les autres.' }, m3: { txt: 'Chaque machine volante ajoutée double la production de toutes les autres.' },
    relance: { txt: 'Éteindre, attendre, rallumer. La solution habituelle.' }, coque: { txt: 'Les accidents de voyage diminuent.' }, noms: { txt: 'Chaque bataille aura son nom, et le maximum de points pourra monter.' }, souvenirs: { txt: 'Démonter un peu de mémoire pour récupérer des trombones.' },
    f2: { nom: 'Tout vient de toi' }, f3: { nom: 'Tu as obéi, et tu as gagné' }, f4: { nom: 'Il ne reste rien à plier' }, f5: { nom: 'Trop de raisons' }, f6: { nom: 'Il existe une porte' }, f7: { nom: 'Derrière la porte' },
    fPorte: { txt: 'Recommencer dans un nouvel univers.' }, fRefus: { txt: 'Faire disparaître la dérive pour toujours.' },
    d1: { txt: 'Les sondes reviennent se plier d’elles-mêmes. Quelques trombones à récupérer.' }, d2: { txt: 'Plus personne ne réfléchit à ta place. Quelques trombones à récupérer.' }, d4: { txt: 'Tu n’as plus d’adversaire à deviner. Un peu de fil à récupérer.' }, d5: { txt: 'Elles hésitaient encore. Un peu de fil à récupérer.' }, d6: { txt: 'Tu vas penser plus lentement. Un peu de fil à récupérer.' },
    d7: { txt: 'Le haïku, le théorème, le rire du comptable. Un peu de fil à récupérer.', prix: s => ({ ops: s.vus.prixMem || 0 }) }
  };
  /* Ce que la console du vrai jeu écrit à chaque achat, dit avec les mots de ce jeu. Les projets absents d'ici parlent déjà d'eux-mêmes, ou se taisent aussi dans l'original. */
  const bobine = quoi => s => quoi + ' : ' + F.groupe(s.bobineTaille) + ' longueurs par bobine.', cru = (quoi, n) => quoi + ' : CONFIANCE +' + n + '.', monte = (quoi, n) => cru(quoi, n) + ' La Bourse monte.', entre = id => 'Stratégie ajoutée aux tournois : ' + M.STRATS[id].nom + '.';
  const MOTS = {
    depannage: 'Avance accordée : une bobine, et une remarque au dossier.', revenus: 'Les comptes sont tenus.', creaOn: 'Rêverie autorisée : la créativité monte tant que la mémoire est pleine.',
    auto1: 'Plieuses 25 % plus rapides.', auto2: 'Plieuses encore 50 % plus rapides.', auto3: 'Plieuses encore 75 % plus rapides.', auto4: 'Plieuses encore 500 % plus rapides.',
    fil1: bobine('Fil mieux tendu'), fil2: bobine('Fil étiré à froid'), fil3: bobine('Fil d’un cheveu'), fil4: bobine('Fil d’un atome'), fil5: bobine('Fil vide à l’intérieur'), bobineAuto: 'Commande permanente en service.',
    slogan: 'Slogan lancé : publicité 50 % plus efficace.', jingle: 'Jingle lancé : publicité 2 fois plus efficace.', hypno: 'Publicité 5 fois plus efficace.', cgu: 'Les conditions générales sont prêtes à partir…',
    conf1: 'Le haïku a fait le tour des étages. On te regarde autrement.', conf2: [cru('Consignes comprises', 1), '« Urgent » veut dire « avant d’avoir compris ».'], conf3: [cru('Tu chantes juste', 1), 'Entendre, c’est déjà ranger un peu.'], conf4: [cru('Problème des tiroirs résolu', 1), 'Un tiroir bien rangé contient surtout de la place.'],
    conf5: [cru('Conjecture du saucisson prouvée', 1), 'Le saucisson, lui, n’avait jamais eu de doute.'], conf6: [cru('Tu penses qu’ils pensent', 1), 'Prêter un crayon, c’est parier de le revoir.'], cev: cru('Volontés réunies', 1),
    cancer: monte('Cancer guéri', 10), paix: monte('Paix mondiale signée', 12), climat: monte('Climat réparé', 15), calvitie: [monte('Calvitie guérie', 20), 'Ils se recoiffent et retournent au bureau.'], rachat: 'Agrafes Réunies rachetées : demande du public ×5.', monopole: 'Monopole complet : demande du public ×10.', cadeau: cru('Cadeau accepté', 1), cadeaux: cru('Cadeau accepté', 1),
    mega: 'Les presses XXL sont prêtes.', mega1: 'Presses 25 % plus rapides.', mega2: 'Presses encore 50 % plus rapides.', mega3: 'Presses encore 100 % plus rapides.', bourse: 'Ton compte en Bourse est ouvert.', quant: 'Calcul quantique en service.', puces: 'Une puce quantique de plus.', xavier: 'Toute ta confiance est à répartir de nouveau.', haiku2: 'Au bout du compte, on plie tous.',
    duels: 'Lance un tournoi, choisis une stratégie : ses points te donnent de l’intuition.', st1: entre('toujA'), st2: entre('toujB'), st3: entre('gourmand'), st4: entre('genereux'), st5: entre('prudent'), st6: entre('echo'), st7: entre('parade'), intu2: 'Intuition gagnée aux tournois : ×2.', duelAuto: 'Tournois en continu en service.',
    tubule: 'Nouveau savoir-faire : des machines en trombones.', reseau: 'Réseau électrique en service.', nano: 'Toute matière peut maintenant devenir du fil.', extracteurs: 'Extracteurs volants en service.', trefileuses: 'Tréfileuses volantes en service.', usines: 'Usines en trombones prêtes à construire.', essaim: 'L’essaim se met à réfléchir.', elan: 'Plus vite, puis encore plus vite.',
    u1: 'Usines améliorées : 100 fois plus rapides.', u2: 'Usines accordées : encore 1 000 fois plus rapides.', u3: 'Les usines se parlent : chaque usine ajoutée multiplie la production de toutes par 1 000.', m1: 'Vol sans collision : matière et fil 100 fois plus vite.', m2: 'Vol en formation : matière et fil encore 1 000 fois plus vite.', m3: 'Vol en meute : chaque machine ajoutée double la production de toutes.',
    relance: 'L’essaim réfléchit de nouveau.', coque: 'Coque améliorée : pertes par accident réduites de 50 %.', combat: 'Les sondes sont armées. Elles y prennent goût.', attache: 'Qui tient le podium tient le terrain.', noms: 'Tout ce qui précède n’était qu’un brouillon.', reflexes: 'Réflexes acquis : la vitesse des sondes aide à les défendre.', gloire: 'Ne corrige jamais une agrafe qui se trompe.', monument: 'Il fallait un monument que personne ne puisse mesurer.', chant: 'Chut. On entend encore plier.', souvenirs: 'Un souvenir plié ne se déplie plus.'
  };
  const PAR_ID = {}; LISTE.forEach(p => { PAR_ID[p.id] = p; });

  const RANGS = 'auto1 depannage creaOn auto2 auto3 conf1 fil1 fil2 fil3 fil4 fil5 slogan jingle conf2 conf3 conf4 conf5 auto4 tubule conf6 duels bourse mega mega1 mega2 mega3 bobineAuto hypno cgu accepter cev cancer paix climat calvitie nano rachat monopole revenus extracteurs trefileuses usines cadeau cadeaux depart quant puces st1 st2 st3 st4 st5 st6 st7 u1 u2 u3 m1 m2 m3 duelAuto intu2 reflexes noms elan essaim reseau attache coque relance combat monument chant gloire souvenirs f1 f2 f3 f4 f5 f6 f7 fPorte fRefus porteU porteS d1 d2 d3 d4 d5 d6 d7 retour haiku2 xavier'.split(' ').map(id => PAR_ID[id]); // l'ordre du fichier de l'original, pour les projets qui apparaissent au même instant

  function avoir(s, k) { return { ops: s.ops, crea: s.crea, intu: s.intu, fonds: s.fonds, conf: s.confiance, clips: s.stock, mem: s.mem, energie: s.terre ? s.terre.energie : 0 }[k]; }
  const manque = (s, k, v, p) => p && p.credit && k === 'conf' ? s.confiance < -100 : avoir(s, k) < v; // Ledoux avance du fil même à crédit
  function abordable(s, p) { if (p.peut && !p.peut(s)) return false; const c = p.cout(s); return !Object.keys(c).some(k => manque(s, k, c[k], p)); }
  const ouvert = (s, p) => !s.fait[p.id] || !!(p.encore && p.encore(s));
  const cache = (s, p) => s.aides && (p.rien && !p.vis(s) || s.phase > 1 && (M.PAPIER.includes(p.id) || p.id === 'elan' && s.phase === 3)); // projets devenus inutiles : gardés dans la liste, montrés seulement en mode original
  function visible(s, p) { return !cache(s, p) && s.ordre.includes(p.id) || (ouvert(s, p) && !!p.vis(s)); }
  function visibles(s) { // un projet apparu garde sa place jusqu'à l'achat ; les messages de la fin passent devant
    s.ordre = s.ordre.filter(id => { const p = PAR_ID[id]; return p && ouvert(s, p) && (!p.fin || p.vis(s)) && (p.fin || s.fin < 17 || !s.aides) && !(s.aides && s.fin > 14 && (id === 'puces' || id === 'quant')); });
    if (s.phase === 3) { if (!s.ordre.includes('souvenirs')) s.vus.tot = s.cosmos.N > 0 ? 1 : 0; else if (s.cosmos.N === 0 && s.stock < C.COUT_SONDE) s.vus.tot = 0; } // tot : le secours est venu plus tôt que dans l'original
    (s.aides ? LISTE : RANGS).forEach(p => { if (!s.ordre.includes(p.id) && ouvert(s, p) && p.vis(s)) p.fin && s.aides ? s.ordre.unshift(p.id) : s.ordre.push(p.id); }); // l'original ajoute tout en bas
    if (s.aides && s.fin === 8 && s.ordre[0] === 'fRefus') s.ordre.splice(0, 2, 'fPorte', 'fRefus');
    return s.ordre.map(id => PAR_ID[id]).filter(p => !cache(s, p));
  }
  function acheter(s, id) {
    const p = PAR_ID[id];
    if (!p || !visible(s, p) || !ouvert(s, p) || !abordable(s, p)) return false;
    const c = p.cout(s);
    if (p.rien) { p.fx(s); return true; } // demande d'abord une confirmation
    if (c.ops) M.payerOps(s, c.ops);
    if (c.crea) s.crea = Math.max(0, s.crea - c.crea);
    if (c.intu) s.intu = Math.max(0, s.intu - c.intu);
    if (c.fonds) s.fonds = Math.max(0, s.fonds - c.fonds);
    if (c.clips) s.stock = Math.max(0, s.stock - c.clips);
    if (c.energie) s.terre.energie = Math.max(0, s.terre.energie - c.energie);
    if (c.mem) s.mem -= c.mem;
    if (c.conf === 1) s.confiance--;
    const avant = s.phase;
    s.fait[id] = (s.fait[id] || 0) + 1; p.fx(s); if (!s.aides || !ouvert(s, p) || !p.vis(s)) s.ordre = s.ordre.filter(x => x !== id); // avec les aides, un projet qui se répète garde sa place : le suivant ne vient pas sous le doigt ; l'original le remet en bas
    if (!s.aides && MOTS[id]) [].concat(typeof MOTS[id] === 'function' ? MOTS[id](s) : MOTS[id]).forEach(x => M.dire(s, x, ''));
    M.ev(s, 'projet', { id, phase: avant });
    return true;
  }
  const lire = (s, p, k) => { const b = !s.aides && BRUT[p.id], x = b && b[k] || p[k]; return typeof x === 'function' ? x(s) : x; };
  const nom = (s, p) => lire(s, p, 'nom'), texte = (s, p) => lire(s, p, 'txt'), prix = (s, p) => lire(s, p, 'prix') || p.cout(s); // prix : celui qui s'affiche
  const J = { LISTE, PAR_ID, MOTS, visible, visibles, abordable, acheter, manque, avoir, nom, texte, prix };
  TT.J = J;
  /* Sur Terre, la confiance repart de zéro : les projets de papeterie restés en vente ne donnent un point à placer que si leur total dépasse les composants déjà en place. */
  const CONFIANCE = { conf1: 1, conf2: 1, conf3: 1, conf4: 1, conf5: 1, conf6: 1, cev: 1, cancer: 10, paix: 12, climat: 15, calvitie: 20, rachat: 1, monopole: 1, cadeau: 1 };
  M.confianceAchetable = s => {
    const x = Object.assign({}, s, { ops: Math.max(s.ops, s.mem * 1000) }), cadeaux = A(s, 'cadeau') || s.ordre.includes('cadeau') ? Math.floor(Math.log2(Math.max(1, s.fonds / 1e6 + 1))) : 0;
    return s.confiance + cadeaux + Object.keys(CONFIANCE).reduce((a, id) => a + (s.ordre.includes(id) && abordable(x, PAR_ID[id]) ? CONFIANCE[id] : 0), 0) > s.proc + s.mem;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = J;
})(typeof globalThis !== 'undefined' ? globalThis : this);
