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
Quand la pull request d'une tâche est fusionnée, passez son état à « Fait » avec le numéro de la pull request.

| Tâche | Fichiers | Qui | État |
|---|---|---|---|
| Convertir le module 2 (Transmissions Fresnel) au format bac + mode guidé | `js/puzzles.js` (pannes 2A à 2E) | Teora et Claude | Fait (#3) |
| Convertir le module 3 (Support de vie Lavoisier) | `js/puzzles.js` (3A à 3E) | Teora et Claude | Fait (#4) |
| Convertir le module 4 (Usine Sabatier) | `js/puzzles.js` (4A à 4E) | Teora et Claude | Fait (#5) |
| Convertir le module 5 (Habitat Fourier) | `js/puzzles.js` (5A à 5E) | Teora et Claude | Fait (#8) |
| Convertir le module 6 (Pas de tir Newton) | `js/puzzles.js` (6A à 6E) | Rainui, Teora et Claude | Fait (#10) |
| Une fois tout converti : 2 appareils par module en format Standard | `js/ui.js` (`FMT`) | Teora et Claude | Fait (#11) |
| Rendre les résultats visibles dans la base (une valeur calculée règle un appareil) | `js/ui.js`, `js/scene.js` | Teora et Claude | Fait (#7) |
| Animations de réparation et intérieur des modules | `js/scene.js`, `css/style.css` | Teora, Hauke et Claude | Fait (#12, #28) |
| Questions Python (compléter une ligne de programme) dans 3C, 3D et 4A | `js/puzzles.js`, `css/style.css` | Teora et Claude | Fait (#6) |
| Corriger la tolérance des très petites réponses : vers 1e-16, presque toute valeur est acceptée (ex. étape guidée de 1E en joules) | `js/core.js` (`near`), `js/puzzles.js` (1E) | Hauke et Claude | Fait (#15) |
| Passer au vouvoiement les messages automatiques (« vérifie le signe », « Ta valeur est juste à une puissance de dix près ») | `js/core.js` (`judgeNum`) | Hauke et Claude | Fait (#16) |
| Ne plus afficher « Conseillé pour commencer » dans un module déjà rétabli | `js/ui.js` (`showRoom`) | Hauke et Claude | Fait (#17) |
| Permettre les formules dans les conseils de révision du bilan (`tip`) | `js/ui.js` (bilan) | Hauke et Claude | Fait (#18) |
| Relecture croisée des modules 1 et 2 (énoncés, corrections, sources), par une personne qui ne les a pas écrits | `js/puzzles.js` (1A à 2E), [`docs/relecture-croisee.md`](docs/relecture-croisee.md) | Hauke et Claude | Fait (#27) |
| Relecture croisée des modules 3 et 4 | `js/puzzles.js` (3A à 4E), [`docs/relecture-croisee.md`](docs/relecture-croisee.md) | Hauke et Claude | Fait (#27) |
| Relecture croisée des modules 5 et 6 | `js/puzzles.js` (5A à 6E), [`docs/relecture-croisee.md`](docs/relecture-croisee.md) | Hauke et Claude | Fait (#27) |
| Questions Python dans d'autres pannes (ex. 6B vecteurs vitesse, 1A décroissance radioactive) | `js/puzzles.js` | Hauke et Claude | Fait (#21) |
| Comparer les pannes au programme (BO) et lister les notions absentes, sans ajouter de panne | [`docs/couverture-programme.md`](docs/couverture-programme.md) | Hauke et Claude | Fait (#22) |
| Sons de réparation (soudure, remise sous tension) | `js/scene.js` (`Sound`) | Hauke et Claude | Fait (#20) |
| Accessibilité : partie complète au clavier et au lecteur d'écran, contrastes | `js/ui.js`, `css/style.css` | Hauke et Claude | Fait (#25 : clavier et lecteur d'écran ; #50 : contrastes) |
| Essai sur tablettes, téléphones et réseau du lycée (version fichier unique dans Moodle) | aucun, sauf correction | | À faire |
| Fiche de séance imprimable pour l'enseignant (déroulé, rôles, consignes) | `js/ui.js` (espace enseignant) ou un document à part | Hauke et Claude | Fait (#24) |
| Essai avec une classe et retours d'élèves | | | À faire |
| Décor réaliste : photo de Mars (Curiosity), mur de tempête animé, sable soufflé, mode allégé automatique | `js/scene.js`, `img/`, `outils/fichier-unique.py` | Nathan et Claude | Fait (#30) |
| Décollage cinématique : gros plan 2D puis 3D avec vraie carte de Mars, tempête vue d'en haut avec éclairs, nuages, Voie lactée, amarrage au Galilée, bouton « Revoir le décollage » | `js/espace3d.js`, `js/scene.js`, `img/` | Nathan et Claude | Fait (#32) |
| Bâtiments mieux intégrés à la photo : ombres portées, sable au pied, contre-jour, navette accordée | `js/scene.js` | Hauke et Claude | Fait (#31, #34) ; en graphismes élevés, remplacé par les modules réalistes (#35), sable au pied conservé |
| Guidage ciblé : une question ratée ne guide que cette question, puis on passe à la suivante ; mini-guidage au choix après le premier ; reprise limitée aux questions ratées. Détail : [`docs/guidage-cible.md`](docs/guidage-cible.md) | `js/ui.js`, `js/puzzles.js` (`q` des étapes guidées), `tests/verifier.js` | Nathan et Claude | Fait (#33) |
| Modules réalistes à l'échelle de la photo, répartis en profondeur ; boutons « Graphismes légers / élevés » ; collerette de condensation au passage du mur du son | `js/scene.js`, `js/ui.js`, `js/espace3d.js`, `css/style.css` | Nathan et Claude | Fait (#35) |
| L'alerte des dix minutes ne ferme plus la panne en cours | `js/ui.js` | Hauke et Claude | Fait (#26) |
| Vue en coupe à l'échelle des modules réalistes : la coupe (15 m de large) est plus grande que certains modules, comme la centrale au loin | `js/scene.js` (`drawInterior`) | Hauke et Claude | Fait (#38) |
| Graphismes légers choisis automatiquement sur les ordinateurs modestes (mesure au démarrage ; le choix de l'équipe reste prioritaire) | `js/scene.js`, `js/ui.js` | Hauke et Claude | Fait (#51) |
| Bilan d'équipe à imprimer ou à enregistrer en PDF (notions à revoir, plan de révision) | `js/ui.js`, `css/style.css` | Hauke et Claude | Fait (#52) |
| Mode jour / nuit : boutons soleil / lune dans le bandeau ; coucher de Soleil lent (fondu) et lever qui rebondit, Phobos qui se lève à l'ouest, étoiles et Voie lactée, lumières de la base, éclairs dans la tempête ; en graphismes élevés, ombres qui suivent le Soleil ; nuit simple en graphismes légers | `js/scene.js`, `js/ui.js`, `css/style.css` | Nathan et Claude | Fait (#41) |
| Tempête vue d'en haut pixelisée dans la vue finale, une fois amarré au Galilée (constaté après un décollage lancé de nuit, [capture](docs/captures/tempete-pixelisee.jpg)). Piste non vérifiée : la 3D baisse sa résolution quand l'ordinateur ne suit plus, et les calques de nuit `#nuit` et `#lumieres` (en `mix-blend-mode`) restent mélangés à chaque image pendant la 3D ; les masquer (`display: none`) pendant la 3D, puis comparer avec un décollage de jour | `js/espace3d.js`, `js/scene.js` | Teora et Claude | Fait (#49) : cause trouvée, la résolution tombait au minimum après l'amarrage (30 images/s prises pour de la lenteur), de jour comme de nuit |
| Lisser la tempête vue d'en haut pendant toute la montée 3D (bords en escalier, grain, blocs quand l'ordinateur ralentit), en plus de la vue finale prise par Teora : à coordonner avec elle | `js/espace3d.js` | Teora et Claude | Fait (#55) |
| Décollage 3D de nuit, 1 : Mars vue d'orbite côté nuit (planète sombre, terminateur, tempête éclairée par ses éclairs) quand la base est de nuit | `js/espace3d.js`, `js/scene.js` | | À faire |
| Décollage 3D de nuit, 2 : lumières de la base (hublots, balises, projecteurs) vues d'en haut pendant la montée de nuit | `js/espace3d.js` | | À faire |
| Décollage 3D de nuit, 3 : lever de Soleil vu depuis l'orbite pendant la montée, et raccord avec la nuit du gros plan 2D (voile `#nuit`) | `js/espace3d.js`, `js/scene.js` | | À faire |
| Lever du Soleil sans « yoyo » : au passage à « Jour », le Soleil monte, redescend puis remonte avant de s'arrêter (rebond de `easePop` dans `stepTod`) ; le remplacer par une montée douce qui ralentit jusqu'à l'arrêt | `js/scene.js` | Hauke et Claude | En cours |
| Espace enseignant : bouton « Voir le décollage » (séquence complète, de jour ou de nuit, sans partie en cours ni enregistrement) | `js/ui.js`, `js/scene.js` | Teora et Claude | Fait (#44) |
| Décollage en graphismes élevés : rendre plus fluide le passage du gros plan 2D (5 premières secondes) à la 3D ; les deux parties ne sont pas dessinées de la même façon et le changement se voit (constaté par Teora, de jour, en fin de partie comme avec « Voir le décollage » de l'espace enseignant) | `js/scene.js`, `js/espace3d.js` | | À faire (proposé à Nathan) |

On n'ajoute, ne supprime et ne réordonne jamais une panne : le code bilan des équipes dépend de leur liste, et les anciens codes ne seraient plus lisibles.

## Crédits et licences

- Polices Latin Modern : GUST Font License.
- Données martiennes : NASA, Mars Fact Sheet.
- Paysage du décor : panorama du rover Curiosity aux « Murray Buttes », cratère Gale (NASA/JPL-Caltech/MSSS, PIA20765, domaine public), ciel retiré et couleurs retravaillées (`img/mars-murray-buttes.webp`).
- Carte de Mars du décollage en 3D : Solar System Scope, d'après les données de la NASA, licence CC BY 4.0 (https://www.solarsystemscope.com/textures/). Carte entière réduite (`img/mars-carte.webp`) et zone de Valles Marineris recadrée en pleine résolution (`img/mars-region.webp`), couleurs ramenées aux teintes « caramel » des photos de la sonde Viking 1 (NASA).
- Voie lactée : ESO/S. Brunier, licence CC BY 4.0 (https://www.eso.org/public/images/eso0932a/). Panorama réassemblé à partir de deux résolutions, niveaux du noir ajustés (`img/voie-lactee.webp`).
- Questions inspirées d'annales du baccalauréat (sources indiquées dans chaque panne).
