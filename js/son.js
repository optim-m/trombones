/* Petits sons synthétisés. Rien n'est joué avant le premier appui, ni si le son est coupé. */
(function (racine) {
  'use strict';
  const TT = racine.TT; let ctx = null, actif = true, muet = false, silencieux = false, dernier = 0, relance = 0, attente = [];
  /* Safari n'autorise le son que depuis un doigt relevé, un clic ou une touche, pas depuis un doigt posé.
     Il l'endort aussi après un appel ou un verrouillage : on le réveille donc à chaque geste. */
  function reveiller() {
    if (!actif) return;
    try {
      if (!ctx) { const A = racine.AudioContext || racine.webkitAudioContext; if (!A) return; ctx = new A(); }
      const vider = () => { const n = Date.now(), l = attente; attente = []; l.forEach(x => { if (n - x.n < 300) note(...x.a); }); };
      if (ctx.state === 'running') vider(); else { const p = ctx.resume(); if (p && p.then) p.then(vider, () => {}); }
    } catch (e) { /* pas de son sur cet appareil */ }
  }
  if (racine.document) ['touchend', 'pointerup', 'click', 'keydown'].forEach(t => racine.document.addEventListener(t, reveiller, { capture: true, passive: true }));
  /* iPhone : le mode Silencieux coupe le son des pages web, sauf si elles se déclarent lecteurs (iOS 16.4 et suivants). En contrepartie, la musique des autres apps se met en pause : c'est donc un réglage, éteint au départ. */
  const session = racine.navigator && racine.navigator.audioSession; let declare = null, lecteur = false;
  /* Pour respecter de nouveau le mode Silencieux, il faut demander « ambient », que Safari applique tout de suite. « auto » le laisse décider plus tard, et le son continuait en silencieux.
     On compare à notre dernière demande, pas à session.type : après un rechargement il peut dire « auto » alors que l'ancien réglage vaut encore. */
  function declarer() {
    const t = !actif ? 'auto' : silencieux ? 'playback' : 'ambient'; if (!session || declare === t) return false;
    try { session.type = t; } catch (e) { return false; } declare = t; if (t === 'playback') lecteur = true; return true;
  }
  if (racine.document) racine.document.addEventListener('visibilitychange', () => { // jeu caché : rendre le son aux autres apps, et ne pas passer pour un lecteur resté en marche. Au retour, réveiller le son sans attendre un doigt relevé
    if (!ctx) return; const p = racine.document.hidden ? silencieux ? ctx.suspend() : null : actif ? ctx.resume() : null; if (p && p.catch) p.catch(() => {});
  });
  function note(f, d, type, vol, quand, f2) {
    const a = ctx; if (!actif || muet) return;
    if (!a || a.state !== 'running') { if (a && !racine.document.hidden && Date.now() - relance > 500) { relance = Date.now(); const p = a.resume(); if (p && p.catch) p.catch(() => {}); } /* endormi par un appel pendant un appui tenu : aucun geste ne viendra le réveiller */ attente.push({ n: Date.now(), a: [f, d, type, vol, quand, f2] }); if (attente.length > 6) attente.shift(); return; } // seules les notes toutes récentes seront jouées au réveil, sinon elles partiraient toutes ensemble
    const t = a.currentTime + (quand || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.05, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.02);
  }
  const S = {
    possibleEnSilencieux: !!session,
    silencieux(b, geste) { silencieux = !!b; if (!declarer() || !ctx) return; const p = ctx.close(); if (p && p.catch) p.catch(() => {}); ctx = null; if (geste && b) reveiller(); }, // un son déjà ouvert garde parfois son ancien réglage : on le rouvre. Pour revenir au silence, seulement au prochain appui, une fois l'ancien vraiment fermé
    futLecteur() { return lecteur; }, // le mode Silencieux a été contourné depuis l'ouverture du jeu
    regler(b, geste) { actif = !!b; declarer(); if (actif && geste) reveiller(); if (!actif && ctx) { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } },
    taire(b) { muet = !!b; },
    tap() { const n = Date.now(); if (n - dernier < 35) return; dernier = n; const f = 1500 + Math.random() * 500; note(f, 0.07, 'triangle', 0.045); note(f * 1.5, 0.045, 'sine', 0.02, 0.012); },
    recolte(x) { const n = Date.now(); if (n - dernier < 35) return; dernier = n; const f = 440 + 720 * Math.max(0, Math.min(1, x)); note(f, 0.06, 'triangle', 0.05); note(f * 2, 0.04, 'sine', 0.016, 0.01); }, // x : hauteur des barres, de 0 à 1 ; plus la récolte est grosse, plus la note monte
    vide() { note(170, 0.09, 'square', 0.018); },
    achat() { note(520, 0.07, 'triangle', 0.05); note(780, 0.1, 'triangle', 0.045, 0.06); },
    projet() { [523, 659, 784, 1047].forEach((f, i) => note(f, 0.2, 'triangle', 0.045, i * 0.07)); },
    confiance() { note(880, 0.14, 'sine', 0.05); note(1320, 0.22, 'sine', 0.045, 0.09); },
    phase() { [196, 262, 330, 392, 523].forEach((f, i) => note(f, 0.7, 'triangle', 0.05, i * 0.13)); },
    victoire() { note(660, 0.08, 'square', 0.014); note(990, 0.13, 'square', 0.014, 0.07); },
    defaite() { note(240, 0.22, 'square', 0.016, 0, 120); },
    fin() { note(1047, 1.4, 'sine', 0.05); note(523, 1.8, 'sine', 0.05, 0.12); }
  };
  TT.Son = S;
})(typeof globalThis !== 'undefined' ? globalThis : this);
