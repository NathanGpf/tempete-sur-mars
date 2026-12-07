'use strict';
/* ===================================================================
   Tempête sur Mars — modules, schémas et 30 pannes (programme de
   spécialité physique-chimie de terminale, BO spécial n° 8 du 25-7-2019)
   Chaque panne a trois jeux de valeurs : deux équipes voisines n'ont pas
   les mêmes nombres, et une panne ratée se rejoue avec d'autres valeurs.
   =================================================================== */

const MODS = [
  { key: 'curie', fn: 'Centrale', name: 'Curie', x: 240, full: 'Centrale Curie',
    desc: 'Le générateur à radioisotope, la pile de secours et les supercondensateurs alimentent toute la base. Tant que la centrale est en défaut, Kepler vit sur ses réserves.',
    msg: 'Centrale rétablie. La base ne vit plus sur ses réserves.' },
  { key: 'fresnel', fn: 'Transmissions', name: 'Fresnel', x: 450, full: 'Transmissions Fresnel',
    desc: 'Sans liaison radio ni optique de visée, impossible de caler le rendez-vous avec le Galilée. La tempête a déréglé chaque instrument.',
    msg: 'On vous reçoit de nouveau cinq sur cinq. Liaison verrouillée.' },
  { key: 'lavoisier', fn: 'Support de vie', name: 'Lavoisier', x: 665, full: 'Support de vie Lavoisier',
    desc: 'L\'air et l\'eau de la base, et les réserves que la navette emportera. Chaque appareil attend une valeur avant de se réarmer.',
    msg: 'Réserves d\'eau et de dioxygène validées pour la remontée.' },
  { key: 'sabatier', fn: 'Usine', name: 'Sabatier', x: 1125, full: 'Usine Sabatier',
    desc: 'Ici, le dioxyde de carbone de l\'atmosphère martienne devient le méthane de la navette. Le réacteur et son laboratoire sont à l\'arrêt.',
    msg: 'Le réacteur tourne. Plein de méthane programmé.' },
  { key: 'fourier', fn: 'Habitat', name: 'Fourier', x: 905, full: 'Habitat Fourier',
    desc: 'Le dôme où vit l\'équipage. Dehors, il fait soixante degrés sous zéro. Le chauffage a lâché et la température intérieure commence à tomber.',
    msg: 'Habitat stabilisé. Vous pouvez tenir jusqu\'au décollage.' },
  { key: 'newton', fn: 'Pas de tir', name: 'Newton', x: 1410, full: 'Pas de tir Newton',
    desc: 'La navette Du Châtelet attend sur son aire. Avant tout décollage, l\'ordinateur de vol exige des vérifications que la tempête a effacées.',
    msg: 'Profil d\'ascension chargé. Le pas de tir est prêt.' }
];

const THEMES = {
  M: 'Constitution et transformations de la matière',
  MV: 'Mouvement et interactions',
  E: 'L\'énergie : conversions et transferts',
  O: 'Ondes et signaux'
};

/* formules chimiques courantes (syntaxe du mini-langage) */
const CH = { H2O: 'H_{2}O', O2: 'O_{2}', CO2: 'CO_{2}', H2: 'H_{2}', CH4: 'CH_{4}', HCO3: 'HCO_{3}^{−}', H3O: 'H_{3}O^{+}', H2O2: 'H_{2}O_{2}' };

/* ---------- schémas ---------- */
const FIG = {
  doppler: '<svg viewBox="0 0 560 160" class="schema" role="img" aria-label="Le Galilée se rapproche de la base : les fronts d\'onde sont plus serrés vers l\'avant."><g fill="none" stroke="currentColor" stroke-width="1.1" opacity=".5"><circle cx="196" cy="80" r="20"/><circle cx="178" cy="80" r="44"/><circle cx="160" cy="80" r="68"/><circle cx="142" cy="80" r="92"/><circle cx="124" cy="80" r="116"/></g><path d="M186 80l26-10v20z" fill="currentColor"/><path d="M222 80h54m-9-6l9 6-9 6" fill="none" stroke="currentColor" stroke-width="2"/><text x="248" y="68" text-anchor="middle" font-style="italic">v</text><text x="150" y="152" text-anchor="middle">Galilée</text><path d="M500 118v-34m-16 0a16 16 0 0 0 32 0z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M484 118h32" stroke="currentColor" stroke-width="2"/><text x="500" y="152" text-anchor="middle">base Kepler</text></svg>',
  diffraction: '<svg viewBox="0 0 560 194" class="schema" role="img" aria-label="Le faisceau laser éclaire la fibre ; sur l\'écran, la tache centrale a une largeur L."><rect x="10" y="80" width="70" height="30" fill="none" stroke="currentColor" stroke-width="2"/><text x="45" y="100" text-anchor="middle" font-size="14">laser</text><path d="M80 95h110" stroke="currentColor" stroke-width="2"/><path d="M190 62v66" stroke="currentColor" stroke-width="4"/><text x="190" y="50" text-anchor="middle">fibre</text><path d="M190 95L480 45M190 95L480 145" stroke="currentColor" stroke-width="1.2" stroke-dasharray="5 4" fill="none"/><path d="M190 95H480" stroke="currentColor" opacity=".45"/><path d="M480 15v150" stroke="currentColor" stroke-width="3"/><text x="480" y="184" text-anchor="middle">écran</text><path d="M502 45v100m-5-92l5-8 5 8m-10 92l5 8 5-8" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="516" y="100" font-style="italic">L</text><text x="262" y="91" font-size="14">θ</text><path d="M190 172h290m-282-5l-8 5 8 5m274-10l8 5-8 5" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="335" y="166" text-anchor="middle" font-style="italic">D</text></svg>',
  fringes(N, d) {
    const w = 520 / (N + 1.2); let s = '';
    for (let i = 0; i <= N; i++) s += '<rect x="' + (20 + i * w - w * 0.22).toFixed(1) + '" y="30" width="' + (w * 0.44).toFixed(1) + '" height="50" rx="' + (w * 0.2).toFixed(1) + '" fill="currentColor" opacity=".8"/>';
    const x0 = 20, x1 = 20 + N * w, dx = (x1 - x0).toFixed(1);
    return '<svg viewBox="0 0 560 130" class="schema" role="img" aria-label="Franges d\'interférences sur l\'écran : ' + (N + 1) + ' franges brillantes, ' + d + ' mm entre les centres de la première et de la dernière."><rect x="4" y="22" width="552" height="66" fill="none" stroke="currentColor" opacity=".35"/>' + s + '<path d="M' + x0 + ' 104h' + dx + 'm-' + dx + ' -7v14m' + dx + ' -14v14" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="' + ((x0 + x1) / 2).toFixed(1) + '" y="125" text-anchor="middle">' + d + ' mm entre la première et la dernière frange brillante</text></svg>';
  },
  cooling: '<svg viewBox="0 0 560 210" class="schema" role="img" aria-label="La température décroît de sa valeur initiale vers la température extérieure, de plus en plus lentement."><path d="M60 14v168h480" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M60 36C150 120 280 150 536 156" fill="none" style="stroke:var(--rust)" stroke-width="2.6"/><path d="M60 160h480" stroke="currentColor" stroke-dasharray="6 5" opacity=".6"/><text x="50" y="40" text-anchor="end">θ<tspan dy="4" font-size="11">0</tspan></text><text x="50" y="164" text-anchor="end">θ<tspan dy="4" font-size="11">ext</tspan></text><text x="540" y="202" text-anchor="end" font-style="italic">t</text><text x="68" y="20">θ</text></svg>',
  venturi: '<svg viewBox="0 0 560 176" class="schema" role="img" aria-label="Conduite horizontale dont la section se resserre de S1 à S2, avec un capteur de pression sur chaque partie."><path d="M20 50h170l70 30h110l70-30h100M20 140h170l70-30h110l70 30h100" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M40 95h70m-10-6l10 6-10 6" fill="none" stroke="currentColor" stroke-width="2"/><text x="72" y="86" text-anchor="middle"><tspan font-style="italic">v</tspan><tspan dy="4" font-size="11">1</tspan></text><path d="M272 95h86m-10-6l10 6-10 6" fill="none" stroke="currentColor" stroke-width="2"/><text x="315" y="90" text-anchor="middle"><tspan font-style="italic">v</tspan><tspan dy="4" font-size="11">2</tspan></text><text x="150" y="160" text-anchor="middle"><tspan font-style="italic">S</tspan><tspan dy="4" font-size="11">1</tspan></text><text x="315" y="130" text-anchor="middle"><tspan font-style="italic">S</tspan><tspan dy="4" font-size="11">2</tspan></text><path d="M150 50v-24M315 80v-54" stroke="currentColor" stroke-width="1.5"/><circle cx="150" cy="20" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="315" cy="20" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="162" y="25"><tspan font-style="italic">P</tspan><tspan dy="4" font-size="11">1</tspan></text><text x="327" y="25"><tspan font-style="italic">P</tspan><tspan dy="4" font-size="11">2</tspan></text></svg>',
  orbit: '<svg viewBox="0 0 560 230" class="schema" role="img" aria-label="Le Galilée décrit une orbite circulaire de rayon r égal à R plus h autour de Mars."><circle cx="280" cy="115" r="62" style="fill:var(--rust)" fill-opacity=".25" stroke="currentColor" stroke-width="1.5"/><circle cx="280" cy="115" r="100" fill="none" stroke="currentColor" stroke-dasharray="6 5"/><circle cx="366.6" cy="65" r="6" fill="currentColor"/><path d="M280 115L366.6 65M280 115h62" stroke="currentColor" stroke-width="1.2"/><text x="270" y="110" text-anchor="end">Mars</text><text x="306" y="131" font-style="italic">R</text><text x="346" y="96" font-style="italic">h</text><text x="380" y="62">Galilée</text><text x="400" y="150"><tspan font-style="italic">r</tspan> = <tspan font-style="italic">R</tspan> + <tspan font-style="italic">h</tspan></text></svg>',
  grids: '<svg viewBox="0 0 560 176" class="schema" role="img" aria-label="Un ion xénon est accéléré entre deux grilles soumises à la tension U, puis éjecté."><path d="M200 20v124M360 20v124" stroke="currentColor" stroke-width="3" stroke-dasharray="10 5"/><text x="200" y="166" text-anchor="middle">grille +</text><text x="360" y="166" text-anchor="middle">grille −</text><circle cx="216" cy="88" r="8" fill="none" stroke="currentColor" stroke-width="2"/><text x="216" y="72" text-anchor="middle" font-size="13">Xe<tspan dy="-5" font-size="10">+</tspan></text><path d="M230 88h106m-10-6l10 6-10 6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M240 40h80m-9-5l9 5-9 5" fill="none" style="stroke:var(--blue-ink)" stroke-width="1.5"/><text x="280" y="32" text-anchor="middle" font-style="italic" style="fill:var(--blue-ink)">E</text><path d="M384 88h116m-10-6l10 6-10 6" fill="none" stroke="currentColor" stroke-width="2" opacity=".5"/><text x="442" y="76" text-anchor="middle" font-style="italic">v</text><path d="M204 128h152" stroke="currentColor"/><text x="280" y="122" text-anchor="middle" font-style="italic">U</text></svg>'
};

const PZ = [];

/* ================= Module 1 : Centrale Curie (version bac, avec mode guidé) ================= */
/* Chaque panne : plusieurs questions enchaînées (steps), version guidée (guide) utilisée après un échec.
   Types de question : num (valeur), qcm (choix unique), slots (équation à compléter). */

const OPT = (arr, ok) => arr.map((t, i) => ({ t: tex(t), ok: i === ok }));

/* Programmes Python (sans passer par le mini-langage : * et _ y gardent leur sens Python).
   PY([lignes]) affiche un programme numéroté ; '???' marque ce que l'élève doit compléter (ligne entière ou morceau).
   PYOPT([lignes], indiceBonneRéponse, [explications]) donne les choix d'un QCM de code. */
const pyEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const PY = (lines) => '<pre class="pycode" aria-label="Programme Python">' + lines.map((l, i) => '<span class="ln" aria-hidden="true">' + String(i + 1).padStart(2, ' ') + '  </span>' +
  (l.trim() === '???' ? l.replace('???', '<span class="gap">ligne ' + (i + 1) + ' à compléter</span>') : pyEsc(l).replace('???', '<span class="gap">à compléter</span>'))).join('\n') + '</pre>';
const PYOPT = (arr, ok, why) => arr.map((t, i) => ({ t: '<code class="py">' + pyEsc(t) + '</code>', ok: i === ok, why: why && why[i] ? tex(why[i]) : null }));
const pyn = (x) => String(Math.round(x * 1000) / 1000);

PZ.push({ id: '1A', mod: 0, dev: 'Contrôleur du générateur', title: 'Signature du générateur', th: 'M', notion: 'Désintégration et activité',
  src: 'Adapté du bac 2025 Métropole, jour 1, exercice 2 « Datation d\'une roche » (Q1 à Q3 : isotopes, équation de désintégration, type de désintégration). La question sur l\'activité est ajoutée pour le contexte martien. La question Python (loi de décroissance) met en œuvre la capacité numérique « utiliser un langage de programmation pour rendre compte de la décroissance radioactive » (Éduscol, Programmer en Python, terminale, fiche n° 2).',
  tip: 'Entraînez-vous à écrire des équations de désintégration et à relier l\'activité (en becquerels) à une puissance.',
  vars: [
    { el: 'plutonium 238', par: [238, 94, 'Pu'], kid: [[234, 92, 'U'], [234, 90, 'Th'], [238, 93, 'Np'], [238, 95, 'Am']], ki: 0, iso: 239, E: 5.59, P: 2000, t12: 87.7, tu: 'années', dur: 20, py: 'plutonium 238', tab: '_{90}Th, _{91}Pa, _{92}U, _{93}Np, _{94}Pu, _{95}Am',
      ctx: 'Le générateur thermoélectrique de la base Kepler fonctionne comme celui du rover Perseverance : la désintégration α du plutonium 238 chauffe des thermocouples qui produisent de l\'électricité.' },
    { el: 'américium 241', par: [241, 95, 'Am'], kid: [[241, 96, 'Cm'], [237, 93, 'Np'], [237, 91, 'Pa'], [241, 94, 'Pu']], ki: 1, iso: 243, E: 5.64, P: 600, t12: 432.2, tu: 'années', dur: 20, py: 'américium 241', tab: '_{91}Pa, _{92}U, _{93}Np, _{94}Pu, _{95}Am, _{96}Cm',
      ctx: 'Le générateur de secours de la base Kepler utilise de l\'américium 241, comme ceux que l\'Agence spatiale européenne développe pour ses futures missions : sa désintégration α chauffe des thermocouples.' },
    { el: 'polonium 210', par: [210, 84, 'Po'], kid: [[210, 85, 'At'], [206, 82, 'Pb'], [206, 80, 'Hg'], [210, 83, 'Bi']], ki: 1, iso: 209, E: 5.41, P: 900, t12: 138.4, tu: 'jours', dur: 60, py: 'polonium 210', tab: '_{80}Hg, _{81}Tl, _{82}Pb, _{83}Bi, _{84}Po, _{85}At',
      ctx: 'Le réchauffeur du rover de la base Kepler utilise du polonium 210, comme les rovers lunaires Lunokhod : sa désintégration α maintient l\'électronique au chaud pendant la nuit martienne.' }
  ],
  make(p) {
    const N = (a) => '\\nuc{' + a[0] + '}{' + a[1] + '}{' + a[2] + '}', kid = p.kid[p.ki];
    const Ej = p.E * 1e6 * 1.60e-19, A = p.P / Ej;
    const sym = p.par[2], ZZ = p.par[1];
    const parts = [['\\nuc{4}{2}{He}', 'noyau d\'hélium'], ['\\nuc{0}{−1}{e}', 'électron'], ['\\nuc{0}{+1}{e}', 'positon']];
    const slots = { kind: 'slots', ask: T`Complétez l'équation de la désintégration α du ${p.el}.`, eq: T`${N(p.par)} →`,
      slots: [{ label: 'Noyau fils', opts: p.kid.map((a) => T`${N(a)}`), ok: p.ki }, { label: 'Particule émise', opts: parts.map((a) => T`${a[0]} (${a[1]})`), ok: 0 }],
      okmsg: T`${N(p.par)} → ${N(kid)} + \nuc{4}{2}{He}.` };
    const isoQ = { kind: 'qcm', ask: T`Le ${p.el} (\nuc{${p.par[0]}}{${ZZ}}{${sym}}) et le noyau \nuc{${p.iso}}{${ZZ}}{${sym}} sont isotopes. Pourquoi ?`,
      opts: OPT(['Ils ont le même nombre de protons mais pas le même nombre de neutrons.', 'Ils ont le même nombre de nucléons mais pas le même nombre de protons.', 'Ils ont le même nombre de neutrons mais pas le même nombre de protons.', 'Ils ont la même masse.'], 0),
      why: T`Deux isotopes sont des noyaux d'un même élément : même numéro atomique *Z* (nombre de protons), mais nombres de masse *A* différents, donc nombres de neutrons *N* = *A* − *Z* différents.`,
      okmsg: T`Même numéro atomique *Z* = ${ZZ} (même élément), mais ${p.par[0] - ZZ} et ${p.iso - ZZ} neutrons.` };
    const actQ = { kind: 'num', ask: T`Chaque désintégration libère une énergie *E* = ${fx(p.E, 2)} MeV, entièrement convertie en chaleur. Le générateur fournit une puissance thermique *P* = ${fx(p.P)} W. Calculez l'activité *A* de la source radioactive, en becquerels.`,
      unit: 'Bq', ans: A, tol: 0.02,
      errs: [{ v: p.P / (p.E * 1.60e-19), m: T`L'énergie est en mégaélectronvolts : 1 MeV = 10^{6} eV.` }, { v: p.P / (p.E * 1e6), m: T`Convertissez l'énergie en joules : 1 eV = 1,60 × 10^{−19} J.` }, { v: p.P * Ej, m: T`L'activité est un nombre de désintégrations par seconde : *A* = \frac{*P*}{*E*}, pas *P* × *E*.` }],
      okmsg: T`*A* = \frac{*P*}{*E*} = ${Q(A, 3, 'Bq')} : plus d'un million de milliards de désintégrations par seconde.` };
    const prog = PY(['import numpy as np', 't12 = ' + pyn(p.t12) + '   # demi-vie (' + p.tu + ')', 'P0 = ' + pyn(p.P) + '   # puissance aujourd\'hui (W)', 'lam = np.log(2) / t12', 't = ' + pyn(p.dur) + '   # durée de la mission (' + p.tu + ')', '???', 'print(P)']);
    const pyq = { kind: 'qcm', ask: T`Le contrôleur prévoit la puissance du générateur en fin de mission avec le programme ci-dessous. La puissance est proportionnelle à l'activité, qui suit la loi de décroissance radioactive. Quelle instruction faut-il écrire à la ligne 6 ?` + prog,
      opts: PYOPT(['P = P0 * np.exp(-lam * t)', 'P = P0 * np.exp(lam * t)', 'P = P0 - lam * t', 'P = P0 * np.exp(-t / lam)'], 0,
        [null, 'Avec ce signe, la puissance augmenterait au cours du temps : la loi de décroissance s\'écrit avec l\'exponentielle de −λ*t*.', 'La décroissance n\'est pas linéaire : à chaque demi-vie, la puissance est divisée par 2, ce qui correspond à une exponentielle.', 'λ est l\'inverse d\'une durée : l\'exposant s\'écrit −λ*t*, et non −\\frac{*t*}{λ}.']),
      why: T`L'activité suit la loi de décroissance *A*(*t*) = *A*_{0} e^{−λ*t*}, avec λ = \frac{ln 2}{*t*_{1/2}}. Comme *P* = *A* × *E*, la puissance suit la même loi : *P*(*t*) = *P*_{0} e^{−λ*t*}.`,
      okmsg: T`*P*(*t*) = *P*_{0} e^{−λ*t*} : la puissance décroît comme l'activité.` };
    return {
      story: T`${p.ctx} Pendant la tempête, son contrôleur s'est réinitialisé. Pour redémarrer, il exige qu'on lui confirme l'identité de la source et son activité.`,
      data: [T`Extrait de la classification : ${p.tab}.`, T`1 eV = 1,60 × 10^{−19} J. Un becquerel (Bq) correspond à une désintégration par seconde.`],
      steps: [isoQ, slots, actQ, pyq],
      guide: [
        { q: 0, kind: 'num', help: T`Le noyau \nuc{*A*}{*Z*}{X} contient *A* nucléons : *Z* protons et *A* − *Z* neutrons.`, ask: T`Combien de neutrons contient le noyau \nuc{${p.iso}}{${ZZ}}{${sym}} ?`, unit: '', ans: p.iso - ZZ, tolAbs: 0.4 },
        { q: 1, kind: 'qcm', help: T`Une particule α est éjectée par le noyau père.`, ask: T`Qu'est-ce qu'une particule α ?`, opts: OPT(['Un noyau d\'hélium \\nuc{4}{2}{He}', 'Un électron \\nuc{0}{−1}{e}', 'Un neutron \\nuc{1}{0}{n}', 'Un photon'], 0) },
        { q: 1, kind: 'num', help: T`Le nombre de masse *A* se conserve : ${p.par[0]} = *A*_{fils} + 4.`, ask: T`Quel est le nombre de masse *A* du noyau fils ?`, unit: '', ans: kid[0], tolAbs: 0.4 },
        { q: 1, kind: 'num', help: T`Le nombre de charge *Z* se conserve : ${ZZ} = *Z*_{fils} + 2.`, ask: T`Quel est le numéro atomique *Z* du noyau fils ?`, unit: '', ans: kid[1], tolAbs: 0.4 },
        { q: 1, kind: 'qcm', help: T`Le symbole se lit dans la classification à partir de *Z*.`, ask: T`Quel est donc le noyau fils ?`, opts: p.kid.map((a, i) => ({ t: T`${N(a)}`, ok: i === p.ki })) },
        { q: 2, kind: 'num', help: T`*E* = ${fx(p.E, 2)} MeV = ${fx(p.E, 2)} × 10^{6} eV, et 1 eV = 1,60 × 10^{−19} J.`, ask: T`Convertissez l'énergie d'une désintégration en joules.`, unit: 'J', ans: Ej, tol: 0.02 },
        { q: 2, kind: 'num', help: T`Chaque seconde, la source fournit *P* joules. Chaque désintégration en apporte *E*. Le nombre de désintégrations par seconde vaut donc \frac{*P*}{*E*}.`, ask: T`Calculez l'activité *A* = \frac{*P*}{*E*}.`, unit: 'Bq', ans: A, tol: 0.02 },
        Object.assign({ q: 3, help: T`Le nombre de noyaux, donc l'activité et la puissance *P* = *A* × *E*, est divisé par 2 à chaque demi-vie : c'est une exponentielle décroissante, de constante λ = \frac{ln 2}{*t*_{1/2}}.` }, pyq)
      ],
      hints: [T`Isotopes : même élément, donc même *Z*. Dans une désintégration, *A* et *Z* se conservent. Activité : nombre de désintégrations par seconde.`,
        T`Pour l'activité : convertissez *E* en joules (×10^{6} puis ×1,60 × 10^{−19}), puis *A* = \frac{*P*}{*E*}.`],
      sol: T`Les deux noyaux ont *Z* = ${ZZ} : ce sont des isotopes, qui ne diffèrent que par leur nombre de neutrons. Équation : ${N(p.par)} → ${N(kid)} + \nuc{4}{2}{He}, avec conservation de *A* (${p.par[0]} = ${kid[0]} + 4) et de *Z* (${ZZ} = ${kid[1]} + 2). Énergie d'une désintégration : *E* = ${fx(p.E, 2)} × 10^{6} × 1,60 × 10^{−19} = ${Q(Ej, 3, 'J')}. Activité : *A* = \frac{*P*}{*E*} = \frac{${fx(p.P)}}{${sci(Ej, 3)}} = ${Q(A, 3, 'Bq')}.`,
      keep: T`Désintégration α : émission d'un noyau \nuc{4}{2}{He} ; *A* et *Z* se conservent. L'activité *A* (en Bq) est le nombre de désintégrations par seconde. Si chaque désintégration libère *E*, la puissance vaut *P* = *A* × *E*.` };
  } });

PZ.push({ id: '1B', mod: 0, dev: 'Générateur à radioisotope', title: 'Puissance du générateur', th: 'M', notion: 'Décroissance radioactive',
  src: 'Adapté du bac 2025 Métropole, jour 1, exercice 2 « Datation d\'une roche » (Q4 et Q7 à Q9 : demi-vie, loi de décroissance, expression puis calcul d\'une durée limite).',
  tip: 'Entraînez-vous à isoler *t* dans une loi exponentielle avec un logarithme népérien.',
  vars: [{ P0: 2000, Pm: 1500, age: 12 }, { P0: 2400, Pm: 1600, age: 20 }, { P0: 1800, Pm: 1500, age: 9 }],
  make(p) {
    const th = 87.7, lam = Math.LN2 / th, tf = Math.log(p.P0 / p.Pm) / lam, left = tf - p.age, r = p.Pm / p.P0;
    return {
      story: T`À sa fabrication, le générateur de la base fournissait une puissance thermique *P*_{0} = ${fx(p.P0)} W. Cette puissance est proportionnelle au nombre de noyaux de plutonium 238 restants : elle diminue au fil des années. En dessous de *P*_{min} = ${fx(p.Pm)} W, la base ne peut plus être chauffée pendant la nuit martienne. Le générateur a aujourd'hui ${p.age} ans. Le Galilée veut savoir combien de temps la base pourra encore compter sur lui.`,
      data: [T`Demi-vie du plutonium 238 : *t*_{1/2} = 87,7 ans.`, T`Loi de décroissance : *N*(*t*) = *N*_{0} × e^{−λ*t*}, donc *P*(*t*) = *P*_{0} × e^{−λ*t*}.`],
      steps: [
        { kind: 'num', ask: T`Calculez la constante radioactive λ du plutonium 238, en an^{−1}.`, unit: 'an^{−1}', ans: lam, tol: 0.015,
          errs: [{ v: 1 / th, m: T`Il manque ln 2 : λ = \frac{ln 2}{*t*_{1/2}}.` }, { v: th / Math.LN2, m: T`Vous avez inversé la relation : λ = \frac{ln 2}{*t*_{1/2}}.` }, { v: lam / 365.25 / 86400, m: T`La réponse est attendue en an^{−1}, pas en s^{−1}.` }],
          okmsg: T`λ = \frac{ln 2}{87,7} = ${Q(lam, 3, 'an^{−1}')}.` },
        { kind: 'qcm', ask: T`On note *t*_{f} la date à laquelle la puissance atteint *P*_{min}. Quelle expression est correcte ?`,
          opts: OPT(['*t*_{f} = \\frac{1}{λ} × ln(\\frac{*P*_{0}}{*P*_{min}})', '*t*_{f} = \\frac{1}{λ} × ln(\\frac{*P*_{min}}{*P*_{0}})', '*t*_{f} = λ × ln(\\frac{*P*_{0}}{*P*_{min}})', '*t*_{f} = \\frac{1}{λ} × \\frac{*P*_{0}}{*P*_{min}}'], 0),
          why: T`De *P*_{min} = *P*_{0} e^{−λ*t*_{f}}, on tire −λ*t*_{f} = ln(\frac{*P*_{min}}{*P*_{0}}), donc *t*_{f} = \frac{1}{λ} ln(\frac{*P*_{0}}{*P*_{min}}). Une durée doit être positive.`,
          okmsg: T`On isole l'exponentielle puis on prend le logarithme népérien.` },
        { kind: 'num', ask: T`Combien d'années le générateur pourra-t-il encore chauffer la base, à partir d'aujourd'hui ?`, unit: 'ans', ans: left, tol: 0.03,
          errs: [{ v: tf, tol: 0.02, m: T`${n(tf, 3)} ans, c'est la durée depuis la fabrication. Le générateur a déjà ${p.age} ans.` }, { v: (p.P0 - p.Pm) / p.P0 * th * 2 - p.age, m: T`La décroissance n'est pas linéaire : utilisez la loi exponentielle.` }],
          okmsg: T`*t*_{f} = ${Q(tf, 3, 'ans')} après la fabrication, soit encore ${Q(left, 3, 'ans')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`C'est la définition du cours.`, ask: T`Que représente la demi-vie *t*_{1/2} ?`, opts: OPT(['La durée au bout de laquelle la moitié des noyaux initialement présents se sont désintégrés', 'La moitié de la durée de vie d\'un noyau', 'La durée au bout de laquelle tous les noyaux se sont désintégrés', 'La durée d\'une désintégration'], 0) },
        { q: 0, kind: 'num', help: T`λ = \frac{ln 2}{*t*_{1/2}}, avec *t*_{1/2} en années.`, ask: T`Calculez λ, en an^{−1}.`, unit: 'an^{−1}', ans: lam, tol: 0.015 },
        { q: 1, kind: 'num', help: T`À la date *t*_{f}, \frac{*P*}{*P*_{0}} = \frac{${fx(p.Pm)}}{${fx(p.P0)}}, et ce rapport vaut aussi e^{−λ*t*_{f}}.`, ask: T`Calculez le rapport \frac{*P*_{min}}{*P*_{0}}.`, unit: '', ans: r, tol: 0.01 },
        { q: 1, kind: 'num', help: T`On prend le logarithme népérien des deux côtés : ln(\frac{*P*_{min}}{*P*_{0}}) = −λ*t*_{f}. Le résultat est négatif.`, ask: T`Calculez ln(\frac{*P*_{min}}{*P*_{0}}).`, unit: '', ans: Math.log(r), tol: 0.015 },
        { q: 2, kind: 'num', help: T`*t*_{f} = \frac{−ln(*P*_{min}/*P*_{0})}{λ}.`, ask: T`Calculez *t*_{f}, la durée depuis la fabrication.`, unit: 'ans', ans: tf, tol: 0.02 },
        { q: 2, kind: 'num', help: T`Le générateur a déjà ${p.age} ans.`, ask: T`Combien d'années reste-t-il à partir d'aujourd'hui ?`, unit: 'ans', ans: left, tol: 0.03 }
      ],
      hints: [T`Loi de décroissance : *P*(*t*) = *P*_{0} e^{−λ*t*}, avec λ = \frac{ln 2}{*t*_{1/2}}. Pour isoler *t*, on utilise ln(e^{*x*}) = *x*.`, T`*t*_{f} = \frac{1}{λ} ln(\frac{*P*_{0}}{*P*_{min}}) est compté depuis la fabrication : retranchez l'âge actuel du générateur.`],
      sol: T`λ = \frac{ln 2}{*t*_{1/2}} = \frac{ln 2}{87,7} = ${Q(lam, 3, 'an^{−1}')}. À la date *t*_{f} : *P*_{min} = *P*_{0} e^{−λ*t*_{f}}, d'où *t*_{f} = \frac{1}{λ} ln(\frac{*P*_{0}}{*P*_{min}}) = \frac{1}{${sci(lam, 3)}} × ln(\frac{${fx(p.P0)}}{${fx(p.Pm)}}) = ${Q(tf, 3, 'ans')}. Le générateur ayant ${p.age} ans, il reste ${n(tf, 3)} − ${p.age} = ${Q(left, 3, 'ans')}.`,
      keep: T`*N*(*t*) = *N*_{0} e^{−λ*t*} et *t*_{1/2} = \frac{ln 2}{λ}. Pour trouver la date où une grandeur atteint une valeur donnée : isoler l'exponentielle, puis prendre le logarithme népérien.` };
  } });

PZ.push({ id: '1C', mod: 0, dev: 'Pile de secours', title: 'Autonomie de la pile de secours', th: 'M', notion: 'Pile : réactif limitant et capacité',
  src: 'Adapté du bac 2022 Liban, jour 2, exercice C « Défibrillateur cardiaque implantable » (pile au lithium : électrodes, réactif limitant, capacité) et du bac 2024 Métropole, jour 2, exercice 3 « Batterie lithium-soufre » (capacité et durée de fonctionnement).',
  tip: 'Refaites un calcul de capacité de pile complet : quantités de matière, réactif limitant, charge, durée.',
  vars: [{ mLi: 0.50, mMn: 5.0, I: 20 }, { mLi: 0.30, mMn: 6.0, I: 25 }, { mLi: 0.70, mMn: 7.5, I: 40 }],
  make(p) {
    const MLi = 6.9, MMn = 86.9, F = 96500, nLi = p.mLi / MLi, nMn = p.mMn / MMn, li = nLi < nMn, nl = Math.min(nLi, nMn), Qc = nl * F, dt = Qc / (p.I * 1e-3), h = dt / 3600;
    const limOpts = OPT(['Le lithium Li', 'Le dioxyde de manganèse MnO_{2}'], li ? 0 : 1);
    return {
      story: T`Pendant la coupure, les pupitres de la base sont alimentés par une pile au lithium, comme celles des défibrillateurs implantables. Elle contient *m*(Li) = ${n(p.mLi, 2)} g de lithium et *m*(MnO_{2}) = ${n(p.mMn, 2)} g de dioxyde de manganèse. Les pupitres consomment un courant d'intensité constante *I* = ${p.I} mA. Il faut savoir s'ils tiendront jusqu'au retour du Galilée.`,
      data: [T`Électrode de lithium : Li(s) → Li^{+} + e^{−}.`, T`Électrode de dioxyde de manganèse : MnO_{2}(s) + Li^{+} + e^{−} → LiMnO_{2}(s).`, T`*M*(Li) = 6,9 g·mol^{−1} ; *M*(MnO_{2}) = 86,9 g·mol^{−1} ; *F* = 96 500 C·mol^{−1}.`],
      steps: [
        { kind: 'qcm', ask: T`Quelle électrode constitue le pôle négatif de la pile ?`, opts: OPT(['L\'électrode de lithium, siège d\'une oxydation', 'L\'électrode de lithium, siège d\'une réduction', 'L\'électrode de MnO_{2}, siège d\'une oxydation', 'L\'électrode de MnO_{2}, siège d\'une réduction'], 0),
          why: T`Le lithium perd un électron : c'est une oxydation. Les électrons partent de cette électrode vers le circuit extérieur : c'est le pôle négatif.`, okmsg: T`Le lithium cède des électrons : oxydation, pôle négatif.` },
        { kind: 'qcm', ask: T`Quel est le réactif limitant ?`, opts: limOpts,
          why: T`*n*(Li) = \frac{${n(p.mLi, 2)}}{6,9} = ${Q(nLi, 3, 'mol')} et *n*(MnO_{2}) = \frac{${n(p.mMn, 2)}}{86,9} = ${Q(nMn, 3, 'mol')}. Les deux réagissent mole à mole : le plus petit est limitant.`,
          okmsg: T`*n*(Li) = ${Q(nLi, 3, 'mol')}, *n*(MnO_{2}) = ${Q(nMn, 3, 'mol')} : ${li ? 'le lithium' : 'MnO_{2}'} est limitant.` },
        { kind: 'num', ask: T`Calculez la durée de fonctionnement Δ*t* de la pile, en heures.`, unit: 'h', ans: h, tol: 0.02,
          errs: [{ v: Math.max(nLi, nMn) * F / (p.I * 1e-3) / 3600, m: T`La pile s'arrête quand le réactif limitant est épuisé : utilisez la plus petite quantité de matière.` }, { v: dt, m: T`Votre valeur est en secondes : divisez par 3 600.` }, { v: Qc / p.I / 3600, m: T`Convertissez l'intensité en ampères : ${p.I} mA = ${fx(p.I / 1000, 3)} A.` }],
          okmsg: T`*Q* = ${Q(Qc, 3, 'C')}, d'où Δ*t* = ${Q(h, 3, 'h')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Une oxydation est une perte d'électrons. Le pôle négatif est l'électrode d'où partent les électrons.`, ask: T`Dans Li(s) → Li^{+} + e^{−}, que subit le lithium ?`, opts: OPT(['Une oxydation : il cède un électron', 'Une réduction : il gagne un électron'], 0) },
        { q: 1, kind: 'num', help: T`*n* = \frac{*m*}{*M*}.`, ask: T`Calculez la quantité de matière de lithium *n*(Li).`, unit: 'mol', ans: nLi, tol: 0.02 },
        { q: 1, kind: 'num', help: T`Même méthode avec *M*(MnO_{2}) = 86,9 g·mol^{−1}.`, ask: T`Calculez *n*(MnO_{2}).`, unit: 'mol', ans: nMn, tol: 0.02 },
        { q: 1, kind: 'qcm', help: T`Une mole de Li réagit avec une mole de MnO_{2}. Le réactif limitant est celui dont la quantité est la plus petite.`, ask: T`Quel est le réactif limitant ?`, opts: limOpts },
        { q: 2, kind: 'num', help: T`Chaque mole de réactif limitant échange une mole d'électrons : *Q* = *n*(e^{−}) × *F*.`, ask: T`Calculez la capacité *Q* de la pile, en coulombs.`, unit: 'C', ans: Qc, tol: 0.02 },
        { q: 2, kind: 'num', help: T`*Q* = *I* × Δ*t*, avec *I* en ampères (${p.I} mA = ${fx(p.I / 1000, 3)} A) : Δ*t* sort en secondes, puis 1 h = 3 600 s.`, ask: T`Calculez la durée de fonctionnement, en heures.`, unit: 'h', ans: h, tol: 0.02 }
      ],
      hints: [T`Pile : l'oxydation a lieu au pôle négatif. La pile s'arrête quand le réactif limitant est épuisé. Capacité : *Q* = *n*(e^{−}) × *F* = *I* × Δ*t*.`, T`Comparez *n*(Li) et *n*(MnO_{2}) (même coefficient 1), puis *Q* = *n*_{lim} × *F*, puis Δ*t* = \frac{*Q*}{*I*}, avec *I* en ampères.`],
      sol: T`Au pôle négatif, le lithium est oxydé : Li → Li^{+} + e^{−}. *n*(Li) = \frac{${n(p.mLi, 2)}}{6,9} = ${Q(nLi, 3, 'mol')} et *n*(MnO_{2}) = \frac{${n(p.mMn, 2)}}{86,9} = ${Q(nMn, 3, 'mol')} : ${li ? 'le lithium' : 'MnO_{2}'} est limitant. Une mole d'électrons par mole de réactif limitant : *Q* = ${n(nl, 3)} × 96 500 = ${Q(Qc, 3, 'C')}. Δ*t* = \frac{*Q*}{*I*} = \frac{${n(Qc, 3)}}{${fx(p.I / 1000, 3)}} = ${Q(dt, 3, 's')}, soit ${Q(h, 3, 'h')}.`,
      keep: T`Dans une pile, l'électrode négative est le siège de l'oxydation. Capacité : *Q* = *n*(e^{−}) × *F* = *I* × Δ*t*, calculée à partir du réactif limitant. 1 mA·h = 3,6 C.` };
  } });

PZ.push({ id: '1D', mod: 0, dev: 'Supercondensateurs', title: 'Capacité du banc', th: 'O', notion: 'Circuit RC',
  src: 'Adapté du bac 2025 Asie, jour 2, exercice 3 « Paiement sans contact » (Q2, Q5, Q6 : équation différentielle, lecture de τ à 63 %, comparaison à un cahier des charges) et du bac 2022 Nouvelle-Calédonie, jour 2, exercice C « Anatomie d\'un condensateur ».',
  tip: 'Entraînez-vous à établir l\'équation différentielle d\'un circuit RC et à lire τ sur une courbe.',
  vars: [{ R: 2.0, C: 50, E: 48, lim: 10 }, { R: 4.0, C: 30, E: 48, lim: 8 }, { R: 5.0, C: 16, E: 24, lim: 5 }],
  make(p) {
    const tau = p.R * p.C, big = p.E > 30, ok = 5 * tau <= p.lim * 60;
    const fig = { kind: 'graph', x: { min: 0, max: 600, major: 100, minor: 20, label: T`*t* (s)` },
      y: big ? { min: 0, max: 52, major: 8, minor: 2, label: T`*u*_{C} (V)` } : { min: 0, max: 26, major: 4, minor: 1, label: T`*u*_{C} (V)` },
      fn: (t) => p.E * (1 - Math.exp(-t / tau)), asym: p.E, cap: 'Charge du banc de supercondensateurs.' };
    const cmp = OPT(['Oui, le banc est chargé à temps', 'Non, la charge est trop lente'], ok ? 0 : 1);
    return {
      story: T`Les vérins qui maintiennent la navette sur son aire sont alimentés par un banc de supercondensateurs. On le charge à travers une résistance *R* = ${Q(p.R, 2, 'Ω')} avec une source de tension constante *E* = ${p.E} V, et on enregistre la tension *u*_{C}. Le cahier des charges impose une charge pratiquement complète (on admet qu'elle l'est au bout de 5τ) en moins de ${p.lim} minutes.`,
      data: [T`Le condensateur est initialement déchargé. Loi des mailles : *E* = *u*_{R} + *u*_{C}, avec *u*_{R} = *R* × *i* et *i* = *C* × \frac{d*u*_{C}}{d*t*}.`],
      fig,
      steps: [
        { kind: 'qcm', ask: T`Quelle équation différentielle vérifie la tension *u*_{C} ?`, opts: OPT(['\\frac{d*u*_{C}}{d*t*} + \\frac{*u*_{C}}{*RC*} = \\frac{*E*}{*RC*}', '\\frac{d*u*_{C}}{d*t*} − \\frac{*u*_{C}}{*RC*} = \\frac{*E*}{*RC*}', '\\frac{d*u*_{C}}{d*t*} + *RC* × *u*_{C} = *E*', '*RC* × \\frac{d*u*_{C}}{d*t*} = *u*_{C} + *E*'], 0),
          why: T`*E* = *RC* \frac{d*u*_{C}}{d*t*} + *u*_{C}, puis on divise par *RC*.`, okmsg: T`On pose τ = *RC* : \frac{d*u*_{C}}{d*t*} + \frac{*u*_{C}}{τ} = \frac{*E*}{τ}.` },
        { kind: 'num', ask: T`Déterminez graphiquement la constante de temps τ, puis calculez la capacité *C* du banc.`, unit: 'F', ans: p.C, tol: 0.08,
          errs: [{ range: [tau * 0.9, tau * 1.1], m: T`Ceci est τ, en secondes. Il reste à calculer *C* = \frac{τ}{*R*}.` }, { v: tau * Math.LN2 / p.R, tol: 0.08, m: T`Vous avez lu le temps où *u*_{C} vaut 50 % de *E*. La constante de temps se lit à 63 % de *E*.` }, { v: tau * p.R, tol: 0.1, m: T`τ = *R* × *C*, donc *C* = \frac{τ}{*R*}.` }],
          okmsg: T`τ ≈ ${Q(tau, 2, 's')}, donc *C* = \frac{τ}{*R*} = ${Q(p.C, 2, 'F')}.` },
        { kind: 'qcm', ask: T`Le cahier des charges est-il respecté ?`, opts: cmp,
          why: T`5τ = ${Q(5 * tau, 3, 's')}, soit ${Q(5 * tau / 60, 2, 'min')}, à comparer à ${p.lim} min.`, okmsg: T`5τ = ${Q(5 * tau / 60, 2, 'min')} ${ok ? '&lt;' : '&gt;'} ${p.lim} min.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Dans la loi des mailles *E* = *u*_{R} + *u*_{C}, remplacez *u*_{R} par *R* × *i*, puis *i* par *C* × \frac{d*u*_{C}}{d*t*}.`, ask: T`Quelle relation obtient-on ?`, opts: OPT(['*E* = *RC* × \\frac{d*u*_{C}}{d*t*} + *u*_{C}', '*E* = *R* × \\frac{d*u*_{C}}{d*t*} + *u*_{C}', '*E* = \\frac{*R*}{*C*} × \\frac{d*u*_{C}}{d*t*} + *u*_{C}', '*E* = *RC* × \\frac{d*u*_{C}}{d*t*} − *u*_{C}'], 0) },
        { q: 1, kind: 'qcm', help: T`Pendant la charge, *u*_{C}(τ) = 0,63 × *E*.`, ask: T`À l'instant *t* = τ, que vaut *u*_{C} ?`, opts: OPT(['63 % de *E*', '50 % de *E*', '37 % de *E*', '99 % de *E*'], 0) },
        { q: 1, kind: 'num', help: T`0,63 × ${p.E}.`, ask: T`Calculez la tension atteinte à *t* = τ.`, unit: 'V', ans: 0.63 * p.E, tol: 0.02 },
        { q: 1, kind: 'num', help: T`Sur le graphique, cherchez l'abscisse du point d'ordonnée ${n(0.63 * p.E, 3)} V.`, ask: T`Lisez la constante de temps τ.`, unit: 's', ans: tau, tol: 0.08 },
        { q: 1, kind: 'num', help: T`τ = *R* × *C*, donc *C* = \frac{τ}{*R*}.`, ask: T`Calculez la capacité *C*.`, unit: 'F', ans: p.C, tol: 0.08 },
        { q: 2, kind: 'num', help: T`Multipliez τ par 5 puis convertissez en minutes (÷ 60).`, ask: T`Calculez la durée de charge 5τ, en minutes.`, unit: 'min', ans: 5 * tau / 60, tol: 0.08 },
        { q: 2, kind: 'qcm', help: T`Comparez avec ${p.lim} min.`, ask: T`Le cahier des charges est-il respecté ?`, opts: cmp }
      ],
      hints: [T`Loi des mailles avec *u*_{R} = *Ri* et *i* = *C* \frac{d*u*_{C}}{d*t*}. Graphiquement, τ correspond à *u*_{C} = 0,63 × *E*.`, T`*C* = \frac{τ}{*R*}. La charge est considérée comme terminée au bout de 5τ.`],
      sol: T`Loi des mailles : *E* = *RC* \frac{d*u*_{C}}{d*t*} + *u*_{C}, soit \frac{d*u*_{C}}{d*t*} + \frac{*u*_{C}}{*RC*} = \frac{*E*}{*RC*}. Sur le graphique, *u*_{C} = 0,63 × ${p.E} = ${Q(0.63 * p.E, 3, 'V')} pour τ ≈ ${Q(tau, 2, 's')}. *C* = \frac{τ}{*R*} = \frac{${n(tau, 2)}}{${n(p.R, 2)}} = ${Q(p.C, 2, 'F')}. Durée de charge : 5τ = ${Q(5 * tau, 3, 's')} = ${Q(5 * tau / 60, 2, 'min')}, ${ok ? 'inférieure' : 'supérieure'} à ${p.lim} min : le cahier des charges ${ok ? 'est respecté' : 'n\'est pas respecté, il faudrait une résistance de charge plus faible'}.`,
      keep: T`Circuit *RC* : \frac{d*u*_{C}}{d*t*} + \frac{*u*_{C}}{τ} = \frac{*E*}{τ} avec τ = *RC*. Solution : *u*_{C} = *E*(1 − e^{−*t*/τ}). À τ, 63 % de la charge ; au bout de 5τ, la charge est pratiquement terminée.` };
  } });

PZ.push({ id: '1E', mod: 0, dev: 'Capteur de jour', title: 'Le capteur qui croit qu\'il fait nuit', th: 'O', notion: 'Effet photoélectrique',
  src: 'Adapté du bac 2026 Amérique du Nord, jour 1, exercice 2 « L\'effet photoélectrique et ses applications » (Q2 à Q6 : seuil, condition d\'émission, vitesse des électrons émis).',
  tip: 'Refaites un bilan d\'énergie photoélectrique complet : énergie du photon, travail d\'extraction, énergie cinétique, vitesse.',
  vars: [{ met: 'césium', W: 2.14 }, { met: 'potassium', W: 2.29 }, { met: 'sodium', W: 2.36 }],
  make(p) {
    const h = 6.63e-34, c = 3.00e8, e = 1.60e-19, me = 9.11e-31, WJ = p.W * e, ls = h * c / WJ * 1e9;
    const Eph = h * c / 450e-9, Ec = Eph - WJ, v = Math.sqrt(2 * Ec / me);
    const cond = OPT(['Non : chaque photon a une énergie inférieure au travail d\'extraction', 'Oui, si l\'éclairement est assez intense', 'Oui, car λ est supérieure à λ_{s}', 'Non, car λ est inférieure à λ_{s}'], 0);
    return {
      story: T`Le champ de panneaux solaires de la base s'est mis en veille : son capteur de jour, une cellule photoémissive à cathode de ${p.met}, ne détecte plus rien. Pourtant il fait jour. La poussière en suspension absorbe le bleu et le vert et ne laisse passer que les radiations de longueur d'onde supérieure à 600 nm.`,
      data: [T`Travail d'extraction du ${p.met} : *W* = ${Q(p.W, 3, 'eV')}.`, T`*h* = 6,63 × 10^{−34} J·s ; *c* = 3,00 × 10^{8} m·s^{−1} ; 1 eV = 1,60 × 10^{−19} J ; *m*_{e} = 9,11 × 10^{−31} kg.`],
      steps: [
        { kind: 'num', ask: T`Calculez la longueur d'onde seuil λ_{s} de la cathode, en nanomètres.`, unit: 'nm', ans: ls, tol: 0.01,
          errs: [{ v: h * c / p.W * 1e9, m: T`Convertissez d'abord *W* en joules.` }, { v: WJ / h, m: T`Ceci est la fréquence seuil, en hertz. λ_{s} = \frac{*c*}{ν_{s}}.` }, { v: ls * 1e-9, m: T`Votre valeur est en mètres : convertissez en nanomètres.` }],
          okmsg: T`λ_{s} = \frac{*hc*}{*W*} = ${Q(ls, 3, 'nm')}.` },
        { kind: 'qcm', ask: T`Sous le ciel poussiéreux (λ &gt; 600 nm), des électrons sont-ils émis ?`, opts: cond,
          why: T`λ &gt; 600 nm &gt; λ_{s} : l'énergie d'un photon, \frac{*hc*}{λ}, est inférieure à *W*. Augmenter l'éclairement augmente le nombre de photons, pas l'énergie de chacun.`,
          okmsg: T`Aucun photon n'a assez d'énergie : le capteur croit qu'il fait nuit.` },
        { kind: 'num', ask: T`Quand la poussière retombe, le capteur reçoit à nouveau de la lumière bleue, de longueur d'onde 450 nm. Calculez la vitesse maximale des électrons émis.`, unit: 'km·s^{−1}', ans: v / 1e3, tol: 0.02,
          errs: [{ v: v, m: T`Votre valeur est en m·s^{−1} : convertissez en km·s^{−1}.` }, { v: Math.sqrt(2 * Eph / me) / 1e3, m: T`Une partie de l'énergie du photon sert à arracher l'électron : *E*_{c} = *E*_{photon} − *W*.` }, { v: Math.sqrt(Ec / me) / 1e3, m: T`*E*_{c} = ½ *m*_{e} *v*^{2} : il manque le facteur 2.` }],
          okmsg: T`*E*_{c} = ${Q(Ec, 3, 'J')}, d'où *v* = ${Q(v / 1e3, 3, 'km·s^{−1}')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Un électron n'est arraché que si un seul photon lui apporte assez d'énergie.`, ask: T`À quelle condition un photon arrache-t-il un électron ?`, opts: OPT(['Si son énergie est au moins égale au travail d\'extraction *W*', 'Si l\'éclairement est intense', 'Si sa longueur d\'onde est supérieure à 600 nm', 'Toujours'], 0) },
        { q: 0, kind: 'num', help: T`*W* = ${n(p.W, 3)} × 1,60 × 10^{−19}.`, ask: T`Convertissez *W* en joules.`, unit: 'J', ans: WJ, tol: 0.01 },
        { q: 0, kind: 'num', help: T`Au seuil, \frac{*hc*}{λ_{s}} = *W*, donc λ_{s} = \frac{*hc*}{*W*} (en mètres, puis ×10^{9}).`, ask: T`Calculez λ_{s}, en nanomètres.`, unit: 'nm', ans: ls, tol: 0.01 },
        { q: 1, kind: 'qcm', help: T`Plus la longueur d'onde est grande, plus l'énergie du photon est faible.`, ask: T`Sous la poussière (λ &gt; 600 nm), des électrons sont-ils émis ?`, opts: cond },
        { q: 2, kind: 'num', help: T`*E* = \frac{*hc*}{λ}, avec λ = 450 × 10^{−9} m.`, ask: T`Calculez l'énergie d'un photon de 450 nm.`, unit: 'J', ans: Eph, tol: 0.01 },
        { q: 2, kind: 'num', help: T`Bilan d'énergie : *E*_{photon} = *W* + *E*_{c}.`, ask: T`Calculez l'énergie cinétique maximale *E*_{c} de l'électron.`, unit: 'J', ans: Ec, tol: 0.03 },
        { q: 2, kind: 'num', help: T`*E*_{c} = ½ *m*_{e} *v*^{2}, donc *v* = \sqrt{\frac{2 *E*_{c}}{*m*_{e}}}. Le résultat est en m·s^{−1}.`, ask: T`Calculez la vitesse maximale *v*, en km·s^{−1}.`, unit: 'km·s^{−1}', ans: v / 1e3, tol: 0.02 }
      ],
      hints: [T`Un photon d'énergie \frac{*hc*}{λ} arrache un électron si cette énergie est au moins égale à *W*. Bilan : *E*_{photon} = *W* + *E*_{c}.`, T`λ_{s} = \frac{*hc*}{*W*} avec *W* en joules. Puis *v* = \sqrt{\frac{2 (*E*_{photon} − *W*)}{*m*_{e}}}.`],
      sol: T`*W* = ${n(p.W, 3)} × 1,60 × 10^{−19} = ${Q(WJ, 3, 'J')}, d'où λ_{s} = \frac{*hc*}{*W*} = ${Q(ls, 3, 'nm')}. Sous la poussière, λ &gt; 600 nm &gt; λ_{s} : chaque photon a une énergie inférieure à *W*, aucun électron n'est émis, quel que soit l'éclairement. À 450 nm : *E*_{photon} = \frac{*hc*}{λ} = ${Q(Eph, 3, 'J')}, *E*_{c} = *E*_{photon} − *W* = ${Q(Ec, 3, 'J')}, et *v* = \sqrt{\frac{2*E*_{c}}{*m*_{e}}} = ${Q(v, 3, 'm·s^{−1}')} = ${Q(v / 1e3, 3, 'km·s^{−1}')}.`,
      keep: T`Effet photoélectrique : un électron n'est arraché que si *E*_{photon} = \frac{*hc*}{λ} ≥ *W*, soit λ ≤ λ_{s}. Bilan d'énergie : *E*_{photon} = *W* + *E*_{c}. L'éclairement change le nombre d'électrons émis, pas leur vitesse.` };
  } });

/* ================= Module 2 : Transmissions Fresnel (version bac, avec mode guidé) ================= */

PZ.push({ id: '2A', mod: 1, dev: 'Récepteur radio', title: 'Verrouillage de la balise', icon: 'doppler', th: 'O', notion: 'Effet Doppler',
  src: 'Adapté du bac 2025 Centres étrangers 1, jour 1, exercice 2 « Radar pédagogique équipé d\'un panneau solaire » (Q3, Q7 et Q8 : description de l\'effet Doppler, détermination de la fréquence reçue, calcul d\'une vitesse).',
  tip: 'Retenez le sens du décalage (rapprochement : fréquence reçue plus grande), puis entraînez-vous à isoler la vitesse dans la relation fournie.',
  vars: [{ df: 3500, dir: 1 }, { df: 2620, dir: 1 }, { df: 3000, dir: -1 }],
  make(p) {
    const fE = 437.10e6, c = 3.00e8, near = p.dir > 0, fR = fE + p.dir * p.df, v = c * p.df / fE, vk = v / 1e3;
    const s = String(Math.round(fR)), fRtxt = s.slice(0, 3) + ',' + s.slice(3, 6) + NN + s.slice(6) + NN + 'MHz';
    const sens = OPT(['Il se rapproche de la base : *f*_{R} &gt; *f*_{E}', 'Il s\'éloigne de la base : *f*_{R} &lt; *f*_{E}'], near ? 0 : 1);
    const expr = OPT(['*v* = *c* × \\frac{|Δ*f*|}{*f*_{E}}', '*v* = *f*_{E} × \\frac{|Δ*f*|}{*c*}', '*v* = *c* × \\frac{*f*_{E}}{|Δ*f*|}', '*v* = \\frac{|Δ*f*|}{*c* × *f*_{E}}'], 0);
    const verdict = near ? 'Le Galilée se rapproche : le rendez-vous peut être calé sur ce passage.' : 'Le Galilée s\'éloigne : le rendez-vous est reporté à son prochain passage.';
    return {
      story: T`Le vaisseau Galilée, en orbite autour de Mars, émet une balise radio de fréquence *f*_{E} = 437,100${NN}000 MHz. Depuis la tempête, le récepteur de la base ne se verrouille plus sur elle. Il capte la balise à la fréquence *f*_{R} = ${fRtxt}. Pour se verrouiller et caler le rendez-vous, il exige le sens du mouvement du Galilée et sa vitesse le long de la ligne de visée.`,
      data: [T`Effet Doppler, avec *v* très petit devant *c* : *f*_{R} = *f*_{E} × (1 + \frac{*v*}{*c*}) si l'émetteur se rapproche du récepteur ; *f*_{R} = *f*_{E} × (1 − \frac{*v*}{*c*}) s'il s'en éloigne.`, T`*c* = 3,00 × 10^{8} m·s^{−1}.`],
      steps: [
        { kind: 'qcm', ask: T`Le Galilée se rapproche-t-il de la base ou s'en éloigne-t-il ?`, opts: sens,
          why: T`Quand l'émetteur se rapproche, les fronts d'onde arrivent plus serrés : la fréquence reçue est plus grande que la fréquence émise. Comparez *f*_{R} = ${fRtxt} à *f*_{E}.`,
          okmsg: T`*f*_{R} ${near ? '&gt;' : '&lt;'} *f*_{E} : le Galilée ${near ? 'se rapproche' : 's\'éloigne'}.` },
        { kind: 'num', ask: T`Calculez l'écart de fréquence |Δ*f*| = |*f*_{R} − *f*_{E}|, en hertz.`, unit: 'Hz', ans: p.df, tolAbs: 5,
          okmsg: T`|Δ*f*| = ${fx(p.df)} Hz, soit ${Q(p.df / 1e3, 3, 'kHz')}.` },
        { kind: 'qcm', ask: T`Quelle expression donne la vitesse *v* du Galilée ?`, opts: expr,
          why: T`D'après la relation donnée, |*f*_{R} − *f*_{E}| = *f*_{E} × \frac{*v*}{*c*}. On multiplie par *c* et on divise par *f*_{E}.`,
          okmsg: T`|Δ*f*| = *f*_{E} × \frac{*v*}{*c*}, donc *v* = *c* × \frac{|Δ*f*|}{*f*_{E}}.` },
        { kind: 'num', ask: T`Calculez la vitesse *v* du Galilée, en km·s^{−1}.`, unit: 'km·s^{−1}', ans: vk, tol: 0.02,
          errs: [{ v: fE * p.df / c / 1e3, m: T`Vérifiez votre expression : la vitesse est proportionnelle à *c*, pas à *f*_{E}.` }, { v: c * fE / p.df / 1e3, m: T`Vous avez inversé le rapport : *v* = *c* × \frac{|Δ*f*|}{*f*_{E}}, et le décalage est très petit devant *f*_{E}.` }],
          okmsg: T`*v* = ${Q(v, 3, 'm·s^{−1}')} = ${Q(vk, 3, 'km·s^{−1}')}. ${verdict}` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Un émetteur qui se rapproche « rattrape » les ondes qu'il vient d'émettre : elles arrivent plus serrées.`, ask: T`Quand un émetteur se rapproche du récepteur, comment est la fréquence reçue ?`, opts: OPT(['Plus grande que la fréquence émise', 'Plus petite que la fréquence émise', 'Égale à la fréquence émise'], 0) },
        { q: 0, kind: 'qcm', help: T`Comparez *f*_{R} = ${fRtxt} et *f*_{E} = 437,100${NN}000 MHz chiffre par chiffre.`, ask: T`Le Galilée se rapproche-t-il ou s'éloigne-t-il ?`, opts: sens },
        { q: 1, kind: 'num', help: T`Faites la soustraction en mégahertz, puis convertissez : 1 MHz = 10^{6} Hz.`, ask: T`Calculez l'écart |*f*_{R} − *f*_{E}|, en hertz.`, unit: 'Hz', ans: p.df, tolAbs: 5 },
        { q: 2, kind: 'qcm', help: T`L'énoncé donne |*f*_{R} − *f*_{E}| = *f*_{E} × \frac{*v*}{*c*}. Pour isoler *v*, il faut faire disparaître le facteur \frac{*f*_{E}}{*c*} du membre de droite.`, ask: T`Par quoi faut-il multiplier les deux membres de cette relation pour isoler *v* ?`, opts: OPT(['Par \\frac{*c*}{*f*_{E}}', 'Par \\frac{*f*_{E}}{*c*}', 'Par *c* × *f*_{E}', 'Par \\frac{1}{*c*}'], 0) },
        { q: 3, kind: 'num', help: T`La relation donne |Δ*f*| = *f*_{E} × \frac{*v*}{*c*}, donc *v* = *c* × \frac{|Δ*f*|}{*f*_{E}}, avec *f*_{E} = 437,10 × 10^{6} Hz.`, ask: T`Calculez la vitesse *v*, en m·s^{−1}.`, unit: 'm·s^{−1}', ans: v, tol: 0.02 },
        { q: 3, kind: 'num', help: T`1 km = 10^{3} m : divisez par 1 000.`, ask: T`Convertissez cette vitesse en km·s^{−1}.`, unit: 'km·s^{−1}', ans: vk, tol: 0.02 }
      ],
      hints: [T`Rapprochement : fréquence reçue plus grande que la fréquence émise ; éloignement : plus petite. Dans les deux cas, |*f*_{R} − *f*_{E}| = *f*_{E} × \frac{*v*}{*c*}.`,
        T`Écrivez les deux fréquences en hertz avant de les soustraire, puis *v* = *c* × \frac{|Δ*f*|}{*f*_{E}}, et terminez par la conversion en km·s^{−1}.`],
      sol: T`*f*_{R} = ${fRtxt} est ${near ? 'supérieure' : 'inférieure'} à *f*_{E} = 437,100${NN}000 MHz : le Galilée ${near ? 'se rapproche de' : 's\'éloigne de'} la base. Écart : |Δ*f*| = ${fx(p.df)} Hz. D'après la relation, |Δ*f*| = *f*_{E} × \frac{*v*}{*c*}, donc *v* = *c* × \frac{|Δ*f*|}{*f*_{E}} = 3,00 × 10^{8} × \frac{${fx(p.df)}}{437,10 × 10^{6}} = ${Q(v, 3, 'm·s^{−1}')} = ${Q(vk, 3, 'km·s^{−1}')}. ${verdict}`,
      keep: T`Effet Doppler : la fréquence reçue est plus grande que la fréquence émise quand l'émetteur et le récepteur se rapprochent, plus petite quand ils s'éloignent. Pour *v* ≪ *c*, le décalage |Δ*f*| = *f*_{E} × \frac{*v*}{*c*} est proportionnel à la vitesse relative.` };
  } });

PZ.push({ id: '2B', mod: 1, dev: 'Lidar', title: 'Une fibre dans le lidar', icon: 'diffraction', th: 'O', notion: 'Diffraction',
  src: 'Adapté du bac 2022 Métropole (septembre), jour 1, exercice C « Contrôle de la largeur d\'un fil de suture » (Q1 à Q3 et Q6 : influence du diamètre, relation géométrique, expression de la largeur de la tache, mesure d\'un diamètre).',
  tip: 'Refaites la construction géométrique qui relie θ, la largeur de la tache centrale et la distance à l\'écran, puis isolez le diamètre de l\'obstacle.',
  vars: [{ lam: 532, D: 1.50, L: 16.0 }, { lam: 650, D: 2.00, L: 40.0 }, { lam: 532, D: 2.00, L: 26.6 }],
  make(p) {
    const Lm = p.L * 1e-3, th = Lm / (2 * p.D), a = p.lam * 1e-9 / th, ans = a * 1e6;
    return {
      story: T`Une fibre arrachée à une combinaison s'est coincée dans l'optique du lidar qui surveille la tempête. Pour choisir la bonne pince, il faut connaître son diamètre *a* sans la toucher. On l'éclaire avec le laser du lidar, de longueur d'onde λ = ${p.lam} nm. Sur un écran placé à la distance *D* = ${Q(p.D, 3, 'm')} de la fibre, la tache centrale de diffraction a une largeur *L* = ${Q(p.L, 3, 'mm')}.`,
      data: [T`Une fibre de diamètre *a* diffracte comme une fente de largeur *a*. Angle caractéristique de diffraction (demi-angle de la tache centrale) : θ = \frac{λ}{*a*}, en radians.`, T`Pour les angles petits devant 1 rad : tan θ ≈ θ, en radians.`],
      fig: { kind: 'svg', html: FIG.diffraction },
      steps: [
        { kind: 'qcm', ask: T`Si la fibre était plus fine, comment serait la tache centrale de diffraction ?`, opts: OPT(['Plus large, car θ augmente quand *a* diminue', 'Moins large, car θ diminue quand *a* diminue', 'Identique, car θ ne dépend que de λ'], 0),
          why: T`θ = \frac{λ}{*a*} : l'angle est inversement proportionnel au diamètre. La diffraction est d'autant plus marquée que l'obstacle est fin.`,
          okmsg: T`θ = \frac{λ}{*a*} : plus l'obstacle est fin, plus la diffraction est marquée.` },
        { kind: 'qcm', ask: T`D'après le schéma, quelle relation lie θ, *L* et *D* ?`, opts: OPT(['θ = \\frac{*L*}{2*D*}', 'θ = \\frac{*L*}{*D*}', 'θ = \\frac{2*L*}{*D*}', 'θ = \\frac{*D*}{*L*}'], 0),
          why: T`θ est l'angle entre l'axe et la première extinction. Dans le triangle rectangle, le côté opposé est la demi-largeur \frac{*L*}{2} et le côté adjacent est *D* : tan θ = \frac{*L*}{2*D*} ≈ θ.`,
          okmsg: T`tan θ = \frac{*L*/2}{*D*} ≈ θ, d'où θ = \frac{*L*}{2*D*}.` },
        { kind: 'qcm', ask: T`Quelle est l'expression du diamètre *a* de la fibre ?`, opts: OPT(['*a* = \\frac{2λ*D*}{*L*}', '*a* = \\frac{λ*D*}{*L*}', '*a* = \\frac{*L*}{2λ*D*}', '*a* = \\frac{2λ*L*}{*D*}'], 0),
          why: T`On égale les deux expressions de θ : \frac{λ}{*a*} = \frac{*L*}{2*D*}, puis on isole *a*.`,
          okmsg: T`\frac{λ}{*a*} = \frac{*L*}{2*D*}, donc *a* = \frac{2λ*D*}{*L*}.` },
        { kind: 'num', ask: T`Calculez le diamètre *a* de la fibre, en micromètres.`, unit: 'µm', ans, tol: 0.02,
          errs: [{ v: ans / 2, m: T`La tache centrale s'étend des deux côtés de l'axe : θ = \frac{*L*}{2*D*}, et non \frac{*L*}{*D*}.` }, { v: ans * 2, m: T`θ = \frac{*L*}{2*D*} : vous avez divisé deux fois par 2.` }],
          okmsg: T`*a* = \frac{2 × ${sci(p.lam * 1e-9, 3)} × ${n(p.D, 3)}}{${sci(Lm, 3)}} = ${Q(ans, 3, 'µm')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Pour la diffraction par un fil ou une fente de largeur *a* : θ = \frac{λ}{*a*}, la longueur d'onde λ restant la même.`, ask: T`D'après cette relation, si le diamètre *a* diminue, l'écart angulaire θ…`, opts: OPT(['augmente', 'diminue', 'ne change pas'], 0) },
        { q: 1, kind: 'qcm', help: T`Sur le schéma, θ est l'angle entre l'axe du faisceau et la direction de la première extinction, au bord de la tache centrale.`, ask: T`Quelle longueur de l'écran correspond à l'angle θ ?`, opts: OPT(['La demi-largeur \\frac{*L*}{2} de la tache centrale', 'La largeur *L* de la tache centrale', 'La distance *D* entre la fibre et l\'écran'], 0) },
        { q: 2, kind: 'qcm', help: T`Les deux expressions de θ sont égales : \frac{λ}{*a*} = \frac{*L*}{2*D*}. Un produit en croix fait disparaître les fractions.`, ask: T`Quelle égalité obtient-on par produit en croix ?`, opts: OPT(['*a* × *L* = 2λ*D*', '*a* × 2*D* = λ*L*', '*a* × λ = 2*D* × *L*', '*a* = λ × *L*'], 0) },
        { q: 3, kind: 'num', help: T`*L* = ${n(p.L, 3)} mm = ${n(p.L, 3)} × 10^{−3} m, puis divisez par 2.`, ask: T`Calculez la demi-largeur \frac{*L*}{2} de la tache, en mètres.`, unit: 'm', ans: Lm / 2, tol: 0.01 },
        { q: 3, kind: 'num', help: T`tan θ = \frac{côté opposé}{côté adjacent} = \frac{*L*/2}{*D*}, et tan θ ≈ θ pour un petit angle.`, ask: T`Calculez l'angle θ, en radians.`, unit: 'rad', ans: th, tol: 0.015 },
        { q: 3, kind: 'num', help: T`θ = \frac{λ}{*a*}, donc *a* = \frac{λ}{θ}, avec λ = ${p.lam} × 10^{−9} m.`, ask: T`Calculez le diamètre *a*, en mètres.`, unit: 'm', ans: a, tol: 0.02 },
        { q: 3, kind: 'num', help: T`1 µm = 10^{−6} m : multipliez par 10^{6}.`, ask: T`Convertissez *a* en micromètres.`, unit: 'µm', ans, tol: 0.02 }
      ],
      hints: [T`Deux relations donnent θ : θ = \frac{λ}{*a*} (diffraction) et tan θ ≈ θ = \frac{*L*}{2*D*} (géométrie, avec la demi-largeur de la tache).`,
        T`*a* = \frac{2λ*D*}{*L*}, avec toutes les longueurs en mètres, puis conversion en micromètres.`],
      sol: T`θ = \frac{λ}{*a*} : plus la fibre est fine, plus θ est grand et plus la tache centrale est large. Géométrie : tan θ = \frac{*L*/2}{*D*} ≈ θ, donc θ = \frac{*L*}{2*D*} = \frac{${sci(Lm, 3)}}{2 × ${n(p.D, 3)}} = ${Q(th, 3, 'rad')}. En égalant : *a* = \frac{2λ*D*}{*L*} = \frac{λ}{θ} = \frac{${sci(p.lam * 1e-9, 3)}}{${sci(th, 3)}} = ${Q(a, 3, 'm')} = ${Q(ans, 3, 'µm')}.`,
      keep: T`Diffraction par une fente ou un fil de largeur *a* : θ = \frac{λ}{*a*}. Sur un écran à la distance *D*, la tache centrale a une largeur *L* = \frac{2λ*D*}{*a*}. Plus l'obstacle est fin, plus la tache est large.` };
  } });

PZ.push({ id: '2C', mod: 1, dev: 'Antenne de secours', title: 'Écart des deux fentes', icon: 'interf', th: 'O', notion: 'Interférences',
  src: 'Adapté du bac 2022 Asie, jour 1, exercice C « L\'expérience des trous d\'Young » (Q4 à Q7 : position des franges brillantes, expression de l\'interfrange, mesure précise de l\'interfrange, exploitation).',
  tip: 'Revoyez les conditions d\'interférences constructives et destructives, et la mesure d\'un interfrange sur plusieurs franges.',
  vars: [{ lam: 632.8, D: 2.00, N: 10, d: 25.3 }, { lam: 532, D: 1.50, N: 8, d: 21.3 }, { lam: 650, D: 2.50, N: 10, d: 40.6 }],
  make(p) {
    const im = p.d / p.N, i = im * 1e-3, b = p.lam * 1e-9 * p.D / i, ans = b * 1e3, lam = fx(p.lam, p.lam % 1 ? 1 : 0);
    return {
      story: T`L'antenne de secours combine les signaux de deux capteurs à travers un masque percé de deux fentes fines et parallèles. Les rafales l'ont peut-être déformé. Pour contrôler l'écart *b* entre les fentes, on éclaire le masque avec un laser de longueur d'onde λ = ${lam} nm et on observe les franges d'interférences sur un écran placé à *D* = ${Q(p.D, 3, 'm')} du masque (figure ci-dessous).`,
      data: [T`En un point de l'écran d'abscisse *x*, la différence de chemin entre les deux ondes vaut δ = \frac{*b* × *x*}{*D*}.`, T`Interférences constructives : δ = *k*λ ; destructives : δ = (*k* + \frac{1}{2})λ, avec *k* entier.`],
      fig: { kind: 'svg', html: FIG.fringes(p.N, fx(p.d, 1)) },
      steps: [
        { kind: 'qcm', ask: T`Au centre d'une frange brillante, que vaut la différence de chemin δ ?`, opts: OPT(['δ = *k*λ, avec *k* entier', 'δ = (*k* + \\frac{1}{2})λ, avec *k* entier', 'δ = 0 uniquement', 'δ = \\frac{λ}{2}'], 0),
          why: T`Une frange brillante correspond à des interférences constructives : les deux ondes arrivent en phase, avec un décalage d'un nombre entier de longueurs d'onde.`,
          okmsg: T`Frange brillante : interférences constructives, δ = *k*λ.` },
        { kind: 'qcm', ask: T`On en déduit la position des franges brillantes, *x*_{k} = \frac{*k*λ*D*}{*b*}. Quelle est l'expression de l'interfrange *i* ?`, opts: OPT(['*i* = \\frac{λ*D*}{*b*}', '*i* = \\frac{*b**D*}{λ}', '*i* = \\frac{λ*b*}{*D*}', '*i* = \\frac{λ}{*b**D*}'], 0),
          why: T`L'interfrange est la distance entre deux franges brillantes consécutives : *i* = *x*_{k+1} − *x*_{k} = \frac{(*k* + 1)λ*D*}{*b*} − \frac{*k*λ*D*}{*b*}.`,
          okmsg: T`*i* = *x*_{k+1} − *x*_{k} = \frac{λ*D*}{*b*}.` },
        { kind: 'num', ask: T`À l'aide de la figure, déterminez la valeur de l'interfrange *i* le plus précisément possible.`, unit: 'mm', ans: im, tol: 0.02,
          errs: [{ v: p.d / (p.N + 1), m: T`Comptez les intervalles entre franges brillantes, pas les franges : il y a une frange de plus que d'interfranges.` }, { v: p.d, m: T`${n(p.d, 3)} mm couvre plusieurs interfranges : divisez par leur nombre.` }],
          okmsg: T`${p.N} interfranges mesurent ${Q(p.d, 3, 'mm')}, donc *i* = ${Q(im, 3, 'mm')}. Mesurer sur plusieurs interfranges rend la mesure plus précise.` },
        { kind: 'num', ask: T`Calculez l'écart *b* entre les deux fentes, en millimètres.`, unit: 'mm', ans, tol: 0.02,
          errs: [{ v: ans / p.N, m: T`${n(p.d, 3)} mm est la longueur de ${p.N} interfranges : utilisez la valeur de *i*.` }, { v: p.lam * 1e-9 * p.D / (p.d / (p.N + 1) * 1e-3) * 1e3, m: T`Votre interfrange est faux : il y a ${p.N} intervalles entre les ${p.N + 1} franges brillantes.` }],
          okmsg: T`*b* = \frac{λ*D*}{*i*} = ${Q(b, 3, 'm')} = ${Q(ans, 3, 'mm')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Une frange brillante correspond à des interférences constructives : les deux ondes arrivent en phase. Un retard d'une période correspond à une différence de chemin d'une longueur d'onde λ.`, ask: T`Pour que les deux ondes arrivent en phase, leur différence de chemin δ doit être…`, opts: OPT(['un nombre entier de longueurs d\'onde', 'un nombre impair de demi-longueurs d\'onde', 'toujours nulle', 'égale à l\'écart entre les fentes'], 0) },
        { q: 1, kind: 'qcm', help: T`C'est la définition du cours.`, ask: T`Qu'appelle-t-on l'interfrange *i* ?`, opts: OPT(['La distance entre les centres de deux franges brillantes consécutives', 'La largeur de l\'ensemble des franges', 'La distance entre les deux fentes', 'La distance entre le masque et l\'écran'], 0) },
        { q: 2, kind: 'num', help: T`Sur la figure, comptez toutes les bandes brillantes, de la première à la dernière.`, ask: T`Combien de franges brillantes voyez-vous sur la figure ?`, unit: '', ans: p.N + 1, tolAbs: 0.4 },
        { q: 2, kind: 'num', help: T`Entre ${p.N + 1} franges brillantes, il y a ${p.N} intervalles : *i* = \frac{${n(p.d, 3)}}{${p.N}} mm.`, ask: T`Calculez l'interfrange *i*, en millimètres.`, unit: 'mm', ans: im, tol: 0.02 },
        { q: 3, kind: 'num', help: T`1 mm = 10^{−3} m.`, ask: T`Convertissez *i* en mètres.`, unit: 'm', ans: i, tol: 0.02 },
        { q: 3, kind: 'num', help: T`*i* = \frac{λ*D*}{*b*}, donc *b* = \frac{λ*D*}{*i*}, avec λ = ${lam} × 10^{−9} m.`, ask: T`Calculez l'écart *b* entre les fentes, en mètres.`, unit: 'm', ans: b, tol: 0.02 },
        { q: 3, kind: 'num', help: T`Multipliez par 10^{3}.`, ask: T`Convertissez *b* en millimètres.`, unit: 'mm', ans, tol: 0.02 }
      ],
      hints: [T`Frange brillante : δ = *k*λ. L'interfrange *i* est la distance entre deux franges brillantes consécutives : *i* = \frac{λ*D*}{*b*}.`,
        T`Sur la figure, *N* + 1 franges brillantes délimitent *N* interfranges : divisez la longueur mesurée par le nombre d'intervalles. Puis *b* = \frac{λ*D*}{*i*}, en mètres.`],
      sol: T`Au centre d'une frange brillante, les interférences sont constructives : δ = *k*λ, d'où *x*_{k} = \frac{*k*λ*D*}{*b*} et *i* = *x*_{k+1} − *x*_{k} = \frac{λ*D*}{*b*}. Sur la figure, ${p.N + 1} franges brillantes délimitent ${p.N} interfranges sur ${Q(p.d, 3, 'mm')} : *i* = \frac{${n(p.d, 3)}}{${p.N}} = ${Q(im, 3, 'mm')} = ${Q(i, 3, 'm')}. Donc *b* = \frac{λ*D*}{*i*} = \frac{${sci(p.lam * 1e-9, 3)} × ${n(p.D, 3)}}{${sci(i, 3)}} = ${Q(b, 3, 'm')} = ${Q(ans, 3, 'mm')}.`,
      keep: T`Interférences de deux ondes cohérentes : franges brillantes pour δ = *k*λ, sombres pour δ = (*k* + ½)λ. Interfrange *i* = \frac{λ*D*}{*b*}. On mesure *i* sur plusieurs interfranges pour gagner en précision.` };
  } });

PZ.push({ id: '2D', mod: 1, dev: 'Lunette de visée', title: 'Phobos dans la lunette', icon: 'lunette', th: 'O', notion: 'Lunette astronomique',
  src: 'Adapté du bac 2024 Polynésie, jour 1, exercice 3 « Une jeune astronome » (Q1, Q5, Q7 et Q8 : lunette afocale, grossissement, diamètre apparent à l\'œil nu puis dans la lunette).',
  tip: 'Refaites le schéma de la lunette afocale avec la marche d\'un faisceau, puis retrouvez le grossissement à partir des angles.',
  vars: [{ f1: 1200, f2: 25 }, { f1: 900, f2: 20 }, { f1: 1000, f2: 40 }],
  make(p) {
    const th = 22 / 6000, G = p.f1 / p.f2, thp = G * th, ans = thp * 180 / Math.PI;
    const afo = OPT(['Le foyer image de l\'objectif est confondu avec le foyer objet de l\'oculaire', 'Le foyer objet de l\'objectif est confondu avec le foyer image de l\'oculaire', 'L\'objectif et l\'oculaire ont la même distance focale', 'L\'image finale se forme à 25 cm de l\'œil'], 0);
    return {
      story: T`Pour vérifier que l'optique de visée n'a pas bougé pendant les rafales, on pointe la lunette afocale de la base sur Phobos, la plus grosse lune de Mars. Phobos mesure 22 km de diamètre et passe en ce moment à 6${NN}000 km de la base. La lunette est formée d'un objectif de distance focale *f*′_{1} = ${fx(p.f1)} mm et d'un oculaire de distance focale *f*′_{2} = ${p.f2} mm. L'ordinateur de visée attend l'angle sous lequel Phobos doit apparaître dans la lunette.`,
      data: [T`Grossissement d'une lunette : *G* = \frac{θ′}{θ}, où θ est le diamètre apparent de l'objet à l'œil nu et θ′ celui de son image dans la lunette.`, T`Pour les petits angles, tan θ ≈ θ, en radians. 180° = π rad.`],
      steps: [
        { kind: 'qcm', ask: T`Que signifie « afocale » pour cette lunette ?`, opts: afo,
          why: T`Dans une lunette afocale, *F*′_{1} et *F*_{2} sont confondus : un objet à l'infini donne une image finale à l'infini, observée sans fatigue par un œil normal.`,
          okmsg: T`*F*′_{1} = *F*_{2} : d'un objet à l'infini, la lunette donne une image à l'infini.` },
        { kind: 'num', ask: T`On montre que *G* = \frac{*f*′_{1}}{*f*′_{2}}. Calculez le grossissement de la lunette.`, unit: '', ans: G, tol: 0.01,
          errs: [{ v: p.f2 / p.f1, m: T`Vous avez inversé le rapport : le grossissement d'une lunette est supérieur à 1.` }],
          okmsg: T`*G* = \frac{${fx(p.f1)}}{${p.f2}} = ${n(G, 3)}.` },
        { kind: 'num', ask: T`Calculez le diamètre apparent θ de Phobos à l'œil nu, en radians.`, unit: 'rad', ans: th, tol: 0.015,
          errs: [{ v: th * 180 / Math.PI, m: T`Votre valeur est en degrés : la réponse est attendue en radians.` }, { v: 6000 / 22, m: T`Vous avez inversé le rapport : tan θ = \frac{diamètre}{distance}.` }],
          okmsg: T`θ ≈ \frac{22}{6${NN}000} = ${Q(th, 3, 'rad')}.` },
        { kind: 'num', ask: T`Sous quel angle θ′ voit-on Phobos dans la lunette ? Réponse en degrés.`, unit: '°', ans, tol: 0.02,
          errs: [
            { v: thp, m: T`Votre valeur est en radians : convertissez en degrés, en multipliant par \frac{180}{π}.` },
            { v: th * 180 / Math.PI, m: T`C'est l'angle sous lequel on voit Phobos à l'œil nu. Dans la lunette, il est multiplié par le grossissement.` },
            { v: th / G * 180 / Math.PI, m: T`θ′ = *G* × θ : l'angle est multiplié par le grossissement, pas divisé.` }
          ],
          okmsg: T`θ′ = *G* × θ = ${Q(thp, 3, 'rad')} = ${n(ans, 3)}°.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Une lunette afocale donne d'un objet à l'infini une image à l'infini : pour cela, deux foyers doivent coïncider.`, ask: T`Quelle condition rend la lunette afocale ?`, opts: afo },
        { q: 1, kind: 'num', help: T`*G* = \frac{*f*′_{1}}{*f*′_{2}} = \frac{${fx(p.f1)}}{${p.f2}}.`, ask: T`Calculez le grossissement *G*.`, unit: '', ans: G, tol: 0.01 },
        { q: 2, kind: 'num', help: T`Pour un petit angle, θ ≈ tan θ = \frac{diamètre}{distance}, les deux longueurs dans la même unité.`, ask: T`Calculez le diamètre apparent θ de Phobos à l'œil nu, en radians.`, unit: 'rad', ans: th, tol: 0.015 },
        { q: 3, kind: 'num', help: T`*G* = \frac{θ′}{θ}, donc θ′ = *G* × θ.`, ask: T`Calculez θ′, en radians.`, unit: 'rad', ans: thp, tol: 0.02 },
        { q: 3, kind: 'num', help: T`Pour passer des radians aux degrés, multipliez par \frac{180}{π}.`, ask: T`Convertissez θ′ en degrés.`, unit: '°', ans, tol: 0.02 }
      ],
      hints: [T`À l'œil nu, θ ≈ \frac{diamètre}{distance}, en radians. Lunette afocale : *G* = \frac{θ′}{θ} = \frac{*f*′_{1}}{*f*′_{2}}.`,
        T`θ = \frac{22}{6${NN}000} rad et *G* = \frac{${fx(p.f1)}}{${p.f2}}, donc θ′ = *G* × θ. Terminez par la conversion en degrés.`],
      sol: T`La lunette est afocale : le foyer image *F*′_{1} de l'objectif est confondu avec le foyer objet *F*_{2} de l'oculaire. Grossissement : *G* = \frac{*f*′_{1}}{*f*′_{2}} = \frac{${fx(p.f1)}}{${p.f2}} = ${n(G, 3)}. À l'œil nu : θ ≈ \frac{22}{6${NN}000} = ${Q(th, 3, 'rad')}. Dans la lunette : θ′ = *G* × θ = ${Q(thp, 3, 'rad')} = ${n(ans, 3)}°. C'est ${n(ans / 0.5, 2)} fois le diamètre apparent de la Lune vue de la Terre à l'œil nu.`,
      keep: T`Lunette afocale : le foyer image de l'objectif coïncide avec le foyer objet de l'oculaire ; un objet à l'infini donne une image à l'infini. Grossissement : *G* = \frac{θ′}{θ} = \frac{*f*′_{1}}{*f*′_{2}}.` };
  } });

PZ.push({ id: '2E', mod: 1, dev: 'Sirène', title: 'Sirène d\'évacuation', icon: 'siren', th: 'O', notion: 'Niveau d\'intensité sonore',
  src: 'Adapté du bac 2022 Polynésie, jour 2, exercice C « Nos oreilles on y tient ! » (Q2, Q3, Q7 et Q8 : expression et calcul de l\'atténuation géométrique, atténuation par absorption, comparaison au seuil de 85 dB).',
  tip: 'Entraînez-vous à établir l\'atténuation géométrique (20 log du rapport des distances), puis à cumuler atténuation géométrique et atténuation par absorption.',
  vars: [{ L1: 100, d: 8.0, Ab: 6 }, { L1: 110, d: 5.0, Ab: 9 }, { L1: 96, d: 4.0, Ab: 4 }],
  make(p) {
    const Ag = 20 * Math.log10(p.d), Lsans = p.L1 - Ag, ans = Lsans - p.Ab, ok = ans <= 85;
    const absO = OPT(['Une atténuation par absorption', 'Une atténuation géométrique'], 0);
    const verdict = ok ? 'Le seuil de 85 dB est respecté : la sirène est validée.' : 'Le seuil de 85 dB est dépassé : le pupitre réduit automatiquement la puissance de la sirène.';
    return {
      story: T`La sirène d'évacuation doit rester audible sans blesser : au poste de repos de l'habitat, le niveau d'intensité sonore ne doit pas dépasser 85${NN}dB. La sirène est assimilée à une source ponctuelle qui émet de la même façon dans toutes les directions. À *d*_{1} = 1,0${NN}m, elle produit un niveau *L*_{1} = ${p.L1}${NN}dB. Le poste de repos se trouve à *d*_{2} = ${Q(p.d, 2, 'm')} de la sirène, derrière une cloison qui atténue le son de ${p.Ab}${NN}dB.`,
      data: [T`*L* = 10 log(\frac{*I*}{*I*_{0}}), avec *I*_{0} = 1,0 × 10^{−12} W·m^{−2}.`, T`Source ponctuelle de puissance *P*, sans absorption : *I* = \frac{*P*}{4π*d*^{2}}.`, T`Atténuation entre deux points : *A* = *L*_{1} − *L*_{2}, en décibels.`],
      steps: [
        { kind: 'qcm', ask: T`Quelle est l'expression de l'atténuation géométrique *A*_{géo} = *L*_{1} − *L*_{2} entre les distances *d*_{1} et *d*_{2} ?`, opts: OPT(['*A*_{géo} = 20 log(\\frac{*d*_{2}}{*d*_{1}})', '*A*_{géo} = 10 log(\\frac{*d*_{2}}{*d*_{1}})', '*A*_{géo} = 20 log(\\frac{*d*_{1}}{*d*_{2}})', '*A*_{géo} = \\frac{*d*_{2}^{2}}{*d*_{1}^{2}}'], 0),
          why: T`*L*_{1} − *L*_{2} = 10 log(\frac{*I*_{1}}{*I*_{2}}) = 10 log(\frac{*d*_{2}^{2}}{*d*_{1}^{2}}) = 20 log(\frac{*d*_{2}}{*d*_{1}}).`,
          okmsg: T`*A*_{géo} = 10 log(\frac{*I*_{1}}{*I*_{2}}) = 10 log(\frac{*d*_{2}^{2}}{*d*_{1}^{2}}) = 20 log(\frac{*d*_{2}}{*d*_{1}}).` },
        { kind: 'num', ask: T`Calculez l'atténuation géométrique *A*_{géo} entre la sirène (à 1,0 m) et le poste de repos.`, unit: 'dB', ans: Ag, tolAbs: 0.3,
          errs: [{ v: 10 * Math.log10(p.d), tolAbs: 0.3, m: T`L'intensité est divisée par *d*^{2}, pas par *d* : le facteur devant le logarithme est 20, pas 10.` }, { v: p.d * p.d, tolAbs: 0.5, m: T`Les décibels sont une échelle logarithmique : prenez 20 log(\frac{*d*_{2}}{*d*_{1}}).` }],
          okmsg: T`*A*_{géo} = 20 log(${n(p.d, 2)}) = ${Q(Ag, 3, 'dB')}.` },
        { kind: 'qcm', ask: T`De quel type est l'atténuation due à la cloison ?`, opts: absO,
          why: T`La cloison absorbe une partie de l'énergie sonore : c'est une atténuation par absorption. L'atténuation géométrique vient seulement de la répartition de la puissance sur une sphère de plus en plus grande.`,
          okmsg: T`La cloison absorbe de l'énergie : atténuation par absorption, qui s'ajoute à l'atténuation géométrique.` },
        { kind: 'num', ask: T`Calculez le niveau d'intensité sonore *L*_{2} au poste de repos.`, unit: 'dB', ans, tolAbs: 0.3,
          errs: [
            { v: Lsans, tolAbs: 0.3, m: T`Vous avez oublié la cloison : son atténuation de ${p.Ab} dB s'ajoute à l'atténuation géométrique.` },
            { v: p.L1 - 10 * Math.log10(p.d) - p.Ab, tolAbs: 0.3, m: T`L'intensité est divisée par *d*^{2}, pas par *d* : l'atténuation géométrique vaut 20 log(\frac{*d*_{2}}{*d*_{1}}).` },
            { v: Lsans + p.Ab, tolAbs: 0.3, m: T`Une atténuation fait baisser le niveau : on retranche les ${p.Ab} dB de la cloison.` }
          ],
          okmsg: T`*L*_{2} = ${p.L1} − ${n(Ag, 3)} − ${p.Ab} = ${Q(ans, 3, 'dB')}. ${verdict}` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`*I* = \frac{*P*}{4π*d*^{2}} : l'intensité est inversement proportionnelle au carré de la distance.`, ask: T`Si la distance à la sirène est multipliée par *k*, l'intensité sonore est…`, opts: OPT(['divisée par *k*^{2}', 'divisée par *k*', 'multipliée par *k*', 'inchangée'], 0) },
        { q: 1, kind: 'num', help: T`Le niveau *L*_{1} est mesuré à 1,0 m, le poste de repos est à ${n(p.d, 2)} m.`, ask: T`Par combien la distance est-elle multipliée entre *d*_{1} et *d*_{2} ?`, unit: '', ans: p.d, tol: 0.01 },
        { q: 1, kind: 'num', help: T`*A*_{géo} = 10 log(\frac{*I*_{1}}{*I*_{2}}) = 10 log(*k*^{2}) = 20 log *k*.`, ask: T`Calculez l'atténuation géométrique *A*_{géo}.`, unit: 'dB', ans: Ag, tolAbs: 0.3 },
        { q: 2, kind: 'qcm', help: T`Le matériau de la cloison absorbe une partie de l'énergie de l'onde.`, ask: T`De quel type est l'atténuation due à la cloison ?`, opts: absO },
        { q: 3, kind: 'num', help: T`Sans la cloison, *L*_{2} = *L*_{1} − *A*_{géo}.`, ask: T`Quel serait le niveau au poste de repos sans la cloison ?`, unit: 'dB', ans: Lsans, tolAbs: 0.3 },
        { q: 3, kind: 'num', help: T`Les atténuations en décibels s'ajoutent : retranchez encore ${p.Ab} dB.`, ask: T`Calculez le niveau *L*_{2} au poste de repos, cloison comprise.`, unit: 'dB', ans, tolAbs: 0.3 }
      ],
      hints: [T`Quand la distance est multipliée par *k*, l'intensité est divisée par *k*^{2} : le niveau baisse de 20 log *k*. Une cloison ajoute une atténuation par absorption.`,
        T`*L*_{2} = *L*_{1} − 20 log(\frac{*d*_{2}}{*d*_{1}}) − *A*_{cloison}, avec *d*_{1} = 1,0 m et *d*_{2} = ${n(p.d, 2)} m.`],
      sol: T`*A*_{géo} = *L*_{1} − *L*_{2} = 10 log(\frac{*I*_{1}}{*I*_{2}}) = 10 log(\frac{*d*_{2}^{2}}{*d*_{1}^{2}}) = 20 log(\frac{*d*_{2}}{*d*_{1}}) = 20 log(${n(p.d, 2)}) = ${Q(Ag, 3, 'dB')}. La cloison absorbe une partie de l'énergie sonore : atténuation par absorption de ${p.Ab} dB, qui s'ajoute. *L*_{2} = ${p.L1} − ${n(Ag, 3)} − ${p.Ab} = ${Q(ans, 3, 'dB')}. ${verdict}`,
      keep: T`*L* = 10 log(\frac{*I*}{*I*_{0}}). Atténuation géométrique d'une source ponctuelle : 20 log(\frac{*d*_{2}}{*d*_{1}}), soit 6 dB à chaque doublement de la distance. Les atténuations en décibels s'ajoutent ; ce sont les intensités, pas les niveaux, qui s'additionnent quand plusieurs sources émettent.` };
  } });

/* ================= Module 3 : Support de vie Lavoisier (version bac, avec mode guidé) ================= */

PZ.push({ id: '3A', mod: 2, dev: 'Électrolyseur', title: 'Réserve de dioxygène', icon: 'electro', th: 'M', notion: 'Électrolyse',
  src: 'Adapté du bac 2026 Amérique du Nord, jour 2, exercice 2 « HOPE, l\'espoir du dihydrogène vert » (électrolyse de l\'eau : électrodes, quantité d\'électrons échangés, durée de fonctionnement).',
  tip: 'Entraînez-vous à relier la charge, la quantité d\'électrons et la quantité de produit à l\'aide de la demi-équation.',
  vars: [{ nO: 6.0, I: 800 }, { nO: 4.0, I: 500 }, { nO: 5.0, I: 1000 }],
  make(p) {
    const F = 96500, ne = 4 * p.nO, Qc = ne * F, dt = Qc / p.I, ans = dt / 60;
    const elec = OPT(['À l\'anode, siège d\'une oxydation', 'À l\'anode, siège d\'une réduction', 'À la cathode, siège d\'une oxydation', 'À la cathode, siège d\'une réduction'], 0);
    return {
      story: T`Il manque ${Q(p.nO, 2, 'mol')} de dioxygène dans la réserve de la navette. L'électrolyseur de la base le produit à partir de l'eau extraite du sous-sol, sous un courant d'intensité constante *I* = ${fx(p.I)}${NN}A. Pour programmer l'arrêt automatique, il faut connaître la durée de fonctionnement nécessaire.`,
      data: [T`Demi-équation à l'électrode où se forme le dioxygène : 2 ${CH.H2O}(l) → ${CH.O2}(g) + 4 H^{+}(aq) + 4 e^{−}.`, T`Constante de Faraday : *F* = 96${NN}500 C·mol^{−1}.`],
      steps: [
        { kind: 'qcm', ask: T`À quelle électrode se forme le dioxygène, et quelle transformation y a lieu ?`, opts: elec,
          why: T`D'après la demi-équation, l'eau perd des électrons : c'est une oxydation. L'électrode siège d'une oxydation s'appelle l'anode.`,
          okmsg: T`L'eau cède des électrons : oxydation, à l'anode.` },
        { kind: 'num', ask: T`Quelle quantité de matière d'électrons *n*(e^{−}) doit traverser l'électrolyseur ?`, unit: 'mol', ans: ne, tol: 0.015,
          errs: [{ v: p.nO, m: T`Relisez la demi-équation : chaque molécule de dioxygène formée libère plusieurs électrons.` }, { v: 2 * p.nO, m: T`Relisez la demi-équation : combien d'électrons pour une molécule de ${CH.O2} ?` }, { v: p.nO / 4, m: T`Il faut plus d'électrons que de molécules de dioxygène : multipliez, ne divisez pas.` }],
          okmsg: T`*n*(e^{−}) = 4 × *n*(${CH.O2}) = ${Q(ne, 2, 'mol')}.` },
        { kind: 'num', ask: T`Pendant combien de minutes l'électrolyseur doit-il fonctionner ?`, unit: 'min', ans, tol: 0.015,
          errs: [
            { v: ans / 4, m: T`Il faut 4 moles d'électrons pour former 1 mole de dioxygène : relisez la demi-équation.` },
            { v: ans / 2, m: T`Relisez la demi-équation : 4 électrons par molécule de dioxygène, pas 2.` },
            { v: dt, m: T`Votre valeur est en secondes : divisez par 60.` },
            { v: dt / 3600, m: T`Votre valeur est en heures : la réponse est attendue en minutes.` }
          ],
          okmsg: T`*Q* = *n*(e^{−}) × *F* = ${Q(Qc, 3, 'C')} et Δ*t* = \frac{*Q*}{*I*} = ${Q(dt, 3, 's')}, soit ${Q(ans, 3, 'min')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Dans un électrolyseur, c'est le générateur qui impose le sens de circulation des électrons.`, ask: T`Une électrolyse est une transformation…`, opts: OPT(['forcée, grâce à l\'énergie électrique d\'un générateur', 'spontanée, qui fournit de l\'énergie électrique'], 0) },
        { q: 0, kind: 'qcm', help: T`Une oxydation est une perte d'électrons ; elle a lieu à l'anode.`, ask: T`Dans 2 ${CH.H2O} → ${CH.O2} + 4 H^{+} + 4 e^{−}, que se passe-t-il ?`, opts: elec },
        { q: 1, kind: 'num', help: T`Lisez le nombre devant e^{−} dans la demi-équation.`, ask: T`Combien d'électrons sont libérés pour une molécule de dioxygène formée ?`, unit: '', ans: 4, tolAbs: 0.4 },
        { q: 1, kind: 'num', help: T`*n*(e^{−}) = 4 × *n*(${CH.O2}) = 4 × ${n(p.nO, 2)}.`, ask: T`Calculez *n*(e^{−}).`, unit: 'mol', ans: ne, tol: 0.015 },
        { q: 2, kind: 'num', help: T`Charge transportée par *n*(e^{−}) moles d'électrons : *Q* = *n*(e^{−}) × *F*.`, ask: T`Calculez la charge *Q*, en coulombs.`, unit: 'C', ans: Qc, tol: 0.015 },
        { q: 2, kind: 'num', help: T`*Q* = *I* × Δ*t*, donc Δ*t* = \frac{*Q*}{*I*}, en secondes.`, ask: T`Calculez la durée Δ*t*, en secondes.`, unit: 's', ans: dt, tol: 0.015 },
        { q: 2, kind: 'num', help: T`1 min = 60 s.`, ask: T`Convertissez Δ*t* en minutes.`, unit: 'min', ans, tol: 0.015 }
      ],
      hints: [T`La charge qui traverse l'électrolyseur vaut *Q* = *I* × Δ*t*, et aussi *Q* = *n*(e^{−}) × *F*. La demi-équation relie *n*(e^{−}) à *n*(${CH.O2}).`,
        T`*n*(e^{−}) = 4 *n*(${CH.O2}), donc Δ*t* = \frac{4 *n*(${CH.O2}) × *F*}{*I*}, en secondes.`],
      sol: T`L'eau perd des électrons : oxydation, à l'anode. D'après la demi-équation, *n*(e^{−}) = 4 *n*(${CH.O2}) = ${Q(ne, 2, 'mol')}. *Q* = *n*(e^{−}) × *F* = ${n(ne, 2)} × 96${NN}500 = ${Q(Qc, 3, 'C')}. Δ*t* = \frac{*Q*}{*I*} = \frac{${n(Qc, 3)}}{${fx(p.I)}} = ${Q(dt, 3, 's')}, soit ${Q(ans, 3, 'min')}. L'électrolyse est une transformation forcée : c'est le générateur qui impose le sens de circulation des électrons.`,
      keep: T`Électrolyse : transformation forcée. Oxydation à l'anode, réduction à la cathode. *Q* = *I* × Δ*t* = *n*(e^{−}) × *F*, et la demi-équation relie *n*(e^{−}) à la quantité de produit formé.` };
  } });

PZ.push({ id: '3B', mod: 2, dev: 'Recycleur d\'air', title: 'pH de la boucle d\'eau', icon: 'ph', th: 'M', notion: 'Constante d\'acidité, prédominance',
  src: 'Adapté du bac 2025 Métropole (septembre), jour 2, exercice 1 « Les pluies acides » (Q1 et Q2 : réaction du dioxyde de carbone dissous avec l\'eau, couple et pKA, espèce prédominante).',
  tip: 'Tracez un diagramme de prédominance, puis entraînez-vous avec la relation entre le pH, le pKA et le rapport des concentrations.',
  vars: [{ pH: 7.9 }, { pH: 7.6 }, { pH: 8.2 }],
  make(p) {
    const pKa = 6.4, d = p.pH - pKa, r = Math.pow(10, d), rap = '\\frac{[' + CH.HCO3 + ']}{[' + CH.CO2 + ',' + CH.H2O + ']}';
    const eq = OPT([CH.CO2 + ',' + CH.H2O + '(aq) + ' + CH.H2O + '(l) ⇌ ' + CH.HCO3 + '(aq) + ' + CH.H3O + '(aq)', CH.CO2 + ',' + CH.H2O + '(aq) + ' + CH.H3O + '(aq) ⇌ ' + CH.HCO3 + '(aq) + 2 ' + CH.H2O + '(l)', CH.HCO3 + '(aq) + ' + CH.H2O + '(l) ⇌ ' + CH.CO2 + ',' + CH.H2O + '(aq) + ' + CH.H3O + '(aq)', CH.CO2 + ',' + CH.H2O + '(aq) ⇌ ' + CH.CO2 + '(g) + ' + CH.H2O + '(l)'], 0);
    const pred = OPT(['L\'ion hydrogénocarbonate ' + CH.HCO3, 'Le dioxyde de carbone dissous ' + CH.CO2 + ',' + CH.H2O, 'Aucune : les deux formes ont la même concentration'], 0);
    return {
      story: T`Le dioxyde de carbone expiré par l'équipage se dissout dans la boucle d'eau du recycleur d'air. La sonde indique pH = ${fx(p.pH, 1)}. L'épurateur ne se réarme que si on lui donne la composition de l'eau : la forme du carbone dissous qui prédomine et le rapport des concentrations.`,
      data: [T`Couple ${CH.CO2},${CH.H2O}(aq) / ${CH.HCO3}(aq) : p*K*_{A} = 6,4 à la température de la boucle.`],
      steps: [
        { kind: 'qcm', ask: T`Quelle équation modélise la réaction du dioxyde de carbone dissous avec l'eau ?`, opts: eq,
          why: T`Le dioxyde de carbone dissous est l'acide du couple : il cède un proton H^{+} à l'eau, qui joue le rôle de base et devient ${CH.H3O}. C'est ce qui rend l'eau plus acide.`,
          okmsg: T`L'acide ${CH.CO2},${CH.H2O} cède un proton à l'eau : il se forme ${CH.HCO3} et ${CH.H3O}.` },
        { kind: 'qcm', ask: T`Quelle espèce du couple prédomine dans l'eau de la boucle ?`, opts: pred,
          why: T`pH = ${fx(p.pH, 1)} est supérieur au p*K*_{A} = 6,4 : sur le diagramme de prédominance, on est dans le domaine de la base ${CH.HCO3}.`,
          okmsg: T`pH &gt; p*K*_{A} : la base ${CH.HCO3} prédomine.` },
        { kind: 'num', ask: T`Calculez le rapport ${rap} dans l'eau de la boucle.`, unit: '', ans: r, tol: 0.03,
          errs: [{ v: 1 / r, m: T`Le rapport est supérieur à 1, puisque la base prédomine : vous avez calculé \frac{[acide]}{[base]}, ou pris l'exposant avec le mauvais signe.` }, { v: d, tol: 0.02, m: T`${fx(d, 1)} est le logarithme du rapport. Le rapport vaut 10^{${fx(d, 1)}}.` }],
          okmsg: T`${rap} = 10^{${fx(p.pH, 1)} − 6,4} = ${n(r, 3)}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Un acide est une espèce capable de céder un proton H^{+}. ${CH.HCO3} a un H de moins que ${CH.CO2},${CH.H2O} (soit H_{2}CO_{3}).`, ask: T`Dans le couple ${CH.CO2},${CH.H2O} / ${CH.HCO3}, quelle est la forme acide ?`, opts: OPT([CH.CO2 + ',' + CH.H2O, CH.HCO3], 0) },
        { q: 0, kind: 'qcm', help: T`L'acide cède son proton à l'eau, qui devient l'ion oxonium ${CH.H3O}.`, ask: T`Quelle équation modélise la réaction de cet acide avec l'eau ?`, opts: eq },
        { q: 1, kind: 'qcm', help: T`Sur le diagramme de prédominance, l'acide prédomine pour pH &lt; p*K*_{A} et la base pour pH &gt; p*K*_{A}.`, ask: T`Comparez le pH de la boucle au p*K*_{A}. Quelle espèce prédomine ?`, opts: pred },
        { q: 2, kind: 'num', help: T`pH = p*K*_{A} + log(${rap}), donc log(${rap}) = pH − p*K*_{A}.`, ask: T`Calculez log(${rap}).`, unit: '', ans: d, tolAbs: 0.02 },
        { q: 2, kind: 'num', help: T`Si log *x* = *a*, alors *x* = 10^{*a*}.`, ask: T`Calculez le rapport ${rap}.`, unit: '', ans: r, tol: 0.03 }
      ],
      hints: [T`Pour un couple acide/base : pH = p*K*_{A} + log(\frac{[base]}{[acide]}). Si pH &gt; p*K*_{A}, la base prédomine.`,
        T`${rap} = 10^{pH − p*K*_{A}}.`],
      sol: T`L'acide ${CH.CO2},${CH.H2O} réagit avec l'eau : ${CH.CO2},${CH.H2O}(aq) + ${CH.H2O}(l) ⇌ ${CH.HCO3}(aq) + ${CH.H3O}(aq). Le pH (${fx(p.pH, 1)}) est supérieur au p*K*_{A} (6,4) : la base ${CH.HCO3} prédomine. pH = p*K*_{A} + log(${rap}), donc ${rap} = 10^{${fx(p.pH, 1)} − 6,4} = ${n(r, 3)}. La base représente ${n(100 * r / (1 + r), 2)} % du carbone dissous.`,
      keep: T`*K*_{A} = \frac{[base] × [${CH.H3O}]}{[acide] × *c*°}, soit pH = p*K*_{A} + log(\frac{[base]}{[acide]}). Si pH &gt; p*K*_{A}, la base prédomine ; si pH &lt; p*K*_{A}, l'acide prédomine.` };
  } });

PZ.push({ id: '3C', mod: 2, dev: 'Burette automatique', title: 'Dosage de l\'eau recyclée', icon: 'burette', th: 'M', notion: 'Titrage pH-métrique',
  src: 'Adapté du bac 2022 Métropole (septembre), jour 1, exercice 1 « L\'acide méthanoïque » (Q1 à Q3 : réaction support du titrage, repérage de l\'équivalence, concentration de l\'acide titré). La question Python reprend la forme « compléter une ligne de programme » du bac 2024 Amérique du Nord, jour 2, exercice 1 (Q11), appliquée à la méthode de la dérivée.',
  tip: 'Refaites un titrage complet : équation support, repérage de l\'équivalence, relation entre les quantités de matière.',
  vars: [{ Ca: 6.0 }, { Ca: 4.5 }, { Ca: 7.5 }],
  make(p) {
    const Va = 20.0, Cb = 1.00e-2, Ve = p.Ca * 1e-3 * Va / Cb, nb = Cb * Ve, ok = p.Ca < 5;
    const eq = OPT(['HCOOH(aq) + HO^{−}(aq) → HCOO^{−}(aq) + ' + CH.H2O + '(l)', 'HCOOH(aq) + ' + CH.H2O + '(l) → HCOO^{−}(aq) + ' + CH.H3O + '(aq)', 'HCOO^{−}(aq) + ' + CH.H3O + '(aq) → HCOOH(aq) + ' + CH.H2O + '(l)', 'HCOOH(aq) + Na^{+}(aq) → HCOONa(aq) + H^{+}(aq)'], 0);
    const prog = PY(['import numpy as np', 'V = [0.0, 1.0, 2.0, ...]   # volumes (mL)', 'pH = [3.1, 3.2, 3.4, ...]  # pH mesurés', 'derivee = []', 'for i in range(len(V) - 1):', '    ???', 'i_max = derivee.index(max(derivee))', 'V_E = V[i_max]', 'print(V_E)']);
    const pyq = { kind: 'qcm', ask: T`L'automate repère l'équivalence avec le programme ci-dessous, par la méthode de la dérivée. Quelle instruction faut-il écrire à la ligne 6 ?` + prog,
      opts: PYOPT(['derivee.append((pH[i+1] - pH[i]) / (V[i+1] - V[i]))', 'derivee.append(pH[i+1] - pH[i])', 'derivee.append((V[i+1] - V[i]) / (pH[i+1] - pH[i]))', 'derivee.append(pH[i] / V[i])'], 0,
        [null, 'Il manque la division par la variation de volume : le pas de la burette n\'est pas constant (1,0 mL puis 0,2 mL), il faut un taux de variation \\frac{ΔpH}{Δ*V*}.', 'Ce rapport est inversé : la dérivée de pH par rapport à *V* est \\frac{ΔpH}{Δ*V*}, pas \\frac{Δ*V*}{ΔpH}.', 'Ce rapport n\'est pas une dérivée : il faut la variation du pH entre deux mesures, divisée par la variation de volume.']),
      why: T`La dérivée \frac{dpH}{d*V*} est approchée par le taux de variation entre deux mesures successives : \frac{pH_{i+1} − pH_{i}}{*V*_{i+1} − *V*_{i}}. Son maximum repère le saut de pH, donc l'équivalence.`,
      okmsg: T`Taux de variation \frac{ΔpH}{Δ*V*} entre deux mesures : son maximum donne l'équivalence.` };
    const verdict = ok ? 'La concentration est inférieure à 5,0 mmol·L^{−1} : l\'eau est acceptée.' : 'La concentration dépasse 5,0 mmol·L^{−1} : l\'eau est refusée et le pupitre commande le remplacement des filtres.';
    return {
      story: T`Avant de remplir les réservoirs de la navette, il faut contrôler l'acidité de l'eau recyclée. Elle contient de l'acide méthanoïque HCOOH, formé par la dégradation des filtres. On titre un volume *V*_{A} = 20,0 mL d'eau recyclée par une solution d'hydroxyde de sodium (Na^{+}(aq) ; HO^{−}(aq)) de concentration *C*_{B} = 1,00 × 10^{−2} mol·L^{−1}, avec un suivi pH-métrique. L'eau est acceptée si sa concentration en acide est inférieure à 5,0 mmol·L^{−1}.`,
      data: [T`Couples acide/base : HCOOH(aq) / HCOO^{−}(aq) et ${CH.H2O}(l) / HO^{−}(aq). Les ions sodium Na^{+} sont spectateurs.`],
      fig: { kind: 'titr', Ca: p.Ca * 1e-3, Va, Cb, pKa: 3.75 },
      steps: [
        { kind: 'qcm', ask: T`Quelle est l'équation de la réaction support du titrage ?`, opts: eq,
          why: T`Le réactif titrant est l'ion hydroxyde HO^{−}, une base forte : il réagit avec l'acide titré HCOOH. Les ions sodium ne réagissent pas.`,
          okmsg: T`L'acide HCOOH cède un proton à la base HO^{−}.` },
        pyq,
        { kind: 'num', ask: T`Réalisez le titrage avec la burette (versez par 0,2 mL près du saut de pH), puis indiquez le volume *V*_{E} versé à l'équivalence.`, unit: 'mL', ans: Ve, tol: 0.05,
          errs: [{ v: Ve / 2, tol: 0.05, m: T`À ce volume, le pH vaut le p*K*_{A} : c'est la demi-équivalence. L'équivalence correspond au saut de pH.` }],
          okmsg: T`Le saut de pH est centré sur *V*_{E} ≈ ${Q(Ve, 3, 'mL')}.` },
        { kind: 'num', ask: T`Calculez la concentration *C*_{A} en acide méthanoïque de l'eau recyclée, en mmol·L^{−1}.`, unit: 'mmol·L^{−1}', ans: p.Ca, tol: 0.045,
          errs: [{ v: Ve, tol: 0.05, m: T`C'est le volume à l'équivalence, en millilitres. Il reste à calculer *C*_{A} = \frac{*C*_{B} × *V*_{E}}{*V*_{A}}.` }, { v: Cb * Va / Ve * 1e3, tol: 0.05, m: T`Vous avez inversé *V*_{A} et *V*_{E} dans la relation à l'équivalence.` }],
          okmsg: T`*C*_{A} = \frac{*C*_{B} × *V*_{E}}{*V*_{A}} = ${Q(p.Ca, 2, 'mmol·L^{−1}')}. ${verdict}` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Le titrant est l'ion hydroxyde, une base ; le titré est l'acide méthanoïque.`, ask: T`Quelle est l'équation de la réaction support du titrage ?`, opts: eq },
        { q: 1, kind: 'qcm', help: T`C'est la définition du cours.`, ask: T`Qu'est-ce que l'équivalence d'un titrage ?`, opts: OPT(['Le moment où les réactifs ont été introduits dans les proportions stœchiométriques', 'Le moment où le pH vaut 7', 'Le moment où tout le réactif titrant a été versé', 'Le moment où le pH vaut le p*K*_{A}'], 0) },
        Object.assign({ q: 1, help: T`Le programme calcule, pour chaque intervalle entre deux mesures, la variation du pH divisée par la variation de volume. L'équivalence est là où ce taux est maximal.` }, pyq),
        { q: 2, kind: 'num', help: T`Avec un suivi pH-métrique, l'équivalence se repère au saut de pH : le volume où le pH augmente le plus vite. Versez par 0,2 mL dans cette zone.`, ask: T`Lisez le volume *V*_{E} versé à l'équivalence.`, unit: 'mL', ans: Ve, tol: 0.05 },
        { q: 3, kind: 'num', help: T`*n*(HO^{−}) = *C*_{B} × *V*_{E}. Avec *C*_{B} en mol·L^{−1} et *V*_{E} en mL, le résultat sort en mmol.`, ask: T`Calculez la quantité d'ions hydroxyde versée à l'équivalence, en mmol.`, unit: 'mmol', ans: nb, tol: 0.05 },
        { q: 3, kind: 'num', help: T`D'après l'équation, une mole d'acide réagit avec une mole d'ions hydroxyde.`, ask: T`Quelle quantité d'acide méthanoïque contenait le prélèvement, en mmol ?`, unit: 'mmol', ans: nb, tol: 0.05 },
        { q: 3, kind: 'num', help: T`*C*_{A} = \frac{*n*(HCOOH)}{*V*_{A}}, avec *V*_{A} = 20,0 mL = 0,0200 L.`, ask: T`Calculez *C*_{A}, en mmol·L^{−1}.`, unit: 'mmol·L^{−1}', ans: p.Ca, tol: 0.045 }
      ],
      hints: [T`L'équivalence correspond au saut de pH : c'est le volume pour lequel le pH augmente le plus vite. Versez par 0,2 mL dans cette zone pour la repérer précisément.`,
        T`À l'équivalence, les réactifs ont été introduits dans les proportions stœchiométriques : *C*_{A} × *V*_{A} = *C*_{B} × *V*_{E}.`],
      sol: T`Réaction support : HCOOH(aq) + HO^{−}(aq) → HCOO^{−}(aq) + ${CH.H2O}(l). Le saut de pH est centré sur *V*_{E} = ${Q(Ve, 3, 'mL')}. À l'équivalence, *n*(HCOOH) = *n*(HO^{−}) = *C*_{B} × *V*_{E} = ${Q(nb, 3, 'mmol')}, donc *C*_{A} = \frac{*C*_{B} × *V*_{E}}{*V*_{A}} = \frac{1,00 × 10^{−2} × ${n(Ve, 3)}}{20,0} = ${sci(p.Ca * 1e-3, 2)} mol·L^{−1} = ${Q(p.Ca, 2, 'mmol·L^{−1}')}. ${verdict} Dans le programme, la ligne 6 calcule le taux de variation entre deux mesures, <code class="py">derivee.append((pH[i+1] - pH[i]) / (V[i+1] - V[i]))</code> : son maximum repère l'équivalence.`,
      keep: T`Titrage : à l'équivalence, le réactif titré et le réactif titrant ont été introduits dans les proportions stœchiométriques. Avec un suivi pH-métrique, l'équivalence se repère au saut de pH (méthode des tangentes ou maximum de la dérivée).` };
  } });

PZ.push({ id: '3D', mod: 2, dev: 'Spectrophotomètre', title: 'Fer dans l\'eau filtrée', icon: 'spectro', th: 'M', notion: 'Dosage par étalonnage (Beer-Lambert)',
  src: 'Adapté du bac 2021 Amérique du Nord, sujet 2, exercice C « Analyse d\'un pigment à base d\'oxyde de fer » (gamme étalon d\'ions fer(III), exploitation de la courbe d\'étalonnage, dilution de l\'échantillon). La question Python reprend la forme « compléter une ligne de programme » du bac 2024 Amérique du Nord, jour 2, exercice 1 (Q11), appliquée à la modélisation d\'une droite d\'étalonnage.',
  tip: 'Refaites un dosage par étalonnage en étant attentifs aux dilutions.',
  vars: [{ A: 0.62, dil: 5 }, { A: 0.45, dil: 10 }, { A: 0.78, dil: 2 }],
  make(p) {
    const k = 0.1, Cd = p.A / k, ans = Cd * p.dil, bad = ans > 25;
    const bl = OPT(['L\'absorbance est proportionnelle à la concentration : la loi de Beer-Lambert est vérifiée', 'L\'absorbance diminue quand la concentration augmente', 'L\'absorbance ne dépend pas de la concentration', 'L\'absorbance est proportionnelle à l\'inverse de la concentration'], 0);
    const prog = PY(['import numpy as np', 'C = np.array([2, 4, 6, 8, 10])   # mg/L', 'A = np.array([0.2, 0.4, 0.6, 0.8, 1.0])', '# droite A = coeffs[0]*C + coeffs[1]', 'coeffs = np.polyfit(C, A, 1)', 'a = coeffs[0]', 'A_mes = ' + pyn(p.A) + '   # solution diluée', '???', 'print(C_d)']);
    const pyq = { kind: 'qcm', ask: T`Le spectrophotomètre exploite l'étalonnage avec le programme ci-dessous. Quelle instruction faut-il écrire à la ligne 8 pour calculer la concentration *C*_{d} de la solution diluée ?` + prog,
      opts: PYOPT(['C_d = A_mes / a', 'C_d = A_mes * a', 'C_d = a / A_mes', 'C_d = A_mes / coeffs[1]'], 0,
        [null, '*A* = *a* × *C* : pour retrouver *C*, on divise l\'absorbance par le coefficient directeur, on ne multiplie pas.', 'Ce rapport est inversé : *A* = *a* × *C*, donc *C* = \\frac{*A*}{*a*}.', 'coeffs[1] est l\'ordonnée à l\'origine de la droite, presque nulle ici : c\'est le coefficient directeur coeffs[0] qu\'il faut utiliser.']),
      why: T`np.polyfit(C, A, 1) renvoie [coefficient directeur, ordonnée à l'origine]. Comme *A* = *a* × *C*, on a *C* = \frac{*A*}{*a*}.`,
      okmsg: T`*A* = *a* × *C*, donc C_d = A_mes / a.` };
    const verdict = bad ? 'La limite de 25 mg·L^{−1} est dépassée : le filtre est saturé, le pupitre commande son remplacement.' : 'La concentration reste sous 25 mg·L^{−1} : le filtre tient encore.';
    return {
      story: T`L'eau pompée dans le sol martien traverse un filtre qui retient les oxydes de fer. La tempête a pu le saturer. On dose les ions fer(III) de l'eau filtrée par spectrophotométrie, après ajout d'un réactif qui forme avec eux une espèce rouge. L'échantillon étant trop concentré pour l'appareil, on l'a dilué ${p.dil} fois avant la mesure : son absorbance vaut *A* = ${fx(p.A, 2)}. Le filtre doit être remplacé si la concentration en fer de l'eau filtrée dépasse 25 mg·L^{−1}.`,
      data: [T`Les mesures sont faites à la longueur d'onde du maximum d'absorption de l'espèce rouge.`],
      fig: { kind: 'graph', x: { min: 0, max: 11, major: 2, minor: 0.5, label: T`*C* (mg·L^{−1})` }, y: { min: 0, max: 1.1, major: 0.2, minor: 0.05, label: T`*A*`, dec: 1 },
        fn: (c) => k * c, pts: [[2, 0.2], [4, 0.4], [6, 0.6], [8, 0.8], [10, 1]], cap: 'Droite d\'étalonnage tracée avec cinq solutions de concentration connue.' },
      steps: [
        { kind: 'qcm', ask: T`Que montre la courbe d'étalonnage ?`, opts: bl,
          why: T`Les points sont alignés sur une droite qui passe par l'origine : *A* = *k* × *C*. C'est la loi de Beer-Lambert.`,
          okmsg: T`Droite passant par l'origine : *A* = *k* × *C*, la loi de Beer-Lambert est vérifiée.` },
        { kind: 'num', ask: T`Déterminez la concentration en masse *C*_{d} du fer dans la solution diluée, celle dont on a mesuré l'absorbance.`, unit: 'mg·L^{−1}', ans: Cd, tol: 0.04,
          errs: [{ v: Cd * p.dil, tol: 0.04, m: T`C'est la concentration de l'eau filtrée avant dilution. On demande d'abord celle de la solution mesurée.` }, { v: p.A * k, m: T`*A* = *k* × *C*, donc *C* = \frac{*A*}{*k*} : divisez par le coefficient directeur.` }],
          okmsg: T`Sur la droite, *A* = ${fx(p.A, 2)} correspond à *C*_{d} = ${Q(Cd, 2, 'mg·L^{−1}')}.` },
        pyq,
        { kind: 'num', ask: T`Déterminez la concentration en masse *C* du fer dans l'eau filtrée, avant dilution.`, unit: 'mg·L^{−1}', ans, tol: 0.04,
          errs: [{ v: Cd, tol: 0.04, m: T`C'est la concentration de la solution diluée. L'eau filtrée est ${p.dil} fois plus concentrée.` }, { v: Cd / p.dil, tol: 0.04, m: T`Une dilution diminue la concentration : pour remonter à l'eau filtrée, il faut multiplier par ${p.dil}, pas diviser.` }],
          okmsg: T`*C* = ${p.dil} × ${n(Cd, 2)} = ${Q(ans, 2, 'mg·L^{−1}')}. ${verdict}` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Regardez si les points sont alignés et si la droite passe par l'origine.`, ask: T`Que montre la courbe d'étalonnage ?`, opts: bl },
        { q: 1, kind: 'num', help: T`Choisissez un point de la droite éloigné de l'origine, par exemple *C* = 10 mg·L^{−1} : *k* = \frac{*A*}{*C*}.`, ask: T`Calculez le coefficient directeur *k* de la droite, en L·mg^{−1}.`, unit: 'L·mg^{−1}', ans: k, tol: 0.03 },
        { q: 1, kind: 'num', help: T`*A* = *k* × *C*, donc *C*_{d} = \frac{*A*}{*k*} = \frac{${fx(p.A, 2)}}{${fx(k, 2)}}.`, ask: T`Calculez la concentration *C*_{d} de la solution diluée.`, unit: 'mg·L^{−1}', ans: Cd, tol: 0.04 },
        Object.assign({ q: 2, help: T`Le programme modélise les points par une droite : coeffs[0] est le coefficient directeur *a*. La loi s'écrit *A* = *a* × *C*.` }, pyq),
        { q: 3, kind: 'qcm', help: T`Diluer, c'est ajouter du solvant : la même quantité de fer se retrouve dans un volume plus grand.`, ask: T`L'échantillon a été dilué ${p.dil} fois. Par rapport à l'eau filtrée, la solution mesurée est…`, opts: OPT([p.dil + ' fois moins concentrée', p.dil + ' fois plus concentrée', 'aussi concentrée'], 0) },
        { q: 3, kind: 'num', help: T`*C* = ${p.dil} × *C*_{d}.`, ask: T`Calculez la concentration *C* de l'eau filtrée.`, unit: 'mg·L^{−1}', ans, tol: 0.04 }
      ],
      hints: [T`Loi de Beer-Lambert : l'absorbance est proportionnelle à la concentration. Reportez *A* = ${fx(p.A, 2)} sur la droite d'étalonnage et lisez la concentration de la solution diluée.`,
        T`La solution mesurée a été diluée ${p.dil} fois : l'eau filtrée est ${p.dil} fois plus concentrée que la valeur lue.`],
      sol: T`Les points d'étalonnage sont alignés sur une droite passant par l'origine : *A* = *k* × *C* avec *k* = ${fx(k, 2)} L·mg^{−1}, la loi de Beer-Lambert est vérifiée. *A* = ${fx(p.A, 2)} correspond à *C*_{d} = \frac{*A*}{*k*} = ${Q(Cd, 2, 'mg·L^{−1}')}. L'eau filtrée est ${p.dil} fois plus concentrée : *C* = ${p.dil} × ${n(Cd, 2)} = ${Q(ans, 2, 'mg·L^{−1}')}. ${verdict} Dans le programme, np.polyfit renvoie le coefficient directeur dans coeffs[0], et la ligne 8 s'écrit <code class="py">C_d = A_mes / a</code>.`,
      keep: T`Loi de Beer-Lambert : *A* = *k* × *C* pour une solution diluée, à longueur d'onde fixée. Dosage par étalonnage : on trace *A* en fonction de *C* avec des solutions étalons, on lit la concentration inconnue, puis on tient compte de la dilution.` };
  } });

PZ.push({ id: '3E', mod: 2, dev: 'Bouteille de secours', title: 'Autonomie de la bouteille', icon: 'gas', th: 'E', notion: 'Gaz parfait',
  src: 'Adapté du bac 2022 Métropole (septembre), jour 2, exercice 1 « La physique de la plongée » (Q4 et suivantes : quantité de matière d\'air dans une bouteille avec le modèle du gaz parfait, puis durée d\'utilisation).',
  tip: 'Entraînez-vous avec l\'équation d\'état du gaz parfait en surveillant les unités : pascals, mètres cubes, kelvins.',
  vars: [{ V: 12.0, P: 150, th: 15 }, { V: 10.0, P: 200, th: 20 }, { V: 15.0, P: 120, th: 10 }],
  make(p) {
    const R = 8.314, Tk = p.th + 273, Pa = p.P * 1e5, Vm = p.V * 1e-3, nn = Pa * Vm / (R * Tk), ans = nn / 3.3;
    const conv = OPT([`*P* = ${p.P} × 10^{5} Pa ; *V* = ${n(p.V, 3)} × 10^{−3} m^{3} ; *T* = ${Tk} K`, `*P* = ${p.P} × 10^{5} Pa ; *V* = ${n(p.V, 3)} × 10^{−3} m^{3} ; *T* = ${p.th} K`, `*P* = ${p.P} × 10^{3} Pa ; *V* = ${n(p.V, 3)} × 10^{−3} m^{3} ; *T* = ${Tk} K`, `*P* = ${p.P} × 10^{5} Pa ; *V* = ${n(p.V, 3)} × 10^{−6} m^{3} ; *T* = ${Tk} K`], 0);
    return {
      story: T`Si l'électrolyseur lâche, l'équipage respirera sur la bouteille de secours : volume *V* = ${Q(p.V, 3, 'L')}, pression *P* = ${p.P} bar, température ${p.th} °C. Chaque membre d'équipage consomme 1,1 mol de dioxygène par heure, et vous êtes trois. Le pupitre de secours doit afficher l'autonomie de la bouteille.`,
      data: [T`Le dioxygène est assimilé à un gaz parfait : *P* *V* = *n* *R* *T*, avec *R* = 8,314 J·mol^{−1}·K^{−1}.`, T`1 bar = 10^{5} Pa ; 1 L = 10^{−3} m^{3} ; *T*(K) = θ(°C) + 273.`],
      steps: [
        { kind: 'qcm', ask: T`Pour utiliser l'équation d'état du gaz parfait, quelles valeurs faut-il prendre ?`, opts: conv,
          why: T`L'équation *P* *V* = *n* *R* *T* s'utilise en unités SI : pression en pascals, volume en mètres cubes, température en kelvins.`,
          okmsg: T`En unités SI : *P* = ${p.P} × 10^{5} Pa, *V* = ${n(p.V, 3)} × 10^{−3} m^{3}, *T* = ${Tk} K.` },
        { kind: 'num', ask: T`Calculez la quantité de matière *n* de dioxygène contenue dans la bouteille.`, unit: 'mol', ans: nn, tol: 0.02,
          errs: [{ v: Pa * Vm / (R * p.th), m: T`La température doit être exprimée en kelvins.` }, { v: R * Tk / (Pa * Vm), m: T`Vous avez inversé la relation : *n* = \frac{*P* *V*}{*R* *T*}.` }],
          okmsg: T`*n* = \frac{*P* *V*}{*R* *T*} = ${Q(nn, 3, 'mol')}.` },
        { kind: 'num', ask: T`Calculez l'autonomie que la bouteille offre à l'équipage, en heures.`, unit: 'h', ans, tol: 0.02,
          errs: [{ v: Pa * Vm / (R * p.th) / 3.3, m: T`La température doit être exprimée en kelvins.` }, { v: nn / 1.1, m: T`Vous êtes trois à respirer sur la bouteille.` }, { v: nn, m: T`C'est la quantité de dioxygène, en moles. Divisez par la consommation horaire de l'équipage.` }],
          okmsg: T`L'équipage consomme 3 × 1,1 = 3,3 mol·h^{−1} : autonomie \frac{${n(nn, 3)}}{3,3} = ${Q(ans, 3, 'h')}.` }
      ],
      guide: [
        { q: 0, kind: 'num', help: T`*T*(K) = θ(°C) + 273.`, ask: T`Convertissez la température en kelvins.`, unit: 'K', ans: Tk, tolAbs: 0.6 },
        { q: 0, kind: 'num', help: T`1 bar = 10^{5} Pa.`, ask: T`Convertissez la pression en pascals.`, unit: 'Pa', ans: Pa, tol: 0.01 },
        { q: 0, kind: 'num', help: T`1 L = 10^{−3} m^{3}.`, ask: T`Convertissez le volume en mètres cubes.`, unit: 'm^{3}', ans: Vm, tol: 0.01 },
        { q: 1, kind: 'num', help: T`*n* = \frac{*P* *V*}{*R* *T*}, avec les valeurs en unités SI.`, ask: T`Calculez la quantité de matière *n* de dioxygène.`, unit: 'mol', ans: nn, tol: 0.02 },
        { q: 2, kind: 'num', help: T`Trois personnes consomment chacune 1,1 mol par heure.`, ask: T`Quelle quantité de dioxygène l'équipage consomme-t-il par heure ?`, unit: 'mol·h^{−1}', ans: 3.3, tol: 0.01 },
        { q: 2, kind: 'num', help: T`Autonomie = \frac{*n*}{consommation horaire}.`, ask: T`Calculez l'autonomie, en heures.`, unit: 'h', ans, tol: 0.02 }
      ],
      hints: [T`*n* = \frac{*P* *V*}{*R* *T*}, avec *P* en pascals, *V* en mètres cubes et *T* en kelvins.`,
        T`*P* = ${p.P} × 10^{5} Pa ; *V* = ${n(p.V, 3)} × 10^{−3} m^{3} ; *T* = ${Tk} K. Autonomie : \frac{*n*}{3 × 1,1} heures.`],
      sol: T`En unités SI : *P* = ${p.P} × 10^{5} Pa, *V* = ${n(p.V, 3)} × 10^{−3} m^{3}, *T* = ${p.th} + 273 = ${Tk} K. *n* = \frac{*P* *V*}{*R* *T*} = \frac{${p.P} × 10^{5} × ${n(p.V, 3)} × 10^{−3}}{8,314 × ${Tk}} = ${Q(nn, 3, 'mol')}. L'équipage consomme 3 × 1,1 = 3,3 mol·h^{−1}. Autonomie : \frac{${n(nn, 3)}}{3,3} = ${Q(ans, 3, 'h')}.`,
      keep: T`Équation d'état du gaz parfait : *P* *V* = *n* *R* *T*, en unités SI (Pa, m^{3}, mol, K). Le modèle est d'autant moins précis que la pression est élevée.` };
  } });

/* ================= Module 4 : Usine Sabatier (version bac, avec mode guidé) ================= */

PZ.push({ id: '4A', mod: 3, dev: 'Vanne du réacteur', title: 'Purge du circuit', icon: 'kin', th: 'M', notion: 'Cinétique : ordre 1, demi-réaction',
  src: 'Adapté du bac 2023 Asie, jour 1, exercice 2 « Contrôle de l\'ordre d\'une réaction » (dismutation du peroxyde d\'hydrogène : définition et lecture du temps de demi-réaction, relation entre k et le temps de demi-réaction, loi d\'ordre 1). La question Python reprend la forme « compléter une ligne de programme » du bac 2024 Amérique du Nord, jour 2, exercice 1 (Q11), appliquée à une boucle de calcul d\'une durée.',
  tip: 'Entraînez-vous à lire un temps de demi-réaction et à utiliser une loi d\'ordre 1 pour prévoir une durée.',
  vars: [{ C0: 8.0, th: 6.0, Cf: 1.0 }, { C0: 12.0, th: 5.0, Cf: 0.75 }, { C0: 8.0, th: 8.0, Cf: 1.2 }],
  make(p) {
    const k = Math.LN2 / p.th, r = p.C0 / p.Cf, ans = Math.log(r) / k;
    const fig = { kind: 'graph', x: { min: 0, max: Math.ceil(p.th * 2.3 / 2) * 2, major: 2, minor: 0.5, label: T`*t* (min)` }, y: { min: 0, max: p.C0 + 1, major: 2, minor: 0.5, label: T`[${CH.H2O2}] (mmol·L^{−1})` },
      fn: (t) => p.C0 * Math.exp(-k * t), xEnd: p.th * 2.2, cap: 'Début de la décomposition, enregistré par le capteur.' };
    const prog = PY(['import numpy as np', 'C0 = ' + pyn(p.C0) + '          # concentration initiale (mmol/L)', 't12 = ' + pyn(p.th) + '         # temps de demi-réaction (min)', 'k = np.log(2) / t12', 'C_seuil = ' + pyn(p.Cf), 't = 0', 'dt = 0.01        # pas de temps (min)', 'C = C0', 'while ???:', '    t = t + dt', '    C = C0 * np.exp(-k * t)', 'print(t)']);
    const pyq = { kind: 'qcm', ask: T`L'automate de la vanne calcule la durée d'attente avec le programme ci-dessous. Quelle condition faut-il écrire après while, à la ligne 9 ?` + prog,
      opts: PYOPT(['C > C_seuil', 'C < C_seuil', 't < t12', 'C > C0 / 2'], 0,
        [null, 'Au départ, C = C0 est supérieure au seuil : avec cette condition, la boucle ne s\'exécuterait jamais et le programme afficherait 0.', 'La boucle s\'arrêterait au temps de demi-réaction, alors que la concentration est encore au-dessus du seuil.', 'La boucle s\'arrêterait quand la concentration atteint la moitié de C0, pas le seuil fixé pour la vanne.']),
      why: T`La boucle while répète les instructions tant que la condition est vraie. On doit avancer dans le temps tant que la concentration est encore au-dessus du seuil.`,
      okmsg: T`On avance dans le temps tant que C > C_seuil : la boucle s'arrête dès que la concentration passe sous le seuil.` };
    const def = OPT(['La durée au bout de laquelle l\'avancement atteint la moitié de sa valeur finale', 'La moitié de la durée totale de la réaction', 'La durée au bout de laquelle la réaction s\'arrête', 'La durée au bout de laquelle la vitesse double'], 0);
    return {
      story: T`Le circuit du réacteur a été désinfecté à l'eau oxygénée. Au contact du catalyseur, elle se décompose : 2 ${CH.H2O2}(aq) → 2 ${CH.H2O}(l) + ${CH.O2}(g). On ne peut rouvrir la vanne d'alimentation que lorsque la concentration [${CH.H2O2}] est passée sous ${Q(p.Cf, 2, 'mmol·L^{−1}')}. Le capteur a enregistré le début de la décomposition, puis la tempête l'a coupé.`,
      data: [T`La transformation suit une loi de vitesse d'ordre 1 : [${CH.H2O2}](*t*) = *C*_{0} × e^{−*k**t*}, et *k* × *t*_{1/2} = ln 2.`],
      fig,
      steps: [
        { kind: 'num', ask: T`Déterminez graphiquement le temps de demi-réaction *t*_{1/2}.`, unit: 'min', ans: p.th, tol: 0.06,
          errs: [{ v: p.th / Math.LN2, tol: 0.05, m: T`À cette date, la concentration a été divisée par e, pas par 2. Cherchez la date où [${CH.H2O2}] = \frac{*C*_{0}}{2}.` }, { v: 2 * p.th, tol: 0.05, m: T`À cette date, la concentration a été divisée par 4. Le temps de demi-réaction correspond à une division par 2.` }],
          okmsg: T`[${CH.H2O2}] passe de ${n(p.C0, 2)} à ${Q(p.C0 / 2, 2, 'mmol·L^{−1}')} en *t*_{1/2} ≈ ${Q(p.th, 2, 'min')}.` },
        { kind: 'num', ask: T`Calculez la constante de vitesse *k*, en min^{−1}.`, unit: 'min^{−1}', ans: k, tol: 0.06,
          errs: [{ v: 1 / p.th, tol: 0.05, m: T`Il manque ln 2 : *k* = \frac{ln 2}{*t*_{1/2}}.` }, { v: p.th / Math.LN2, tol: 0.05, m: T`Vous avez inversé la relation : *k* = \frac{ln 2}{*t*_{1/2}}.` }],
          okmsg: T`*k* = \frac{ln 2}{*t*_{1/2}} = ${Q(k, 3, 'min^{−1}')}.` },
        pyq,
        { kind: 'num', ask: T`Au bout de combien de minutes après le début de la décomposition pourra-t-on rouvrir la vanne ?`, unit: 'min', ans, tol: 0.06,
          errs: [{ v: p.th, tol: 0.06, m: T`C'est le temps de demi-réaction. La concentration vaut alors encore ${Q(p.C0 / 2, 2, 'mmol·L^{−1}')} : il faut attendre davantage.` }, { v: Math.log10(r) / k, tol: 0.05, m: T`Utilisez le logarithme népérien ln, réciproque de l'exponentielle, pas le logarithme décimal.` }],
          okmsg: T`*t* = \frac{1}{*k*} × ln(\frac{*C*_{0}}{*C*}) = ${Q(ans, 3, 'min')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`C'est la définition du cours. Pour un réactif totalement consommé, c'est aussi la durée au bout de laquelle sa concentration a été divisée par 2.`, ask: T`Qu'est-ce que le temps de demi-réaction *t*_{1/2} ?`, opts: def },
        { q: 0, kind: 'num', help: T`*C*_{0} = ${Q(p.C0, 2, 'mmol·L^{−1}')} se lit à *t* = 0.`, ask: T`Quelle concentration correspond à la moitié de la concentration initiale ?`, unit: 'mmol·L^{−1}', ans: p.C0 / 2, tol: 0.02 },
        { q: 0, kind: 'num', help: T`Sur la courbe, cherchez l'abscisse du point d'ordonnée ${Q(p.C0 / 2, 2, 'mmol·L^{−1}')}.`, ask: T`Lisez le temps de demi-réaction *t*_{1/2}.`, unit: 'min', ans: p.th, tol: 0.06 },
        { q: 1, kind: 'num', help: T`*k* × *t*_{1/2} = ln 2, donc *k* = \frac{ln 2}{*t*_{1/2}}.`, ask: T`Calculez *k*, en min^{−1}.`, unit: 'min^{−1}', ans: k, tol: 0.06 },
        Object.assign({ q: 2, help: T`Une boucle while répète son bloc tant que sa condition est vraie. Ici, on veut continuer tant que la vanne doit rester fermée.` }, pyq),
        { q: 3, kind: 'num', help: T`À la date cherchée, *C* = ${Q(p.Cf, 2, 'mmol·L^{−1}')} et e^{*k**t*} = \frac{*C*_{0}}{*C*}.`, ask: T`Calculez le rapport \frac{*C*_{0}}{*C*}.`, unit: '', ans: r, tol: 0.01 },
        { q: 3, kind: 'num', help: T`On prend le logarithme népérien : *k**t* = ln(\frac{*C*_{0}}{*C*}), donc *t* = \frac{1}{*k*} × ln(\frac{*C*_{0}}{*C*}).`, ask: T`Calculez la durée *t* avant la réouverture de la vanne.`, unit: 'min', ans, tol: 0.06 }
      ],
      hints: [T`Le temps de demi-réaction *t*_{1/2} est la durée au bout de laquelle la concentration du réactif a été divisée par 2. Pour une loi d'ordre 1, *k* = \frac{ln 2}{*t*_{1/2}}.`,
        T`[${CH.H2O2}] = *C*_{0} × e^{−*k**t*}, donc *t* = \frac{1}{*k*} × ln(\frac{*C*_{0}}{*C*}).`],
      sol: T`Sur le graphique, la concentration passe de ${n(p.C0, 2)} à ${Q(p.C0 / 2, 2, 'mmol·L^{−1}')} en *t*_{1/2} = ${Q(p.th, 2, 'min')}. Loi d'ordre 1 : *k* = \frac{ln 2}{*t*_{1/2}} = ${Q(k, 3, 'min^{−1}')}. De ${Q(p.Cf, 2, 'mmol·L^{−1}')} = *C*_{0} × e^{−*k**t*}, on tire *t* = \frac{1}{*k*} × ln(\frac{*C*_{0}}{*C*}) = \frac{1}{${n(k, 3)}} × ln(\frac{${n(p.C0, 2)}}{${n(p.Cf, 2)}}) = ${Q(ans, 3, 'min')}. Dans le programme, la boucle avance dans le temps tant que la vanne doit rester fermée : <code class="py">while C &gt; C_seuil:</code>`,
      keep: T`Temps de demi-réaction : durée au bout de laquelle l'avancement atteint la moitié de sa valeur finale. Loi d'ordre 1 : *v* = *k* × [A], [A] = [A]_{0} × e^{−*k**t*}, et *t*_{1/2} = \frac{ln 2}{*k*} ne dépend pas de la concentration initiale.` };
  } });

PZ.push({ id: '4B', mod: 3, dev: 'Bain de régénération', title: 'Sens d\'évolution du bain', icon: 'equi', th: 'M', notion: 'Quotient de réaction, sens d\'évolution',
  src: 'Adapté du bac 2025 Asie, jour 1, exercice 3 « Arôme de poire » (critère d\'évolution spontanée : expression du quotient de réaction, comparaison à la constante d\'équilibre, sens d\'évolution).',
  tip: 'Entraînez-vous à écrire un quotient de réaction, à le comparer à la constante d\'équilibre et à conclure sur le sens d\'évolution.',
  vars: [{ c: [10, 20, 20, 25] }, { c: [5.0, 10, 40, 50] }, { c: [10, 20, 50, 40] }],
  make(p) {
    const K = 10, [a, b, c, d] = p.c, Qr = c * d / (a * b), sens = Math.abs(Qr - K) < 1e-9 ? 2 : (Qr < K ? 0 : 1);
    const expr = OPT(['*Q*_{r} = \\frac{[HCOO^{−}] × [CH_{3}COOH]}{[HCOOH] × [CH_{3}COO^{−}]}', '*Q*_{r} = \\frac{[HCOOH] × [CH_{3}COO^{−}]}{[HCOO^{−}] × [CH_{3}COOH]}', '*Q*_{r} = \\frac{[HCOO^{−}] + [CH_{3}COOH]}{[HCOOH] + [CH_{3}COO^{−}]}', '*Q*_{r} = [HCOO^{−}] × [CH_{3}COOH]'], 0);
    const cmp = OPT(['*Q*_{r,i} &lt; *K*', '*Q*_{r,i} &gt; *K*', '*Q*_{r,i} = *K*'], sens);
    const sensO = OPT(['Sens direct : il se forme HCOO^{−} et CH_{3}COOH', 'Sens inverse : il se forme HCOOH et CH_{3}COO^{−}', 'Aucune évolution : le système est déjà à l\'équilibre'], sens);
    const concl = ['*Q*_{r,i} &lt; *K* : le système évolue spontanément dans le sens direct, jusqu\'à ce que *Q*_{r} atteigne *K*.',
      '*Q*_{r,i} &gt; *K* : le système évolue spontanément dans le sens inverse, jusqu\'à ce que *Q*_{r} redescende à *K*.',
      '*Q*_{r,i} = *K* : le système est déjà à l\'équilibre, sa composition n\'évolue plus.'][sens];
    return {
      story: T`Le catalyseur du réacteur de Sabatier se régénère dans un bain qui contient de l'acide méthanoïque, des ions éthanoate, des ions méthanoate et de l'acide éthanoïque. Pour régler le dosage, l'automate doit savoir dans quel sens ce mélange va évoluer.`,
      data: [
        T`HCOOH(aq) + CH_{3}COO^{−}(aq) ⇌ HCOO^{−}(aq) + CH_{3}COOH(aq), de constante d'équilibre *K* = 10 à la température du bain.`,
        T`Concentrations initiales, en mmol·L^{−1} : [HCOOH] = ${n(a, 2)} ; [CH_{3}COO^{−}] = ${n(b, 2)} ; [HCOO^{−}] = ${n(c, 2)} ; [CH_{3}COOH] = ${n(d, 2)}.`
      ],
      steps: [
        { kind: 'qcm', ask: T`Quelle est l'expression du quotient de réaction *Q*_{r} associé à cette équation ?`, opts: expr,
          why: T`Les concentrations des produits figurent au numérateur, celles des réactifs au dénominateur, chacune élevée à la puissance de son nombre stœchiométrique (ici 1).`,
          okmsg: T`Produits au numérateur, réactifs au dénominateur.` },
        { kind: 'num', ask: T`Calculez le quotient de réaction initial *Q*_{r,i}.`, unit: '', ans: Qr, tol: 0.02,
          errs: [{ v: 1 / Qr, m: T`Les produits de la réaction vont au numérateur, les réactifs au dénominateur.` }, { v: (c + d) / (a + b), m: T`Le quotient de réaction est un rapport de produits de concentrations, pas de sommes.` }],
          okmsg: T`*Q*_{r,i} = \frac{${n(c, 2)} × ${n(d, 2)}}{${n(a, 2)} × ${n(b, 2)}} = ${n(Qr, 2)}.` },
        { kind: 'qcm', ask: T`Dans quel sens le mélange évolue-t-il spontanément ?`, opts: sensO,
          why: T`*Q*_{r,i} = ${n(Qr, 2)} et *K* = 10. Le système évolue dans le sens qui rapproche *Q*_{r} de *K* : si *Q*_{r,i} &lt; *K*, *Q*_{r} doit augmenter, donc il se forme des produits.`,
          okmsg: tex(concl) }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Les produits (à droite de l'équation) au numérateur, les réactifs (à gauche) au dénominateur.`, ask: T`Quelle est l'expression de *Q*_{r} ?`, opts: expr },
        { q: 1, kind: 'num', help: T`Remplacez chaque concentration par sa valeur initiale : \frac{${n(c, 2)} × ${n(d, 2)}}{${n(a, 2)} × ${n(b, 2)}}. Les unités se simplifient.`, ask: T`Calculez *Q*_{r,i}.`, unit: '', ans: Qr, tol: 0.02 },
        { q: 2, kind: 'qcm', help: T`À l'équilibre, le quotient de réaction ne varie plus.`, ask: T`Que vaut le quotient de réaction quand le système a atteint l'équilibre ?`, opts: OPT(['La constante d\'équilibre *K*', '1', '0', 'Il dépend de la composition initiale'], 0) },
        { q: 2, kind: 'qcm', help: T`Comparez ${n(Qr, 2)} à *K* = 10.`, ask: T`Comment *Q*_{r,i} se situe-t-il par rapport à *K* ?`, opts: cmp },
        { q: 2, kind: 'qcm', help: T`Le système évolue de façon que *Q*_{r} se rapproche de *K*. Pour que *Q*_{r} augmente, il faut former des produits ; pour qu'il diminue, il faut former des réactifs.`, ask: T`Dans quel sens le mélange évolue-t-il spontanément ?`, opts: sensO }
      ],
      hints: [T`*Q*_{r} = \frac{[HCOO^{−}] × [CH_{3}COOH]}{[HCOOH] × [CH_{3}COO^{−}]} : les produits au numérateur, les réactifs au dénominateur.`,
        T`Comparez *Q*_{r,i} à *K*. Si *Q*_{r,i} &lt; *K*, le système évolue dans le sens direct. Si *Q*_{r,i} &gt; *K*, dans le sens inverse. Si *Q*_{r,i} = *K*, il est à l'équilibre.`],
      sol: T`*Q*_{r,i} = \frac{[HCOO^{−}] × [CH_{3}COOH]}{[HCOOH] × [CH_{3}COO^{−}]} = \frac{${n(c, 2)} × ${n(d, 2)}}{${n(a, 2)} × ${n(b, 2)}} = ${n(Qr, 2)}. ${concl}`,
      keep: T`Critère d'évolution : on compare le quotient de réaction *Q*_{r} à la constante d'équilibre *K*. Le système évolue dans le sens qui rapproche *Q*_{r} de *K* ; à l'équilibre, *Q*_{r} = *K*.` };
  } });

PZ.push({ id: '4C', mod: 3, dev: 'Réacteur de Sabatier', title: 'Rendement du réacteur', icon: 'yield', th: 'M', notion: 'Rendement d\'une synthèse',
  src: 'Adapté du bac 2025 Amérique du Nord, jour 1, exercice 1 « Étude d\'un vernis à ongles » (Q7 : rendement d\'une synthèse, l\'un des réactifs étant en excès).',
  tip: 'Refaites un calcul de rendement en identifiant d\'abord le réactif limitant.',
  vars: [{ nH: 600, m: 2.04 }, { nH: 800, m: 2.56 }, { nH: 500, m: 1.80 }],
  make(p) {
    const nmax = p.nH / 4, mg = nmax * 16.0, mmax = mg / 1000, ans = 100 * p.m / mmax;
    const rel = OPT(['*n*_{max}(' + CH.CH4 + ') = \\frac{*n*(' + CH.H2 + ')}{4}', '*n*_{max}(' + CH.CH4 + ') = 4 × *n*(' + CH.H2 + ')', '*n*_{max}(' + CH.CH4 + ') = *n*(' + CH.H2 + ')', '*n*_{max}(' + CH.CH4 + ') = \\frac{*n*(' + CH.H2 + ')}{2}'], 0);
    return {
      story: T`Le réacteur de Sabatier fabrique le méthane qui alimente la navette, à partir du dioxyde de carbone de l'atmosphère martienne. Pendant son dernier cycle, il a consommé ${p.nH} mol de dihydrogène, le dioxyde de carbone étant en excès, et le réservoir a reçu ${Q(p.m, 3, 'kg')} de méthane. L'ordinateur de bord refuse de programmer le plein tant qu'il ne connaît pas le rendement réel du réacteur.`,
      data: [T`${CH.CO2}(g) + 4 ${CH.H2}(g) → ${CH.CH4}(g) + 2 ${CH.H2O}(g).`, T`*M*(${CH.CH4}) = 16,0 g·mol^{−1}.`],
      steps: [
        { kind: 'qcm', ask: T`Le dioxyde de carbone est en excès. Quelle relation donne la quantité maximale de méthane que l'on pouvait obtenir ?`, opts: rel,
          why: T`D'après l'équation, il faut 4 moles de ${CH.H2} pour former 1 mole de ${CH.CH4}. Le dihydrogène étant limitant, *n*_{max}(${CH.CH4}) = \frac{*n*(${CH.H2})}{4}.`,
          okmsg: T`4 ${CH.H2} pour 1 ${CH.CH4} : *n*_{max} = \frac{*n*(${CH.H2})}{4}.` },
        { kind: 'num', ask: T`Calculez la masse maximale *m*_{max} de méthane attendue, en kilogrammes.`, unit: 'kg', ans: mmax, tol: 0.015,
          errs: [{ v: p.nH * 16 / 1000, m: T`Il faut 4 moles de dihydrogène pour former 1 mole de méthane : utilisez *n*_{max} = \frac{*n*(${CH.H2})}{4}.` }, { v: 4 * p.nH * 16 / 1000, m: T`Il se forme moins de méthane que de dihydrogène consommé : divisez par 4, ne multipliez pas.` }],
          okmsg: T`*m*_{max} = \frac{${p.nH}}{4} × 16,0 = ${Q(mg, 3, 'g')} = ${Q(mmax, 3, 'kg')}.` },
        { kind: 'num', ask: T`Calculez le rendement η du réacteur, en pourcentage.`, unit: '%', ans, tol: 0.015,
          errs: [{ v: ans / 4, m: T`Il faut 4 moles de dihydrogène pour former 1 mole de méthane.` }, { v: ans / 100, m: T`Exprimez le rendement en pourcentage.` }, { v: 1e4 / ans, m: T`Un rendement ne dépasse pas 100 % : c'est la masse obtenue divisée par la masse maximale.` }],
          okmsg: T`η = \frac{${n(p.m, 3)}}{${n(mmax, 3)}} = ${n(ans / 100, 2)}, soit ${n(ans, 2)} %.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Le réactif limitant est celui qui est entièrement consommé. Ici, le dioxyde de carbone est en excès.`, ask: T`Quel est le réactif limitant ?`, opts: OPT(['Le dihydrogène ' + CH.H2, 'Le dioxyde de carbone ' + CH.CO2], 0) },
        { q: 1, kind: 'num', help: T`D'après l'équation, 4 moles de ${CH.H2} donnent 1 mole de ${CH.CH4} : *n*_{max} = \frac{${p.nH}}{4}.`, ask: T`Calculez la quantité maximale de méthane *n*_{max}.`, unit: 'mol', ans: nmax, tol: 0.01 },
        { q: 1, kind: 'num', help: T`*m*_{max} = *n*_{max} × *M*(${CH.CH4}).`, ask: T`Calculez la masse maximale de méthane, en grammes.`, unit: 'g', ans: mg, tol: 0.01 },
        { q: 1, kind: 'num', help: T`1 kg = 1 000 g.`, ask: T`Convertissez cette masse en kilogrammes.`, unit: 'kg', ans: mmax, tol: 0.015 },
        { q: 2, kind: 'num', help: T`η = \frac{*m*_{obtenue}}{*m*_{max}}, puis × 100 pour un pourcentage.`, ask: T`Calculez le rendement η, en pourcentage.`, unit: '%', ans, tol: 0.015 }
      ],
      hints: [T`Le rendement est le rapport entre la quantité de produit obtenue et la quantité maximale attendue. Ici, le dihydrogène est le réactif limitant.`,
        T`*n*_{max}(${CH.CH4}) = \frac{*n*(${CH.H2})}{4}, puis *m*_{max} = *n*_{max} × *M*, puis η = \frac{*m*_{obtenue}}{*m*_{max}}.`],
      sol: T`Le dioxyde de carbone est en excès : le dihydrogène est limitant. D'après l'équation, *n*_{max}(${CH.CH4}) = \frac{${p.nH}}{4} = ${Q(nmax, 3, 'mol')}. *m*_{max} = *n*_{max} × *M* = ${n(nmax, 3)} × 16,0 = ${Q(mg, 3, 'g')} = ${Q(mmax, 3, 'kg')}. Rendement : η = \frac{${n(p.m, 3)}}{${n(mmax, 3)}} = ${n(ans / 100, 2)}, soit ${n(ans, 2)} %.`,
      keep: T`Rendement : η = \frac{quantité de produit obtenue}{quantité maximale attendue}. La quantité maximale se calcule à partir du réactif limitant et des nombres stœchiométriques.` };
  } });

PZ.push({ id: '4D', mod: 3, dev: 'Spectromètre infrarouge', title: 'Le fût sans étiquette', icon: 'ir', th: 'M', notion: 'Spectroscopie infrarouge',
  src: 'Adapté du bac 2025 Centres étrangers 1, jour 2, exercice 1 « Fabrication et aromatisation d\'un yaourt maison » (Q8 : identifier une molécule à partir de son spectre infrarouge et d\'une table de bandes).',
  tip: 'Entraînez-vous à identifier les groupes caractéristiques sur des spectres infrarouges à l\'aide d\'une table de bandes.',
  vars: [{ k: 0 }, { k: 1 }, { k: 2 }],
  make(p) {
    const bands = [
      [[2980, 45, 22], [1742, 16, 82], [1375, 14, 30], [1240, 28, 78], [1048, 20, 50]],
      [[3350, 190, 74], [2972, 42, 48], [1380, 18, 24], [1090, 22, 60], [1050, 20, 80], [880, 14, 30]],
      [[3000, 330, 70], [1712, 18, 85], [1412, 20, 38], [1292, 26, 62], [935, 28, 34]]
    ][p.k];
    const opts = [['éthanoate d\'éthyle', 'ester', 'CH_{3}–COO–CH_{2}–CH_{3}'], ['éthanol', 'alcool', 'CH_{3}–CH_{2}–OH'], ['acide éthanoïque', 'acide carboxylique', 'CH_{3}–COOH'], ['éthanamide', 'amide', 'CH_{3}–CO–NH_{2}']];
    const why = [
      [null, 'L\'éthanol n\'a pas de liaison C=O : il ne donnerait pas la bande forte à 1 742 cm^{−1}. Et sa liaison O–H produirait une bande large vers 3 300 cm^{−1}, absente ici.', 'Un acide carboxylique présenterait une bande très large entre 2 500 et 3 200 cm^{−1}, due à sa liaison O–H. Sa bande C=O serait aussi plus basse, vers 1 710 cm^{−1}.', 'Un amide présenterait des bandes N–H entre 3 100 et 3 500 cm^{−1}, et sa bande C=O serait vers 1 670 cm^{−1}.'],
      ['Un ester présenterait une bande forte et fine vers 1 740 cm^{−1}, due à sa liaison C=O : elle est absente de ce spectre.', null, 'Un acide carboxylique présenterait une bande C=O forte vers 1 710 cm^{−1} : elle est absente. Et sa bande O–H serait encore plus large, entre 2 500 et 3 200 cm^{−1}.', 'Un amide présenterait une bande C=O forte vers 1 670 cm^{−1} : elle est absente de ce spectre.'],
      ['Un ester n\'a pas de liaison O–H : il ne donnerait pas la bande très large entre 2 500 et 3 200 cm^{−1}. Sa bande C=O serait vers 1 740 cm^{−1}.', 'L\'éthanol n\'a pas de liaison C=O : il ne donnerait pas la bande forte à 1 712 cm^{−1}.', null, 'Un amide présenterait une bande C=O plus basse, vers 1 670 cm^{−1}, et des bandes N–H plus fines que cette bande très large.']
    ];
    const sol = [
      'Aucune bande au-dessus de 3 100 cm^{−1} : pas de liaison O–H ni N–H. Une bande forte et fine à 1 742 cm^{−1} : liaison C=O d\'un ester. Une bande forte à 1 240 cm^{−1} : liaison C–O. Le fût contient l\'éthanoate d\'éthyle : c\'est le solvant recherché.',
      'Une bande forte et large centrée sur 3 350 cm^{−1} : liaison O–H d\'un alcool. Aucune bande forte entre 1 650 et 1 750 cm^{−1} : pas de liaison C=O. Le fût contient de l\'éthanol. Ce n\'est pas le solvant recherché : le pupitre l\'écarte et lance l\'analyse du fût suivant.',
      'Une bande très large entre 2 500 et 3 200 cm^{−1} : liaison O–H d\'un acide carboxylique. Une bande forte à 1 712 cm^{−1} : liaison C=O d\'un acide. Le fût contient de l\'acide éthanoïque. Ce n\'est pas le solvant recherché : le pupitre l\'écarte et lance l\'analyse du fût suivant.'
    ][p.k];
    const oh = OPT(['Non : aucune bande large au-dessus de 2 500 cm^{−1}, donc ni liaison O–H ni liaison N–H', 'Oui : une bande forte et large vers 3 350 cm^{−1}, liaison O–H d\'un alcool', 'Oui : une bande très large entre 2 500 et 3 200 cm^{−1}, liaison O–H d\'un acide carboxylique'], p.k);
    const co = OPT(['Oui, vers 1 740 cm^{−1} : liaison C=O d\'un ester', 'Non : aucune bande forte entre 1 650 et 1 750 cm^{−1}', 'Oui, vers 1 710 cm^{−1} : liaison C=O d\'un acide carboxylique', 'Oui, vers 1 670 cm^{−1} : liaison C=O d\'un amide'], p.k);
    const species = opts.map((o, i) => ({ t: T`${o[0]} (${o[1]}), ${o[2]}`, ok: i === p.k, why: i === p.k ? null : tex(why[p.k][i]) }));
    return {
      story: T`La tempête a arraché les étiquettes de trois fûts du laboratoire. L'un d'eux contient le solvant qui sert à nettoyer les injecteurs de la navette, l'éthanoate d'éthyle. Le spectromètre infrarouge vient d'analyser le premier fût.`,
      data: [
        T`Liaison O–H d'un alcool : 3 200 à 3 400 cm^{−1}, bande forte et large.`,
        T`Liaison O–H d'un acide carboxylique : 2 500 à 3 200 cm^{−1}, bande forte et très large.`,
        T`Liaison N–H : 3 100 à 3 500 cm^{−1}, bande moyenne.`,
        T`Liaison C–H : 2 800 à 3 000 cm^{−1}.`,
        T`Liaison C=O, bande forte et fine : 1 735 à 1 750 cm^{−1} pour un ester, 1 700 à 1 725 cm^{−1} pour un acide carboxylique, 1 650 à 1 690 cm^{−1} pour un amide.`,
        T`Liaison C–O : 1 050 à 1 300 cm^{−1}.`
      ],
      fig: { kind: 'ir', bands },
      steps: [
        { kind: 'qcm', ask: T`Le spectre présente-t-il une bande large au-dessus de 2 500 cm^{−1} ? Que signale-t-elle ?`, opts: oh,
          why: T`Regardez la région au-dessus de 2 500 cm^{−1}, à gauche du spectre : les bandes fines vers 2 900 cm^{−1} sont dues aux liaisons C–H, elles ne comptent pas. Une bande large signale une liaison O–H ; sa position et sa largeur disent si c'est un alcool ou un acide.`,
          okmsg: tex(['Pas de bande large : ni O–H ni N–H.', 'Bande large vers 3 350 cm^{−1} : O–H d\'un alcool.', 'Bande très large de 2 500 à 3 200 cm^{−1} : O–H d\'un acide carboxylique.'][p.k]) },
        { kind: 'qcm', ask: T`Le spectre présente-t-il une bande forte et fine de liaison C=O ? Si oui, à quel nombre d'onde ?`, opts: co,
          why: T`Cherchez une bande forte et fine entre 1 650 et 1 750 cm^{−1}, et lisez précisément sa position : elle distingue un ester, un acide et un amide.`,
          okmsg: tex(['Bande C=O à 1 742 cm^{−1} : ester.', 'Pas de bande C=O.', 'Bande C=O à 1 712 cm^{−1} : acide carboxylique.'][p.k]) },
        { kind: 'qcm', ask: T`Quelle espèce ce fût contient-il ?`, opts: species, okmsg: tex(sol) }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Chaque liaison absorbe le rayonnement infrarouge dans un domaine de nombres d'onde caractéristique.`, ask: T`Que signale une bande d'absorption sur un spectre infrarouge ?`, opts: OPT(['La présence d\'un type de liaison dans la molécule', 'La masse de la molécule', 'La couleur de l\'espèce', 'La concentration de l\'espèce'], 0) },
        { q: 0, kind: 'qcm', help: T`Lisez la table des données : quelles liaisons donnent une bande large au-dessus de 2 500 cm^{−1} ?`, ask: T`Quelle liaison donne une bande forte et large au-dessus de 2 500 cm^{−1} ?`, opts: OPT(['La liaison O–H', 'La liaison C=O', 'La liaison C–O', 'La liaison C–H'], 0) },
        { q: 0, kind: 'qcm', help: T`Ignorez les bandes fines vers 2 900 cm^{−1} (liaisons C–H). Comparez la position et la largeur de la bande aux données.`, ask: T`Ce spectre présente-t-il une bande large au-dessus de 2 500 cm^{−1} ?`, opts: oh },
        { q: 1, kind: 'qcm', help: T`Cherchez une bande forte et fine entre 1 650 et 1 750 cm^{−1} et lisez sa position au trait près.`, ask: T`Ce spectre présente-t-il une bande C=O ?`, opts: co },
        { q: 2, kind: 'qcm', help: T`Rassemblez vos deux observations et comparez aux groupes caractéristiques des quatre espèces.`, ask: T`Quelle espèce ce fût contient-il ?`, opts: species }
      ],
      hints: [T`Regardez d'abord au-dessus de 2 500 cm^{−1} : y a-t-il une bande large, signe d'une liaison O–H ou N–H ?`,
        T`Cherchez ensuite une bande forte et fine entre 1 650 et 1 750 cm^{−1}, signe d'une liaison C=O, et lisez précisément sa position.`],
      sol: tex(sol),
      keep: T`En spectroscopie infrarouge, chaque bande d'absorption signale une liaison. On identifie les groupes caractéristiques en comparant le nombre d'onde des bandes à une table : bande O–H large au-dessus de 2 500 cm^{−1}, bande C=O forte et fine vers 1 700 cm^{−1}.` };
  } });

PZ.push({ id: '4E', mod: 3, dev: 'Poste de rinçage', title: 'Le bidon sans étiquette', icon: 'acid', th: 'M', notion: 'Acide fort, acide faible',
  src: 'Adapté du bac 2022 Métropole (septembre), jour 1, exercice 1 « L\'acide méthanoïque » (partie 1 : taux d\'avancement final de la réaction d\'un acide avec l\'eau, caractère fort ou faible de l\'acide).',
  tip: 'Revoyez la distinction entre acide fort et acide faible, et le calcul du taux d\'avancement final.',
  vars: [{ c: 1.0e-2, pH: 3.4 }, { c: 5.0e-2, pH: 3.0 }, { c: 1.0e-1, pH: 2.9 }],
  make(p) {
    const h = Math.pow(10, -p.pH), tau = h / p.c, ans = 100 * tau, pHf = -Math.log10(p.c);
    const force = OPT(['Faible : la réaction avec l\'eau est limitée, c\'est l\'acide éthanoïque, utilisable pour le rinçage', 'Fort : la réaction avec l\'eau est totale, c\'est l\'acide chlorhydrique', 'Fort, car le pH est inférieur à 7'], 0);
    return {
      story: T`Un bidon d'acide a perdu son étiquette. Si c'est de l'acide chlorhydrique, un acide fort, il détruira le catalyseur. Si c'est de l'acide éthanoïque, un acide faible, on peut s'en servir pour le rinçage. Avec le contenu du bidon, on prépare une solution de concentration apportée *c* = ${sci(p.c, 2)} mol·L^{−1} : le pH-mètre indique ${fx(p.pH, 1)}.`,
      data: [T`AH(aq) + ${CH.H2O}(l) ⇌ A^{−}(aq) + ${CH.H3O}(aq).`, T`[${CH.H3O}] = *c*° × 10^{−pH}, avec *c*° = 1 mol·L^{−1}.`, T`Taux d'avancement final : τ = \frac{*x*_{f}}{*x*_{max}}.`],
      steps: [
        { kind: 'num', ask: T`Calculez la concentration finale en ions oxonium [${CH.H3O}]_{f}, en mol·L^{−1}.`, unit: 'mol·L^{−1}', ans: h, tol: 0.03,
          errs: [{ v: p.pH, m: T`C'est le pH. [${CH.H3O}] = 10^{−pH}.` }],
          okmsg: T`[${CH.H3O}]_{f} = 10^{−${fx(p.pH, 1)}} = ${sci(h, 3)} mol·L^{−1}.` },
        { kind: 'num', ask: T`Calculez le taux d'avancement final τ de la réaction de cet acide avec l'eau, en pourcentage.`, unit: '%', ans, tol: 0.04,
          errs: [{ v: tau, m: T`Exprimez le taux d'avancement en pourcentage.` }, { v: h, m: T`C'est la concentration [${CH.H3O}]_{f}, en mol·L^{−1}. Divisez-la par *c*.` }, { v: 100 * p.c / h, m: T`Vous avez inversé le rapport : τ = \frac{[${CH.H3O}]_{f}}{*c*}, qui ne dépasse pas 100 %.` }],
          okmsg: T`τ = \frac{[${CH.H3O}]_{f}}{*c*} = \frac{${sci(h, 3)}}{${sci(p.c, 2)}} = ${n(ans, 2)} %.` },
        { kind: 'qcm', ask: T`L'acide du bidon est-il fort ou faible ?`, opts: force,
          why: T`τ = ${n(ans, 2)} %, très inférieur à 100 % : la réaction avec l'eau est limitée. Un pH inférieur à 7 indique seulement une solution acide. Avec un acide fort de même concentration, on mesurerait pH = ${fx(pHf, 1)}.`,
          okmsg: T`τ ≪ 100 % : réaction limitée, acide faible. Le bidon contient de l'acide éthanoïque.` }
      ],
      guide: [
        { q: 0, kind: 'num', help: T`[${CH.H3O}]_{f} = 10^{−pH} = 10^{−${fx(p.pH, 1)}}.`, ask: T`Calculez [${CH.H3O}]_{f}, en mol·L^{−1}.`, unit: 'mol·L^{−1}', ans: h, tol: 0.03 },
        { q: 1, kind: 'num', help: T`τ = \frac{*x*_{f}}{*x*_{max}} = \frac{[${CH.H3O}]_{f} × *V*}{*c* × *V*} = \frac{[${CH.H3O}]_{f}}{*c*}.`, ask: T`Calculez le taux d'avancement final τ, sous forme décimale.`, unit: '', ans: tau, tol: 0.04 },
        { q: 1, kind: 'num', help: T`Multipliez par 100.`, ask: T`Exprimez τ en pourcentage.`, unit: '%', ans, tol: 0.04 },
        { q: 2, kind: 'qcm', help: T`C'est la définition du cours.`, ask: T`Qu'est-ce qu'un acide fort ?`, opts: OPT(['Un acide dont la réaction avec l\'eau est totale', 'Un acide dont la solution a un pH inférieur à 7', 'Un acide très concentré', 'Un acide qui ne réagit pas avec l\'eau'], 0) },
        { q: 2, kind: 'num', help: T`Si la réaction était totale, chaque molécule d'acide formerait un ion ${CH.H3O} : on aurait [${CH.H3O}] = *c*, donc pH = −log *c*.`, ask: T`Quel pH mesurerait-on si l'acide était fort ?`, unit: '', ans: pHf, tolAbs: 0.05 },
        { q: 2, kind: 'qcm', help: T`Un acide est fort si τ = 100 %, faible si τ &lt; 100 %.`, ask: T`L'acide du bidon est-il fort ou faible ?`, opts: force }
      ],
      hints: [T`Le taux d'avancement final est le rapport τ = \frac{*x*_{f}}{*x*_{max}}. Ici, *x*_{f} = [${CH.H3O}]_{f} × *V* et *x*_{max} = *c* × *V*.`,
        T`τ = \frac{[${CH.H3O}]_{f}}{*c*} = \frac{10^{−pH}}{*c*}. Un acide fort réagit totalement avec l'eau (τ = 100 %).`],
      sol: T`[${CH.H3O}]_{f} = 10^{−${fx(p.pH, 1)}} = ${sci(h, 3)} mol·L^{−1}. τ = \frac{[${CH.H3O}]_{f}}{*c*} = \frac{${sci(h, 3)}}{${sci(p.c, 2)}} = ${n(tau, 2)}, soit ${n(ans, 2)} %. Le taux d'avancement est très inférieur à 100 % : la réaction avec l'eau est très limitée, l'acide est faible. Le bidon contient de l'acide éthanoïque, utilisable pour le rinçage. Avec un acide fort de même concentration, on aurait mesuré pH = ${fx(pHf, 1)}.`,
      keep: T`Un acide est fort si sa réaction avec l'eau est totale : τ = 1 et pH = −log *c*. Il est faible si elle est limitée : τ &lt; 1. Taux d'avancement final : τ = \frac{*x*_{f}}{*x*_{max}}.` };
  } });

/* ================= Module 5 : Habitat Fourier (version bac, avec mode guidé) ================= */

PZ.push({ id: '5A', mod: 4, dev: 'Chauffage de secours', title: 'Pertes par la paroi', icon: 'wall', th: 'E', notion: 'Flux et résistance thermiques',
  src: 'Adapté du bac 2025 Asie, jour 1, exercice 1 « Installation sanitaire » (Q1 à Q3 : mode de transfert thermique, résistance thermique d\'un isolant, flux thermique à travers l\'isolant).',
  tip: 'Refaites un calcul de flux thermique en étant attentifs au signe de l\'écart de température et aux unités.',
  vars: [{ S: 120, e: 15, lam: 0.020, Ti: 20, Te: -60 }, { S: 90, e: 10, lam: 0.025, Ti: 18, Te: -72 }, { S: 150, e: 20, lam: 0.020, Ti: 20, Te: -55 }],
  make(p) {
    const em = p.e / 100, Rth = em / (p.lam * p.S), dT = p.Ti - p.Te, ans = dT / Rth;
    const mode = OPT(['Par conduction, à travers la matière immobile de l\'isolant', 'Par convection, grâce à un déplacement de matière', 'Par rayonnement uniquement', 'Aucun transfert : un isolant arrête toute l\'énergie'], 0);
    return {
      story: T`Pour régler le chauffage de secours, il faut connaître la puissance que l'habitat perd à travers sa paroi. Elle a une surface totale *S* = ${p.S} m^{2} et se compose d'un isolant d'épaisseur *e* = ${p.e} cm, de conductivité thermique λ = ${fx(p.lam, 3)} W·m^{−1}·K^{−1}. Il fait ${p.Ti} °C à l'intérieur et ${neg(p.Te)} °C dehors. Le chauffage doit compenser exactement ces pertes.`,
      data: [T`Résistance thermique d'une paroi plane : *R*_{th} = \frac{*e*}{λ × *S*}, avec *e* en mètres.`, T`Flux thermique à travers la paroi : Φ = \frac{θ_{int} − θ_{ext}}{*R*_{th}}.`],
      steps: [
        { kind: 'qcm', ask: T`Par quel mode de transfert thermique l'énergie traverse-t-elle l'isolant de la paroi ?`, opts: mode,
          why: T`Dans un solide, l'énergie se transmet de proche en proche par l'agitation des particules, sans déplacement de matière : c'est la conduction. Un isolant ne l'arrête pas, il la ralentit.`,
          okmsg: T`Conduction : transfert de proche en proche, sans déplacement de matière.` },
        { kind: 'num', ask: T`Calculez la résistance thermique *R*_{th} de la paroi.`, unit: 'K·W^{−1}', ans: Rth, tol: 0.015,
          errs: [{ v: p.lam * p.S / em, m: T`Vous avez inversé la relation : *R*_{th} = \frac{*e*}{λ × *S*}. Une paroi plus épaisse isole mieux.` }],
          okmsg: T`*R*_{th} = \frac{${fx(em, 2)}}{${fx(p.lam, 3)} × ${p.S}} = ${Q(Rth, 3, 'K·W^{−1}')}.` },
        { kind: 'num', ask: T`Calculez le flux thermique Φ qui traverse la paroi : c'est la puissance que le chauffage doit fournir.`, unit: 'W', ans, tol: 0.015,
          errs: [{ v: (Math.abs(p.Te) - Math.abs(p.Ti)) / Rth, m: T`Attention au signe : l'écart de température vaut ${p.Ti} − (${neg(p.Te)}) = ${dT} K.` }, { v: dT * Rth, m: T`Φ = \frac{Δθ}{*R*_{th}} : on divise par la résistance thermique, on ne multiplie pas.` }],
          okmsg: T`Φ = \frac{${dT}}{${n(Rth, 3)}} = ${Q(ans, 3, 'W')}, soit ${Q(ans / 1000, 3, 'kW')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Un transfert thermique spontané se fait toujours du corps le plus chaud vers le plus froid.`, ask: T`Dans quel sens se fait le transfert thermique à travers la paroi ?`, opts: OPT(['De l\'intérieur vers l\'extérieur', 'De l\'extérieur vers l\'intérieur', 'Il n\'y a pas de transfert'], 0) },
        { q: 0, kind: 'qcm', help: T`Dans un solide, il n'y a pas de déplacement de matière.`, ask: T`Par quel mode l'énergie traverse-t-elle l'isolant ?`, opts: mode },
        { q: 1, kind: 'num', help: T`1 cm = 10^{−2} m.`, ask: T`Convertissez l'épaisseur *e* en mètres.`, unit: 'm', ans: em, tol: 0.01 },
        { q: 1, kind: 'num', help: T`*R*_{th} = \frac{*e*}{λ × *S*} = \frac{${fx(em, 2)}}{${fx(p.lam, 3)} × ${p.S}}.`, ask: T`Calculez *R*_{th}.`, unit: 'K·W^{−1}', ans: Rth, tol: 0.015 },
        { q: 2, kind: 'num', help: T`Δθ = θ_{int} − θ_{ext} = ${p.Ti} − (${neg(p.Te)}). Un écart de température a la même valeur en °C et en K.`, ask: T`Calculez l'écart de température Δθ.`, unit: 'K', ans: dT, tolAbs: 0.4 },
        { q: 2, kind: 'num', help: T`Φ = \frac{Δθ}{*R*_{th}}.`, ask: T`Calculez le flux thermique Φ.`, unit: 'W', ans, tol: 0.015 }
      ],
      hints: [T`Le transfert thermique se fait du chaud vers le froid, par conduction à travers l'isolant. L'écart de température vaut θ_{int} − θ_{ext} = ${p.Ti} − (${neg(p.Te)}) = ${dT} K.`,
        T`*R*_{th} = \frac{${fx(em, 2)}}{${fx(p.lam, 3)} × ${p.S}}, avec *e* en mètres. Ensuite Φ = \frac{${dT}}{*R*_{th}}.`],
      sol: T`L'énergie traverse l'isolant par conduction, de l'intérieur (chaud) vers l'extérieur (froid). *R*_{th} = \frac{*e*}{λ × *S*} = \frac{${fx(em, 2)}}{${fx(p.lam, 3)} × ${p.S}} = ${Q(Rth, 3, 'K·W^{−1}')}. Écart de température : ${p.Ti} − (${neg(p.Te)}) = ${dT} K. Φ = \frac{${dT}}{${n(Rth, 3)}} = ${Q(ans, 3, 'W')}, soit ${Q(ans / 1000, 3, 'kW')} : c'est la puissance que le chauffage doit fournir.`,
      keep: T`Flux thermique à travers une paroi : Φ = \frac{Δθ}{*R*_{th}}, en watts, avec *R*_{th} = \frac{*e*}{λ × *S*}. Plus la résistance thermique est grande, meilleure est l'isolation. Un écart de température a la même valeur en degrés Celsius et en kelvins.` };
  } });

PZ.push({ id: '5B', mod: 4, dev: 'Conduites d\'eau', title: 'Compte à rebours du gel', icon: 'cool', th: 'E', notion: 'Loi de Newton (refroidissement)',
  src: 'Adapté du bac 2022 Métropole, jour 1, exercice B « Refroidissement d\'un fer à cheval » (loi phénoménologique de Newton : solution de l\'équation différentielle, exploitation pour déterminer une durée).',
  tip: 'Entraînez-vous à vérifier qu\'une fonction est solution d\'une équation différentielle, puis à isoler une durée dans une exponentielle.',
  vars: [{ T0: 20, Te: -60, tau: 5.0, Tc: 0 }, { T0: 22, Te: -70, tau: 4.0, Tc: 5 }, { T0: 18, Te: -55, tau: 6.0, Tc: 0 }],
  make(p) {
    const r = (p.Tc - p.Te) / (p.T0 - p.Te), L = Math.log(1 / r), th = p.tau * L, ans = th * 60;
    const solq = OPT(['θ(*t*) = θ_{ext} + (θ_{0} − θ_{ext}) × e^{−*t*/τ}', 'θ(*t*) = θ_{0} × e^{−*t*/τ}', 'θ(*t*) = θ_{ext} + (θ_{0} − θ_{ext}) × (1 − e^{−*t*/τ})', 'θ(*t*) = θ_{0} + (θ_{ext} − θ_{0}) × e^{−*t*/τ}'], 0);
    return {
      story: T`Le chauffage principal est coupé. La température θ de l'air de l'habitat se met à baisser, et les conduites d'eau ${p.Tc === 0 ? 'gèlent à 0 °C' : 'doivent rester au-dessus de 5 °C'}. Il faut savoir de combien de temps on dispose pour rétablir le chauffage.`,
      data: [
        T`Loi de Newton : la température de l'air vérifie \frac{dθ}{d*t*} = −\frac{θ − θ_{ext}}{τ}.`,
        T`θ_{0} = ${p.T0} °C (au moment de la coupure) ; θ_{ext} = ${neg(p.Te)} °C ; τ = ${Q(p.tau, 2, 'h')}.`
      ],
      fig: { kind: 'svg', html: FIG.cooling },
      steps: [
        { kind: 'qcm', ask: T`Quelle fonction est solution de l'équation différentielle, avec θ(0) = θ_{0} ?`, opts: solq,
          why: T`En dérivant θ_{ext} + (θ_{0} − θ_{ext}) e^{−*t*/τ}, on obtient −\frac{1}{τ}(θ_{0} − θ_{ext}) e^{−*t*/τ} = −\frac{θ − θ_{ext}}{τ}. Et à *t* = 0, e^{0} = 1 donne bien θ_{0}. La température tend vers θ_{ext}.`,
          okmsg: T`Elle vérifie l'équation, vaut θ_{0} à *t* = 0 et tend vers θ_{ext}.` },
        { kind: 'num', ask: T`À la date cherchée, θ = ${p.Tc} °C. Calculez le rapport \frac{θ − θ_{ext}}{θ_{0} − θ_{ext}}, égal à e^{−*t*/τ}.`, unit: '', ans: r, tol: 0.01,
          errs: [{ v: 1 / r, m: T`Le rapport est inversé : l'écart de température diminue, donc e^{−*t*/τ} est inférieur à 1.` }],
          okmsg: T`e^{−*t*/τ} = \frac{${p.Tc} − (${neg(p.Te)})}{${p.T0} − (${neg(p.Te)})} = \frac{${p.Tc - p.Te}}{${p.T0 - p.Te}} = ${n(r, 3)}.` },
        { kind: 'num', ask: T`Au bout de combien de minutes la température de l'air atteint-elle ${p.Tc} °C ?`, unit: 'min', ans, tol: 0.02,
          errs: [
            { v: p.tau * (p.T0 - p.Tc) / (p.T0 - p.Te) * 60, m: T`La température ne baisse pas à vitesse constante : la loi est exponentielle, pas linéaire.` },
            { v: th, m: T`Votre valeur est en heures : multipliez par 60.` },
            { v: p.tau * Math.log10(1 / r) * 60, m: T`Utilisez le logarithme népérien ln, réciproque de l'exponentielle, pas le logarithme décimal.` }
          ],
          okmsg: T`*t* = τ × ln(\frac{${p.T0 - p.Te}}{${p.Tc - p.Te}}) = ${Q(th, 3, 'h')}, soit ${Q(ans, 3, 'min')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Quand la température de l'air atteint θ_{ext}, \frac{dθ}{d*t*} s'annule : elle n'évolue plus.`, ask: T`Vers quelle température tend l'air de l'habitat si on attend très longtemps ?`, opts: OPT(['θ_{ext}', '0 °C', 'θ_{0}', '\\frac{θ_{0} + θ_{ext}}{2}'], 0) },
        { q: 0, kind: 'qcm', help: T`La solution doit valoir θ_{0} à *t* = 0 (e^{0} = 1) et tendre vers θ_{ext}.`, ask: T`Quelle fonction est solution de l'équation différentielle ?`, opts: solq },
        { q: 1, kind: 'num', help: T`θ_{ext} + (θ_{0} − θ_{ext}) e^{−*t*/τ} = ${p.Tc}, donc e^{−*t*/τ} = \frac{${p.Tc} − (${neg(p.Te)})}{${p.T0} − (${neg(p.Te)})}.`, ask: T`Calculez e^{−*t*/τ} à la date cherchée.`, unit: '', ans: r, tol: 0.01 },
        { q: 2, kind: 'num', help: T`On prend le logarithme népérien : −\frac{*t*}{τ} = ln(${n(r, 3)}), donc \frac{*t*}{τ} = ln(\frac{1}{${n(r, 3)}}).`, ask: T`Calculez \frac{*t*}{τ}.`, unit: '', ans: L, tol: 0.015 },
        { q: 2, kind: 'num', help: T`*t* = τ × ${n(L, 3)}, avec τ = ${Q(p.tau, 2, 'h')}.`, ask: T`Calculez *t*, en heures.`, unit: 'h', ans: th, tol: 0.02 },
        { q: 2, kind: 'num', help: T`1 h = 60 min.`, ask: T`Convertissez *t* en minutes.`, unit: 'min', ans, tol: 0.02 }
      ],
      hints: [T`La solution est θ(*t*) = θ_{ext} + (θ_{0} − θ_{ext}) × e^{−*t*/τ}. Écrivez θ(*t*) = ${p.Tc} °C et isolez l'exponentielle.`,
        T`*t* = τ × ln(\frac{θ_{0} − θ_{ext}}{θ − θ_{ext}}) = ${n(p.tau, 2)} × ln(\frac{${p.T0 - p.Te}}{${p.Tc - p.Te}}), en heures.`],
      sol: T`La fonction θ(*t*) = θ_{ext} + (θ_{0} − θ_{ext}) × e^{−*t*/τ} vérifie l'équation différentielle et vaut θ_{0} à *t* = 0. θ(*t*) = ${p.Tc} °C donne e^{−*t*/τ} = \frac{${p.Tc} − (${neg(p.Te)})}{${p.T0} − (${neg(p.Te)})} = \frac{${p.Tc - p.Te}}{${p.T0 - p.Te}} = ${n(r, 3)}. Donc *t* = τ × ln(\frac{${p.T0 - p.Te}}{${p.Tc - p.Te}}) = ${n(p.tau, 2)} × ${n(L, 3)} = ${Q(th, 3, 'h')}, soit ${Q(ans, 3, 'min')}.`,
      keep: T`Loi de Newton : \frac{dθ}{d*t*} = −\frac{θ − θ_{ext}}{τ}, de solution θ(*t*) = θ_{ext} + (θ_{0} − θ_{ext}) e^{−*t*/τ}. L'écart avec le milieu extérieur décroît exponentiellement : c'est la même forme que la charge d'un condensateur ou la décroissance radioactive.` };
  } });

PZ.push({ id: '5C', mod: 4, dev: 'Radiateurs', title: 'Remise en température', icon: 'heat', th: 'E', notion: 'Premier principe, capacité thermique',
  src: 'Adapté du bac 2024 Métropole (septembre), jour 1, exercice 3 « Étude d\'une bouteille isotherme » (Q4 à Q6 : premier principe appliqué à un système, variation d\'énergie interne et capacité thermique).',
  tip: 'Refaites un bilan d\'énergie : système, transferts, variation d\'énergie interne, puis durée à partir de la puissance.',
  vars: [{ V: 300, T1: 5, T2: 20, P: 3.0 }, { V: 240, T1: 2, T2: 20, P: 2.4 }, { V: 400, T1: 8, T2: 21, P: 4.0 }],
  make(p) {
    const m = 1.2 * p.V, dT = p.T2 - p.T1, Qj = m * 1000 * dT, Pw = p.P * 1000, dt = Qj / Pw, ans = dt / 60;
    const pp = OPT(['Δ*U* = *Q* : l\'air ne reçoit pas de travail, seulement un transfert thermique', 'Δ*U* = 0 : l\'énergie se conserve', 'Δ*U* = *W* : les radiateurs fournissent un travail', 'Δ*U* = *Q* − *P*'], 0);
    return {
      story: T`Le chauffage est rétabli, mais l'air de l'habitat est tombé à ${p.T1} °C. Le volume d'air à réchauffer est *V* = ${p.V} m^{3} et les radiateurs fournissent une puissance *P* = ${Q(p.P, 2, 'kW')}. On néglige les pertes pendant le réchauffage. Le pupitre doit afficher le temps restant avant le retour à ${p.T2} °C.`,
      data: [T`Masse volumique de l'air : ρ = 1,2 kg·m^{−3}.`, T`Capacité thermique massique de l'air : *c* = 1,0 × 10^{3} J·kg^{−1}·K^{−1}.`, T`Premier principe : Δ*U* = *W* + *Q*. Pour un système dont la température varie de Δθ sans changer d'état : Δ*U* = *m* × *c* × Δθ.`],
      steps: [
        { kind: 'qcm', ask: T`Le système est l'air de l'habitat. Comment s'écrit le premier principe pour ce réchauffage ?`, opts: pp,
          why: T`Les radiateurs chauffent l'air : c'est un transfert thermique *Q*, pas un travail. Avec *W* = 0, le premier principe donne Δ*U* = *Q*.`,
          okmsg: T`*W* = 0 : Δ*U* = *Q* = *m* × *c* × Δθ.` },
        { kind: 'num', ask: T`Calculez l'énergie *Q* que les radiateurs doivent fournir à l'air.`, unit: 'J', ans: Qj, tol: 0.015,
          errs: [{ v: p.V * 1000 * dT, m: T`Il faut la masse d'air, pas son volume : *m* = ρ × *V*.` }, { v: m * 1000 * p.T2, m: T`C'est la variation de température qui compte : Δθ = ${p.T2} − ${p.T1} = ${dT} K.` }],
          okmsg: T`*Q* = *m* × *c* × Δθ = ${n(m, 3)} × 1,0 × 10^{3} × ${dT} = ${Q(Qj, 3, 'J')}.` },
        { kind: 'num', ask: T`Combien de minutes faut-il pour ramener l'air à ${p.T2} °C ?`, unit: 'min', ans, tol: 0.015,
          errs: [
            { v: p.V * 1000 * dT / Pw / 60, m: T`Il faut la masse d'air, pas son volume : *m* = ρ × *V*.` },
            { v: dt, m: T`Votre valeur est en secondes : divisez par 60.` },
            { v: m * 1000 * p.T2 / Pw / 60, m: T`C'est la variation de température qui compte : Δθ = ${p.T2} − ${p.T1} = ${dT} K.` },
            { v: m * 1000 * (p.T2 + 273) / Pw / 60, m: T`C'est la variation de température qui compte : Δθ = ${p.T2} − ${p.T1} = ${dT} K.` }
          ],
          okmsg: T`Δ*t* = \frac{*Q*}{*P*} = ${Q(dt, 3, 's')}, soit ${Q(ans, 3, 'min')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Aucune pièce mobile ne pousse l'air : il n'y a pas de travail. Les radiateurs le chauffent par transfert thermique.`, ask: T`Comment s'écrit le premier principe pour l'air de l'habitat ?`, opts: pp },
        { q: 1, kind: 'num', help: T`*m* = ρ × *V* = 1,2 × ${p.V}.`, ask: T`Calculez la masse d'air *m*.`, unit: 'kg', ans: m, tol: 0.01 },
        { q: 1, kind: 'num', help: T`Δθ = θ_{finale} − θ_{initiale}.`, ask: T`Calculez la variation de température Δθ.`, unit: 'K', ans: dT, tolAbs: 0.4 },
        { q: 1, kind: 'num', help: T`*Q* = Δ*U* = *m* × *c* × Δθ.`, ask: T`Calculez l'énergie *Q* à fournir.`, unit: 'J', ans: Qj, tol: 0.015 },
        { q: 2, kind: 'num', help: T`*Q* = *P* × Δ*t*, donc Δ*t* = \frac{*Q*}{*P*}, avec *P* = ${p.P} × 10^{3} W.`, ask: T`Calculez la durée Δ*t*, en secondes.`, unit: 's', ans: dt, tol: 0.015 },
        { q: 2, kind: 'num', help: T`1 min = 60 s.`, ask: T`Convertissez Δ*t* en minutes.`, unit: 'min', ans, tol: 0.015 }
      ],
      hints: [T`Premier principe appliqué à l'air, qui ne reçoit aucun travail : Δ*U* = *Q*, avec Δ*U* = *m* × *c* × Δθ.`,
        T`*m* = ρ × *V*, puis *Q* = *m* × *c* × Δθ, puis Δ*t* = \frac{*Q*}{*P*}, avec *P* en watts. Le résultat est en secondes.`],
      sol: T`L'air ne reçoit pas de travail : Δ*U* = *Q*. *m* = ρ × *V* = 1,2 × ${p.V} = ${Q(m, 3, 'kg')}. *Q* = *m* × *c* × Δθ = ${n(m, 3)} × 1,0 × 10^{3} × ${dT} = ${Q(Qj, 3, 'J')}. Δ*t* = \frac{*Q*}{*P*} = \frac{${sci(Qj, 3)}}{${sci(Pw, 2)}} = ${Q(dt, 3, 's')}, soit ${Q(ans, 3, 'min')}.`,
      keep: T`Premier principe : Δ*U* = *W* + *Q*. Pour un système qui ne change pas d'état : Δ*U* = *m* × *c* × Δθ. Énergie et puissance : *Q* = *P* × Δ*t*.` };
  } });

PZ.push({ id: '5D', mod: 4, dev: 'Débitmètre', title: 'Débitmètre à effet Venturi', icon: 'venturi', th: 'MV', notion: 'Débit et relation de Bernoulli',
  src: 'Adapté du bac 2025 Amérique du Nord, jour 2, exercice 3 « Mostiglass®, le vitrage moustiquaire rafraîchissant » (conservation du débit volumique, relation de Bernoulli, effet Venturi).',
  tip: 'Entraînez-vous à enchaîner la conservation du débit volumique et la relation de Bernoulli.',
  vars: [{ v1: 0.50, S1: 4.0, S2: 1.0 }, { v1: 0.40, S1: 6.0, S2: 2.0 }, { v1: 0.60, S1: 5.0, S2: 2.0 }],
  make(p) {
    const v2 = p.v1 * p.S1 / p.S2, e1 = 500 * p.v1 * p.v1, e2 = 500 * v2 * v2, dP = e2 - e1, ans = dP / 1000;
    const bern = OPT(['*P*_{1} − *P*_{2} = ½ ρ (*v*_{2}^{2} − *v*_{1}^{2})', '*P*_{1} − *P*_{2} = ½ ρ (*v*_{1}^{2} − *v*_{2}^{2})', '*P*_{1} − *P*_{2} = ½ ρ (*v*_{2} − *v*_{1})^{2}', '*P*_{1} − *P*_{2} = ρ *g* (*z*_{2} − *z*_{1})'], 0);
    return {
      story: T`L'eau qui transporte la chaleur circule dans une conduite horizontale. Pour surveiller son débit, la boucle est équipée d'un débitmètre à effet Venturi : la section passe de *S*_{1} = ${Q(p.S1, 2, 'cm^{2}')} à *S*_{2} = ${Q(p.S2, 2, 'cm^{2}')}, et deux capteurs mesurent la pression avant l'étranglement et dans l'étranglement. En régime normal, l'eau arrive à la vitesse *v*_{1} = ${Q(p.v1, 2, 'm·s^{−1}')}. Il faut programmer l'écart de pression attendu.`,
      data: [
        T`L'eau est incompressible et l'écoulement est permanent : le débit volumique *D*_{V} = *v* × *S* se conserve.`,
        T`Relation de Bernoulli le long d'une ligne de courant : *P* + ½ ρ *v*^{2} + ρ *g* *z* = constante.`,
        T`ρ = 1,0 × 10^{3} kg·m^{−3}.`
      ],
      fig: { kind: 'svg', html: FIG.venturi },
      steps: [
        { kind: 'num', ask: T`Calculez la vitesse *v*_{2} de l'eau dans l'étranglement.`, unit: 'm·s^{−1}', ans: v2, tol: 0.02,
          errs: [{ v: p.v1 * p.S2 / p.S1, m: T`Dans l'étranglement, la section est plus petite : pour garder le même débit, l'eau doit aller plus vite. *v*_{2} = *v*_{1} × \frac{*S*_{1}}{*S*_{2}}.` }],
          okmsg: T`*v*_{1} × *S*_{1} = *v*_{2} × *S*_{2}, donc *v*_{2} = ${Q(v2, 2, 'm·s^{−1}')}.` },
        { kind: 'qcm', ask: T`La conduite est horizontale. Quelle relation donne *P*_{1} − *P*_{2} ?`, opts: bern,
          why: T`À altitude constante, les termes ρ *g* *z* se simplifient : *P*_{1} + ½ ρ *v*_{1}^{2} = *P*_{2} + ½ ρ *v*_{2}^{2}, d'où *P*_{1} − *P*_{2} = ½ ρ (*v*_{2}^{2} − *v*_{1}^{2}).`,
          okmsg: T`*P*_{1} + ½ ρ *v*_{1}^{2} = *P*_{2} + ½ ρ *v*_{2}^{2} : là où l'eau va plus vite, la pression est plus faible.` },
        { kind: 'num', ask: T`Quelle différence de pression *P*_{1} − *P*_{2} les capteurs doivent-ils afficher en régime normal ?`, unit: 'kPa', ans, tol: 0.02,
          errs: [
            { v: 500 * (v2 - p.v1) / 1000, m: T`Dans la relation de Bernoulli, les vitesses sont au carré.` },
            { v: e2 / 1000, m: T`N'oubliez pas le terme ½ ρ *v*_{1}^{2} du côté large de la conduite.` },
            { v: 500 * (v2 - p.v1) * (v2 - p.v1) / 1000, m: T`Il faut la différence des carrés *v*_{2}^{2} − *v*_{1}^{2}, pas le carré de la différence.` }
          ],
          okmsg: T`*P*_{1} − *P*_{2} = ½ × 1,0 × 10^{3} × (${n(v2, 2)}^{2} − ${n(p.v1, 2)}^{2}) = ${Q(dP, 3, 'Pa')} = ${Q(ans, 3, 'kPa')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Le même volume d'eau passe chaque seconde dans les deux parties de la conduite.`, ask: T`Dans l'étranglement, plus étroit, la vitesse de l'eau est…`, opts: OPT(['plus grande', 'plus petite', 'la même'], 0) },
        { q: 0, kind: 'num', help: T`*v*_{1} × *S*_{1} = *v*_{2} × *S*_{2}, donc *v*_{2} = ${n(p.v1, 2)} × \frac{${n(p.S1, 2)}}{${n(p.S2, 2)}}. Les sections peuvent rester en cm^{2} : seul leur rapport compte.`, ask: T`Calculez *v*_{2}.`, unit: 'm·s^{−1}', ans: v2, tol: 0.02 },
        { q: 1, kind: 'qcm', help: T`*z* est l'altitude du point considéré.`, ask: T`Pourquoi les termes ρ *g* *z* disparaissent-ils de la relation de Bernoulli ici ?`, opts: OPT(['La conduite est horizontale : *z* est le même aux deux capteurs', 'L\'eau est incompressible', 'La pesanteur est négligeable sur Mars', 'Le débit se conserve'], 0) },
        { q: 2, kind: 'num', help: T`½ ρ *v*_{1}^{2} = ½ × 1,0 × 10^{3} × ${n(p.v1, 2)}^{2}.`, ask: T`Calculez ½ ρ *v*_{1}^{2}, en pascals.`, unit: 'Pa', ans: e1, tol: 0.02 },
        { q: 2, kind: 'num', help: T`Même calcul avec *v*_{2} = ${Q(v2, 2, 'm·s^{−1}')}.`, ask: T`Calculez ½ ρ *v*_{2}^{2}, en pascals.`, unit: 'Pa', ans: e2, tol: 0.02 },
        { q: 2, kind: 'num', help: T`*P*_{1} − *P*_{2} = ½ ρ *v*_{2}^{2} − ½ ρ *v*_{1}^{2}, puis 1 kPa = 10^{3} Pa.`, ask: T`Calculez *P*_{1} − *P*_{2}, en kilopascals.`, unit: 'kPa', ans, tol: 0.02 }
      ],
      hints: [T`Conservation du débit volumique : *v*_{1} × *S*_{1} = *v*_{2} × *S*_{2}. L'eau accélère dans l'étranglement.`,
        T`La conduite est horizontale, donc *z* ne change pas : *P*_{1} − *P*_{2} = ½ ρ (*v*_{2}^{2} − *v*_{1}^{2}), en pascals.`],
      sol: T`Conservation du débit : *v*_{2} = *v*_{1} × \frac{*S*_{1}}{*S*_{2}} = ${n(p.v1, 2)} × \frac{${n(p.S1, 2)}}{${n(p.S2, 2)}} = ${Q(v2, 2, 'm·s^{−1}')}. Relation de Bernoulli, à altitude constante : *P*_{1} − *P*_{2} = ½ ρ (*v*_{2}^{2} − *v*_{1}^{2}) = ½ × 1,0 × 10^{3} × (${n(v2, 2)}^{2} − ${n(p.v1, 2)}^{2}) = ${Q(dP, 3, 'Pa')} = ${Q(ans, 3, 'kPa')}. La pression est plus faible là où l'eau va plus vite : c'est l'effet Venturi.`,
      keep: T`Fluide incompressible en régime permanent : le débit volumique *D*_{V} = *v* × *S* se conserve. Relation de Bernoulli : *P* + ½ ρ *v*^{2} + ρ *g* *z* = constante. Quand la vitesse augmente, la pression diminue (effet Venturi).` };
  } });

PZ.push({ id: '5E', mod: 4, dev: 'Sonde extérieure', title: 'Température de Mars', icon: 'planet', th: 'E', notion: 'Bilan radiatif',
  src: 'Adapté du Concours général des lycées 2021, physique-chimie (classes de terminale, spécialité), partie I.1 « Température de surface d\'une planète sans atmosphère ». Ce n\'est pas une annale du bac ; le bilan radiatif figure au programme de terminale (bilan thermique du système Terre-atmosphère).',
  tip: 'Refaites le bilan radiatif d\'une planète avec la loi de Stefan-Boltzmann fournie.',
  vars: [{ E: 586, A: 0.25, ctx: 0 }, { E: 586, A: 0.40, ctx: 1 }, { E: 715, A: 0.25, ctx: 2 }],
  make(p) {
    const s = 5.67e-8, phi = (1 - p.A) * p.E / 4, T4 = phi / s, Tk = Math.pow(T4, 0.25), ans = Tk - 273;
    const ctx = [
      T`Au niveau de l'orbite de Mars, le rayonnement solaire apporte une puissance surfacique *E*_{S} = ${p.E} W·m^{−2}. Mars en réfléchit 25 % vers l'espace : son albédo vaut *A* = 0,25.`,
      T`Pendant une tempête globale, la poussière en suspension rend la planète plus réfléchissante : son albédo monte à *A* = 0,40. Au niveau de l'orbite de Mars, le rayonnement solaire apporte une puissance surfacique *E*_{S} = ${p.E} W·m^{−2}.`,
      T`Mars passe en ce moment au plus près du Soleil : le rayonnement solaire y apporte une puissance surfacique *E*_{S} = ${p.E} W·m^{−2}. Mars en réfléchit 25 % vers l'espace : son albédo vaut *A* = 0,25.`
    ][p.ctx];
    const eq = OPT(['(1 − *A*) × *E*_{S} × π*R*^{2} = σ*T*^{4} × 4π*R*^{2}', '(1 − *A*) × *E*_{S} × 4π*R*^{2} = σ*T*^{4} × π*R*^{2}', '*E*_{S} × π*R*^{2} = σ*T*^{4} × 4π*R*^{2}', '*A* × *E*_{S} × π*R*^{2} = σ*T*^{4} × 4π*R*^{2}'], 0);
    return {
      story: T`La sonde de température extérieure affiche des valeurs incohérentes. Pour la recalibrer, il faut la température moyenne attendue à la surface de Mars. On l'estime par un bilan radiatif : à l'équilibre, la planète, de rayon *R*, rayonne autant d'énergie qu'elle en absorbe. ${ctx} L'effet de serre de l'atmosphère martienne, très ténue, est négligé.`,
      data: [
        T`La planète intercepte le rayonnement solaire sur un disque d'aire π*R*^{2} ; elle émet par toute sa surface, d'aire 4π*R*^{2}.`,
        T`Loi de Stefan-Boltzmann : puissance surfacique émise = σ*T*^{4}, avec σ = 5,67 × 10^{−8} W·m^{−2}·K^{−4}.`,
        T`θ(°C) = *T*(K) − 273.`
      ],
      steps: [
        { kind: 'qcm', ask: T`Quelle égalité traduit l'équilibre radiatif de Mars ?`, opts: eq,
          why: T`Mars absorbe la fraction (1 − *A*) du rayonnement reçu sur le disque π*R*^{2}, et émet σ*T*^{4} par chaque mètre carré de sa surface totale 4π*R*^{2}.`,
          okmsg: T`Puissance absorbée = puissance émise : (1 − *A*) *E*_{S} π*R*^{2} = σ*T*^{4} × 4π*R*^{2}.` },
        { kind: 'num', ask: T`Calculez la température d'équilibre *T* de la surface, en kelvins.`, unit: 'K', ans: Tk, tolAbs: 1.5,
          errs: [{ v: Math.pow((1 - p.A) * p.E / s, 0.25), tolAbs: 1.5, m: T`La planète absorbe sur un disque π*R*^{2} mais émet par toute sa surface 4π*R*^{2} : il manque le facteur 4.` }, { v: Math.pow(p.E / (4 * s), 0.25), tolAbs: 1.5, m: T`Mars n'absorbe que la fraction (1 − *A*) du rayonnement reçu.` }],
          okmsg: T`*T* = (\frac{(1 − *A*) × *E*_{S}}{4σ})^{1/4} = ${Q(Tk, 3, 'K')}.` },
        { kind: 'num', ask: T`Exprimez cette température en degrés Celsius : c'est la valeur de calibrage de la sonde.`, unit: '°C', ans, tolAbs: 1.5,
          errs: [
            { v: Tk, tolAbs: 1.5, m: T`Votre valeur est en kelvins : retirez 273 pour l'exprimer en degrés Celsius.` },
            { v: Math.pow((1 - p.A) * p.E / s, 0.25) - 273, tolAbs: 1.5, m: T`La planète absorbe le rayonnement sur un disque de surface π*R*^{2}, mais elle émet par toute sa surface, 4π*R*^{2} : il manque le facteur 4.` },
            { v: Math.pow(p.E / (4 * s), 0.25) - 273, tolAbs: 1.5, m: T`Mars n'absorbe que la fraction (1 − *A*) du rayonnement reçu.` },
            { v: -ans, tolAbs: 1.5, m: T`Vérifiez le signe : la température est négative en degrés Celsius.` }
          ],
          okmsg: T`θ = ${n(Tk, 3)} − 273 = ${n(ans, 3)} °C.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Si la planète absorbait plus qu'elle n'émet, elle se réchaufferait ; sa température ne serait pas stable.`, ask: T`À l'équilibre radiatif, comment se comparent la puissance absorbée et la puissance émise ?`, opts: OPT(['Elles sont égales', 'La puissance absorbée est plus grande', 'La puissance émise est plus grande'], 0) },
        { q: 0, kind: 'qcm', help: T`La fraction réfléchie est *A* ; la fraction absorbée est le reste. Le rayonnement est reçu sur le disque π*R*^{2} et émis par la sphère 4π*R*^{2}.`, ask: T`Quelle égalité traduit l'équilibre radiatif de Mars ?`, opts: eq },
        { q: 1, kind: 'num', help: T`En simplifiant par π*R*^{2} : σ*T*^{4} = \frac{(1 − *A*) × *E*_{S}}{4} = \frac{${fx(1 - p.A, 2)} × ${p.E}}{4}.`, ask: T`Calculez la puissance surfacique moyenne émise σ*T*^{4}.`, unit: 'W·m^{−2}', ans: phi, tol: 0.01 },
        { q: 1, kind: 'num', help: T`*T*^{4} = \frac{${n(phi, 3)}}{5,67 × 10^{−8}}.`, ask: T`Calculez *T*^{4}.`, unit: 'K^{4}', ans: T4, tol: 0.02 },
        { q: 1, kind: 'num', help: T`*T* = (*T*^{4})^{1/4} : à la calculatrice, deux racines carrées de suite.`, ask: T`Calculez *T*, en kelvins.`, unit: 'K', ans: Tk, tolAbs: 1.5 },
        { q: 2, kind: 'num', help: T`θ(°C) = *T*(K) − 273.`, ask: T`Convertissez en degrés Celsius.`, unit: '°C', ans, tolAbs: 1.5 }
      ],
      hints: [T`À l'équilibre, la puissance absorbée (sur le disque π*R*^{2}) est égale à la puissance émise (par la sphère 4π*R*^{2}). Le rayon *R* se simplifie.`,
        T`σ*T*^{4} = \frac{(1 − *A*) × *E*_{S}}{4}, donc *T* = (\frac{(1 − *A*) × *E*_{S}}{4σ})^{1/4}, en kelvins. À la calculatrice : deux racines carrées de suite.`],
      sol: T`À l'équilibre : (1 − *A*) × *E*_{S} × π*R*^{2} = σ*T*^{4} × 4π*R*^{2}. Donc σ*T*^{4} = \frac{(1 − *A*) × *E*_{S}}{4} = ${Q(phi, 3, 'W·m^{−2}')} et *T* = (\frac{${n(phi, 3)}}{5,67 × 10^{−8}})^{1/4} = ${Q(Tk, 3, 'K')}, soit ${n(ans, 3)} °C.${p.ctx === 0 ? ' C\'est bien la température moyenne mesurée à la surface de Mars, environ −63 °C.' : ''}`,
      keep: T`Bilan radiatif d'une planète : à l'équilibre, la puissance absorbée est égale à la puissance émise. Loi de Stefan-Boltzmann : puissance surfacique émise = σ*T*^{4}. Un albédo plus grand, ou un Soleil plus lointain, donne une planète plus froide.` };
  } });

/* ================= Module 6 : Pas de tir Newton ================= */

PZ.push({ id: '6A', mod: 5, dev: 'Ordinateur de vol', title: 'Profil d\'ascension', icon: 'rocket', th: 'MV', notion: 'Deuxième loi de Newton',
  src: 'Adapté du bac 2024 Polynésie (septembre), exercice 3 « Émilie du Châtelet, Madame Pompon Newton » (énoncer et appliquer la deuxième loi de Newton, puis établir les équations horaires par primitives successives avec les conditions initiales).',
  tip: 'Refaites la méthode complète : système, référentiel, bilan des forces, projection, puis intégrations avec les conditions initiales.',
  vars: [{ m: 18, F: 120, dt: 20 }, { m: 15, F: 90, dt: 30 }, { m: 20, F: 150, dt: 15 }],
  make(p) {
    const g = 3.71, mk = p.m * 1e3, P = mk * g, a = p.F / p.m - g, v = a * p.dt, ans = 0.5 * a * p.dt * p.dt;
    const proj = OPT(['*m* *a* = *F* − *m* *g*', '*m* *a* = *F* + *m* *g*', '*m* *a* = *F*', '*a* = *F* − *g*'], 0);
    const hor = OPT(['*v*(*t*) = *a* *t* et *z*(*t*) = ½ *a* *t*^{2}', '*v*(*t*) = *a* *t* et *z*(*t*) = *a* *t*^{2}', '*v*(*t*) = *a* et *z*(*t*) = *a* *t*', '*v*(*t*) = ½ *a* *t*^{2} et *z*(*t*) = *a* *t*'], 0);
    return {
      story: T`L'ordinateur de vol a perdu son profil d'ascension. La navette Du Châtelet a une masse *m* = ${p.m} t au décollage, et ses moteurs exercent une poussée verticale *F* = ${p.F} kN. Pendant les premières secondes du vol, on considère que la masse et la poussée restent constantes, et on néglige les frottements de l'atmosphère martienne.`,
      data: [T`Intensité de la pesanteur sur Mars : *g* = 3,71 m·s^{−2}.`, T`La navette décolle sans vitesse initiale. 1 t = 10^{3} kg ; 1 kN = 10^{3} N.`],
      steps: [
        { kind: 'qcm', ask: T`Système : la navette. Référentiel : le sol martien, supposé galiléen. L'axe vertical (*Oz*) est orienté vers le haut. Quelle relation traduit la deuxième loi de Newton projetée sur cet axe ?`, opts: proj,
          why: T`Deux forces s'exercent sur la navette : la poussée, vers le haut (+*F*), et le poids, vers le bas (−*m* *g*). Leur somme est égale à *m* × *a*.`,
          okmsg: T`*m* *a* = *F* − *m* *g* : la poussée vers le haut, le poids vers le bas.` },
        { kind: 'num', ask: T`Calculez l'accélération *a* de la navette.`, unit: 'm·s^{−2}', ans: a, tol: 0.015,
          errs: [
            { v: p.F / p.m, m: T`Votre bilan des forces est incomplet : le poids de la navette s'oppose à la poussée.` },
            { v: p.F / p.m + g, m: T`Le poids est dirigé vers le bas : il se retranche de la poussée.` },
            { v: 1e3 * p.F / p.m - g, m: T`Convertissez à la fois la poussée en newtons et la masse en kilogrammes.` }
          ],
          okmsg: T`*a* = \frac{*F*}{*m*} − *g* = \frac{${p.F} × 10^{3}}{${p.m} × 10^{3}} − 3,71 = ${Q(a, 3, 'm·s^{−2}')}.` },
        { kind: 'num', ask: T`Quelle altitude la navette atteint-elle ${p.dt} s après le décollage ?`, unit: 'm', ans, tol: 0.02,
          errs: [
            { v: 0.5 * (p.F / p.m) * p.dt * p.dt, m: T`Votre bilan des forces est incomplet : le poids de la navette s'oppose à la poussée.` },
            { v: a * p.dt * p.dt, m: T`*z* = ½ *a* *t*^{2} : n'oubliez pas le facteur ½.` },
            { v: a * p.dt, m: T`C'est la vitesse atteinte. L'altitude vaut *z* = ½ *a* *t*^{2}.` },
            { v: 0.5 * a * p.dt, m: T`Le temps est au carré : *z* = ½ *a* *t*^{2}.` }
          ],
          okmsg: T`*z* = ½ × ${n(a, 3)} × ${p.dt}^{2} = ${Q(ans, 3, 'm')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Après le décollage, le sol ne touche plus la navette, et on néglige l'atmosphère.`, ask: T`Quelles forces s'exercent sur la navette pendant l'ascension ?`,
          opts: OPT(['Le poids et la poussée des moteurs', 'La poussée seule', 'Le poids seul', 'Le poids, la poussée et la réaction du sol'], 0) },
        { q: 0, kind: 'qcm', help: T`L'axe est orienté vers le haut : une force vers le haut compte positivement, une force vers le bas négativement.`, ask: T`Quelle relation traduit la deuxième loi de Newton projetée sur l'axe vertical (*Oz*) ?`, opts: proj },
        { q: 1, kind: 'num', help: T`*P* = *m* × *g*, avec *m* en kilogrammes : ${p.m} t = ${fx(mk)} kg. Divisez ensuite par 10^{3} pour avoir des kilonewtons.`, ask: T`Calculez le poids *P* de la navette, en kilonewtons.`, unit: 'kN', ans: P / 1e3, tol: 0.015 },
        { q: 1, kind: 'num', help: T`*a* = \frac{*F* − *P*}{*m*} = \frac{${p.F} − ${n(P / 1e3, 3)}}{${p.m}}. Des kilonewtons divisés par des tonnes donnent des m·s^{−2}.`, ask: T`Calculez l'accélération *a*.`, unit: 'm·s^{−2}', ans: a, tol: 0.015 },
        { q: 2, kind: 'qcm', help: T`La navette part du repos (*v*(0) = 0) depuis le sol (*z*(0) = 0). On cherche une primitive de *a*, puis une primitive de *v*.`, ask: T`Quelles sont les équations horaires du mouvement ?`, opts: hor },
        { q: 2, kind: 'num', help: T`*z* = ½ × ${n(a, 3)} × ${p.dt}^{2}.`, ask: T`Calculez l'altitude atteinte ${p.dt} s après le décollage.`, unit: 'm', ans, tol: 0.02 }
      ],
      hints: [
        T`Système : la navette. Référentiel : le sol martien, supposé galiléen. Forces : le poids et la poussée. Deuxième loi de Newton, en projection sur un axe vertical vers le haut : *m* *a* = *F* − *m* *g*.`,
        T`L'accélération est constante : *v*(*t*) = *a* *t*, puis *z*(*t*) = ½ *a* *t*^{2}, puisque la navette part du repos.`
      ],
      sol: T`Système : la navette, dans le référentiel du sol martien supposé galiléen. Forces : le poids, vers le bas, et la poussée, vers le haut. Deuxième loi de Newton projetée sur un axe vertical orienté vers le haut : *m* *a* = *F* − *m* *g*, donc *a* = \frac{*F*}{*m*} − *g* = \frac{${p.F} × 10^{3}}{${p.m} × 10^{3}} − 3,71 = ${Q(a, 3, 'm·s^{−2}')}. L'accélération est constante ; avec *v*(0) = 0 et *z*(0) = 0, les primitives successives donnent *v*(*t*) = *a* *t* et *z*(*t*) = ½ *a* *t*^{2}. À *t* = ${p.dt} s : *z* = ½ × ${n(a, 3)} × ${p.dt}^{2} = ${Q(ans, 3, 'm')}, atteints à la vitesse de ${Q(v, 3, 'm·s^{−1}')}.`,
      keep: T`Deuxième loi de Newton : dans un référentiel galiléen, la somme des forces est égale à *m* × *a*. Méthode : système, référentiel, bilan des forces, projection, puis intégrations successives avec les conditions initiales.` };
  } });

PZ.push({ id: '6B', mod: 5, dev: 'Lanceur de balises', title: 'Tir de la balise', icon: 'parab', th: 'MV', notion: 'Mouvement dans un champ de pesanteur',
  src: 'Adapté du bac 2024 Centres étrangers 1, jour 1, exercice 3 « L\'homme-canon » (partie 2 : équations horaires du mouvement dans le champ de pesanteur, puis portée du tir). La question Python met en œuvre la capacité numérique du programme « représenter, à l\'aide d\'un langage de programmation, des vecteurs accélération d\'un point lors d\'un mouvement ».',
  tip: 'Rétablissez les équations horaires et l\'expression de la portée d\'un projectile à partir de la deuxième loi de Newton.',
  vars: [{ al: 45, d: 150 }, { al: 30, d: 120 }, { al: 60, d: 200 }],
  make(p) {
    const g = 3.71, s1 = Math.sin(p.al * Math.PI / 180), s2 = Math.sin(2 * p.al * Math.PI / 180), v2 = g * p.d / s2, ans = Math.sqrt(v2);
    const errs = [
      { v: Math.sqrt(9.81 * p.d / s2), m: T`Vous êtes sur Mars : l'intensité de la pesanteur vaut 3,71 m·s^{−2}, pas 9,81.` },
      { v: v2, m: T`Il manque la racine carrée : la portée dépend de *v*_{0}^{2}.` }
    ];
    if (Math.abs(s1 - s2) > 0.05) errs.push({ v: Math.sqrt(g * p.d / s1), m: T`La portée fait intervenir sin(2α), pas sin α.` });
    const hor = OPT([
      '*x*(*t*) = *v*_{0} cos α × *t* et *y*(*t*) = −½ *g* *t*^{2} + *v*_{0} sin α × *t*',
      '*x*(*t*) = *v*_{0} sin α × *t* et *y*(*t*) = −½ *g* *t*^{2} + *v*_{0} cos α × *t*',
      '*x*(*t*) = *v*_{0} cos α × *t* et *y*(*t*) = ½ *g* *t*^{2} + *v*_{0} sin α × *t*',
      '*x*(*t*) = −½ *g* *t*^{2} + *v*_{0} cos α × *t* et *y*(*t*) = *v*_{0} sin α × *t*'], 0);
    const por = OPT(['*d* = \\frac{*v*_{0}^{2} sin(2α)}{*g*}', '*d* = \\frac{*v*_{0}^{2} sin α}{*g*}', '*d* = \\frac{*v*_{0} sin(2α)}{*g*}', '*d* = \\frac{2 *v*_{0}^{2} sin(2α)}{*g*}'], 0);
    const repere = T`Repère : origine au lanceur, axe (*Ox*) horizontal vers le repère, axe (*Oy*) vertical vers le haut.`;
    /* tir d'essai filmé : v0 = 30 m/s à 45°, images toutes les 0,5 s ; vy diminue de g × dt = 1,855 m/s par image */
    const prog = PY(['import matplotlib.pyplot as plt', 'dt = 0.5   # durée entre deux images (s)', 'x = [0.0, 10.61, 21.21, 31.82]   # m', 'y = [0.0, 10.14, 19.36, 27.64]   # m', 'vx = [21.21, 21.21, 21.21, 21.21]   # m/s', 'vy = [21.21, 19.36, 17.50, 15.65]   # m/s', 'ax, ay = [], []', 'for i in range(len(vx) - 1):', '    ax.append((vx[i+1] - vx[i]) / dt)', '    ???', 'plt.quiver(x[:-1], y[:-1], ax, ay)', 'plt.show()']);
    const pyq = { kind: 'qcm', ask: T`Le lanceur a filmé un tir d'essai. Pour vérifier le modèle, son logiciel trace les vecteurs accélération de la balise avec le programme ci-dessous. Quelle instruction faut-il écrire à la ligne 10 ?` + prog,
      opts: PYOPT(['ay.append((vy[i+1] - vy[i]) / dt)', 'ay.append((vy[i+1] - vy[i]) * dt)', 'ay.append((y[i+1] - y[i]) / dt)', 'ay.append(vy[i] / dt)'], 0,
        [null, 'On divise la variation de vitesse par la durée : *a* = \\frac{Δ*v*}{Δ*t*}, et non Δ*v* × Δ*t*.', 'Ce calcul donne une vitesse (variation de position divisée par la durée), pas une accélération : il faut la variation de *v*_{y}.', 'L\'accélération dépend de la variation de la vitesse entre deux images, pas de la vitesse elle-même.']),
      why: T`La coordonnée *a*_{y} est la dérivée de *v*_{y} par rapport au temps : on l'approche par \frac{*v*_{y}(*t* + Δ*t*) − *v*_{y}(*t*)}{Δ*t*}. Ici, on trouve environ −3,71 m·s^{−2} à chaque image, et *a*_{x} = 0 : l'accélération est égale au champ de pesanteur martien.`,
      okmsg: T`Taux de variation de *v*_{y} entre deux images : les vecteurs accélération tracés sont verticaux, vers le bas, de valeur *g*.` };
    return {
      story: T`Avant le décollage, il faut baliser la zone de retombée des débris. Un lanceur pneumatique tire une balise lumineuse vers un repère situé à *d* = ${p.d} m, sur un terrain horizontal, avec un angle de tir α = ${p.al}° au-dessus de l'horizontale. L'atmosphère martienne est si ténue que les frottements sont négligeables. Il reste trois balises.`,
      data: [T`Intensité de la pesanteur sur Mars : *g* = 3,71 m·s^{−2}.`, T`La balise est lancée depuis le sol, à l'origine du repère. 2 sin α cos α = sin(2α).`],
      fig: { kind: 'shot', al: p.al, d: p.d, g },
      steps: [
        { kind: 'qcm', ask: T`${repere} La seule force est le poids. Quelles sont les équations horaires de la balise ?`, opts: hor,
          why: T`D'après la deuxième loi de Newton, l'accélération est égale au champ de pesanteur : *a*_{x} = 0 et *a*_{y} = −*g*. Avec *v*_{0x} = *v*_{0} cos α et *v*_{0y} = *v*_{0} sin α, deux primitives successives donnent *x*(*t*) et *y*(*t*).`,
          okmsg: T`Mouvement uniforme à l'horizontale, uniformément accéléré (vers le bas) à la verticale.` },
        pyq,
        { kind: 'qcm', ask: T`La balise retombe au sol (*y* = 0) à l'instant *t* = \frac{2 *v*_{0} sin α}{*g*}. Quelle est l'expression de la portée *d* ?`, opts: por,
          why: T`On remplace *t* dans *x*(*t*) : *d* = *v*_{0} cos α × \frac{2 *v*_{0} sin α}{*g*} = \frac{*v*_{0}^{2} × 2 sin α cos α}{*g*}, et 2 sin α cos α = sin(2α).`,
          okmsg: T`*d* = \frac{*v*_{0}^{2} sin(2α)}{*g*}.` },
        { kind: 'num', ask: T`Calculez la vitesse initiale *v*_{0} qui fait retomber la balise sur le repère, puis tirez.`, unit: 'm·s^{−1}', ans, tol: 0.015, errs, shoot: true, submit: 'Tirer la balise',
          okmsg: T`*v*_{0} = \sqrt{\frac{*g* *d*}{sin(2α)}} = \sqrt{\frac{3,71 × ${p.d}}{${n(s2, 3)}}} = ${Q(ans, 3, 'm·s^{−1}')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Les frottements sont négligeables : seul le poids s'exerce. Deuxième loi de Newton : *m* *a* = *m* *g*.`, ask: T`Que peut-on dire de l'accélération de la balise pendant son vol ?`,
          opts: OPT(['Elle est verticale, vers le bas, de valeur *g* = 3,71 m·s^{−2}', 'Elle est nulle, car plus rien ne pousse la balise', 'Elle a la direction de la vitesse initiale', 'Elle diminue au cours du vol'], 0) },
        { q: 0, kind: 'qcm', help: T`Le vecteur vitesse initiale est incliné de α au-dessus de l'horizontale : le côté adjacent à l'angle α est horizontal.`, ask: T`Quelles sont les coordonnées de la vitesse initiale ?`,
          opts: OPT(['*v*_{0x} = *v*_{0} cos α et *v*_{0y} = *v*_{0} sin α', '*v*_{0x} = *v*_{0} sin α et *v*_{0y} = *v*_{0} cos α', '*v*_{0x} = *v*_{0} et *v*_{0y} = 0', '*v*_{0x} = 0 et *v*_{0y} = *v*_{0}'], 0) },
        { q: 0, kind: 'qcm', help: T`*a*_{x} = 0 et *a*_{y} = −*g* : on cherche deux primitives successives, avec la balise partant de l'origine.`, ask: T`${repere} Quelles sont les équations horaires de la balise ?`, opts: hor },
        Object.assign({ q: 1, help: T`Une accélération est une variation de vitesse divisée par la durée de cette variation, comme une vitesse est une variation de position divisée par une durée.` }, pyq),
        { q: 2, kind: 'qcm', help: T`*y* = 0 donne *t* = \frac{2 *v*_{0} sin α}{*g*}. Remplacez *t* dans *x*(*t*), puis utilisez 2 sin α cos α = sin(2α).`, ask: T`Quelle est l'expression de la portée *d* ?`, opts: por },
        { q: 3, kind: 'num', help: T`D'après l'expression de la portée : *v*_{0}^{2} = \frac{*g* *d*}{sin(2α)}, avec 2α = ${2 * p.al}° (calculatrice réglée en degrés) : sin(2α) = ${n(s2, 3)}.`, ask: T`Calculez *v*_{0}^{2}.`, unit: 'm^{2}·s^{−2}', ans: v2, tol: 0.015 },
        { q: 3, kind: 'num', help: T`*v*_{0} = \sqrt{${n(v2, 3)}}. Le lanceur tire avec la valeur que vous donnez : regardez où retombe la balise.`, ask: T`Calculez *v*_{0}, puis tirez.`, unit: 'm·s^{−1}', ans, tol: 0.015, shoot: true, submit: 'Tirer la balise' }
      ],
      hints: [
        T`Dans le champ de pesanteur uniforme, les équations horaires sont : *x*(*t*) = *v*_{0} cos α × *t* et *y*(*t*) = *v*_{0} sin α × *t* − ½ *g* *t*^{2}.`,
        T`La balise touche le sol quand *y* = 0, à l'instant *t* = \frac{2 *v*_{0} sin α}{*g*}. La portée vaut donc *d* = \frac{*v*_{0}^{2} sin(2α)}{*g*}, d'où *v*_{0} = \sqrt{\frac{*g* *d*}{sin(2α)}}.`
      ],
      sol: T`Seul le poids s'exerce : l'accélération est égale au champ de pesanteur, *a*_{x} = 0 et *a*_{y} = −*g*. Équations horaires : *x* = *v*_{0} cos α × *t* et *y* = *v*_{0} sin α × *t* − ½ *g* *t*^{2}. La balise retombe (*y* = 0) à l'instant *t* = \frac{2 *v*_{0} sin α}{*g*}. Portée : *d* = *v*_{0} cos α × *t* = \frac{*v*_{0}^{2} sin(2α)}{*g*}. Donc *v*_{0} = \sqrt{\frac{*g* *d*}{sin(2α)}} = \sqrt{\frac{3,71 × ${p.d}}{${n(s2, 3)}}} = ${Q(ans, 3, 'm·s^{−1}')}. Sur Terre, il aurait fallu ${Q(Math.sqrt(9.81 * p.d / s2), 3, 'm·s^{−1}')} pour la même portée.`,
      keep: T`Mouvement dans un champ de pesanteur uniforme : l'accélération est constante et égale à *g*. Le mouvement horizontal est uniforme, le mouvement vertical est uniformément accéléré, et la trajectoire est une parabole.` };
  } });

PZ.push({ id: '6C', mod: 5, dev: 'Horloge de lancement', title: 'Prochain passage du Galilée', icon: 'orbit', th: 'MV', notion: 'Satellite, lois de Kepler',
  src: 'Adapté du bac 2024 Centres étrangers 1, jour 2, exercice 2 « À la découverte des lunes glacées de Jupiter » (partie 1 : force de gravitation dans le repère de Frenet, vitesse puis période de la sonde JUICE en orbite circulaire).',
  tip: 'Redémontrez l\'expression de la vitesse et de la période d\'un satellite en orbite circulaire.',
  vars: [{ h: 400 }, { h: 300 }, { h: 500 }],
  make(p) {
    const G = 6.67e-11, M = 6.42e23, R = 3.39e6, r = R + p.h * 1e3, v = Math.sqrt(G * M / r), Ts = 2 * Math.PI * r / v, ans = Ts / 60;
    const per = (rr) => 2 * Math.PI * Math.sqrt(rr * rr * rr / (G * M)) / 60;
    const acc = OPT(['Elle est dirigée vers le centre de Mars, de valeur \\frac{*G* *M*}{*r*^{2}}', 'Elle est tangente à l\'orbite, de valeur \\frac{*G* *M*}{*r*^{2}}', 'Elle est nulle, car le mouvement est uniforme', 'Elle est dirigée vers le centre de Mars, de valeur \\frac{*G* *M*}{*h*^{2}}'], 0);
    return {
      story: T`Le Galilée vient de passer à la verticale de la base. Il décrit une orbite circulaire à l'altitude *h* = ${p.h} km. Pour caler le compte à rebours du décollage, l'ordinateur de vol a besoin de la durée d'une révolution du vaisseau.`,
      data: [T`Constante de gravitation : *G* = 6,67 × 10^{−11} N·m^{2}·kg^{−2}.`, T`Masse de Mars : *M* = 6,42 × 10^{23} kg. Rayon de Mars : *R* = 3 390 km.`, T`Le Galilée n'est soumis qu'à l'attraction gravitationnelle de Mars.`],
      fig: { kind: 'svg', html: FIG.orbit },
      steps: [
        { kind: 'qcm', ask: T`D'après la deuxième loi de Newton, que peut-on dire de l'accélération du Galilée dans le repère de Frenet ?`, opts: acc,
          why: T`*m* *a* = \frac{*G* *M* *m*}{*r*^{2}}, et la force de gravitation est dirigée vers le centre de Mars. Le mouvement est uniforme mais pas rectiligne : la vitesse change de direction, donc l'accélération n'est pas nulle.`,
          okmsg: T`Accélération normale, dirigée vers le centre de Mars : *a* = \frac{*G* *M*}{*r*^{2}}, avec *r* = *R* + *h*.` },
        { kind: 'num', ask: T`Pour un mouvement circulaire uniforme, l'accélération vaut aussi \frac{*v*^{2}}{*r*}. Calculez la vitesse *v* du Galilée.`, unit: 'm·s^{−1}', ans: v, tol: 0.015,
          errs: [
            { v: Math.sqrt(G * M / R), m: T`*r* est la distance entre le vaisseau et le centre de Mars : *r* = *R* + *h*.` },
            { v: Math.sqrt(G * M / (p.h * 1e3)), m: T`*r* se mesure depuis le centre de Mars : *r* = *R* + *h*, et non *h* seul.` },
            { v: G * M / r, m: T`\frac{*v*^{2}}{*r*} = \frac{*G* *M*}{*r*^{2}} donne *v*^{2} = \frac{*G* *M*}{*r*} : il reste une racine carrée.` }
          ],
          okmsg: T`*v* = \sqrt{\frac{*G* *M*}{*r*}} = \sqrt{\frac{6,67 × 10^{−11} × 6,42 × 10^{23}}{${sci(r, 3)}}} = ${Q(v, 3, 'm·s^{−1}')}.` },
        { kind: 'num', ask: T`Calculez la période de révolution *T* du Galilée.`, unit: 'min', ans, tol: 0.015,
          errs: [
            { v: per(R), m: T`*r* est la distance entre le vaisseau et le centre de Mars : *r* = *R* + *h*.` },
            { v: per(p.h * 1e3), m: T`*r* se mesure depuis le centre de Mars : *r* = *R* + *h*, et non *h* seul.` },
            { v: Ts, m: T`Votre valeur est en secondes : divisez par 60.` },
            { v: Ts / 3600, m: T`Votre valeur est en heures : la réponse est attendue en minutes.` },
            { v: Math.PI * r / v / 60, m: T`Pendant une période, le vaisseau parcourt toute la circonférence, 2π *r*.` }
          ],
          okmsg: T`*T* = \frac{2π *r*}{*v*} = ${Q(Ts, 3, 's')}, soit ${Q(ans, 3, 'min')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`La seule force est l'attraction de Mars, dirigée vers son centre. D'après la deuxième loi de Newton, l'accélération a la même direction et le même sens que cette force.`, ask: T`Que peut-on dire de l'accélération du Galilée ?`, opts: acc },
        { q: 1, kind: 'num', help: T`*r* = *R* + *h* = 3 390 km + ${p.h} km, puis 1 km = 10^{3} m.`, ask: T`Calculez le rayon *r* de l'orbite, en mètres.`, unit: 'm', ans: r, tol: 0.005 },
        { q: 1, kind: 'qcm', help: T`Pour un mouvement circulaire uniforme, *a* = \frac{*v*^{2}}{*r*}. Égalez avec \frac{*G* *M*}{*r*^{2}}.`, ask: T`Quelle est l'expression de la vitesse du Galilée ?`,
          opts: OPT(['*v* = \\sqrt{\\frac{*G* *M*}{*r*}}', '*v* = \\frac{*G* *M*}{*r*}', '*v* = \\sqrt{*G* *M* *r*}', '*v* = \\sqrt{\\frac{*G* *M*}{*r*^{2}}}'], 0) },
        { q: 1, kind: 'num', help: T`*v* = \sqrt{\frac{6,67 × 10^{−11} × 6,42 × 10^{23}}{${sci(r, 3)}}}.`, ask: T`Calculez la vitesse *v*.`, unit: 'm·s^{−1}', ans: v, tol: 0.015 },
        { q: 2, kind: 'qcm', help: T`Pendant une période, le vaisseau fait un tour complet à vitesse constante.`, ask: T`Quelle relation donne la période *T* ?`,
          opts: OPT(['*T* = \\frac{2π *r*}{*v*}', '*T* = \\frac{*v*}{2π *r*}', '*T* = 2π *r* × *v*', '*T* = \\frac{π *r*}{*v*}'], 0) },
        { q: 2, kind: 'num', help: T`*T* = \frac{2π × ${sci(r, 3)}}{${n(v, 3)}}.`, ask: T`Calculez *T* en secondes.`, unit: 's', ans: Ts, tol: 0.015 },
        { q: 2, kind: 'num', help: T`1 min = 60 s.`, ask: T`Convertissez *T* en minutes.`, unit: 'min', ans, tol: 0.015 }
      ],
      hints: [
        T`Le mouvement est circulaire uniforme. Deuxième loi de Newton appliquée au vaisseau : \frac{*G* *M* *m*}{*r*^{2}} = \frac{*m* *v*^{2}}{*r*}, d'où *v* = \sqrt{\frac{*G* *M*}{*r*}}.`,
        T`*T* = \frac{2π *r*}{*v*} = 2π \sqrt{\frac{*r*^{3}}{*G* *M*}}, avec *r* = *R* + *h*, en mètres.`
      ],
      sol: T`*r* = *R* + *h* = 3 390 + ${p.h} = ${fx(r / 1e3)} km = ${Q(r, 3, 'm')}. Seule l'attraction de Mars s'exerce : d'après la deuxième loi de Newton, l'accélération est dirigée vers le centre de Mars et vaut \frac{*G* *M*}{*r*^{2}}. Pour un mouvement circulaire uniforme, elle vaut aussi \frac{*v*^{2}}{*r*}, donc *v* = \sqrt{\frac{*G* *M*}{*r*}} = \sqrt{\frac{6,67 × 10^{−11} × 6,42 × 10^{23}}{${sci(r, 3)}}} = ${Q(v, 3, 'm·s^{−1}')}. *T* = \frac{2π *r*}{*v*} = ${Q(Ts, 3, 's')}, soit ${Q(ans, 3, 'min')}.`,
      keep: T`Satellite en orbite circulaire : *v* = \sqrt{\frac{*G* *M*}{*r*}} et *T* = 2π \sqrt{\frac{*r*^{3}}{*G* *M*}}. Troisième loi de Kepler : le rapport \frac{*T*^{2}}{*r*^{3}} est le même pour tous les satellites d'un même astre.` };
  } });

PZ.push({ id: '6D', mod: 5, dev: 'Liaison Galilée', title: 'Propulseur ionique', icon: 'ion', th: 'MV', notion: 'Champ électrique uniforme',
  src: 'Adapté du bac 2023 Polynésie, jour 2, exercice 3 « Principe de l\'accélérateur de Van de Graaff » (sens de la force électrique sur une particule chargée, puis vitesse de sortie par le théorème de l\'énergie cinétique).',
  tip: 'Refaites un calcul de vitesse avec le théorème de l\'énergie cinétique dans un champ électrique uniforme.',
  vars: [{ U: 1500 }, { U: 1100 }, { U: 2000 }],
  make(p) {
    const e = 1.60e-19, m = 2.18e-25, Ec = e * p.U, v2 = 2 * Ec / m, v = Math.sqrt(v2), ans = v / 1e3;
    const tec = OPT(['½ *m* *v*^{2} = *e* *U*', '½ *m* *v*^{2} = \\frac{*e*}{*U*}', '*m* *v*^{2} = *e* *U*', '½ *m* *v* = *e* *U*'], 0);
    const sens = OPT(['Le même sens que le champ *E* : l\'ion est accéléré', 'Le sens opposé au champ *E* : l\'ion est freiné', 'Parallèle aux grilles, vers le haut du schéma', 'Elle change de sens à mi-chemin entre les grilles'], 0);
    return {
      story: T`Pour venir à votre rencontre, le Galilée corrige son orbite avec son propulseur ionique. Des ions xénon Xe^{+}, de vitesse initiale négligeable, sont accélérés entre deux grilles planes et parallèles soumises à une tension *U* = ${fx(p.U)} V, puis éjectés dans l'espace. L'officier de quart vous demande de recalculer leur vitesse d'éjection pour valider la manœuvre.`,
      data: [T`Masse d'un ion Xe^{+} : *m* = 2,18 × 10^{−25} kg. Charge : *q* = *e* = 1,60 × 10^{−19} C.`, T`Entre les grilles, le champ électrique est uniforme. Le poids de l'ion est négligeable devant la force électrique.`],
      fig: { kind: 'svg', html: FIG.grids },
      steps: [
        { kind: 'qcm', ask: T`Quel est le sens de la force électrique subie par un ion Xe^{+} entre les grilles ?`, opts: sens,
          why: T`La force électrique s'écrit *F* = *q* × *E* (en vecteurs). La charge de l'ion est positive : la force a le sens du champ. Le champ est uniforme, donc la force est constante.`,
          okmsg: T`*F* = *q* × *E* avec *q* &gt; 0 : force dans le sens du champ, vers la sortie.` },
        { kind: 'qcm', ask: T`L'ion part du repos et le travail de la force électrique entre les grilles vaut *W* = *e* × *U*. Quelle relation donne le théorème de l'énergie cinétique ?`, opts: tec,
          why: T`La variation d'énergie cinétique, ½ *m* *v*^{2} − 0, est égale au travail de la force électrique, *e* *U* (le poids est négligeable).`,
          okmsg: T`½ *m* *v*^{2} = *e* *U*, soit *E*_{c} = ${Q(Ec, 3, 'J')} à la sortie.` },
        { kind: 'num', ask: T`Calculez la vitesse des ions à la sortie des grilles.`, unit: 'km·s^{−1}', ans, tol: 0.015,
          errs: [
            { v: Math.sqrt(e * p.U / m) / 1e3, m: T`L'énergie cinétique vaut ½ *m* *v*^{2} : il manque le facteur 2 sous la racine.` },
            { v: v2 / 1e3, m: T`Il manque la racine carrée : c'est *v*^{2} que vous avez calculé.` },
            { v: v2, m: T`Il manque la racine carrée : c'est *v*^{2} que vous avez calculé.` }
          ],
          okmsg: T`*v* = \sqrt{\frac{2 *E*_{c}}{*m*}} = ${Q(v, 3, 'm·s^{−1}')} = ${Q(ans, 3, 'km·s^{−1}')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`*F* = *q* × *E* : avec une charge positive, la force a le sens du champ. Sur le schéma, le champ va de la grille + vers la grille −.`, ask: T`Quel est le sens de la force électrique subie par l'ion ?`, opts: sens },
        { q: 1, kind: 'qcm', help: T`Théorème de l'énergie cinétique : la variation d'énergie cinétique est égale à la somme des travaux des forces. Ici, seule la force électrique travaille.`, ask: T`Que vaut le travail de la force électrique sur un ion qui traverse les grilles ?`,
          opts: OPT(['*W* = *q* × *U*', '*W* = \\frac{*q*}{*U*}', '*W* = *m* × *U*', '*W* = \\frac{*U*}{*q*}'], 0) },
        { q: 1, kind: 'qcm', help: T`L'ion part du repos : sa variation d'énergie cinétique vaut ½ *m* *v*^{2} − 0. Elle est égale au travail *W* = *e* × *U*.`, ask: T`Quelle relation donne le théorème de l'énergie cinétique ?`, opts: tec },
        { q: 2, kind: 'num', help: T`½ *m* *v*^{2} = *e* *U*, donc *v*^{2} = \frac{2 *e* *U*}{*m*} = \frac{2 × 1,60 × 10^{−19} × ${fx(p.U)}}{2,18 × 10^{−25}}.`, ask: T`Calculez *v*^{2}.`, unit: 'm^{2}·s^{−2}', ans: v2, tol: 0.015 },
        { q: 2, kind: 'num', help: T`*v* = \sqrt{${sci(v2, 3)}}.`, ask: T`Calculez *v*, en mètres par seconde.`, unit: 'm·s^{−1}', ans: v, tol: 0.015 },
        { q: 2, kind: 'num', help: T`1 km·s^{−1} = 10^{3} m·s^{−1}.`, ask: T`Convertissez *v* en kilomètres par seconde.`, unit: 'km·s^{−1}', ans, tol: 0.015 }
      ],
      hints: [
        T`Entre les grilles, la force électrique fournit à l'ion le travail *W* = *e* × *U*. Théorème de l'énergie cinétique : Δ*E*_{c} = *W*.`,
        T`½ *m* *v*^{2} − 0 = *e* *U*, donc *v* = \sqrt{\frac{2 *e* *U*}{*m*}}, en mètres par seconde.`
      ],
      sol: T`L'ion est chargé positivement : la force électrique *F* = *q* *E* a le sens du champ et l'accélère vers la sortie. Son poids est négligeable. Théorème de l'énergie cinétique entre les deux grilles : ½ *m* *v*^{2} − 0 = *e* *U* = ${Q(Ec, 3, 'J')}. Donc *v* = \sqrt{\frac{2 *e* *U*}{*m*}} = \sqrt{\frac{2 × 1,60 × 10^{−19} × ${fx(p.U)}}{2,18 × 10^{−25}}} = ${Q(v, 3, 'm·s^{−1}')} = ${Q(ans, 3, 'km·s^{−1}')}. C'est une dizaine de fois la vitesse d'éjection d'un moteur chimique : la poussée est faible, mais la consommation aussi.`,
      keep: T`Particule chargée dans un champ électrique uniforme : la force électrique est constante et le mouvement est uniformément accéléré. Entre deux plaques soumises à la tension *U*, son travail vaut *q* × *U* : ½ *m* *v*^{2} = *q* *U* pour une particule partie du repos.` };
  } });

PZ.push({ id: '6E', mod: 5, dev: 'Ballon-sonde', title: 'Volume du ballon', icon: 'balloon', th: 'MV', notion: 'Poussée d\'Archimède',
  src: 'Adapté du bac 2024 Métropole (septembre), jour 2, exercice 1 « Vol en montgolfière » (Q3 à Q5 : poids du système, poussée d\'Archimède, condition de décollage).',
  tip: 'Refaites un bilan des forces avec la poussée d\'Archimède pour un corps qui flotte ou qui s\'élève.',
  vars: [{ m: 1.8, ra: 0.020, rh: 0.0020 }, { m: 2.7, ra: 0.020, rh: 0.0020 }, { m: 1.4, ra: 0.016, rh: 0.0016 }],
  make(p) {
    const dr = p.ra - p.rh, ans = p.m / dr;
    const arch = OPT(['Π = ρ_{atm} × *V* × *g*', 'Π = ρ_{He} × *V* × *g*', 'Π = *m* × *g*', 'Π = \\frac{ρ_{atm} × *g*}{*V*}'], 0);
    const cond = OPT(['ρ_{atm} *V* *g* ≥ (*m* + ρ_{He} *V*) *g*', 'ρ_{atm} *V* *g* ≥ *m* *g*', 'ρ_{He} *V* *g* ≥ *m* *g*', 'ρ_{atm} *V* *g* ≥ ρ_{He} *V* *g*'], 0);
    return {
      story: T`Dernière vérification avant le tir : mesurer le vent en altitude avec un ballon-sonde gonflé à l'hélium. Sur Mars, l'atmosphère est une soixantaine de fois moins dense que sur Terre. La nacelle et l'enveloppe du ballon ont une masse totale *m* = ${Q(p.m, 2, 'kg')}. Le système étudié est {ballon + hélium}, de volume *V*.`,
      data: [T`Masse volumique de l'atmosphère martienne au sol : ρ_{atm} = ${fx(p.ra, 3)} kg·m^{−3}.`, T`Masse volumique de l'hélium dans le ballon : ρ_{He} = ${fx(p.rh, 4)} kg·m^{−3}.`],
      steps: [
        { kind: 'qcm', ask: T`Quelle est la valeur de la poussée d'Archimède exercée par l'atmosphère sur le ballon ?`, opts: arch,
          why: T`La poussée d'Archimède est égale au poids du fluide déplacé : ici l'atmosphère martienne, sur le volume *V* du ballon.`,
          okmsg: T`Π = ρ_{atm} × *V* × *g* : c'est le poids de l'atmosphère déplacée.` },
        { kind: 'qcm', ask: T`À quelle condition le ballon décolle-t-il ?`, opts: cond,
          why: T`Il décolle quand la poussée d'Archimède est au moins égale au poids total, qui comprend l'hélium : *m*_{He} = ρ_{He} × *V*.`,
          okmsg: T`La poussée doit compenser le poids de la nacelle, de l'enveloppe et de l'hélium.` },
        { kind: 'num', ask: T`Quel volume minimal *V* le ballon doit-il avoir pour décoller ?`, unit: 'm^{3}', ans, tol: 0.02,
          errs: [
            { v: p.m / p.ra, m: T`Le ballon doit aussi soulever l'hélium qu'il contient, de masse ρ_{He} × *V*.` },
            { v: p.m / p.rh, m: T`La poussée d'Archimède dépend du fluide déplacé, c'est-à-dire de l'atmosphère, pas du gaz contenu dans le ballon.` },
            { v: p.m / (p.ra + p.rh), m: T`Le poids de l'hélium s'oppose à la poussée d'Archimède : c'est la différence ρ_{atm} − ρ_{He} qui intervient.` }
          ],
          okmsg: T`*V* = \frac{*m*}{ρ_{atm} − ρ_{He}} = \frac{${n(p.m, 2)}}{${fx(dr, 4)}} = ${Q(ans, 3, 'm^{3}')}.` }
      ],
      guide: [
        { q: 0, kind: 'qcm', help: T`Pas de vent ni de frottement : on ne garde que l'action de Mars (à distance) et celle de l'atmosphère (au contact).`, ask: T`Quelles forces s'exercent sur le système {ballon + hélium} au moment du lâcher ?`,
          opts: OPT(['Son poids et la poussée d\'Archimède', 'La poussée d\'Archimède seule', 'Son poids seul', 'Son poids, la poussée d\'Archimède et la poussée des moteurs'], 0) },
        { q: 0, kind: 'qcm', help: T`Archimède : la poussée est égale au poids du fluide déplacé par le ballon.`, ask: T`Quelle est la valeur de la poussée d'Archimède ?`, opts: arch },
        { q: 1, kind: 'qcm', help: T`Masse = masse volumique × volume.`, ask: T`Quelle est la masse de l'hélium contenu dans le ballon ?`,
          opts: OPT(['*m*_{He} = ρ_{He} × *V*', '*m*_{He} = \\frac{ρ_{He}}{*V*}', '*m*_{He} = \\frac{*V*}{ρ_{He}}', '*m*_{He} = ρ_{atm} × *V*'], 0) },
        { q: 1, kind: 'qcm', help: T`Le ballon décolle si la force vers le haut est au moins égale au poids total : nacelle, enveloppe et hélium.`, ask: T`À quelle condition le ballon décolle-t-il ?`, opts: cond },
        { q: 2, kind: 'num', help: T`À la limite, après simplification par *g* : ρ_{atm} *V* = *m* + ρ_{He} *V*, donc *V* × (ρ_{atm} − ρ_{He}) = *m*. Calculez d'abord la différence.`, ask: T`Calculez ρ_{atm} − ρ_{He}.`, unit: 'kg·m^{−3}', ans: dr, tol: 0.01 },
        { q: 2, kind: 'num', help: T`*V* = \frac{*m*}{ρ_{atm} − ρ_{He}} = \frac{${n(p.m, 2)}}{${fx(dr, 4)}}.`, ask: T`Calculez le volume minimal *V*.`, unit: 'm^{3}', ans, tol: 0.02 }
      ],
      hints: [
        T`Le ballon décolle si la poussée d'Archimède, de valeur ρ_{atm} × *V* × *g*, est au moins égale au poids total : nacelle, enveloppe et hélium.`,
        T`À la limite du décollage : ρ_{atm} *V* *g* = (*m* + ρ_{He} *V*) *g*. L'intensité de la pesanteur se simplifie : *V* = \frac{*m*}{ρ_{atm} − ρ_{He}}.`
      ],
      sol: T`Forces sur le système {ballon + hélium} : son poids (*m* + ρ_{He} *V*) *g* et la poussée d'Archimède ρ_{atm} *V* *g*. À la limite du décollage, elles se compensent : ρ_{atm} *V* *g* = (*m* + ρ_{He} *V*) *g*. Donc *V* = \frac{*m*}{ρ_{atm} − ρ_{He}} = \frac{${n(p.m, 2)}}{${fx(p.ra, 3)} − ${fx(p.rh, 4)}} = ${Q(ans, 3, 'm^{3}')}. Sur Terre, où l'air est bien plus dense, ${Q(p.m / (1.2 - 0.17), 2, 'm^{3}')} suffiraient.`,
      keep: T`Poussée d'Archimède : force verticale, vers le haut, de valeur ρ_{fluide} × *V*_{immergé} × *g*. Elle dépend du fluide déplacé, pas de la nature de l'objet.` };
  } });

const IDS = PZ.map((p) => p.id);
