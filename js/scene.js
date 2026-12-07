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
  const REF_BEACON = [[240, 478], [450, 398], [665, 486], [1125, 444], [905, 482], [1467, 322]];   /* balises, dans le dessin de référence de chaque module */

  /* ---------- décor photographique ----------
     Paysage réel : panorama du rover Curiosity aux « Murray Buttes », cratère Gale (NASA/JPL-Caltech/MSSS,
     PIA20765, domaine public), ciel retiré et étalonné en tons chauds (img/mars-murray-buttes.webp).
     Le fichier est dans le dépôt : le jeu marche hors ligne. Sans lui, le décor dessiné d'origine est utilisé. */
  const TERRAIN_SRC = 'img/mars-murray-buttes.webp', TY = 450;   /* horizon de la photo (ligne 78) en HZ = 528 */
  /* graphismes : « élevés » (photo de Mars, modules réalistes, décollage en 3D) ou « légers » (décor dessiné d'origine,
     décollage en 2D : pour les ordinateurs modestes du lycée). Choix fait dans le bandeau, gardé d'une partie à l'autre. */
  const GFX_KEY = 'tsm-graphismes', GFX_AUTO = 'tsm-graphismes-auto';
  /* choix automatique, tant que l'équipe n'a rien choisi : graphismes légers d'emblée sur un ordinateur très modeste
     (2 cœurs ou 2 Go de mémoire au plus, quand le navigateur l'indique), ou si une partie précédente a dû y passer ;
     sinon graphismes élevés, puis passage aux légers si le dessin reste trop lent (voir measure). Le choix de l'équipe
     (boutons du bandeau) est gardé et l'emporte toujours. */
  let gfxChosen = (() => { try { const v = localStorage.getItem(GFX_KEY); return v === 'low' || v === 'high' ? v : ''; } catch (e) { return ''; } })();
  let gfxAuto = '', gfxAutoCb = null;
  let gfx = gfxChosen || (() => {
    try { if (localStorage.getItem(GFX_AUTO) === 'low') { gfxAuto = 'avant'; return 'low'; } } catch (e) { /* stockage indisponible */ }
    const nav = typeof navigator !== 'undefined' ? navigator : {}, mem = nav.deviceMemory, cpu = nav.hardwareConcurrency;
    if ((mem && mem <= 2) || (cpu && cpu <= 2)) { gfxAuto = 'materiel'; return 'low'; }
    return 'high';
  })();
  const lowG = () => gfx === 'low';
  let terrain = null, terrainAsked = false;
  function loadTerrain() {
    if (terrainAsked || lowG()) return; terrainAsked = true;
    try { const im = new Image(); im.onload = () => { terrain = im; offKey = ''; if (W) draw(); }; im.src = TERRAIN_SRC; } catch (e) { /* hors navigateur */ }
  }
  loadTerrain();
  const photo = () => !!terrain && !lowG();
  function terrainH() { return terrain ? WW * terrain.naturalHeight / terrain.naturalWidth : 0; }

  /* textures de poussière, calculées une fois : bruit de valeur périodique (raccord sans couture) */
  function tnoise(seed, P) {
    const r = rng(seed), v = new Float32Array(P * P);
    for (let i = 0; i < v.length; i++) v[i] = r();
    const at = (x, y) => v[(((y % P) + P) % P) * P + (((x % P) + P) % P)];
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
  }
  function texture(w, h, fn) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), id = g.createImageData(w, h), d = id.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, px = fn(x / w, y / h); d[o] = px[0]; d[o + 1] = px[1]; d[o + 2] = px[2]; d[o + 3] = px[3]; }
    g.putImageData(id, 0, 0); return c;
  }
  let DUST = null, DRIFT = null, GRAIN = null, BILLOW = [], lq = 0, lqEma = 33;
  function makeTextures() {
    if (DUST) return;
    const oct = [[4, 0.5, 1], [8, 0.27, 2], [16, 0.15, 3], [32, 0.08, 4]].map(([P, a, s]) => [tnoise(100 + s, P), P, a]);
    const fbm = (u, v) => oct.reduce((acc, [f, P, a]) => acc + a * f(u * P, v * P), 0);
    /* nuages de la tempête : volutes claires et creux sombres */
    DUST = texture(256, 256, (u, v) => { const n = Math.min(1, Math.max(0, (fbm(u, v) - 0.2) / 0.65));
      return [Math.round(84 + 150 * n), Math.round(40 + 112 * n), Math.round(24 + 80 * n), Math.round(255 * (0.35 + 0.6 * n))]; });
    /* sable soufflé au ras du sol : traînées étirées, plus denses en bas */
    const sx = [[tnoise(201, 8), 8, 2, 0.6], [tnoise(202, 32), 32, 4, 0.4]];
    DRIFT = texture(512, 128, (u, v) => { let n = 0; for (const [f, Px, Py, a] of sx) n += a * f(u * Px, v * Py);
      const k = Math.pow(Math.sin(Math.PI * v), 1.6) * (0.35 + 0.65 * v) * Math.max(0, (n - 0.35) / 0.5);
      return [224, 168, 120, Math.round(255 * Math.min(1, k) * 0.85)]; });
    /* volutes du front : boules de poussière éclairées par le soleil (en haut à droite), bord effiloché */
    BILLOW = [11, 12, 13].map((seed) => {
      const f1 = tnoise(seed, 6), f2 = tnoise(seed + 50, 14), f3 = tnoise(seed + 90, 30);
      return texture(192, 192, (u, v) => {
        const dx = u - 0.5, dy = v - 0.5, d = Math.sqrt(dx * dx + dy * dy) * 2;
        const n = 0.55 * f1(u * 6, v * 6) + 0.3 * f2(u * 14, v * 14) + 0.15 * f3(u * 30, v * 30);
        const body = Math.min(1, Math.max(0, (1 - d - 0.35 * (1 - n)) / 0.35));
        const lit = Math.min(1, Math.max(0, 0.45 + 0.9 * (dx - dy) * 0.9 + 0.5 * (n - 0.5)));
        return [Math.round(92 + 140 * lit), Math.round(46 + 108 * lit), Math.round(28 + 76 * lit), Math.round(255 * body * 0.92)];
      });
    });
    /* grain de pellicule */
    const gr = rng(77);
    GRAIN = texture(128, 128, () => { const l = Math.round(gr() * 255); return [l, l, l, 14]; });
  }

  /* ---------- monde statique (dessiné une fois dans un canvas hors écran) ---------- */
  function ridge(g, base, amp, sc, n, col) {
    g.beginPath(); g.moveTo(-10, WH);
    for (let x = -10; x <= WW + 10; x += 6) g.lineTo(x, base - amp * (0.65 * n(x * sc) + 0.35 * n(x * sc * 3.1 + 40)));
    g.lineTo(WW + 10, WH); g.closePath(); g.fillStyle = col; g.fill();
  }
  function drawSkyPhoto(g) {
    /* ciel poussiéreux de fin de journée, raccordé à la brume de la photo */
    /* ciel martien de fin d'après-midi, d'après les photos des rovers : caramel poussiéreux, plus sombre au zénith */
    const sky = g.createLinearGradient(0, 0, 0, TY + 60);
    sky.addColorStop(0, '#5a3a2c'); sky.addColorStop(0.38, '#86593f'); sky.addColorStop(0.74, '#b48262'); sky.addColorStop(1, '#d1a383');
    g.fillStyle = sky; g.fillRect(0, 0, WW, WH);
    /* le Soleil et Phobos sont dessinés à chaque image (calque des lumières) : ils bougent entre le jour et la nuit */
    /* voiles de poussière en altitude */
    const r = rng(5);
    for (let i = 0; i < 9; i++) {
      const x = r() * WW, y = 90 + r() * 260, w = 260 + r() * 420, h = 10 + r() * 22;
      const vg = g.createRadialGradient(x, y, 0, x, y, w);
      vg.addColorStop(0, 'rgba(214,150,104,' + (0.05 + 0.06 * r()).toFixed(3) + ')'); vg.addColorStop(1, 'rgba(214,150,104,0)');
      g.save(); g.translate(x, y); g.scale(1, h / w); g.translate(-x, -y); g.fillStyle = vg; g.beginPath(); g.arc(x, y, w, 0, 7); g.fill(); g.restore();
    }
    g.drawImage(terrain, 0, TY, WW, terrainH());
    /* brume sur l'horizon : fond la limite entre la photo et le ciel */
    const hz = g.createLinearGradient(0, TY - 30, 0, TY + 120);
    hz.addColorStop(0, 'rgba(216,158,112,0)'); hz.addColorStop(0.35, 'rgba(216,158,112,.38)'); hz.addColorStop(1, 'rgba(216,158,112,0)');
    g.fillStyle = hz; g.fillRect(0, TY - 30, WW, 150);
  }
  /* le monde fixe : sol (photo ou dessin), ombres portées, liens au sol, puis les modules eux-mêmes */
  /* Graphismes élevés : le monde fixe est en deux calques, le sol (off) et le premier plan (FRONT : modules et sable),
     pour glisser entre eux les ombres portées, qui suivent le Soleil quand il se couche ou se lève. */
  let FRONT = null;
  function drawWorld(g) {
    FRONT = null; SHM = []; MODC = []; RSH = null;
    if (lowG()) { drawDrawnGround(g); flatBuildings(g); buildSky(); return; }
    if (terrain) drawSkyPhoto(g); else drawDrawnGround(g);
    const b = document.createElement('canvas'); b.width = WW * K; b.height = WH * K;
    const bg = b.getContext('2d'); bg.scale(K, K);
    drawModules(bg);
    BERM = null; if (terrain) sandBanks(bg);
    try { SHM[0] = shadowAt(0); rocketShadow(); } catch (e) { /* ombres facultatives */ }
    groundLinks(g); contactShadows(g);
    FRONT = b;
    buildSky();
    prepShadows();
  }
  /* graphismes légers : les bâtiments dessinés d'origine, en aplats */
  function flatBuildings(g) {
    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const L = '#cfc6bd', M = '#9c928a', D = '#5d544e', SH = 'rgba(40,20,14,.35)';
    const shadow = (x, w) => { g.fillStyle = SH; g.beginPath(); g.ellipse(x, GY + 2, w, 5, 0, 0, 7); g.fill(); };
    /* Centrale Curie : générateur à radioisotope + panneaux solaires */
    shadow(170, 120);
    for (let k = 0; k < 3; k++) {
      const x0 = 95 + k * 38; box(x0 + 15, 528, 2, 32, D);
      g.fillStyle = '#26324a'; g.beginPath(); g.moveTo(x0, 528); g.lineTo(x0 + 34, 520); g.lineTo(x0 + 34, 534); g.lineTo(x0, 542); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(150,180,220,.35)'; g.lineWidth = 0.6; g.stroke();
    }
    box(222, 500, 36, 60, M); box(226, 500, 28, 60, L);
    for (let k = 0; k < 6; k++) { box(212 - 0 * k, 504 + k * 9, 56, 3, D); }
    box(230, 484, 20, 16, M); box(238, 478, 4, 8, D);
    /* Transmissions Fresnel */
    shadow(450, 60); box(420, 532, 62, 28, M); box(424, 536, 54, 24, L);
    box(447, 410, 6, 124, D);
    g.save(); g.translate(452, 420); g.rotate(-0.55);
    g.fillStyle = L; g.beginPath(); g.ellipse(0, 0, 34, 12, 0, Math.PI, 0); g.fill();
    g.fillStyle = M; g.beginPath(); g.ellipse(0, 0, 34, 4, 0, 0, 7); g.fill();
    g.strokeStyle = D; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-20, -2); g.lineTo(0, -26); g.lineTo(20, -2); g.stroke();
    g.restore();
    g.strokeStyle = D; g.lineWidth = 1; g.beginPath(); g.moveTo(450, 410); g.lineTo(420, 532); g.moveTo(450, 410); g.lineTo(482, 532); g.stroke();
    /* Support de vie Lavoisier : réservoirs */
    shadow(665, 70);
    const tank = (x, y, w, h) => { g.fillStyle = L; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x + h / 2, y + h * 0.62, w - h, h * 0.38); };
    box(618, 545, 8, 15, D); box(700, 545, 8, 15, D); tank(605, 518, 118, 28);
    box(640, 516, 6, 4, D); box(685, 516, 6, 4, D); tank(625, 490, 80, 26);
    box(722, 528, 30, 4, M); box(748, 528, 4, 32, M);
    /* Habitat Fourier : dôme */
    shadow(905, 110);
    box(790, 530, 40, 30, M); box(794, 534, 32, 26, L);
    g.fillStyle = L; g.beginPath(); g.ellipse(905, GY, 95, 74, 0, Math.PI, 0); g.fill();
    g.fillStyle = 'rgba(0,0,0,.13)'; g.beginPath(); g.ellipse(905, GY, 95, 74, 0, Math.PI * 1.5, 0); g.lineTo(905, GY); g.fill();
    g.strokeStyle = 'rgba(93,84,78,.55)'; g.lineWidth = 1;
    for (let k = 1; k < 5; k++) { g.beginPath(); g.ellipse(905, GY, 95 * k / 5, 74, 0, Math.PI, 0); g.stroke(); }
    g.beginPath(); g.ellipse(905, GY, 95, 30, 0, Math.PI, 0); g.stroke();
    box(902, 480, 6, 8, D);
    /* Usine Sabatier */
    shadow(1125, 80);
    box(1066, 516, 112, 44, M); box(1070, 520, 104, 40, L);
    box(1144, 448, 24, 70, M); box(1148, 448, 16, 70, L);
    for (let k = 0; k < 4; k++) box(1140, 458 + k * 15, 32, 2, D);
    box(1090, 494, 7, 24, D); box(1086, 490, 15, 5, D);
    g.strokeStyle = M; g.lineWidth = 4; g.beginPath(); g.moveTo(1178, 540); g.lineTo(1215, 540); g.lineTo(1215, 560); g.stroke();
    /* Pas de tir Newton : tour de lancement (la navette est dessinée à part) */
    shadow(1430, 90); box(1372, 548, 112, 12, D); box(1376, 548, 104, 5, M);
    box(1460, 326, 4, 222, D); box(1474, 326, 4, 222, D);
    g.strokeStyle = D; g.lineWidth = 1;
    for (let y = 330; y < 548; y += 14) { g.beginPath(); g.moveTo(1462, y); g.lineTo(1476, y + 14); g.moveTo(1476, y); g.lineTo(1462, y + 14); g.stroke(); }
    box(1444, 390, 18, 3, D); box(1444, 470, 18, 3, D);
  }
  function drawDrawnGround(g) {
    const sky = g.createLinearGradient(0, 0, 0, GY);
    sky.addColorStop(0, '#4a2f25'); sky.addColorStop(0.45, '#9c6544'); sky.addColorStop(0.85, '#d9a77c'); sky.addColorStop(1, '#e8c39c');
    g.fillStyle = sky; g.fillRect(0, 0, WW, WH);
    /* Soleil et Phobos : dessinés à chaque image (calque des lumières), voir « jour et nuit » */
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
  }
  /* ---------- modules de la base : rendu réaliste, à l'échelle de la photo ----------
     Perspective accordée à la photo panoramique de Curiosity : horizon à la ligne HZ, appareil à HC = 2 m du sol,
     FP pixels par radian. Un module posé sur la ligne GY est donc à ZB = 62,5 m de l'appareil et mesure PXM = 16 px
     par mètre : habitat de 12 m de large et 4,6 m de haut, antenne de 4 m sur un mât de 9 m, tour de service de 14 m,
     navette de 11 m. Les cailloux de la photo, autour des modules, ont alors la bonne taille.
     Lumière : celle du Soleil dessiné dans le ciel, bas (12°), à droite et derrière les modules (contre-jour) :
     les faces tournées vers nous ne reçoivent que la lumière du ciel, le côté du Soleil porte un liseré clair,
     les ombres, longues, partent vers la gauche et vers nous.
     Les volumes (dôme, réservoirs, cylindres, caissons) sont calculés point par point, une seule fois : aucun coût en jeu.
     Inspirations : habitats imprimés en régolithe (concours 3D-Printed Habitat de la NASA), réacteur Fission Surface
     Power (NASA), usines de propergol par réaction de Sabatier, antennes paraboliques du Deep Space Network. */
  const HZ = TY + 78, HC = 2, FP = 1000, ZB = FP * HC / (GY - HZ), PXM = FP / ZB, SUNP = [1262, 318];
  const SUN_AZ = (SUNP[0] - WW / 2) / FP, SUN_EL = Math.atan((HZ - SUNP[1]) / FP);
  /* implantation dans la plaine : chaque module est dessiné à sa taille de référence (pied sur GY, à ZB = 62,5 m),
     puis posé à sa propre distance Z = ZB / k : k < 1, plus loin (plus petit, pied plus haut) ; k > 1, plus près.
     RX : abscisse de la balise dans le dessin de référence ; X : son abscisse dans la plaine.
     Le pas de tir ne bouge pas : le gros plan du décollage et le passage à la 3D en dépendent. */
  const PLACE_HI = [
    { RX: 240, X: 128, k: 0.5 },     // Centrale Curie : au fond, à l'écart (réacteur), à 125 m
    { RX: 450, X: 338, k: 0.62 },    // Transmissions Fresnel, au fond
    { RX: 665, X: 505, k: 1.15 },    // Support de vie Lavoisier, à côté de l'habitat
    { RX: 1125, X: 1092, k: 0.7 },   // Usine Sabatier, en retrait
    { RX: 905, X: 852, k: 1.6 },     // Habitat Fourier, au premier plan, à 39 m
    { RX: 1467, X: 1467, k: 1 }      // Pas de tir Newton
  ];
  PLACE_HI.forEach((q) => { q.Y = HZ + (GY - HZ) * q.k; q.Z = ZB / q.k; });
  /* graphismes légers : chaque module reste où il était dessiné à l'origine */
  const PLACE_LO = PLACE_HI.map((q) => ({ RX: q.RX, X: q.RX, k: 1, Y: GY, Z: ZB }));
  let PLACE = PLACE_HI, BEACON = [];
  const toW = (m, x, y) => { const q = PLACE[m]; return [q.X + (x - q.RX) * q.k, q.Y + (y - GY) * q.k]; };
  function applyPlace() { PLACE = lowG() ? PLACE_LO : PLACE_HI; BEACON = REF_BEACON.map(([x, y], m) => toW(m, x, y)); }
  applyPlace();
  function modX(m) { return toW(m, MODS[m].x, GY)[0]; }
  function modY(m) { return PLACE[m].Y; }   /* pied du module : la vue en coupe s'y pose */
  function placed(g, m, f) { const q = PLACE[m]; g.save(); g.translate(q.X, q.Y); g.scale(q.k, q.k); g.translate(-q.RX, -GY); f(); g.restore(); }
  let TF = null, CK = K;   /* module en cours de dessin (pour l'éclairage) et résolution de calcul */
  /* direction du Soleil vue depuis un objet placé en x : [vers la droite, vers le haut, vers l'appareil photo] */
  function sunAt(x) { if (TF) x = TF.X + (x - TF.RX) * TF.k; const ph = SUN_AZ - (x - WW / 2) / FP, ce = Math.cos(SUN_EL); return [Math.sin(ph) * ce, Math.sin(SUN_EL), -Math.cos(ph) * ce]; }
  function h2(x, y) { let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  function n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1); return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  const C_SUN = [1.06, 0.97, 0.86], C_SKY = [0.8, 0.61, 0.48], C_GND = [0.62, 0.4, 0.27], HAZE = [0.78, 0.58, 0.44];
  const AL = { white: [0.82, 0.8, 0.76], alu: [0.6, 0.6, 0.6], steel: [0.36, 0.35, 0.34], dark: [0.15, 0.14, 0.14], gold: [0.8, 0.58, 0.26],
    rego: [0.62, 0.42, 0.29], pad: [0.47, 0.39, 0.33], dust: [0.6, 0.4, 0.27], red: [0.66, 0.2, 0.12] };
  const unitV = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  /* éclairage d'un point : Soleil direct, ciel (plus fort sur les faces tournées vers le haut), sol, reflet, liseré */
  function lightRGB(a, n, L, sp, o) {
    const d = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
    const sky = 0.44 + 0.22 * n[1] + 0.05 * n[2], gnd = 0.04 + 0.16 * Math.max(0, -n[1]);
    const hx = L[0], hy = L[1], hz = L[2] + 1, hl = Math.hypot(hx, hy, hz) || 1;
    const spec = d > 0 ? sp * Math.pow(Math.max(0, (n[0] * hx + n[1] * hy + n[2] * hz) / hl), 30) : 0;
    const rim = d > 0 ? 0.45 * Math.pow(1 - Math.max(0, n[2]), 3) : 0;
    for (let k = 0; k < 3; k++) o[k] = 0.9 * (a[k] * (C_SUN[k] * 1.25 * d + C_SKY[k] * sky + C_GND[k] * gnd) + (spec + rim * a[k]) * C_SUN[k]) + 0.1 * HAZE[k];
    return o;
  }
  /* couleur CSS d'une surface plane (normale n) pour les détails tracés au trait */
  function tone3(a, n, x, k) {
    const o = lightRGB(a, unitV(n), sunAt(x), 0.2, [0, 0, 0]), m = k == null ? 1 : k, c = (v) => Math.round(Math.min(255, 255 * v * m));
    return 'rgb(' + c(o[0]) + ',' + c(o[1]) + ',' + c(o[2]) + ')';
  }
  /* albédo : grain, salissures, poussière déposée sur le bas (1,2 m) */
  function alb(base, x, y, s, nk, dust) {
    const v = 1 + (nk == null ? 0.08 : nk) * (n2(x * 0.8, y * 0.8) - 0.5) * 2 + 0.05 * (h2(x * 7 | 0, y * 7 | 0) - 0.5);
    const dk = dust === 0 ? 0 : Math.pow(Math.max(0, Math.min(1, (y - GY + 20) / 20)), 1.6) * 0.55;
    const a = s.a || (s.a = [0, 0, 0]);
    for (let k = 0; k < 3; k++) a[k] = (base[k] * (1 - dk) + AL.dust[k] * dk) * v;
    return a;
  }
  const darken = (s, k) => { for (let i = 0; i < 3; i++) s.a[i] *= k; };
  const cover = (dist) => Math.max(0, Math.min(1, dist * CK + 0.5));
  /* peint un volume point par point : f(x, y, s) donne la normale s.n, la couverture s.c, l'albédo s.a, la brillance s.sp */
  function paint(g, x0, y0, w, h, f) {
    CK = K * (TF ? Math.max(1, TF.k) : 1);   /* un module plus proche est calculé plus finement */
    const W2 = Math.max(1, Math.ceil(w * CK)), H2 = Math.max(1, Math.ceil(h * CK)), c = document.createElement('canvas');
    c.width = W2; c.height = H2;
    const cg = c.getContext('2d'), id = cg.createImageData(W2, H2), d = id.data, L = sunAt(x0 + w / 2), o = [0, 0, 0];
    const s = { n: null, c: 0, a: null, sp: 0.15 };
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) {
      s.c = 0; s.sp = 0.15; f(x0 + (i + 0.5) / CK, y0 + (j + 0.5) / CK, s);
      if (!(s.c > 0)) continue;
      lightRGB(s.a, s.n, L, s.sp, o);
      const p = (j * W2 + i) * 4;
      d[p] = Math.min(255, 255 * o[0]); d[p + 1] = Math.min(255, 255 * o[1]); d[p + 2] = Math.min(255, 255 * o[2]); d[p + 3] = 255 * Math.min(1, s.c);
    }
    cg.putImageData(id, 0, 0); g.drawImage(c, x0, y0, W2 / CK, H2 / CK);
  }
  /* volumes de base */
  function vDome(g, cx, base, rx, ry, tex) {   /* dôme : demi-ellipsoïde posé au sol */
    paint(g, cx - rx - 1, base - ry - 1, 2 * rx + 2, ry + 1, (x, y, s) => {
      const u = (x - cx) / rx, v = (base - y) / ry, q = u * u + v * v;
      if (q >= 1 || v < 0) return;
      s.n = unitV([u / rx, v / ry, Math.sqrt(1 - q) / rx]); s.c = cover((1 - Math.sqrt(q)) * Math.min(rx, ry)); tex(x, y, s, u, v);
    });
  }
  function vCyl(g, x0, x1, y0, y1, tex) {   /* cylindre vertical */
    const cx = (x0 + x1) / 2, r = (x1 - x0) / 2;
    paint(g, x0, y0, x1 - x0, y1 - y0, (x, y, s) => {
      const u = (x - cx) / r; if (Math.abs(u) >= 1) return;
      s.n = [u, 0, Math.sqrt(1 - u * u)]; s.c = cover((1 - Math.abs(u)) * r) * cover(y - y0) * cover(y1 - y); tex(x, y, s, u);
    });
  }
  function vCone(g, cx, y0, y1, r0, r1, tex) {   /* tronc de cône vertical */
    const R = Math.max(r0, r1), k = (r1 - r0) / (y1 - y0);
    paint(g, cx - R, y0, 2 * R, y1 - y0, (x, y, s) => {
      const r = r0 + k * (y - y0), u = (x - cx) / r; if (Math.abs(u) >= 1) return;
      s.n = unitV([u, k, Math.sqrt(1 - u * u)]); s.c = cover((1 - Math.abs(u)) * r) * cover(y - y0) * cover(y1 - y); tex(x, y, s, u);
    });
  }
  function vTank(g, x0, x1, yc, r, tex) {   /* réservoir couché, fonds bombés (rapport 2:1 des réservoirs sous pression) */
    const e = r * 0.55;
    paint(g, x0, yc - r, x1 - x0, 2 * r, (x, y, s) => {
      const v = (yc - y) / r; if (Math.abs(v) >= 1) return;
      let u = 0; if (x < x0 + e) u = (x - x0 - e) / e; else if (x > x1 - e) u = (x - x1 + e) / e;
      const q = u * u + v * v; if (q >= 1) return;
      s.n = unitV([u / e, v / r, Math.sqrt(1 - q) / r]); s.c = cover((1 - Math.sqrt(q)) * (u ? e : r)); tex(x, y, s, u, v);
    });
  }
  function vSph(g, cx, cy, r, tex) {   /* sphère */
    paint(g, cx - r, cy - r, 2 * r, 2 * r, (x, y, s) => {
      const u = (x - cx) / r, v = (cy - y) / r, q = u * u + v * v; if (q >= 1) return;
      s.n = [u, v, Math.sqrt(1 - q)]; s.c = cover((1 - Math.sqrt(q)) * r); tex(x, y, s, u, v);
    });
  }
  /* caisson vu de face, arêtes arrondies ; side > 0 : on voit aussi son flanc droit (side px), side < 0 : le gauche */
  function vBox(g, x0, y0, x1, y1, tex, side) {
    const sd = side || 0, X0 = x0 + Math.min(0, sd), X1 = x1 + Math.max(0, sd);
    paint(g, X0, y0, X1 - X0, y1 - y0, (x, y, s) => {
      if (x >= x0 && x <= x1) {
        const er = Math.max(0, 1 - (x1 - x) / 1.2), el = Math.max(0, 1 - (x - x0) / 1.2), et = Math.max(0, 1 - (y - y0) / 1.2);
        s.n = unitV([0.8 * (er - el), 0.8 * et, 1]); s.c = cover(x - x0) * cover(x1 - x) * cover(y - y0) * cover(y1 - y);
        tex(x, y, s, (x - x0) / (x1 - x0), (y - y0) / (y1 - y0), 0);
      } else if (sd) {
        const k = sd > 0 ? (x - x1) / sd : (x0 - x) / -sd; if (y < y0 + k * 1.5) return;
        s.n = unitV([Math.sign(sd), 0, 0.35]); s.c = cover((1 - k) * Math.abs(sd)) * cover(y - y0 - k * 1.5) * cover(y1 - y);
        tex(x, y, s, k, (y - y0) / (y1 - y0), 1);
      }
    });
  }
  function line(g, x0, y0, x1, y1) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
  /* panneaux solaires de la centrale (mêmes quadrilatères que l'effet « panneaux alimentés ») */
  const SOLAR = [0, 1, 2].map((k) => { const x0 = 95 + k * 38; return [[x0, 528], [x0 + 34, 520], [x0 + 34, 534], [x0, 542]]; });

  /* Centrale Curie : champ de panneaux solaires, réacteur à fission compact, batteries */
  function curie(g) {
    for (const q of SOLAR) {
      const x0 = q[0][0];
      g.strokeStyle = tone3(AL.steel, [0, 0, 1], x0); g.lineWidth = 1.4;
      line(g, x0 + 7, 539, x0 + 7, GY); line(g, x0 + 27, 534, x0 + 27, GY);
      g.lineWidth = 0.7; line(g, x0 + 7, 553, x0 + 27, 545);
      g.strokeStyle = tone3(AL.alu, [1, 0, 0.4], x0); g.lineWidth = 0.45; line(g, x0 + 7.7, 540, x0 + 7.7, GY); line(g, x0 + 27.7, 535, x0 + 27.7, GY);
      /* cellules sombres qui reflètent le ciel (plus clair en haut), cadre en aluminium */
      const gr = g.createLinearGradient(0, 520, 0, 542);
      gr.addColorStop(0, '#8d7d7b'); gr.addColorStop(0.3, '#3b3c4c'); gr.addColorStop(1, '#151923');
      g.fillStyle = gr; poly(g, q); g.fill();
      g.strokeStyle = 'rgba(150,170,205,.26)'; g.lineWidth = 0.35;
      for (let i = 1; i < 8; i++) { const t = i / 8; line(g, x0 + 34 * t, 528 - 8 * t, x0 + 34 * t, 542 - 8 * t); }
      for (let i = 1; i < 4; i++) { const t = i / 4; line(g, x0, 528 + 14 * t, x0 + 34, 520 + 14 * t); }
      g.strokeStyle = tone3(AL.alu, [0, 0.5, 1], x0); g.lineWidth = 0.7; poly(g, q); g.stroke();
    }
    /* réacteur (d'après Fission Surface Power) : radiateurs en V parcourus de caloducs, convertisseur, bouclier, mât */
    const cx = 240;
    for (const [pts, n] of [[[[212, 496], [233, 492], [233, 528], [212, 525]], [-0.55, 0, 0.83]], [[[247, 492], [269, 496], [269, 525], [247, 528]], [0.55, 0, 0.83]]]) {
      g.fillStyle = tone3(AL.white, n, cx); poly(g, pts); g.fill();
      g.strokeStyle = tone3(AL.alu, n, cx, 0.8); g.lineWidth = 0.4;
      const a = pts[0][0], b = pts[1][0];
      for (let i = 1; i < 9; i++) { const t = i / 9; line(g, a + (b - a) * t, pts[0][1] + (pts[1][1] - pts[0][1]) * t, a + (b - a) * t, pts[3][1] + (pts[2][1] - pts[3][1]) * t); }
      g.strokeStyle = tone3(AL.steel, n, cx); g.lineWidth = 0.8; poly(g, pts); g.stroke();
    }
    vCyl(g, 231, 249, 494, 529, (x, y, s) => { const gb = y > 504 && y < 511; alb(gb ? AL.gold : AL.white, x, y, s, 0.06, 0); s.sp = gb ? 0.6 : 0.2; });
    vCone(g, cx, 528, GY, 12, 18, (x, y, s) => { alb(AL.steel, x, y, s, 0.1); s.sp = 0.3; if (Math.abs(y - 542) < 0.35) darken(s, 0.7); });
    vCyl(g, 238.6, 241.4, 481, 495, (x, y, s) => { alb(AL.alu, x, y, s, 0.04, 0); s.sp = 0.5; });
    g.fillStyle = tone3(AL.dark, [0, 0, 1], cx); g.fillRect(237, 480.5, 6, 2.2);
    /* batteries et supercondensateurs : conteneur, radiateur sur le toit, bandes de danger */
    vBox(g, 274, 537, 308, GY, (x, y, s, u, v, side) => {
      const hz = !side && y > GY - 4;
      alb(hz ? ((((x - y) | 0) & 4) ? AL.gold : AL.dark) : AL.white, x, y, s, 0.07, hz ? 0 : 1);
      if (!side && Math.abs(u - 0.5) < 0.012) darken(s, 0.7);
    }, 4);
    g.strokeStyle = tone3(AL.steel, [0, 1, 0.3], 290); g.lineWidth = 0.6;
    for (let x = 277; x < 306; x += 3) line(g, x, 537, x + 1.2, 533.5);
    g.strokeStyle = 'rgba(22,14,11,.75)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(274, 557.5); g.quadraticCurveTo(262, 560, 255, 557); g.stroke();
  }

  /* Transmissions Fresnel : abri des équipements, mât en treillis haubané, antenne parabolique de 4 m */
  function fresnel(g) {
    const cx = 452;
    g.strokeStyle = 'rgba(64,52,46,.55)'; g.lineWidth = 0.45;
    line(g, 451, 416, 404, GY); line(g, 451, 416, 500, GY); line(g, 451, 470, 414, GY - 0.5); line(g, 451, 470, 492, GY - 0.5);
    vBox(g, 418, 532, 484, GY, (x, y, s, u, v, side) => {
      alb(AL.white, x, y, s, 0.07);
      if (side) return;
      if (Math.abs(((x - 418) % 16.5) - 0.3) < 0.35) darken(s, 0.72);
      if (x > 428 && x < 440 && y > 541) { alb(AL.steel, x, y, s, 0.05); if (Math.abs(x - 428.6) < 0.5 || y < 541.7) darken(s, 0.6); }
      if (x > 456 && x < 476 && y > 537 && y < 547 && ((y * 2 | 0) % 2)) darken(s, 0.55);
    }, 5);
    g.fillStyle = 'rgba(30,22,18,.8)'; g.fillRect(437.3, 550, 1.4, 1.2);
    /* mât : trois montants et croisillons */
    const top = 414, bot = 532;
    g.strokeStyle = tone3(AL.steel, [0, 0, 1], cx, 0.85); g.lineWidth = 0.8; line(g, 451, top, 451, bot);
    g.strokeStyle = tone3(AL.alu, [0, 0, 1], cx); g.lineWidth = 0.5;
    for (let y = top; y < bot; y += 8) { line(g, 446.5, y, 455.5, y + 8); line(g, 455.5, y, 446.5, y + 8); line(g, 446.5, y, 455.5, y); }
    g.lineWidth = 1.3; line(g, 446.5, top, 446.5, bot);
    g.strokeStyle = tone3(AL.alu, [1, 0, 0.5], cx); line(g, 455.5, top, 455.5, bot);
    /* antenne : dos de la coupole (nervures), intérieur éclairé par le ciel, source sur trois pieds ; tournée vers le Galilée */
    g.save(); g.translate(cx, 420); g.rotate(-0.55);
    g.fillStyle = tone3(AL.steel, [0, 0, 1], cx); g.fillRect(-5, 3, 10, 9); g.fillRect(4, 6, 9, 5);
    const back = g.createLinearGradient(-34, 0, 34, 0);
    back.addColorStop(0, tone3(AL.white, [-0.7, -0.3, 0.6], cx)); back.addColorStop(0.6, tone3(AL.white, [0.1, -0.3, 0.9], cx)); back.addColorStop(1, tone3(AL.white, [0.85, -0.1, 0.5], cx));
    g.fillStyle = back; g.beginPath(); g.ellipse(0, 0, 34, 15, 0, 0, Math.PI); g.fill();
    g.strokeStyle = 'rgba(70,58,52,.4)'; g.lineWidth = 0.4;
    for (const a of [0.45, 1.1, 2.04, 2.7]) line(g, 0, 5, 34 * Math.cos(a), 15 * Math.sin(a) * 0.96);
    const inside = g.createLinearGradient(0, -11, 0, 11);
    inside.addColorStop(0, tone3(AL.white, [0, 0.4, 0.9], cx, 0.86)); inside.addColorStop(1, tone3(AL.white, [0, 0.8, 0.4], cx, 1.02));
    g.fillStyle = inside; g.beginPath(); g.ellipse(0, 0, 34, 11, 0, 0, 7); g.fill();
    g.strokeStyle = tone3(AL.alu, [0.6, 0.5, 0.6], cx); g.lineWidth = 0.9; g.beginPath(); g.ellipse(0, 0, 34, 11, 0, 0, 7); g.stroke();
    g.strokeStyle = tone3(AL.steel, [0, 0, 1], cx); g.lineWidth = 0.7;
    line(g, -24, -4, 0, -26); line(g, 24, -4, 0, -26); line(g, 0, 7, 0, -26);
    g.fillStyle = tone3(AL.white, [0.3, 0.2, 0.9], cx); g.fillRect(-2.5, -30, 5, 6);
    g.restore();
  }

  /* Support de vie Lavoisier : réservoirs couchés (eau, dioxygène) sur berceaux, conduites, détendeur */
  function lavoisier(g) {
    const cx = 680;
    for (const x of [613, 695]) {
      g.fillStyle = tone3(AL.steel, [0, 0, 1], cx); poly(g, [[x, 541], [x + 12, 541], [x + 14, GY], [x - 2, GY]]); g.fill();
      g.fillStyle = tone3(AL.steel, [1, 0, 0.4], cx); g.fillRect(x + 11.5, 541, 1.4, GY - 541);
    }
    vTank(g, 605, 723, 532, 14, (x, y, s, u, v) => {
      alb(AL.white, x, y, s, 0.05); s.sp = 0.3;
      if (Math.abs(x - 641) < 0.4 || Math.abs(x - 687) < 0.4) darken(s, 0.7);
      if (Math.abs(v + 0.2) < 0.035) darken(s, 0.85);
    });
    g.fillStyle = tone3(AL.steel, [0, 0, 1], cx); g.fillRect(638, 514, 4, 6); g.fillRect(684, 514, 4, 6);
    vTank(g, 625, 705, 503, 13, (x, y, s) => { alb(AL.white, x, y, s, 0.05, 0); s.sp = 0.35; if (Math.abs(x - 665) < 0.4) darken(s, 0.7); });
    /* marquages au pochoir */
    g.fillStyle = 'rgba(38,48,84,.62)'; g.textBaseline = 'alphabetic';
    g.font = FONT(6); g.fillText('H', 650, 538); g.fillText('O', 657.6, 538); g.font = FONT(4); g.fillText('2', 654.4, 539.4);
    g.font = FONT(5.4); g.fillText('O', 694, 508); g.font = FONT(3.6); g.fillText('2', 697.8, 509.2);
    /* conduite, vanne rouge, détendeur */
    g.lineJoin = 'round'; g.strokeStyle = tone3(AL.alu, [0, 0.4, 1], cx); g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(720, 527); g.lineTo(751, 527); g.lineTo(751, 546); g.stroke();
    g.strokeStyle = tone3(AL.alu, [0.6, 0.7, 0.4], cx); g.lineWidth = 0.7; g.beginPath(); g.moveTo(721, 526); g.lineTo(752, 526); g.stroke();
    g.fillStyle = tone3(AL.red, [0, 0, 1], cx); g.beginPath(); g.arc(737, 527, 3.2, 0, 7); g.fill();
    g.strokeStyle = 'rgba(30,10,8,.6)'; g.lineWidth = 0.5; g.stroke();
    vBox(g, 741, 545, 763, GY, (x, y, s) => { alb(AL.steel, x, y, s, 0.08); }, 3);
    vCyl(g, 664, 666, 485, 491, (x, y, s) => { alb(AL.alu, x, y, s, 0.03, 0); });
  }

  /* Habitat Fourier : dôme imprimé en régolithe (couches de 20 cm), sacs de régolithe, sas pressurisé, hublots */
  function fourier(g) {
    const cx = 905, rx = 95, ry = 74;
    vDome(g, cx, GY, rx, ry, (x, y, s) => {
      const ph = (GY - y) / 3.2 * 2 * Math.PI;
      alb(AL.rego, x, y, s, 0.1); darken(s, 0.95 + 0.05 * Math.sin(ph));
      s.n = unitV([s.n[0], s.n[1] + 0.22 * Math.cos(ph), s.n[2]]); s.sp = 0.02;
    });
    for (let x = 812; x < 996; x += 11) {
      if (Math.abs((x + 5.5 - cx) / rx) > 0.98) continue;
      vTank(g, x, x + 11.6, GY - 3.2, 3.4, (xx, yy, s) => { alb(AL.rego, xx, yy, s, 0.16, 0); darken(s, 0.86 + 0.1 * h2(x, 3)); s.sp = 0; });
    }
    for (let k = -3; k <= 3; k++) {
      const x = cx + k * 21, y = 536 - Math.abs(k) * 1.5;
      g.fillStyle = tone3(AL.steel, [0, 0, 1], cx, 0.75); g.beginPath(); g.ellipse(x, y, 6.6, 4.8, 0, 0, 7); g.fill();
      g.fillStyle = '#16100e'; g.beginPath(); g.ellipse(x, y, 4.8, 3.3, 0, 0, 7); g.fill();
      g.strokeStyle = tone3(AL.alu, [0.7, 0.5, 0.5], cx); g.lineWidth = 0.5; g.beginPath(); g.ellipse(x, y, 6, 4.3, 0, -1.3, 0.5); g.stroke();
    }
    /* sas : cylindre pressurisé avec porte, marchepied */
    vTank(g, 782, 832, 543, 12.5, (x, y, s) => { alb(AL.white, x, y, s, 0.05); s.sp = 0.3; if (Math.abs(x - 805) < 0.4 || Math.abs(x - 820) < 0.4) darken(s, 0.72); });
    g.fillStyle = tone3(AL.steel, [0, 0, 1], 800); g.beginPath(); g.roundRect(788.5, 534, 12, 19, 3); g.fill();
    g.fillStyle = tone3(AL.white, [0, 0, 1], 800, 0.82); g.beginPath(); g.roundRect(789.8, 535.3, 9.4, 16.4, 2.4); g.fill();
    g.fillStyle = '#1b1411'; g.beginPath(); g.ellipse(794.5, 540, 2.2, 2.2, 0, 0, 7); g.fill();
    g.strokeStyle = tone3(AL.steel, [0, 0, 1], 800); g.lineWidth = 0.8; line(g, 789, 554, 789, GY); line(g, 800, 554, 800, GY); line(g, 789, 557, 800, 557);
    vCyl(g, 904, 906, 481, 489, (x, y, s) => { alb(AL.alu, x, y, s, 0.03, 0); });
    g.strokeStyle = tone3(AL.alu, [0, 0, 1], cx); g.lineWidth = 0.5; line(g, 952, 497, 955, 472);
  }

  /* Usine Sabatier : module de traitement (réacteur de Sabatier, électrolyseur), colonne, compresseurs, évent,
     réservoirs sphériques de méthane et de dioxygène liquides */
  function sabatier(g) {
    const cx = 1150, white = (x, y, s) => { alb(AL.white, x, y, s, 0.05, 0); s.sp = 0.35; if (Math.abs(y - (s.eq || 0)) < 0.9) { alb(AL.gold, x, y, s, 0.05, 0); s.sp = 0.6; } };
    g.strokeStyle = tone3(AL.steel, [0, 0, 1], cx); g.lineWidth = 1.4;
    line(g, 1206, 534, 1203, GY); line(g, 1226, 534, 1229, GY); g.lineWidth = 0.9; line(g, 1211, 540, 1212, GY); line(g, 1221, 540, 1220, GY);
    vSph(g, 1216, 526, 15, (x, y, s) => { s.eq = 526; white(x, y, s); });
    g.lineWidth = 1.2; line(g, 1243, 543, 1241, GY); line(g, 1257, 543, 1259, GY);
    vSph(g, 1250, 537, 11, (x, y, s) => { s.eq = 537; white(x, y, s); });
    g.strokeStyle = tone3(AL.alu, [0, 0.4, 1], cx); g.lineWidth = 1.6; g.beginPath(); g.moveTo(1180, 533); g.lineTo(1204, 533); g.moveTo(1180, 552); g.lineTo(1242, 552); g.stroke();
    vBox(g, 1066, 512, 1146, GY, (x, y, s, u, v, side) => {
      alb(AL.white, x, y, s, 0.06);
      if (side) return;
      if (Math.abs(((x - 1066) % 20) - 0.3) < 0.35 || Math.abs(y - 530) < 0.3) darken(s, 0.72);
      if (x > 1078 && x < 1090 && y > 538) { alb(AL.steel, x, y, s, 0.05); if (y < 538.7) darken(s, 0.6); }
      if (x > 1100 && x < 1138 && y > 516 && y < 526 && ((y * 1.5 | 0) % 2)) darken(s, 0.6);
    }, -4);
    g.fillStyle = tone3(AL.white, [0, 0.8, 0.6], cx); poly(g, [[1070, 511], [1110, 511], [1106, 503], [1074, 503]]); g.fill();
    g.strokeStyle = tone3(AL.alu, [0, 0.8, 0.6], cx, 0.8); g.lineWidth = 0.4; for (let x = 1077; x < 1106; x += 3) line(g, x, 503.5, x - 0.4, 510.5);
    g.strokeStyle = tone3(AL.steel, [0, 0, 1], cx); g.lineWidth = 0.6; line(g, 1076, 511, 1076, 512); line(g, 1104, 511, 1104, 512);
    vCyl(g, 1114, 1136, 451, 513, (x, y, s) => { const gb = (y > 462 && y < 467) || (y > 492 && y < 497); alb(gb ? AL.gold : AL.white, x, y, s, 0.05, 0); s.sp = gb ? 0.7 : 0.25; });
    vDome(g, 1125, 451.5, 11, 4, (x, y, s) => { alb(AL.alu, x, y, s, 0.03, 0); s.sp = 0.5; });
    g.strokeStyle = tone3(AL.steel, [0, 0, 1], cx); g.lineWidth = 0.9; line(g, 1109, 480, 1141, 480);
    g.lineWidth = 0.45; line(g, 1109, 474, 1141, 474); for (const x of [1109, 1117, 1133, 1141]) line(g, x, 474, x, 480);
    vCyl(g, 1124, 1126, 443.5, 448, (x, y, s) => { alb(AL.alu, x, y, s, 0.03, 0); });
    vBox(g, 1146, 526, 1180, GY, (x, y, s, u, v, side) => {
      alb(AL.steel, x, y, s, 0.08);
      const r = Math.hypot(x - 1166, y - 542); if (!side && r < 7.5 && ((r * 2 | 0) % 2)) darken(s, 0.6);
    });
    vCyl(g, 1153, 1159, 448, 527, (x, y, s) => { alb(AL.alu, x, y, s, 0.04, 0); s.sp = 0.5; });
    vCyl(g, 1152, 1160, 446, 450, (x, y, s) => { alb(AL.steel, x, y, s, 0.04, 0); });
  }

  /* Pas de tir Newton : dalle de régolithe fritté et carneau, tour de service en treillis de 14 m, bras ombilicaux */
  function newton(g) {
    const cx = 1440;
    vBox(g, 1364, 549, 1496, GY, (x, y, s) => {
      alb(AL.pad, x, y, s, 0.14, 0);
      darken(s, 1 - 0.55 * Math.exp(-Math.pow((x - 1430) / 34, 2)));
      if (x > 1419 && x < 1441 && y > 552) darken(s, 0.25);
    });
    const tp = g.createLinearGradient(1364, 0, 1496, 0);
    tp.addColorStop(0, tone3(AL.pad, [0, 1, 0.25], cx)); tp.addColorStop(0.4, tone3(AL.pad, [0, 1, 0.25], cx, 0.6)); tp.addColorStop(0.6, tone3(AL.pad, [0, 1, 0.25], cx, 0.6)); tp.addColorStop(1, tone3(AL.pad, [0, 1, 0.25], cx));
    g.fillStyle = tp; poly(g, [[1366, 549], [1494, 549], [1491, 547.3], [1369, 547.3]]); g.fill();
    const xL = 1460, xR = 1478, yT = 326, yB = 548;
    g.strokeStyle = tone3(AL.steel, [0, 0, 1], cx, 0.72); g.lineWidth = 1.3; line(g, 1463, yT, 1463, yB); line(g, 1475, yT, 1475, yB);
    g.strokeStyle = tone3(AL.steel, [0, 0, 1], cx); g.lineWidth = 0.7;
    for (let y = yT + 2; y < yB - 4; y += 14) { line(g, xL + 1, y, xR - 1, y + 14); line(g, xR - 1, y, xL + 1, y + 14); }
    g.lineWidth = 1.1; for (let y = yT + 2; y < yB; y += 28) line(g, xL - 0.5, y, xR + 0.5, y);
    g.lineWidth = 2.3; g.strokeStyle = tone3(AL.steel, [-1, 0, 0.4], cx); line(g, xL + 1.2, yT, xL + 1.2, yB);
    g.strokeStyle = tone3(AL.steel, [0, 0, 1], cx); line(g, xR - 1.2, yT, xR - 1.2, yB);
    g.fillStyle = tone3(AL.steel, [0, 0.6, 0.8], cx); for (const y of [382, 438, 494]) g.fillRect(1453, y, 32, 2);
    g.strokeStyle = tone3(AL.alu, [0, 0, 1], cx); g.lineWidth = 0.6; line(g, 1469, yT, 1469, 306);
    g.fillStyle = tone3(AL.dark, [0, 0, 1], cx); g.fillRect(1464.5, 323, 5, 3);
    for (const y of [330, 400, 470]) { g.fillStyle = tone3(AL.dark, [0, 0, 1], cx); g.fillRect(1464, y - 2.5, 10, 5); g.fillStyle = 'rgba(205,196,178,.55)'; g.fillRect(1465, y - 1.5, 8, 3); }
    for (const y of [390, 470]) {
      g.strokeStyle = tone3(AL.steel, [0, 0, 1], cx); g.lineWidth = 0.8; line(g, 1442, y, xL, y); line(g, 1442, y + 4, xL, y + 4);
      g.lineWidth = 0.5; for (let x = 1443; x < xL - 1; x += 4) line(g, x, y, x + 2, y + 4);
      g.strokeStyle = 'rgba(28,22,20,.85)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(xL, y + 6); g.quadraticCurveTo(1450, y + 16, 1443, y + 7); g.stroke();
    }
  }
  /* cadre de chaque dessin de référence : [x0, x1, y0, y1] */
  const BBOX = [[84, 316, 474, 562], [394, 508, 384, 562], [596, 768, 482, 562], [1054, 1266, 440, 562], [776, 1006, 476, 562], [1358, 1500, 300, 562]];
  const DRAW = [curie, fresnel, lavoisier, sabatier, fourier, newton];
  /* les modules, du plus lointain au plus proche ; chacun projette son ombre depuis sa propre distance */
  let MODC = [];   /* dessin de chaque module et sa place, pour recalculer ses ombres */
  function drawModules(layer) {
    const order = [0, 1, 2, 3, 4, 5].sort((a, b) => PLACE[a].k - PLACE[b].k);
    for (const m of order) {
      const q = PLACE[m], [x0, y0] = toW(m, BBOX[m][0], BBOX[m][2]), [x1, y1] = toW(m, BBOX[m][1], BBOX[m][3]);
      const c = document.createElement('canvas'); c.width = Math.ceil((x1 - x0) * K); c.height = Math.ceil((y1 - y0) * K);
      const g = c.getContext('2d'); g.scale(K, K); g.translate(-x0, -y0);
      TF = q; placed(g, m, () => DRAW[m](g)); TF = null; CK = K;
      MODC.push({ c, x0, y0, x1, q });
      layer.drawImage(c, x0, y0, c.width / K, c.height / K);
    }
  }

  /* ombres portées : chaque rangée de la silhouette (hauteur h au-dessus du sol) est projetée au sol dans la direction
     opposée au Soleil, vue en perspective ; l'image des ombres est ensuite floutée (ciel poussiéreux : pénombre large).
     src couvre le rectangle du monde qui commence en (ox, oy) ; yb : pied de l'objet ; Z : sa distance (m). */
  function castInto(dst, src, ox, oy, x0, x1, xc, yb, Z, az, el) {
    const ph = (az == null ? SUN_AZ : az) - (xc - WW / 2) / FP, tE = Math.tan(el == null ? SUN_EL : el), sp = Math.sin(ph), cp = Math.cos(ph), pxm = FP / Z;
    const proj = (h) => { const L = h / tE, u = -sp * L, z = Z - cp * L; if (z < 5) return null; const rho = Math.hypot(u, z); return [xc + FP * Math.atan2(u, z), HZ + FP * HC / rho, Z / rho]; };
    x0 = Math.max(x0, ox); x1 = Math.min(x1, ox + src.width / K);
    for (let y = Math.floor(yb) - 1; y >= oy; y--) {
      const h = (yb - y - 0.5) / pxm, a = proj(h - 0.5 / pxm), b = proj(h + 0.5 / pxm);
      if (!a || !b) break;
      const m = proj(h), y0 = Math.min(a[1], b[1]), th = Math.max(0.8, Math.abs(a[1] - b[1]) + 0.4);
      dst.globalAlpha = 0.4 + 0.6 * Math.exp(-h / 5);
      dst.drawImage(src, (x0 - ox) * K, (y - oy) * K, (x1 - x0) * K, K, m[0] + (x0 - xc) * m[2], y0, (x1 - x0) * m[2], th);
    }
    dst.globalAlpha = 1;
  }
  function softShadow(mk) {
    const q = 3, sm1 = document.createElement('canvas'); sm1.width = WW / q; sm1.height = WH / q;
    const a = sm1.getContext('2d'); a.imageSmoothingQuality = 'high'; a.drawImage(mk, 0, 0, WW / q, WH / q);
    const out = document.createElement('canvas'); out.width = WW; out.height = WH;
    const o = out.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(sm1, 0, 0, WW, WH);
    o.globalCompositeOperation = 'source-in'; o.fillStyle = 'rgb(34,19,13)'; o.fillRect(0, 0, WW, WH);
    return out;
  }
  let RSH = null;   /* ombre de la navette sur le pas de tir : dessinée à part, elle s'efface au décollage */
  function rocketShadow() {
    const rs = document.createElement('canvas'); rs.width = 60 * K; rs.height = 240 * K;
    const r = rs.getContext('2d'); r.scale(K, K); r.translate(-1400, -320); r.fillStyle = '#000';
    r.fillRect(1418, 372, 24, 176); r.beginPath(); r.moveTo(1418, 374); r.quadraticCurveTo(1430, 322, 1442, 374); r.fill();
    poly(r, [[1418, 520], [1406, 548], [1454, 548], [1442, 520]]); r.fill();
    const rm = document.createElement('canvas'); rm.width = WW; rm.height = WH;
    castInto(rm.getContext('2d'), rs, 1400, 320, 1400, 1460, 1430, GY, ZB);
    RSH = softShadow(rm);
  }
  /* liens au sol entre les modules : conduite de propergol, câble électrique, traces du rover */
  function groundLinks(g) {
    const pt = (m, x) => toW(m, x, GY - 1.5);
    g.save(); g.lineCap = 'round';
    /* traces de roues : deux sillons, plus écartés quand ils passent plus près de nous */
    const track = (a, c, b) => {
      for (const o of [-1, 1]) {
        g.strokeStyle = 'rgba(46,26,17,.2)'; g.lineWidth = 1.1;
        g.beginPath(); g.moveTo(a[0], a[1] + o * 1.1); g.quadraticCurveTo(c[0], c[1] + o * 2.2, b[0], b[1] + o * 1.1); g.stroke();
      }
    };
    track(pt(4, 790), [560, 596], pt(1, 470));
    track(pt(4, 1000), [1010, 586], pt(3, 1090));
    track(pt(1, 420), [250, 566], pt(0, 290));
    const pipe = (a, b, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
    const P = pt(3, 1262), Q = [1366, 558];
    pipe([P[0], P[1] + 1.2], [Q[0], Q[1] + 1.2], 0.7, 'rgba(25,15,10,.5)'); pipe(P, Q, 1.5, tone3(AL.alu, [0, 0.6, 0.8], 1300));
    const C = pt(0, 300), D = pt(2, 610);
    pipe(C, D, 0.9, 'rgba(24,15,11,.7)');
    pipe(D, pt(4, 784), 0.9, 'rgba(24,15,11,.7)');
    g.restore();
  }
  /* sable accumulé contre le pied des modules (idée et rendu de Hauke, PR #31) : bourrelets irréguliers remplis avec le sol
     de la photo elle-même, crête éclairée par le soleil rasant, quelques cailloux ; mis à l'échelle de la distance de chaque
     module, et assombris là où tombe une ombre portée */
  let BERM = null;
  function sandBanks(g) {
    const r = rng(41), n = vnoise(83);
    BERM = document.createElement('canvas'); BERM.width = WW; BERM.height = WH;
    const bm = BERM.getContext('2d'); bm.fillStyle = '#000';
    FEET.forEach((list, m) => {
      const k = PLACE[m].k, pad = 26 * k;
      for (const [a, b] of list) {
        const [x0, yb] = toW(m, a, GY), [x1] = toW(m, b, GY);
        const path = (dk, c) => {
          c = c || g; c.beginPath(); c.moveTo(x0 - pad, yb + 14 * k);
          for (let x = x0 - pad; x <= x1 + pad; x += 3 * Math.max(0.5, k)) {
            const e = Math.min(1, (x - x0 + pad) / (34 * k), (x1 + pad - x) / (34 * k));
            const hump = (5 + 6 * n(x * 0.06 / k) + 3 * n(x * 0.21 / k + 9)) * k * Math.sin(Math.PI / 2 * Math.max(0, e));
            c.lineTo(x, yb + (4 + dk) * k - hump);
          }
          c.lineTo(x1 + pad, yb + 14 * k); c.closePath();
        };
        path(0, bm); bm.fill();
        for (const [dk, al] of [[-2, 0.35], [0, 0.55], [2, 1]]) {   /* trois passes : bord supérieur adouci */
          g.save(); path(dk); g.clip(); g.globalAlpha = al; g.drawImage(terrain, 0, TY, WW, terrainH()); g.restore();
        }
        g.save(); path(0); g.clip();
        const cr = g.createLinearGradient(0, yb - 12 * k, 0, yb + 6 * k);   /* crête éclairée par le soleil rasant */
        cr.addColorStop(0, 'rgba(236,178,128,.32)'); cr.addColorStop(1, 'rgba(236,178,128,0)');
        g.fillStyle = cr; g.fillRect(x0 - pad - 4, yb - 14 * k, x1 - x0 + 2 * pad + 8, 22 * k); g.restore();
        for (let i = 0; i < 10; i++) {   /* quelques cailloux au pied */
          const x = x0 - 20 * k + r() * (x1 - x0 + 40 * k), y = yb + (5 + r() * 9) * k, w = (1 + r() * 2.4) * k;
          g.fillStyle = 'rgba(40,20,13,.5)'; g.beginPath(); g.ellipse(x, y, w * 1.8, w * 0.8, 0, 0, 7); g.fill();
        }
      }
    });
  }
  /* ombre de contact au pied de chaque module */
  const FEET = [[[95, 210], [220, 260], [272, 312]], [[404, 492]], [[600, 728], [736, 766]], [[1060, 1180], [1196, 1264]], [[780, 1002]], [[1362, 1498]]];
  function contactShadows(g) {
    FEET.forEach((list, m) => list.forEach(([a, b]) => {
      const [xa, y] = toW(m, a, GY), [xb] = toW(m, b, GY), cx = (xa + xb) / 2, rx = (xb - xa) / 2 + 5 * PLACE[m].k;
      g.save(); g.translate(cx, y + 0.5); g.scale(1, 5 * PLACE[m].k / rx);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      rg.addColorStop(0, 'rgba(28,15,10,.55)'); rg.addColorStop(0.75, 'rgba(28,15,10,.28)'); rg.addColorStop(1, 'rgba(28,15,10,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore();
    }));
  }
  function ensureWorld() {
    const key = lowG() ? 'léger' : terrain ? 'photo' : 'dessin';
    if (off && offKey === key) return;
    off = document.createElement('canvas'); off.width = WW * K; off.height = WH * K;
    const g = off.getContext('2d'); g.scale(K, K); drawWorld(g); offKey = key;
  }

  /* ---------- éléments dynamiques ---------- */
  /* navette : coque blanche, bande rouge, ailerons en acier, éclairés comme les modules (dégradé calculé une fois) */
  const RGR = [];
  function rocketGrad(g, i) {
    if (RGR[i]) return RGR[i];
    const a = [AL.white, AL.red, AL.steel][i], gr = g.createLinearGradient(1418, 0, 1442, 0), L = sunAt(1430), o = [0, 0, 0];
    for (let k = 0; k <= 12; k++) {
      const u = k / 6 - 1; lightRGB(a, [u, 0, Math.sqrt(Math.max(0, 1 - u * u))], L, 0.3, o);
      gr.addColorStop(k / 12, 'rgb(' + o.map((v) => Math.round(Math.min(255, 255 * v * 1.45))).join(',') + ')');   /* sujet principal : un peu plus exposé */
    }
    return (RGR[i] = gr);
  }
  function rocket(g, lift, time) {
    if (st.launch && st.launch.time > A_START + A_FADE) return;   /* la suite est dessinée dans la scène spatiale */
    const y0 = -lift;
    g.save(); g.translate(0, y0);
    if (st.launch) {
      const ig = Math.min(1, st.launch.time / T_LIFT), fl = (18 + 26 * ig) * (1 + 0.12 * Math.sin(time * 40) + 0.08 * Math.sin(time * 23));
      const gl = g.createRadialGradient(1430, 560, 0, 1430, 560, 150 * ig + 20);
      gl.addColorStop(0, 'rgba(255,200,130,' + (0.55 * ig).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,160,90,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(1430, 560, 150 * ig + 20, 0, 7); g.fill();
      const fg = g.createLinearGradient(0, 548, 0, 548 + fl * 2.4);
      fg.addColorStop(0, 'rgba(255,252,236,1)'); fg.addColorStop(0.25, 'rgba(255,210,130,.95)'); fg.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = fg; g.beginPath(); g.moveTo(1421, 548); g.quadraticCurveTo(1430, 548 + fl * 2.6, 1439, 548); g.fill();
    }
    const flat = lowG(), body = flat ? '#e9e4de' : rocketGrad(g, 0), fin = flat ? '#5d544e' : rocketGrad(g, 2);
    g.fillStyle = body; g.beginPath(); g.roundRect(1418, 372, 24, 176, 3); g.fill();
    g.beginPath(); g.moveTo(1418, 374); g.quadraticCurveTo(1430, 322, 1442, 374); g.fill();
    g.strokeStyle = 'rgba(70,58,52,.38)'; g.lineWidth = 0.5; for (const y of [374, 452, 506]) { g.beginPath(); g.moveTo(1418.3, y); g.lineTo(1441.7, y); g.stroke(); }
    if (flat) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(1432, 372, 10, 176); }
    g.fillStyle = flat ? '#b0552f' : rocketGrad(g, 1); g.fillRect(1418, 420, 24, 5);
    g.fillStyle = fin;
    g.beginPath(); g.moveTo(1418, 520); g.lineTo(1406, 548); g.lineTo(1418, 548); g.fill();
    g.beginPath(); g.moveTo(1442, 520); g.lineTo(1454, 548); g.lineTo(1442, 548); g.fill();
    g.fillStyle = '#2b2522'; g.fillRect(1423, 546, 14, 5);
    g.restore();
  }
  /* ---------- décollage : pas de tir, traversée de l'atmosphère, orbite et amarrage au Galilée ----------
     Temps (s) : allumage 0, décollage T_LIFT, montée à partir de A_START, orbite à partir de O_START, fin END. */
  const T_LIFT = 1.6, A_START = 5.0, A_FADE = 0.5, O_START = 19.0, END = 31.5, DOCK_K = 0.8, DOCK_T = O_START + DOCK_K * (END - 1 - O_START);
  const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const rgb = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a == null ? 1 : a) + ')';
  let GA = 1;   /* opacité de base de la scène spatiale (fondus enchaînés) */
  const alpha = (a) => { ctx.globalAlpha = GA * a; };
  const STARS = (() => { const r = rng(909), a = []; for (let i = 0; i < 320; i++) a.push([r(), r(), 0.4 + r() * 1.3, 0.25 + 0.75 * r() * r()]); return a; })();
  function stars(a, drift) {
    if (a <= 0) return;
    for (const [x, y, s, b] of STARS) {
      alpha(a * b); ctx.fillStyle = b > 0.8 ? '#fff4e8' : '#dfe6ff';
      ctx.fillRect(((x * W + drift) % W + W) % W, y * H, s, s);
    }
    alpha(1);
  }
  function unit() { return Math.min(H / 768, W / 1100); }
  /* Mars vue d'en haut : sphère éclairée depuis la gauche, limbe brumeux, tempête de poussière visible */
  /* ---------- Mars vue d'orbite pour la version 2D (sans WebGL, ou ordinateur trop lent pour la 3D) ----------
     Même vue que la 3D : depuis 400 km d'altitude au-dessus de la base, vers le nord, avec les mêmes photos
     (carte de Mars, Valles Marineris), le même Soleil et la tempête. Calculée une fois, par petits morceaux,
     quand le navigateur est libre ; dessinée ensuite comme une simple image. */
  let MV = null, mvJob = null, mvHor = 96, mvRad = 1800;
  const MV_W = 1600, MV_H = 640, MV_HOR = 96, MV_F = 812;   /* horizon voulu à la ligne 96 ; focale en pixels */
  function startMarsView() {
    if (MV || mvJob || lowG() || typeof Space3D === 'undefined' || !Space3D.images) return;
    const im = Space3D.images(), G = Space3D.geo;
    if (!im || !im.map || !im.reg || !im.map.complete || !im.reg.complete || !im.map.naturalWidth || !im.reg.naturalWidth) { setTimeout(startMarsView, 1500); return; }
    const grab = (img) => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }; };
    let mapD, regD;
    try { mapD = grab(im.map); regD = grab(im.reg); } catch (e) { return; }
    const cvs = document.createElement('canvas'); cvs.width = MV_W; cvs.height = MV_H;
    const g = cvs.getContext('2d'), out = g.createImageData(MV_W, MV_H), o = out.data;
    const R = G.R, h0 = 400, B = G.BODY, REG = G.REG, L = G.SUN_DIR, SC = G.STORM_C;
    /* caméra : plongée vers le nord, l'horizon (≈ 26° sous l'horizontale) près du haut de l'image */
    const dip = Math.acos(R / (R + h0)), pitch = dip + Math.atan((MV_H / 2 - MV_HOR) / MV_F);
    const fw = [0, -Math.sin(pitch), -Math.cos(pitch)], up = [0, Math.cos(pitch), -Math.sin(pitch)], rt = [1, 0, 0];
    const ty = MV_H / 2 / MV_F, tx = MV_W / 2 / MV_F, C = [0, -(R + h0), 0], RC2 = (R + h0) * (R + h0);
    const samp = (T, u, v, out3) => {
      const x = u * T.w - 0.5, y = v * T.h - 0.5, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
      const cl = (a, m) => (a < 0 ? 0 : a >= m ? m - 1 : a), x0 = ((xi % T.w) + T.w) % T.w, x1 = (x0 + 1) % T.w, y0 = cl(yi, T.h), y1 = cl(yi + 1, T.h);
      for (let k = 0; k < 3; k++) {
        const a = T.d[(y0 * T.w + x0) * 4 + k], b = T.d[(y0 * T.w + x1) * 4 + k], c = T.d[(y1 * T.w + x0) * 4 + k], d = T.d[(y1 * T.w + x1) * 4 + k];
        out3[k] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
      }
    };
    const hsh = (x, y) => { let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = hsh(xi, yi), b = hsh(xi + 1, yi), c = hsh(xi, yi + 1), d = hsh(xi + 1, yi + 1); return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy; };
    const A = [0, 0, 0], Bc = [0, 0, 0];
    let row = 0;
    const tick = (dl) => {
      const end = Math.min(MV_H, row + 16);
      for (; row < end; row++) for (let i = 0; i < MV_W; i++) {
        const qx = (i + 0.5) / MV_W * 2 - 1, qy = 1 - (row + 0.5) / MV_H * 2;
        let dx = fw[0] + qx * tx * rt[0] + qy * ty * up[0], dy = fw[1] + qx * tx * rt[1] + qy * ty * up[1], dz = fw[2] + qx * tx * rt[2] + qy * ty * up[2];
        const dl2 = Math.hypot(dx, dy, dz); dx /= dl2; dy /= dl2; dz /= dl2;
        /* intersection avec la sphère de Mars (centre C, la caméra à l'origine) */
        const b = dx * C[0] + dy * C[1] + dz * C[2], c = (C[0] * C[0] + C[1] * C[1] + C[2] * C[2]) - R * R, disc = b * b - c, p = (row * MV_W + i) * 4;
        if (disc <= 0 || b <= 0) {
          /* le rayon frôle la planète : fine couche de brume éclairée au-dessus du limbe */
          const alt = b > 0 ? Math.sqrt(Math.max(0, RC2 - b * b)) - R : 1e9, gw = Math.exp(-alt / 14) * 0.85 + Math.exp(-alt / 45) * 0.25;
          o[p] = 236; o[p + 1] = 178; o[p + 2] = 140; o[p + 3] = Math.min(255, 255 * gw); continue;
        }
        const t = c / (b + Math.sqrt(disc));
        const nx = (dx * t - C[0]) / R, ny = (dy * t - C[1]) / R, nz = (dz * t - C[2]) / R;
        /* repère de Mars : latitude, longitude (mêmes conventions que la 3D) */
        const gx = B[0] * nx + B[3] * ny + B[6] * nz, gy = B[1] * nx + B[4] * ny + B[7] * nz, gz = B[2] * nx + B[5] * ny + B[8] * nz;
        const lat = Math.asin(Math.max(-1, Math.min(1, gz))), lon = Math.atan2(gy, gx), dlon = lon * 180 / Math.PI, dlat = lat * 180 / Math.PI;
        samp(mapD, lon / (2 * Math.PI) + 0.5, 0.5 - lat / Math.PI, A);
        const ur = (dlon - REG[0]) / (REG[1] - REG[0]), vr = (REG[2] - dlat) / (REG[2] - REG[3]);
        if (ur > 0 && ur < 1 && vr > 0 && vr < 1) {
          samp(regD, ur, vr, Bc);
          const w = Math.min(1, ur / 0.04, (1 - ur) / 0.04, vr / 0.06, (1 - vr) / 0.06);
          for (let k = 0; k < 3; k++) A[k] += (Bc[k] - A[k]) * w;
        }
        /* la tempête : grande nappe de poussière claire, bord déchiqueté, ombre des rouleaux */
        const sx = nx * R - SC[0], sz = nz * R - SC[1], sd = Math.hypot(sx, sz), an = Math.atan2(sz, sx);
        const edge = 470 + 70 * (vn(an * 3 + 10, 1) - 0.5) + 34 * (vn(an * 14, 7) - 0.5) + 12 * (vn(an * 60, 3) - 0.5), cov = Math.max(0, Math.min(1, (edge - sd) / 22));
        if (cov > 0) {
          const px = nx * R, pz = nz * R;
          const roll = vn(px / 30, pz / 30) * 0.45 + vn(px / 11, pz / 11) * 0.33 + vn(px / 3.5, pz / 3.5) * 0.22, rim = Math.exp(-Math.pow((edge - sd - 20) / 26, 2));
          const sh = 0.66 + 0.5 * roll + 0.3 * rim;
          const dust = [205 * sh, 160 * sh, 116 * sh];
          for (let k = 0; k < 3; k++) A[k] += (Math.min(255, dust[k]) - A[k]) * cov * 0.95;
        }
        /* éclairage (Soleil à l'est-sud-est), brume vers l'horizon */
        const nd = nx * L[0] + ny * L[1] + nz * L[2], lit = Math.max(0.18, Math.min(1.15, 0.35 + 0.9 * nd));
        const hz = Math.min(1, Math.pow(t / Math.sqrt(h0 * (2 * R + h0)), 3)) * 0.8;
        o[p] = Math.min(255, A[0] * lit * (1 - hz) + 214 * hz); o[p + 1] = Math.min(255, A[1] * lit * (1 - hz) + 160 * hz); o[p + 2] = Math.min(255, A[2] * lit * (1 - hz) + 118 * hz);
        o[p + 3] = 255;
      }
      if (row < MV_H && (!dl || dl.timeRemaining() > 2)) return tick(dl);
      if (row < MV_H) { mvJob = schedule(tick); return; }
      g.putImageData(out, 0, 0);
      /* où tombe l'horizon (au centre et au bord) : rayon de courbure de l'image, pour l'accorder à la 2D */
      const hor = (col) => { for (let r = 0; r < MV_H; r++) if (o[(r * MV_W + col) * 4 + 3] === 255) return r; return MV_H; };
      const h0r = hor(MV_W >> 1), h1r = hor(0), half = MV_W / 2, sg = Math.max(1, h1r - h0r);
      mvHor = h0r; mvRad = (half * half) / (2 * sg) + sg / 2;
      MV = cvs; mvJob = null; mapD = regD = null;
      if (reduce) draw();
    };
    const schedule = (f) => (window.requestIdleCallback ? window.requestIdleCallback(f, { timeout: 1500 }) : setTimeout(() => f(null), 60));
    mvJob = schedule(tick);
  }
  /* Mars vue d'orbite (2D) : la photo calculée ci-dessus, posée pour que son horizon suive le cercle de la planète.
     En montée (cercle plus grand, horizon plus plat), l'image est étirée en largeur et tassée en hauteur. */
  function marsPhoto(cx, cy, R, a) {
    if (!MV || lowG()) return false;
    const sx = Math.max(W * 1.08 / MV_W, Math.min(R / mvRad, 1.7)), sy = Math.min(sx, sx * sx * mvRad / R);
    const dw = MV_W * sx, dh = MV_H * sy, x0 = cx - dw / 2, y0 = cy - R - mvHor * sy;
    ctx.save(); alpha(a);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(MV, x0, y0, dw, dh);
    if (y0 + dh < H) {   /* écran très haut : le bas de l'image est prolongé par la même couleur */
      const bg = ctx.createLinearGradient(0, y0 + dh - 2, 0, H); bg.addColorStop(0, '#5e3b27'); bg.addColorStop(1, '#3d271b');
      ctx.fillStyle = bg; ctx.fillRect(0, y0 + dh - 1, W, H - y0 - dh + 1);
    }
    ctx.restore();
    return true;
  }
  function globe(cx, cy, R, a, tm) {
    if (a <= 0) return;
    if (marsPhoto(cx, cy, R, a)) return;
    ctx.save(); alpha(a);
    const ag = ctx.createRadialGradient(cx, cy, R * 0.985, cx, cy, R * 1.045);
    ag.addColorStop(0, 'rgba(238,170,128,.6)'); ag.addColorStop(0.35, 'rgba(214,138,110,.25)'); ag.addColorStop(1, 'rgba(190,120,110,0)');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(cx, cy, R * 1.045, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
    const top = cy - R, vis = Math.min(R * 2, H * 1.4);
    const base = ctx.createLinearGradient(0, top, 0, top + vis);
    base.addColorStop(0, '#c98656'); base.addColorStop(0.35, '#a85f38'); base.addColorStop(1, '#6e3320');
    ctx.fillStyle = base; ctx.fillRect(cx - R, top, 2 * R, vis);
    if (DUST) {
      const pat = ctx.createPattern(DUST, 'repeat');
      if (pat && pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().translate(tm * 3, top).scale(Math.max(1.5, R / 260), Math.max(0.6, R / 900)));
      ctx.globalCompositeOperation = 'multiply'; alpha(a * 0.5); ctx.fillStyle = pat; ctx.fillRect(cx - R, top, 2 * R, vis);
      ctx.globalCompositeOperation = 'source-over'; alpha(a);
    }
    const r = rng(41);
    for (let i = 0; i < 9; i++) {   /* grandes régions sombres */
      const x = cx - R * 0.6 + r() * R * 1.2, y = top + vis * (0.08 + 0.5 * r()), w = R * (0.05 + 0.12 * r());
      ctx.fillStyle = 'rgba(70,32,22,' + (0.12 + 0.15 * r()).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.22, 0, 0, 7); ctx.fill();
    }
    /* la tempête qui a frappé la base : grande tache claire et floue */
    const sx = cx - R * 0.18, sy = top + vis * 0.16, sr = Math.min(R * 0.22, W * 0.25);
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    sg.addColorStop(0, 'rgba(214,166,122,.55)'); sg.addColorStop(0.6, 'rgba(200,150,108,.25)'); sg.addColorStop(1, 'rgba(200,150,108,0)');
    ctx.fillStyle = sg; ctx.save(); ctx.translate(sx, sy); ctx.scale(1.7, 0.45); ctx.translate(-sx, -sy); ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 7); ctx.fill(); ctx.restore();
    /* côté nuit, à droite */
    const nt = ctx.createLinearGradient(cx - R * 0.1, 0, cx + R * 0.75, 0);
    nt.addColorStop(0, 'rgba(6,3,3,0)'); nt.addColorStop(1, 'rgba(6,3,3,.78)');
    ctx.fillStyle = nt; ctx.fillRect(cx - R, top, 2 * R, vis);
    ctx.restore();
    ctx.save(); alpha(a * 0.5); ctx.strokeStyle = 'rgba(255,206,176,.9)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); ctx.restore();
  }
  /* la navette Du Châtelet, nez en haut ; centre du corps en (0,0), pointe du nez en (0,-140), tuyère en (0,91) */
  function ship(x, y, sc, ang, o) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc);
    if (o.flame > 0) {
      const fl = (70 + 120 * o.plume) * o.flame * (1 + 0.07 * Math.sin(o.time * 43) + 0.05 * Math.sin(o.time * 27)), wd = 9 + 42 * o.plume;
      const gl = ctx.createRadialGradient(0, 96, 0, 0, 96, 70 + 50 * o.plume);
      gl.addColorStop(0, 'rgba(255,196,128,' + (0.5 * o.flame).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 96, 70 + 50 * o.plume, 0, 7); ctx.fill();
      const fg = ctx.createLinearGradient(0, 91, 0, 91 + fl);
      fg.addColorStop(0, 'rgba(255,252,236,1)'); fg.addColorStop(0.22, 'rgba(255,214,140,.95)'); fg.addColorStop(0.6, 'rgba(255,140,64,' + (0.6 - 0.3 * o.plume).toFixed(3) + ')'); fg.addColorStop(1, 'rgba(255,100,40,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(-7, 91); ctx.quadraticCurveTo(-wd, 91 + fl * 0.45, 0, 91 + fl); ctx.quadraticCurveTo(wd, 91 + fl * 0.45, 7, 91); ctx.fill();
    }
    if (o.rcs) for (const [px, py, dx] of [[-12, -70, -1], [12, -70, 1]]) {   /* petits jets de correction d'attitude */
      const q = o.rcs * (0.6 + 0.4 * Math.sin(o.time * 31 + px)); const rg = ctx.createRadialGradient(px + dx * 8, py, 0, px + dx * 8, py, 16);
      rg.addColorStop(0, 'rgba(240,244,255,' + (0.8 * q).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(240,244,255,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(px + dx * 8, py, 16, 0, 7); ctx.fill();
    }
    const body = ctx.createLinearGradient(-12, 0, 12, 0);
    body.addColorStop(0, '#f1ebe4'); body.addColorStop(0.55, '#d7cdc2'); body.addColorStop(1, '#8f867e');
    ctx.fillStyle = '#5d544e';
    ctx.beginPath(); ctx.moveTo(-12, 60); ctx.lineTo(-26, 88); ctx.lineTo(-12, 88); ctx.fill();
    ctx.beginPath(); ctx.moveTo(12, 60); ctx.lineTo(26, 88); ctx.lineTo(12, 88); ctx.fill();
    ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect(-12, -88, 24, 176, 3); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-12, -86); ctx.quadraticCurveTo(0, -150, 12, -86); ctx.fill();
    ctx.fillStyle = '#b0552f'; ctx.fillRect(-12, -40, 24, 5);
    ctx.fillStyle = '#2b2522'; ctx.fillRect(-7, 86, 14, 6);
    if (o.heat > 0.01) {
      const hq = o.heat;
      ctx.fillStyle = 'rgba(255,118,46,' + (0.75 * hq).toFixed(3) + ')'; ctx.beginPath(); ctx.moveTo(-12, -86); ctx.quadraticCurveTo(0, -150, 12, -86); ctx.fill();
      const ng = ctx.createRadialGradient(0, -132, 0, 0, -132, 26 + 40 * hq);
      ng.addColorStop(0, 'rgba(255,248,226,' + (0.9 * hq).toFixed(3) + ')'); ng.addColorStop(0.4, 'rgba(255,160,80,' + (0.55 * hq).toFixed(3) + ')'); ng.addColorStop(1, 'rgba(255,110,50,0)');
      ctx.fillStyle = ng; ctx.beginPath(); ctx.arc(0, -132, 26 + 40 * hq, 0, 7); ctx.fill();
      ctx.lineCap = 'round';
      for (const [w, a] of [[9, 0.18], [4, 0.45]]) {   /* onde de choc devant le nez */
        ctx.strokeStyle = 'rgba(255,176,100,' + (a * hq).toFixed(3) + ')'; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(-40, -92); ctx.quadraticCurveTo(0, -186, 40, -92); ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {   /* traînées de plasma le long du corps */
        const sx = (i % 2 ? 1 : -1) * (16 + 6 * (i >> 1)), fl = 0.6 + 0.4 * Math.sin(o.time * 19 + i * 2);
        ctx.strokeStyle = 'rgba(255,190,120,' + (0.32 * hq * fl).toFixed(3) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx * 0.7, -110); ctx.lineTo(sx * 1.4, 40 + 50 * fl); ctx.stroke();
      }
    }
    ctx.restore();
  }
  /* le Galilée : treillis, panneaux solaires, radiateurs, modules ; port d'amarrage sous le nœud central (0,32) */
  function station(cx, cy, sc, tm, docked, flashK) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
    for (const side of [-1, 1]) for (const k of [0, 1]) {   /* panneaux solaires */
      const x0 = side * (160 + k * 72) - 26;
      for (const [y0, hh] of [[-176, 130], [-34, 130]]) {
        ctx.fillStyle = '#1b2740'; ctx.fillRect(x0, y0, 52, hh);
        ctx.strokeStyle = 'rgba(116,146,196,.38)'; ctx.lineWidth = 0.8;
        for (let gx = x0 + 13; gx < x0 + 52; gx += 13) { ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y0 + hh); ctx.stroke(); }
        for (let gy = y0 + 10; gy < y0 + hh; gy += 10) { ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + 52, gy); ctx.stroke(); }
        const gl = ctx.createLinearGradient(x0, y0, x0 + 52, y0 + hh); gl.addColorStop(0, 'rgba(255,230,200,.16)'); gl.addColorStop(0.5, 'rgba(255,230,200,0)'); gl.addColorStop(1, 'rgba(255,230,200,.06)');
        ctx.fillStyle = gl; ctx.fillRect(x0, y0, 52, hh);
        ctx.strokeStyle = 'rgba(196,166,104,.75)'; ctx.lineWidth = 1.2; ctx.strokeRect(x0, y0, 52, hh);
      }
    }
    for (const side of [-1, 1]) { ctx.fillStyle = '#d3d7da'; ctx.fillRect(side * 96 - 11, -116, 22, 70); ctx.strokeStyle = 'rgba(120,128,134,.6)'; ctx.lineWidth = 0.6; for (let y = -108; y < -46; y += 8) { ctx.beginPath(); ctx.moveTo(side * 96 - 11, y); ctx.lineTo(side * 96 + 11, y); ctx.stroke(); } }
    const tr = ctx.createLinearGradient(0, -47, 0, -33); tr.addColorStop(0, '#c9cdd0'); tr.addColorStop(1, '#6f7579');
    ctx.fillStyle = tr; ctx.fillRect(-300, -47, 600, 14);
    ctx.strokeStyle = 'rgba(60,64,68,.8)'; ctx.lineWidth = 0.9; ctx.beginPath();
    for (let x = -300; x < 300; x += 12) { ctx.moveTo(x, -47); ctx.lineTo(x + 6, -33); ctx.lineTo(x + 12, -47); } ctx.stroke();
    ctx.fillStyle = '#8d9296'; ctx.fillRect(-44, -33, 6, 22); ctx.fillRect(38, -33, 6, 22);
    const mod = (x, w, h) => { const mg = ctx.createLinearGradient(0, -h / 2, 0, h / 2); mg.addColorStop(0, '#f4f3ef'); mg.addColorStop(0.5, '#c4c6c6'); mg.addColorStop(1, '#7d8183'); ctx.fillStyle = mg; ctx.beginPath(); ctx.roundRect(x, -h / 2, w, h, h / 3); ctx.fill(); ctx.strokeStyle = 'rgba(90,94,98,.5)'; ctx.lineWidth = 0.7; for (let k = x + 12; k < x + w - 4; k += 12) { ctx.beginPath(); ctx.moveTo(k, -h / 2 + 2); ctx.lineTo(k, h / 2 - 2); ctx.stroke(); } };
    mod(-132, 74, 28); mod(-58, 40, 24); mod(18, 46, 26); mod(64, 74, 28);
    const nd = ctx.createRadialGradient(-6, -6, 2, 0, 0, 22); nd.addColorStop(0, '#f6f5f1'); nd.addColorStop(1, '#7b7f82');
    ctx.fillStyle = nd; ctx.beginPath(); ctx.arc(0, 0, 20, 0, 7); ctx.fill();
    ctx.fillStyle = '#9da2a6'; ctx.fillRect(-9, 16, 18, 14); ctx.fillStyle = '#3c4044'; ctx.fillRect(-11, 28, 22, 4);
    const blink = (per, on) => (tm % per) < on;
    const lamp = (x, y, c, r) => { const rg = ctx.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, rgb(c, 0.95)); rg.addColorStop(1, rgb(c, 0)); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    if (blink(1.6, 0.5)) lamp(-300, -40, [255, 80, 70], 10);
    if (!blink(1.6, 0.8) || blink(1.6, 0.3)) lamp(300, -40, [90, 240, 140], 10);
    if (blink(2.2, 0.12)) lamp(0, -56, [255, 255, 255], 14);
    if (docked) lamp(14, 30, [116, 219, 182], 8); else if (blink(1, 0.5)) lamp(14, 30, [255, 250, 230], 7);
    if (flashK > 0 && flashK < 1) { ctx.strokeStyle = 'rgba(200,255,230,' + (0.9 * (1 - flashK)).toFixed(3) + ')'; ctx.lineWidth = 3 * (1 - flashK) + 0.5; ctx.beginPath(); ctx.arc(0, 32, 8 + 60 * flashK, 0, 7); ctx.stroke(); }
    ctx.restore();
  }
  function vignette(a) {
    const vg = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.max(W, H) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,' + a + ')'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
  /* acte 2 : la navette traverse l'atmosphère ; le ciel noircit, Mars s'arrondit sous elle, le nez chauffe */
  function drawAscent(tm) {
    const u = unit(), h = Math.min(1, Math.max(0, (tm - A_START) / (O_START + 0.7 - A_START)));
    const top = mix([90, 58, 44], [2, 3, 8], sm(h * 1.4)), bot = mix([206, 156, 120], [22, 12, 10], sm(h * 1.15));
    const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, rgb(top)); bg.addColorStop(1, rgb(bot));
    alpha(1); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    stars(sm((h - 0.35) / 0.45), 0);
    const R = W * (9 - 7.4 * sm(h)), limb = H * (1.12 - 0.36 * sm((h - 0.1) / 0.9));
    globe(W * 0.5, limb + R, R, sm((h - 0.04) / 0.3), tm);
    if (h < 0.5) for (let i = 0; i < 5; i++) {   /* voiles de poussière qui défilent vers le bas */
      const y = ((tm * H * 0.9 + i * H * 0.3) % (H * 1.5)) - H * 0.25, hb = 70 * u;
      const lg = ctx.createLinearGradient(0, y - hb, 0, y + hb); lg.addColorStop(0, 'rgba(214,160,120,0)'); lg.addColorStop(0.5, 'rgba(214,160,120,' + (0.2 * (1 - h / 0.5)).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(214,160,120,0)');
      ctx.fillStyle = lg; ctx.fillRect(0, y - hb, W, 2 * hb);
    }
    const heat = Math.exp(-Math.pow((h - 0.42) / 0.16, 2)), shake = reduce ? 0 : heat * 2.5 * u;
    const s0 = scaleNow(), lift = st.launch ? st.launch.lift : 0, b = sm(h / 0.3);
    const x0 = (1430 - cam.x) * s0 + W / 2, y0 = (460 - lift - cam.y) * s0 + H / 2;
    const x1 = W * (0.5 + 0.06 * sm(h)), y1 = H * (0.47 - 0.08 * h), sc1 = u * (1.0 - 0.58 * sm(h));
    ship(x0 + (x1 - x0) * b + (Math.random() - 0.5) * shake, y0 + (y1 - y0) * b + (Math.random() - 0.5) * shake,
      s0 + (sc1 - s0) * b, 0.32 * sm((h - 0.2) / 0.6), { flame: 1, plume: sm(h * 1.2), heat, time: tm });
    vignette(0.5);
  }
  /* acte 3 : en orbite, la navette remonte vers le Galilée et s'amarre sous son nœud central */
  function orbitK(tm) { return Math.min(1, Math.max(0, (tm - O_START) / (END - 1 - O_START))); }
  function drawOrbit(tm) {
    const u = unit(), k = orbitK(tm);
    alpha(1); ctx.fillStyle = '#020308'; ctx.fillRect(0, 0, W, H);
    stars(1, -tm * 2);
    const zs = 1.45 - 0.45 * sm(k / 0.9), zx = W * 0.56, zy = H * 0.44;
    ctx.save(); ctx.translate(zx, zy); ctx.scale(zs, zs); ctx.translate(-zx, -zy);
    const R = 1.25 * Math.max(W, H * 1.5); globe(W * 0.5, H * 0.5 + R, R, 1, tm);
    const sc = u * 0.6, scx = W * 0.56, scy = H * 0.36 + 4 * u * Math.sin(tm * 0.25), shipSc = sc * 0.85;
    const dockY = scy + 32 * sc + 140 * shipSc, standY = dockY + 70 * u;
    let x, y, ang, o = { flame: 0, plume: 1, heat: 0, time: tm, rcs: 0 };
    if (k < 0.58) {
      const q = 1 - Math.pow(1 - k / 0.58, 3);
      x = scx - 150 * u * (1 - q); y = H * 1.2 + (standY - H * 1.2) * q; ang = -0.22 * (1 - q);
      o.flame = Math.max(0, 1 - k / 0.18);
      o.rcs = k > 0.4 ? 0.8 : 0;
    } else if (k < DOCK_K) {
      const q = sm((k - 0.58) / (DOCK_K - 0.58)); x = scx; y = standY + (dockY - standY) * q; ang = 0; o.rcs = 0.6 * (1 - q);
    } else { x = scx; y = dockY; ang = 0; }
    ship(x, y, shipSc, ang, o);
    station(scx, scy, sc, tm, k >= DOCK_K, (k - DOCK_K) / 0.07);
    ctx.restore();
    vignette(0.55);
  }
  function drawSpace(tm, aA) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    /* version 3D (js/espace3d.js) si WebGL est disponible ; sinon, la version 2D ci-dessous */
    if (typeof Space3D !== 'undefined' && !lowG() && Space3D.available()) {
      /* hold : séquence terminée (navette amarrée) ; la vue n'est plus redessinée qu'à 30 images/s (voir frame) */
      const c3 = Space3D.render(tm, W, H, { T: T_LIFT, A: A_START, O: O_START, D: DOCK_T, low, reduce, dpr, hold: !!(st.launch && st.launch.done) });
      if (c3) {
        ctx.save(); ctx.globalAlpha = aA; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(c3, 0, 0, W, H); ctx.restore();
        Space3D.overlay(ctx, W, H, aA); return;
      }
    }
    const aO = sm((tm - O_START) / 1.0);
    ctx.save();
    if (aO < 1) { GA = aA; drawAscent(tm); }
    if (aO > 0) { GA = aA * aO; drawOrbit(tm); }
    GA = 1; ctx.restore(); ctx.globalAlpha = 1;
  }

  function stormFront() { return -140 + 1660 * st.p; }
  function drawStorm(g, time) {
    const fx = stormFront();
    if (fx < -130) return;
    const edge = [];
    for (let y = -700; y <= WH + 500; y += 12) {
      const e = 46 * nzS(y * 0.012 + time * 0.25) + 22 * Math.sin(y * 0.035 + time * 0.9) + 14 * nz(y * 0.05 - time * 0.6);
      edge.push([fx + e - (y < 200 ? Math.min(200 - y, 400) * 0.25 : 0), y]);
    }
    const path = () => { g.beginPath(); g.moveTo(-400, -700); for (const [x, y] of edge) g.lineTo(x, y); g.lineTo(-400, WH + 500); g.closePath(); };
    const lg = g.createLinearGradient(fx - 620, 0, fx + 60, 0);
    if (photo()) { lg.addColorStop(0, 'rgba(66,32,20,.98)'); lg.addColorStop(0.45, 'rgba(104,52,30,.95)'); lg.addColorStop(0.82, 'rgba(158,90,52,.82)'); lg.addColorStop(1, 'rgba(196,124,74,0)'); }
    else { lg.addColorStop(0, 'rgba(88,44,28,.96)'); lg.addColorStop(0.55, 'rgba(126,66,38,.9)'); lg.addColorStop(0.86, 'rgba(170,98,56,.62)'); lg.addColorStop(1, 'rgba(196,124,74,0)'); }
    g.fillStyle = lg; path(); g.fill();
    /* nuages qui roulent dans le mur : deux couches de texture à des vitesses différentes */
    if (DUST && !low && !lowG()) {
      g.save(); path(); g.clip();
      const pat = g.createPattern(DUST, 'repeat');
      if (pat && pat.setTransform) {
        const M = (tx, ty, sc) => (typeof DOMMatrix !== 'undefined' ? new DOMMatrix().translate(tx, ty).scale(sc) : null);
        const m1 = M(-time * 14, -time * 9, 1.7), m2 = M(time * 22, -time * 4, 3.4);
        if (m1) {
          pat.setTransform(m1); g.globalAlpha = 0.5; g.fillStyle = pat; g.fillRect(fx - 1400, -700, 1520, WH + 1200);
          const pat2 = g.createPattern(DUST, 'repeat'); pat2.setTransform(m2);
          g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.45; g.fillStyle = pat2; g.fillRect(fx - 1400, -700, 1520, WH + 1200);
        }
      }
      g.restore();
    }
    /* bord éclairé par le soleil : le front de la tempête brille légèrement */
    g.save(); g.lineJoin = 'round';
    for (const [w, a] of [[34, 0.07], [14, 0.13], [5, 0.16]]) {
      g.strokeStyle = 'rgba(240,178,120,' + a + ')'; g.lineWidth = w;
      g.beginPath(); edge.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    }
    g.restore();
    /* volutes qui roulent le long du front, du sol jusque très haut dans le ciel */
    if (BILLOW.length && !lowG()) {
      const n = low ? 9 : 18;
      for (let k = 0; k < n; k++) {
        const y = -520 + k * (WH + 560) / n + 14 * Math.sin(time * 0.4 + k), j = 34 * nz2(k * 2.7 + time * 0.3);
        const x = fx - 40 + j - (y < 200 ? Math.min(200 - y, 400) * 0.25 : 0);
        const sz = (150 + 120 * nz3(k * 1.9 + 3)) * (y > GY - 80 ? 0.75 : 1), rot = time * (k % 2 ? 0.05 : -0.04) + k;
        g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = 0.9;
        g.drawImage(BILLOW[k % BILLOW.length], -sz / 2, -sz / 2, sz, sz); g.restore();
      }
    }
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
  /* sable qui file au ras du sol, sur deux plans (le plus proche va plus vite) */
  function drawDrift(g, time) {
    if (lowG()) return;
    if (!DRIFT) return;
    const a0 = 0.1 + 0.5 * st.p;
    for (const [y, hgt, sp, sc, a] of [[GY - 92, 118, 150, 1, a0], [612, 150, 320, 1.9, a0 * 0.8]]) {
      const pat = g.createPattern(DRIFT, 'repeat-x');
      if (!pat || !pat.setTransform || typeof DOMMatrix === 'undefined') return;
      pat.setTransform(new DOMMatrix().translate((time * sp) % (512 * sc), y).scale(sc, hgt / 128));
      g.globalAlpha = Math.min(0.75, a); g.fillStyle = pat; g.fillRect(0, y, WW, hgt);
    }
    g.globalAlpha = 1;
  }
  const puffs = Array.from({ length: 7 }, (_, i) => { const r = rng(300 + i); return { o: r(), y: 0.35 + 0.6 * r(), r: 140 + 160 * r(), v: 70 + 90 * r() }; });
  function drawPuffs(time) {
    if (low || lq || lowG()) return;
    const a = 0.04 + 0.12 * st.p, span = W + 800;
    for (const q of puffs) {
      const x = ((q.o * span + time * q.v * (1 + st.p)) % span) - 400, y = H * q.y + 20 * Math.sin(time * 0.4 + q.o * 9), r = q.r * Math.max(1, H / 768);
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(206,142,96,' + a.toFixed(3) + ')'); rg.addColorStop(1, 'rgba(206,142,96,0)');
      ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  }
  function drawGrain() {
    if (low || lq || lowG() || !GRAIN) return;
    const pat = ctx.createPattern(GRAIN, 'repeat');
    if (pat && pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().translate(Math.random() * 128, Math.random() * 128));
    ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H);
  }
  /* mode allégé : si l'ordinateur peine (images trop longues à dessiner), on retire les effets coûteux */
  let low = false, drawCost = 0, drawN = 0;
  function measure(ms) {
    if (reduce || (st.launch && st.launch.time >= A_START) || (typeof document !== 'undefined' && document.hidden)) return;
    drawN++; drawCost = drawCost * 0.95 + ms * 0.05;
    if (!low && drawN > 90 && drawCost > 24) low = true;
  }
  /* cadence réelle, par fenêtres de 4 secondes dans la base : le temps de dessin seul ne voit pas tout
     (composition de l'image par le navigateur, processeur très chargé). On attend 15 s après le démarrage
     (chargement de la photo, préparation de la 3D : passage lent même sur un bon ordinateur).
     Moins de 15 images/s : on allège ; trois fenêtres lentes de suite (12 s), graphismes légers (si l'équipe n'a rien choisi). */
  const win = { n: 0, ms: 0, slow: 0, from: 0 };
  function slowWatch(ft) {
    if (reduce || ft > 1000 || (typeof document !== 'undefined' && document.hidden)) return;   /* pause, onglet caché */
    const now = performance.now();
    if (!win.from) win.from = now + 15000;
    if (now < win.from) return;
    win.n++; win.ms += ft;
    if (win.ms < 4000) return;
    const fps = win.n * 1000 / win.ms; win.n = 0; win.ms = 0;
    win.slow = fps < 15 ? win.slow + 1 : 0;
    if (win.slow >= 1) low = true;
    if (win.slow >= 3 && !gfxChosen && !lowG()) autoLow('lent');
  }
  function autoLow(why) {
    gfx = 'low'; gfxAuto = why;
    try { localStorage.setItem(GFX_AUTO, 'low'); } catch (e) { /* stockage indisponible */ }
    prepTimers.forEach(clearTimeout); prepTimers = [];
    applyPlace(); offKey = '';
    target(); cam.x = cam.tx; cam.y = cam.ty; cam.z = cam.tz; draw(); kick();
    if (gfxAutoCb) try { gfxAutoCb(why); } catch (e) { /* */ }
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
    const warm = st.mods[4] || st.eff.warm ? 'rgba(255,214,150,.95)' : 'rgba(150,128,120,.42)';   /* éteints : le verre reflète le ciel */
    g.fillStyle = warm;
    const kf = PLACE[4].k;
    for (let k = -3; k <= 3; k++) { const [x, y] = toW(4, 905 + k * 21, 536 - Math.abs(k) * 1.5); g.beginPath(); g.ellipse(x, y, 4.5 * kf, 3 * kf, 0, 0, 7); g.fill(); }
  }

  /* ---------- réglages visibles : la valeur trouvée par l'équipe pilote un élément du décor ----------
     st.eff (fourni par ui.js) : sol, ant, o2, eta, warm, tower, chacun entre 0 et 1 (0 = appareil en défaut).
     Avec « réduire les animations », l'image est fixe mais montre le bon état. */
  function drawEffects(g, time) {
    const e = st.eff || {}, tm = reduce ? 0.6 : time;
    placed(g, 0, () => effSol(g, e, tm)); placed(g, 1, () => effAnt(g, e, tm)); placed(g, 2, () => effO2(g, e));
    placed(g, 3, () => effEta(g, e, tm)); placed(g, 5, () => effTower(g, e, tm));
  }
  function effSol(g, e, tm) {
    /* Centrale : panneaux solaires alimentés (capteur de jour réglé) */
    if (e.sol) {
      for (let k = 0; k < 3; k++) {
        const x0 = 95 + k * 38, a = 0.28 + (reduce ? 0 : 0.1 * Math.sin(tm * 2 + k));
        g.fillStyle = 'rgba(150,205,255,' + a.toFixed(3) + ')';
        g.beginPath(); g.moveTo(x0, 528); g.lineTo(x0 + 34, 520); g.lineTo(x0 + 34, 534); g.lineTo(x0, 542); g.closePath(); g.fill();
      }
    }
  }
  function effAnt(g, e, tm) {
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
  }
  function effO2(g, e) {
    /* Support de vie : jauge du réservoir de dioxygène, remplie selon la quantité produite */
    if (e.o2) {
      const x = 638, y = 497, w = 54, hgt = 9;
      g.fillStyle = 'rgba(30,24,22,.75)'; g.fillRect(x, y, w, hgt);
      g.fillStyle = 'rgba(116,219,182,.95)'; g.fillRect(x + 1, y + 1, (w - 2) * e.o2, hgt - 2);
      g.strokeStyle = 'rgba(93,84,78,.9)'; g.lineWidth = 1; g.strokeRect(x, y, w, hgt);
      for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(x + w * k / 6, y); g.lineTo(x + w * k / 6, y + 3); g.stroke(); }
    }
  }
  function effEta(g, e, tm) {
    /* Usine : panache de la cheminée, d'autant plus dense que le rendement est élevé */
    if (e.eta) {
      const n = 4 + Math.round(10 * e.eta);
      for (let i = 0; i < n; i++) {
        const ph = ((tm * 0.22 + i / n) % 1), x = 1156 + ph * 70 + 6 * Math.sin(tm + i), y = 446 - ph * 130, r = 4 + ph * 18;
        g.fillStyle = 'rgba(236,226,214,' + ((1 - ph) * 0.45 * e.eta).toFixed(3) + ')';
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    }
  }
  function effTower(g, e, tm) {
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

  /* ---------- intérieur des modules : vue en coupe dans la vue d'un module (écrans larges) ----------
     st.devs (fourni par ui.js) : les 5 appareils du module affiché, { id, st, set }.
     st : 0 en défaut, 3 mode dégradé, 1, 2 ou 4 réparé ; set : valeur réglée (HTML court).
     L'état d'un appareil n'est jamais donné par la seule couleur : une icône et un texte l'accompagnent.
     Sur écran étroit, le panneau couvre le décor : ui.js affiche alors les baies en HTML (insideView). */
  const INT = {
    0: ['console', 'rtg', 'pile', 'condos', 'capteur'],
    1: ['radio', 'lidar', 'fentes', 'lunette', 'sirene'],
    2: ['electrolyseur', 'recycleur', 'burette', 'spectro', 'bouteille'],
    3: ['vanne', 'bain', 'reacteur', 'spectroIR', 'rincage'],
    4: ['chauffage', 'conduites', 'radiateur', 'venturi', 'sonde'],
    5: ['ordinateur', 'lanceur', 'horloge', 'liaison', 'ballon']
  };
  const IW = 240, IH = 124;
  const fixedSt = (s) => s === 1 || s === 2 || s === 4;
  let enterT = -99, anims = [];
  /* échelle de la coupe : elle prend la largeur du module à sa distance (BBOX : emprise du dessin de référence),
     sans descendre sous 0,45, pour que la caméra n'ait pas à grossir la photo plus de 5 fois.
     Graphismes légers : modules à leur place d'origine, coupe à l'échelle 1. */
  function cutK(m) { return lowG() ? 1 : Math.max(0.45, PLACE[m].k * Math.min(1, (BBOX[m][1] - BBOX[m][0]) / IW)); }
  /* abscisses des appareils dans le repère de la coupe (avant mise à l'échelle) */
  function slotsRef(m) { const x0 = modX(m) - IW / 2 + 28, dx = (IW - 56) / 4; return [0, 1, 2, 3, 4].map((i) => x0 + i * dx); }
  /* abscisses dans la plaine (après mise à l'échelle autour du pied du module) */
  function slots(m) { const c = modX(m), k = cutK(m); return slotsRef(m).map((x) => c + (x - c) * k); }
  /* texte court venant de ui.js (HTML : exposants, indices) écrit au canvas avec de vrais exposants */
  const segCache = new Map();
  function segments(html) {
    if (segCache.has(html)) return segCache.get(html);
    const out = [], d = document.createElement('div'); d.innerHTML = html;
    (function walk(n, k) {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) { if (c.nodeValue) out.push({ t: c.nodeValue.replace(/\s+/g, ' '), k }); }
        else if (c.nodeType === 1) walk(c, c.tagName === 'SUP' ? 'sup' : c.tagName === 'SUB' ? 'sub' : k);
      }
    })(d, 'n');
    segCache.set(html, out); return out;
  }
  const FONT = (sz) => sz + 'px "LM Mono", ui-monospace, monospace';
  function richWidth(g, segs, size) { let w = 0; for (const s of segs) { g.font = FONT(s.k === 'n' ? size : size * 0.7); w += g.measureText(s.t).width; } return w; }
  function richText(g, segs, x, y, size) {
    for (const s of segs) {
      const sz = s.k === 'n' ? size : size * 0.7, dy = s.k === 'sup' ? -size * 0.38 : s.k === 'sub' ? size * 0.22 : 0;
      g.font = FONT(sz); g.fillText(s.t, x, y + dy); x += g.measureText(s.t).width;
    }
  }
  /* icônes d'état : triangle « ! » (défaut), losange « ~ » (dégradé), rond coché (réparé) */
  function stateIcon(g, kind, x, y, r) {
    g.save(); g.lineWidth = r * 0.28; g.lineCap = 'round'; g.lineJoin = 'round';
    if (kind === 'ok') {
      g.fillStyle = '#74dbb6'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.strokeStyle = '#10241c'; g.beginPath(); g.moveTo(x - r * 0.5, y + r * 0.02); g.lineTo(x - r * 0.12, y + r * 0.42); g.lineTo(x + r * 0.55, y - r * 0.4); g.stroke();
    } else if (kind === 'warn') {
      g.fillStyle = '#f3bd55'; g.beginPath(); g.moveTo(x, y - r * 1.1); g.lineTo(x + r * 1.1, y); g.lineTo(x, y + r * 1.1); g.lineTo(x - r * 1.1, y); g.closePath(); g.fill();
      g.strokeStyle = '#2a1d06'; g.lineWidth = r * 0.22; g.beginPath(); g.moveTo(x - r * 0.5, y + r * 0.1); g.bezierCurveTo(x - r * 0.2, y - r * 0.45, x + r * 0.2, y + r * 0.45, x + r * 0.5, y - r * 0.1); g.stroke();
    } else {
      g.fillStyle = '#ff8266'; g.beginPath(); g.moveTo(x, y - r * 1.05); g.lineTo(x + r * 1.1, y + r * 0.85); g.lineTo(x - r * 1.1, y + r * 0.85); g.closePath(); g.fill();
      g.fillStyle = '#2a0c06'; g.fillRect(x - r * 0.11, y - r * 0.45, r * 0.22, r * 0.75); g.beginPath(); g.arc(x, y + r * 0.53, r * 0.13, 0, 7); g.fill();
    }
    g.restore();
  }
  const PSZ = 6.2, PH = 11.5;
  function plateSegs(kind, html) { return segments(kind === 'ok' ? (html || 'réparé') : kind === 'warn' ? 'à reprendre' : 'en défaut'); }
  function plateW(g, segs) { return Math.max(30, richWidth(g, segs, PSZ) + 17); }
  /* plaque d'état au-dessus d'un appareil : icône + texte ; (cx, y) = milieu du bas de la plaque */
  function plate(g, cx, y, kind, segs, w, alpha) {
    const x = cx - w / 2;
    g.save(); g.globalAlpha = alpha;
    g.strokeStyle = 'rgba(217,176,140,.35)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(cx, y); g.lineTo(cx, y + 3); g.stroke();
    g.fillStyle = 'rgba(12,16,14,.92)'; g.beginPath(); g.roundRect(x, y - PH, w, PH, 2); g.fill();
    g.strokeStyle = kind === 'ok' ? '#3f7d66' : kind === 'warn' ? '#7d6430' : '#7d3a2c'; g.lineWidth = 0.7; g.stroke();
    stateIcon(g, kind, x + 6.5, y - PH / 2, 3.4);
    g.fillStyle = kind === 'ok' ? '#d7efe4' : kind === 'warn' ? '#f6dfb0' : '#ffd2c6'; g.textBaseline = 'middle';
    richText(g, segs, x + 12.5, y - PH / 2 + 0.4, PSZ);
    g.restore();
  }

  /* ---------- les 30 appareils, dessinés au sol en (cx, fy) ; live : appareil réparé ---------- */
  const CL = '#cfc6bd', CM = '#9c928a', CD = '#5d544e';
  const GLOW = (live) => (live ? 'rgba(116,219,182,.9)' : 'rgba(255,130,102,.85)');
  const SCR = (live) => (live ? '#173a2e' : '#2c1712');
  function cab(g, x, y, w, h) { g.fillStyle = CM; g.fillRect(x, y, w, h); g.fillStyle = CL; g.fillRect(x + 2, y + 2, w - 4, h - 2); }
  function screenBox(g, x, y, w, h, live) { g.fillStyle = CD; g.fillRect(x - 1, y - 1, w + 2, h + 2); g.fillStyle = SCR(live); g.fillRect(x, y, w, h); }
  function trace(g, x, y, w, live, time, fn) {
    g.strokeStyle = GLOW(live); g.lineWidth = 0.8; g.beginPath();
    for (let k = 0; k <= w; k++) { const yy = y + fn(k / w, live, time); k ? g.lineTo(x + k, yy) : g.moveTo(x + k, yy); }
    g.stroke();
  }
  function arcs(g, x, y, dir, n, live, time) {
    if (!live) return;
    g.save(); g.lineWidth = 1; g.lineCap = 'round';
    for (let k = 0; k < n; k++) {
      const r = 4 + ((time * 10 + k * 5) % 15), a = 0.9 * (1 - (r - 4) / 15);
      g.strokeStyle = 'rgba(143,189,240,' + a.toFixed(3) + ')'; g.beginPath(); g.arc(x, y, r, dir - 0.6, dir + 0.6); g.stroke();
    }
    g.restore();
  }
  const DEV = {
    /* Centrale Curie */
    console(g, cx, fy, live, time) {
      cab(g, cx - 15, fy - 22, 30, 22);
      g.fillStyle = CD; g.beginPath(); g.moveTo(cx - 16, fy - 22); g.lineTo(cx + 16, fy - 22); g.lineTo(cx + 12, fy - 34); g.lineTo(cx - 12, fy - 34); g.closePath(); g.fill();
      g.fillStyle = SCR(live); g.fillRect(cx - 9, fy - 32, 18, 8);
      trace(g, cx - 8, fy - 28, 16, live, time, (u, l, tt) => (l ? -2.2 * Math.sin(u * 11 + tt * 3) : (Math.round(u * 16) % 5 === 0 ? -3 : 0.5)));
      g.fillStyle = CD; g.beginPath(); g.arc(cx - 6, fy - 12, 3.2, 0, 7); g.fill(); g.beginPath(); g.arc(cx + 5, fy - 12, 3.2, 0, 7); g.fill();
      return 34;
    },
    rtg(g, cx, fy, live) {
      g.fillStyle = CD; g.fillRect(cx - 13, fy - 4, 26, 4);
      for (let k = 0; k < 6; k++) { g.fillStyle = CM; g.fillRect(cx - 14, fy - 10 - k * 7, 28, 2.2); }
      g.fillStyle = CL; g.beginPath(); g.roundRect(cx - 8, fy - 50, 16, 46, 3); g.fill();
      g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(cx + 1, fy - 50, 7, 46);
      g.fillStyle = CM; g.fillRect(cx - 5, fy - 56, 10, 6);
      g.fillStyle = live ? 'rgba(255,170,90,.85)' : 'rgba(120,70,50,.6)'; g.fillRect(cx - 2, fy - 40, 4, 22);
      return 56;
    },
    pile(g, cx, fy, live) {
      cab(g, cx - 16, fy - 26, 32, 26);
      g.fillStyle = CD; g.fillRect(cx - 11, fy - 30, 6, 4); g.fillRect(cx + 5, fy - 30, 6, 4);
      g.strokeStyle = CD; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx - 10, fy - 15); g.lineTo(cx - 4, fy - 15); g.moveTo(cx - 7, fy - 18); g.lineTo(cx - 7, fy - 12); g.moveTo(cx + 4, fy - 15); g.lineTo(cx + 10, fy - 15); g.stroke();
      g.fillStyle = 'rgba(30,24,22,.75)'; g.fillRect(cx - 10, fy - 8, 20, 4); g.fillStyle = GLOW(live); g.fillRect(cx - 9.5, fy - 7.5, live ? 19 : 4, 3);
      return 30;
    },
    condos(g, cx, fy, live, time) {
      g.fillStyle = CD; g.fillRect(cx - 17, fy - 3, 34, 3); g.fillRect(cx - 17, fy - 36, 34, 2);
      for (let k = 0; k < 4; k++) {
        const x = cx - 13 + k * 8.6;
        g.fillStyle = CL; g.beginPath(); g.roundRect(x - 3, fy - 33, 6, 30, 2.5); g.fill();
        g.fillStyle = GLOW(live); g.fillRect(x - 1, fy - 30, 2, live ? 4 + 18 * (0.5 + 0.5 * Math.sin(time * 1.4 + k)) : 3);
      }
      return 36;
    },
    capteur(g, cx, fy, live) {
      g.fillStyle = CM; g.fillRect(cx - 8, fy - 6, 16, 6); g.fillStyle = CD; g.fillRect(cx - 1.2, fy - 70, 2.4, 64);
      g.fillStyle = CL; g.beginPath(); g.ellipse(cx, fy - 72, 6, 4, 0, Math.PI, 0); g.fill();
      g.fillStyle = live ? 'rgba(255,236,200,.95)' : 'rgba(60,52,48,.95)'; g.beginPath(); g.arc(cx, fy - 73, 2, 0, 7); g.fill();
      g.fillStyle = CM; g.fillRect(cx - 9, fy - 30, 7, 9); g.fillStyle = SCR(live); g.fillRect(cx - 8, fy - 29, 5, 4);
      return 76;
    },
    /* Transmissions Fresnel */
    radio(g, cx, fy, live, time) {
      cab(g, cx - 14, fy - 40, 28, 40);
      screenBox(g, cx - 10, fy - 36, 20, 9, live);
      trace(g, cx - 9, fy - 31.5, 18, live, time, (u, l, tt) => (l ? -2.5 * Math.sin(u * 25 + tt * 6) : (Math.random() - 0.5) * 2.5));
      g.fillStyle = CD; g.beginPath(); g.arc(cx - 5, fy - 17, 4, 0, 7); g.fill(); g.fillRect(cx + 2, fy - 21, 9, 2); g.fillRect(cx + 2, fy - 16, 9, 2);
      g.fillStyle = CL; g.fillRect(cx - 1, fy - 19, 2, 4);
      g.strokeStyle = CD; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + 9, fy - 40); g.lineTo(cx + 13, fy - 52); g.stroke();
      arcs(g, cx + 13, fy - 52, -Math.PI / 4, 2, live, time);
      return 52;
    },
    lidar(g, cx, fy, live, time) {
      g.strokeStyle = CD; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - 10, fy); g.lineTo(cx, fy - 18); g.lineTo(cx + 10, fy); g.moveTo(cx, fy); g.lineTo(cx, fy - 18); g.stroke();
      cab(g, cx - 15, fy - 38, 26, 20);
      g.fillStyle = CD; g.beginPath(); g.arc(cx + 13, fy - 28, 5, 0, 7); g.fill();
      g.fillStyle = live ? '#74dbb6' : '#3a2a24'; g.beginPath(); g.arc(cx + 13, fy - 28, 3, 0, 7); g.fill();
      if (live) { g.strokeStyle = 'rgba(120,255,160,' + (0.5 + 0.3 * Math.sin(time * 5)).toFixed(3) + ')'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(cx + 16, fy - 28); g.lineTo(cx + 22, fy - 30); g.stroke(); }
      return 40;
    },
    fentes(g, cx, fy, live) {
      g.fillStyle = CM; g.fillRect(cx - 8, fy - 4, 16, 4); g.fillStyle = CD; g.fillRect(cx - 1.2, fy - 58, 2.4, 54);
      g.fillStyle = CL; g.fillRect(cx - 9, fy - 66, 18, 24);
      g.fillStyle = '#2a2420'; g.fillRect(cx - 4, fy - 62, 1.4, 16); g.fillRect(cx + 2.6, fy - 62, 1.4, 16);
      if (live) for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(255,120,110,' + (0.8 - 0.14 * Math.abs(k - 2)).toFixed(2) + ')'; g.fillRect(cx + 12, fy - 64 + k * 4.4, 4, 2); }
      return 66;
    },
    lunette(g, cx, fy, live) {
      g.strokeStyle = CD; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - 11, fy); g.lineTo(cx, fy - 24); g.lineTo(cx + 11, fy); g.moveTo(cx, fy - 24); g.lineTo(cx, fy); g.stroke();
      g.save(); g.translate(cx, fy - 26); g.rotate(-0.5);
      g.fillStyle = CL; g.fillRect(-16, -4, 30, 8); g.fillStyle = CM; g.fillRect(14, -5, 5, 10); g.fillRect(-20, -2.5, 5, 5);
      g.fillStyle = live ? 'rgba(143,189,240,.9)' : '#3a2a24'; g.fillRect(18, -3.5, 1.5, 7);
      g.restore();
      return 46;
    },
    sirene(g, cx, fy, live, time) {
      g.fillStyle = CM; g.fillRect(cx - 7, fy - 4, 14, 4); g.fillStyle = CD; g.fillRect(cx - 1.2, fy - 48, 2.4, 44);
      g.fillStyle = CL; g.beginPath(); g.moveTo(cx - 4, fy - 54); g.lineTo(cx + 4, fy - 54); g.lineTo(cx + 12, fy - 62); g.lineTo(cx + 12, fy - 42); g.lineTo(cx + 4, fy - 48); g.lineTo(cx - 4, fy - 48); g.closePath(); g.fill();
      g.fillStyle = live ? 'rgba(255,190,90,.95)' : '#5d3a30'; g.beginPath(); g.arc(cx - 4, fy - 51, 2.2, 0, 7); g.fill();
      arcs(g, cx + 13, fy - 52, 0, 3, live, time);
      return 62;
    },
    /* Support de vie Lavoisier */
    electrolyseur(g, cx, fy, live, time) {
      g.fillStyle = CM; g.fillRect(cx - 17, fy - 30, 34, 30); g.fillStyle = 'rgba(120,170,220,.55)'; g.fillRect(cx - 15, fy - 22, 30, 20);
      g.fillStyle = CD; g.fillRect(cx - 9, fy - 36, 3, 30); g.fillRect(cx + 6, fy - 36, 3, 30);
      g.fillStyle = CD; g.fillRect(cx - 12, fy - 38, 24, 3);
      if (live) for (let k = 0; k < 6; k++) { const ph = (time * 0.8 + k / 6) % 1, x = (k % 2 ? cx + 7.5 : cx - 7.5) + Math.sin(k * 3 + time * 3); g.fillStyle = 'rgba(240,250,255,.85)'; g.beginPath(); g.arc(x, fy - 4 - ph * 17, 1, 0, 7); g.fill(); }
      return 38;
    },
    recycleur(g, cx, fy, live, time) {
      cab(g, cx - 14, fy - 46, 28, 46);
      g.fillStyle = CD; g.beginPath(); g.arc(cx, fy - 30, 10, 0, 7); g.fill();
      g.save(); g.translate(cx, fy - 30); g.rotate(live ? time * 6 : 0.3);
      g.fillStyle = CM; for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.ellipse(4.5, 0, 4.5, 1.8, 0, 0, 7); g.fill(); }
      g.restore();
      g.fillStyle = 'rgba(30,24,22,.75)'; g.fillRect(cx - 9, fy - 12, 18, 4); g.fillStyle = GLOW(live); g.fillRect(cx - 8.5, fy - 11.5, live ? 17 : 4, 3);
      return 46;
    },
    burette(g, cx, fy, live) {
      g.fillStyle = CM; g.fillRect(cx - 12, fy - 3, 24, 3); g.fillStyle = CD; g.fillRect(cx - 10, fy - 64, 2, 61); g.fillRect(cx - 10, fy - 50, 12, 1.6);
      g.fillStyle = 'rgba(230,240,245,.8)'; g.fillRect(cx + 1, fy - 62, 4, 36); g.fillStyle = 'rgba(150,190,230,.85)'; g.fillRect(cx + 1, fy - (live ? 52 : 40), 4, live ? 26 : 14);
      g.fillStyle = CD; g.fillRect(cx + 2.4, fy - 26, 1.2, 5);
      g.fillStyle = 'rgba(230,240,245,.7)'; g.fillRect(cx - 4, fy - 15, 14, 12); g.fillStyle = live ? 'rgba(255,150,190,.75)' : 'rgba(200,220,240,.55)'; g.fillRect(cx - 4, fy - 10, 14, 7);
      return 64;
    },
    spectro(g, cx, fy, live, time) {
      cab(g, cx - 17, fy - 24, 34, 24);
      g.fillStyle = CD; g.fillRect(cx + 6, fy - 26, 7, 4);
      screenBox(g, cx - 13, fy - 19, 16, 10, live);
      trace(g, cx - 12, fy - 11, 14, live, time, (u, l) => (l ? -7 * Math.exp(-((u - 0.5) ** 2) / 0.02) : -0.5));
      return 26;
    },
    bouteille(g, cx, fy, live) {
      g.fillStyle = '#4f7fb0'; g.beginPath(); g.roundRect(cx - 7, fy - 56, 14, 56, [7, 7, 2, 2]); g.fill();
      g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(cx + 1, fy - 52, 6, 52);
      g.fillStyle = CD; g.fillRect(cx - 2, fy - 62, 4, 6); g.fillRect(cx - 5, fy - 64, 10, 2.4);
      g.fillStyle = CL; g.beginPath(); g.arc(cx + 8, fy - 60, 3.5, 0, 7); g.fill();
      g.strokeStyle = live ? '#1f7a5c' : '#b23a22'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(cx + 8, fy - 60); g.lineTo(cx + 8 + 2.6 * Math.cos(live ? -0.8 : 2.6), fy - 60 + 2.6 * Math.sin(live ? -0.8 : 2.6)); g.stroke();
      return 64;
    },
    /* Usine Sabatier */
    vanne(g, cx, fy, live) {
      g.fillStyle = CM; g.fillRect(cx - 20, fy - 18, 40, 6); g.fillStyle = CD; g.fillRect(cx - 6, fy - 22, 12, 14); g.fillRect(cx - 1, fy - 30, 2, 8); g.fillRect(cx - 5, fy - 8, 10, 8);
      g.strokeStyle = live ? '#74dbb6' : '#ff8266'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(cx, fy - 31, 8, 2.4, 0, 0, 7); g.stroke();
      return 34;
    },
    bain(g, cx, fy, live, time) {
      g.fillStyle = CM; g.beginPath(); g.moveTo(cx - 18, fy - 20); g.lineTo(cx + 18, fy - 20); g.lineTo(cx + 15, fy); g.lineTo(cx - 15, fy); g.closePath(); g.fill();
      g.fillStyle = live ? 'rgba(130,200,170,.8)' : 'rgba(150,120,90,.8)'; g.beginPath(); g.moveTo(cx - 16, fy - 14);
      for (let k = 0; k <= 32; k++) g.lineTo(cx - 16 + k, fy - 14 + (live ? 0.8 * Math.sin(k * 0.6 + time * 4) : 0));
      g.lineTo(cx + 14, fy - 2); g.lineTo(cx - 14, fy - 2); g.closePath(); g.fill();
      return 22;
    },
    reacteur(g, cx, fy, live) {
      g.fillStyle = CL; g.beginPath(); g.roundRect(cx - 10, fy - 62, 20, 62, [10, 10, 2, 2]); g.fill();
      g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(cx + 2, fy - 56, 8, 56);
      g.fillStyle = CD; g.fillRect(cx - 18, fy - 48, 8, 3); g.fillRect(cx + 10, fy - 20, 9, 3); g.fillRect(cx - 2, fy - 70, 4, 9);
      g.fillStyle = live ? 'rgba(255,170,90,.9)' : '#3a2a24'; g.beginPath(); g.arc(cx, fy - 32, 4, 0, 7); g.fill();
      return 70;
    },
    spectroIR(g, cx, fy, live, time) {
      cab(g, cx - 16, fy - 30, 32, 30);
      screenBox(g, cx - 12, fy - 26, 24, 13, live);
      trace(g, cx - 11, fy - 22, 22, live, time, (u, l) => (l ? 7 * Math.exp(-((u - 0.62) ** 2) / 0.003) + 3 * Math.exp(-((u - 0.8) ** 2) / 0.004) : 0.5));
      g.fillStyle = CD; g.fillRect(cx - 12, fy - 8, 10, 3);
      return 30;
    },
    rincage(g, cx, fy, live, time) {
      g.fillStyle = CD; g.fillRect(cx - 14, fy - 16, 2, 16); g.fillRect(cx + 4, fy - 16, 2, 16);
      g.fillStyle = CM; g.fillRect(cx - 17, fy - 26, 26, 10); g.fillStyle = CD; g.fillRect(cx - 6, fy - 38, 2, 12); g.fillRect(cx - 6, fy - 38, 7, 2);
      if (live) { g.fillStyle = 'rgba(160,200,240,' + (0.6 + 0.3 * Math.sin(time * 9)).toFixed(3) + ')'; g.fillRect(cx, fy - 36, 1.2, 10); }
      g.fillStyle = '#e0c06a'; g.fillRect(cx + 9, fy - 16, 9, 16); g.fillStyle = CD; g.fillRect(cx + 11, fy - 19, 4, 3);
      return 38;
    },
    /* Habitat Fourier */
    chauffage(g, cx, fy, live, time) {
      cab(g, cx - 16, fy - 28, 32, 28);
      for (let k = 0; k < 3; k++) {
        g.strokeStyle = live ? 'rgba(255,' + (110 + Math.round(40 * Math.sin(time * 3 + k))) + ',60,.95)' : '#6a4a40'; g.lineWidth = 1.6; g.beginPath();
        for (let j = 0; j <= 22; j++) { const x = cx - 11 + j, y = fy - 22 + k * 6 + (j % 4 < 2 ? -1 : 1); j ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      return 28;
    },
    conduites(g, cx, fy, live) {
      const c = live ? 'rgba(120,170,220,.9)' : 'rgba(225,240,250,.95)';
      g.fillStyle = CM; g.fillRect(cx - 20, fy - 34, 40, 6); g.fillRect(cx - 20, fy - 20, 40, 6); g.fillRect(cx + 8, fy - 34, 6, 34);
      g.fillStyle = c; g.fillRect(cx - 20, fy - 32.5, 40, 3); g.fillRect(cx - 20, fy - 18.5, 40, 3);
      if (!live) for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(240,250,255,.9)'; g.fillRect(cx - 18 + k * 8, fy - 28, 1.2, 2.5); }
      g.fillStyle = CL; g.beginPath(); g.arc(cx - 6, fy - 42, 5, 0, 7); g.fill();
      g.strokeStyle = CD; g.lineWidth = 0.9; g.beginPath(); g.moveTo(cx - 6, fy - 42); g.lineTo(cx - 6 + 3.4 * Math.cos(live ? -0.6 : -2.4), fy - 42 + 3.4 * Math.sin(live ? -0.6 : -2.4)); g.stroke();
      g.fillStyle = CD; g.fillRect(cx - 7, fy - 37, 2, 3);
      return 47;
    },
    radiateur(g, cx, fy, live, time) {
      g.fillStyle = CD; g.fillRect(cx - 14, fy - 4, 2, 4); g.fillRect(cx + 12, fy - 4, 2, 4);
      for (let k = 0; k < 7; k++) { g.fillStyle = CL; g.beginPath(); g.roundRect(cx - 15 + k * 4.4, fy - 30, 3.4, 26, 1.5); g.fill(); }
      if (live) for (let k = 0; k < 3; k++) { g.strokeStyle = 'rgba(255,190,140,.45)'; g.lineWidth = 0.9; g.beginPath(); for (let j = 0; j <= 10; j++) { const x = cx - 8 + k * 8 + Math.sin(j * 0.9 + time * 3) * 1.2, y = fy - 33 - j; j ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      return 44;
    },
    venturi(g, cx, fy, live, time) {
      g.fillStyle = CD; g.fillRect(cx - 14, fy - 10, 2, 10); g.fillRect(cx + 12, fy - 10, 2, 10);
      g.fillStyle = CL; g.beginPath(); g.moveTo(cx - 20, fy - 20); g.lineTo(cx - 7, fy - 20); g.lineTo(cx - 3, fy - 16); g.lineTo(cx + 3, fy - 16); g.lineTo(cx + 7, fy - 20); g.lineTo(cx + 20, fy - 20);
      g.lineTo(cx + 20, fy - 8); g.lineTo(cx + 7, fy - 8); g.lineTo(cx + 3, fy - 12); g.lineTo(cx - 3, fy - 12); g.lineTo(cx - 7, fy - 8); g.lineTo(cx - 20, fy - 8); g.closePath(); g.fill();
      const lv = live ? [14, 7] : [3, 3];
      [[cx - 12, lv[0]], [cx, lv[1]]].forEach(([x, l]) => { g.fillStyle = 'rgba(230,240,245,.8)'; g.fillRect(x - 1.5, fy - 40, 3, 20); g.fillStyle = 'rgba(120,170,220,.9)'; g.fillRect(x - 1.5, fy - 20 - l, 3, l); });
      if (live) { g.fillStyle = 'rgba(120,170,220,.9)'; for (let k = 0; k < 3; k++) { const x = cx - 18 + ((time * 14 + k * 13) % 36); g.fillRect(x, fy - 14.5, 2, 1); } }
      return 40;
    },
    sonde(g, cx, fy, live) {
      g.fillStyle = CM; g.fillRect(cx - 8, fy - 4, 16, 4); g.fillStyle = CD; g.fillRect(cx - 1, fy - 30, 2, 26);
      g.fillStyle = 'rgba(230,240,245,.9)'; g.beginPath(); g.roundRect(cx - 3, fy - 62, 6, 32, 3); g.fill(); g.beginPath(); g.arc(cx, fy - 30, 4.5, 0, 7); g.fill();
      g.fillStyle = live ? '#c0392b' : '#7a5a52'; g.beginPath(); g.arc(cx, fy - 30, 3, 0, 7); g.fill(); g.fillRect(cx - 1, fy - (live ? 46 : 36), 2, live ? 16 : 6);
      for (let k = 0; k < 5; k++) { g.fillStyle = CD; g.fillRect(cx + 3, fy - 58 + k * 5, 2.5, 0.8); }
      return 62;
    },
    /* Pas de tir Newton */
    ordinateur(g, cx, fy, live, time) {
      cab(g, cx - 17, fy - 20, 34, 20);
      screenBox(g, cx - 16, fy - 38, 15, 12, live); screenBox(g, cx + 1, fy - 38, 15, 12, live);
      trace(g, cx - 15, fy - 28, 13, live, time, (u, l) => (l ? -9 * u * u : -0.5));
      if (live) { g.fillStyle = '#74dbb6'; for (let k = 0; k < 3; k++) g.fillRect(cx + 3, fy - 35 + k * 3.4, 4 + 6 * ((k + Math.floor(time * 2)) % 2), 1.2); }
      g.fillStyle = CD; g.fillRect(cx - 9, fy - 26, 2, 6); g.fillRect(cx + 7, fy - 26, 2, 6);
      return 39;
    },
    lanceur(g, cx, fy, live) {
      g.fillStyle = CM; g.fillRect(cx - 14, fy - 10, 28, 10); g.fillStyle = CD; g.fillRect(cx - 3, fy - 16, 6, 6);
      g.save(); g.translate(cx, fy - 14); g.rotate(-Math.PI / 4);
      g.fillStyle = CL; g.fillRect(0, -3.5, 30, 7); g.fillStyle = live ? '#ff9a5a' : '#3a2a24'; g.fillRect(28, -2.5, 2, 5);
      g.restore();
      return 38;
    },
    horloge(g, cx, fy, live, time) {
      g.fillStyle = CD; g.fillRect(cx - 1.2, fy - 30, 2.4, 30); g.fillStyle = CM; g.fillRect(cx - 8, fy - 3, 16, 3);
      g.fillStyle = CD; g.fillRect(cx - 18, fy - 46, 36, 16); g.fillStyle = SCR(live); g.fillRect(cx - 16, fy - 44, 32, 12);
      g.fillStyle = live ? '#74dbb6' : '#ff8266'; g.font = 'bold 8.5px "LM Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(live ? 'T−' + String(59 - Math.floor(time) % 60).padStart(2, '0') : '--:--', cx, fy - 37.6); g.textAlign = 'start';
      return 46;
    },
    liaison(g, cx, fy, live, time) {
      g.fillStyle = CM; g.fillRect(cx - 9, fy - 4, 18, 4); g.fillStyle = CD; g.fillRect(cx - 1.2, fy - 40, 2.4, 36);
      g.save(); g.translate(cx, fy - 44); g.rotate(-0.6);
      g.fillStyle = CL; g.beginPath(); g.ellipse(0, 0, 14, 5, 0, Math.PI, 0); g.fill(); g.fillStyle = CM; g.beginPath(); g.ellipse(0, 0, 14, 1.6, 0, 0, 7); g.fill();
      g.strokeStyle = CD; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-8, -1); g.lineTo(0, -10); g.lineTo(8, -1); g.stroke();
      g.restore();
      arcs(g, cx + 6, fy - 55, -1.1, 3, live, time);
      return 62;
    },
    ballon(g, cx, fy, live, time) {
      g.fillStyle = '#4f7fb0'; g.beginPath(); g.roundRect(cx + 6, fy - 22, 8, 22, [4, 4, 1, 1]); g.fill(); g.fillStyle = CD; g.fillRect(cx + 9, fy - 25, 2, 3);
      g.fillStyle = CM; g.fillRect(cx - 12, fy - 6, 10, 6);
      const r = live ? 13 : 7, by = fy - (live ? 56 : 18) + (live ? Math.sin(time * 1.5) : 0);
      g.strokeStyle = 'rgba(217,176,140,.8)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(cx - 7, fy - 6); g.lineTo(cx - 7, by + r); g.stroke();
      g.fillStyle = live ? 'rgba(240,235,225,.95)' : 'rgba(170,160,150,.85)'; g.beginPath(); g.ellipse(cx - 7, by, r * 0.9, r, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(cx - 10, by - r * 0.35, r * 0.25, r * 0.35, -0.4, 0, 7); g.fill();
      return live ? 69 : 26;
    }
  };
  const DEV_H = { console: 34, rtg: 56, pile: 30, condos: 36, capteur: 76, radio: 52, lidar: 40, fentes: 66, lunette: 46, sirene: 62,
    electrolyseur: 38, recycleur: 46, burette: 64, spectro: 26, bouteille: 64, vanne: 34, bain: 22, reacteur: 70, spectroIR: 30, rincage: 38,
    chauffage: 28, conduites: 47, radiateur: 44, venturi: 40, sonde: 62, ordinateur: 39, lanceur: 38, horloge: 46, liaison: 62, ballon: 69 };

  function revealK() { return reduce ? 1 : Math.min(1, Math.max(0, (t - enterT) / 0.7)); }
  function drawInterior(g, time) {
    if (st.mode !== 'room' || !INT[st.mod] || !st.devs || W <= 900) return;   /* écran étroit : baies HTML dans le panneau */
    const m = st.mod, GY = modY(m), cx0 = modX(m), x0 = cx0 - IW / 2, top = GY - IH, e = 1 - Math.pow(1 - revealK(), 3);
    const tm = reduce ? 0 : time;
    const wave = anims.find((a) => a.kind === 'wave' && a.mod === m), lit = st.mods[m] ? (wave ? Math.min(1, Math.max(0, (t - wave.t0) / 1.2)) : 1) : 0;
    g.save();
    const kc = cutK(m); g.translate(cx0, GY); g.scale(kc, kc); g.translate(-cx0, -GY);
    /* ouverture : la coupe monte depuis le sol */
    g.beginPath(); g.rect(x0 - 8, GY - (IH + 16) * e, IW + 16, (IH + 16) * e + 4); g.clip();
    /* ombre et coque (hachures : le mur est vu en coupe) */
    g.fillStyle = 'rgba(40,20,14,.35)'; g.beginPath(); g.ellipse(cx0, GY + 2, IW / 2 + 14, 6, 0, 0, 7); g.fill();
    g.fillStyle = CL; g.beginPath(); g.roundRect(x0 - 6, top - 6, IW + 12, IH + 6, [10, 10, 0, 0]); g.fill();
    g.save(); g.beginPath(); g.roundRect(x0 - 6, top - 6, IW + 12, IH + 6, [10, 10, 0, 0]); g.clip();
    g.strokeStyle = 'rgba(93,84,78,.55)'; g.lineWidth = 0.8;
    for (let x = x0 - 6 - IH; x < x0 + IW + 6; x += 4.5) { g.beginPath(); g.moveTo(x, GY); g.lineTo(x + IH + 6, top - 6); g.stroke(); }
    g.restore();
    /* pièce */
    const bg = g.createLinearGradient(0, top, 0, GY);
    bg.addColorStop(0, lit ? '#3b332d' : '#2a201c'); bg.addColorStop(1, lit ? '#4b4038' : '#352722');
    g.fillStyle = bg; g.beginPath(); g.roundRect(x0, top, IW, IH, [6, 6, 0, 0]); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 0.6;
    for (let x = x0 + 20; x < x0 + IW; x += 20) { g.beginPath(); g.moveTo(x, top + 8); g.lineTo(x, GY - 6); g.stroke(); }
    g.fillStyle = CD; g.fillRect(x0, GY - 6, IW, 6); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x0, GY - 6, IW, 1);
    /* éclairage : lumière chaude si le module est rétabli, veilleuses rouges sinon */
    for (let i = 0; i < 4; i++) {
      const lx = x0 + IW * (i + 0.5) / 4, pulse = 0.55 + (reduce ? 0 : 0.25 * Math.sin(tm * 2.2 + i));
      g.fillStyle = CD; g.fillRect(lx - 9, top + 2, 18, 2.5);
      const cone = g.createLinearGradient(0, top + 4, 0, GY);
      if (lit > 0) { cone.addColorStop(0, 'rgba(255,232,190,' + (0.32 * lit).toFixed(3) + ')'); cone.addColorStop(1, 'rgba(255,232,190,0)'); }
      else { cone.addColorStop(0, 'rgba(255,90,60,' + (0.2 * pulse).toFixed(3) + ')'); cone.addColorStop(1, 'rgba(255,90,60,0)'); }
      g.fillStyle = cone; g.beginPath(); g.moveTo(lx - 8, top + 4.5); g.lineTo(lx + 8, top + 4.5); g.lineTo(lx + 26, GY - 6); g.lineTo(lx - 26, GY - 6); g.closePath(); g.fill();
      g.fillStyle = lit > 0 ? 'rgba(255,240,210,' + (0.5 + 0.5 * lit).toFixed(3) + ')' : 'rgba(255,110,80,' + pulse.toFixed(3) + ')'; g.fillRect(lx - 7, top + 4.5, 14, 1.4);
    }
    /* balise du module, sur le toit : rouge clignotante en défaut, verte une fois le module rétabli */
    const bx = cx0, by = top - 9, bc = lit > 0 ? '116,219,182' : '255,110,80', bon = lit > 0 || reduce || Math.sin(tm * 4) > -0.2;
    g.fillStyle = CM; g.fillRect(bx - 5, top - 7, 10, 3); g.fillStyle = CD; g.fillRect(bx - 1, by + 1, 2, 3);
    if (bon) { const rg = g.createRadialGradient(bx, by, 0, bx, by, 9); rg.addColorStop(0, 'rgba(' + bc + ',.95)'); rg.addColorStop(1, 'rgba(' + bc + ',0)'); g.fillStyle = rg; g.beginPath(); g.arc(bx, by, 9, 0, 7); g.fill(); }
    g.fillStyle = 'rgb(' + bc + ')'; g.beginPath(); g.arc(bx, by, 2, 0, 7); g.fill();
    /* appareils, puis plaques d'état placées sans se chevaucher */
    const xs = slotsRef(m), plates = [];
    INT[m].forEach((kind, i) => {
      const d = st.devs[i] || { st: 0 }, fx = anims.find((a) => a.kind === 'fix' && a.id === d.id);
      const fk = fx ? (t - fx.t0) / 1.8 : 1, before = fx && fk < 0.42;
      const shown = before ? fx.from : d.st, kindSt = fixedSt(shown) ? 'ok' : shown === 3 ? 'warn' : 'bad';
      const flick = before && fk >= 0 && !reduce && Math.random() < 0.35;
      const hgt = DEV[kind](g, xs[i], GY - 6, kindSt === 'ok' || flick, tm);
      g.fillStyle = '#f1e3d3'; g.font = FONT(5.4); g.textAlign = 'center'; g.textBaseline = 'alphabetic';   /* numéro de l'appareil : contraste 5,9:1 sur le plancher */
      g.fillText(String(i + 1), xs[i], GY - 0.8); g.textAlign = 'start';
      const segs = plateSegs(kindSt, d.set), w = plateW(g, segs);
      let y = GY - 6 - hgt - 5;
      for (let guard = 0; guard < 6 && plates.some((q) => Math.abs(q.x - xs[i]) < (q.w + w) / 2 + 1.5 && Math.abs(q.y - y) < PH + 1.5); guard++) y -= PH + 2.5;
      plates.push({ x: xs[i], y, w, segs, kindSt, alpha: kindSt === 'bad' && !reduce ? 0.75 + 0.25 * (Math.sin(tm * 4 + i) > 0 ? 1 : 0) : 1 });
      if (fx && fk >= 0 && fk < 1) fixFx(g, xs[i], GY - 6 - hgt, fk);
    });
    for (const q of plates) plate(g, q.x, q.y, q.kindSt, q.segs, q.w, q.alpha);
    g.restore();
  }
  /* réparation : gerbe d'étincelles, puis cercle vert quand le voyant passe au vert */
  function fixFx(g, cx, cy, k) {
    if (k < 0.42) {
      const r = rng(11);
      for (let i = 0; i < 16; i++) {
        const a = -Math.PI * (0.15 + 0.7 * r()), v = 18 + 34 * r(), tt = (k * 1.8 + r() * 0.6) % 0.6;
        const x = cx + Math.cos(a) * v * tt, y = cy + 4 + Math.sin(a) * v * tt + 0.5 * 40 * tt * tt;
        g.strokeStyle = 'rgba(255,' + (200 + Math.round(55 * r())) + ',140,' + (1 - tt / 0.6).toFixed(3) + ')'; g.lineWidth = 0.9;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(a) * 2.5, y - Math.sin(a) * 2.5); g.stroke();
      }
    } else {
      const q = (k - 0.42) / 0.58;
      g.strokeStyle = 'rgba(116,219,182,' + (0.9 * (1 - q)).toFixed(3) + ')'; g.lineWidth = 1.6 * (1 - q) + 0.3;
      g.beginPath(); g.arc(cx, cy - 6, 6 + 26 * q, 0, 7); g.stroke();
    }
  }
  /* module rétabli : ondes lumineuses depuis la balise du toit de la coupe */
  function drawWaves(g) {
    for (const a of anims) {
      if (a.kind !== 'wave' || st.mode !== 'room' || st.mod !== a.mod) continue;
      const kc = cutK(a.mod), bx = modX(a.mod), by = modY(a.mod) - (IH + 9) * kc, k = (t - a.t0) / 2.4;
      for (let j = 0; j < 3; j++) {
        const q = k - j * 0.16; if (q <= 0 || q >= 1) continue;
        g.strokeStyle = 'rgba(116,219,182,' + (0.85 * (1 - q)).toFixed(3) + ')'; g.lineWidth = (2.4 * (1 - q) + 0.4) * kc;
        g.beginPath(); g.arc(bx, by, (8 + 110 * q) * kc, Math.PI, 2 * Math.PI); g.stroke();
      }
    }
  }
  function stepAnims() { anims = anims.filter((a) => t - a.t0 < (a.kind === 'wave' ? 2.6 : 1.9)); }
  /* une réparation vue dans la coupe : id de l'appareil, from = son état avant (0 ou 3), big = le module vient d'être rétabli */
  function addFix(m, id, from, big) {
    const d0 = t + Math.max(0.35, 0.75 - (t - enterT));
    anims.push({ kind: 'fix', mod: m, id, from, t0: d0 });
    if (big) anims.push({ kind: 'wave', mod: m, t0: d0 + 1.6 });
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
      cam.tz = 2.3 / cutK(st.mod); const ss = b * cam.tz;   /* plus la coupe est petite, plus on s'approche : même taille à l'écran */
      const panel = W > 900 ? Math.min(30 * 16 + 16, W * 0.5) : 0;
      cam.tx = modX(st.mod) + panel / 2 / ss; cam.ty = modY(st.mod) - 0.22 * H / ss;
    } else if (st.mode === 'launch') {
      const L = st.launch, tm = L ? L.time : 0, lift = L ? L.lift : 0;
      cam.tz = tm < T_LIFT ? 2.7 : 2.7 - 1.55 * Math.min(1, (tm - T_LIFT) / (A_START - T_LIFT));
      cam.tx = 1430; cam.ty = 455 - lift;
    } else if (st.mode === 'title') {
      cam.tz = 1.3; cam.tx = 1050; cam.ty = GY - 0.3 * H / (b * cam.tz);
    } else { cam.tz = 1; cam.tx = 800; cam.ty = GY - 0.1 * H / b; }
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
    /* 30 images/s suffisent pour la base ; le décollage tourne à la cadence de l'écran */
    const live = st.launch && !st.launch.done && st.launch.time >= A_START - 0.2;   /* la 3D à la cadence de l'écran ; le gros plan 2D reste à 30 images/s */
    if (now - last < (live ? 4 : 31)) { raf = requestAnimationFrame(frame); return; }
    /* gros plan 2D du décollage : si les images arrivent trop lentement (écran très fin, carte graphique modeste),
       la fumée est allégée tout de suite (lq = 1) */
    if (st.launch && !live && last) { const ft = now - last; lqEma = lqEma * 0.7 + Math.min(ft, 400) * 0.3; if (lqEma > 55) lq = 1; }
    if (last && !st.launch && (st.mode === 'hub' || st.mode === 'room')) slowWatch(now - last);
    last = now; t += dt;
    update(dt); draw();
    if (!reduce || (st.launch && !st.launch.done)) raf = requestAnimationFrame(frame);
  }
  function update(dt) {
    stepTod(); target();
    const k = reduce ? 1 : 1 - Math.pow(0.04, dt);
    cam.x += (cam.tx - cam.x) * k; cam.y += (cam.ty - cam.y) * (st.launch && st.launch.lift > 0 ? Math.max(k, 0.35) : k); cam.z += (cam.tz - cam.z) * k;
    stepParticles(dt); stepAnims();
    nextBolt -= dt; flash = Math.max(0, flash - dt * 3.2);
    if (flash <= 0) bolt = null;
    if (nextBolt <= 0 && st.p > 0.08) { bolt = makeBolt(); flash = 1; nextBolt = 3 + Math.random() * 6 / (0.3 + st.p); Sound.thunder(); }
    if (st.launch) {
      const L = st.launch; L.time += dt;
      const tt = Math.max(0, L.time - T_LIFT); L.lift = 0.5 * 26 * tt * tt * (1 + tt * 0.6);
      if (L.time < A_START && typeof Space3D !== 'undefined' && !lowG()) Space3D.prepare();
      /* fumée du pas de tir : environ 14 volutes par seconde (7 en mode allégé), 55 au plus (28) */
      if (L.time > 0.4 && L.time < A_START) {
        L.sm = (L.sm || 0) + dt * (lq || low || lowG() ? 7 : 14);
        for (; L.sm >= 1; L.sm--) if (smoke.length < (lq || low || lowG() ? 28 : 55)) smoke.push({ x: 1430 + (Math.random() - 0.5) * 40, y: 556, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 30, r: 14 + Math.random() * 22, a: 0.8 });
      }
      if (!L.docked && L.time >= DOCK_T) { L.docked = true; Sound.dock(); }
      if (!L.boom && L.time >= A_START + 3.5 && L.time < A_START + 4.5) { L.boom = true; if (Sound.boom) Sound.boom(); }
      if (!L.done && L.time >= END) { L.done = true; const cb = L.cb; setTimeout(cb, reduce ? 400 : 0); }
    }
    for (const s of smoke) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - 0.6 * dt; s.r += 26 * dt; s.a -= 0.11 * dt; }
    smoke = smoke.filter((s) => s.a > 0);
  }
  function draw() {
    if (!W) return;
    const t0 = performance.now();
    if (!lowG()) makeTextures();
    /* fondu enchaîné du gros plan 2D vers la 3D, dont le premier plan reprend le même cadrage */
    const L = st.launch, aA = L && L.time >= A_START ? (reduce ? 1 : sm((L.time - A_START) / A_FADE)) : 0;
    if (aA < 1) drawGround();
    if (aA > 0) drawSpace(L.time, aA);
    if (L && !reduce) cutFlash(L.time);
    drawGrain();
    drawLights(aA, t);
    measure(performance.now() - t0);
    if (frameCb) frameCb();
  }
  /* pendant le fondu enchaîné 2D → 3D : un léger voile lumineux, comme l'éclat de la flamme */
  function cutFlash(tm) {
    const u = tm - A_START - A_FADE * 0.45, a = Math.exp(-Math.pow(u / 0.4, 2));
    if (a < 0.01) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'rgba(255,226,190,' + (0.22 * a).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
  }
  function drawGround() {
    ensureWorld();
    const s = scaleNow(); clampCam(s);
    const L = st.launch, sh = L && !reduce && L.time > 0.8 && L.time < A_START ? 3.5 * Math.max(0, 1 - Math.abs(L.time - 2.2) / 2.4) : 0;
    const shx = (Math.random() - 0.5) * sh, shy = (Math.random() - 0.5) * sh;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = photo() ? '#5a3a2c' : '#4a2f25'; ctx.fillRect(0, 0, W, H);
    const gyS = (GY - cam.y) * s + H / 2; ctx.fillStyle = photo() ? '#3b271d' : '#4e2b1e'; ctx.fillRect(0, gyS, W, H - gyS);
    ctx.setTransform(s * dpr, 0, 0, s * dpr, (W / 2 - cam.x * s + shx) * dpr, (H / 2 - cam.y * s + shy) * dpr);
    ctx.imageSmoothingQuality = L ? 'medium' : 'high';
    ctx.drawImage(off, 0, 0, WW, WH);
    if (photo()) {   /* bas de la photo, sous le cadre du monde (vue d'ensemble avec le tableau de bord) */
      const th = terrainH(), ih = terrain.naturalHeight, sy = (WH - TY) / th * ih;
      if (TY + th > WH) ctx.drawImage(terrain, 0, sy, terrain.naturalWidth, ih - sy, 0, WH, WW, TY + th - WH);
      ctx.fillStyle = '#3b271d'; ctx.fillRect(0, TY + th - 1, WW, 900);
    }
    if (FRONT) { drawShadows(ctx); ctx.drawImage(FRONT, 0, 0, WW, WH); drawShadows(ctx, true); }
    if (RSH && !lowG()) {   /* ombre de la navette : s'efface dès qu'elle quitte le sol, ou quand le Soleil se couche */
      const a = Math.max(0, 1 - (st.launch ? st.launch.lift : 0) / 30) * sunLight();
      if (a > 0) { ctx.globalAlpha = 0.62 * a; ctx.drawImage(RSH, 1340, 545, 260, 155, 1340, 545, 260, 155); ctx.globalAlpha = 1; }
    }
    drawBeacons(ctx, t);
    drawEffects(ctx, t);
    drawRepair(ctx, t);
    rocket(ctx, st.launch ? st.launch.lift : 0, t);
    ctx.imageSmoothingQuality = 'low';
    for (const [i, q] of smoke.entries()) {
      const lit = lq ? 0 : Math.max(0, 1 - Math.abs(q.x - 1430) / 140) * (st.launch && st.launch.time < A_START ? 1 : 0);
      if (lowG()) { ctx.fillStyle = 'rgba(205,170,140,' + Math.max(0, q.a).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill(); }
      else if (BILLOW.length) {
        /* une volute plus grande que l'écran coûterait cher pour rien : on la plafonne et on l'estompe */
        let d = q.r * 2.6, al = Math.min(1, q.a * 0.9);
        const big = d * s / (W * 0.42);
        if (big > 1) { d /= big; al /= big * big; }
        if (al > 0.03) {
          ctx.save(); ctx.globalAlpha = al; ctx.translate(q.x, q.y); ctx.rotate(i * 1.7 + q.r * 0.01);
          ctx.drawImage(BILLOW[i % BILLOW.length], -d / 2, -d / 2, d, d); ctx.restore();
        }
      }
      if (lit > 0.05) { const rg = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r * 1.2); rg.addColorStop(0, 'rgba(255,196,120,' + (0.35 * lit * q.a).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,196,120,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * 1.2, 0, 7); ctx.fill(); }
    }
    drawStorm(ctx, t);
    drawDrift(ctx, t);
    /* la coupe d'un module est un schéma : la tempête ne la masque pas, seule la poussière passe devant */
    drawInterior(ctx, t);
    drawWaves(ctx);
    drawParticles(ctx);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (st.p > 0) { ctx.fillStyle = 'rgba(60,26,14,' + (0.32 * st.p).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    if (flash > 0) { ctx.fillStyle = 'rgba(255,230,200,' + (0.1 * flash).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    drawPuffs(t);
    const vg = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.8);
    vg.addColorStop(0, 'rgba(10,6,5,0)'); vg.addColorStop(1, 'rgba(10,6,5,.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
  function resize() {
    const r = cv.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (lc) { lc.width = cv.width; lc.height = cv.height; }
    target(); cam.x = cam.tx; cam.y = cam.ty; cam.z = cam.tz; draw();
  }
  /* ---------- jour et nuit ----------
     tod va de 0 (plein jour) à 1 (pleine nuit). Le passage est animé : le soir, le Soleil se couche lentement et la
     lumière baisse (fondu), tandis que Phobos se lève à l'ouest (il se lève à l'ouest et se couche à l'est, car il fait
     le tour de Mars plus vite qu'elle ne tourne sur elle-même) ; le matin, le Soleil remonte d'un coup, avec un léger
     rebond. Trois calques :
     - le canvas du monde, inchangé ;
     - un voile coloré (div en « multiply ») qui assombrit tout, tempête comprise, sans rien recalculer ;
     - le calque des lumières (canvas en « screen ») : Soleil et sa lueur bleue au couchant (la poussière martienne
       diffuse le bleu vers l'avant), étoiles et Voie lactée, Phobos, Deimos, la Terre, balises, hublots, projecteurs,
       éclairs et flamme de la navette, qui restent lumineux la nuit.
     En graphismes élevés, les ombres portées suivent le Soleil : elles s'allongent puis s'effacent quand il se couche. */
  const AMB_KEY = 'tsm-ambiance';
  let night = (() => { try { return localStorage.getItem(AMB_KEY) === 'nuit'; } catch (e) { return false; } })();
  let tod = night ? 1 : 0, todA = tod, todB = tod, todT0 = 0, todDur = 0, todPop = false;
  let veil = null, veilKey = '', lc = null, lx = null, SKY = null, STARF = null, SKYT = null, skyKey = '', SHM = [];
  const easeIO = (u) => u * u * (3 - 2 * u);
  const easePop = (u) => { const c = 1.7, v = u - 1; return 1 + (c + 1) * v * v * v + c * v * v; };   /* dépasse un peu, puis revient */
  function stepTod() {
    if (todDur <= 0) return;
    const u = Math.min(1, (performance.now() - todT0) / todDur);
    tod = todA + (todB - todA) * (todPop ? easePop(u) : easeIO(u));
    if (u >= 1) { tod = todB; todDur = 0; }
  }
  /* trajet du Soleil : de sa place de l'après-midi jusque sous l'horizon, à droite */
  const horizonY = () => (lowG() || !terrain ? 505 : HZ);
  function sunPos(p) {
    const s0 = lowG() || !terrain ? [1262, 236] : SUNP, hz = horizonY(), q = Math.max(-0.25, p * 1.15);
    return [s0[0] + 150 * q, s0[1] + (hz + 80 - s0[1]) * (0.62 * q + 0.38 * q * Math.abs(q))];
  }
  /* part de la lumière directe du Soleil (1 l'après-midi, 0 une fois couché) */
  function sunLight() {
    const s0 = sunPos(0), sp = sunPos(tod), hz = horizonY();
    return sm(Math.max(0, Math.min(1, (hz - sp[1]) / (hz - s0[1]))) / 0.45);
  }
  /* ombres pour quelques positions du Soleil le long de son trajet ; entre deux, fondu de l'une à l'autre */
  const SHQ = [0, 0.22, 0.44, 0.62];
  function shadowAt(i) {
    const [x, y] = sunPos(SHQ[i]), el = Math.atan((HZ - y) / FP);
    if (el < 0.015) return null;
    const mk = document.createElement('canvas'); mk.width = WW; mk.height = WH;
    const m = mk.getContext('2d');
    for (const d of MODC) castInto(m, d.c, d.x0, d.y0, d.x0, d.x1, d.q.X, d.q.Y, d.q.Z, (x - WW / 2) / FP, el);
    const sh = softShadow(mk);
    if (BERM) {   /* la même ombre, sur le sable du premier plan */
      const o = document.createElement('canvas'); o.width = WW; o.height = WH; const og = o.getContext('2d');
      og.drawImage(sh, 0, 0); og.globalCompositeOperation = 'destination-in'; og.drawImage(BERM, 0, 0); sh.berm = o;
    }
    return sh;
  }
  let shTimer = 0;
  function prepShadows() {   /* les autres ombres se calculent quand le navigateur est libre, une par une */
    clearTimeout(shTimer);
    const next = () => { const i = SHM.findIndex((v, k) => v === undefined && k < SHQ.length); const j = i < 0 ? SHM.length : i;
      if (j >= SHQ.length || !FRONT) return; try { SHM[j] = shadowAt(j); } catch (e) { SHM[j] = null; } shTimer = setTimeout(next, 250); };
    shTimer = setTimeout(next, 1500);
  }
  function drawShadows(g, onSand) {
    const li = sunLight(); if (li <= 0.01) return;
    const q = Math.max(0, Math.min(SHQ[SHQ.length - 1], tod * 1.15));
    let i = 0; while (i < SHQ.length - 2 && q > SHQ[i + 1]) i++;
    const f = Math.max(0, Math.min(1, (q - SHQ[i]) / (SHQ[i + 1] - SHQ[i])));
    const need = (k) => { if (SHM[k] === undefined) { try { SHM[k] = shadowAt(k); } catch (e) { SHM[k] = null; } } return SHM[k]; };
    const pick = (c) => (c && onSand ? c.berm : c);
    const a = pick(need(i)), b = f > 0.02 ? pick(need(i + 1)) : null;
    if (a) { g.globalAlpha = 0.62 * li * (b ? 1 - f : 1); g.drawImage(a, 0, 0, WW, WH); }
    if (b) { g.globalAlpha = 0.62 * li * f; g.drawImage(b, 0, 0, WW, WH); }
    g.globalAlpha = 1;
  }

  /* ciel ouvert : là où l'on voit le ciel (ni sol, ni module, ni navette) ; étoiles et astres n'apparaissent que là */
  function buildSky() {
    SKY = document.createElement('canvas'); SKY.width = WW; SKY.height = WH;
    const m = SKY.getContext('2d');
    m.fillStyle = '#fff'; m.fillRect(0, 0, WW, WH);
    m.globalCompositeOperation = 'destination-out';
    if (!lowG() && terrain) { for (let i = 0; i < 4; i++) m.drawImage(terrain, 0, TY, WW, terrainH()); m.fillRect(0, HZ - 6, WW, WH); }   /* la brume de la photo cache aussi les étoiles */
    else { m.fillStyle = '#000'; ridge(m, 478, 70, 0.006, nz, '#000'); }
    if (FRONT) m.drawImage(FRONT, 0, 0, WW, WH); else flatBuildings(m);
    STARF = null; skyKey = '';
  }
  /* étoiles (et Voie lactée : photo de l'ESO en graphismes élevés), une fois pour toutes */
  function makeStars() {
    const c = document.createElement('canvas'); c.width = WW; c.height = WH;
    const g = c.getContext('2d'), r = rng(77);
    const mw = !lowG() && typeof Space3D !== 'undefined' && Space3D.images ? Space3D.images().mw : null, mwOk = !!(mw && mw.complete && mw.naturalWidth);
    g.save(); g.translate(820, 230); g.rotate(-0.42);
    if (mwOk) {   /* bande centrale de la Voie lactée, posée en travers du ciel */
      const iw = mw.naturalWidth, ih = mw.naturalHeight;
      g.globalAlpha = 0.36; g.drawImage(mw, iw * 0.2, ih * 0.36, iw * 0.6, ih * 0.28, -1100, -170, 2200, 340);
    } else {
      for (let i = 0; i < 14; i++) {
        const x = -1000 + i * 150 + r() * 60, w = 160 + r() * 140, rg = g.createRadialGradient(x, 0, 0, x, 0, w);
        rg.addColorStop(0, 'rgba(170,176,200,.12)'); rg.addColorStop(1, 'rgba(170,176,200,0)');
        g.save(); g.scale(1, 0.32); g.fillStyle = rg; g.beginPath(); g.arc(x, 0, w, 0, 7); g.fill(); g.restore();
      }
    }
    g.restore();
    for (let i = 0; i < 900; i++) {
      const x = r() * WW, y = r() * (horizonY() - 10), b = Math.pow(r(), 3), rad = 0.35 + 1.1 * b, hue = r();
      g.fillStyle = 'rgba(' + (hue < 0.2 ? '200,215,255' : hue > 0.85 ? '255,228,200' : '238,238,246') + ',' + (0.35 + 0.65 * b).toFixed(2) + ')';
      g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
      if (b > 0.75) { const rg = g.createRadialGradient(x, y, 0, x, y, 6); rg.addColorStop(0, 'rgba(220,228,255,.35)'); rg.addColorStop(1, 'rgba(220,228,255,0)'); g.fillStyle = rg; g.fillRect(x - 6, y - 6, 12, 12); }
    }
    g.globalCompositeOperation = 'destination-in'; g.drawImage(SKY, 0, 0);
    c.mw = mwOk;
    return c;
  }
  /* astres du moment : dessinés dans un calque du monde, gardé tant que rien ne change */
  function skyLayer() {
    const fx = stormFront(), key = tod.toFixed(3) + '|' + Math.round(fx / 6) + '|' + gfx;
    const mwReady = !lowG() && typeof Space3D !== 'undefined' && Space3D.images && (() => { const m = Space3D.images().mw; return !!(m && m.complete && m.naturalWidth); })();
    if (!STARF || (!STARF.mw && mwReady && tod > 0.3)) { if (tod > 0.3 || STARF) { STARF = makeStars(); skyKey = ''; } }
    if (key === skyKey && SKYT) return SKYT;
    skyKey = key;
    if (!SKYT) { SKYT = document.createElement('canvas'); SKYT.width = WW; SKYT.height = WH; }
    const g = SKYT.getContext('2d'), n = Math.max(0, tod), [sx, sy] = sunPos(tod), dusk = Math.exp(-Math.pow((n - 0.55) / 0.22, 2));
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, WW, WH);
    const halo = (x, y, r, stops) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, c]) => rg.addColorStop(o, c)); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
    /* le Soleil : petit disque blanc, halo bleuté ; au couchant, la lueur bleue s'élargit et la lumière baisse */
    const sl = sunLight(), sk = Math.max(0, 1 - n * 0.55);
    if (sy < horizonY() + 40) {
      halo(sx, sy, 620, [[0, 'rgba(120,96,80,' + (0.3 * sk * sl).toFixed(3) + ')'], [0.35, 'rgba(96,72,58,' + (0.12 * sk * sl).toFixed(3) + ')'], [1, 'rgba(96,72,58,0)']]);
      halo(sx, sy, 240 + 180 * dusk, [[0, 'rgba(118,146,178,' + (0.3 + 0.35 * dusk).toFixed(3) + ')'], [0.3, 'rgba(100,124,154,' + (0.16 + 0.2 * dusk).toFixed(3) + ')'], [0.7, 'rgba(90,108,132,.05)'], [1, 'rgba(90,108,132,0)']]);
      halo(sx, sy, 60, [[0, 'rgba(206,222,240,' + (0.65 * sk).toFixed(3) + ')'], [0.4, 'rgba(170,192,220,.25)'], [1, 'rgba(150,175,205,0)']]);
      halo(sx, sy, 14, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(250,252,255,.85)'], [1, 'rgba(230,238,250,0)']]);
      g.fillStyle = 'rgba(255,253,248,1)'; g.beginPath(); g.arc(sx, sy, 3.6, 0, 7); g.fill();
    }
    /* étoiles et Voie lactée */
    const sa = sm((n - 0.5) / 0.45);
    if (sa > 0 && STARF) { g.globalAlpha = sa; g.drawImage(STARF, 0, 0); g.globalAlpha = 1; }
    /* Phobos se lève à l'ouest (à gauche) ; Deimos, minuscule ; la Terre, point bleu au-dessus du couchant */
    const pa = sm((n - 0.3) / 0.5), pp = Math.max(0, Math.min(1, (n - 0.25) / 0.75));
    if (pa > 0) {
      const px = 70 + 330 * pp, py = horizonY() + 30 - (horizonY() - 120) * Math.sin(pp * Math.PI / 2);
      halo(px, py, 26, [[0, 'rgba(210,200,190,' + (0.25 * pa).toFixed(3) + ')'], [1, 'rgba(210,200,190,0)']]);
      g.save(); g.translate(px, py); g.rotate(-0.5);
      const pg = g.createLinearGradient(-5, 0, 5, 0); pg.addColorStop(0, 'rgba(120,112,106,' + pa.toFixed(3) + ')'); pg.addColorStop(1, 'rgba(226,214,200,' + pa.toFixed(3) + ')');
      g.fillStyle = pg; g.beginPath(); g.ellipse(0, 0, 6.2, 4.8, 0, 0, 7); g.fill(); g.restore();
      g.fillStyle = 'rgba(236,232,226,' + (0.8 * pa).toFixed(3) + ')'; g.beginPath(); g.arc(690, 132, 1.1, 0, 7); g.fill();
    }
    const ea = sm((n - 0.62) / 0.3);
    if (ea > 0) { halo(1352, horizonY() - 58, 7, [[0, 'rgba(170,205,255,' + (0.9 * ea).toFixed(3) + ')'], [0.35, 'rgba(150,190,255,' + (0.4 * ea).toFixed(3) + ')'], [1, 'rgba(150,190,255,0)']]); }
    /* seul le ciel ouvert, et pas à travers la poussière de la tempête */
    g.globalCompositeOperation = 'destination-in'; g.drawImage(SKY, 0, 0);
    if (fx > -130) {
      g.globalCompositeOperation = 'destination-out';
      const sg = g.createLinearGradient(fx - 40, 0, fx + 220, 0); sg.addColorStop(0, 'rgba(0,0,0,1)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sg; g.fillRect(-10, 0, fx + 230, WH);
    }
    g.globalCompositeOperation = 'source-over';
    return SKYT;
  }
  /* lumières de la base la nuit : balises, hublots, projecteurs, flaques de lumière au pied des modules, éclairs, flamme */
  function baseLights(g, n, time) {
    const a = sm((n - 0.42) / 0.45);
    const glow = (x, y, r, c, al) => { if (al <= 0.01) return; const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(' + c + ',' + al.toFixed(3) + ')'); rg.addColorStop(0.3, 'rgba(' + c + ',' + (al * 0.45).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
    if (a > 0) {
      FEET.forEach((list, m) => list.forEach(([u, v]) => {   /* éclairage extérieur : flaque chaude au pied */
        const [xa, y] = toW(m, u, GY), [xb] = toW(m, v, GY), k = PLACE[m].k, cx = (xa + xb) / 2, rx = (xb - xa) / 2 + 14 * k;
        g.save(); g.translate(cx, y + 2 * k); g.scale(1, 7 * k / rx); glow(0, 0, rx, '255,188,120', 0.32 * a); g.restore();
      }));
      st.mods.forEach((ok, i) => {
        const [x, y] = BEACON[i], on = ok || Math.sin(time * 4 + i) > -0.2;
        glow(x, y, 26, ok ? '116,219,182' : '255,110,80', (on ? 0.7 : 0.2) * a);
      });
      const kf = PLACE[4].k, warm = st.mods[4] || st.eff.warm;
      for (let k = -3; k <= 3; k++) {
        const [x, y] = toW(4, 905 + k * 21, 536 - Math.abs(k) * 1.5);
        glow(x, y, (warm ? 16 : 9) * kf, warm ? '255,206,140' : '210,70,46', (warm ? 0.85 : 0.45) * a);
      }
      if (st.eff.tower) for (const y of [330, 400, 470]) { const [x, yy] = toW(5, 1469, y); glow(x, yy, 22, '255,236,200', 0.8 * a); }
      if (bolt && flash > 0) {   /* éclair dans la tempête : bien visible la nuit (doux, et jamais en rafale) */
        g.save(); g.strokeStyle = 'rgba(255,236,210,' + (0.8 * flash * a).toFixed(3) + ')'; g.lineWidth = 2; g.shadowColor = 'rgba(255,220,180,.9)'; g.shadowBlur = 16;
        g.beginPath(); bolt.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); g.restore();
        glow(bolt[0][0], bolt[0][1] + 60, 260, '255,226,196', 0.16 * flash * a);
      }
    }
    const L = st.launch;   /* flamme de la navette : elle éclaire le pas de tir la nuit */
    if (L && L.time > 0.3 && L.time < A_START + 0.6 && n > 0.05) {
      const f = Math.min(1, (L.time - 0.3) / 1.2), y = 556 - L.lift;
      glow(1430, y, 230, '255,180,110', 0.5 * f * n); glow(1430, y - 4, 60, '255,236,200', 0.8 * f * n);
    }
  }
  /* voile de nuit : couleur de la lumière ambiante (blanc = aucun effet) */
  const VEIL = [[0, [255, 255, 255]], [0.4, [238, 196, 170]], [0.62, [150, 128, 150]], [0.8, [92, 94, 128]], [1, [64, 72, 110]]];
  function setVeil(n) {
    if (!veil) return;
    let i = 0; while (i < VEIL.length - 2 && n > VEIL[i + 1][0]) i++;
    const [u0, c0] = VEIL[i], [u1, c1] = VEIL[i + 1], f = Math.max(0, Math.min(1, (n - u0) / (u1 - u0)));
    const c = c0.map((v, k) => Math.round(v + (c1[k] - v) * f)), key = n < 0.004 ? 'off' : c.join(',');
    if (key === veilKey) return;
    veilKey = key;
    veil.style.opacity = key === 'off' ? '0' : '1';
    if (key !== 'off') veil.style.backgroundColor = 'rgb(' + key + ')';
  }
  function drawLights(aA, time) {
    if (!lc) return;
    const L = st.launch, lf = L ? 1 - sm((L.time - A_START + 0.3) / (A_FADE + 0.6)) : 1, n = Math.max(0, tod) * lf;   /* la nuit dure tout le gros plan ; la 3D, elle, suit la navette au soleil */
    setVeil(n);
    lx.setTransform(1, 0, 0, 1, 0, 0); lx.clearRect(0, 0, lc.width, lc.height);
    if (aA >= 1 || !off) return;
    const s = scaleNow();
    lx.setTransform(s * dpr, 0, 0, s * dpr, (W / 2 - cam.x * s) * dpr, (H / 2 - cam.y * s) * dpr);
    if (lf > 0) { lx.globalAlpha = tod > 0.02 ? lf : 1; lx.drawImage(skyLayer(), 0, 0, WW, WH); lx.globalAlpha = 1; }
    baseLights(lx, n, time);
  }
  function kick() { if (running && !raf) { last = 0; raf = requestAnimationFrame(frame); } }
  /* graphismes élevés : photos de l'espace chargées tôt, 3D et vue d'orbite préparées quand le navigateur est libre */
  let prepTimers = [];
  function prepHigh(d) {
    if (lowG() || typeof Space3D === 'undefined') return;
    prepTimers.forEach(clearTimeout);
    prepTimers = [setTimeout(() => { try { Space3D.preload(); } catch (e) { /* */ } }, d),
      setTimeout(() => { try { startMarsView(); } catch (e) { /* */ } }, d + 3000),
      setTimeout(() => { try { Space3D.prepareIdle(); } catch (e) { /* */ } }, d + 12000)];
  }

  return {
    mount(canvas) {
      cv = canvas; ctx = cv.getContext('2d');
      /* voile de nuit et calque des lumières, posés juste au-dessus du monde (sous les étiquettes) */
      try {
        veil = document.createElement('div'); veil.id = 'nuit'; veil.setAttribute('aria-hidden', 'true');
        lc = document.createElement('canvas'); lc.id = 'lumieres'; lc.setAttribute('aria-hidden', 'true'); lx = lc.getContext('2d');
        cv.after(veil, lc);
      } catch (e) { veil = lc = lx = null; }
      try { new ResizeObserver(resize).observe(cv); } catch (e) { window.addEventListener('resize', resize); }
      running = true; resize(); kick();
      /* les photos de l'espace se chargent tôt ; la 3D se prépare ensuite quand le navigateur est libre,
         longtemps avant le décollage, pour qu'il n'y ait pas d'à-coup au moment du passage en 3D */
      prepHigh(3000);
    },
    set(o) { Object.assign(st, o); if (reduce) { target(); cam.x = cam.tx; cam.y = cam.ty; cam.z = cam.tz; draw(); } },
    view(mode, mod) {
      if (mode === 'room' && (st.mode !== 'room' || st.mod !== mod)) enterT = t;   /* ouverture de la coupe */
      st.mode = mode; if (mod != null) st.mod = mod; if (reduce) { target(); cam.x = cam.tx; cam.y = cam.ty; cam.z = cam.tz; draw(); } kick(); },
    project(wx, wy) { const s = scaleNow(); return { x: (wx - cam.x) * s + W / 2, y: (wy - cam.y) * s + H / 2 }; },
    onFrame(fn) { frameCb = fn; },
    pause(b) { running = !b; if (running) kick(); },
    launch(cb) { st.mode = 'launch'; smoke = []; lqEma = 33; try { startMarsView(); } catch (e) { /* */ } if (typeof Space3D !== 'undefined') Space3D.reset(); st.launch = { time: reduce ? END : 0, lift: 0, cb, done: false, docked: reduce }; Sound.launch(); running = true; kick(); },
    /* « Passer la séquence » : aller directement à la navette amarrée */
    skipLaunch() { const L = st.launch; if (L && !L.done) { L.time = Math.max(L.time, END - 1.2); smoke = []; } },
    reset() { st.launch = null; smoke = []; rep = []; },
    /* réparation réussie : dans la vue en coupe du module, l'appareil répare ; sinon (base), étincelles sur le bâtiment */
    repair(m, big, id, from) {
      Sound.repair(big); if (reduce) return;
      if (id && st.mode === 'room' && st.mod === m && W > 900) addFix(m, id, from || 0, big); else addRepair(m, big);
      kick();
    },
    hasInterior(m) { return !!INT[m]; },
    devBox(m, i) { const hgt = DEV_H[INT[m][i]], x = slots(m)[i], k = cutK(m); return { x: x - 19 * k, y: modY(m) - (6 + hgt + 18) * k, w: 38 * k, h: (hgt + 18) * k }; },
    redraw() { draw(); },
    launchTime() { return st.launch ? st.launch.time : -1; },
    get reduce() { return reduce; },
    /* graphismes : 'high' (élevés) ou 'low' (légers) */
    get gfx() { return gfx; },
    /* ambiance : jour ou nuit, avec un passage animé (coucher lent, lever qui saute) */
    get night() { return night; },
    /* o.instant : sans passage animé ; o.keep : sans retenir le choix (aperçu de l'espace enseignant) */
    setNight(on, o) {
      on = !!on; o = o || {}; if (on === night) return;
      night = on; if (!o.keep) try { localStorage.setItem(AMB_KEY, on ? 'nuit' : 'jour'); } catch (e) { /* stockage indisponible */ }
      todA = tod; todB = on ? 1 : 0; todPop = !on; todT0 = performance.now();
      todDur = reduce || o.instant ? 0 : (on ? 4200 : 2400) * Math.min(1, Math.abs(todB - todA) + 0.15);
      if (!todDur) tod = todB;
      skyKey = ''; draw(); kick();
    },
    /* graphismes légers choisis automatiquement : '' (non), 'materiel', 'avant' (partie précédente) ou 'lent' */
    get gfxAuto() { return gfxAuto; },
    onGfxAuto(fn) { gfxAutoCb = fn; },
    setGfx(m) {
      m = m === 'low' ? 'low' : 'high';
      if (m === gfx || (st.launch && !st.launch.done)) return;
      gfx = m; gfxChosen = m; gfxAuto = '';
      try { localStorage.setItem(GFX_KEY, m); localStorage.removeItem(GFX_AUTO); } catch (e) { /* stockage indisponible */ }
      applyPlace(); offKey = '';
      if (m === 'high') { low = false; drawN = 0; drawCost = 0; win.slow = 0; win.from = performance.now() + 15000; loadTerrain(); prepHigh(500); }
      target(); cam.x = cam.tx; cam.y = cam.ty; cam.z = cam.tz; draw(); kick();
    },
    /* position d'une balise dans le décor (pour placer l'étiquette du module) */
    beacon(i) { return BEACON[i]; }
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
    launch() {
      if (!on || !ac) return;
      try {
        /* 3 s de grondement, joués en boucle (plus rapide à fabriquer que 19 s : pas d'à-coup à l'allumage) */
        const t0 = ac.currentTime, len = ac.sampleRate * 3, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); let b = 0;
        for (let i = 0; i < len; i++) { b = 0.985 * b + 0.015 * (Math.random() * 2 - 1); d[i] = b * 6; }
        const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 240;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.5, t0 + 2); g.gain.exponentialRampToValueAtTime(0.35, t0 + 12); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 18.5);
        s.loop = true; s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + 19);
      } catch (e) { /* son indisponible */ }
    },
    dock() { tone([98, 73], 0.16, 'square'); },
    /* bang du passage du mur du son : deux coups sourds rapprochés (onde en N) */
    boom() { if (!on || !ac) return; const t0 = ac.currentTime, len = ac.sampleRate * 0.9, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { const t = i / ac.sampleRate; b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 7 * (Math.exp(-t * 9) + 0.8 * (t > 0.12 ? Math.exp(-(t - 0.12) * 9) : 0)); } const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; g.gain.value = 0.32; s.connect(g); g.connect(ac.destination); s.start(t0); },
    thunder() { if (!on || !ac) return; const t0 = ac.currentTime, len = ac.sampleRate * 1.6, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { b = 0.995 * b + 0.005 * (Math.random() * 2 - 1); d[i] = b * 9 * Math.exp(-i / len * 3); } const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; g.gain.value = 0.25; s.connect(g); g.connect(ac.destination); s.start(t0); },
    get on() { return on; }
  };
})();
