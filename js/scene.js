'use strict';
/* ===================================================================
   Scène : panorama de la base Kepler, dessiné au canvas.
   Le front de la tempête avance avec le temps : c'est le minuteur.
   Boucle requestAnimationFrame (MDN, « Anatomy of a video game »),
   limitée à ~30 images/s ; image fixe si l'utilisateur réduit les animations.
   =================================================================== */
const Scene = (() => {
  const WW = 1600, WH = 700, GY = 560, K = 2;
  let cv, ctx, W = 0, H = 0, dpr = 1, off = null, offKey = '';
  let raf = 0, last = 0, t = 0, running = false, frameCb = null;
  const st = { p: 0, mods: [0, 0, 0, 0, 0, 0], mode: 'title', mod: 0, launch: null, eff: {} };
  const cam = { x: 1000, y: 380, z: 1.15, tx: 1000, ty: 380, tz: 1.15 };
  const reduce = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  let parts = [], bolt = null, nextBolt = 4, flash = 0, smoke = [], rep = [];

  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
  function vnoise(seed) {
    const r = rng(seed), v = []; for (let i = 0; i < 512; i++) v.push(r());
    return (x) => { const i = Math.floor(x), f = x - i, a = v[((i % 512) + 512) % 512], b = v[(((i + 1) % 512) + 512) % 512], s = f * f * (3 - 2 * f); return a + (b - a) * s; };
  }
  const nz = vnoise(7), nz2 = vnoise(19), nz3 = vnoise(31), nzS = vnoise(53);
  const BEACON = [[240, 478], [450, 398], [665, 486], [1125, 444], [905, 482], [1467, 322]];

  /* ---------- monde statique (dessiné une fois dans un canvas hors écran) ---------- */
  function ridge(g, base, amp, sc, n, col) {
    g.beginPath(); g.moveTo(-10, WH);
    for (let x = -10; x <= WW + 10; x += 6) g.lineTo(x, base - amp * (0.65 * n(x * sc) + 0.35 * n(x * sc * 3.1 + 40)));
    g.lineTo(WW + 10, WH); g.closePath(); g.fillStyle = col; g.fill();
  }
  function box(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function drawWorld(g) {
    const sky = g.createLinearGradient(0, 0, 0, GY);
    sky.addColorStop(0, '#4a2f25'); sky.addColorStop(0.45, '#9c6544'); sky.addColorStop(0.85, '#d9a77c'); sky.addColorStop(1, '#e8c39c');
    g.fillStyle = sky; g.fillRect(0, 0, WW, WH);
    /* soleil couchant : disque blanc, auréole bleue (diffusion par la poussière martienne) */
    const sx = 1262, sy = 236;
    let rg = g.createRadialGradient(sx, sy, 0, sx, sy, 170);
    rg.addColorStop(0, 'rgba(205,225,250,.85)'); rg.addColorStop(0.12, 'rgba(150,190,240,.55)'); rg.addColorStop(0.45, 'rgba(130,165,215,.16)'); rg.addColorStop(1, 'rgba(130,165,215,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(sx, sy, 170, 0, 7); g.fill();
    g.fillStyle = '#fbfcff'; g.beginPath(); g.arc(sx, sy, 8, 0, 7); g.fill();
    /* Phobos */
    g.fillStyle = 'rgba(235,220,205,.55)'; g.beginPath(); g.ellipse(330, 120, 5, 3.6, -0.4, 0, 7); g.fill();
    ridge(g, 478, 70, 0.006, nz, '#bb8a68');
    ridge(g, 515, 48, 0.009, nz2, '#a26a49');
    ridge(g, 548, 26, 0.013, nz3, '#8d5638');
    const gr = g.createLinearGradient(0, GY - 20, 0, WH);
    gr.addColorStop(0, '#8a5236'); gr.addColorStop(0.4, '#76432c'); gr.addColorStop(1, '#4e2b1e');
    g.fillStyle = gr; g.fillRect(0, GY - 6, WW, WH - GY + 6);
    const r = rng(3);
    for (let i = 0; i < 260; i++) {
      const x = r() * WW, y = GY + Math.pow(r(), 1.6) * (WH - GY), s = 0.6 + (y - GY) / 30 * r();
      g.fillStyle = 'rgba(48,26,18,' + (0.25 + 0.4 * r()).toFixed(2) + ')'; g.beginPath(); g.ellipse(x, y, s * 2.2, s, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(214,160,120,.25)'; g.beginPath(); g.ellipse(x - s * 0.4, y - s * 0.45, s * 1.2, s * 0.4, 0, 0, 7); g.fill();
    }
    /* traces de rover */
    g.strokeStyle = 'rgba(60,32,22,.35)'; g.lineWidth = 1.2;
    for (const o of [0, 9]) { g.beginPath(); g.moveTo(0, 640 + o); g.bezierCurveTo(400, 600 + o, 700, 640 + o, 1050, 590 + o); g.bezierCurveTo(1200, 575 + o, 1350, 600 + o, 1600, 610 + o); g.stroke(); }
    const L = '#cfc6bd', M = '#9c928a', D = '#5d544e', SH = 'rgba(40,20,14,.35)';
    const shadow = (x, w) => { g.fillStyle = SH; g.beginPath(); g.ellipse(x, GY + 2, w, 5, 0, 0, 7); g.fill(); };
    /* Centrale Curie : générateur à radioisotope + panneaux solaires */
    shadow(170, 120);
    for (let k = 0; k < 3; k++) {
      const x0 = 95 + k * 38; box(g, x0 + 15, 528, 2, 32, D);
      g.fillStyle = '#26324a'; g.beginPath(); g.moveTo(x0, 528); g.lineTo(x0 + 34, 520); g.lineTo(x0 + 34, 534); g.lineTo(x0, 542); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(150,180,220,.35)'; g.lineWidth = 0.6; g.stroke();
    }
    box(g, 222, 500, 36, 60, M); box(g, 226, 500, 28, 60, L);
    for (let k = 0; k < 6; k++) { box(g, 212 - 0 * k, 504 + k * 9, 56, 3, D); }
    box(g, 230, 484, 20, 16, M); box(g, 238, 478, 4, 8, D);
    /* Transmissions Fresnel */
    shadow(450, 60); box(g, 420, 532, 62, 28, M); box(g, 424, 536, 54, 24, L);
    box(g, 447, 410, 6, 124, D);
    g.save(); g.translate(452, 420); g.rotate(-0.55);
    g.fillStyle = L; g.beginPath(); g.ellipse(0, 0, 34, 12, 0, Math.PI, 0); g.fill();
    g.fillStyle = M; g.beginPath(); g.ellipse(0, 0, 34, 4, 0, 0, 7); g.fill();
    g.strokeStyle = D; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-20, -2); g.lineTo(0, -26); g.lineTo(20, -2); g.stroke();
    g.restore();
    g.strokeStyle = D; g.lineWidth = 1; g.beginPath(); g.moveTo(450, 410); g.lineTo(420, 532); g.moveTo(450, 410); g.lineTo(482, 532); g.stroke();
    /* Support de vie Lavoisier : réservoirs */
    shadow(665, 70);
    const tank = (x, y, w, h) => { g.fillStyle = L; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x + h / 2, y + h * 0.62, w - h, h * 0.38); };
    box(g, 618, 545, 8, 15, D); box(g, 700, 545, 8, 15, D); tank(605, 518, 118, 28);
    box(g, 640, 516, 6, 4, D); box(g, 685, 516, 6, 4, D); tank(625, 490, 80, 26);
    box(g, 722, 528, 30, 4, M); box(g, 748, 528, 4, 32, M);
    /* Habitat Fourier : dôme */
    shadow(905, 110);
    box(g, 790, 530, 40, 30, M); box(g, 794, 534, 32, 26, L);
    g.fillStyle = L; g.beginPath(); g.ellipse(905, GY, 95, 74, 0, Math.PI, 0); g.fill();
    g.fillStyle = 'rgba(0,0,0,.13)'; g.beginPath(); g.ellipse(905, GY, 95, 74, 0, Math.PI * 1.5, 0); g.lineTo(905, GY); g.fill();
    g.strokeStyle = 'rgba(93,84,78,.55)'; g.lineWidth = 1;
    for (let k = 1; k < 5; k++) { g.beginPath(); g.ellipse(905, GY, 95 * k / 5, 74, 0, Math.PI, 0); g.stroke(); }
    g.beginPath(); g.ellipse(905, GY, 95, 30, 0, Math.PI, 0); g.stroke();
    box(g, 902, 480, 6, 8, D);
    /* Usine Sabatier */
    shadow(1125, 80);
    box(g, 1066, 516, 112, 44, M); box(g, 1070, 520, 104, 40, L);
    box(g, 1144, 448, 24, 70, M); box(g, 1148, 448, 16, 70, L);
    for (let k = 0; k < 4; k++) box(g, 1140, 458 + k * 15, 32, 2, D);
    box(g, 1090, 494, 7, 24, D); box(g, 1086, 490, 15, 5, D);
    g.strokeStyle = M; g.lineWidth = 4; g.beginPath(); g.moveTo(1178, 540); g.lineTo(1215, 540); g.lineTo(1215, 560); g.stroke();
    /* Pas de tir Newton : tour de lancement (la navette est dessinée à part) */
    shadow(1430, 90); box(g, 1372, 548, 112, 12, D); box(g, 1376, 548, 104, 5, M);
    box(g, 1460, 326, 4, 222, D); box(g, 1474, 326, 4, 222, D);
    g.strokeStyle = D; g.lineWidth = 1;
    for (let y = 330; y < 548; y += 14) { g.beginPath(); g.moveTo(1462, y); g.lineTo(1476, y + 14); g.moveTo(1476, y); g.lineTo(1462, y + 14); g.stroke(); }
    box(g, 1444, 390, 18, 3, D); box(g, 1444, 470, 18, 3, D);
  }
  function ensureWorld() {
    const key = 'w';
    if (off && offKey === key) return;
    off = document.createElement('canvas'); off.width = WW * K; off.height = WH * K;
    const g = off.getContext('2d'); g.scale(K, K); drawWorld(g); offKey = key;
  }

  /* ---------- éléments dynamiques ---------- */
  function rocket(g, lift, time) {
    const y0 = -lift;
    g.save(); g.translate(0, y0);
    if (st.launch) {
      const fl = 26 + 10 * Math.sin(time * 40) + 6 * Math.sin(time * 23);
      const fg = g.createLinearGradient(0, 548, 0, 548 + fl * 2);
      fg.addColorStop(0, 'rgba(255,250,230,1)'); fg.addColorStop(0.3, 'rgba(255,190,90,.95)'); fg.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = fg; g.beginPath(); g.moveTo(1421, 548); g.quadraticCurveTo(1430, 548 + fl * 2.4, 1439, 548); g.fill();
    }
    g.fillStyle = '#e9e4de'; g.beginPath(); g.roundRect(1418, 372, 24, 176, 3); g.fill();
    g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(1432, 372, 10, 176);
    g.fillStyle = '#e9e4de'; g.beginPath(); g.moveTo(1418, 374); g.quadraticCurveTo(1430, 322, 1442, 374); g.fill();
    g.fillStyle = '#b0552f'; g.fillRect(1418, 420, 24, 5);
    g.fillStyle = '#5d544e';
    g.beginPath(); g.moveTo(1418, 520); g.lineTo(1406, 548); g.lineTo(1418, 548); g.fill();
    g.beginPath(); g.moveTo(1442, 520); g.lineTo(1454, 548); g.lineTo(1442, 548); g.fill();
    g.fillStyle = '#2b2522'; g.fillRect(1423, 546, 14, 5);
    g.restore();
  }
  function stormFront() { return -140 + 1660 * st.p; }
  function drawStorm(g, time) {
    const fx = stormFront();
    if (fx < -130) return;
    const lg = g.createLinearGradient(fx - 420, 0, fx + 60, 0);
    lg.addColorStop(0, 'rgba(88,44,28,.96)'); lg.addColorStop(0.55, 'rgba(126,66,38,.9)'); lg.addColorStop(0.86, 'rgba(170,98,56,.62)'); lg.addColorStop(1, 'rgba(196,124,74,0)');
    g.fillStyle = lg; g.beginPath(); g.moveTo(-60, -600);
    for (let y = -600; y <= WH + 600; y += 12) {
      const e = 46 * nzS(y * 0.012 + time * 0.25) + 22 * Math.sin(y * 0.035 + time * 0.9) + 14 * nz(y * 0.05 - time * 0.6);
      g.lineTo(fx + e - (y < 200 ? Math.min(200 - y, 400) * 0.25 : 0), y);
    }
    g.lineTo(-60, WH + 600); g.closePath(); g.fill();
    /* volutes le long du front */
    for (let k = 0; k < 9; k++) {
      const y = 60 + k * 72 + 18 * Math.sin(time * 0.5 + k), x = fx - 30 + 26 * nz2(k * 3.3 + time * 0.35), r = 70 + 26 * nz3(k * 1.7 + time * 0.2);
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(160,92,54,.55)'); rg.addColorStop(1, 'rgba(160,92,54,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    if (bolt) {
      g.save(); g.strokeStyle = 'rgba(255,236,210,' + (0.9 * flash).toFixed(2) + ')'; g.lineWidth = 2.2; g.shadowColor = 'rgba(255,220,180,.9)'; g.shadowBlur = 14;
      g.beginPath(); bolt.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); g.restore();
    }
  }
  function makeBolt() {
    const fx = stormFront(), r = rng((t * 1000) | 0);
    let x = Math.max(-40, fx - 80 - r() * 260), y = 60 + r() * 80; const pts = [[x, y]];
    while (y < GY - 40 - r() * 80) { x += (r() - 0.5) * 40; y += 18 + r() * 26; pts.push([x, y]); }
    return pts;
  }
  function stepParticles(dt) {
    const fx = stormFront(), want = 90 + Math.round(170 * st.p);
    while (parts.length < want) parts.push(newPart(fx, true));
    for (const q of parts) { q.x += q.vx * dt; q.y += q.vy * dt + Math.sin(t * 2 + q.ph) * 0.15; if (q.x > WW + 40 || q.y > WH + 20 || q.y < -260) Object.assign(q, newPart(fx, false)); }
    if (parts.length > want) parts.length = want;
  }
  function newPart(fx, anywhere) {
    const ahead = Math.random() < 0.35;
    const x = anywhere ? Math.random() * WW : (ahead ? fx + Math.random() * 200 : -30 - Math.random() * 60);
    return { x: ahead && !anywhere ? x : x, y: -200 + Math.random() * (WH + 150), vx: 40 + Math.random() * 90 + 140 * st.p, vy: (Math.random() - 0.4) * 10, s: 0.6 + Math.random() * 1.6, a: 0.15 + Math.random() * 0.35, ph: Math.random() * 6 };
  }
  function drawParticles(g) {
    const fx = stormFront();
    for (const q of parts) {
      const dens = q.x < fx ? 1 : Math.max(0.25, 1 - (q.x - fx) / 900);
      g.strokeStyle = 'rgba(230,180,135,' + (q.a * dens).toFixed(3) + ')'; g.lineWidth = q.s;
      g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * 0.05, q.y - q.vy * 0.05); g.stroke();
    }
  }
  function drawBeacons(g, time) {
    st.mods.forEach((ok, i) => {
      const [x, y] = BEACON[i];
      const on = ok || (Math.sin(time * 4 + i) > -0.2);
      const c = ok ? '116,219,182' : '255,110,80';
      if (on) {
        const rg = g.createRadialGradient(x, y, 0, x, y, ok ? 14 : 18);
        rg.addColorStop(0, 'rgba(' + c + ',.95)'); rg.addColorStop(0.25, 'rgba(' + c + ',.55)'); rg.addColorStop(1, 'rgba(' + c + ',0)');
        g.fillStyle = rg; g.beginPath(); g.arc(x, y, 18, 0, 7); g.fill();
      }
      g.fillStyle = 'rgb(' + c + ')'; g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill();
    });
    /* hublots de l'habitat : chauds si l'habitat est rétabli ou si les radiateurs sont réglés */
    const warm = st.mods[4] || st.eff.warm ? 'rgba(255,214,150,.95)' : 'rgba(120,150,190,.55)';
    g.fillStyle = warm;
    for (let k = -3; k <= 3; k++) { g.beginPath(); g.ellipse(905 + k * 21, 536 - Math.abs(k) * 1.5, 4.5, 3, 0, 0, 7); g.fill(); }
  }

  /* ---------- réglages visibles : la valeur trouvée par l'équipe pilote un élément du décor ----------
     st.eff (fourni par ui.js) : sol, ant, o2, eta, warm, tower, chacun entre 0 et 1 (0 = appareil en défaut).
     Avec « réduire les animations », l'image est fixe mais montre le bon état. */
  function drawEffects(g, time) {
    const e = st.eff || {}, tm = reduce ? 0.6 : time;
    /* Centrale : panneaux solaires alimentés (capteur de jour réglé) */
    if (e.sol) {
      for (let k = 0; k < 3; k++) {
        const x0 = 95 + k * 38, a = 0.28 + (reduce ? 0 : 0.1 * Math.sin(tm * 2 + k));
        g.fillStyle = 'rgba(150,205,255,' + a.toFixed(3) + ')';
        g.beginPath(); g.moveTo(x0, 528); g.lineTo(x0 + 34, 520); g.lineTo(x0 + 34, 534); g.lineTo(x0, 542); g.closePath(); g.fill();
      }
    }
    /* Transmissions : l'antenne émet vers le Galilée ; la cadence suit la vitesse trouvée */
    if (e.ant) {
      const fx = 438.4, fy = 397.8, dir = Math.atan2(-0.85, -0.52), sp = 26 + 50 * e.ant;
      g.save(); g.lineWidth = 2.2; g.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        const r = (tm * sp + k * 22) % 88 + 6, a = 0.95 * (1 - r / 94);
        g.strokeStyle = 'rgba(143,189,240,' + a.toFixed(3) + ')';
        g.beginPath(); g.arc(fx, fy, r, dir - 0.42, dir + 0.42); g.stroke();
      }
      g.restore();
    }
    /* Support de vie : jauge du réservoir de dioxygène, remplie selon la quantité produite */
    if (e.o2) {
      const x = 638, y = 497, w = 54, hgt = 9;
      g.fillStyle = 'rgba(30,24,22,.75)'; g.fillRect(x, y, w, hgt);
      g.fillStyle = 'rgba(116,219,182,.95)'; g.fillRect(x + 1, y + 1, (w - 2) * e.o2, hgt - 2);
      g.strokeStyle = 'rgba(93,84,78,.9)'; g.lineWidth = 1; g.strokeRect(x, y, w, hgt);
      for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(x + w * k / 6, y); g.lineTo(x + w * k / 6, y + 3); g.stroke(); }
    }
    /* Usine : panache de la cheminée, d'autant plus dense que le rendement est élevé */
    if (e.eta) {
      const n = 4 + Math.round(10 * e.eta);
      for (let i = 0; i < n; i++) {
        const ph = ((tm * 0.22 + i / n) % 1), x = 1156 + ph * 70 + 6 * Math.sin(tm + i), y = 446 - ph * 130, r = 4 + ph * 18;
        g.fillStyle = 'rgba(236,226,214,' + ((1 - ph) * 0.45 * e.eta).toFixed(3) + ')';
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    }
    /* Pas de tir : feux de la tour allumés (ordinateur de vol réglé) */
    if (e.tower) {
      const blink = reduce || Math.sin(tm * 3) > -0.3;
      for (const y of [330, 400, 470]) {
        if (!blink && y === 330) continue;
        const rg = g.createRadialGradient(1469, y, 0, 1469, y, 12);
        rg.addColorStop(0, 'rgba(255,236,200,.95)'); rg.addColorStop(1, 'rgba(255,236,200,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(1469, y, 12, 0, 7); g.fill();
      }
      g.fillStyle = 'rgba(255,236,200,.08)'; g.beginPath(); g.moveTo(1466, 400); g.lineTo(1410, 548); g.lineTo(1452, 548); g.closePath(); g.fill();
    }
  }

  /* ---------- animation de réparation ----------
     Étincelles de soudure sur le bâtiment, puis onde verte partant de la balise.
     Module tout juste rétabli (big) : trois ondes plus larges et le bâtiment qui se rallume.
     Rien n'est animé si l'utilisateur réduit les animations : l'état final est déjà dessiné. */
  function addRepair(m, big) {
    const [x, y] = BEACON[m], sp = [];
    for (let i = 0; i < (big ? 40 : 26); i++) sp.push({ x: x + (Math.random() - 0.5) * 34, y: y + 18 + Math.random() * 36, vx: (Math.random() - 0.5) * 170, vy: -40 - Math.random() * 120, d: Math.random() * 1.1 });
    rep.push({ m, big, t0: t + 0.5, sp });
  }
  function drawRepair(g, time) {
    rep = rep.filter((r) => time - r.t0 < (r.big ? 3.4 : 2.6));
    for (const r of rep) {
      const a = time - r.t0, [x, y] = BEACON[r.m];
      if (a < 0) continue;
      g.save(); g.lineCap = 'round'; g.lineWidth = 1.4;
      for (const s of r.sp) {
        const tt = a - s.d;
        if (tt < 0 || tt > 0.6) continue;
        const px = s.x + s.vx * tt, py = s.y + s.vy * tt + 130 * tt * tt, al = 1 - tt / 0.6;
        g.strokeStyle = 'rgba(255,' + (200 + Math.round(40 * al)) + ',140,' + al.toFixed(3) + ')';
        g.beginPath(); g.moveTo(px, py); g.lineTo(px - s.vx * 0.025, py - (s.vy + 260 * tt) * 0.025); g.stroke();
      }
      if (a < 1.3) {
        const fl = 0.5 + 0.5 * Math.sin(a * 47), rg = g.createRadialGradient(x, y + 34, 0, x, y + 34, 16);
        rg.addColorStop(0, 'rgba(255,250,225,' + (0.85 * fl).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,220,150,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(x, y + 34, 16, 0, 7); g.fill();
      }
      g.lineWidth = 2.4;
      for (let k = 0; k < (r.big ? 3 : 1); k++) {
        const tt = a - 1.1 - k * 0.35;
        if (tt < 0 || tt > 1.4) continue;
        g.strokeStyle = 'rgba(116,219,182,' + (0.85 * (1 - tt / 1.4)).toFixed(3) + ')';
        g.beginPath(); g.arc(x, y, 6 + tt * (r.big ? 150 : 70), 0, 7); g.stroke();
      }
      if (r.big && a > 1.1) {
        const al = Math.min(1, (a - 1.1) * 2) * Math.max(0, 1 - (a - 1.6) / 1.8), rg = g.createRadialGradient(x, y + 40, 0, x, y + 40, 100);
        rg.addColorStop(0, 'rgba(116,219,182,' + (0.35 * al).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(116,219,182,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(x, y + 40, 100, 0, 7); g.fill();
      }
      g.restore();
    }
  }

  /* ---------- caméra ---------- */
  function base() { return Math.max(W / WW, H / WH * 0.75); }
  function scaleNow() { return base() * cam.z; }
  function clampCam(s) {
    const hw = W / (2 * s);
    /* vue d'un module : le panneau couvre la droite de l'écran ; on autorise la caméra à dépasser
       le bord droit du décor d'autant, pour que le pas de tir Newton ne soit pas caché sous le panneau */
    const extra = st.mode === 'room' && W > 900 ? Math.min(30 * 16 + 16, W * 0.5) / s : 0;
    cam.x = hw * 2 >= WW ? WW / 2 : Math.min(Math.max(cam.x, hw), WW - hw + extra);
  }
  function target() {
    const b = base();
    if (st.mode === 'room') {
      const m = MODS[st.mod]; cam.tz = 2.3; const ss = b * cam.tz;
      const panel = W > 900 ? Math.min(30 * 16 + 16, W * 0.5) : 0;
      cam.tx = m.x + panel / 2 / ss; cam.ty = GY - 0.22 * H / ss;
    } else if (st.mode === 'launch') {
      cam.tz = 1.6; const ss = b * cam.tz, lift = st.launch ? st.launch.lift : 0;
      cam.tx = 1400; cam.ty = lift > 0 ? 450 - lift : GY - 0.25 * H / ss;
    } else if (st.mode === 'title') {
      cam.tz = 1.3; cam.tx = 1050; cam.ty = GY - 0.3 * H / (b * cam.tz);
    } else { cam.tz = 1; cam.tx = 800; cam.ty = GY - 0.1 * H / b; }
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
    if (now - last < 31) { raf = requestAnimationFrame(frame); return; }
    last = now; t += dt;
    update(dt); draw();
    if (!reduce || st.launch) raf = requestAnimationFrame(frame);
  }
  function update(dt) {
    target();
    const k = reduce ? 1 : 1 - Math.pow(0.04, dt);
    cam.x += (cam.tx - cam.x) * k; cam.y += (cam.ty - cam.y) * (st.launch && st.launch.lift > 0 ? Math.max(k, 0.35) : k); cam.z += (cam.tz - cam.z) * k;
    stepParticles(dt);
    nextBolt -= dt; flash = Math.max(0, flash - dt * 3.2);
    if (flash <= 0) bolt = null;
    if (nextBolt <= 0 && st.p > 0.08) { bolt = makeBolt(); flash = 1; nextBolt = 3 + Math.random() * 6 / (0.3 + st.p); Sound.thunder(); }
    if (st.launch) {
      const L = st.launch; L.time += dt;
      const tt = Math.max(0, L.time - 1.2); L.lift = 0.5 * 26 * tt * tt * (1 + tt * 0.6);
      if (L.time < 4) for (let i = 0; i < 3; i++) smoke.push({ x: 1430 + (Math.random() - 0.5) * 30, y: 552, vx: (Math.random() - 0.5) * 120, vy: -Math.random() * 20, r: 8 + Math.random() * 10, a: 0.7 });
      if (!L.done && L.time > 7.5) { L.done = true; const cb = L.cb; setTimeout(cb, 0); }
    }
    for (const s of smoke) { s.x += s.vx * dt; s.y += s.vy * dt; s.r += 20 * dt; s.a -= 0.12 * dt; }
    smoke = smoke.filter((s) => s.a > 0);
  }
  function draw() {
    if (!W) return;
    ensureWorld();
    const s = scaleNow(); clampCam(s);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#4a2f25'; ctx.fillRect(0, 0, W, H);
    const gyS = (GY - cam.y) * s + H / 2; ctx.fillStyle = '#4e2b1e'; ctx.fillRect(0, gyS, W, H - gyS);
    ctx.setTransform(s * dpr, 0, 0, s * dpr, (W / 2 - cam.x * s) * dpr, (H / 2 - cam.y * s) * dpr);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, WW, WH);
    drawBeacons(ctx, t);
    drawEffects(ctx, t);
    drawRepair(ctx, t);
    rocket(ctx, st.launch ? st.launch.lift : 0, t);
    for (const sm of smoke) { ctx.fillStyle = 'rgba(205,170,140,' + sm.a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r, 0, 7); ctx.fill(); }
    drawStorm(ctx, t);
    drawParticles(ctx);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (st.p > 0) { ctx.fillStyle = 'rgba(60,26,14,' + (0.32 * st.p).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    if (flash > 0) { ctx.fillStyle = 'rgba(255,230,200,' + (0.1 * flash).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    const vg = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.8);
    vg.addColorStop(0, 'rgba(10,6,5,0)'); vg.addColorStop(1, 'rgba(10,6,5,.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    if (frameCb) frameCb();
  }
  function resize() {
    const r = cv.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    target(); cam.x = cam.tx; cam.y = cam.ty; cam.z = cam.tz; draw();
  }
  function kick() { if (running && !raf) { last = 0; raf = requestAnimationFrame(frame); } }

  return {
    mount(canvas) {
      cv = canvas; ctx = cv.getContext('2d');
      try { new ResizeObserver(resize).observe(cv); } catch (e) { window.addEventListener('resize', resize); }
      running = true; resize(); kick();
    },
    set(o) { Object.assign(st, o); if (reduce) { target(); cam.x = cam.tx; cam.y = cam.ty; cam.z = cam.tz; draw(); } },
    view(mode, mod) { st.mode = mode; if (mod != null) st.mod = mod; if (reduce) { target(); cam.x = cam.tx; cam.y = cam.ty; cam.z = cam.tz; draw(); } kick(); },
    project(wx, wy) { const s = scaleNow(); return { x: (wx - cam.x) * s + W / 2, y: (wy - cam.y) * s + H / 2 }; },
    onFrame(fn) { frameCb = fn; },
    pause(b) { running = !b; if (running) kick(); },
    launch(cb) { st.mode = 'launch'; st.launch = { time: 0, lift: 0, cb, done: false }; running = true; kick(); },
    reset() { st.launch = null; smoke = []; rep = []; },
    repair(m, big) { Sound.repair(big); if (reduce) return; addRepair(m, big); kick(); },
    redraw() { draw(); },
    get reduce() { return reduce; }
  };
})();

/* ---------- son (Web Audio, coupé par défaut) ---------- */
const Sound = (() => {
  let ac = null, wind = null, on = false;
  function init() {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      let b = 0; for (let i = 0; i < len; i++) { b = 0.98 * b + 0.02 * (Math.random() * 2 - 1); d[i] = b * 3.2; }
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
      const g = ac.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
      wind = { g, f };
    } catch (e) { ac = null; }
  }
  /* sons de réparation, calés sur l'animation de scene.js : soudure (0,5 s après l'appel, 1,2 s),
     puis remise sous tension (à 1,1 s), plus longue et plus haute quand le module entier est rétabli */
  let noiseBuf = null;
  function noise() {
    if (!noiseBuf) { const len = ac.sampleRate; noiseBuf = ac.createBuffer(1, len, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
    return noiseBuf;
  }
  function weld(t0, dur) {
    const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise(); s.loop = true; bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.9;
    g.gain.setValueAtTime(0.0001, t0);
    for (let t = t0; t < t0 + dur; t += 0.03 + 0.07 * Math.random()) {   /* crépitement : salves brèves et irrégulières */
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 + 0.12 * Math.random(), t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03 + 0.04 * Math.random());
    }
    s.connect(bp); bp.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + dur + 0.2);
  }
  function powerUp(t0, big) {
    const o = ac.createOscillator(), o2 = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain(), d = big ? 1.1 : 0.6;
    o.type = 'sawtooth'; o2.type = 'sine'; lp.type = 'lowpass'; lp.frequency.value = 900;
    o.frequency.setValueAtTime(70, t0); o.frequency.exponentialRampToValueAtTime(big ? 220 : 160, t0 + d);
    o2.frequency.setValueAtTime(140, t0); o2.frequency.exponentialRampToValueAtTime(big ? 440 : 320, t0 + d);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.08); g.gain.setValueAtTime(0.09, t0 + d); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.35);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(ac.destination);
    o.start(t0); o2.start(t0); o.stop(t0 + d + 0.4); o2.stop(t0 + d + 0.4);
  }
  function tone(freqs, dur, type) {
    if (!on || !ac) return;
    const t0 = ac.currentTime;
    freqs.forEach((fr, i) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'sine'; o.frequency.value = fr;
      g.gain.setValueAtTime(0.0001, t0 + i * dur); g.gain.exponentialRampToValueAtTime(0.12, t0 + i * dur + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + (i + 1) * dur);
      o.connect(g); g.connect(ac.destination); o.start(t0 + i * dur); o.stop(t0 + (i + 1) * dur + 0.05);
    });
  }
  return {
    toggle() { on = !on; if (on && !ac) init(); if (ac) { if (on) ac.resume(); wind && wind.g.gain.setTargetAtTime(on ? 0.05 : 0, ac.currentTime, 0.3); } return on; },
    level(p) { if (on && wind) { wind.g.gain.setTargetAtTime(0.04 + 0.16 * p, ac.currentTime, 1); wind.f.frequency.setTargetAtTime(380 + 500 * p, ac.currentTime, 1); } },
    ok() { tone([660, 880], 0.11); },
    no() { tone([300, 220], 0.14, 'triangle'); },
    fix() { tone([523, 659, 784], 0.12); },
    repair(big) { if (!on || !ac) return; try { const t0 = ac.currentTime; weld(t0 + 0.5, 1.2); powerUp(t0 + 1.1, big); } catch (e) { /* son indisponible */ } },
    thunder() { if (!on || !ac) return; const t0 = ac.currentTime, len = ac.sampleRate * 1.6, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { b = 0.995 * b + 0.005 * (Math.random() * 2 - 1); d[i] = b * 9 * Math.exp(-i / len * 3); } const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; g.gain.value = 0.25; s.connect(g); g.connect(ac.destination); s.start(t0); },
    get on() { return on; }
  };
})();
