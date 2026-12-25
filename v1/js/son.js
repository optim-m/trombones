/* Petits sons synthétisés. Rien n'est joué avant le premier appui, ni si le son est coupé. */
(function (racine) {
  'use strict';
  const TT = racine.TT; let ctx = null, actif = true, muet = false, dernier = 0, attente = [];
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
  function note(f, d, type, vol, quand, f2) {
    const a = ctx; if (!actif || muet) return;
    if (!a || a.state !== 'running') { attente.push({ n: Date.now(), a: [f, d, type, vol, quand, f2] }); if (attente.length > 6) attente.shift(); return; } // seules les notes toutes récentes seront jouées au réveil, sinon elles partiraient toutes ensemble
    const t = a.currentTime + (quand || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.05, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.02);
  }
  const S = {
    regler(b, geste) { actif = !!b; if (actif && geste) reveiller(); if (!actif && ctx) { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } },
    taire(b) { muet = !!b; },
    tap() { const n = Date.now(); if (n - dernier < 35) return; dernier = n; const f = 1500 + Math.random() * 500; note(f, 0.07, 'triangle', 0.045); note(f * 1.5, 0.045, 'sine', 0.02, 0.012); },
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
