/* Vérifie toutes les pannes : node tests/verifier.js
   - chaque réponse attendue est acceptée par le correcteur ;
   - aucun message d'erreur ciblé ne correspond à la bonne réponse ;
   - chaque question à choix a exactement une bonne réponse ;
   - chaque étape guidée est rattachée à une question (q), et chaque question a 1 à 4 étapes guidées ;
   - aucun texte ne contient « undefined » ou « NaN » ;
   - la dernière question de calcul correspond aux valeurs de référence recalculées ;
   - le code bilan se code et se décode sans perte.
   Sort avec le code 1 en cas de problème (utilisé par la vérification GitHub). */
const fs = require('fs'), path = require('path');
const js = (f) => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const m = { exports: {} };
new Function('module', 'require', js('core.js') + '\n' + js('puzzles.js') + '\nmodule.exports={PZ,MODS,IDS,judgeNum,parseAns,encodeBilan,decodeBilan};')(m, require);
const { PZ, MODS, IDS, judgeNum, parseAns, encodeBilan, decodeBilan } = m.exports;
const REF = require('./references.js');
let pb = 0; const ko = (...a) => { pb++; console.log('PROBLÈME', ...a); };

if (new Set(IDS).size !== IDS.length) ko('identifiants de pannes en double');
for (const p of PZ) {
  if (!MODS[p.mod]) ko(p.id, 'module inconnu');
  if (!p.vars || p.vars.length !== 3) ko(p.id, 'il faut exactement 3 jeux de valeurs');
  p.vars.forEach((v, k) => {
    let q; try { q = p.make(v); } catch (e) { ko(p.id, 'valeurs', k + 1, ':', e.message); return; }
    const steps = q.steps || [Object.assign({}, q, { kind: q.type })];
    const lists = [['question', steps]].concat(q.guide ? [['étape guidée', q.guide]] : []);
    for (const [nom, arr] of lists) arr.forEach((s, i) => {
      const lieu = p.id + ' valeurs ' + (k + 1) + ', ' + nom + ' ' + (i + 1);
      const txt = JSON.stringify([s.ask, s.okmsg, s.help, s.why, (s.errs || []).map((e) => e.m)]);
      if (/undefined|NaN/.test(txt)) ko(lieu, ': texte avec undefined ou NaN');
      if (s.kind === 'num') {
        if (!isFinite(s.ans)) ko(lieu, ': réponse non numérique');
        else if (!judgeNum(s.ans, s).ok) ko(lieu, ': la bonne réponse est refusée');
        (s.errs || []).forEach((e) => { const x = e.range ? (e.range[0] + e.range[1]) / 2 : e.v; if (judgeNum(x, s).ok) ko(lieu, ': une erreur ciblée tombe dans la tolérance de la bonne réponse', x); });
      } else if (s.kind === 'qcm') { const n = s.opts.filter((o) => o.ok).length; if (n !== 1) ko(lieu, ':', n, 'bonnes réponses au lieu de 1'); }
      else if (s.kind === 'slots') s.slots.forEach((x) => { if (!(x.ok >= 0 && x.ok < x.opts.length)) ko(lieu, ': case sans bonne réponse'); });
      else ko(lieu, ': type de question inconnu', s.kind);
    });
    if (/undefined|NaN/.test(JSON.stringify([q.story, q.data, q.sol, q.keep, q.hints]))) ko(p.id, 'valeurs', k + 1, ': énoncé ou correction avec undefined ou NaN');
    /* guidage ciblé : chaque étape guidée dit quelle question elle prépare (q), dans l'ordre des questions,
       et chaque question a de 1 à 4 étapes guidées (un mini-guidage court) */
    if (!q.guide || !q.guide.length) ko(p.id, 'valeurs', k + 1, ': pas de version guidée');
    else {
      const nq = steps.length, qs = q.guide.map((g) => g.q);
      if (!qs.every((x) => Number.isInteger(x) && x >= 0 && x < nq)) ko(p.id, 'valeurs', k + 1, ': chaque étape guidée doit avoir q, numéro de la question qu\'elle prépare (de 0 à ' + (nq - 1) + ')');
      else {
        if (qs.some((x, i) => i > 0 && x < qs[i - 1])) ko(p.id, 'valeurs', k + 1, ': les étapes guidées doivent suivre l\'ordre des questions (q ne décroît jamais)');
        for (let j = 0; j < nq; j++) {
          const c = qs.filter((x) => x === j).length;
          if (!c) ko(p.id, 'valeurs', k + 1, ': la question', j + 1, 'n\'a aucune étape guidée');
          else if (c > 4) ko(p.id, 'valeurs', k + 1, ': plus de 4 étapes guidées pour la question', j + 1, '(regroupez-les)');
        }
      }
    }
    const ref = REF[p.id], nums = steps.filter((s) => s.kind === 'num'), fin = nums[nums.length - 1];
    if (ref && fin && Math.abs(fin.ans / ref[k] - 1) > 0.006) ko(p.id, 'valeurs', k + 1, ': réponse', fin.ans, 'au lieu de la référence', ref[k]);
  });
}
const S = { fmt: 'S', end: 'P', num: 7, players: 3, left: 1234, el: 4321, t0: Date.now(), cls: 'TG2', team: 'Équipage test', res: { [IDS[0]]: { st: 1, conf: 1, hints: 0, tries: 1, dur: 100 }, [IDS[IDS.length - 1]]: { st: 4, conf: 2, hints: 2, tries: 3, dur: 900 } } };
const d = decodeBilan(encodeBilan(S, IDS), IDS);
if (d.team !== S.team || d.num !== 7 || d.res[IDS[0]].st !== 1 || d.res[IDS[IDS.length - 1]].st !== 4) ko('code bilan : aller-retour incorrect');
if (parseAns('2,9×10^3') !== 2900 || parseAns('7,67') !== 7.67 || !isNaN(parseAns('abc'))) ko('lecture des réponses');
console.log(PZ.length + ' pannes, ' + PZ.length * 3 + ' jeux de valeurs vérifiés.');
console.log(pb ? pb + ' problème(s).' : 'Tout est correct.');
process.exit(pb ? 1 : 0);
