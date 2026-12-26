/* Vibrations, et appuis comptés doigt par doigt. Android a une vraie commande. Safari n'en a aucune, sauf une : son interrupteur natif vibre quand un doigt le touche.
   Sur iPhone, un interrupteur transparent est donc posé sur les boutons. Un script ne peut pas le déclencher : une vibration par appui, jamais plus. */
(function (racine) {
  'use strict';
  const TT = racine.TT, D = racine.document, N = racine.navigator || {}, doigts = (N.maxTouchPoints || 0) > 0;
  const iphone = !!D && doigts && 'switch' in racine.HTMLInputElement.prototype, android = !iphone && doigts && typeof N.vibrate === 'function'; let actif = true;
  /* direct : l'interrupteur est sous le doigt, pour les boutons que l'on martèle, d'où l'on ne fait pas défiler.
     Sinon, une étiquette transparente reçoit l'appui et le relaie à l'interrupteur, caché : le défilement reste libre.
     Dans les deux cas l'appui remonte au bouton ; le clic de l'interrupteur, lui, s'arrête là, sinon l'action partirait deux fois. */
  function poser(n, direct) {
    if (!iphone) return n;
    const x = D.createElement('input'); x.type = 'checkbox'; x.setAttribute('switch', ''); x.tabIndex = -1; x.setAttribute('aria-hidden', 'true');
    if (direct) {
      let vu = 0; ['pointerdown', 'pointerup'].forEach(t => n.addEventListener(t, () => { vu = Date.now(); }, true)); // sans doigt juste avant, c'est VoiceOver ou un clavier : le bouton doit le recevoir
      x.className = 'tic'; x.addEventListener('click', e => { if (Date.now() - vu < 700) e.stopPropagation(); }); n.append(x);
    } else {
      const l = D.createElement('label'); l.className = 'tic'; l.setAttribute('aria-hidden', 'true'); x.addEventListener('click', e => e.stopPropagation()); l.append(x); n.append(l);
    }
    return n;
  }

  /* ---------- Appuis comptés doigt par doigt ---------- */
  /* Le navigateur n'envoie pas de clic quand deux doigts se chevauchent, ni quand le doigt glisse un peu : chaque doigt est donc suivi à part.
     Un appui isolé compte quand le doigt se relève, car un doigt posé peut aussi vouloir faire défiler. Le navigateur annule alors l'appui (pointercancel) et rien n'est acheté.
     Dès le troisième appui d'une série sur le même bouton, ou dès que deux doigts y sont posés ensemble, chacun compte à l'instant où il touche l'écran, et le bouton ne laisse plus défiler (classe « martele »).
     Si un appui fait bouger la page, les suivants tomberaient sur le bouton venu prendre la place : ils sont ignorés tant que la série dure (place).
     o.agir(x, r) : un appui, x étant l'endroit touché et r le cadre du bouton · o.fixe : on ne fait jamais défiler depuis ce bouton, le doigt peut donc glisser davantage · o.vite() : faux s'il faut attendre que le doigt se relève, même en série
     o.tenir : appui long, { permis(), pas(x, premier), cadence, fini() } ; pas() répond faux pour s'arrêter · n.tenu : vrai pendant un appui long */
  const SUITE = 220, LONG = 380, FINS = ['pointerup', 'pointercancel'], occupes = new Set(), boutons = new WeakMap();
  function marteler(n, o) {
    const doigts = new Map(), T = o.tenir, marge = o.fixe ? 60 : 24; let vu = 0, quand = 0, suite = 0, tenu = null, rep = 0, calme = 0, bat = 0;
    const serie = () => suite > 1 && Date.now() - quand < SUITE; // quand : le dernier appui, ou le moment où son doigt s'est relevé
    const retenir = () => { n.classList.add('martele'); clearTimeout(calme); calme = setTimeout(() => n.classList.remove('martele'), SUITE); };
    const compter = x => {
      const t = Date.now(); suite = t - quand < SUITE ? suite + 1 : 1; quand = t;
      if (suite > 1) retenir();
      n.classList.remove('bat' + bat, 'refus'); bat = 1 - bat; n.classList.add('bat' + bat); const r = n.getBoundingClientRect(); place = { t, n, r }; o.agir(x, r); // deux animations identiques, à tour de rôle : chaque appui relance la sienne
    };
    const lacher = () => { if (tenu === null) return; clearInterval(rep); tenu = null; n.tenu = false; if (T.fini) T.fini(); };
    const pas = premier => { const d = doigts.get(tenu); if (!d || !n.offsetParent || !T.permis() || D.hidden) return lacher(); place = { t: Date.now(), n, r: n.getBoundingClientRect() }; if (T.pas(d.x, premier === true) === false) lacher(); };
    const lever = id => { const d = doigts.get(id); if (!d) return null; vu = Date.now(); clearTimeout(d.att); doigts.delete(id); if (!doigts.size) { n.classList.remove('enfonce'); occupes.delete(vider); FINS.forEach(k => D.removeEventListener(k, finir)); } return d; };
    const finir = e => { // un doigt s'en va ; s'il tenait le bouton, un autre doigt resté posé prend le relais
      const d = lever(e.pointerId); if (!d) return; if (d.fait || d.long) leve = { t: Date.now(), x: e.clientX, y: e.clientY, n }; if (d.long) suite = 0; else if (d.fait) { quand = Date.now(); if (suite > 1) retenir(); }
      if (tenu === e.pointerId) { const autre = [...doigts].find(x => x[1].long); if (autre) tenu = autre[0]; else lacher(); return; }
      const g = Math.hypot(e.clientX - d.x, e.clientY - d.y); if (d.fait || d.long || e.type !== 'pointerup' || g >= marge || g >= 6 && bouge > d.t) return; // la page a défilé sous le doigt sans que le navigateur annule l'appui
      leve = { t: Date.now(), x: e.clientX, y: e.clientY, n }; compter(e.clientX);
    };
    const vider = (t, reste) => { [...doigts].forEach(([id, d]) => { if (d.r <= t && !(reste && reste.has(id))) lever(id); }); if (!doigts.has(tenu)) lacher(); };
    const pose = (id, x, y) => {
      vu = Date.now(); if (elan() && !serie()) return; // ce doigt arrête un défilement lancé : il n'achète rien
      if (place && place.n !== n && vu - place.t < 400 && x >= place.r.left && x <= place.r.right && y >= place.r.top && y <= place.r.bottom) { place.t = vu; return; } // il visait encore l'autre bouton
      const d = { t: vu, r: ++rang, x, y, att: 0, long: false, fait: false }; lever(id); doigts.set(id, d); n.classList.add('enfonce'); occupes.add(vider); FINS.forEach(k => D.addEventListener(k, finir)); // sur la page entière : une souris relâchée hors du bouton ne le préviendrait pas
      if (T && T.permis()) d.att = setTimeout(() => { if (!doigts.has(id)) return; d.long = true; if (tenu !== null) return; tenu = id; n.tenu = true; rep = setInterval(pas, T.cadence); pas(true); }, LONG);
      if ((serie() || doigts.size > 1) && (!o.vite || o.vite())) [...doigts.values()].forEach(k => { if (!k.fait && !k.long) { k.fait = true; compter(k.x); } });
    };
    n.addEventListener('pointerdown', e => { if (!e.button && !deja) pose(e.pointerId, e.clientX, e.clientY); });
    boutons.set(n, { pose, finir });
    n.addEventListener('pointermove', e => { const d = doigts.get(e.pointerId); if (d && !d.long && (!o.fixe && Math.abs(e.clientY - d.y) >= 8 || Math.hypot(e.clientX - d.x, e.clientY - d.y) >= marge)) clearTimeout(d.att); }); // un doigt qui part doucement vers le haut ou le bas fait défiler, il ne tient pas le bouton
    n.addEventListener('click', () => { if (Date.now() - vu < 700) return; const r = n.getBoundingClientRect(); o.agir(r.left + r.width / 2); }); // clavier et lecteur d'écran : aucun doigt juste avant
    n.addEventListener('contextmenu', e => e.preventDefault());
    return n;
  }
  let rang = 0, place = null, tire = null; // ordre d'arrivée des doigts · dernier appui compté, avec le cadre du bouton à ce moment · le geste en cours : endroit où le doigt s'est posé, ou vrai dès qu'il fait défiler
  let leve = null, glisse = 0, defile = 0, bouge = 0; // dernier appui compté · heure à laquelle un doigt a commencé à faire défiler · heure du dernier mouvement de la page depuis · heure du dernier mouvement de la page, quel qu'il soit
  const connus = new Set(); let dernier = null, rattrape = null, meme = null, deja = false; // doigts posés déjà annoncés · le dernier annoncé · le dernier rattrapé · les deux numérotations sont-elles la même ? · le doigt annoncé à l'instant avait-il déjà été rattrapé ?
  const chercher = x => { for (; x && x !== D; x = x.parentNode) if (boutons.has(x)) return boutons.get(x); return null; };
  const elan = () => Date.now() - defile < 100; // la page glisse encore, lancée par un doigt
  if (D) {
    /* L'appui a déjà agi quand arrive le clic du navigateur. Si ce qui est affiché a changé entre-temps, ce clic tomberait sur ce qui a pris la place du bouton : il est arrêté. */
    D.addEventListener('click', e => { if (leve && Date.now() - leve.t < 400 && e.detail && !leve.n.contains(e.target) && Math.hypot(e.clientX - leve.x, e.clientY - leve.y) < 30) { e.preventDefault(); e.stopPropagation(); } }, true);
    D.addEventListener('pointercancel', e => { if (e.pointerType !== 'mouse') { glisse = Date.now(); tire = true; } }, { capture: true, passive: true });
    D.addEventListener('scroll', () => { const t = bouge = Date.now(); if (tire === true || t - Math.max(glisse, defile) < 250) defile = t; }, { capture: true, passive: true }); // un défilement fait par le jeu lui-même ne compte pas
    /* Safari oublie parfois d'annoncer un doigt qui se pose à l'instant exact où un autre se lève (bug WebKit 277486). La liste des doigts posés, jointe à chaque événement tactile, reste juste :
       un doigt de cette liste jamais annoncé est donc compté là. Ne vaut que si les deux familles d'événements donnent le même numéro à un doigt, ce que fait Safari et que l'on vérifie à chaque premier contact. */
    D.addEventListener('pointerdown', e => { deja = false; if (e.pointerType !== 'mouse') { dernier = e.pointerId; deja = meme === true && connus.has(dernier); connus.add(dernier); } }, { capture: true, passive: true });
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(k => D.addEventListener(k, e => {
      if (k === 'touchstart' && e.touches.length === 1 && meme !== false) meme = iphone && e.touches[0].identifier === dernier;
      const la = new Set([...e.touches].map(x => x.identifier)), fini = k === 'touchend' || k === 'touchcancel', t0 = e.touches[0];
      if (k === 'touchstart' && la.size === 1) tire = { x: t0.clientX, y: t0.clientY };
      if (k === 'touchmove' && la.size === 1 && tire && tire !== true && Math.hypot(t0.clientX - tire.x, t0.clientY - tire.y) >= 10 && Date.now() - bouge < 100) { tire = true; defile = Date.now(); } // parti d'un interrupteur, Safari ne prévient pas que la page défile (bug WebKit 240917)
      if (fini && !la.size) { if (tire === true) glisse = Date.now(); tire = null; }
      if (meme) {
        [...e.touches].forEach(x => { if (connus.has(x.identifier)) return; connus.add(x.identifier); const b = chercher(x.target); if (b) { rattrape = x.identifier; b.pose(x.identifier, x.clientX, x.clientY); } });
        if (k === 'touchend') [...e.changedTouches].forEach(x => { if (x.identifier === rattrape && !la.has(rattrape)) { const b = chercher(x.target); if (b) b.finir({ type: 'pointerup', pointerId: rattrape, clientX: x.clientX, clientY: x.clientY }); } });
        connus.forEach(i => { if (!la.has(i)) connus.delete(i); });
      }
      if (fini && (meme || !la.size)) { const t = rang; setTimeout(() => [...occupes].forEach(f => f(t, la)), 80); } // un doigt parti ne laisse rien d'enfoncé, même si le navigateur a oublié de le dire
    }, { capture: true, passive: true }));
  }
  TT.Toucher = {
    possible: iphone || android, iphone, poser, marteler,
    rattraper(n, f) { boutons.set(n, { pose: (id, x, y) => f(x, y), finir() {} }); }, // pour la scène, qui compte elle-même ses appuis : f(x, y) reçoit les doigts jamais annoncés
    deja: () => deja, // le doigt qui vient d'être annoncé a déjà été compté
    regler(b) { actif = !!b; if (D) D.documentElement.classList.toggle('sans-tic', !actif); }, // sans-tic : les interrupteurs disparaissent, les boutons redeviennent exactement ceux d'avant
    coup(ms) { if (android && actif) try { N.vibrate(ms || 10); } catch (e) { /* refusé par le navigateur */ } }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
