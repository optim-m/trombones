/* Mise en forme des nombres et des durées, à la française.
   Échelle longue : million, milliard, billion, billiard, trillion… */
(function (racine) {
  'use strict';
  const NOMS = ['million', 'milliard', 'billion', 'billiard', 'trillion', 'trilliard', 'quadrillion', 'quadrilliard',
    'quintillion', 'quintilliard', 'sextillion', 'sextilliard', 'septillion', 'septilliard', 'octillion', 'octilliard',
    'nonillion', 'nonilliard'];
  const EXP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const FINE = '\u202f'; // espace fine insécable
  const INSEC = '\u00a0';

  function groupe(entier) {
    return String(entier).replace(/\B(?=(\d{3})+(?!\d))/g, FINE);
  }
  function fixe(x, d) {
    const t = x.toFixed(d).split('.');
    return groupe(t[0].replace('-', '')) + (t[1] ? ',' + t[1] : '');
  }
  function signe(x) { return x < 0 ? '−' : ''; }

  /* Nombre entier, écrit en toutes lettres au-delà du million : { n: '1,234', u: 'milliard' }.
     Troncature vers le bas : on n'affiche jamais plus que ce que l'on possède. */
  function long(x) {
    if (!isFinite(x)) return { n: '∞', u: '' };
    const s = signe(x); x = Math.abs(x);
    if (x < 1e6) return { n: s + groupe(Math.floor(x + 1e-9)), u: '' };
    let e = Math.floor(Math.log10(x) + 1e-12);
    let i = Math.min(NOMS.length, Math.floor(e / 3) - 1);
    const m = Math.floor(x / Math.pow(10, 3 * (i + 1)) * 1000 + 1e-6) / 1000;
    return { n: s + fixe(m, 3), u: NOMS[i - 1] + (m >= 2 ? 's' : '') };
  }

  /* Nombre court : 1 234 · 12,3 k · 4,56 M · 7,89 Md · 1,23×10¹⁵ */
  function court(x, dec, haut) { // haut : arrondi vers le haut, pour un prix (jamais moins que ce qui sera débité)
    if (!isFinite(x)) return '∞';
    const s = signe(x); x = Math.abs(x);
    if (x < 1e4) {
      if (dec && x < 100 && x !== Math.floor(x) && x * Math.pow(10, dec) >= 0.5) return s + fixe(x, x < 10 ? dec : 1);
      return s + groupe(haut ? Math.ceil(x - 1e-6) : Math.floor(x + 1e-9));
    }
    const pal = [[1e4, 1e3, 'k'], [1e6, 1e6, 'M'], [1e9, 1e9, 'Md']];
    if (x < 1e12) {
      let p = pal[0];
      for (const q of pal) if (x >= q[0]) p = q;
      return s + trois(x / p[1], haut) + INSEC + p[2];
    }
    let e = Math.floor(Math.log10(x) + 1e-12);
    let m = (haut ? Math.ceil(x / Math.pow(10, e) * 100 - 1e-6) : Math.floor(x / Math.pow(10, e) * 100 + 1e-6)) / 100;
    if (m >= 10) { m /= 10; e++; }
    if (m < 1) m = 1;
    return s + fixe(m, 2) + '×10' + String(e).split('').map(c => EXP[c]).join('');
  }
  function trois(m, haut) {
    const d = m >= 100 ? 0 : m >= 10 ? 1 : 2, f = Math.pow(10, d);
    return fixe((haut ? Math.ceil(m * f - 1e-6) : Math.floor(m * f + 1e-6)) / f, d);
  }
  function net(x, dec, haut) { return court(x, dec, haut).replace(/,(\d*?)0+(?=\D|$)/, (m, a) => a ? ',' + a : '').replace(/^1×/, ''); } // sans zéros inutiles, pour les valeurs fixes
  function euros(x) {
    const s = signe(x); x = Math.abs(x);
    if (x < 1e4) return s + fixe(Math.floor(x * 100 + 1e-6) / 100, 2) + INSEC + '€';
    if (x < 1e6) return s + groupe(Math.floor(x)) + INSEC + '€';
    return s + court(x) + INSEC + '€';
  }
  function argent(x) { // la caisse, écrite en entier jusqu'au milliard pour se comparer aux prix
    return x >= 1e6 && x < 1e9 ? groupe(Math.floor(x)) + INSEC + '€' : euros(x);
  }
  function prix(x) { // un prix en euros : en entier jusqu'au milliard, jamais arrondi vers le bas
    if (x >= 1e9) return court(x, 0, true) + INSEC + '€';
    const c = Math.ceil(x * 100 - 1e-6) / 100; return (c < 1e4 ? fixe(c, 2) : groupe(Math.ceil(x - 1e-6))) + INSEC + '€';
  }
  function duree(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), r = sec % 60;
    if (h) return h + INSEC + 'h' + INSEC + String(m).padStart(2, '0');
    if (m) return m + INSEC + 'min' + (m < 10 && r ? INSEC + String(r).padStart(2, '0') : '');
    return r + INSEC + 's';
  }
  function dureeExacte(sec) { // celle de l'original : heures, minutes et secondes, arrondies en dessous, sans les parts nulles
    const t = Math.floor(Math.round(Math.max(0, sec) * 100) / 100), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), r = t % 60;
    return [h && h + INSEC + 'h', m && m + INSEC + 'min', r && r + INSEC + 's'].filter(Boolean).join(' ');
  }
  function pct(x, d) {
    return fixe(Math.floor(x * 100 * Math.pow(10, d || 0) + 1e-6) / Math.pow(10, d || 0), d || 0) + INSEC + '%';
  }
  const F = { long, court, net, euros, argent, prix, duree, dureeExacte, pct, fixe, groupe, FINE, INSEC, NOMS };
  racine.TT = racine.TT || {};
  racine.TT.F = F;
  if (typeof module !== 'undefined' && module.exports) module.exports = F;
})(typeof globalThis !== 'undefined' ? globalThis : this);
