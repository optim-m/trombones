/* Sauvegarde : dans le navigateur, plus une copie privée sur le compte Claude quand la page y est ouverte.
   Toute écriture peut échouer (navigation privée, quota) : le jeu continue et le signale dans le menu.
   La version 2 a son propre emplacement. Celui de la version 1 est lu une fois, jamais réécrit : la partie d'origine reste intacte,
   et une page de la version 1 restée ouverte ne peut pas écraser une partie de la version 2. */
(function (racine) {
  'use strict';
  const TT = racine.TT, M = TT.M, BASE = 'tout-en-trombones', CLE = BASE + '-2', CLE_OPT = BASE + '-options', CLE_SECOURS = CLE + '-secours', CLE_RESERVE = CLE + '-reserve';
  const etat = { local: true, nuage: 'absent' }; // nuage : absent, lu, choix, ok ou erreur
  let connu = null;                              // date de la dernière sauvegarde locale lue ou écrite par cette page
  let doc = null, doc1 = null, docV1 = null, ouvert = false, connuEnLigne = null, demander = null; // copie en ligne : document, droit d'écrire, date de la dernière copie vue
  let ecrit = 0, essai = 0, enCours = false, apres = null, echecs = 0, attente = false, tour = 0, vu = 0; // attente : question posée au joueur · tour : seule la dernière vérification compte · vu : dernier échange réussi avec le compte
  let accord = null, envois = [], manques = 0, dernier = null, aReprendre = false; // accord : temps de jeu de la dernière copie commune avec le compte · envois : [date, temps de jeu] des copies parties sans réponse · manques : lectures ratées de suite · dernier : dernier paquet produit · aReprendre : le joueur vient d'arriver et le compte n'a pas encore répondu
  const PAUSE = 60000, PAUSE_ECHECS = 300000, REPRISES = [4000, 9000, 19000, PAUSE]; // écart entre deux écritures de routine, après quatre échecs de suite, et entre deux lectures ratées

  function lire(cle) { try { const t = racine.localStorage.getItem(cle); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function poser(cle, v) { try { racine.localStorage.setItem(cle, JSON.stringify(v)); return true; } catch (e) { return false; } }
  const date = p => p && typeof p === 'object' && typeof p.a === 'number' ? p.a : null;

  function paquet(s, quand) { return { a: Math.round(quand || Date.now()), s: M.exporter(s) }; } // quand : dernier instant réellement simulé, pour que l'absence soit comptée juste
  function charger() { // { s, a, v1 } ou null ; v1 : vient de la version 1
    const p = lire(CLE); connu = date(p); retrouver(p);
    const q = ouvrir(p) || ouvrir(lire(CLE_SECOURS)), v = ouvrir(lire(BASE)) || ouvrir(lire(BASE + '-secours'));
    if (q && v && v.s.debut === q.s.debut && (v.s.geste || 0) > (q.s.geste || 0) && M.tempsActif(v.s) > M.tempsActif(q.s) + 60) { secours(q.s, q.a, { suite: v.s }); return v; } // la même partie, continuée depuis dans une page de la version 1
    return q || v;
  }
  function ouvrir(p) {
    if (!p || typeof p !== 'object' || !p.s) return null;
    const v1 = p.s.v === 1; let s = null; try { s = M.importer(p.s); } catch (e) { s = null; }
    return s ? { s, a: typeof p.a === 'number' && isFinite(p.a) ? Math.min(p.a, Date.now()) : Date.now(), v1 } : null;
  }
  /* Une autre fenêtre a-t-elle enregistré depuis notre dernière écriture ? Renvoie sa partie, sinon null. */
  function autreFenetre() { const p = lire(CLE), a = date(p); return a !== null && a !== connu ? ouvrir(p) : null; }
  function adopter() { const p = lire(CLE); connu = date(p); retrouver(p); }
  /* Repères gardés à côté de la partie locale (b et e) : ils disent quelle copie du compte cet appareil connaît déjà. */
  function retrouver(p) { accord = p && typeof p.b === 'number' ? p.b : null; envois = p && Array.isArray(p.e) ? p.e.filter(Array.isArray) : []; }
  function noter() { const l = lire(CLE); if (l && l.a === connu) { l.b = accord; l.e = envois; poser(CLE, l); } }
  function sauver(s, quand, o) { // o.force : copie en ligne tout de suite · o.remplacer : écrase même ce qu'une autre fenêtre a écrit
    o = o || {}; const autre = o.remplacer ? null : autreFenetre();
    if (autre && !((s.geste || 0) > (autre.s.geste || 0))) return false; // de deux fenêtres, celle où le joueur a agi en dernier l'emporte
    const p = paquet(s, quand); p.b = accord; p.e = envois; dernier = p; etat.local = poser(CLE, p); if (etat.local) connu = p.a;
    if (o.remplacer || p.a !== ecrit) nuage(p, o.force || o.remplacer); return true; // page masquée : ne pas renvoyer un état déjà envoyé
  }
  /* Une partie remplacée (effacée, restaurée, reprise du compte) n'est pas perdue : les cinq dernières parties différentes restent en réserve, et la plus récente sert de secours si la sauvegarde est abîmée.
     « a prolonge b » : même partie, au moins aussi loin dans l'histoire, et pas moins de temps de jeu à deux minutes près. b n'apporte alors rien de plus. */
  const actif = x => Math.max(0, x.tReel - x.tHors), rang = x => ((x.univers && x.univers.n) || 1) * 1e3 + x.phase * 100 + (x.fin || 0);
  const prolonge = (a, b) => a.debut === b.debut && rang(a) >= rang(b) && actif(a) >= actif(b) - 120, entree = x => x && typeof x === 'object' && x.s && typeof x.s === 'object' && x.s.tReel >= 0;
  const compte = x => actif(x) >= 120 || rang(x) >= 2e3; // moins de deux minutes de jeu dans le premier univers : rien à garder
  function secours(s, quand, o) { // s : la partie en cours, plus fraîche que la dernière sauvegarde · o.suite : la même partie, continuée ailleurs, qui la remplace sans question · o.reprise : partie que le joueur reprend, à retirer de la réserve
    const p = lire(CLE); if (entree(p) && !(p.s.debut === s.debut && date(p) === connu)) ranger(p, o); // celle d'une autre fenêtre, ou d'avant l'ouverture
    ranger(paquet(s, quand), o);
  }
  function ranger(p, o) {
    if (!compte(p.s)) return; const l = lire(CLE_RESERVE), pareil = (x, y) => x.debut === y.debut && x.tReel === y.tReel;
    const r = (Array.isArray(l) ? l : []).filter(x => entree(x) && !prolonge(p.s, x.s) && !(o.suite && prolonge(o.suite, x.s)) && !(o.reprise && pareil(o.reprise, x.s)));
    if (!(o.suite && prolonge(o.suite, p.s))) r.unshift({ a: p.a, s: p.s }); poser(CLE_RESERVE, r.slice(0, 5)); poser(CLE_SECOURS, p);
  }
  function deCote(s, quand) { ranger(paquet(s, quand), {}); } // la partie refusée par le joueur quand il choisit entre deux
  function place(s, quand) { // la partie en cours ira-t-elle vraiment en réserve ? Le stockage peut être plein.
    if (!compte(s)) return false; const k = CLE_RESERVE + '-essai', ok = poser(k, [paquet(s, quand), paquet(s, quand)]); try { racine.localStorage.removeItem(k); } catch (e) { /* stockage refusé */ } return ok;
  }
  async function reserves(s) { // les parties que l'on peut encore reprendre, celle de la version 1 comprise
    const l = lire(CLE_RESERVE), r = (Array.isArray(l) ? l : []).filter(entree).map(ouvrir).filter(p => p && compte(p.s)), v = [lire(CLE_SECOURS), lire(BASE), lire(BASE + '-secours')].filter(entree).map(ouvrir);
    if (docV1) try { const x = await delai(docV1.get(), 8000); if (x.exists) { const d = x.data(); v.push(ouvrir({ a: d.a, s: JSON.parse(d.partie) })); } } catch (e) { /* compte injoignable : on montre ce qui est ici */ }
    v.forEach(p => { if (p && compte(p.s) && !prolonge(s, p.s) && !r.some(x => prolonge(x.s, p.s))) r.push(p); });
    return r;
  }

  /* ---------- Copie en ligne ----------
     Au plus une écriture par minute, jamais deux à la fois. Avant chaque écriture de routine, on relit la date de la copie :
     si un autre appareil a joué entre-temps, on n'écrit rien tant que la question n'est pas réglée. */
  const delai = (p, ms) => Promise.race([p, new Promise((_, non) => setTimeout(() => non(new Error('délai')), ms))]);
  function nuage(p, force) {
    if (doc && !ouvert && !attente && etat.nuage === 'erreur' && (force || Math.abs(p.a - essai) > REPRISES[M.borne(manques - 1, 0, 3)])) { verifier(false).then(() => { if (force && ouvert && dernier.a > ecrit) nuage(dernier, true); }); return; } // réseau absent au démarrage : on retente, vite puis de moins en moins souvent
    if (!doc || !ouvert || (!force && p.a - ecrit < (echecs < 4 ? PAUSE : PAUSE_ECHECS) && p.a >= ecrit)) return;
    if (Math.abs(Date.now() - vu) > 90000) force = false; // compte perdu de vue : relire avant d'écrire, même en quittant
    if (enCours) { if (force) apres = p; return; }
    enCours = true; ecrit = p.a;
    const ecrire = () => { const t = M.tempsActif(p.s); envois = envois.concat([[p.a, t]]).slice(-4); noter(); return delai(doc.set({ a: p.a, partie: JSON.stringify(p.s) }), 15000).then(() => { connuEnLigne = p.a; vu = Date.now(); etat.nuage = 'ok'; echecs = 0; accord = t; envois = []; noter(); }); };
    (force ? ecrire() : delai(doc.get(), 15000).then(snap => {
      if (!ouvert) return null; // une vérification ou une question a commencé entre-temps
      if (snap.metadata && snap.metadata.fromCache) throw new Error('copie du navigateur');
      vu = Date.now(); const d = snap.exists ? snap.data() : null;
      if (d && date(d) !== connuEnLigne) { trancher(d, false); return null; }
      return ecrire();
    })).catch(() => { if (!attente) etat.nuage = 'erreur'; echecs++; }).then(() => { enCours = false; if (apres) { const q = apres; apres = null; nuage(q, true); } });
  }
  function trancher(d, calme, ancienne) { // d : copie en ligne inconnue de cette page · calme : le joueur vient d'arriver, on peut la reprendre sans demander · ancienne : écrite par la version 1
    let p = null; try { p = ouvrir({ a: d.a, s: JSON.parse(d.partie) }); } catch (e) { p = null; }
    if (!ancienne) { connuEnLigne = date(d); const e = envois.find(x => x[0] === connuEnLigne); if (e) accord = e[1]; } // notre propre envoi, dont la réponse n'était pas revenue
    if (!p) { ouvert = true; etat.nuage = 'lu'; return Promise.resolve(); }
    ouvert = false; attente = true; etat.nuage = 'choix'; const lu = Date.now();
    return Promise.resolve(demander(p, calme)).then(() => { attente = false; etat.nuage = 'lu'; if (Math.abs(Date.now() - lu) > 30000) return verifier(true); ouvert = true; }, () => { attente = false; etat.nuage = 'erreur'; }); // réponse tardive : la copie lue a pu vieillir
  }
  async function verifier(calme) {
    if (!doc || attente) return; if (calme) manques = 0; calme = aReprendre = calme || (aReprendre && manques < 4); const n = ++tour; // réseau absent à l'arrivée : les premières relances valent encore pour une arrivée
    ouvert = false; essai = Date.now(); manques++;
    try {
      const snap = await delai(doc.get(), 15000); if (n !== tour || attente) return;
      if (snap.metadata && snap.metadata.fromCache) { etat.nuage = 'erreur'; return; } // copie gardée par le navigateur : peut-être plus ancienne que le compte
      if (!snap.exists && doc1) { // rien de la version 2 sur le compte : la copie de la version 1 est lue une seule fois
        const s1 = await delai(doc1.get(), 15000); if (n !== tour || attente) return;
        if (s1.metadata && s1.metadata.fromCache) { etat.nuage = 'erreur'; return; }
        doc1 = null; if (s1.exists) { vu = Date.now(); echecs = manques = 0; aReprendre = false; await trancher(s1.data(), calme, true); return; }
      }
      vu = Date.now(); echecs = manques = 0; aReprendre = false; if (!snap.exists) { ouvert = true; etat.nuage = 'lu'; return; }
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
      demander = question; doc = db.doc('data/users/' + id + '/partie2'); doc1 = docV1 = db.doc('data/users/' + id + '/partie');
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
  function decoder(texte) {
    const m = String(texte).replace(/\s+/g, '').match(/^TT1\.([0-9a-z]+)\.([A-Za-z0-9+/=]+)$/);
    if (!m || somme(m[2]) !== m[1]) return null;
    try { const b = atob(m[2]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return ouvrir(JSON.parse(new TextDecoder().decode(u))); } catch (e) { return null; }
  }
  const options = Object.assign({ son: true, silencieux: false, vibre: true, lot: 1 }, lire(CLE_OPT) || {});
  function option(k, v) { options[k] = v; poser(CLE_OPT, options); }

  TT.S = { charger, sauver, secours, deCote, place, rang, reserves, autreFenetre, adopter, accord: function (t) { if (arguments.length) { accord = t; if (t === null) envois = []; } return accord; }, brancher, revenir, coder, decoder, etat, options, option };
})(typeof globalThis !== 'undefined' ? globalThis : this);
