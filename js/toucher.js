/* Vibrations. Android a une vraie commande. Safari n'en a aucune, sauf une : son interrupteur natif vibre quand un doigt le touche.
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
  TT.Toucher = {
    possible: iphone || android, iphone, poser,
    regler(b) { actif = !!b; if (D) D.documentElement.classList.toggle('sans-tic', !actif); }, // sans-tic : les interrupteurs disparaissent, les boutons redeviennent exactement ceux d'avant
    coup(ms) { if (android && actif) try { N.vibrate(ms || 10); } catch (e) { /* refusé par le navigateur */ } }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
