# Tempête sur Mars

Escape game de révision du bac de physique-chimie (spécialité, terminale).
Une tempête de poussière fonce sur la base martienne Kepler : les équipes réparent six modules en résolvant
des pannes de niveau bac, puis décollent avant que la tempête n'atteigne la navette.

- 30 pannes couvrant les quatre thèmes du programme, chacune avec 3 jeux de valeurs ;
- questions inspirées d'annales, mode guidé après un échec, reprise avec de nouvelles valeurs ;
- bilan par notion pour chaque équipe, plan de révision espacé, code bilan ;
- espace enseignant : statistiques de la classe à partir des codes bilan, corrections de toutes les pannes.

## Jouer

Ouvrez le site GitHub Pages du dépôt (adresse dans « À propos », en haut à droite de la page du dépôt),
ou ouvrez `index.html` dans un navigateur après avoir téléchargé le dépôt.

En haut à droite, pendant la partie, deux boutons règlent les graphismes (le choix est gardé sur l'ordinateur) :
**légers** (décor dessiné d'origine et décollage en 2D, pour les ordinateurs modestes du lycée) ou
**élevés** (photo de Mars, modules réalistes à l'échelle, décollage en 3D).

## Mise en place (une seule fois, par la personne qui crée le dépôt)

1. Créez un compte sur [github.com](https://github.com), puis un dépôt : bouton « New », nom `tempete-sur-mars`.
2. Dans le dépôt vide, cliquez sur « uploading an existing file » et glissez **le contenu** du dossier
   (pas le dossier lui-même), y compris les dossiers `.github`, `css`, `js`, `fonts`, `tests`, `outils`.
   Le dossier `.github` est masqué sur certains ordinateurs : affichez les fichiers cachés, ou ajoutez-le ensuite
   avec « Add file » puis « Create new file » en tapant `.github/workflows/verifier.yml`.
3. Publiez le site : « Settings », « Pages », source « Deploy from a branch », branche `main`, dossier `/ (root)`.
   L'adresse apparaît au bout d'une minute environ. C'est elle qu'on met dans Moodle.
4. Protégez la version en ligne : « Settings », « Branches », ajoutez une règle pour `main` qui exige une
   pull request avant fusion et le succès de la vérification « Vérifier les pannes ».
5. Invitez les autres : « Settings », « Collaborators », « Add people ». Invitez-les par leur pseudo GitHub
   plutôt que par une adresse mail : une adresse non enregistrée sur leur compte ne mène pas à l'invitation.
6. Autorisez Claude à proposer des modifications : ouvrez
   [github.com/apps/claude/installations/select_target](https://github.com/apps/claude/installations/select_target),
   choisissez votre compte, cochez « Only select repositories », sélectionnez `tempete-sur-mars`, puis « Install ».
   Seul le propriétaire du dépôt peut le faire, une seule fois, et cela vaut pour tous les participants.
   La protection de `main` reste active : Claude crée des branches et des pull requests, mais rien n'arrive sur le site
   sans les tests au vert. L'application se retire dans « Settings », « Applications »
   du compte GitHub.

## Contribuer

Le dépôt est l'unique exemplaire du jeu : on ne s'échange pas de fichiers, tout le monde modifie le dépôt.

**Avec Claude (recommandé).** Avec Claude Code (sur ordinateur ou sur claude.ai/code), ouvrez ce dépôt et
décrivez la modification en français. Claude lit `CLAUDE.md`, qui contient les règles du projet, fait la modification
sur une branche, lance les tests et propose une pull request.

Avant la première séance, chaque participant doit :

- avoir accepté l'invitation de collaborateur au dépôt ;
- avoir relié son compte GitHub à son compte Claude (connecteur GitHub dans les réglages de claude.ai).
  Si Claude signale qu'il ne peut pas envoyer sa branche, reconnectez GitHub à cet endroit ;
- sur claude.ai/code, l'application Claude doit être installée sur le dépôt (étape 6 de la mise en place) :
  si ce n'est pas le cas, demandez-le au propriétaire du dépôt.

**À la main.** Sur github.com, ouvrez un fichier, cliquez sur le crayon, modifiez, puis choisissez
« Create a new branch and start a pull request ». Pour un éditeur complet dans le navigateur, appuyez sur `.`
depuis la page du dépôt.

**Fusion automatique.** Personne n'a besoin de valider à la main : chaque pull request est fusionnée automatiquement
dès que la vérification « Vérifier les pannes » est au vert (réglage « Allow auto-merge » activé dans « Settings »,
« General »). Si la coche est rouge, rien n'est fusionné tant que ce n'est pas corrigé. Le site en ligne se met à jour
environ une minute après la fusion. Pour une pull request faite à la main, cliquez sur « Enable auto-merge »
(ou « Merge pull request » une fois la coche verte).

**Travailler à plusieurs en même temps.** Répartissez-vous les fichiers grâce à la feuille de route ci-dessous.
Pour écrire ensemble dans les mêmes fichiers, utilisez l'extension Live Share de VS Code.

## Vérifier

```
node tests/verifier.js
```

Ce test recalcule toutes les pannes : bonnes réponses acceptées, erreurs ciblées distinctes de la bonne réponse,
textes sans « undefined », réponses conformes aux références de `tests/references.js`.
Il tourne aussi automatiquement sur GitHub pour chaque pull request.

## Version en un seul fichier

Pour déposer le jeu dans Moodle comme fichier, ou le publier comme artefact Claude :

```
python3 outils/fichier-unique.py
```

Le fichier est créé dans `rendu/` (ce dossier n'est pas enregistré dans le dépôt).

## Feuille de route

Notez votre nom en face d'une tâche avant de la commencer, pour éviter de travailler à deux sur le même fichier.

| Tâche | Fichiers | Qui |
|---|---|---|
| Convertir le module 2 (Transmissions Fresnel) au format bac + mode guidé | `js/puzzles.js` (pannes 2A à 2E) | Teora et Claude |
| Convertir le module 3 (Support de vie Lavoisier) | `js/puzzles.js` (3A à 3E) | Teora et Claude |
| Convertir le module 4 (Usine Sabatier) | `js/puzzles.js` (4A à 4E) | Teora et Claude |
| Convertir le module 5 (Habitat Fourier) | `js/puzzles.js` (5A à 5E) | Teora et Claude |
| Convertir le module 6 (Pas de tir Newton) | `js/puzzles.js` (6A à 6E) | Rainui, Teora et Claude |
| Une fois tout converti : 2 appareils par module en format Standard | `js/ui.js` (`FMT`) | Teora et Claude |
| Rendre les résultats visibles dans la base (une valeur calculée règle un appareil) | `js/ui.js`, `js/scene.js` | Teora et Claude |
| Animations de réparation et intérieur des modules | `js/scene.js`, `css/style.css` | Teora, Hauke et Claude |
| Questions Python (compléter une ligne de programme) dans 3C, 3D et 4A | `js/puzzles.js`, `css/style.css` | Teora et Claude |
| Corriger la tolérance des très petites réponses : vers 1e-16, presque toute valeur est acceptée (ex. étape guidée de 1E en joules) | `js/core.js` (`near`), `js/puzzles.js` (1E) | Hauke et Claude |
| Passer au vouvoiement les messages automatiques (« vérifie le signe », « Ta valeur est juste à une puissance de dix près ») | `js/core.js` (`judgeNum`) | Hauke et Claude |
| Ne plus afficher « Conseillé pour commencer » dans un module déjà rétabli | `js/ui.js` (`showRoom`) | Hauke et Claude |
| Permettre les formules dans les conseils de révision du bilan (`tip`) | `js/ui.js` (bilan) | Hauke et Claude |
| Relecture croisée des modules 1 et 2 (énoncés, corrections, sources), par une personne qui ne les a pas écrits | `js/puzzles.js` (1A à 2E), [`docs/relecture-croisee.md`](docs/relecture-croisee.md) | Hauke et Claude |
| Relecture croisée des modules 3 et 4 | `js/puzzles.js` (3A à 4E), [`docs/relecture-croisee.md`](docs/relecture-croisee.md) | Hauke et Claude |
| Relecture croisée des modules 5 et 6 | `js/puzzles.js` (5A à 6E), [`docs/relecture-croisee.md`](docs/relecture-croisee.md) | Hauke et Claude |
| Questions Python dans d'autres pannes (ex. 6B vecteurs vitesse, 1A décroissance radioactive) | `js/puzzles.js` | Hauke et Claude |
| Comparer les pannes au programme (BO) et lister les notions absentes, sans ajouter de panne | [`docs/couverture-programme.md`](docs/couverture-programme.md) | Hauke et Claude |
| Sons de réparation (soudure, remise sous tension) | `js/scene.js` (`Sound`) | Hauke et Claude |
| Accessibilité : partie complète au clavier et au lecteur d'écran, contrastes | `js/ui.js`, `css/style.css` | Hauke et Claude |
| Essai sur tablettes, téléphones et réseau du lycée (version fichier unique dans Moodle) | aucun, sauf correction | |
| Fiche de séance imprimable pour l'enseignant (déroulé, rôles, consignes) | `js/ui.js` (espace enseignant) ou un document à part | Hauke et Claude |
| Essai avec une classe et retours d'élèves | | |
| Décor réaliste : photo de Mars (Curiosity), mur de tempête animé, sable soufflé, mode allégé automatique | `js/scene.js`, `img/`, `outils/fichier-unique.py` | Nathan et Claude |
| Décollage en 3D : vraie carte de Mars, tempête vue d'en haut avec éclairs, nuages, Voie lactée, amarrage au Galilée | `js/espace3d.js`, `js/scene.js`, `img/` | Nathan et Claude |
| Modules réalistes à l'échelle de la photo, répartis en profondeur ; boutons « Graphismes légers / élevés » ; collerette de condensation au passage du mur du son | `js/scene.js`, `js/ui.js`, `js/espace3d.js`, `css/style.css` | Nathan et Claude |
| **Proposition à valider : guidage ciblé.** Aujourd'hui, une question ratée renvoie à toute la version guidée puis au début de la panne, même pour les questions déjà réussies. Idée : ne guider que la question ratée, puis continuer à la question suivante. Détail complet, découpage et scénarios de test : [`docs/guidage-cible.md`](docs/guidage-cible.md) | voir les tâches A à F ci-dessous | |
| Guidage ciblé, tâche A : moteur (les pannes sans `q` gardent le comportement actuel) | `js/ui.js` | |
| Guidage ciblé, tâche B : tests du rattachement des étapes guidées | `tests/verifier.js` | |
| Guidage ciblé, tâche C : étiqueter les étapes guidées des modules 1 et 2 | `js/puzzles.js` (1A à 2E) | |
| Guidage ciblé, tâche D : étiqueter les étapes guidées des modules 3 et 4 | `js/puzzles.js` (3A à 4E) | |
| Guidage ciblé, tâche E : étiqueter les étapes guidées des modules 5 et 6 | `js/puzzles.js` (5A à 6E) | |
| Guidage ciblé, tâche F : rendre `q` obligatoire et retirer l'ancien comportement (après A, C, D, E) | `tests/verifier.js`, `js/ui.js` | |

On n'ajoute, ne supprime et ne réordonne jamais une panne : le code bilan des équipes dépend de leur liste, et les anciens codes ne seraient plus lisibles.

## Crédits et licences

- Polices Latin Modern : GUST Font License.
- Données martiennes : NASA, Mars Fact Sheet.
- Paysage du décor : panorama du rover Curiosity aux « Murray Buttes », cratère Gale (NASA/JPL-Caltech/MSSS, PIA20765, domaine public), ciel retiré et couleurs retravaillées (`img/mars-murray-buttes.webp`).
- Carte de Mars du décollage en 3D : Solar System Scope, d'après les données de la NASA, licence CC BY 4.0 (https://www.solarsystemscope.com/textures/). Carte entière réduite (`img/mars-carte.webp`) et zone de Valles Marineris recadrée en pleine résolution (`img/mars-region.webp`), couleurs ramenées aux teintes « caramel » des photos de la sonde Viking 1 (NASA).
- Voie lactée : ESO/S. Brunier, licence CC BY 4.0 (https://www.eso.org/public/images/eso0932a/). Panorama réassemblé à partir de deux résolutions, niveaux du noir ajustés (`img/voie-lactee.webp`).
- Questions inspirées d'annales du baccalauréat (sources indiquées dans chaque panne).
