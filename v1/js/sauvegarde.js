/* Sauvegarde : dans le navigateur, plus une copie privée sur le compte Claude quand la page y est ouverte.
   La clé locale est propre à cette version : la dernière version du jeu peut être servie par le même site et lit « tout-en-trombones ».
   Toute écriture peut échouer (navigation privée, quota) : le jeu continue et le signale dans le menu. */
(function (racine) {
  'use strict';
  const TT = racine.TT, M = TT.M, CLE = 'trombones-v1', CLE_OPT = CLE + '-options', CLE_SECOURS = CLE + '-secours';
  const etat = { local: true, nuage: 'absent' }; // nuage : absent, lu, choix, ok ou erreur
  let connu = null;                              // date de la dernière sauvegarde locale lue ou écrite par cette page
  let doc = null, ouvert = false, connuEnLigne = null, demander = null; // copie en ligne : document, droit d'écrire, date de la dernière copie vue
  let accord = null;                             // temps de jeu de la dernière copie commune à l'appareil et au compte, gardé avec la sauvegarde locale (b)
  let ecrit = 0, essai = 0, enCours = false, apres = null, echecs = 0, rates = 0, attente = false, tour = 0, vu = 0, parties = 0; // parties : augmente quand la partie en cours est remplacée · attente : question posée au joueur · tour : seule la dernière vérification compte · vu : dernier échange réussi avec le compte
  const PAUSE = 60000, PAUSE_ECHECS = 300000; // écart entre deux écritures de routine, et après quatre échecs de suite

  function lire(cle) { try { const t = racine.localStorage.getItem(cle); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function poser(cle, v) { try { racine.localStorage.setItem(cle, JSON.stringify(v)); return true; } catch (e) { return false; } }
  const date = p => p && typeof p === 'object' && typeof p.a === 'number' ? p.a : null;

  function paquet(s, quand) { return { a: Math.round(quand || Date.now()), s: M.exporter(s) }; } // quand : dernier instant réellement simulé, pour que l'absence soit comptée juste
  const repere = p => { connu = date(p); accord = p && typeof p.b === 'number' ? p.b : null; };
  function charger() { // { s, a } ou null
    const p = lire(CLE); repere(p);
    return ouvrir(p) || ouvrir(lire(CLE_SECOURS));
  }
  function ouvrir(p) {
    if (!p || typeof p !== 'object' || !p.s) return null;
    let s = null; try { s = M.importer(p.s); } catch (e) { s = null; }
    return s ? { s, a: typeof p.a === 'number' && isFinite(p.a) ? Math.min(p.a, Date.now()) : Date.now() } : null;
  }
  /* Une autre fenêtre a-t-elle enregistré depuis notre dernière écriture ? Renvoie sa partie, sinon null. */
  function autreFenetre() { const p = lire(CLE), a = date(p); return a !== null && a !== connu ? ouvrir(p) : null; }
  function adopter() { repere(lire(CLE)); }
  function sauver(s, quand, o) { // o.force : copie en ligne tout de suite · o.remplacer : écrase même ce qu'une autre fenêtre a écrit
    o = o || {}; const autre = o.remplacer ? null : autreFenetre();
    if (autre && !((s.geste || 0) > (autre.s.geste || 0))) return false; // de deux fenêtres, celle où le joueur a agi en dernier l'emporte
    const p = paquet(s, quand); if (o.remplacer) { accord = null; parties++; } /* autre partie : le repère ne vaut plus */ if (accord !== null) p.b = accord; etat.local = poser(CLE, p); if (etat.local) connu = p.a;
    if (o.remplacer || p.a !== ecrit) nuage(p, o.force || o.remplacer); return true; // page masquée : ne pas renvoyer un état déjà envoyé
  }
  function secours() { const p = lire(CLE); if (p) poser(CLE_SECOURS, p); }

  /* ---------- Copie en ligne ----------
     Au plus une écriture par minute, jamais deux à la fois. Avant chaque écriture de routine, on relit la date de la copie :
     si un autre appareil a joué entre-temps, on n'écrit rien tant que la question n'est pas réglée. */
  const delai = (p, ms) => Promise.race([p, new Promise((_, non) => setTimeout(() => non(new Error('délai')), ms))]);
  function nuage(p, force) {
    if (doc && !ouvert && !attente && etat.nuage === 'erreur' && (force || Math.abs(p.a - essai) > [5000, 10000, 20000, PAUSE][M.borne(rates - 1, 0, 3)])) { // réseau absent au démarrage : on retente, de moins en moins souvent, et en quittant
      const de = parties; verifier(rates < 4).then(() => { if (force && ouvert && parties === de) nuage(p, true); }); return; } // ne pas renvoyer une partie que la vérification vient de remplacer
    if (!doc || !ouvert || (!force && p.a - ecrit < (echecs < 4 ? PAUSE : PAUSE_ECHECS) && p.a >= ecrit)) return;
    if (Math.abs(Date.now() - vu) > 90000) force = false; // compte perdu de vue : relire avant d'écrire, même en quittant
    if (enCours) { if (force) apres = p; return; }
    enCours = true; ecrit = p.a;
    const ecrire = () => delai(doc.set({ a: p.a, partie: JSON.stringify(p.s) }), 15000).then(() => { connuEnLigne = p.a; accord = M.tempsActif(p.s); vu = Date.now(); etat.nuage = 'ok'; echecs = 0;
      const l = lire(CLE); if (date(l) === p.a) { l.b = accord; poser(CLE, l); } }); // la page peut être tuée avant sa prochaine sauvegarde
    (force ? ecrire() : delai(doc.get(), 15000).then(snap => {
      if (!ouvert) return null; // une vérification ou une question a commencé entre-temps
      if (snap.metadata && snap.metadata.fromCache) throw new Error('copie du navigateur');
      vu = Date.now(); const d = snap.exists ? snap.data() : null;
      if (d && date(d) !== connuEnLigne) { trancher(d, false); return null; }
      return ecrire();
    })).catch(() => { if (!attente) etat.nuage = 'erreur'; echecs++; }).then(() => { enCours = false; if (apres) { const q = apres; apres = null; nuage(q, true); } });
  }
  function trancher(d, calme) { // d : copie en ligne inconnue de cette page · calme : le joueur vient d'arriver, on peut la reprendre sans demander
    let p = null; try { p = ouvrir({ a: d.a, s: JSON.parse(d.partie) }); } catch (e) { p = null; }
    connuEnLigne = date(d);
    if (!p) { ouvert = true; return Promise.resolve(); }
    ouvert = false; attente = true; etat.nuage = 'choix'; const lu = Date.now();
    return Promise.resolve(demander(p, calme, accord)).then(prise => { attente = false; etat.nuage = 'lu'; if (prise) accord = M.tempsActif(p.s); if (Math.abs(Date.now() - lu) > 30000) return verifier(true); ouvert = true; }, () => { attente = false; etat.nuage = 'erreur'; }); // réponse tardive : la copie lue a pu vieillir
  }
  async function verifier(calme) {
    if (!doc || attente) return; const n = ++tour; ouvert = false; essai = Date.now(); rates++;
    try {
      const snap = await delai(doc.get(), 15000); if (n !== tour || attente) return;
      if (snap.metadata && snap.metadata.fromCache) { etat.nuage = 'erreur'; return; } // copie gardée par le navigateur : peut-être plus ancienne que le compte
      vu = Date.now(); echecs = rates = 0; if (!snap.exists) { ouvert = true; etat.nuage = 'lu'; return; }
      const d = snap.data(); if (date(d) === connuEnLigne) { ouvert = true; if (etat.nuage === 'erreur') etat.nuage = 'lu'; return; }
      await trancher(d, calme);
    } catch (e) { if (n === tour && !attente) etat.nuage = 'erreur'; }
  }
  /* question({ s, a }, calme) renvoie une promesse tenue quand le joueur a choisi. Tant qu'elle ne l'est pas, la copie en ligne n'est pas touchée. */
  async function brancher(question) {
    if (!racine.claude || typeof racine.claude.use !== 'function') return;
    try {
      const [db, user] = await Promise.all([racine.claude.use('db'), racine.claude.use('user')]);
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      demander = question; doc = db.doc('data/users/' + id + '/partie');
    } catch (e) { etat.nuage = 'erreur'; return; }
    await verifier(true);
  }
  function revenir() { verifier(true); } // au retour au premier plan : un autre appareil a peut-être joué

  /* Code de sauvegarde à copier : base64 du JSON, préfixé d'une version et d'une somme de contrôle */
  function somme(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); }
  function coder(s, quand) {
    const o = octets(new TextEncoder().encode(JSON.stringify(paquet(s, quand)))); return 'TT1.' + somme(o) + '.' + o;
  }
  function octets(u) { let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(t); }
  function lireCode(texte) { // contenu d'un code intact, ou null
    const m = String(texte).replace(/\s+/g, '').match(/^TT1\.([0-9a-z]+)\.([A-Za-z0-9+/=]+)$/);
    if (!m || somme(m[2]) !== m[1]) return null;
    try { const b = atob(m[2]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return JSON.parse(new TextDecoder().decode(u)); } catch (e) { return null; }
  }
  function decoder(texte) { return ouvrir(lireCode(texte)); }
  function codeAutreVersion(texte) { const p = lireCode(texte); return !!(p && p.s && p.s.v > 1); } // code intact, mais venu de la dernière version du jeu
  const options = Object.assign({ son: true, lot: 1 }, lire(CLE_OPT) || {}); if (![1, 10, 'max'].includes(options.lot)) options.lot = 1;
  etat.local = poser(CLE_OPT, options); // stockage refusé : le menu le dit dès l'ouverture
  function option(k, v) { options[k] = v; poser(CLE_OPT, options); }

  TT.S = { charger, sauver, secours, autreFenetre, adopter, brancher, revenir, coder, decoder, codeAutreVersion, etat, options, option };
})(typeof globalThis !== 'undefined' ? globalThis : this);
