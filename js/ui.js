'use strict';
/* ===================================================================
   Interface et règles du jeu
   =================================================================== */
const FMT = {
  E: { name: 'Express', min: 50, need: 1, desc: '50 min, 1 appareil par module' },
  S: { name: 'Standard', min: 90, need: 2, desc: '90 min, 2 appareils par module' },
  I: { name: 'Intégrale', min: 150, need: 5, desc: '150 min sur deux séances, les 30 pannes' },
  L: { name: 'Entraînement libre', min: 0, need: 3, desc: 'sans chronomètre' }
};
const PROF_CODE = 'PROF-KEPLER';
const KEY = 'tsm.save.v1';
const CONF = ['', 'Sûrs', 'Plutôt sûrs', 'Pas sûrs'];
const CHIP = { 0: ['c0', 'Non abordé'], 1: ['c1', 'Maîtrisé'], 2: ['c2', 'Réussi avec aide'], 3: ['c3', 'À revoir'], 4: ['c4', 'Réussi à la reprise'] };
let S = null, PROF = false, cur = null, ticker = 0, fxRepair = null;   /* fxRepair : réparation à animer au retour dans la base */

const $ = (s, r) => (r || document).querySelector(s);
function h(tag, attrs, html) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (k === 'class') e.className = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  if (html != null) e.innerHTML = html;
  return e;
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function store(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) { /* stockage indisponible */ } }
function loadSave() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && s.v === 1 ? s : null; } catch (e) { return null; } }
function save() { if (S && !S.demo) store(S); }
function clock(sec) { sec = Math.max(0, Math.round(sec)); const hh = Math.floor(sec / 3600), mm = Math.floor(sec % 3600 / 60), ss = sec % 60; return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(ss).padStart(2, '0'); }
function sol() { return 312 + Math.floor((S ? S.el : 0) / 3600); }
function stamp() { const m = Math.floor((S ? S.el : 0) / 60); return 'T+' + m + ' min'; }
/* ---------- clavier et lecteur d'écran : focus des dialogues et des changements d'écran ---------- */
let sheetOpener = null;
const focusLost = () => !document.activeElement || document.activeElement === document.body;
function trapFocus(layer) {   /* Tab et Maj+Tab restent dans le dialogue ouvert (aria-modal) */
  layer.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...layer.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === a || !layer.contains(document.activeElement))) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && (document.activeElement === z || !layer.contains(document.activeElement))) { e.preventDefault(); a.focus(); }
  });
}
function focusTitle(el) { if (el) { el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); } }
function toast(msg) { const t = h('div', { class: 'toast', role: 'status' }, msg); document.body.appendChild(t); setTimeout(() => t.remove(), 3800); }

/* ---------- état de la partie ---------- */
const need = () => FMT[S.fmt].need;
const nApp = (k) => k + ' appareil' + (k > 1 ? 's' : '');   /* « 1 appareil », « 2 appareils » */
const pidx = (id) => IDS.indexOf(id);
const variantOf = (id) => (S.num + pidx(id)) % 3;
function modDevs(m) { return PZ.filter((p) => p.mod === m); }
function modDone(m) { return modDevs(m).filter((p) => S.res[p.id] && S.res[p.id].st > 0).length; }
function modOk(m) { return modDone(m) >= need(); }
function ambers() { return PZ.filter((p) => S.res[p.id] && S.res[p.id].st === 3).length; }
function maxAmber() { return Math.round(6 * need() / 5); }
function allMods() { return MODS.every((_, m) => modOk(m)); }
function canLaunch() { return allMods() && ambers() <= maxAmber(); }
function recMod() { const s = (S.num - 1) % 6; for (let k = 0; k < 6; k++) { const m = (s + k) % 6; if (!modOk(m)) return m; } return -1; }
function recDev(m) { const d = modDevs(m), s = (S.num - 1 + m) % 5; for (let k = 0; k < 5; k++) { const p = d[(s + k) % 5]; if (!S.res[p.id]) return p.id; } return null; }
/* reprise d'un appareil « à revoir » : tout de suite si une question ratée a été reprise en mode guidé,
   sinon après une autre panne (espacement) */
function canRetry(r) { return r && r.st === 3 && (r.gd || S.seq > r.at); }
function progress() { return S.fmt === 'L' ? 0.18 : Math.min(1, Math.max(0, 1 - S.left / S.dur)); }
function log(text, who) { S.journal.push({ t: stamp(), who: who || 'Kepler', text }); if (S.journal.length > 60) S.journal.shift(); }
function syncScene() { if (!S) return; Scene.set({ p: progress(), mods: MODS.map((_, m) => (modOk(m) ? 1 : 0)), eff: effects() }); Sound.level(progress()); }

/* ---------- réglages : la valeur trouvée par l'équipe règle l'appareil ----------
   À la réussite d'une panne, on garde la dernière réponse (valeur tapée, ou conclusion
   si la panne se termine par un choix) : elle s'affiche sur l'écran du module.
   effects() traduit quelques réglages en éléments visibles du décor (scene.js). */
const fixedOk = (id) => { const r = S && S.res[id]; return r && (r.st === 1 || r.st === 2 || r.st === 4) ? r : null; };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
function effects() {
  const r2A = fixedOk('2A'), r3A = fixedOk('3A'), r4C = fixedOk('4C');
  const p3A = PZ[pidx('3A')], nO = r3A && p3A.vars[r3A.v] ? p3A.vars[r3A.v].nO : 0;
  return {
    sol: fixedOk('1E') ? 1 : 0,                                        /* capteur de jour : panneaux solaires actifs */
    ant: r2A ? clamp01(((isFinite(r2A.val) ? r2A.val : 2.4)) / 3) : 0,  /* vitesse du Galilée (km/s) : cadence des ondes de l'antenne */
    o2: r3A ? clamp01(nO / 6) : 0,                                      /* dioxygène produit : jauge du réservoir */
    eta: r4C ? clamp01((isFinite(r4C.val) ? r4C.val : 85) / 100) : 0,   /* rendement : panache de la cheminée */
    warm: fixedOk('5C') ? 1 : 0,                                        /* radiateurs : hublots chauds */
    tower: fixedOk('6A') ? 1 : 0                                        /* ordinateur de vol : feux de la tour */
  };
}
function plainShort(html) {
  const d = document.createElement('div'); d.innerHTML = html;
  let t = d.textContent.trim();
  for (const cut of [' : ', ' (', ', ']) { const i = t.indexOf(cut); if (i > 0) t = t.slice(0, i); }
  return t;
}
function reglage(steps, vals) {
  const k = steps.length - 1, s = steps[k], v = vals && vals[k];
  /* dernière question non reposée (reprise ciblée) : l'appareil prend la bonne valeur */
  if (!v) return s.kind === 'num' ? { val: s.ans, set: n(s.ans, 3) + (s.unit ? NN + tex(s.unit) : '') } : { set: esc(plainShort(ansText(s))) };
  if (s.kind === 'num') return { val: v.x, set: n(v.x, 3) + (s.unit ? NN + tex(s.unit) : '') };
  if (s.kind === 'slots') return { set: esc(plainShort(ansText(s))) };
  return { set: esc(plainShort(v.t)) };
}

function newGame(o) {
  const f = FMT[o.fmt];
  S = { v: 1, fmt: o.fmt, cls: o.cls, team: o.team, num: o.num, players: o.players, t0: Date.now(), dur: f.min * 60, left: f.min * 60, el: 0,
    res: {}, pend: {}, seq: 0, journal: [], end: null, warned: false, auth: false, ok: MODS.map(() => 0), demo: !!o.demo };
  const m = recMod();
  log('Ici le Galilée. Une tempête de poussière arrive par l\'ouest et a mis les six modules de Kepler en défaut. ' + (S.fmt === 'L' ? 'Prenez le temps qu\'il faut : nous restons en orbite.' : 'Nous ne pouvons rester en orbite que ' + f.min + ' minutes.') + ' Rétablissez chaque module, puis décollez avec la Du Châtelet.', 'Galilée');
  log('Un module est rétabli quand ' + (need() > 1 ? need() + ' de ses appareils ont été traités' : 'un de ses appareils a été traité') + '. Commencez par le module ' + MODS[m].full + ' : les autres équipes sont réparties ailleurs.', 'Galilée');
  save();
}

/* ---------- squelette de l'écran ---------- */
function ui() { return $('#ui'); }
function clearUI() { ui().innerHTML = ''; $('#spots').innerHTML = ''; Scene.onFrame(null); }

function hud() {
  const bar = $('#hud');
  if (!S) { bar.hidden = true; return; }
  bar.hidden = false;
  const ae = document.activeElement, keep = ae && bar.contains(ae) && ae.dataset ? ae.dataset.k : null;
  const L = S.fmt === 'L', p = progress(), km = Math.max(0, Math.round(60 * (1 - p)));
  const cls = L ? '' : (S.left <= 300 ? 'crit' : S.left <= 900 ? 'low' : '');
  bar.innerHTML = '';
  bar.append(
    h('div', { class: 'who' }, '<b>' + esc(S.team) + '</b><span>Base Kepler, sol ' + sol() + '. Classe ' + esc(S.cls) + ', équipe ' + S.num + (PROF ? ', mode enseignant' : '') + '</span>'),
    h('div', { class: 'clock', 'aria-live': 'off' }, L
      ? '<div><small>Entraînement libre</small><strong>' + clock(S.el) + '</strong></div>'
      : '<div class="' + cls + '"><small>Fenêtre de tir</small><strong>' + clock(S.left) + '</strong></div><div><small>Front de poussière</small><strong>' + km + '&nbsp;km</strong></div>'),
    h('div', { class: 'tools' })
  );
  const tools = bar.lastChild;
  /* graphismes : légers (décor dessiné d'origine, décollage en 2D) ou élevés (photo de Mars, modules réalistes, 3D) */
  if (Scene.setGfx) {
    const gx = h('div', { class: 'gfx', role: 'group', 'aria-label': 'Graphismes' });
    for (const [m, word, tip, msg] of [
      ['low', 'légers', 'Décor dessiné et décollage en 2D : pour les ordinateurs modestes', 'Graphismes légers : décor dessiné et décollage en 2D.'],
      ['high', 'élevés', 'Photo de Mars, modules réalistes et décollage en 3D', 'Graphismes élevés : photo de Mars, modules réalistes et décollage en 3D.']]) {
      const auto = m === 'low' && Scene.gfx === 'low' && Scene.gfxAuto;   /* choisi automatiquement : on l'écrit */
      gx.append(h('button', { class: 'btn small', 'data-k': 'gfx-' + m, 'aria-pressed': Scene.gfx === m ? 'true' : 'false', title: auto ? tip + ' (choisi automatiquement)' : tip,
        onclick: () => { if (Scene.gfx === m) return; Scene.setGfx(m); hud(); toast(msg); } }, '<span class="gw">Graphismes </span>' + word + (auto ? ' (auto)' : '')));
    }
    tools.append(gx);
  }
  /* ambiance : jour ou nuit (icônes soleil et lune, avec leur nom) */
  if (Scene.setNight) {
    const ico = (d) => '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' + d + '</svg>';
    const sun = ico('<circle cx="8" cy="8" r="3.2" fill="currentColor"/><g stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3"/></g>');
    const moon = ico('<path d="M10.8 1.6a6.6 6.6 0 1 0 3.6 10.2A5.4 5.4 0 0 1 10.8 1.6z" fill="currentColor"/>');
    const ax = h('div', { class: 'amb', role: 'group', 'aria-label': 'Ambiance' });
    for (const [on, icon, word, tip, msg] of [
      [false, sun, 'Jour', 'Passer au jour', 'Le jour se lève sur la base.'],
      [true, moon, 'Nuit', 'Passer à la nuit', 'La nuit tombe : le Soleil se couche et Phobos se lève à l\u2019ouest.']]) {
      ax.append(h('button', { class: 'btn small', 'data-k': 'amb-' + (on ? 'nuit' : 'jour'), 'aria-pressed': Scene.night === on ? 'true' : 'false', 'aria-label': word, title: tip,
        onclick: () => { if (Scene.night === on) return; Scene.setNight(on); hud(); toast(msg); } }, icon + '<span class="aw">' + word + '</span>'));
    }
    tools.append(ax);
  }
  if (!L && !S.end) tools.append(h('button', { class: 'btn small', 'data-k': 'pause', onclick: pauseGame }, 'Pause'));
  tools.append(
    h('button', { class: 'btn small', 'data-k': 'son', 'aria-pressed': Sound.on ? 'true' : 'false', onclick: (e) => { const on = Sound.toggle(); e.target.setAttribute('aria-pressed', on); e.target.textContent = on ? 'Son activé' : 'Son coupé'; syncScene(); } }, Sound.on ? 'Son activé' : 'Son coupé'),
    h('button', { class: 'btn small', 'data-k': 'bilan', onclick: () => showReport() }, 'Bilan'),
    h('button', { class: 'btn small', 'data-k': 'quitter', onclick: () => { save(); closeSheet(); S = null; PROF = false; showTitle(); } }, 'Quitter')
  );
  /* le bandeau est redessiné chaque seconde : le bouton qui avait le focus clavier le garde */
  if (keep) { const el = bar.querySelector('[data-k="' + keep + '"]'); if (el) el.focus(); }
}
function tick() {
  if (!S || S.end || S.paused) return;
  S.el++;
  if (S.fmt !== 'L') S.left = Math.max(0, S.left - 1);
  if (cur && !cur.done && !cur.preview && cur.mode === 'play') cur.dur++;
  if (S.fmt !== 'L' && !S.warned && S.left <= 600) {
    S.warned = true; log('Plus que dix minutes avant que la tempête n\'atteigne le pas de tir. Concentrez-vous sur ce qui manque pour décoller.', 'Galilée'); toast('Galilée : plus que dix minutes.'); refresh();
  }
  if (S.fmt !== 'L' && S.left <= 0) { endGame('T'); return; }
  if (S.el % 10 === 0) save();
  syncScene();
  const strong = $('#hud .clock strong');
  if (strong) hud();
}
function refresh() {
  if (!S) return; hud();
  /* une fiche de panne ou le bilan est ouvert : ne pas la fermer (l'écran dessous est redessiné à sa fermeture) */
  if ($('#sheet')) return;
  if (S.view === 'hub') showHub(); else if (S.view === 'room') showRoom(S.room);
}

/* ---------- écran titre ---------- */
function showTitle() {
  closeSheet(); clearUI(); $('#hud').hidden = true; Scene.reset(); Scene.set({ p: 0.12, mods: [0, 0, 0, 0, 0, 0] }); Scene.view('title'); Scene.pause(false);
  const prev = loadSave();
  const wrap = h('div', { class: 'title-screen' }), inner = h('div', { class: 'title-inner' });
  wrap.append(inner);
  inner.innerHTML = '<h1>Tempête sur Mars</h1>' +
    '<p class="lede">Sol 312, base Kepler, Arcadia Planitia. Une tempête de poussière fonce sur la base et a mis ses six modules en panne. Le vaisseau Galilée ne peut pas vous attendre longtemps en orbite : réparez ce que vous pouvez, puis décollez avec la navette Du Châtelet avant que la tempête n\'atteigne le pas de tir. <em>Chaque panne se répare avec une notion du programme de terminale.</em></p>';
  const form = h('form', { class: 'form', novalidate: true });
  const nums = Array.from({ length: 15 }, (_, i) => '<option>' + (i + 1) + '</option>').join('');
  form.innerHTML =
    '<label>Classe<input name="cls" maxlength="12" autocomplete="off" placeholder="ex. TG2"></label>' +
    '<label>Nom d\'équipage<input name="team" maxlength="24" autocomplete="off" placeholder="un pseudo, pas vos noms"></label>' +
    '<label>Numéro d\'équipe<select name="num">' + nums + '</select></label>' +
    '<label>Joueurs<select name="players"><option>1</option><option>2</option><option selected>3</option><option>4</option></select></label>' +
    '<div class="fmt" role="radiogroup" aria-label="Format de la mission">' + Object.keys(FMT).map((k) =>
      '<label><input type="radio" name="fmt" value="' + k + '"' + (k === 'S' ? ' checked' : '') + '>' + FMT[k].name + '<span>' + FMT[k].desc + '</span></label>').join('') + '</div>' +
    '<div class="wide row"><button class="btn primary" type="submit">Lancer la mission</button></div>';
  const err = h('p', { class: 'err', role: 'alert' });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form), cls = String(fd.get('cls')).trim(), team = String(fd.get('team')).trim();
    if (!cls || !team) { err.textContent = 'Indiquez la classe et un nom d\'équipage.'; return; }
    PROF = false;
    newGame({ cls, team, num: +fd.get('num'), players: +fd.get('players'), fmt: fd.get('fmt') });
    startPlay();
  });
  inner.append(form, err);
  if (prev && !prev.end) {
    inner.append(h('p', {}, ''), h('button', { class: 'btn', onclick: () => { S = prev; PROF = false; startPlay(); } },
      'Reprendre la mission de ' + esc(prev.team) + ' (' + (prev.fmt === 'L' ? 'entraînement' : clock(prev.left) + ' restantes') + ')'));
  }
  const links = h('div', { class: 'aside-links' });
  const rc = h('input', { 'aria-label': 'Code bilan à reprendre', placeholder: 'Coller un code bilan TSM1-…', autocomplete: 'off' });
  const pc = h('input', { 'aria-label': 'Code enseignant', placeholder: 'Code enseignant', autocomplete: 'off', type: 'password' });
  const lerr = h('p', { class: 'err', role: 'alert' });
  links.append(
    h('span', {}, 'Deuxième séance, ou autre ordinateur : reprenez la partie avec votre code bilan.'),
    h('div', { class: 'row' }), h('span', {}, 'Espace enseignant :'), h('div', { class: 'row' }), lerr);
  links.children[1].append(rc, h('button', { class: 'btn small', onclick: () => resumeFromCode(rc.value, lerr) }, 'Reprendre'));
  links.children[3].append(pc, h('button', { class: 'btn small', onclick: () => {
    if (pc.value.trim().toUpperCase() === PROF_CODE) { lerr.textContent = ''; showProf(); } else lerr.textContent = 'Code enseignant incorrect.';
  } }, 'Ouvrir'));
  pc.addEventListener('keydown', (e) => { if (e.key === 'Enter') links.children[3].lastChild.click(); });
  inner.append(links);
  inner.append(h('p', { class: 'credit' }, 'Paysage : panorama du rover Curiosity, cratère Gale (NASA/JPL-Caltech/MSSS). Carte de Mars : Solar System Scope (CC BY 4.0). Voie lactée : ESO/S. Brunier (CC BY 4.0).'));
  ui().append(wrap);
}
function resumeFromCode(code, errEl) {
  let d;
  try { d = decodeBilan(code, IDS); } catch (e) { errEl.textContent = e.message; return; }
  if (d.end === 'L' || d.end === 'T') { errEl.textContent = 'Cette mission est terminée : ouvrez plutôt une nouvelle mission.'; return; }
  const f = FMT[d.fmt];
  S = { v: 1, fmt: d.fmt, cls: d.cls || '?', team: d.team || 'Équipage', num: d.num || 1, players: d.players || 3, t0: Date.now(), dur: f.min * 60, left: d.fmt === 'L' ? 0 : d.left, el: d.el,
    res: {}, pend: {}, seq: 0, journal: [], end: null, warned: d.left <= 600, auth: false, ok: MODS.map(() => 0) };
  for (const id in d.res) { const r = d.res[id]; S.res[id] = { st: r.st, conf: r.conf, hints: r.hints, tries: r.tries, dur: [30, 90, 150, 240, 390, 600, 900, 1200][r.db], v: variantOf(id), at: 0 }; S.seq++; }
  S.ok = MODS.map((_, m) => (modOk(m) ? 1 : 0)); S.auth = canLaunch();
  log('Reprise de la mission. ' + Object.keys(S.res).length + ' appareils déjà traités.', 'Galilée');
  PROF = false; save(); startPlay();
}
function startPlay() {
  clearTimeout(ticker); clearInterval(ticker);
  S.paused = false; ticker = setInterval(tick, 1000);
  syncScene(); showHub();
}

/* ---------- la base (vue d'ensemble) ---------- */
function showHub() {
  closeSheet(); clearUI(); S.view = 'hub'; hud(); Scene.pause(false); Scene.view('hub'); syncScene();
  if (Scene.gfxAuto && Scene.gfx === 'low') tellGfx(Scene.gfxAuto);
  if (fxRepair) { Scene.repair(fxRepair.m, fxRepair.big); fxRepair = null; }
  const rm = recMod();
  const spots = $('#spots');
  const btns = MODS.map((m, i) => {
    const ok = modOk(i), b = h('button', { class: 'spot' + (ok ? ' ok' : '') + (i === rm ? ' hint' : ''), onclick: () => showRoom(i), 'aria-label': m.full + (ok ? ', module rétabli' : ', ' + nApp(modDone(i)) + ' traité' + (modDone(i) > 1 ? 's' : '') + ' sur ' + need()) },
      '<span class="tag"><span class="fn">' + m.fn + '</span><span class="nm"><span class="dot' + (ok ? ' ok' : '') + '"></span>' + m.name + '</span><span class="st">' + (ok ? 'Rétabli' : modDone(i) + ' / ' + nApp(need())) + (i === rm && !ok ? '<br>Commencez ici' : '') + '</span></span>');
    spots.append(b); return b;
  });
  Scene.onFrame(() => btns.forEach((b, i) => { const bc = Scene.beacon ? Scene.beacon(i) : BEACONS[i], q = Scene.project(bc[0], bc[1] - 10 - LIFT[i]); b.style.left = q.x + 'px'; b.style.top = q.y + 'px'; }));
  Scene.redraw();
  const dock = h('div', { class: 'dock' });
  const jr = h('div', { class: 'panel journal', 'aria-live': 'polite' }, '<h2>Journal de bord</h2>' + S.journal.slice().reverse().slice(0, 14).map((j) =>
    '<p class="' + (j.who === 'Galilée' ? 'ship' : '') + '"><b>' + j.t + ', ' + j.who + '</b>' + j.text + '</p>').join(''));
  const md = h('div', { class: 'panel' }, '<h2>Modules</h2>');
  const ul = h('ul', { class: 'mods' });
  MODS.forEach((m, i) => {
    const li = h('li'); const ok = modOk(i);
    li.append(h('button', { onclick: () => showRoom(i) }, '<span class="dot' + (ok ? ' ok' : '') + '"></span>' + m.full),
      h('span', { class: 'n' }, ok ? 'rétabli' : modDone(i) + ' / ' + need()));
    ul.append(li);
  });
  md.append(ul);
  const amb = ambers();
  if (amb) md.append(h('p', { class: 'small', style: 'color:var(--dust);margin:.5rem 0 0;font-size:.82em' }, amb + ' appareil' + (amb > 1 ? 's' : '') + ' en mode dégradé (' + maxAmber() + ' au plus pour décoller).'));
  const ln = h('div', { class: 'panel launch' }, '<h2>Décollage</h2>');
  if (canLaunch()) ln.append(h('p', {}, 'Les six modules répondent. Le Galilée autorise le décollage de la Du Châtelet.'), h('button', { class: 'btn primary', onclick: () => endGame('L') }, 'Décoller'));
  else {
    const left = MODS.filter((_, i) => !modOk(i)).length;
    let why = left ? 'Encore ' + left + ' module' + (left > 1 ? 's' : '') + ' à rétablir.' : '';
    if (amb > maxAmber()) why += ' Trop d\'appareils en mode dégradé : reprenez-en ' + (amb - maxAmber()) + ' avec de nouvelles valeurs (ils sont marqués en orange).';
    ln.append(h('p', {}, why.trim()), h('button', { class: 'btn', disabled: true }, 'Décoller'));
  }
  dock.append(jr, md, ln);
  ui().append(dock);
  if (focusLost()) { const b = ul.querySelectorAll('button')[rm >= 0 ? rm : 0]; if (b) b.focus({ preventScroll: true }); }
}

/* ---------- un module ---------- */
function devStatus(p) {
  const r = S.res[p.id];
  if (!r) return 'En défaut';
  return { 1: 'Réparé du premier coup', 2: 'Réparé avec de l\'aide', 4: 'Réparé à la reprise' }[r.st] ||
    (S.pend[p.id] && S.pend[p.id].mode === 'guide' ? 'Mode guidé en cours' : canRetry(r) ? 'À revoir : reprise possible avec de nouvelles valeurs' : 'Réparé en mode dégradé : reprise possible après une autre panne');
}
function showRoom(m) {
  closeSheet(); clearUI(); S.view = 'room'; S.room = m; hud(); Scene.pause(false);
  /* état des 5 appareils pour la vue en coupe dessinée par scene.js (écrans larges) */
  Scene.set({ devs: modDevs(m).map((p) => { const r = S.res[p.id]; return { id: p.id, st: r ? r.st : 0, set: r && r.st !== 3 ? r.set || '' : '' }; }) });
  Scene.view('room', m);
  const M = MODS[m], rd = modOk(m) ? null : recDev(m), fx = fxRepair && fxRepair.m === m ? fxRepair : null;
  fxRepair = null;
  if (fx) Scene.repair(m, fx.big, fx.id, fx.from);
  const pan = h('div', { class: 'panel room' });
  pan.append(h('button', { class: 'btn small back', onclick: showHub }, 'Retour à la base'));
  pan.append(h('h2', {}, '<small>Module ' + (modOk(m) ? 'rétabli' : 'en défaut') + '</small>' + M.full), h('p', {}, M.desc));
  const ul = h('ul', { class: 'devs' });
  modDevs(m).forEach((p) => {
    const r = S.res[p.id];
    const li = h('li'); ul.append(li);
    li.append(h('button', { class: 'dev' + (r ? ' s' + r.st : '') + (p.id === rd ? ' rec' : ''), 'data-id': p.id, onclick: () => openPuzzle(p.id) },
      '<b>' + p.dev + '</b><span>' + p.title + '. ' + devStatus(p) + (r && r.set && r.st !== 3 ? '. Réglé sur ' + r.set : '') + (p.id === rd ? '. Conseillé pour commencer' : '') + '</span>'));
  });
  /* vue en coupe : sur écran large, scene.js dessine le module ouvert et ses 5 appareils ; chaque appareil
     dessiné s'ouvre d'un clic (la liste du panneau reste l'accès au clavier, d'où tabindex -1 et aria-hidden).
     Sur écran étroit, le panneau couvre le décor : les 5 baies passent en tête du panneau. */
  if (innerWidth <= 900) pan.append(insideView(m, fx && fx.id, fx && fx.big));
  else {
    const hot = modDevs(m).map((p, i) => {
      const b = h('button', { class: 'devspot', tabindex: '-1', 'aria-hidden': 'true', title: p.dev + ' : ' + devStatus(p), onclick: () => openPuzzle(p.id) });
      $('#spots').append(b); return { b, i };
    });
    Scene.onFrame(() => {
      for (const { b, i } of hot) {
        const r = Scene.devBox(m, i), a = Scene.project(r.x, r.y), z = Scene.project(r.x + r.w, r.y + r.h);
        b.style.left = a.x + 'px'; b.style.top = a.y + 'px'; b.style.width = (z.x - a.x) + 'px'; b.style.height = (z.y - a.y) + 'px';
      }
    });
  }
  Scene.redraw();
  pan.append(ul, h('p', { class: 'note' }, 'Le module est rétabli quand ' + nApp(need()) + ' sur 5 ' + (need() > 1 ? 'ont été traités' : 'a été traité') + '. Un appareil raté passe en mode dégradé : vous pourrez le reprendre avec d\'autres valeurs après avoir traité une autre panne.'));
  ui().append(pan);
  if (focusLost()) { const rec = ul.querySelector('button.rec'); if (rec) rec.focus({ preventScroll: true }); else focusTitle(pan.querySelector('h2')); }
}

/* intérieur d'un module : chaque baie montre l'état de son appareil par un symbole et un texte,
   pas seulement par la couleur (✓ réparé et valeur réglée, ! mode dégradé, × en défaut).
   just : appareil qu'on vient de réparer (il s'allume) ; boot : le module vient d'être rétabli. */
function insideView(m, just, boot) {
  const M = MODS[m];
  const bays = modDevs(m).map((p) => {
    const r = S.res[p.id], fixd = r && r.st !== 3, cls = fixd ? 'on' : (r ? 'amb' : 'off');
    const val = fixd ? (r.set || 'réparé') : (r ? 'mode dégradé' : 'en défaut');
    return '<div class="bay ' + cls + (fixd && p.id === just ? ' just' : '') + '"><span class="lamp">' + (fixd ? '✓' : r ? '!' : '×') + '</span><span class="scr"><span>' + val + '</span></span><span class="nm">' + p.dev + '</span></div>';
  }).join('');
  return h('div', { class: 'inside m-' + M.key + (modOk(m) ? ' live' : '') + (boot ? ' boot' : ''), 'aria-hidden': 'true' },
    '<b>Intérieur du module ' + M.name + '</b><div class="bays">' + bays + '</div>');
}

/* ---------- figures ---------- */
const frn = (x, d) => fx(x, d);
function graphSVG(f, extra) {
  const Wd = 560, Ht = 300, l = 50, r = 14, t = 14, b = 34, pw = Wd - l - r, ph = Ht - t - b;
  const X = (x) => l + (x - f.x.min) / (f.x.max - f.x.min) * pw, Y = (y) => t + ph - (y - f.y.min) / (f.y.max - f.y.min) * ph;
  let s = '';
  const dx = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? 0 : (f.x.dec || 1)), dy = (v) => (f.y.dec != null ? f.y.dec : (Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 1));
  for (let v = f.x.min; v <= f.x.max + 1e-9; v += f.x.minor) s += '<line class="grid-min" x1="' + X(v) + '" x2="' + X(v) + '" y1="' + t + '" y2="' + (t + ph) + '"/>';
  for (let v = f.y.min; v <= f.y.max + 1e-9; v += f.y.minor) s += '<line class="grid-min" y1="' + Y(v) + '" y2="' + Y(v) + '" x1="' + l + '" x2="' + (l + pw) + '"/>';
  for (let v = f.x.min; v <= f.x.max + 1e-9; v += f.x.major) s += '<line class="grid-maj" x1="' + X(v) + '" x2="' + X(v) + '" y1="' + t + '" y2="' + (t + ph) + '"/><text class="tick" x="' + X(v) + '" y="' + (t + ph + 18) + '" text-anchor="middle">' + frn(v, dx(v)) + '</text>';
  for (let v = f.y.min; v <= f.y.max + 1e-9; v += f.y.major) s += '<line class="grid-maj" y1="' + Y(v) + '" y2="' + Y(v) + '" x1="' + l + '" x2="' + (l + pw) + '"/><text class="tick" x="' + (l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + frn(v, dy(v)) + '</text>';
  s += '<line class="axis" x1="' + l + '" x2="' + (l + pw) + '" y1="' + Y(f.y.min) + '" y2="' + Y(f.y.min) + '"/><line class="axis" x1="' + l + '" x2="' + l + '" y1="' + t + '" y2="' + (t + ph) + '"/>';
  if (f.asym != null) s += '<line class="asym" x1="' + l + '" x2="' + (l + pw) + '" y1="' + Y(f.asym) + '" y2="' + Y(f.asym) + '"/>';
  if (f.fn) {
    const xe = f.xEnd != null ? f.xEnd : f.x.max, pts = [];
    for (let k = 0; k <= 240; k++) { const x = f.x.min + (xe - f.x.min) * k / 240, y = f.fn(x); if (y >= f.y.min - 1e-9 && y <= f.y.max) pts.push(X(x).toFixed(1) + ',' + Y(y).toFixed(1)); }
    s += '<polyline class="curve" points="' + pts.join(' ') + '"/>';
  }
  (f.pts || []).forEach((p) => { s += '<circle class="pt" cx="' + X(p[0]) + '" cy="' + Y(p[1]) + '" r="3.6"/>'; });
  return { svg: '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" role="img" aria-label="' + esc(f.cap || 'Graphique') + '">' + s + (extra || '') + '</svg>', X, Y };
}
function figGraph(f) {
  const g = graphSVG(f), w = h('figure', { class: 'fig' });
  w.innerHTML = '<div class="graph"><div class="gy">' + f.y.label + '</div><div style="padding-top:1.3rem">' + g.svg + '</div><div class="gx">' + f.x.label + '</div></div>' + (f.cap ? '<figcaption>' + f.cap + '</figcaption>' : '');
  return w;
}
function figIR(f) {
  const Wd = 560, Ht = 270, l = 48, r = 14, t = 12, b = 40, pw = Wd - l - r, ph = Ht - t - b;
  const X = (s) => l + (4000 - s) / 3500 * pw, Y = (T) => t + ph - T / 100 * ph;
  const tr = (s) => { let T = 94 - 2 * Math.sin(s / 37) - 1.5 * Math.sin(s / 13); for (const [c, w, d] of f.bands) T -= d * Math.exp(-Math.pow((s - c) / w, 2)); return Math.max(3, T); };
  let svg = '';
  for (let s = 4000; s >= 500; s -= 100) svg += '<line class="grid-min" x1="' + X(s) + '" x2="' + X(s) + '" y1="' + t + '" y2="' + (t + ph) + '"/>';
  for (let s = 4000; s >= 500; s -= 500) svg += '<line class="grid-maj" x1="' + X(s) + '" x2="' + X(s) + '" y1="' + t + '" y2="' + (t + ph) + '"/><text class="tick" x="' + X(s) + '" y="' + (t + ph + 17) + '" text-anchor="middle">' + fx(s) + '</text>';
  for (let T = 0; T <= 100; T += 20) svg += '<line class="grid-maj" y1="' + Y(T) + '" y2="' + Y(T) + '" x1="' + l + '" x2="' + (l + pw) + '"/><text class="tick" x="' + (l - 6) + '" y="' + (Y(T) + 4) + '" text-anchor="end">' + T + '</text>';
  const pts = []; for (let s = 4000; s >= 500; s -= 5) pts.push(X(s).toFixed(1) + ',' + Y(tr(s)).toFixed(1));
  svg += '<polyline class="curve" style="stroke:var(--ink);stroke-width:1.5" points="' + pts.join(' ') + '"/>';
  svg += '<line class="axis" x1="' + l + '" x2="' + (l + pw) + '" y1="' + (t + ph) + '" y2="' + (t + ph) + '"/><line class="axis" x1="' + l + '" x2="' + l + '" y1="' + t + '" y2="' + (t + ph) + '"/>';
  const w = h('figure', { class: 'fig' });
  w.innerHTML = '<div class="graph"><div class="gy">Transmittance (%)</div><div style="padding-top:1.3rem"><svg viewBox="0 0 ' + Wd + ' ' + Ht + '" role="img" aria-label="Spectre infrarouge du contenu du fût">' + svg + '</svg></div><div class="gx">' + tex('Nombre d\'onde σ (cm^{−1})') + '</div></div><figcaption>Spectre infrarouge du contenu du fût.</figcaption>';
  return w;
}
function figTitr(f) {
  const F = { x: { min: 0, max: 25, major: 5, minor: 1 }, y: { min: 0, max: 14, major: 2, minor: 1 }, cap: 'Suivi pH-métrique du titrage' };
  const w = h('figure', { class: 'fig' }), pts = [];
  let vb = 0;
  const draw = () => {
    const g = graphSVG(Object.assign({}, F, { pts }));
    w.querySelector('.plot').innerHTML = g.svg;
    w.querySelector('output').innerHTML = tex('*V*_{B} = ' + fx(vb, 1) + ' mL ; pH = ' + fx(pHTitr(f, vb), 2));
  };
  w.innerHTML = '<div class="graph"><div class="gy">pH</div><div class="plot" style="padding-top:1.3rem"></div><div class="gx">' + tex('*V*_{B} (mL)') + '</div></div>' +
    '<div class="burette"></div><figcaption>Burette automatique : versez la solution d\'hydroxyde de sodium et observez le pH.</figcaption>';
  const add = (dv) => { if (vb + dv > 25.0001) return; vb = Math.round((vb + dv) * 10) / 10; pts.push([vb, pHTitr(f, vb)]); draw(); };
  const bar = w.querySelector('.burette');
  bar.append(h('button', { class: 'btn small', type: 'button', onclick: () => add(1) }, 'Verser 1,0 mL'), h('button', { class: 'btn small', type: 'button', onclick: () => add(0.2) }, 'Verser 0,2 mL'),
    h('button', { class: 'btn small', type: 'button', onclick: () => { vb = 0; pts.length = 0; pts.push([0, pHTitr(f, 0)]); draw(); } }, 'Vider le bécher'), h('output', { 'aria-live': 'polite' }));
  pts.push([0, pHTitr(f, 0)]); setTimeout(draw, 0);
  return w;
}
function figShot(f) {
  const Wd = 560, Ht = 230, gy = 200, x0 = 40, sc = 470 / (1.6 * f.d);
  const a = f.al * Math.PI / 180;
  const w = h('figure', { class: 'fig' });
  const base = '<line x1="0" x2="' + Wd + '" y1="' + gy + '" y2="' + gy + '" stroke="currentColor" stroke-width="2"/>' +
    '<line x1="' + x0 + '" y1="' + gy + '" x2="' + (x0 + 26 * Math.cos(a)) + '" y2="' + (gy - 26 * Math.sin(a)) + '" stroke="currentColor" stroke-width="5"/>' +
    '<path d="M' + (x0 + f.d * sc) + ' ' + gy + 'v-34l18 7-18 7" fill="none" stroke="var(--crit)" stroke-width="2"/>' +
    '<text x="' + (x0 + f.d * sc) + '" y="' + (gy + 22) + '" text-anchor="middle" font-size="14">repère, ' + f.d + ' m</text>' +
    '<path d="M' + (x0 + 40) + ' ' + gy + 'A40 40 0 0 0 ' + (x0 + 40 * Math.cos(a)) + ' ' + (gy - 40 * Math.sin(a)) + '" fill="none" stroke="currentColor"/><text x="' + (x0 + 46) + '" y="' + (gy - 10) + '" font-size="14">α</text>';
  w.innerHTML = '<svg viewBox="0 0 ' + Wd + ' ' + Ht + '" class="schema" role="img" aria-label="Lanceur de balise et repère à atteindre">' + base + '<g class="traj"></g></svg><div class="shot-out" aria-live="polite"></div>';
  w.fire = (v0, done) => {
    const g = w.querySelector('.traj'), R = v0 * v0 * Math.sin(2 * a) / f.g, T = 2 * v0 * Math.sin(a) / f.g;
    const P = (tt) => [x0 + v0 * Math.cos(a) * tt * sc, gy - (v0 * Math.sin(a) * tt - 0.5 * f.g * tt * tt) * sc];
    const fin = () => {
      const pts = []; for (let k = 0; k <= 80; k++) { const q = P(T * k / 80); if (q[0] > Wd + 20 || q[1] < -200) break; pts.push(q[0].toFixed(1) + ',' + q[1].toFixed(1)); }
      g.innerHTML = '<polyline points="' + pts.join(' ') + '" fill="none" stroke="var(--blue-ink)" stroke-width="2" stroke-dasharray="4 4"/>' +
        (x0 + R * sc < Wd ? '<circle cx="' + (x0 + R * sc) + '" cy="' + gy + '" r="5" fill="var(--blue-ink)"/>' : '');
      w.querySelector('.shot-out').textContent = 'Impact à ' + fx(R, R < 100 ? 1 : 0) + ' m du lanceur (repère à ' + f.d + ' m).';
      done();
    };
    if (Scene.reduce) { fin(); return; }
    const t0 = performance.now(), D = 1300;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / D), pts = [];
      for (let i = 0; i <= 60; i++) { const q = P(T * k * i / 60); if (q[0] > Wd + 20 || q[1] < -200) break; pts.push(q[0].toFixed(1) + ',' + q[1].toFixed(1)); }
      const last = P(T * k);
      g.innerHTML = '<polyline points="' + pts.join(' ') + '" fill="none" stroke="var(--blue-ink)" stroke-width="2"/><circle cx="' + last[0] + '" cy="' + last[1] + '" r="4" fill="var(--rust)"/>';
      if (k < 1) requestAnimationFrame(step); else fin();
    };
    requestAnimationFrame(step);
  };
  return w;
}
function figure(f) {
  if (!f) return null;
  if (f.kind === 'graph') return figGraph(f);
  if (f.kind === 'ir') return figIR(f);
  if (f.kind === 'titr') return figTitr(f);
  if (f.kind === 'shot') return figShot(f);
  const w = h('figure', { class: 'fig' }); w.innerHTML = f.html; return w;
}

/* ---------- feuille de panne : questions enchaînées, mode guidé, reprise ---------- */
function normQ(q) {
  if (q.steps) return q;
  const kind = q.type === 'num' ? 'num' : q.type;
  q.steps = [Object.assign({}, q, { kind, tries: q.type === 'qcm' ? 1 : (q.tries || 3) })];
  return q;
}
function stepMax(s) { return s.tries || (s.kind === 'qcm' ? 1 : 2); }
function ansText(s) {
  if (s.kind === 'num') return Q(s.ans, 3, tex(s.unit || '')).replace(/ $/, '') + (s.choice ? ', et « ' + s.choice.opts[s.choice.ok].replace(/ :.*/, '') + ' »' : '');
  if (s.kind === 'slots') return s.slots.map((x) => x.opts[x.ok].replace(/ \(.*\)$/, '')).join(' et ');
  return s.opts.find((o) => o.ok).t;
}
function closeSheet() {
  const l = $('#sheet'); if (l) l.remove();
  if (cur && !cur.done && !cur.preview && S && (cur.mode === 'play' || cur.mode === 'guide'))
    S.pend[cur.id] = { v: cur.v, mode: cur.mode, step: cur.step, tries: cur.tries, log: cur.log, errs: cur.errs, sub: cur.sub, hints: cur.hints, conf: cur.conf, dur: cur.dur, first: cur.first,
      gq: cur.gq, gdq: cur.gdq, back: cur.back, glog: cur.glog, only: cur.only, vals: cur.vals, failed: cur.failed };
  cur = null;
}
function openPuzzle(id, opt) {
  opt = opt || {};
  if (!$('#sheet')) sheetOpener = document.activeElement;
  closeSheet();
  const p = PZ[pidx(id)];
  let mode = 'play', v, first = true, only = null;
  const r = S && !opt.preview ? S.res[id] : null;
  /* panne interrompue (feuille fermée) : on la reprend telle quelle ; une sauvegarde de l'ancien mode guidé complet est ignorée */
  const pd0 = S && !opt.preview ? S.pend[id] : null, pd = pd0 && (pd0.mode === 'play' || pd0.back >= 0) ? pd0 : null;
  if (opt.preview) { v = opt.v; if (opt.guide) mode = 'guide'; }
  else if (pd) { v = pd.v; mode = pd.mode; only = pd.only || null; }
  else if (!r) v = variantOf(id);
  else if (canRetry(r)) { v = (r.v + 1) % 3; first = false; only = r.fq && r.fq.length ? r.fq.slice() : null; }
  else { v = r.v; mode = 'review'; }
  const q = normQ(p.make(p.vars[v]));
  const keep = pd;
  cur = { id, p, v, q, mode, first: keep && keep.first != null ? keep.first : first, preview: !!opt.preview, step: keep ? keep.step : 0, tries: keep && keep.tries ? keep.tries : 0, log: keep ? keep.log : [], errs: keep ? keep.errs : 0, sub: keep ? keep.sub : 0,
    hints: keep ? keep.hints : 0, conf: keep ? keep.conf : 0, dur: keep ? keep.dur : 0, done: mode === 'review',
    gq: keep && keep.gq ? keep.gq : [], gdq: keep && keep.gdq ? keep.gdq : [], back: keep && keep.back >= 0 ? keep.back : -1, glog: keep && keep.glog ? keep.glog : [], only, vals: keep && keep.vals ? keep.vals : [], failed: keep ? keep.failed : null };
  if (mode === 'guide') cur.gsteps = opt.preview ? q.guide : guideOf(cur.back);
  /* reprise ciblée : les questions réussies la dernière fois sont affichées comme faites ; on pose la première question ratée */
  if (!keep && mode === 'play' && only) { cur.step = only[0]; logSkipped(0, only[0]); }
  const layer = h('div', { class: 'layer', id: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sh-t' });
  const sh = h('article', { class: 'sheet' });
  layer.append(sh);
  layer.addEventListener('click', (e) => { if (e.target === layer) backFromSheet(); });
  const sub = MODS[p.mod].full + ', ' + p.dev.toLowerCase() + (opt.preview ? ', valeurs ' + (v + 1) + ' sur 3' + (opt.guide ? ', version guidée' : '') : '') + (mode === 'play' && !cur.first && !opt.preview ? ', reprise avec de nouvelles valeurs' : '');
  const head = h('header', { class: 'sh-head' }, '<div><h2 id="sh-t">' + p.title + '</h2><p>' + sub + '</p></div>');
  head.append(h('button', { class: 'btn close', onclick: backFromSheet }, 'Fermer'));
  sh.append(head);
  const body = h('div', { class: 'sh-body' }), L = h('section'), R = h('section');
  L.innerHTML = '<h3>Situation</h3><p class="story">' + q.story + '</p>' + (q.data && q.data.length ? '<h3>Données</h3><ul class="data">' + q.data.map((d) => '<li>' + d + '</li>').join('') + '</ul>' : '');
  const fig = figure(q.fig); if (fig) L.append(fig);
  cur.fig = fig;
  body.append(L, R); sh.append(body);
  const corr = h('section', { class: 'corr', hidden: true }); sh.append(corr);
  cur.el = { R, corr };
  document.body.append(layer);
  trapFocus(layer);
  if (mode === 'review') { renderReview(); showCorrection(r.st !== 3, true); }
  else { renderStep(); if (mode === 'play' && cur.failed === cur.step) failQuestion(''); }
  /* le focus entre dans la fiche : sur le champ de réponse (renderStep), sinon sur le titre */
  setTimeout(() => { if (layer.isConnected && !layer.contains(document.activeElement)) focusTitle($('#sh-t')); }, 60);
}
function backFromSheet() {
  const wasPreview = cur && cur.preview, m = cur ? cur.p.mod : 0, id = cur ? cur.id : null;
  closeSheet();
  if (wasPreview) { if (sheetOpener && sheetOpener.isConnected) sheetOpener.focus(); return; }
  if (S && !S.end) { save(); if (S.view === 'room') showRoom(m); else refresh(); }
  /* retour au clavier sur l'appareil qu'on vient de quitter */
  const b = id && document.querySelector('button.dev[data-id="' + id + '"]');
  if (b) b.focus({ preventScroll: true });
}
function stepsNow() { return cur.mode === 'guide' ? cur.gsteps : cur.q.steps; }
/* guidage ciblé : les étapes guidées de la question k (propriété q de chaque étape guidée) */
function guideOf(k) { return (cur.q.guide || []).filter((g) => g.q === k); }
/* question à poser après la question k ; à une reprise ciblée, seulement celles ratées la dernière fois */
function nextQ(k) { for (let j = k + 1; j < cur.q.steps.length; j++) if (!cur.only || cur.only.includes(j)) return j; return -1; }
/* reprise ciblée : questions réussies la dernière fois, affichées comme faites avec la bonne réponse des nouvelles valeurs */
function logSkipped(from, to) { for (let j = from; j < to; j++) { const s = cur.q.steps[j]; cur.log.push({ ask: s.ask, got: 'Déjà réussie la dernière fois. Avec ces nouvelles valeurs : ' + ansText(s) + '.' }); } }
function renderReview() {
  const R = cur.el.R, q = cur.q;
  R.innerHTML = '<h3>À faire</h3>' + q.steps.map((s, i) => '<div class="stepdone"><span class="qn">Question ' + (i + 1) + '</span>' + s.ask + '<div class="got">Réponse attendue : ' + ansText(s) + '</div></div>').join('');
}
function renderStep() {
  const R = cur.el.R, q = cur.q, steps = stepsNow(), s = steps[cur.step], guide = cur.mode === 'guide', many = steps.length > 1;
  R.innerHTML = '';
  if (guide && cur.preview) R.append(h('div', { class: 'banner' }, '<b>Version guidée</b>Toutes les étapes guidées de la panne. En jeu, une question ratée ne propose que ses propres étapes, puis l\'équipe passe à la question suivante.'));
  else if (guide) R.append(h('div', { class: 'banner' }, '<b>Mode guidé, question ' + (cur.back + 1) + '</b>Quelques étapes pour reprendre cette question pas à pas. Lisez l\'aide de chaque étape avant de répondre. ' +
    (nextQ(cur.back) >= 0 ? 'Ensuite, vous passerez à la question suivante, avec les mêmes valeurs.' : 'Ensuite, la panne sera terminée.')));
  R.append(h('h3', {}, guide && cur.preview ? 'Étapes guidées' : 'À faire'));
  const done = (lab, l) => h('div', { class: 'stepdone' }, '<span class="qn">' + lab + '</span>' + l.ask + '<div class="got">' + l.got + '</div>');
  cur.log.forEach((l, i) => R.append(done('Question ' + (i + 1), l)));
  if (guide && !cur.preview) {
    R.append(h('div', { class: 'stepdone missed' }, '<span class="qn">Question ' + (cur.back + 1) + ', reprise pas à pas</span>' + q.steps[cur.back].ask));
    R.append(h('h3', {}, 'Étapes guidées'));
  }
  if (guide) cur.glog.forEach((l, i) => R.append(done('Étape ' + (i + 1), l)));
  const box = h('div', { class: 'stepcur' });
  R.append(box);
  const qn = guide ? 'Étape ' + (cur.step + 1) + ' sur ' + steps.length + (cur.preview ? ', pour la question ' + (s.q + 1) : '') : 'Question ' + (cur.step + 1) + ' sur ' + steps.length;
  box.append(h('p', { class: 'ask' }, (many || guide ? '<span class="qn">' + qn + '</span>' : '') + s.ask));
  if (guide && s.help) box.append(h('div', { class: 'help' }, '<b>Aide</b>' + s.help));
  if (s.kind === 'num') {
    if (s.choice) {
      const ch = h('div', { class: 'choices', role: 'radiogroup', 'aria-label': s.choice.label });
      s.choice.opts.forEach((o, i) => ch.append(h('label', {}, '<input type="radio" name="ch" value="' + i + '"><span>' + o + '</span>')));
      box.append(h('p', { class: 'small', style: 'margin:.2rem 0 0' }, s.choice.label), ch);
    }
    const a = h('div', { class: 'answer' });
    a.innerHTML = '<label class="small" for="ans" style="width:100%">' + (s.choice ? 'Quotient de réaction initial' : 'Votre réponse') + '</label><input type="text" id="ans" inputmode="decimal" autocomplete="off" spellcheck="false">' + (s.unit ? '<span class="unit">' + tex(s.unit) + '</span>' : '');
    box.append(a, h('p', { class: 'small', style: 'margin:.35rem 0 0' }, 'Virgule ou point. Puissance de dix : 3,2e-4 ou 3,2×10^-4.'));
    a.querySelector('input').addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  } else if (s.kind === 'slots') {
    const eq = h('div', { class: 'eqline', 'aria-live': 'polite' });
    box.append(eq);
    const drawEq = () => {
      const c = s.slots.map((x, k) => { const i = box.querySelector('input[name=sl' + k + ']:checked'); return i ? x.opts[+i.value].replace(/ \(.*\)$/, '') : '<span class="gap"></span>'; });
      eq.innerHTML = s.eq + ' ' + c[0] + ' + ' + c[1];
    };
    s.slots.forEach((x, k) => {
      const d = h('div', { class: 'slot', role: 'radiogroup', 'aria-label': x.label }, '<span>' + x.label + '</span>');
      const o = h('div', { class: 'opts' });
      x.opts.forEach((t, i) => o.append(h('label', {}, '<input type="radio" name="sl' + k + '" value="' + i + '">' + t)));
      o.addEventListener('change', drawEq); d.append(o); box.append(d);
    });
    drawEq();
  } else {
    const ch = h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Réponses possibles' });
    s.opts.forEach((o, i) => ch.append(h('label', {}, '<input type="radio" name="qc" value="' + i + '"><span>' + o.t + '</span>')));
    box.append(ch);
  }
  if (cur.mode === 'play' && cur.first && !cur.preview && cur.sub === 0) {
    const cf = h('fieldset', { class: 'conf' }, '<legend>Avant de valider : êtes-vous sûrs de votre réponse ?</legend>');
    const seg = h('div', { class: 'seg' });
    [1, 2, 3].forEach((k) => seg.append(h('label', {}, '<input type="radio" name="conf" value="' + k + '"' + (cur.conf === k ? ' checked' : '') + '>' + CONF[k])));
    seg.addEventListener('change', (e) => { cur.conf = +e.target.value; });
    cf.append(seg); box.append(cf);
  }
  const act = h('div', { class: 'actions' });
  act.append(h('button', { class: 'btn primary', id: 'submit', onclick: submit }, s.submit || 'Valider'));
  if (!guide && q.hints && q.hints.length) act.append(h('button', { class: 'btn', id: 'hintb', onclick: hint }, ''));
  box.append(act, h('p', { class: 'tries' }), h('ul', { class: 'hints' }), h('div', { class: 'fb', role: 'status' }));
  if (cur.preview || PROF) {
    box.append(h('div', { class: 'prof-ans' }, 'Réponse attendue : ' + ansText(s)));
    const pa = h('div', { class: 'actions' });
    pa.append(h('button', { class: 'btn small', onclick: () => showCorrection(true, true) }, 'Voir la correction'));
    if (cur.preview && q.guide) pa.append(h('button', { class: 'btn small', onclick: () => openPuzzle(cur.id, { preview: true, v: cur.v, guide: cur.mode !== 'guide' }) }, cur.mode === 'guide' ? 'Voir la version normale' : 'Voir la version guidée'));
    if (cur.preview && cur.p.src) box.append(h('p', { class: 'small' }, '<b>Source</b> : ' + cur.p.src));
    box.append(pa);
  }
  if (!guide) for (let k = 0; k < cur.hints; k++) addHint(k);
  updTries();
  const f = box.querySelector('input[type=text]');
  if (f) setTimeout(() => f.focus(), 30);
}
function updTries() {
  const R = cur.el.R, t = R.querySelector('.tries'), hb = R.querySelector('#hintb');
  if (!t) return;
  const s = stepsNow()[cur.step];
  if (cur.mode === 'guide') t.textContent = cur.tries ? 'Relisez l\'aide, puis réessayez.' : '';
  else { const n = stepMax(s) - cur.tries; t.textContent = stepMax(s) === 1 ? 'Une seule tentative pour cette question.' : (n > 1 ? n + ' essais pour cette question.' : 'Dernier essai pour cette question.'); }
  if (!hb) return;
  const costs = ['1 min', '2 min'];
  if (cur.hints >= 2) hb.hidden = true;
  else hb.textContent = (cur.hints ? 'Deuxième coup de pouce' : 'Coup de pouce') + (S && S.fmt !== 'L' && !cur.preview ? ' (coûte ' + costs[cur.hints] + ')' : '');
}
function addHint(k) {
  const ul = cur.el.R.querySelector('.hints');
  if (ul) ul.append(h('li', {}, '<b>' + (k ? 'Méthode' : 'Rappel de cours') + '</b>' + cur.q.hints[k]));
}
function hint() {
  if (!cur || cur.done || cur.hints >= 2 || cur.mode !== 'play') return;
  if (S && S.fmt !== 'L' && !cur.preview) { S.left = Math.max(1, S.left - (cur.hints ? 120 : 60)); hud(); }
  addHint(cur.hints); cur.hints++; updTries();
}
function fb(cls, html) { const f = cur.el.R.querySelector('.fb'); if (f) { f.className = 'fb ' + cls; f.innerHTML = html; } }
function submit() {
  if (!cur || cur.done || cur.lock) return;
  const s = stepsNow()[cur.step], R = cur.el.R;
  if (cur.mode === 'play' && cur.first && !cur.preview && cur.sub === 0 && !cur.conf) { fb('info', 'Choisissez d\'abord votre degré de certitude : c\'est ce qui permet de repérer les erreurs auxquelles vous croyiez.'); R.querySelector('.seg input').focus(); return; }
  let ok = false, msg = '';
  if (s.kind === 'num') {
    const x = parseAns(R.querySelector('#ans').value);
    if (!isFinite(x)) { fb('info', 'Écrivez un nombre, par exemple 2,5 ou 3,2e-4.'); return; }
    let chosen = null;
    if (s.choice) { const c = R.querySelector('input[name=ch]:checked'); if (!c) { fb('info', 'Indiquez aussi le sens d\'évolution.'); return; } chosen = +c.value; }
    const j = judgeNum(x, s);
    ok = j.ok; msg = j.msg || ''; cur.given = { x };
    if (ok && s.choice && chosen !== s.choice.ok) { ok = false; msg = s.choice.no; }
    if (s.shoot && cur.q.fig && cur.q.fig.kind === 'shot' && cur.fig && x > 0 && x < 1e4) {
      cur.lock = true; R.querySelector('#submit').disabled = true;
      cur.fig.fire(x, () => { cur.lock = false; const b = R.querySelector('#submit'); if (b) b.disabled = false; verdict(ok, msg, s); });
      return;
    }
  } else if (s.kind === 'slots') {
    const c = s.slots.map((x, k) => { const i = R.querySelector('input[name=sl' + k + ']:checked'); return i ? +i.value : -1; });
    if (c.includes(-1)) { fb('info', 'Choisissez le noyau fils et la particule émise.'); return; }
    ok = c.every((v, k) => v === s.slots[k].ok);
    if (!ok) msg = tex(c[0] !== s.slots[0].ok && c[1] !== s.slots[1].ok ? 'Le noyau fils et la particule sont à revoir.' : (c[0] !== s.slots[0].ok ? 'La particule est la bonne, mais pas le noyau fils : vérifiez la conservation de *A* et de *Z*.' : 'Le noyau fils est le bon, mais pas la particule émise.'));
  } else {
    const c = R.querySelector('input[name=qc]:checked');
    if (!c) { fb('info', 'Choisissez une réponse.'); return; }
    const o = s.opts[+c.value]; ok = o.ok; msg = o.why || s.why || ''; cur.given = { t: o.t };
  }
  verdict(ok, msg, s);
}
function stepGot(s) { return s.okmsg ? s.okmsg : 'Réponse juste : ' + ansText(s) + '.'; }
function nextStep(s, got) {
  cur.tries = 0;
  if (cur.mode === 'guide') {
    cur.glog.push({ ask: s.ask, got }); cur.step++;
    if (cur.step < cur.gsteps.length) { renderStep(); fb('yes', 'Étape suivante.'); return; }
    if (cur.preview) { cur.done = true; showLogOnly(); showCorrection(true, true); return; }
    endGuide(); return;
  }
  cur.log.push({ ask: s.ask, got });
  cur.vals[cur.step] = cur.given || {};
  advance('Juste. Question suivante.');
}
/* passe à la question suivante (en affichant celles qui n'ont pas à être reposées), ou termine la panne */
function advance(msg) {
  const k = cur.step, nx = nextQ(k);
  logSkipped(k + 1, nx >= 0 ? nx : cur.q.steps.length);
  cur.tries = 0; cur.failed = null;
  if (nx < 0) { cur.step = cur.q.steps.length; showLogOnly(); finishPanne(); return; }
  cur.step = nx; renderStep();
  if (msg) fb('yes', msg);
}
/* feuille sans question en cours : seulement le journal des questions faites */
function showLogOnly() {
  const R = cur.el.R;
  R.innerHTML = '<h3>' + (cur.mode === 'guide' ? 'Étapes guidées' : 'À faire') + '</h3>';
  (cur.mode === 'guide' ? cur.glog : cur.log).forEach((l, i) => R.append(h('div', { class: 'stepdone' }, '<span class="qn">' + (cur.mode === 'guide' ? 'Étape ' : 'Question ') + (i + 1) + '</span>' + l.ask + '<div class="got">' + l.got + '</div>')));
}
/* question ratée (essais épuisés) : mini-guidage de cette question seulement.
   La première fois de la partie, il est imposé ; ensuite, l'équipe choisit de le refaire ou de passer à la suite. */
function failQuestion(msg) {
  const k = cur.step, s = cur.q.steps[k], g = guideOf(k), nx = nextQ(k);
  if (!cur.gq.includes(k)) cur.gq.push(k);
  cur.vals[k] = null; cur.failed = k;
  lockAnswer();
  const box = cur.el.R.querySelector('.stepcur'), act = h('div', { class: 'actions' });
  const pre = msg ? msg.replace(/\s+/g, ' ').trim() + ' ' : '';
  if (cur.preview || !g.length) {
    fb('no', pre + 'La réponse attendue était : <b>' + ansText(s) + '</b>.');
    act.append(h('button', { class: 'btn primary', onclick: () => skipGuide(k) }, nx >= 0 ? 'Question suivante' : 'Terminer la panne'));
  } else if (S && S.gdOnce) {
    fb('no', pre + 'Question ratée. Voulez-vous la reprendre pas à pas en mode guidé (' + g.length + (g.length > 1 ? ' étapes' : ' étape') + ') ? Sinon, le pupitre vous donne la réponse et vous passez ' + (nx >= 0 ? 'à la question suivante.' : 'à la fin de la panne.'));
    act.append(h('button', { class: 'btn primary', onclick: () => startGuide(k) }, 'Oui, guider la question ' + (k + 1)),
      h('button', { class: 'btn', onclick: () => skipGuide(k) }, 'Non, voir la réponse et continuer'));
  } else {
    fb('no', pre + 'Cette question passe en mode guidé : quelques étapes pour la reprendre pas à pas, avec les mêmes valeurs. Les questions déjà réussies restent validées.');
    act.append(h('button', { class: 'btn primary', onclick: () => startGuide(k) }, 'Commencer le guidage'));
  }
  box.append(act);
  setTimeout(() => { const b = act.querySelector('button'); if (b && b.isConnected) b.focus(); }, 30);
}
function skipGuide(k) {
  const s = cur.q.steps[k];
  cur.log.push({ ask: s.ask, got: 'Ratée. Réponse attendue : ' + ansText(s) + '.' });
  if (S && !cur.preview) log(cur.p.dev + ' : question ' + (k + 1) + ' ratée, réponse donnée par le pupitre.');
  cur.step = k; advance('');
}
function verdict(ok, msg, s) {
  cur.tries++;
  if (cur.mode === 'guide' || cur.preview && cur.mode === 'guide') {
    if (ok) { Sound.ok(); nextStep(s, stepGot(s)); return; }
    Sound.no();
    if (cur.tries >= 2) {
      fb('info', 'La réponse attendue est : <b>' + ansText(s) + '</b>.' + (s.why ? ' ' + s.why : '') + ' Notez-la, puis continuez.');
      const b = h('button', { class: 'btn primary', onclick: () => nextStep(s, 'Réponse donnée par le pupitre : ' + ansText(s) + '.') }, 'Continuer');
      const sb = cur.el.R.querySelector('#submit'); if (sb) sb.replaceWith(b);
      cur.el.R.querySelectorAll('.stepcur input').forEach((x) => { x.disabled = true; });
      const tr = cur.el.R.querySelector('.tries'); if (tr) tr.textContent = '';
      b.focus(); return;
    }
    fb('no', (msg || 'Ce n\'est pas la valeur attendue.') + ' Relisez l\'aide.'); updTries(); return;
  }
  const firstAns = cur.sub === 0; cur.sub++;
  let bonus = '';
  if (!ok) cur.errs++;
  if (firstAns && cur.first && !cur.preview && S.fmt !== 'L' && cur.conf === 1 && !ok) { S.left = Math.max(1, S.left - 30); bonus = ' Vous étiez sûrs : 30 secondes perdues. Relisez votre raisonnement pas à pas.'; hud(); }
  const cf = cur.el.R.querySelector('.conf'); if (cf) cf.disabled = true;
  if (ok) { Sound.ok(); nextStep(s, stepGot(s)); return; }
  Sound.no();
  if (cur.tries >= stepMax(s)) { failQuestion((msg ? msg + ' ' : '') + bonus); return; }
  fb('no', (msg || 'Ce n\'est pas la valeur attendue.') + bonus);
  updTries();
}
function record(ok) {
  if (cur.preview || !S) return;
  const id = cur.id, fq = ok ? [] : cur.gq.slice().sort((a, b) => a - b);
  delete S.pend[id];
  /* fq : questions ratées (guidées ou non), seules reposées à la reprise ; gardé dans la sauvegarde, pas dans le code bilan */
  /* gd : une question ratée a été reprise en mode guidé, la reprise avec d'autres valeurs est permise tout de suite */
  const gd = !ok && cur.gdq.length ? 1 : 0;
  if (cur.first) S.res[id] = { st: ok ? (cur.errs === 0 && cur.hints === 0 ? 1 : 2) : 3, conf: cur.conf, hints: cur.hints, tries: Math.min(7, cur.sub), dur: cur.dur, v: cur.v, fq, gd };
  else { const r = S.res[id]; r.v = cur.v; r.dur += cur.dur; r.fq = fq; r.st = ok ? 4 : 3; r.gd = gd; }
  S.seq++; S.res[id].at = S.seq;
  if (ok) { const g = reglage(cur.q.steps, cur.vals); if (g) { S.res[id].set = g.set; S.res[id].val = g.val; } }
  log(cur.p.dev + (ok ? ' réparé' + (S.res[id].set ? ', réglé sur ' + S.res[id].set : '') + '.' : ' réparé en mode dégradé : ' + (fq.length > 1 ? 'questions ' + fq.map((x) => x + 1).join(' et ') : 'question ' + (fq[0] + 1)) + ' à revoir.'));
  const m = cur.p.mod;
  if (modOk(m) && !S.ok[m]) { S.ok[m] = 1; log(MODS[m].msg, 'Galilée'); toast(MODS[m].full + ' rétabli.'); Sound.fix(); }
  if (canLaunch() && !S.auth) { S.auth = true; log('Les six modules répondent. Décollage autorisé : rejoignez le pas de tir Newton.', 'Galilée'); toast('Décollage autorisé.'); }
  syncScene(); save(); hud();
}
function lockAnswer() {
  const R = cur.el.R;
  R.querySelectorAll('.stepcur input, .stepcur fieldset').forEach((x) => { x.disabled = true; });
  ['#submit', '#hintb'].forEach((k) => { const b = R.querySelector(k); if (b) b.hidden = true; });
  const t = R.querySelector('.tries'); if (t) t.textContent = '';
}
function finishPanne() {
  const ok = cur.gq.length === 0;
  let bonus = '';
  if (ok && cur.first && !cur.preview && S && S.fmt !== 'L' && cur.conf === 1 && cur.errs === 0) { S.left += 30; bonus = ' Certitude justifiée : 30 secondes gagnées.'; }
  const wasOk = S && !cur.preview ? modOk(cur.p.mod) : true, wasSt = S && S.res[cur.id] ? S.res[cur.id].st : 0;   /* état avant : défaut (0) ou dégradé (3) */
  record(ok);
  if (ok && S && !cur.preview) fxRepair = { m: cur.p.mod, id: cur.id, big: !wasOk && modOk(cur.p.mod), from: wasSt };
  cur.done = true;
  cur.el.R.querySelector('.stepcur') && cur.el.R.querySelector('.stepcur').remove();
  const asked = cur.only ? cur.only.length : cur.q.steps.length, nf = cur.gq.length;
  const okTxt = cur.only ? (asked > 1 ? 'Les questions reprises sont justes.' : 'La question reprise est juste.') : (asked > 1 ? 'Toutes les questions sont justes.' : 'Réponse juste.');
  cur.el.R.append(h('div', { class: 'fb ' + (ok ? 'yes' : 'no'), role: 'status' }, ok ? okTxt + bonus :
    'Panne terminée, avec ' + (nf > 1 ? nf + ' questions ratées' : 'une question ratée') + ' : l\'appareil fonctionne en mode dégradé. Lisez la correction ci-dessous.'));
  showCorrection(ok, false);
}
/* mini-guidage de la question k : ses étapes guidées seulement, avec les mêmes valeurs */
function startGuide(k) {
  cur.mode = 'guide'; cur.back = k; cur.gsteps = guideOf(k); cur.step = 0; cur.tries = 0; cur.glog = []; cur.failed = null;
  cur.el.corr.hidden = true; renderStep(); cur.el.R.scrollIntoView({ block: 'start' });
}
/* fin du mini-guidage : la question est notée « guidée » avec sa bonne réponse, et l'équipe passe à la suivante */
function endGuide() {
  const k = cur.back, s = cur.q.steps[k];
  cur.log.push({ ask: s.ask, got: 'Reprise en mode guidé. Le pupitre retient la valeur correcte : ' + ansText(s) + '.' });
  cur.mode = 'play'; cur.glog = []; cur.gsteps = null; cur.back = -1; cur.step = k;
  if (!cur.gdq.includes(k)) cur.gdq.push(k);
  if (S && !cur.preview) { S.gdOnce = 1; log(cur.p.dev + ' : question ' + (k + 1) + ' reprise en mode guidé.'); save(); }
  advance(nextQ(k) >= 0 ? 'Mode guidé terminé. Question suivante, avec les mêmes valeurs.' : '');
}
function showCorrection(ok, review) {
  const c = cur.el.corr, p = cur.p, q = cur.q;
  c.hidden = false;
  let verdictTxt;
  if (cur.preview) verdictTxt = '<p class="verdict ok">Correction</p>';
  else if (review) {
    const r = S.res[cur.id];
    const fq = r.fq && r.fq.length ? r.fq : null;
    verdictTxt = '<p class="verdict ' + (r.st === 3 ? 'no' : 'ok') + '">' + (r.st === 3 ? 'Appareil réparé en mode dégradé' : 'Appareil réparé') + '</p>' +
      (r.st === 3 ? '<p>' + (fq ? (fq.length > 1 ? 'Questions ' + fq.map((x) => x + 1).join(' et ') + ' à revoir. ' : 'Question ' + (fq[0] + 1) + ' à revoir. ') : '') +
        'Vous pourrez ' + (fq ? 'la reprendre' + (fq.length > 1 ? ' (ces questions seulement)' : '') : 'reprendre cette panne') + ' avec d\'autres valeurs après avoir traité une autre panne.</p>' : '');
  } else if (ok) verdictTxt = '<p class="verdict ok">Appareil réparé</p>';
  else {
    const nf = cur.gq.length, qs = nf > 1 ? 'les questions ratées' : 'la question ratée';
    verdictTxt = '<p class="verdict no">Appareil réparé en mode dégradé</p><p>La notion est à revoir. ' + (canRetry(S && S.res[cur.id]) ?
      'Vous venez de la travailler pas à pas : relisez la correction, puis reprenez ' + qs + ' tout de suite avec d\'autres valeurs, ou plus tard.' :
      'Vous pourrez reprendre ' + qs + ' avec d\'autres valeurs après avoir traité une autre panne.') + '</p>';
  };
  c.innerHTML = verdictTxt + '<h3>Correction</h3><p class="sol">' + q.sol + '</p><div class="keep"><b>À retenir</b><br>' + q.keep + '</div>' +
    '<p class="notion"><b>Notion travaillée</b> : ' + p.notion + ' (' + THEMES[p.th].toLowerCase() + ').</p>' + (p.src ? '<p class="small">' + p.src + '</p>' : '');
  const act = h('div', { class: 'actions' });
  const again = !cur.preview && !review && !ok && S && !S.end && canRetry(S.res[cur.id]);
  if (again) {
    const id = cur.id, nf = cur.gq.length;
    act.append(h('button', { class: 'btn primary', onclick: () => openPuzzle(id) }, 'Reprendre ' + (nf > 1 ? 'les questions ratées' : 'la question ratée') + ' avec d\'autres valeurs'),
      h('button', { class: 'btn', onclick: backFromSheet }, 'Plus tard, retour au module'));
  } else if (!cur.preview) act.append(h('button', { class: 'btn primary', onclick: backFromSheet }, S && S.end ? 'Fermer' : 'Retour au module'));
  else act.append(h('button', { class: 'btn', onclick: backFromSheet }, 'Fermer'));
  c.append(act);
  if (!review) setTimeout(() => c.scrollIntoView({ behavior: Scene.reduce ? 'auto' : 'smooth', block: 'start' }), 60);
}

/* ---------- pause et fin ---------- */
function pauseGame() {
  if (!S || S.end) return;
  S.paused = true; save();
  const c = h('div', { class: 'curtain', id: 'pause', role: 'dialog', 'aria-modal': 'true' }, '<div class="box"><h2>Mission en pause</h2><p>Le chronomètre et la tempête sont arrêtés.</p></div>');
  c.querySelector('.box').append(h('button', { class: 'btn primary', onclick: () => { S.paused = false; c.remove(); } }, 'Reprendre la mission'));
  document.body.append(c); c.querySelector('button').focus();
}
function endGame(kind) {
  if (!S || S.end) return;
  closeSheet(); S.end = kind; S.paused = false; clearInterval(ticker); save(); hud();
  clearUI();
  if (kind === 'L') {
    Scene.set({ mods: [1, 1, 1, 1, 1, 1] });
    const skip = h('button', { class: 'btn small skip', onclick: () => { Scene.skipLaunch(); skip.remove(); } }, 'Passer la séquence');
    if (!Scene.reduce) { document.body.append(skip); }
    $('#hud').hidden = true;   /* cinématique plein écran */
    Scene.launch(() => { skip.remove(); curtain('Amarrage au Galilée confirmé', 'La Du Châtelet a quitté Mars juste avant la tempête et s\'est amarrée au Galilée. Le compte rendu de mission vous attend à bord : il dit ce qu\'il reste à consolider avant le bac.'); });
  } else {
    Scene.set({ p: 1 }); Scene.view('hub');
    setTimeout(() => curtain('La tempête recouvre la base', 'La fenêtre de tir est passée. L\'équipage reste à l\'abri dans l\'habitat et décollera à la prochaine accalmie. Votre bilan montre les notions qui ont tenu et celles à reprendre d\'ici l\'épreuve.'), Scene.reduce ? 0 : 1200);
  }
}
/* « Revoir le décollage » depuis le bilan : la séquence se rejoue, puis le bilan revient (rien n'est réenregistré) */
function replayLaunch() {
  closeSheet();
  const skip = h('button', { class: 'btn small skip', onclick: () => { Scene.skipLaunch(); skip.remove(); } }, 'Passer la séquence');
  if (!Scene.reduce) document.body.append(skip);
  $('#hud').hidden = true;
  Scene.launch(() => { skip.remove(); showReport(); });
}
/* « Voir le décollage » depuis l'espace enseignant : la séquence entière, tous modules rétablis,
   sans partie en cours ni enregistrement (la partie sauvegardée n'est pas touchée) ;
   l'ambiance jour ou nuit de l'enseignant est rétablie au retour */
function previewLaunch(nightOn, before) {
  if (before == null) before = Scene.night;
  closeSheet(); clearUI(); $('#hud').hidden = true;
  Scene.reset(); Scene.setNight(nightOn, { instant: true, keep: true });
  Scene.set({ p: 0.85, mods: [1, 1, 1, 1, 1, 1] }); Scene.view('hub'); Scene.pause(false);
  const back = () => { Scene.reset(); Scene.setNight(before, { instant: true, keep: true }); showProf(); };
  const skip = h('button', { class: 'btn small skip', onclick: () => { Scene.skipLaunch(); skip.remove(); } }, 'Passer la séquence');
  if (!Scene.reduce) document.body.append(skip);
  Scene.launch(() => {
    skip.remove();
    const c = h('div', { class: 'curtain clear', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'apercu-t' }, '<div class="box"><h2 id="apercu-t">Aperçu du décollage</h2><p>C\'est la fin que voient les équipes qui décollent à temps. Rien n\'a été enregistré.</p></div>');
    const act = h('div', { class: 'actions' });
    act.append(h('button', { class: 'btn primary', onclick: () => { c.remove(); back(); } }, 'Retour à l\'espace enseignant'),
      h('button', { class: 'btn', onclick: () => { c.remove(); previewLaunch(nightOn, before); } }, 'Revoir'));
    c.querySelector('.box').append(act);
    document.body.append(c); c.querySelector('button').focus();
  });
}
function curtain(title, text) {
  const c = h('div', { class: 'curtain clear', role: 'dialog', 'aria-modal': 'true' }, '<div class="box"><h2>' + title + '</h2><p>' + text + '</p></div>');
  c.querySelector('.box').append(h('button', { class: 'btn primary', onclick: () => { c.remove(); showReport(); } }, 'Voir le bilan'));
  document.body.append(c); c.querySelector('button').focus();
}

/* ---------- bilan d'équipe ---------- */
function dateFr(d) { return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); }
function showReport() {
  if (!S) return;
  closeSheet();
  const res = S.res, ids = IDS;
  const cnt = [0, 0, 0, 0, 0];
  ids.forEach((id) => { cnt[res[id] ? res[id].st : 0]++; });
  const falseSure = PZ.filter((p) => { const r = res[p.id]; return r && r.conf === 1 && firstWrong(r); });
  const done = 30 - cnt[0];
  const out = { L: 'La Du Châtelet a décollé et s\'est amarrée au Galilée : mission accomplie.', T: 'La tempête a recouvert la base avant le décollage.' }[S.end] || 'Mission en cours.';
  const aBord = S.end === 'L';   /* navette amarrée : le bilan s'affiche sur une console du Galilée, devant la vue en orbite */
  const layer = h('div', { class: 'layer' + (aBord ? ' station' : ''), id: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Bilan de mission' });
  const sh = h('article', { class: 'sheet' }), doc = h('div', { class: 'doc bilan' });
  if (aBord) sh.append(h('div', { class: 'station-bar', 'aria-hidden': 'true' }, '<span class="lamp"></span><span class="lamp"></span><span class="lamp amber"></span><b>Galilée, module de commande</b><span>Orbite de Mars, navette Du Châtelet amarrée</span>'));
  sh.append(doc); layer.append(sh);
  let html = '<p class="print-only print-tete">Tempête sur Mars, escape game de révision du bac de physique-chimie. Bilan imprimé le ' + dateFr(new Date()) + '.</p>' +
    '<h2>Bilan de mission</h2><p class="sub">' + esc(S.team) + ', classe ' + esc(S.cls) + ', équipe ' + S.num + ', format ' + FMT[S.fmt].name.toLowerCase() + '. ' + out + '</p>';
  html += '<div class="stats"><div><strong>' + done + ' / 30</strong><span>pannes traitées</span></div><div><strong>' + cnt[1] + '</strong><span>réussies du premier coup, sans aide</span></div><div><strong>' + (cnt[2] + cnt[4]) + '</strong><span>réussies avec aide ou à la reprise</span></div><div><strong>' + cnt[3] + '</strong><span>à revoir</span></div><div><strong>' + falseSure.length + '</strong><span>fausses certitudes</span></div></div>';
  if (falseSure.length) html += '<h3>Fausses certitudes</h3><p>Vous étiez sûrs de vous, et la première réponse était fausse. Ces erreurs-là, une fois corrigées, sont celles qu\'on retient le mieux : relisez leur correction en priorité.</p><ul>' + falseSure.map((p) => '<li>' + p.notion + ' (panne « ' + p.title + ' »)</li>').join('') + '</ul>';
  const by = (st) => PZ.filter((p) => (res[p.id] ? res[p.id].st : 0) === st);
  const li = (arr, f) => arr.length ? '<ul>' + arr.map((p) => '<li>' + (f ? f(p) : tex(p.tip)) + '</li>').join('') + '</ul>' : '';
  const d0 = new Date();
  const D = (k) => dateFr(new Date(d0.getTime() + k * 864e5));
  const j1 = by(3), j3 = by(2).concat(falseSure.filter((p) => res[p.id].st !== 2 && res[p.id].st !== 3)), j7 = by(0);
  html += '<h3>Plan de révision</h3><p>Réviser en se testant, plusieurs fois et en espaçant les séances, est ce qui fait le plus progresser. Refaites chaque exercice sans regarder la correction, puis vérifiez.</p><div class="plan">' +
    '<div><h4>' + D(1) + '</h4>' + (j1.length ? '<p class="small">Les notions à revoir :</p>' + li(j1) : '<p class="small">Aucune panne à revoir : refaites deux pannes réussies avec aide, sans la correction.</p>') + '</div>' +
    '<div><h4>' + D(3) + '</h4>' + (j3.length ? '<p class="small">Les notions fragiles :</p>' + li(j3) : '<p class="small">Refaites les pannes de la veille avec d\'autres valeurs, sans aide.</p>') + '</div>' +
    '<div><h4>' + D(7) + '</h4><p class="small">Mélangez : refaites de mémoire une panne de chaque thème' + (j7.length ? ', puis attaquez les notions non abordées :' : '.') + '</p>' + li(j7.slice(0, 8), (p) => p.notion) + '</div></div>';
  html += '<h3>Résultats par notion</h3>';
  html += '<table class="res"><thead><tr><th>Notion</th><th>Panne</th><th>Résultat</th><th class="num">Essais</th><th class="num">Coups de pouce</th><th>Certitude</th></tr></thead><tbody>';
  Object.keys(THEMES).forEach((th) => {
    html += '<tr class="th"><td colspan="6">' + THEMES[th] + '</td></tr>';
    PZ.filter((p) => p.th === th).forEach((p) => {
      const r = res[p.id], st = r ? r.st : 0;
      html += '<tr><td>' + p.notion + '</td><td>' + (r ? '<button class="link" data-id="' + p.id + '">' + p.title + '</button>' : p.title) + '</td><td><span class="chip ' + CHIP[st][0] + '">' + CHIP[st][1] + '</span>' + (st === 3 && r.fq && r.fq.length ? '<span class="small"> question' + (r.fq.length > 1 ? 's ' : ' ') + r.fq.map((x) => x + 1).join(' et ') + '</span>' : '') + '</td><td class="num">' + (r ? r.tries : '') + '</td><td class="num">' + (r ? r.hints : '') + '</td><td>' + (r ? CONF[r.conf] || '' : '') + '</td></tr>';
    });
  });
  html += '</tbody></table>';
  const code = encodeBilan(S, IDS);
  html += '<h3>Code bilan</h3><p>Déposez ce code dans le devoir Moodle ou donnez-le à votre professeur. Il ne contient aucun nom d\'élève, seulement le nom d\'équipage et les résultats. Il permet aussi de reprendre la partie sur un autre ordinateur.</p><div class="code" id="bcode">' + code + '</div>';
  doc.innerHTML = html;
  const act = h('div', { class: 'actions' });
  const cp = h('button', { class: 'btn primary', onclick: () => {
    const done = () => { cp.textContent = 'Code copié'; };
    try { navigator.clipboard.writeText(code).then(done, () => selectCode()); } catch (e) { selectCode(); }
  } }, 'Copier le code');
  function selectCode() { const r = document.createRange(); r.selectNodeContents($('#bcode')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); cp.textContent = 'Code sélectionné : Ctrl+C'; }
  act.append(cp);
  /* version papier ou PDF : le bilan seul, en noir sur blanc (le menu Imprimer du navigateur propose « Enregistrer en PDF ») */
  act.append(h('button', { class: 'btn', onclick: printBilan }, 'Imprimer ou enregistrer en PDF'));
  if (aBord) act.append(h('button', { class: 'btn', onclick: replayLaunch }, 'Revoir le décollage'));
  if (!S.end) act.append(h('button', { class: 'btn', onclick: () => { layer.remove(); refresh(); } }, 'Retour à la base'));
  let armed = false;
  const nw = h('button', { class: 'btn', onclick: () => { if (!armed) { armed = true; nw.textContent = 'Confirmer : effacer cette partie'; return; } store(null); layer.remove(); S = null; showTitle(); } }, 'Nouvelle mission');
  act.append(nw);
  doc.append(act);
  doc.addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (b) { layer.remove(); openPuzzle(b.dataset.id); } });
  document.body.append(layer);
  layer.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !S.end) { layer.remove(); refresh(); } });
  trapFocus(layer);
  cp.focus();
}

function printBilan() {
  const off = () => document.body.classList.remove('print-bilan');
  document.body.classList.add('print-bilan');
  try { window.addEventListener('afterprint', off, { once: true }); window.print(); }
  catch (e) { toast('Impression impossible ici : utilisez le menu Imprimer du navigateur.'); }
  setTimeout(off, 1500);
}

/* ---------- espace enseignant ---------- */
function showProf() {
  closeSheet(); clearUI(); $('#hud').hidden = true; Scene.view('title');
  const layer = h('div', { class: 'layer', id: 'prof', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'prof-t' }), sh = h('article', { class: 'sheet' }), doc = h('div', { class: 'doc' });
  layer.append(sh); sh.append(doc);
  doc.innerHTML = '<h2 id="prof-t">Espace enseignant</h2><p class="sub">Statistiques de la classe à partir des codes bilan, corrections de toutes les pannes et mode d\'emploi.</p>';
  const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Espace enseignant' }), pane = h('div', { role: 'tabpanel', id: 'prof-pane', 'aria-labelledby': 'prof-tab-0', tabindex: '0' });
  const T3 = [['Statistiques de la classe', statsTab], ['Les 30 pannes', listTab], ['Mode d\'emploi', howTab], ['Fiche de séance', ficheTab]];
  const pick = (b) => {
    tabs.querySelectorAll('button').forEach((x) => { x.setAttribute('aria-selected', 'false'); x.setAttribute('tabindex', '-1'); });
    b.setAttribute('aria-selected', 'true'); b.setAttribute('tabindex', '0'); pane.setAttribute('aria-labelledby', b.id);
    pane.innerHTML = ''; T3[+b.dataset.i][1](pane);
  };
  T3.forEach(([lab], i) => tabs.append(h('button', { role: 'tab', id: 'prof-tab-' + i, 'data-i': i, 'aria-controls': 'prof-pane', 'aria-selected': i ? 'false' : 'true', tabindex: i ? '-1' : '0', onclick: (e) => pick(e.currentTarget) }, lab)));
  /* flèches gauche et droite, Début et Fin entre les onglets (motif « tabs » de l'ARIA APG) */
  tabs.addEventListener('keydown', (e) => {
    const bs = [...tabs.querySelectorAll('button')], i = bs.indexOf(document.activeElement); if (i < 0) return;
    const j = { ArrowRight: (i + 1) % bs.length, ArrowLeft: (i + bs.length - 1) % bs.length, Home: 0, End: bs.length - 1 }[e.key];
    if (j == null) return; e.preventDefault(); bs[j].focus(); pick(bs[j]);
  });
  const top = h('div', { class: 'actions', style: 'margin:0 0 1rem' });
  /* le décollage complet, de jour ou de nuit, sans avoir à rétablir les modules */
  const vue = h('div', { class: 'actions', role: 'group', 'aria-labelledby': 'vue-dec', style: 'margin:0 0 1rem;align-items:center' }, '<span id="vue-dec">Voir le décollage :</span>');
  vue.append(h('button', { class: 'btn', onclick: () => { layer.remove(); previewLaunch(false); } }, 'De jour'),
    h('button', { class: 'btn', onclick: () => { layer.remove(); previewLaunch(true); } }, 'De nuit'));
  top.append(h('button', { class: 'btn', onclick: () => { layer.remove(); showTitle(); } }, 'Retour à l\'accueil'),
    h('button', { class: 'btn', onclick: () => { layer.remove(); PROF = true; newGame({ cls: 'Prof', team: 'Démonstration', num: 1, players: 1, fmt: 'L', demo: true }); startPlay(); } }, 'Tester le jeu avec les réponses affichées'));
  doc.append(top, vue, tabs, pane);
  statsTab(pane);
  document.body.append(layer);
  trapFocus(layer);
  focusTitle($('#prof-t'));
}
let PASTE = '';
function statsTab(pane) {
  const ta = h('textarea', { 'aria-label': 'Codes bilan des équipes', placeholder: 'Collez ici les codes bilan des équipes, un par ligne ou en vrac (export du devoir Moodle par exemple).' });
  ta.value = PASTE;
  const out = h('div');
  pane.append(h('p', {}, 'Les codes restent dans cette page : rien n\'est envoyé sur un serveur.'), ta, h('div', { class: 'actions' }), out);
  const run = () => { PASTE = ta.value; out.innerHTML = ''; analyse(ta.value, out); };
  pane.querySelector('.actions').append(h('button', { class: 'btn primary', onclick: run }, 'Analyser les codes'));
  if (PASTE) run();
}
function analyse(text, out) {
  const codes = text.match(/TSM1-[A-Za-z0-9_-]+/g) || [];
  const teams = new Map(), errs = [];
  codes.forEach((c) => { try { const d = decodeBilan(c, IDS); teams.set(d.cls + '|' + d.num + '|' + d.team, d); } catch (e) { errs.push(c.slice(0, 18) + '… : ' + e.message); } });
  if (!teams.size) { out.innerHTML = '<p class="fb info">Aucun code valide trouvé.' + (errs.length ? ' ' + errs.map(esc).join(' ; ') : '') + '</p>'; return; }
  const T = [...teams.values()];
  const rows = PZ.map((p) => {
    const rs = T.map((d) => d.res[p.id]).filter(Boolean), n = rs.length;
    const c = (f) => rs.filter(f).length;
    return { p, n, s1: c((r) => r.st === 1), s2: c((r) => r.st === 2), s3: c((r) => r.st === 3), s4: c((r) => r.st === 4), fs: c((r) => r.conf === 1 && firstWrong(r)), h: rs.reduce((a, r) => a + r.hints, 0) };
  });
  const pct = (a, b) => (b ? Math.round(100 * a / b) : 0);
  rows.forEach((r) => { r.fail = pct(r.s3 + r.s4, r.n); r.ok1 = pct(r.s1, r.n); });
  const sorted = rows.filter((r) => r.n).sort((a, b) => b.fail - a.fail || a.ok1 - b.ok1);
  let html = '<p>' + T.length + ' équipe' + (T.length > 1 ? 's' : '') + ' (' + [...new Set(T.map((d) => d.cls))].map(esc).join(', ') + ').' + (errs.length ? ' Codes ignorés : ' + errs.map(esc).join(' ; ') : '') + '</p>';
  html += '<h3>Par thème</h3><table class="res"><thead><tr><th>Thème</th><th class="num">Pannes traitées</th><th class="num">Du premier coup</th><th class="num">Ratées au premier passage</th></tr></thead><tbody>';
  Object.keys(THEMES).forEach((th) => {
    const rr = rows.filter((r) => r.p.th === th), n = rr.reduce((a, r) => a + r.n, 0);
    html += '<tr><td>' + THEMES[th] + '</td><td class="num">' + n + '</td><td class="num">' + pct(rr.reduce((a, r) => a + r.s1, 0), n) + ' %</td><td class="num">' + pct(rr.reduce((a, r) => a + r.s3 + r.s4, 0), n) + ' %</td></tr>';
  });
  html += '</tbody></table><h3>Notions les moins réussies en tête</h3><table class="res"><thead><tr><th>Notion</th><th>Panne</th><th class="num">Équipes</th><th class="num">Du premier coup</th><th class="num">Avec aide</th><th>Ratées au premier passage</th><th class="num">Encore à revoir</th><th class="num">Fausses certitudes</th></tr></thead><tbody>';
  sorted.forEach((r) => { html += '<tr><td>' + r.p.notion + '</td><td>' + r.p.title + '</td><td class="num">' + r.n + '</td><td class="num">' + r.ok1 + ' %</td><td class="num">' + pct(r.s2, r.n) + ' %</td><td><span class="bar" style="width:' + (r.fail * 0.8) + 'px"></span> ' + r.fail + ' %</td><td class="num">' + r.s3 + '</td><td class="num">' + r.fs + '</td></tr>'; });
  const none = rows.filter((r) => !r.n);
  html += '</tbody></table>' + (none.length ? '<p class="small">Jamais abordées : ' + none.map((r) => r.p.notion).join(', ') + '.</p>' : '');
  html += '<h3>Par équipe</h3><table class="res"><thead><tr><th>Équipe</th><th>Classe</th><th>Format</th><th>Issue</th><th class="num">Traitées</th><th class="num">Du premier coup</th><th class="num">À revoir</th></tr></thead><tbody>';
  T.sort((a, b) => a.cls.localeCompare(b.cls) || a.num - b.num).forEach((d) => {
    const v = Object.values(d.res);
    html += '<tr><td>' + d.num + '. ' + esc(d.team) + '</td><td>' + esc(d.cls) + '</td><td>' + FMT[d.fmt].name + '</td><td>' + ({ L: 'Décollage', T: 'Temps écoulé', P: 'En cours' })[d.end] + '</td><td class="num">' + v.length + '</td><td class="num">' + v.filter((r) => r.st === 1).length + '</td><td class="num">' + v.filter((r) => r.st === 3).length + '</td></tr>';
  });
  html += '</tbody></table>';
  out.innerHTML = html;
  const csv = ['Notion;Thème;Panne;Équipes;Premier coup %;Avec aide %;Ratées au premier passage %;Encore à revoir;Fausses certitudes']
    .concat(rows.map((r) => [r.p.notion, THEMES[r.p.th], r.p.title, r.n, r.ok1, pct(r.s2, r.n), r.fail, r.s3, r.fs].map((x) => String(x).replace(/;/g, ',')).join(';'))).join('\n');
  const a = h('div', { class: 'actions' }), b = h('button', { class: 'btn', onclick: () => {
    const show = () => { const t = h('textarea', { 'aria-label': 'Tableau CSV' }); t.value = csv; a.after(t); t.select(); b.textContent = 'Sélectionné : Ctrl+C'; };
    try { navigator.clipboard.writeText(csv).then(() => { b.textContent = 'Tableau copié (à coller dans un tableur)'; }, show); } catch (e) { show(); }
  } }, 'Copier le tableau pour un tableur');
  a.append(b); out.append(a);
}
function listTab(pane) {
  MODS.forEach((m, i) => {
    pane.append(h('h3', {}, m.full));
    const l = h('div', { class: 'plist' });
    PZ.filter((p) => p.mod === i).forEach((p) => {
      const d = h('div', {}, '<span>' + p.title + ' <span class="small">(' + p.notion + ')</span></span>');
      [0, 1, 2].forEach((v) => d.append(h('button', { class: 'btn small', 'aria-label': p.title + ', valeurs ' + (v + 1), onclick: () => openPuzzle(p.id, { preview: true, v }) }, String(v + 1))));
      l.append(d);
    });
    pane.append(l);
  });
}
/* ---------- fiche de séance imprimable (déroulé, rôles, consignes), selon le format choisi ---------- */
const FICHE = {
  E: { titre: 'Express, une séance de 55 min', jeu: FMT.E.min, lanc: 5, bil: 10,
    seances: null, but: 'Une panne par module : un tour rapide de tout le programme, pour repérer les notions fragiles.' },
  S: { titre: 'Standard, une séance de 1 h 50', jeu: FMT.S.min, lanc: 10, bil: 10,
    seances: null, but: 'Deux pannes par module : un entraînement de type bac sur les quatre thèmes.' },
  I: { titre: 'Intégrale, deux séances', jeu: FMT.I.min, lanc: 10, bil: 10,
    seances: [80, 70], but: 'Les 30 pannes, en deux séances : une révision complète avant l\'épreuve.' }
};
function ficheHTML(k) {
  const f = FICHE[k], F = FMT[k];
  const deroule = f.seances
    ? '<h4>Séance 1</h4><table class="fiche-t"><tbody>' +
      '<tr><td class="num">' + f.lanc + ' min</td><td>Lancement : la mission, les équipes et leurs numéros, les rôles, les règles (certitude, mode guidé, mode dégradé).</td></tr>' +
      '<tr><td class="num">' + f.seances[0] + ' min</td><td>Jeu, format ' + F.name + '.</td></tr>' +
      '<tr><td class="num">5 min</td><td>Chaque équipe ouvre « Bilan », copie son <b>code bilan</b> et le dépose (Moodle, devoir en texte en ligne). Il servira à reprendre la partie.</td></tr></tbody></table>' +
      '<h4>Séance 2</h4><table class="fiche-t"><tbody>' +
      '<tr><td class="num">5 min</td><td>Chaque équipe colle son code bilan dans « Reprendre » sur la page d\'accueil.</td></tr>' +
      '<tr><td class="num">' + f.seances[1] + ' min</td><td>Fin de la partie : il reste du temps de tempête pour toutes les pannes.</td></tr>' +
      '<tr><td class="num">' + f.bil + ' min</td><td>Bilan : dépôt des codes, retour collectif sur une ou deux notions les moins réussies (onglet Statistiques).</td></tr></tbody></table>'
    : '<table class="fiche-t"><tbody>' +
      '<tr><td class="num">' + f.lanc + ' min</td><td>Lancement : la mission, les équipes et leurs numéros, les rôles, les règles (certitude, mode guidé, mode dégradé).</td></tr>' +
      '<tr><td class="num">' + f.jeu + ' min</td><td>Jeu : la tempête sert de chronomètre. ' + F.desc + '.</td></tr>' +
      '<tr><td class="num">' + f.bil + ' min</td><td>Bilan : chaque équipe ouvre « Bilan » et dépose son <b>code bilan</b> ; retour collectif sur une ou deux notions les moins réussies (onglet Statistiques).</td></tr></tbody></table>';
  return '<h2>Tempête sur Mars : fiche de séance</h2>' +
    '<p class="sub">Format ' + f.titre + '. ' + f.but + '</p>' +
    '<h3>Préparer</h3><ul>' +
    '<li>Tester le lien du jeu sur un poste du lycée (ou déposer la version en un seul fichier dans Moodle). Sur un ordinateur lent, le jeu passe de lui-même en graphismes légers ; les boutons du bandeau permettent de changer.</li>' +
    '<li>Un ordinateur par équipe de 3 (2 à 4 possible), calculatrice, brouillon. Les sons sont coupés par défaut.</li>' +
    '<li>Préparer les numéros d\'équipe, de 1 à 15 : chaque numéro fixe le module de départ et les valeurs numériques, donc deux équipes voisines ne font pas les mêmes calculs.</li>' +
    '<li>Prévoir où les équipes déposeront leur code bilan (devoir Moodle en texte en ligne, par exemple).</li></ul>' +
    '<h3>Déroulé</h3>' + deroule +
    '<h3>Rôles dans l\'équipe (ils tournent toutes les deux pannes)</h3><ul>' +
    '<li><b>Pilote</b> : tient le clavier, lit l\'énoncé à voix haute, saisit les réponses.</li>' +
    '<li><b>Calculateur</b> : pose le calcul au brouillon et à la calculatrice.</li>' +
    '<li><b>Vérificateur</b> : relit unités, conversions et chiffres significatifs avant chaque validation.</li>' +
    '<li>À 4, un <b>rapporteur</b> note les erreurs de l\'équipe pour le retour collectif ; à 2, la vérification est partagée.</li></ul>' +
    '<h3>Consignes aux élèves (à lire ou projeter)</h3><ol>' +
    '<li>Chaque réponse vient d\'un calcul fait au brouillon : pas d\'essai au hasard, les essais sont comptés.</li>' +
    '<li>Avant la première réponse, indiquez honnêtement votre certitude : les fausses certitudes sont signalées dans le bilan.</li>' +
    '<li>Après un échec, faites le mode guidé jusqu\'au bout, puis reprenez la panne avec les nouvelles valeurs.</li>' +
    '<li>Lisez la correction de chaque panne, même réussie : elle contient le « À retenir ».</li>' +
    '<li>Avant de fermer la page, ouvrez « Bilan » et notez votre code bilan.</li></ol>' +
    '<h3>Pendant le jeu, l\'enseignant</h3><ul>' +
    '<li>Circule et ne donne pas les réponses : il renvoie vers les coups de pouce, l\'aide du mode guidé et le cours.</li>' +
    '<li>Note les erreurs qui reviennent d\'une équipe à l\'autre, pour le retour collectif.</li></ul>' +
    '<h3>Après la séance</h3><ul>' +
    '<li>Coller tous les codes bilan dans l\'onglet Statistiques : réussite par notion, de la moins réussie à la plus réussie.</li>' +
    '<li>Chaque équipe a reçu un plan de révision espacé (le lendemain, à 3 jours, à une semaine) : le rappeler aux élèves.</li>' +
    '<li>Certaines notions du programme ne sont dans aucune panne : voir docs/couverture-programme.md dans le dépôt du jeu.</li></ul>';
}
function ficheTab(pane) {
  let k = 'S';
  const bar = h('div', { class: 'actions', style: 'margin:0 0 1rem;align-items:center;flex-wrap:wrap' });
  const sel = h('fieldset', { class: 'fiche-fmt' }, '<legend>Format de la séance</legend>' + ['E', 'S', 'I'].map((x) =>
    '<label><input type="radio" name="fichefmt" value="' + x + '"' + (x === k ? ' checked' : '') + '> ' + FMT[x].name + '</label>').join(''));
  const fiche = h('section', { class: 'fiche', 'aria-live': 'polite' }, ficheHTML(k));
  sel.addEventListener('change', (e) => { k = e.target.value; fiche.innerHTML = ficheHTML(k); });
  const pr = h('button', { class: 'btn primary', onclick: () => {
    document.body.classList.add('print-fiche');
    try { window.print(); } catch (e) { toast('Impression impossible ici : utilisez le menu Imprimer du navigateur.'); }
    setTimeout(() => document.body.classList.remove('print-fiche'), 500);
  } }, 'Imprimer la fiche');
  bar.append(sel, pr);
  pane.append(bar, fiche);
}
function howTab(pane) {
  pane.append(h('div', { class: 'howto' }, '<ol>' +
    '<li>Partagez le lien de la page (ou déposez le fichier HTML dans Moodle). Aucun compte élève n\'est nécessaire.</li>' +
    '<li>Équipes de 3 sur un ordinateur. Donnez à chaque équipe un numéro différent : il fixe le module de départ et les valeurs numériques. Deux équipes voisines n\'ont donc ni le même module ni les mêmes nombres, et toute la classe joue dans une seule salle.</li>' +
    '<li>Formats : Express (50 min, 1 appareil par module), Standard (90 min, 2 par module), Intégrale (les 30 pannes, en deux séances : à la fin de la première, les équipes copient leur code bilan et reprennent avec lui à la séance suivante), Entraînement libre (sans chronomètre, pour réviser à la maison).</li>' +
    '<li>Faites tourner les rôles toutes les 2 pannes : un pilote au clavier, un calculateur, un vérificateur qui relit unités et chiffres significatifs.</li>' +
    '<li>Chaque panne demande une réponse produite (pas de choix au hasard), avec 3 essais, des messages ciblés sur les erreurs classiques et une correction rédigée. Avant la première réponse, l\'équipe indique sa certitude : les « fausses certitudes » ressortent dans le bilan.</li>' +
    '<li>Une panne ratée passe en mode dégradé. Elle peut être reprise avec d\'autres valeurs après une autre panne : c\'est le réapprentissage espacé. Pour décoller, il faut rétablir les six modules sans trop d\'appareils en mode dégradé.</li>' +
    '<li>En fin de séance, chaque équipe dépose son code bilan (devoir Moodle en texte en ligne, par exemple). Collez tous les codes dans l\'onglet Statistiques : vous obtenez la réussite par notion, triée de la moins réussie à la plus réussie.</li>' +
    '<li>Le code enseignant (' + PROF_CODE + ') est écrit dans la page : il évite les ouvertures par hasard, il ne protège pas réellement les corrections.</li>' +
    '</ol>'));
}

/* ---------- démarrage ---------- */
const LIFT = [0, 0, 0, 0, 0, 0];
const BEACONS = [[240, 478], [450, 398], [665, 486], [1125, 444], [905, 482], [1467, 322]];
/* graphismes légers choisis automatiquement : on le dit une fois, à l'arrivée dans la base ou au moment du changement */
const GFX_MSG = {
  materiel: 'Graphismes légers choisis automatiquement pour cet ordinateur.',
  avant: 'Graphismes légers choisis automatiquement : cet ordinateur dessinait lentement lors d\'une partie précédente.',
  lent: 'Graphismes légers choisis automatiquement : cet ordinateur dessinait lentement.'
};
let gfxTold = false;
function tellGfx(why) {
  if (gfxTold || !GFX_MSG[why]) return; gfxTold = true;
  toast(GFX_MSG[why] + ' Les graphismes élevés restent disponibles en haut de l\'écran.');
}
function boot(data) {
  Scene.mount($('#world'));
  if (Scene.onGfxAuto) Scene.onGfxAuto((why) => { if (S && S.view) hud(); tellGfx(why); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#sheet') && cur) backFromSheet(); });
  if (data && data.S) { S = data.S; PROF = !!data.PROF; startPlay(); } else showTitle();
}
try { window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(() => ({ S, PROF })); } catch (e) { /* hors artefact */ }
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot);
else boot(window.claude && window.claude.hot ? window.claude.hot.data : null);
