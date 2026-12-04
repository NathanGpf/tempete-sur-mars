'use strict';
/* ===================================================================
   Tempête sur Mars — noyau (sans DOM) : nombres, formules, codes bilan
   =================================================================== */

const NN = ' ';

/* ---------- nombres à la française ---------- */
function frNum(s) {
  let neg = false;
  if (s[0] === '-') { neg = true; s = s.slice(1); }
  let [i, f] = s.split('.');
  if (i.length > 3) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, NN);
  return (neg ? '−' : '') + i + (f !== undefined ? ',' + f : '');
}
function sci(x, sig = 3) {
  let e = Math.floor(Math.log10(Math.abs(x)));
  let ms = (x / Math.pow(10, e)).toFixed(sig - 1);
  if (Math.abs(parseFloat(ms)) >= 10) { e++; ms = (x / Math.pow(10, e)).toFixed(sig - 1); }
  return frNum(ms) + NN + '×' + NN + '10<sup>' + String(e).replace('-', '−') + '</sup>';
}
/* n(x, sig) : x arrondi à sig chiffres significatifs, écriture décimale ou scientifique */
function n(x, sig = 3) {
  if (!isFinite(x)) return '?';
  if (x === 0) return '0';
  const xr = Number(x.toPrecision(sig));
  const e = Math.floor(Math.log10(Math.abs(xr)));
  if (e >= 5 || e <= -3) return sci(xr, sig);
  return frNum(xr.toFixed(Math.max(0, sig - 1 - e)));
}
function fx(x, d = 0) { return frNum(x.toFixed(d)); }
function neg(x) { return String(x).replace('-', '−'); }
/* Q(x, sig, unité) : valeur et unité séparées par une espace insécable */
function Q(x, sig, unit) { return n(x, sig) + NN + unit; }

/* ---------- mini-langage de formules → HTML ----------
   \frac{a}{b}  \sqrt{a}  \nuc{A}{Z}{X}  _{indice}  ^{exposant}  *variable*          */
const H = {
  frac: (a, b) => '<span class="frac"><span class="num">' + a + '</span><span class="den">' + b + '</span></span>',
  sqrt: (a) => '<span class="racine"><span class="radical"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 62 L22 52 L48 100 L82 1 L100 1"/></svg></span><span class="radicande">' + a + '</span></span>',
  nuc: (A, Z, X) => '<span class="nuc"><span class="az"><span>' + A + '</span><span>' + Z + '</span></span>' + X + '</span>'
};
function tex(s) {
  let out = '', i = 0;
  const grab = (j) => {
    if (s[j] !== '{') throw new Error('accolade attendue : ' + s.slice(Math.max(0, j - 20), j + 20));
    let d = 0;
    for (let k = j; k < s.length; k++) {
      if (s[k] === '{') d++;
      else if (s[k] === '}') { d--; if (d === 0) return [s.slice(j + 1, k), k + 1]; }
    }
    throw new Error('accolade non fermée : ' + s.slice(j, j + 40));
  };
  while (i < s.length) {
    if (s.startsWith('\\frac', i)) { let a, b; [a, i] = grab(i + 5); [b, i] = grab(i); out += H.frac(tex(a), tex(b)); }
    else if (s.startsWith('\\sqrt', i)) { let a; [a, i] = grab(i + 5); out += H.sqrt(tex(a)); }
    else if (s.startsWith('\\nuc', i)) { let a, b, c; [a, i] = grab(i + 4); [b, i] = grab(i); [c, i] = grab(i); out += H.nuc(a, b, c); }
    else if (s.startsWith('_{', i)) { let a; [a, i] = grab(i + 1); out += '<sub>' + tex(a) + '</sub>'; }
    else if (s.startsWith('^{', i)) { let a; [a, i] = grab(i + 1); out += '<sup>' + tex(a) + '</sup>'; }
    else if (s[i] === '*') {
      const j = s.indexOf('*', i + 1);
      if (j < 0) { out += '*'; i++; } else { out += '<i>' + s.slice(i + 1, j) + '</i>'; i = j + 1; }
    }
    else if (s[i] === '<') { const j = s.indexOf('>', i); if (j < 0) { out += s[i]; i++; } else { out += s.slice(i, j + 1); i = j + 1; } }
    else { out += s[i]; i++; }
  }
  return out;
}
/* gabarit : T`texte avec \frac{a}{b} et ${valeurs}` */
function T(strings, ...vals) {
  let s = '';
  strings.raw.forEach((str, k) => { s += str + (k < vals.length ? vals[k] : ''); });
  return tex(s);
}

/* ---------- lecture d'une réponse numérique ---------- */
function parseAns(str) {
  if (typeof str !== 'string') return NaN;
  let s = str.trim().toLowerCase().replace(/[\s  ]+/g, '').replace(/[−–]/g, '-').replace(/,/g, '.');
  const sup = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' };
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => '^' + [...m].map((c) => sup[c]).join(''));
  s = s.replace(/(?:×|x|\*|·)10\^?\(?([+-]?\d+)\)?$/, 'e$1');
  s = s.replace(/\.10\^\(?([+-]?\d+)\)?$/, 'e$1');
  s = s.replace(/^10\^\(?([+-]?\d+)\)?$/, '1e$1');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(s)) return NaN;
  return parseFloat(s);
}

/* ---------- jugement d'une réponse numérique ---------- */
function near(x, v, tol, tolAbs) {
  /* marge d'arrondi proportionnelle aux valeurs : une marge fixe (1e-12) acceptait presque
     n'importe quelle réponse pour des grandeurs de l'ordre de 1e-16 (énergies en joules, par exemple) */
  const eps = 1e-9 * Math.max(Math.abs(x), Math.abs(v));
  return tolAbs != null ? Math.abs(x - v) <= tolAbs + eps : Math.abs(x - v) <= Math.abs(v) * tol + eps;
}
function judgeNum(x, q) {
  const a = q.ans;
  if (near(x, a, q.tol, q.tolAbs)) return { ok: true };
  for (const e of (q.errs || [])) {
    if (e.range ? (x >= e.range[0] && x <= e.range[1]) : near(x, e.v, e.tol != null ? e.tol : 0.012, e.tolAbs)) return { ok: false, msg: e.m };
  }
  if (a !== 0 && near(-x, a, q.tol, q.tolAbs)) return { ok: false, msg: 'La valeur absolue est correcte : vérifiez le signe.' };
  if (a !== 0 && x !== 0 && Math.sign(x) === Math.sign(a)) {
    const r = Math.log10(Math.abs(x / a)), k = Math.round(r);
    const w = Math.log10(1 + (q.tol != null ? q.tol : 0.02));
    if (k !== 0 && Math.abs(r - k) <= w + 1e-9) {
      return { ok: false, msg: 'Votre valeur est juste à une puissance de dix près (facteur 10<sup>' + neg(k) + '</sup>) : vérifiez les conversions d\'unités.' };
    }
  }
  return { ok: false };
}

/* ---------- pH d'un acide faible titré par une base forte ---------- */
function pHTitr(o, vb) {
  const Ka = Math.pow(10, -o.pKa), Kw = 1e-14, vt = o.Va + vb;
  const ca = o.Ca * o.Va / vt, na = o.Cb * vb / vt;
  let lo = 0, hi = 14;
  for (let k = 0; k < 80; k++) {
    const m = (lo + hi) / 2, h = Math.pow(10, -m);
    if (na + h - ca * Ka / (Ka + h) - Kw / h > 0) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

/* ---------- code bilan (résultats d'une équipe, sans donnée personnelle) ---------- */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const DUR_B = [60, 120, 180, 300, 480, 720, 1080];
function durBucket(s) { let b = 0; while (b < DUR_B.length && s >= DUR_B[b]) b++; return b; }
const DUR_LAB = ['moins de 1 min', '1 à 2 min', '2 à 3 min', '3 à 5 min', '5 à 8 min', '8 à 12 min', '12 à 18 min', 'plus de 18 min'];
function b36(v, w) { return Math.max(0, Math.min(Math.pow(36, w) - 1, Math.round(v))).toString(36).padStart(w, '0'); }
function utf8b64(str) {
  const bytes = new TextEncoder().encode(str);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i], b1 = bytes[i + 1], b2 = bytes[i + 2];
    out += B64[b0 >> 2] + B64[((b0 & 3) << 4) | ((b1 || 0) >> 4)];
    if (i + 1 < bytes.length) out += B64[((b1 & 15) << 2) | ((b2 || 0) >> 6)];
    if (i + 2 < bytes.length) out += B64[b2 & 63];
  }
  return out;
}
function b64utf8(s) {
  const v = [...s].map((c) => B64.indexOf(c));
  if (v.some((x) => x < 0)) throw new Error('code');
  const bytes = [];
  for (let i = 0; i < v.length; i += 4) {
    const a = v[i], b = v[i + 1], c = v[i + 2], d = v[i + 3];
    bytes.push((a << 2) | (b >> 4));
    if (c !== undefined) bytes.push(((b & 15) << 4) | (c >> 2));
    if (d !== undefined) bytes.push(((c & 3) << 6) | d);
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}
function checksum(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 4096; return B64[h >> 6] + B64[h & 63]; }

/* st : 0 non abordé, 1 réussi du premier coup, 2 réussi avec aide, 3 non réussi, 4 non réussi puis repris avec succès */
function encodeBilan(S, ids) {
  let recs = '';
  for (const id of ids) {
    const r = S.res[id];
    if (!r) { recs += 'AA'; continue; }
    const v = ((r.st & 7) << 9) | ((r.conf & 3) << 7) | ((Math.min(r.hints, 3) & 3) << 5) | ((Math.min(r.tries, 3) & 3) << 3) | (durBucket(r.dur || 0) & 7);
    recs += B64[v >> 6] + B64[v & 63];
  }
  const d = new Date(S.t0 || Date.now());
  const date = String(d.getFullYear() % 100).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const head = S.fmt + (S.end || 'P') + b36(S.num, 2) + b36(S.players, 1) + b36(S.left, 3) + b36(S.el, 3) + date;
  const body = 'TSM1-' + head + recs + '-' + utf8b64((S.cls || '') + '\u0001' + (S.team || ''));
  return body + '-' + checksum(body);
}
function decodeBilan(code, ids) {
  code = String(code).trim().replace(/\s+/g, '');
  const nr = ids.length * 2;
  if (!code.startsWith('TSM1-') || code.length < 22 + nr + 4) throw new Error('Format de code non reconnu.');
  if (code[code.length - 3] !== '-' || checksum(code.slice(0, -3)) !== code.slice(-2)) throw new Error('Code incomplet ou mal recopié.');
  const head = code.slice(5, 22), recs = code.slice(22, 22 + nr), rest = code.slice(22 + nr, -3);
  if (rest[0] !== '-' || !/^[ESIL][PLT][0-9a-z]{9}\d{6}$/.test(head)) throw new Error('Format de code non reconnu.');
  const m = [null, null, head[0], head[1], head.slice(2, 4), head[4], head.slice(5, 8), head.slice(8, 11), head.slice(11, 17), recs, rest.slice(1)];
  const res = {};
  ids.forEach((id, k) => {
    const v = (B64.indexOf(recs[2 * k]) << 6) | B64.indexOf(recs[2 * k + 1]);
    const st = v >> 9;
    if (st > 0) res[id] = { st, conf: (v >> 7) & 3, hints: (v >> 5) & 3, tries: (v >> 3) & 3, db: v & 7 };
  });
  let cls = '', team = '';
  try { [cls, team] = b64utf8(m[10]).split('\u0001'); } catch (e) { /* noms illisibles : on garde les résultats */ }
  return { fmt: m[2], end: m[3], num: parseInt(m[4], 36), players: parseInt(m[5], 36), left: parseInt(m[6], 36), el: parseInt(m[7], 36), date: m[8], res, cls: cls || '', team: team || '' };
}
/* première réponse fausse (sert à repérer les fausses certitudes) */
function firstWrong(r) { return (r.st === 2 && r.tries > 1) || (r.st >= 3 && r.tries >= 1); }
