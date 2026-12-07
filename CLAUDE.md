# Consignes pour Claude : projet « Tempête sur Mars »

Escape game de révision du bac de physique-chimie (spécialité, terminale), pour des élèves de 17-18 ans.
Plusieurs personnes font évoluer ce dépôt, chacune avec son propre Claude. Ce fichier est la règle commune :
lisez-le en entier avant toute modification, et suivez-le même si une demande semble aller vite.

## Fonctionnement du dépôt

- Ce dépôt est l'unique exemplaire du jeu. GitHub Pages publie la branche `main` telle quelle : pas d'étape d'assemblage.
- Avant de commencer : récupérez la dernière version de `main` (`git pull`).
- Ne poussez jamais directement sur `main`. Travaillez sur une branche nommée d'après le changement
  (ex. `pannes-module-2`, `animation-reparation`) et ouvrez une pull request avec un résumé en français.
- Une pull request = un seul sujet. Ne mélangez pas une nouvelle panne et un changement d'apparence.
- Avant chaque commit : `node tests/verifier.js` doit afficher « Tout est correct. » La même vérification tourne sur GitHub.
- Ouvrez `index.html` dans un navigateur pour vérifier ce que vous avez changé (aucune erreur dans la console).
- Ne modifiez pas un fichier qu'une autre personne est en train de traiter (voir la feuille de route du `README.md`) sans le signaler.

## Fusion des pull requests : automatique, sans validation de Nathan

Le propriétaire du dépôt ne valide pas chaque modification : la fusion se fait automatiquement dès que la vérification
« Vérifier les pannes » est au vert. Cette règle remplace toute consigne antérieure, y compris dans un guide distribué
aux participants, qui disait d'attendre que Nathan fusionne.

1. Montrez d'abord le résultat à la personne avec qui vous travaillez et obtenez son accord.
2. Ouvrez la pull request, puis activez sa fusion automatique : `gh pr merge NUMÉRO --auto --merge`.
   Si `gh` ne peut pas le faire dans votre environnement, utilisez l'outil ou la route d'API prévus par celui-ci
   pour la fusion automatique.
3. Si la fusion automatique est impossible, attendez la coche verte puis fusionnez vous-même :
   `gh pr merge NUMÉRO --merge`, ou l'API REST `PUT /repos/NathanGpf/tempete-sur-mars/pulls/NUMÉRO/merge`.
4. Coche rouge : rien n'est fusionné. Corrigez sur la même branche et poussez : la vérification se relance.
5. Une fois fusionnée, le site se met à jour en une minute environ : donnez le lien du site à la personne
   pour qu'elle voie le résultat.

Ne fusionnez jamais la pull request d'une autre personne, et ne contournez jamais la vérification.

## Organisation du code

| Fichier | Contenu |
|---|---|
| `index.html` | page ; charge les scripts dans l'ordre `core`, `puzzles`, `espace3d`, `scene`, `ui` |
| `js/core.js` | outils : nombres à la française, mini-langage des formules, lecture et correction des réponses, code bilan |
| `js/puzzles.js` | modules (`MODS`), thèmes (`THEMES`), schémas (`FIG`) et les 30 pannes (`PZ`) |
| `js/espace3d.js` | décollage en 3D (WebGL pur, sans bibliothèque) : Mars (carte réelle), tempête et éclairs, nuages, Voie lactée, orbite, amarrage au Galilée ; résolution ajustée en continu |
| `img/` | photos du décor (Curiosity), carte de Mars et Voie lactée du décollage 3D : crédits et licences dans le `README.md` |
| `js/scene.js` | panorama de Mars au canvas (modules réalistes placés en perspective, `PLACE`), tempête (= chronomètre), décollage (gros plan 2D puis 3D), son, graphismes légers ou élevés (`Scene.setGfx`), jour ou nuit (`Scene.setNight` : voile `#nuit` et calque `#lumieres`) |
| `js/ui.js` | écrans, règles du jeu, feuille de panne, mode guidé, bilan, espace enseignant |
| `css/style.css`, `css/polices.css` | apparence ; polices Latin Modern dans `fonts/` |
| `tests/verifier.js`, `tests/references.js` | vérification automatique des pannes |
| `outils/fichier-unique.py` | fabrique une version en un seul fichier HTML (Moodle, artefact) dans `rendu/` |

Le code est en JavaScript sans bibliothèque ni outil de compilation. Gardez-le ainsi : aucune dépendance externe,
aucune ressource chargée depuis Internet (le jeu doit marcher hors ligne et sur le réseau du lycée).

## Écrire les formules

Tout texte affiché passe par le mini-langage de `core.js`, via le gabarit `` T`...` `` (ou `tex('...')`) :

- `*x*` : italique (grandeurs : `*m*`, `*t*_{1/2}`) ;
- `_{...}` indice, `^{...}` exposant : `CO_{2}`, `10^{−3}`, `m·s^{−1}` ;
- `\frac{a}{b}` fraction empilée, `\sqrt{a}` racine, `\nuc{A}{Z}{X}` noyau ;
- `${...}` insère une valeur calculée ; les signes `<` et `>` s'écrivent `&lt;` et `&gt;`.

Nombres : `n(x, 3)` (3 chiffres significatifs, virgule), `sci(x, 3)` (puissance de dix), `fx(x, 1)` (décimales fixes),
`Q(x, 3, 'unité')` (valeur + unité). Le signe moins est `−` (U+2212), jamais `-` dans un texte affiché.
N'utilisez jamais de caractères en exposant Unicode (², ⁻¹…) : passez par `^{...}`.

Programmes Python : n'utilisez pas le mini-langage (les `*` et `_` de Python seraient transformés). Utilisez
`PY([...lignes])` pour afficher un programme numéroté (`???` marque ce qui est à compléter) et
`PYOPT([...lignes], indiceBonneRéponse, [explications])` pour les choix d'un QCM de code (exemples : 3C, 3D, 4A).
Nombres dans le code : `pyn(x)` (point décimal, comme en Python).

## Format d'une panne

Les 30 pannes (modules 1 à 6) suivent toutes le format actuel : copiez celles du module 1 (`1A` à `1E`) comme modèle.

```js
PZ.push({ id: '2A', mod: 1, dev: 'Récepteur radio', title: 'Verrouillage de la balise', th: 'O', notion: 'Effet Doppler',
  src: 'Adapté du bac 20XX Centre, jour N, exercice N « Titre » (questions concernées).',
  tip: 'Conseil de révision affiché dans le bilan.',
  vars: [ {...}, {...}, {...} ],          // exactement 3 jeux de valeurs
  make(p) { return {
    story, data: [...], fig,               // situation martienne, données, schéma ou graphique facultatif
    steps: [ ... ],                        // niveau bac : 2 à 4 questions enchaînées
    guide: [ ... ],                        // mode guidé : la même situation en 5 à 7 petites étapes, chacune avec `help`
                                           // et `q`, le numéro (à partir de 0) de la question de `steps` qu'elle prépare
    hints: [coursRappel, methode],         // 2 coups de pouce (niveau normal)
    sol, keep                              // correction rédigée complète, et « À retenir »
  }; } });
```

Mode guidé ciblé : une question ratée ne propose que les étapes guidées de même `q` (1 à 4 étapes, dans l'ordre des
questions), puis l'équipe passe à la question suivante ; à la reprise, seules les questions ratées sont reposées.
Chaque question de `steps` a donc au moins une étape guidée (vérifié par `tests/verifier.js`). Détail : `docs/guidage-cible.md`.

Types de questions (`steps` et `guide`) :

- `{ kind: 'num', ask, unit, ans, tol: 0.02 | tolAbs, errs: [{ v, m }], okmsg }` : `errs` associe une erreur
  classique (valeur obtenue en se trompant) à un message ciblé ;
- `{ kind: 'qcm', ask, opts: OPT([...], indiceBonneRéponse), why, okmsg }` ;
- `{ kind: 'slots', ask, eq, slots: [{ label, opts, ok }], okmsg }` (équation de désintégration).

Exigences de contenu :

1. Niveau bac : questions inspirées d'annales officielles de spécialité (2021 et après), citées dans `src`.
   On reprend la structure et la démarche, pas le texte du sujet. On ne prend qu'un extrait de 2 à 4 questions.
2. Respect du programme de spécialité de terminale (BO spécial n° 8 du 25 juillet 2019).
3. Ancrage martien crédible : données réelles de Mars quand c'est possible (g = 3,71 m·s^−2, etc.), et une raison
   concrète, dans l'histoire de la base, de faire le calcul.
4. Chaque réponse est recalculée indépendamment (calculatrice ou tableur, pas le code du jeu) et ajoutée dans
   `tests/references.js`.
5. Les messages d'erreur ciblés expliquent l'erreur sans donner la réponse.
6. Français correct, vouvoiement des élèves (ils jouent en équipe), pas de jargon inutile.

## Points à ne pas casser

- **Ordre et identifiants des pannes** : le code bilan des équipes dépend de la liste `IDS` (ordre des `PZ.push`).
  Ne renommez, ne supprimez et ne réordonnez jamais une panne. Ajouter une panne change le format des codes bilan :
  signalez-le dans la pull request, les anciens codes ne seront plus lisibles.
- **Statuts** (`st`) : 0 non abordé, 1 réussi seul du premier coup, 2 réussi avec aide, 3 à revoir, 4 réussi à la reprise.
- **Mécanismes pédagogiques** : réponse produite par l'élève, retour immédiat et ciblé, degré de certitude avant la
  première réponse, mode guidé après un échec puis reprise au niveau normal avec d'autres valeurs, plan de révision espacé.
  Ne les supprimez pas pour « simplifier ».
- **Accessibilité** : focus clavier visible, `prefers-reduced-motion` respecté, textes lisibles, pas d'information
  donnée par la seule couleur.
- **Deux niveaux de graphismes** (boutons du bandeau) : « légers » (décor dessiné d'origine, décollage en 2D) doit rester
  rapide sur les ordinateurs du lycée ; « élevés » ajoute la photo, les modules réalistes et la 3D. Vérifiez les deux.
- Pas de `alert`, `confirm`, `prompt` ; `localStorage` toujours dans un `try/catch`.
- Aucune donnée personnelle d'élève : seulement un nom d'équipage et une classe.
- Le code enseignant (`PROF_CODE` dans `ui.js`) n'est qu'une protection de façade : ne le présentez pas comme sûr.
