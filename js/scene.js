/* La scène animée en haut de l'écran : l'atelier, la Terre, puis le cosmos.
   Tout est dessiné au canvas, sans image. La scène lit l'état de la partie, elle ne le modifie jamais. */
(function (racine) {
  'use strict';
  const TT = racine.TT, M = TT.M;
  const PI = Math.PI, sin = Math.sin, cos = Math.cos, L10 = x => Math.log10(Math.max(1, x));
  let cv, c, W = 0, H = 0, D = 1, haut = 0, T = 0, calme = false;
  let E = 1, WR = 0, HR = 0, hautR = 0, CP = 60; // échelle du dessin, puis mesures réelles en pixels CSS ; CP : hauteur du compteur ; W, H et haut sont les mesures à l'échelle
  let presse = 0, plie = 1, tour = 0, filX = 0, secousse = 0, planete = 0, issue = null, vueB = 0, voile = 0;
  let filAffiche = 1, sombre = null, surSombre = () => {}, bord = '#FFC83D'; // bord : couleur unie tout en haut de la scène, reprise autour de l'encoche
  const grains = [], textes = [], pile = { n: -1, cv: null };
  let etoiles = [], flotte = [], agrafes = [], decor = [];

  /* ---------- Trombone ---------- */
  const TROMBONE = (() => {
    const p = []; const arc = (x, y, r, a, b, n) => { for (let i = 1; i <= n; i++) { const t = a + (b - a) * i / n; p.push([x + r * cos(t), y + r * sin(t)]); } };
    p.push([0, 14], [0, 5]); arc(5, 5, 5, PI, 2 * PI, 26); p.push([10, 26]); arc(6, 26, 4, 0, PI, 22); p.push([2, 9]); arc(5, 9, 3, PI, 2 * PI, 20); p.push([8, 21]);
    let l = 0; const cum = [0]; for (let i = 1; i < p.length; i++) { l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); cum.push(l); }
    return { p, cum, l };
  })();
  function tracer(k, x, y, h, avance) { // trace le contour centré en (x, y), hauteur h, jusqu'à la fraction avance
    const e = h / 30, { p, cum, l } = TROMBONE, fin = l * (avance === undefined ? 1 : avance);
    k.beginPath(); k.moveTo(x + (p[0][0] - 5) * e, y + (p[0][1] - 15) * e);
    let q = p[0];
    for (let i = 1; i < p.length; i++) {
      if (cum[i] <= fin) { q = p[i]; k.lineTo(x + (q[0] - 5) * e, y + (q[1] - 15) * e); }
      else { const r = (fin - cum[i - 1]) / (cum[i] - cum[i - 1]); if (r > 0) { q = [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * r, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * r]; k.lineTo(x + (q[0] - 5) * e, y + (q[1] - 15) * e); } break; }
    }
    return [x + (q[0] - 5) * e, y + (q[1] - 15) * e];
  }
  function trombone(k, x, y, h, base, ombre, clair, avance) {
    const e = h / 30; k.lineCap = k.lineJoin = 'round';
    if (ombre) { k.strokeStyle = ombre; k.lineWidth = 1.7 * e; tracer(k, x + 0.45 * e, y + 0.6 * e, h, avance); k.stroke(); }
    k.strokeStyle = base; k.lineWidth = 1.5 * e; const bout = tracer(k, x, y, h, avance); k.stroke();
    if (clair) { k.strokeStyle = clair; k.lineWidth = 0.4 * e; tracer(k, x - 0.3 * e, y - 0.3 * e, h, avance); k.stroke(); }
    return bout;
  }
  const TEINTES = { acier: ['#A9B3BE', '#6E7986', '#F4F7FA'], rouge: ['#E5402B', '#A52A1A', '#FF9C8C'], bleu: ['#2456E6', '#163A9E', '#8FB0FF'], jaune: ['#FFD25E', '#C98F1C', '#FFF0BF'], blanc: ['#F7F4FF', '#8E7FB0', '#FFFFFF'] };
  const cache = {};
  function lutin(teinte, h, agrafe) { // image prête à l'emploi, dessinée une seule fois
    const cle = teinte + h + (agrafe ? 'a' : ''); if (cache[cle]) return cache[cle];
    const r = Math.min(4, D * Math.max(1, E)), t = Math.ceil(h * 1.35), x = document.createElement('canvas'); x.width = x.height = Math.ceil(t * r);
    const k = x.getContext('2d'); k.scale(r, r); const q = TEINTES[teinte];
    if (agrafe) {
      const w = h * 0.8, hh = h * 0.5; k.lineJoin = 'miter'; k.lineCap = 'butt';
      const forme = (dx, dy) => { k.beginPath(); k.moveTo(t / 2 - w / 2 + dx, t / 2 + hh / 2 + dy); k.lineTo(t / 2 - w / 2 + dx, t / 2 - hh / 2 + dy); k.lineTo(t / 2 + w / 2 + dx, t / 2 - hh / 2 + dy); k.lineTo(t / 2 + w / 2 + dx, t / 2 + hh / 2 + dy); };
      k.strokeStyle = q[1]; k.lineWidth = h * 0.16; forme(h * 0.04, h * 0.05); k.stroke(); k.strokeStyle = q[0]; k.lineWidth = h * 0.13; forme(0, 0); k.stroke();
    } else trombone(k, t / 2, t / 2, h, q[0], q[1], h > 16 ? q[2] : null);
    x.t = t; return cache[cle] = x;
  }
  function poser(im, x, y, a, e) { c.save(); c.translate(x, y); if (a) c.rotate(a); const t = im.t * (e || 1); c.drawImage(im, -t / 2, -t / 2, t, t); c.restore(); }

  /* ---------- Petits outils ---------- */
  const lerp = (a, b, t) => a + (b - a) * t;
  const borne = (x, a, b) => x < a ? a : x > b ? b : x;
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function mele(a, b, t) { const x = hex(a), y = hex(b); t = borne(t, 0, 1); return '#' + x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join(''); }
  function rect(x, y, w, h, coul, r) { c.fillStyle = coul; if (r) { c.beginPath(); rrect(c, x, y, w, h, r); c.fill(); } else c.fillRect(x, y, w, h); }
  function rrect(k, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); k.moveTo(x + r, y); k.arcTo(x + w, y, x + w, y + h, r); k.arcTo(x + w, y + h, x, y + h, r); k.arcTo(x, y + h, x, y, r); k.arcTo(x, y, x + w, y, r); k.closePath(); }
  function rond(x, y, r, coul) { c.fillStyle = coul; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 2 * PI); c.fill(); }
  function poly(coul, ...p) { c.fillStyle = coul; c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill(); }
  function hasard(n) { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }
  function luminance(h) { const q = hex(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]; } // luminance relative, celle des calculs de contraste
  // Voile du haut de la scène : le compteur reste lisible quel que soit le ciel, et ce qui passe derrière lui s'efface.
  function voiler(ciel, dt) {
    const l = luminance(ciel), b = l < (sombre ? 0.36 : 0.32); fondSombre(b); voile += ((b ? borne((l - 0.05) / 0.1, 0, 1) : 0) - voile) * Math.min(1, dt * 8);
    const y = haut + (CP + 26) / E, g = c.createLinearGradient(0, 0, 0, y), q = hex(mele(ciel, '#1D1230', voile * 0.72)), k = 'rgba(' + q.join(',') + ','; bord = mele(ciel, mele(ciel, '#1D1230', voile * 0.72), 0.82); g.addColorStop(0, k + '.82)'); g.addColorStop(borne((haut + (CP - 4) / E) / y, 0, 1), k + '.82)'); g.addColorStop(1, k + '0)'); c.fillStyle = g; c.fillRect(0, 0, W, y);
  }
  function fondSombre(b) { if (b !== sombre) { sombre = b; surSombre(b); } }

  /* ---------- Particules ---------- */
  function grain(o) { if (grains.length < (calme ? 14 : 70)) grains.push(Object.assign({ t: 0, vie: 1, x: 0, y: 0, vx: 0, vy: 0, g: 0, a: 0, va: 0, e: 1, sol: 1e9 }, o)); }
  function dessinerGrains(dt) {
    for (let i = grains.length - 1; i >= 0; i--) {
      const g = grains[i]; g.t += dt; g.vy += g.g * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.a += g.va * dt;
      if (g.t > g.vie || g.y > g.sol) { grains.splice(i, 1); continue; }
      c.globalAlpha = (g.t > g.vie * 0.7 ? 1 - (g.t - g.vie * 0.7) / (g.vie * 0.3) : 1) * (cote && g.x * E > cote ? 1 : borne((g.y * E - hautR - CP - 8) / 14, 0, 1)); // rien ne passe derrière le compteur
      if (g.im) poser(g.im, g.x, g.y, g.a, g.e); else rond(g.x, g.y, g.r * (g.gonfle ? 1 + g.t / g.vie * g.gonfle : 1), g.c);
      c.globalAlpha = 1;
    }
    for (let i = textes.length - 1; i >= 0; i--) {
      const x = textes[i]; x.t += dt; if (x.t > 0.8) { textes.splice(i, 1); continue; }
      c.globalAlpha = 1 - Math.max(0, x.t - 0.4) / 0.4; c.font = '700 ' + (x.s || 19) + 'px Gabarito, system-ui, sans-serif'; c.textAlign = 'center'; c.fillStyle = x.c || '#1E1B16';
      c.fillText(x.x, x.px, x.py - x.t * 46); c.globalAlpha = 1;
    }
  }

  const sousTexte = (x, y) => y < haut + (CP + 8) / E; // zone du compteur, gardée libre pour rester lisible

  /* ---------- Phase 1 : l'atelier ---------- */
  const sol1 = () => H - 18 / E;
  /* Deux mises en place : sur un téléphone tenu droit, la scène est basse et le compteur occupe une colonne à gauche de la machine (« cote », en pixels) ;
     dans une scène haute, le compteur est au-dessus. L'ensemble bobine, machine et boîte mesure ENS unités de large. */
  const ENS = 338; let cote = 0;
  function poste() { if (!cote) return { cx: W / 2, bx: Math.max(44, W * 0.135), ox: Math.min(W - 46, W * 0.865) }; const bx = cote / E + Math.max(0, W - cote / E - ENS) / 2 + 34; return { bx, cx: bx + 131, ox: bx + 263 }; }
  function atelier(s, dt) {
    const b = sol1(), { cx, bx, ox } = poste(), cap = M.capacite(s), plein = s.fil >= 1;
    fondSombre(false); bord = '#FFC83D';
    rect(0, 0, W, H, bord);
    rond(cx, b - 50, cote ? 104 : Math.min(W * 0.4, 150), '#FFD66B');
    // Presses XXL
    if (s.mega > 0) grosse(cx + Math.min(88, W * 0.225), b, 1, plein); if (s.mega > 4) grosse(cx - Math.min(86, W * 0.22), b, 0, plein);
    // Établi
    rect(0, b, W, H - b, '#E9980F'); rect(0, b, W, 5, '#F8B531'); rect(0, H - 3, W, 3, '#C77D08');
    // Bobine de fil
    const cible = borne(s.fil / s.bobineTaille, 0, 1.25); filAffiche += (cible - filAffiche) * Math.min(1, dt * 6);
    const by = b - 40;
    poly('#163A9E', [bx - 22, b], [bx - 4, by - 2], [bx + 4, by - 2], [bx + 22, b]); poly('#2456E6', [bx - 22, b], [bx - 4, by - 2], [bx - 1, by - 2], [bx - 12, b]);
    if (plein) tour += dt * (1.2 * (cap > 0 ? 1 + L10(cap) : 0) + presse * 9);
    rond(bx, by, 33, '#1B47C4');
    const rf = 11 + 18 * Math.min(1, filAffiche); rond(bx, by, rf, '#8D98A5');
    c.strokeStyle = '#C6CED6'; c.lineWidth = 1.4; for (let r = 12; r < rf; r += 3.6) { c.beginPath(); c.arc(bx, by, r, 0, 2 * PI); c.stroke(); }
    c.save(); c.translate(bx, by); c.rotate(tour); for (let i = 0; i < 3; i++) { c.rotate(PI * 2 / 3); rect(-2.5, -11, 5, 11, '#2456E6'); } c.restore(); rond(bx, by, 5, '#FFF3D0');
    const mx = cx - 70, my = b - 62; filX += dt * 30;
    if (plein) { c.strokeStyle = '#77828F'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(bx + 4, by - rf); c.quadraticCurveTo((bx + mx) / 2, by - rf - 8 + sin(T * 30) * (presse + (cap > 0 ? 0.4 : 0)) * 1.6, mx + 6, my); c.stroke(); }
    // Boîte et stock
    boite(s, ox, b);
    if (s.taps < 4 && !s.auto && !calme) { const k = (T * 0.8) % 1; c.globalAlpha = (1 - k) * 0.8; c.strokeStyle = '#FFFFFF'; c.lineWidth = 7 * (1 - k) + 1; c.beginPath(); c.arc(cx, b - 60, 62 + k * 46, 0, 2 * PI); c.stroke(); c.globalAlpha = 1; }
    // La grande plieuse
    const q = presse * (calme ? 0.4 : 1); c.save(); c.translate(cx, b); c.scale(1 + q * 0.035, 1 - q * 0.05);
    rect(-58, -10, 26, 12, '#5E150C', 3); rect(32, -10, 26, 12, '#5E150C', 3);
    // Manivelle
    c.save(); c.translate(64, -66); c.rotate(tour * 0.8 + q * 2); rect(-4, -4, 8, 27, '#5E150C', 4); rond(0, 23, 7, '#FFF3D0'); c.restore();
    rect(-68, -112, 136, 106, '#E5402B', 20);
    c.save(); c.beginPath(); rrect(c, -68, -112, 136, 106, 20); c.clip(); rect(38, -112, 40, 110, '#BF2F1D'); rect(-68, -22, 140, 20, '#A8281A'); rect(-56, -106, 84, 5, '#FF7F69', 3); c.restore();
    rect(-80, -70, 16, 16, '#5E150C', 3); rect(60, -40, 22, 12, '#5E150C', 3);
    rond(-8, -62, 41, '#8F2013'); rond(-8, -62, 36, '#FFF8E8');
    c.fillStyle = '#FFD9D1'; c.font = '700 11px Gabarito, system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('LEDOUX & FILS', -4, -11);
    const p = plie >= 1 ? 1 : plie; const bout = trombone(c, -8, -62, 54, plein || p < 1 ? '#8C98A6' : '#E3DCCB', plein || p < 1 ? '#5F6A77' : null, plein || p < 1 ? '#EEF2F6' : null, Math.max(0.02, p));
    if (p < 1) rond(bout[0], bout[1], 4.5, '#E5402B');
    c.restore();
    if (plie < 1) { plie += dt * 6.5; if (plie >= 1) tomber(); }
    else if (plein && cap > 0) { acc += dt * Math.min(5, 0.6 + L10(cap) * 1.1); if (acc >= 1) { acc = 0; plie = 0; } }
    // Ventes : des pièces s'envolent de la boîte
    if (s.rVente > 0.05 && s.stock > 0) { ventes += dt * Math.min(5, 0.5 + L10(s.rVente)); if (ventes >= 1) { ventes = 0; grain({ piece: 1, x: ox + (Math.random() - 0.5) * 34, y: b - 50, vy: -70, vx: (Math.random() - 0.5) * 12, vie: 0.9, r: 6, c: '#FFFFFF' }); } }
  }
  let acc = 0, ventes = 0;
  function tomber() {
    const b = sol1(), { cx, ox } = poste(), x = cx + 74, d = 0.55, im = lutin(Math.random() < 0.18 ? ['rouge', 'bleu'][Math.random() * 2 | 0] : 'acier', 20);
    grain({ im, x, y: b - 38, vx: (ox - x + (Math.random() - 0.5) * 30) / d, vy: -170, g: 560, va: 9 * (Math.random() - 0.5), a: Math.random() * 6, vie: d, sol: b - 28 });
  }
  function grosse(x, b, i, actif) {
    const q = actif && !calme ? Math.max(0, sin(T * 3.2 + i * 1.9)) : 0.2;
    rect(x - 23, b - 104, 46, 104, '#1B47C4', 7); rect(x + 9, b - 104, 14, 104, '#163A9E', 5); rect(x - 15, b - 78, 30, 60, '#0F2A78', 4);
    rect(x - 4, b - 78, 8, 14 + q * 20, '#C6CED6'); rect(x - 13, b - 66 + q * 20, 26, 10, '#F4F7FA', 2); rect(x - 13, b - 26, 26, 6, '#8D98A5', 1);
  }
  function boite(s, x, b) {
    const n = s.stock < 1 ? 0 : Math.min(70, Math.round(2 + 9.5 * L10(s.stock)));
    if (pile.n !== n) { // le tas n'est redessiné que lorsqu'il change
      pile.n = n; const k = pile.cv = pile.cv || document.createElement('canvas'), r = Math.min(4, D * Math.max(1, E)); k.width = 110 * r; k.height = 90 * r; const g = k.getContext('2d'); g.scale(r, r);
      for (let i = 0; i < n; i++) {
        const etage = Math.sqrt(i / 70), a = hasard(i * 3 + 1), px = 55 + (a - 0.5) * 66 * (1 - etage * 0.75), py = 82 - etage * 50 - hasard(i * 7) * 5;
        const im = lutin(hasard(i * 5) < 0.12 ? 'rouge' : hasard(i * 5) < 0.2 ? 'bleu' : 'acier', 20); g.save(); g.translate(px, py); g.rotate(hasard(i * 11) * 6.3); g.drawImage(im, -im.t / 2, -im.t / 2, im.t, im.t); g.restore();
      }
    }
    rect(x - 38, b - 34, 76, 34, '#7A4A1F', 2);
    if (n) c.drawImage(pile.cv, x - 55, b - 98, 110, 90);
    rect(x - 40, b - 30, 80, 30, '#C98645', 2); rect(x + 18, b - 30, 22, 30, '#AE6F33', 2); rect(x - 40, b - 30, 80, 4, '#DFA064', 1);
    rect(x - 25, b - 20, 38, 13, '#FFF8E8', 2); trombone(c, x - 6, b - 13.5, 9, '#E5402B');
  }

  /* ---------- Phase 2 : la Terre ---------- */
  function semer() {
    decor = []; for (let i = 0; i < 34; i++) decor.push({ k: 'arbre', o: (hasard(i + 1) - 0.5) * 460, h: 15 + hasard(i * 3) * 14, r: hasard(i * 9) });
    for (let i = 0; i < 7; i++) decor.push({ k: 'maison', o: (hasard(i * 13 + 5) - 0.5) * 420, h: 11 + hasard(i) * 5, r: 0.25 + hasard(i * 17) * 0.5 });
    for (let i = 0; i < 9; i++) decor.push({ k: 'usine', o: [-60, 78, -138, 150, 8, -100, 112, -176, 184][i], i });
    for (let i = 0; i < 12; i++) decor.push({ k: 'panneau', o: [40, -30, 58, -84, 128, -118, 96, -156, 166, -14, 22, -196][i], i });
  }
  function terre(s, dt) {
    const Z = s.terre, reste = (Z.matiere + Z.brut + s.fil) / M.C.TERRE, p = borne((L10(s.clips) - 8.4) / 19.3, 0, 1);
    const cible = 1 - Math.cbrt(borne(reste, 0, 1)); planete += (cible - planete) * Math.min(1, dt * 1.2);
    const z = planete;
    const zone = H - haut, base = H - 62;
    const ciel = mele('#8FD8F4', '#1D1230', borne(z * 1.6, 0, 1));
    rect(0, 0, W, H, ciel);
    const nuit = borne(z * 1.6, 0, 1);
    if (nuit > 0.25) { c.globalAlpha = borne((nuit - 0.25) * 1.4, 0, 1); for (let i = 0; i < 46; i++) { const e = etoiles[i]; if (sousTexte(e.x * W, e.y * H)) continue; rond(e.x * W, e.y * H, e.r, '#FFF3D0'); } c.globalAlpha = 1; }
    // Soleil
    const sx = W * 0.8, sy = Math.min(base - 46, haut + (CP + 30) / E); rond(sx, sy, 27, mele('#FFE08A', ciel, z)); rond(sx, sy, 20, '#FFF3C4');
    // Relief lointain, qui s'aplatit
    const plat = 1 - borne(p * 1.15, 0, 1), vert = mele(mele('#46AD62', '#C9913F', p * 1.7), '#98A2AD', (p - 0.55) * 2.4);
    if (z < 0.5) { const e = 1 - z * 2; [[0.1, 74, 170, 0.45], [0.52, 96, 220, 0.4], [0.93, 68, 170, 0.45]].forEach(m => { const h = m[1] * (0.25 + 0.75 * plat) * e; poly(mele(vert, ciel, 0.55 + z), [W * m[0] - m[2] / 1.6, base + 24], [W * m[0], base - h], [W * m[0] + m[2] / 1.6, base + 24]); if (plat > 0.35) poly(mele('#FFFFFF', ciel, 0.3 + z), [W * m[0] - h * 0.21, base - h * 0.78], [W * m[0], base - h], [W * m[0] + h * 0.21, base - h * 0.78]); }); }
    // La planète : un très grand cercle qui rétrécit quand la matière s'épuise
    const cx = W / 2, R = lerp(760, 0, Math.pow(z, 0.8)), cy = Math.max(lerp(base, haut + (CP + 40) / E, Math.min(1, z * 3)) + R, haut + zone * 0.68), ech = lerp(1, 0.45, Math.min(1, z * 1.3));
    if (R > 1) {
      rond(cx, cy, R, vert); c.save(); c.beginPath(); c.arc(cx, cy, R, 0, 2 * PI); c.clip();
      rond(cx + R * 0.02, cy + Math.min(20, R * 0.2), R, mele(vert, '#1D1230', 0.16)); rond(cx + R * 0.04, cy + Math.min(48, R * 0.5), R, mele(vert, '#1D1230', 0.3));
      const nC = Math.round(borne((p - 0.5) * 2.2, 0, 1) * 90), prof = Math.min(R, 110); // la croûte se couvre de trombones
      for (let i = 0; i < nC; i++) { const an = (hasard(i * 3 + 2) - 0.5) * Math.min(2 * PI, (W + 30) / R), rr = R - 4 - hasard(i * 5) * prof; poser(lutin(i % 11 ? 'acier' : 'rouge', 17), cx + sin(an) * rr, cy - cos(an) * rr, i * 1.7); }
      c.restore();
      const f = Math.min(1, s.terre.perf) * (0.4 + 0.3 * M.ardeur(s)), nU = Math.min(9, Math.ceil(L10(Z.n.usi) * 3.6)), nS = Math.min(12, Math.ceil(L10(Z.n.sol) * 5)), nArbre = Math.round(34 * plat * plat), nMaison = p < 0.35 ? 7 : p < 0.5 ? 3 : 0;
      let iA = 0, iM = 0;
      decor.forEach(d => {
        if (d.k === 'arbre' && iA++ >= nArbre || d.k === 'maison' && iM++ >= nMaison || d.k === 'usine' && d.i >= nU || d.k === 'panneau' && d.i >= nS) return;
        const an = d.o / R; if (Math.abs(an) > PI) return;
        c.save(); c.translate(cx + sin(an) * R, cy - cos(an) * R); c.rotate(an); c.scale(ech, ech);
        if (d.k === 'arbre') { rect(-1.5, -5, 3, 7, '#6B4423'); rond(0, -d.h * 0.62, d.h * 0.42, '#2B8A48'); rond(-d.h * 0.1, -d.h * 0.72, d.h * 0.27, '#4DBB6C'); }
        else if (d.k === 'maison') { rect(-8, -d.h, 16, d.h + 2, '#FFF3D0'); poly('#E5402B', [-11, -d.h], [0, -d.h - 9], [11, -d.h]); rect(-2.5, -7, 5, 8, nuit > 0.5 ? '#FFD25E' : '#5E150C'); }
        else if (d.k === 'panneau') { rect(-1.5, -8, 3, 9, '#4B5563'); c.save(); c.translate(0, -10); c.rotate(-0.42); rect(-13, -3, 26, 6, '#1B47C4', 1); rect(-13, -3, 26, 2, '#8FB0FF', 1); c.restore(); }
        else {
          rect(-17, -20, 34, 22, '#E5402B', 2); rect(7, -20, 10, 22, '#BF2F1D', 1); poly('#BF2F1D', [-17, -20], [-17, -27], [-6, -20]); poly('#BF2F1D', [-6, -20], [-6, -27], [5, -20]);
          rect(8, -38, 7, 20, '#8F2013'); rect(-12, -13, 5, 5, '#FFE08A'); rect(-3, -13, 5, 5, '#FFE08A');
          if (f > 0.15 && s.fil + Z.brut + Z.matiere > 0 && !calme && Math.random() < dt * (0.7 + p)) { const ox = cx + sin(an) * R + cos(an) * 11 * ech, oy = cy - cos(an) * R - 38 * ech; grain({ im: lutin('acier', 14), x: ox, y: oy, vx: (W / 2 - ox) * 0.12 + sin(an) * 20, vy: -46 - Math.random() * 30, a: Math.random() * 6, va: 2, vie: 1.7, e: ech + 0.2 }); }
        }
        c.restore();
      });
      // Drones : extracteurs (rayon jaune) et tréfileuses (fil d'acier)
      const nE = Math.min(12, Math.ceil(L10(Z.n.ext) * 4.6)), nT = Math.min(12, Math.ceil(L10(Z.n.tre) * 4.6));
      if (Z.matiere > 0) for (let i = 0; i < nE + nT; i++) {
        const ext = i < nE, k = i * 2.4, o = sin(T * (0.13 + hasard(i) * 0.12) * (0.3 + f) + k) * (W * 0.52), al = (44 + 26 * hasard(i * 3) + sin(T * 1.6 + k) * 5) * lerp(1, 0.62, z), an = borne(o / Math.max(R, 60), -PI, PI);
        const gx = cx + sin(an) * R, gy = cy - cos(an) * R, dx = cx + sin(an) * (R + al), dy = cy - cos(an) * (R + al);
        c.lineWidth = ext ? 3 : 1.6; c.strokeStyle = ext ? '#FFD25E' : '#DCE3EA'; c.globalAlpha = ext ? 0.35 + 0.4 * Math.abs(sin(T * 4 + k)) : 0.9; c.beginPath(); c.moveTo(dx, dy); if (ext) c.lineTo(gx, gy); else c.quadraticCurveTo(dx + sin(T * 3 + k) * 14, (dy + gy) / 2, gx + sin(T * 2 + k) * 8, gy); c.stroke(); c.globalAlpha = 1;
        c.save(); c.translate(dx, dy); c.rotate(an); c.scale(ech, ech); rect(-9, -5, 18, 9, ext ? '#1E1B16' : '#2456E6', 4); rect(-15, -8, 11, 2.4, '#F4F7FA', 1); rect(4, -8, 11, 2.4, '#F4F7FA', 1); rond(0, 0, 2.4, '#FFD25E'); c.restore();
      }
    }
    // Anneau de trombones autour de ce qui reste
    if (R < 150) { const n = Math.round(borne((150 - R) / 110, 0, 1) * 54); for (let i = 0; i < n; i++) { const a2 = i / 54 * 2 * PI + T * 0.12, rr = 96 + hasard(i) * 46; poser(lutin('acier', 14), cx + cos(a2) * rr * (W < 360 ? 0.9 : 1.15), haut + zone * 0.68 + sin(a2) * rr * 0.36, a2 * 3 + i); } }
    dessinerGrains(dt); voiler(ciel, dt); // les trombones qui s'envolent s'effacent derrière le compteur
  }

  /* ---------- Phase 3 : le cosmos ---------- */
  function cosmos(s, dt) {
    const K = s.cosmos, p = borne(L10(K.explore) / L10(M.C.UNIVERS), 0, 1), zone = H - haut, cy = haut + zone * 0.6;
    fondSombre(true); bord = '#1D1230'; rect(0, 0, W, H, bord);
    rond(W * 0.12, H * 0.95, W * 0.5, '#251840'); rond(W * 0.98, H * 0.25, W * 0.36, '#2A1A45'); rond(W * 0.9, H * 0.18, W * 0.2, '#332052');
    const yb = haut + CP / E, g = c.createLinearGradient(0, 0, 0, yb); g.addColorStop(0, bord); g.addColorStop(borne((haut + 6 / E) / yb, 0, 1), bord); g.addColorStop(1, 'rgba(29,18,48,0)'); c.fillStyle = g; c.fillRect(0, 0, W, yb); // les nébuleuses s'effacent vers le haut : aucune couture sous l'encoche
    const conv = Math.pow(p, 1.6) * etoiles.length;
    etoiles.forEach((e, i) => {
      const x = ((e.x + T * 0.0016 * e.r) % 1) * W, y = e.y * H; if (sousTexte(x, y)) return;
      if (i < conv) poser(lutin(i % 9 === 0 ? 'jaune' : 'blanc', 9), x, y, e.a + T * 0.2); else { c.globalAlpha = 0.55 + 0.45 * sin(T * 1.4 + i); rond(x, y, e.r, '#FFF3D0'); c.globalAlpha = 1; }
    });
    // Trois mondes, pliés l'un après l'autre
    [[0.15, 0.44, 21, '#FF7A5C', '#C9503A', 0.3], [0.84, 0.74, 30, '#5EC8B4', '#3C9382', 0.55], [0.62, 0.36, 13, '#FFD25E', '#CF9E2C', 0.8]].forEach((m, i) => {
      const x = W * m[0] + sin(T * 0.1 + i) * 4, y = Math.max(haut + zone * m[1] + 14, haut + (CP + 8) / E + m[2]), fini = p >= m[5];
      if (!fini) { rond(x, y, m[2], m[3]); c.save(); c.beginPath(); c.arc(x, y, m[2], 0, 2 * PI); c.clip(); rond(x + m[2] * 0.5, y + m[2] * 0.45, m[2] * 1.05, m[4]); c.restore(); }
      else for (let k = 0; k < 14; k++) { const a = k * 2.4 + T * 0.15, r = m[2] * Math.sqrt(k / 14); poser(lutin('acier', 14), x + cos(a) * r, y + sin(a) * r, a * 2); }
    });
    // La flotte
    const n = K.N < 1 ? 0 : Math.min(calme ? 26 : 74, Math.round(2 + 1.9 * L10(K.N)));
    while (flotte.length < n) flotte.push({ x: W / 2, y: cy, a: 0, k: flotte.length, f: 0 });
    flotte.length = n;
    const cbt = K.A >= 1000, B = M.bataille(s), sous = (CP + 10) / E, fl = 1 - vueB; vueB = borne(vueB + (B ? dt : -dt) * 3, 0, 1); const cyF = haut + (sous + zone - 12 / E) / 2, hF = Math.max(20, (zone - 12 / E - sous) / 2); // la flotte reste entre le compteur et le bas
    flotte.forEach((v, i) => {
      const w = 0.22 + hasard(i) * 0.2, R1 = W * (0.12 + 0.3 * hasard(i * 3)), R2 = hF * (0.3 + 0.7 * hasard(i * 7));
      const tx = W * (cbt ? 0.4 : 0.5) + cos(T * w + i * 2.4) * R1, ty = cyF + sin(T * w * 1.3 + i * 1.7) * R2, dx = tx - v.x, dy = ty - v.y;
      v.x += dx * Math.min(1, dt * 1.6); v.y += dy * Math.min(1, dt * 1.6); const but = Math.atan2(dy, dx) + PI / 2; v.a += Math.atan2(sin(but - v.a), cos(but - v.a)) * Math.min(1, dt * 4);
      c.globalAlpha = lerp(0.25, 1, fl); poser(lutin(i % 7 === 0 ? 'jaune' : 'blanc', i % 3 ? 17 : 21), v.x, v.y, v.a); c.globalAlpha = 1;
    });
    // Les agrafeurs
    const nA = !cbt || K.N <= 0 ? (cbt ? 12 : 0) : Math.min(32, Math.max(3, Math.round(34 + 4.5 * Math.log10(K.A / (K.A + K.N)))));
    while (agrafes.length < nA) agrafes.push({ x: W + 30, y: cy, k: agrafes.length });
    agrafes.length = nA;
    agrafes.forEach((v, i) => {
      const tx = W * 0.8 + cos(T * 0.5 + i * 2.1) * W * 0.16, ty = Math.max(haut + (CP + 14) / E, cy + sin(T * 0.6 + i * 1.3) * zone * 0.26);
      v.x += (tx - v.x) * Math.min(1, dt * 1.3); v.y += (ty - v.y) * Math.min(1, dt * 1.3); c.globalAlpha = lerp(0.25, 1, fl); poser(lutin('rouge', 17, true), v.x, v.y, sin(T * 1.5 + i) * 0.7); c.globalAlpha = 1;
    });
    if (B) bataille(s, B, haut + sous, haut + zone - 8 / E);
    if (issue && (issue.t -= dt) > 0) { c.globalAlpha = Math.min(1, issue.t * 2); c.font = '800 ' + 19 / E + 'px Gabarito, system-ui, sans-serif'; c.textAlign = 'center'; c.fillStyle = issue.c; c.fillText(issue.x, W / 2, haut + (sous + zone) / 2); c.globalAlpha = 1; }
  }
  function bataille(s, B, y0, y1) { // les vaisseaux du moteur, à leur vraie place
    const ex = (W - 24) / M.BL, ey = Math.max(10, y1 - y0 - 12) / M.BH, n = B.l.length, h = n > 240 ? 9 : n > 90 ? 11 : 14, a = lutin('blanc', h), b = lutin('rouge', h, true); c.globalAlpha = vueB;
    for (const v of B.l) {
      const x = 12 + v.x * ex, y = y0 + 6 + v.y * ey;
      if (v.ok) poser(v.c ? b : a, x, y, Math.atan2(v.vy, v.vx) + PI / 2); else if (v.mort < 14) { c.globalAlpha = vueB * (1 - v.mort / 14); rond(x, y, 2 + v.mort * 0.45, v.c ? '#FF7A5C' : '#FFD25E'); c.globalAlpha = vueB; }
    }
    c.font = '700 ' + 13 / E + 'px Figtree, system-ui, sans-serif'; c.textAlign = 'right'; const nom = B.nom, l = Math.min(c.measureText(nom).width, W - 28 / E); rect(W - l - 22 / E, y1 - 12 / E, l + 16 / E, 18 / E, 'rgba(29,18,48,.78)', 6 / E); c.fillStyle = '#DCD0EE'; c.fillText(nom, W - 14 / E, y1 + 2 / E, W - 28 / E); c.globalAlpha = 1;
  }

  /* ---------- Fin : le vide, puis les derniers trombones ---------- */
  let finale = 1;
  function vide(s, dt) {
    fondSombre(false); bord = '#FFFFFF'; rect(0, 0, W, H, bord); const cy = haut + (H - haut) * 0.62, h = Math.min(150, (H - haut) * 0.5);
    if (finale < 1) finale = Math.min(1, finale + dt * 3.2);
    const fait = s.fin === 18; if (fait || finale < 1) trombone(c, W / 2, cy, h, '#8C98A6', '#5F6A77', '#EEF2F6', fait ? 1 : finale); else trombone(c, W / 2, cy, h, '#E9EBEE');
  }

  /* ---------- Boucle ---------- */
  function cadrer(s) { // choisit l'échelle pour que le décor remplisse la scène sans passer sous le compteur
    const z = HR - hautR; let e = 1; if (s.phase !== 1) cote = 0;
    if (s.fin >= 14) e = 1; else if (s.phase === 1) { const col = WR < 350 ? 164 : 178, a = Math.min((z - 24) / 114, (WR - col - 4) / ENS), b = Math.min((z - CP - 24) / 114, WR / 335); cote = a > b ? col : 0; e = borne(Math.max(a, b), 0.25, 2.2); } else if (s.phase === 2) e = borne(Math.min(z / 290, WR / 300), 0.55, 2); else e = borne(Math.min(z / 290, WR / 390), 0.6, 1.5);
    if (Math.abs(e - E) > 0.01) { E = e; for (const k in cache) delete cache[k]; pile.n = -1; }
    W = WR / E; H = HR / E; haut = hautR / E;
  }
  function dessiner(s, dt) {
    if (!c || !WR || !HR) return;
    T += calme ? dt * 0.35 : dt; dt = Math.min(dt, 0.1);
    cadrer(s); c.setTransform(D * E, 0, 0, D * E, 0, 0); c.clearRect(0, 0, W, H);
    presse = Math.max(0, presse - dt * 7);
    if (secousse > 0 && !calme) { secousse -= dt; c.translate((Math.random() - 0.5) * 7 * secousse, (Math.random() - 0.5) * 7 * secousse); }
    if (s.fin >= 14) vide(s, dt); else if (s.phase === 1) atelier(s, dt); else if (s.phase === 2) terre(s, dt); else cosmos(s, dt);
    if (s.phase !== 2 || s.fin >= 14) dessinerGrains(dt);
    if (s.phase === 2 && s.collier > 0.01) { // coup de collier : la jauge monte à chaque appui et retombe seule
      const w = Math.min(150, W * 0.4), y = H - 14, trait = (l, coul) => { c.strokeStyle = coul; c.beginPath(); c.moveTo(W / 2 - w / 2, y); c.lineTo(W / 2 - w / 2 + l, y); c.stroke(); }; c.lineWidth = 4; c.lineCap = 'round'; trait(w, 'rgba(255,255,255,.35)'); trait(w * s.collier, '#FFD25E');
    }
  }
  function toucher(s, x, y, n) { // retour visuel d'un appui
    x /= E; y /= E;
    if (s.fin >= 14) { if (n > 0) finale = 0; return; }
    if (s.phase === 1) { presse = 1; if (n > 0) { if (plie >= 1 || plie > 0.45) plie = 0.05; if (textes.length < 9) textes.push({ x: '+' + TT.F.court(n), px: borne(x, cote ? cote / E + 20 : 30, W - 30), py: Math.max(haut + (cote ? 40 : (CP + 10) / E), y - 14), t: 0 }); } else secousse = 0.25; }
    else { rondeOnde(x, y); }
  }
  function rondeOnde(x, y) { grain({ x, y, r: 6, c: 'rgba(255,255,255,.45)', vie: 0.35, gonfle: 3.4 }); for (let i = 0; i < (calme ? 0 : 3); i++) grain({ im: lutin('jaune', 14), x, y, vx: (Math.random() - 0.5) * 160, vy: -60 - Math.random() * 90, g: 260, va: 7, vie: 0.7 }); }
  function evenement(e, s) {
    if (e.type === 'bataille') issue = { t: 1.4, x: (e.gagne ? 'Victoire' : 'Défaite') + (e.h ? ' : honneur ' + (e.h > 0 ? '+' : '−') + Math.abs(e.h) : ''), c: e.gagne ? '#7FE0A6' : '#FF8B70' };
    if (e.type === 'demonte' && e.quoi === 'flotte') { flotte = []; agrafes = []; }
    if (e.type === 'phase') { planete = 0; issue = null; flotte = []; agrafes = []; grains.length = 0; secousse = 0.8; }
    if (e.type === 'sonde') grain({ im: lutin('blanc', 21), x: W / 2, y: H, vy: -320, vie: 0.9 });
    if (e.type === 'confiance' || e.type === 'don') { for (let i = 0; i < (calme ? 2 : 9); i++) grain({ im: lutin(['rouge', 'bleu', 'jaune'][i % 3], 17), x: (s.phase === 1 ? poste().cx : W / 2) + (Math.random() - 0.5) * 120, y: H - 120, vx: (Math.random() - 0.5) * 220, vy: -130 - Math.random() * 130, g: 330, va: 8, a: i, vie: 1.1 }); }
    if (e.type === 'terreFinie' || e.type === 'univers') secousse = 0.8;
  }
  function taille() {
    if (!cv) return; // appelée aussi au changement de mode, avant le premier dessin
    const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
    const d = Math.min(3, racine.devicePixelRatio || 1); if (r.width === WR && r.height === HR && d === D) return;
    if (d !== D) for (const k in cache) delete cache[k];
    WR = r.width; HR = r.height; D = d; cv.width = Math.round(WR * D); cv.height = Math.round(HR * D); pile.n = -1;
  }
  function demarrer(canvas, options) {
    cv = canvas; c = cv.getContext('2d'); surSombre = options.surSombre || surSombre;
    const mq = racine.matchMedia && racine.matchMedia('(prefers-reduced-motion: reduce)'); if (mq) { calme = mq.matches; if (mq.addEventListener) mq.addEventListener('change', e => { calme = e.matches; }); }
    etoiles = []; for (let i = 0; i < 90; i++) etoiles.push({ x: hasard(i * 2 + 1), y: hasard(i * 5 + 2), r: 0.8 + hasard(i * 7) * 1.4, a: hasard(i) * 6 });
    semer(); taille();
    if (racine.ResizeObserver) { const ro = new ResizeObserver(taille); ro.observe(cv); } else racine.addEventListener('resize', taille);
  }
  function reinit() { planete = 0; issue = null; vueB = 0; grains.length = textes.length = 0; flotte = []; agrafes = []; plie = finale = 1; pile.n = -1; sombre = null; }
  TT.Scene = { cote: () => cote, bord: () => bord, demarrer, dessiner, toucher, evenement, taille, reinit, trombone, marge: (h, fin) => { hautR = h; if (fin > h) CP = fin - h; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
