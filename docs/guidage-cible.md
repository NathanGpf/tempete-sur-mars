# Proposition : guidage ciblé sur la question ratée

Statut : **réalisé** (tâches A à F, par Nathan et Claude). Les 30 pannes sont étiquetées et `tests/verifier.js` rend `q`
obligatoire. Ce document reste la référence du fonctionnement ; la section 2 bis décrit un ajout demandé par Nathan.

Ce document décrit précisément le problème actuel, le comportement voulu, les changements à faire dans le code,
et la façon de vérifier le résultat. Il est écrit pour qu'un Claude puisse faire le travail sans autre explication.
Les règles de `CLAUDE.md` s'appliquent toujours.

---

## 1. Le problème actuel

### Ce qui se passe aujourd'hui (constaté sur la panne 1B « Puissance du générateur »)

Une panne contient 3 ou 4 questions de niveau bac (`steps`) et une version guidée de 5 à 7 étapes (`guide`).

1. L'élève répond à la question 1 (calculer λ) : juste.
2. Il se trompe à la question 2. S'il épuise ses essais (2 pour une valeur, 1 pour un QCM),
   **la panne entière échoue** : `verdict()` appelle `finishPanne(false)`, qui propose « Commencer le mode guidé ».
3. `startGuide()` remet `cur.step = 0` et lance **toutes** les étapes guidées (6 pour 1B), y compris celles qui
   préparent la question 1, déjà réussie.
4. À la fin, `finishGuide()` met `S.res[id].gd = 1` et propose « Reprendre au niveau normal ».
   `openPuzzle()` rouvre alors la panne avec de nouvelles valeurs (`v = (r.v + 1) % 3`) **depuis la question 1**.
5. Si l'élève se trompe ensuite à la question 3, tout recommence : 6 étapes guidées, puis retour à la question 1.

Le même enchaînement se produit quelle que soit la question ratée (1, 2, 3 ou 4).

### Pourquoi c'est un problème

- **On refait ce qui est déjà acquis.** Une question réussie est refaite en version guidée, puis encore au niveau
  normal. Ce n'est plus de l'entraînement, c'est de la répétition, et les élèves décrochent.
- **L'aide n'arrive pas là où l'élève bloque.** Celui qui bloque à la question 3 doit d'abord retraverser les
  étapes des questions 1 et 2.
- **On couvre moins de notions par séance.** Une panne ratée peut coûter 3 à 4 fois plus de temps qu'une panne
  réussie. Or le but du jeu est que les élèves balaient un maximum de notions avant le bac.
- **Le bilan est imprécis.** Il dit qu'une panne a été ratée, sans dire à quelle question.

---

## 2. Le comportement voulu

### Principe

> On garde ce qui est réussi, on ne guide que la question ratée, et on reprend là où on en était.

### Déroulé détaillé

1. **Questions réussies conservées.** Une question réussie reste validée jusqu'à la fin de la panne. Elle reste
   affichée au-dessus, comme aujourd'hui (`cur.log`).
2. **Échec d'une question.** Une question est ratée quand ses essais sont épuisés (`stepMax(s)` : 2 pour une
   valeur, 1 pour un QCM ou des cases). Le pupitre affiche : « Cette question passe en mode guidé : quelques
   étapes pour la reprendre pas à pas. » Un bouton « Commencer le guidage » apparaît.
3. **Mini-guidage.** Seules les étapes guidées rattachées à **cette** question sont proposées (2 ou 3 en
   général), avec les mêmes valeurs. Le fonctionnement des étapes guidées ne change pas : aide affichée, essais
   illimités, réponse donnée par le pupitre après 2 erreurs, bouton « Continuer ».
4. **Retour au niveau normal, à la question suivante.** À la fin du mini-guidage, la question ratée est marquée
   « guidée », avec sa bonne réponse affichée dans le journal de la feuille (« Le pupitre retient la valeur
   correcte : … »). L'élève passe **directement à la question suivante, avec les mêmes valeurs**. Les questions
   suivantes peuvent s'appuyer sur ce résultat correct.
5. **Plusieurs questions ratées dans une panne.** Chacune a son propre mini-guidage, au moment où elle est ratée.
6. **Fin de la panne.** Quand la dernière question est terminée, qu'elle soit réussie ou guidée :
   - aucune question guidée : l'appareil est réparé (statut 1 ou 2, comme aujourd'hui) ;
   - au moins une question guidée : l'appareil est **réparé en mode dégradé**, statut 3 (« à revoir »).
     Il compte quand même comme traité pour rétablir le module, comme aujourd'hui pour le statut 3.
   La correction complète s'affiche dans les deux cas, comme aujourd'hui (`showCorrection`).
7. **Reprise ciblée, plus tard.** Un appareil au statut 3 peut être repris **après une autre panne** (règle
   actuelle `S.seq > r.at`, qui garde l'espacement). La reprise :
   - utilise de nouvelles valeurs (`v = (r.v + 1) % 3`) ;
   - affiche les questions qui avaient été réussies comme déjà faites, avec leur bonne réponse **calculée avec les
     nouvelles valeurs** (rien à refaire) ;
   - ne pose **que** la ou les questions qui avaient été guidées, au niveau normal ;
   - en cas de réussite de toutes ces questions : statut 4 (« réussi à la reprise ») ;
   - en cas de nouvel échec : mini-guidage de la question, puis statut 3 à nouveau.
   Si la liste des questions ratées est inconnue (partie reprise avec un code bilan), la reprise porte sur toute
   la panne, comme aujourd'hui.
8. **Ce qui ne change pas.**
   - Le degré de certitude est demandé avant la toute première réponse de la panne.
   - Les coups de pouce de niveau normal et leur coût en temps restent identiques.
   - Le bonus et la pénalité de certitude, et les messages d'erreur ciblés, ne changent pas.
   - Sans mini-guidage, la reprise exige une autre panne entre les deux (voir 2 ter pour la reprise immédiate).

### Exemple attendu : panne 1B

| Moment | Ce que voit l'élève |
|---|---|
| Question 1 (λ) | il répond juste : question validée |
| Question 2 (expression de *t*_f) | QCM faux : « Cette question passe en mode guidé » |
| Mini-guidage de la question 2 | 2 étapes : rapport *P*_min/*P*_0, puis son logarithme |
| Question 3 (années restantes) | elle s'affiche aussitôt, mêmes valeurs ; il répond juste |
| Fin | appareil réparé en mode dégradé (statut 3), correction complète affichée |
| Plus tard, après une autre panne | reprise avec d'autres valeurs : questions 1 et 3 affichées comme faites, seule la question 2 est posée |

Aujourd'hui, le même parcours fait faire 6 étapes guidées puis les 3 questions une deuxième fois.

### 2 bis. Ajout : le mini-guidage devient facultatif après le premier

Demandé par Nathan après la proposition : une équipe qui a déjà fait un mini-guidage (dans n'importe quelle panne)
choisit ensuite, à chaque question ratée :

- « Oui, guider la question k » : le mini-guidage de cette question, comme ci-dessus ;
- « Non, voir la réponse et continuer » : le pupitre affiche la bonne réponse et l'équipe passe à la question suivante.

La question compte comme ratée dans les deux cas (statut 3, question reposée à la reprise). Le tout premier
mini-guidage de la partie reste imposé, pour que chaque équipe découvre le mode guidé. L'information est gardée dans
la sauvegarde locale (`S.gdOnce`), pas dans le code bilan.

### 2 ter. Ajout : reprise immédiate après un mini-guidage

Demandé par Nathan en testant : à la fin d'une panne où au moins une question ratée a été reprise en mode guidé,
la correction propose tout de suite « Reprendre la question ratée avec d'autres valeurs » (ou « les questions
ratées »), à côté de « Plus tard, retour au module ». C'est l'enchaînement « guidage, puis reprise au niveau normal
avec d'autres valeurs » des mécanismes pédagogiques. `S.res[id].gd` vaut 1 dans ce cas, et `canRetry(r)` redevient
`r.st === 3 && (r.gd || S.seq > r.at)`. Si toutes les questions ratées ont été passées (« Non, voir la réponse »),
la reprise attend toujours une autre panne : l'équipe n'a pas retravaillé la question, l'espacement s'applique.

---

## 3. Changements dans le code

### 3.1 Données : rattacher chaque étape guidée à sa question (`js/puzzles.js`)

Ajoutez à **chaque** étape de `guide` une propriété `q` : l'indice (à partir de 0) de la question de `steps`
qu'elle prépare.

```js
guide: [
  { q: 0, kind: 'qcm', help: ..., ask: 'Que représente la demi-vie ?', ... },
  { q: 0, kind: 'num', help: ..., ask: 'Calculez λ, en an^{−1}.', ... },
  { q: 1, kind: 'num', help: ..., ask: 'Calculez le rapport P_min/P_0.', ... },
  { q: 1, kind: 'num', help: ..., ask: 'Calculez ln(P_min/P_0).', ... },
  { q: 2, kind: 'num', help: ..., ask: 'Calculez t_f.', ... },
  { q: 2, kind: 'num', help: ..., ask: 'Combien d\'années reste-t-il ?', ... }
]
```

Règles :

- Les étapes restent dans l'ordre, et `q` ne décroît jamais d'une étape à la suivante.
- **Chaque question de `steps` doit avoir au moins une étape guidée.** Si une question n'en a pas (souvent un QCM),
  écrivez-en une : une étape simple qui fait raisonner sur le critère, avec une `help` qui rappelle le cours.
  N'écrivez pas une étape qui donne la réponse.
- Si une étape prépare deux questions, rattachez-la à la **première** des deux, et ajoutez si besoin une étape
  pour la seconde.
- Un mini-guidage doit garder 2 ou 3 étapes. S'il y en a plus de 4 pour une question, regroupez-les.
- Ne changez pas `steps`, `vars`, les identifiants ni l'ordre des pannes : le code bilan en dépend.

Nombre actuel de questions et d'étapes guidées par panne (valeurs 1) :

| Module | Pannes (questions/étapes guidées) |
|---|---|
| 1 | 1A 4/7, 1B 3/6, 1C 3/6, 1D 3/6, 1E 3/7 |
| 2 | 2A 4/5, 2B 4/5, 2C 4/6, 2D 4/5, 2E 4/6 |
| 3 | 3A 3/7, 3B 3/5, 3C 4/7, 3D 4/6, 3E 3/6 |
| 4 | 4A 4/7, 4B 3/5, 4C 3/5, 4D 3/5, 4E 3/6 |
| 5 | 5A 3/6, 5B 3/6, 5C 3/6, 5D 3/6, 5E 3/6 |
| 6 | 6A 3/6, 6B 4/7, 6C 3/7, 6D 3/6, 6E 3/6 |

Les pannes à 4 questions et seulement 5 étapes guidées (2A, 2B, 2D) ont forcément une question sans étape :
il faudra en écrire au moins une.

### 3.2 Moteur (`js/ui.js`)

Fonctions concernées, toutes dans la partie « feuille de panne » :

| Fonction | Aujourd'hui | À faire |
|---|---|---|
| `verdict(ok, msg, s)` | essais épuisés : `finishPanne(false)` | si la panne a des étapes guidées rattachées (`q`) : marquer la question `cur.step` comme guidée (`cur.gq = [...]`), puis proposer « Commencer le guidage » qui appelle `startGuide(cur.step)`. Sinon (panne sans `q`) : comportement actuel |
| `startGuide()` | toutes les étapes, `cur.step = 0` | `startGuide(k)` : ne garder que les étapes `guide.filter(g => g.q === k)` dans une liste `cur.gsteps`, mémoriser la question de retour `cur.back = k`, et ne pas vider le journal des questions déjà faites |
| `stepsNow()` | `guide` ou `steps` | renvoyer `cur.gsteps` en mode guidé |
| `nextStep(s, got)` | fin du guide : `finishGuide()` | fin du mini-guidage : ajouter au journal « Question k : guidée. Le pupitre retient la valeur correcte : … », revenir en mode `play` à la question `cur.back + 1` (mêmes valeurs), ou appeler `finishPanne` si c'était la dernière question |
| `finishGuide()` | marque `r.gd = 1`, propose la reprise | à remplacer par le retour à la question suivante, décrit ci-dessus |
| `finishPanne(ok)` | `ok` vrai si toutes les questions sont justes | une panne terminée avec des questions guidées appelle `record` avec le statut 3, sans repasser en mode guidé |
| `record(ok)` | `st` 1, 2 ou 3 ; `gd` | statut 3 si `cur.gq` n'est pas vide. Enregistrer la liste des questions guidées dans `S.res[id].fq`. Reprise : statut 4 si toutes les questions de `fq` sont réussies, sinon 3 |
| `openPuzzle(id)` | reprise : nouvelles valeurs, depuis la question 1 | reprise : nouvelles valeurs, questions hors `fq` placées directement dans `cur.log` (bonne réponse calculée avec les nouvelles valeurs), première question posée = premier indice de `fq`. Sans `fq` : toute la panne |
| `canRetry(r)` | `r.st === 3 && (r.gd \|\| S.seq > r.at)` | `r.st === 3 && S.seq > r.at` (la reprise immédiate disparaît) |
| `devStatus(p)` | textes « Mode guidé en cours / terminé » | « Réparé avec guidage : à revoir », « À reprendre avec de nouvelles valeurs » |
| `closeSheet()` / `S.pend` | sauvegarde `mode`, `step`, `log` | sauvegarder aussi `gq`, `back` et l'indice dans `cur.gsteps`, pour reprendre un mini-guidage interrompu |
| `renderStep()` | bandeau « La même situation… vous reprendrez la panne au niveau normal » | bandeau « Mode guidé, question k : quelques étapes pour la reprendre pas à pas. Ensuite, vous passerez à la question suivante. » |
| `reglage(steps, vals)` | règle l'appareil avec la dernière réponse donnée | si la dernière question a été guidée, utiliser la bonne réponse (`ansText`) |
| `showCorrection()` | textes « Mode guidé terminé », « Reprendre au niveau normal » | « Appareil réparé » / « Appareil réparé avec guidage : la notion est à revoir. Vous pourrez reprendre les questions guidées après une autre panne. » Supprimer le bouton de reprise immédiate |

À garder tel quel :

- Les pannes sans propriété `q` dans `guide` doivent garder **exactement** le comportement actuel. Ainsi, le
  moteur peut être fusionné avant que toutes les pannes soient étiquetées.
- Le code bilan (`core.js`, `encodeBilan` et `decodeBilan`) ne change pas. `fq` n'est gardé que dans la sauvegarde
  locale (`S.res`), pas dans le code bilan.
- L'espace enseignant : « Voir la version guidée » affiche toutes les étapes, avec le numéro de question
  rattachée (« pour la question 2 »).

### 3.3 Tests (`tests/verifier.js`)

Ajouter, pour chaque panne et chaque jeu de valeurs :

- si au moins une étape de `guide` a une propriété `q`, alors **toutes** en ont une ;
- `q` est un entier compris entre 0 et `steps.length − 1`, et ne décroît jamais d'une étape à la suivante ;
- chaque question de `steps` a au moins une étape guidée.

Une fois les 30 pannes étiquetées, rendre `q` obligatoire.

---

## 4. Découpage du travail (pour la feuille de route)

| Tâche | Fichiers | Dépend de |
|---|---|---|
| A. Moteur du guidage ciblé (pannes sans `q` inchangées) | `js/ui.js` | rien |
| B. Tests du rattachement des étapes guidées | `tests/verifier.js` | rien |
| C. Étiqueter les étapes guidées des modules 1 et 2 (ajouter les étapes manquantes) | `js/puzzles.js` (1A à 2E) | B conseillé |
| D. Étiqueter les étapes guidées des modules 3 et 4 | `js/puzzles.js` (3A à 4E) | B conseillé |
| E. Étiqueter les étapes guidées des modules 5 et 6 | `js/puzzles.js` (5A à 6E) | B conseillé |
| F. Rendre `q` obligatoire dans les tests et retirer l'ancien comportement | `tests/verifier.js`, `js/ui.js` | A, C, D, E |

A, B, C, D et E peuvent avancer en parallèle, chacune dans sa propre pull request. Pour éviter les conflits dans
`js/puzzles.js`, C, D et E ne touchent qu'aux pannes de leurs modules.

---

## 5. Vérifier le résultat

Pour chaque pull request : `node tests/verifier.js` doit afficher « Tout est correct. », et aucune erreur ne doit
apparaître dans la console du navigateur.

Pour le moteur (tâche A), jouer ces scénarios sur une panne étiquetée (1B une fois la tâche C faite), en mode
Entraînement libre :

1. Tout juste du premier coup, sans aide : statut 1, aucun mini-guidage.
2. Question 1 ratée : mini-guidage de la question 1 seulement, puis question 2 avec les **mêmes** valeurs,
   puis fin : statut 3.
3. Question 2 ratée : la question 1 reste validée, mini-guidage de la question 2 seulement, puis question 3.
4. Questions 1 et 3 ratées : deux mini-guidages, au bon moment chacun.
5. Fermer la feuille au milieu d'un mini-guidage, la rouvrir : on reprend à la même étape guidée.
6. Reprise d'un appareil au statut 3 juste après l'avoir terminé : proposée tout de suite si une question a été
   guidée (bouton dans la correction) ; refusée tant qu'une autre panne n'a pas été traitée si toutes ont été passées.
7. Reprise après une autre panne : nouvelles valeurs, seules les questions guidées sont posées.
   Tout juste : statut 4. Encore une erreur : mini-guidage, puis statut 3.
8. Panne non étiquetée (sans `q`) : comportement identique à aujourd'hui.
9. Partie reprise avec un code bilan : la reprise d'un appareil au statut 3 porte sur toute la panne.
10. Bilan de fin : les statuts affichés correspondent aux scénarios ci-dessus.

Dans la pull request, indiquez les scénarios joués et leur résultat.
