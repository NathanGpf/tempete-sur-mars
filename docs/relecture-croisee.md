# Relecture croisée des 30 pannes (modules 1 à 6)

Relecture faite par Hauke et Claude, qui n'ont écrit aucune de ces pannes, le 4 décembre 2026, sur la version de `main`
qui contient les modules 1 à 6 au format bac. Ce document dit ce qui a été vérifié, ce qui a été corrigé, et ce qui reste
à trancher par l'équipe.

## Ce qui a été vérifié

- **Énoncés, questions, aides, corrections et « À retenir »** des 30 pannes, en entier, pour le premier jeu de valeurs ;
  les phrases qui dépendent des valeurs (verdicts, comparaisons) ont été contrôlées dans le code pour les deux autres.
- **Réponses** : la dernière réponse numérique de chaque panne a été recalculée indépendamment du code du jeu (script
  Python à part, formules du cours) pour les 3 jeux de valeurs, soit 84 valeurs : **aucun écart** avec `tests/references.js`.
  Les réponses intermédiaires et les messages d'erreur ciblés ont été contrôlés à la main pour le premier jeu de valeurs.
- **Données physiques** : constantes, données martiennes (g = 3,71 m·s<sup>−2</sup>, masse et rayon de Mars, éclairement
  solaire 586 W·m<sup>−2</sup>, albédo 0,25, masse volumique de l'atmosphère, distance et taille de Phobos), données nucléaires
  (énergies α du plutonium 238, de l'américium 241 et du polonium 210), travaux d'extraction, p*K*<sub>A</sub> : toutes
  cohérentes avec les valeurs de référence usuelles.
- **Sources** : trois sources citées ont été vérifiées dans les annales publiées (bac 2026 Amérique du Nord jour 1
  exercice 2 « L'effet photoélectrique et ses applications », bac 2026 Amérique du Nord jour 2 exercice 2 « HOPE, l'espoir
  du dihydrogène vert », bac 2025 Asie jour 2 exercice 3 « Paiement sans contact ») ; les autres n'ont pas été vérifiées une à une.

## Corrigé dans cette relecture

| Panne | Problème | Correction |
|---|---|---|
| 1A | Question « pourquoi sont-ils isotopes ? » sans explication après une mauvaise réponse | Ajout d'une explication (`why`) |
| 3B | Deux erreurs ciblées avaient la même valeur (rapport inversé, exposant de mauvais signe) : le second message ne s'affichait jamais | Un seul message, qui couvre les deux causes |
| 1C | Une erreur ciblée faisait doublon avec une autre (même valeur, même message) | Doublon retiré |

Aucune réponse attendue, aucun jeu de valeurs et aucun identifiant n'a changé : codes bilan et références intacts.

## À trancher par l'équipe

1. **5C (Remise en température)** : la capacité thermique massique donnée, 1,0 × 10<sup>3</sup> J·kg<sup>−1</sup>·K<sup>−1</sup>,
   est celle de l'air à pression constante. Dans un habitat fermé, le volume est constant et la valeur adaptée serait
   plutôt 0,72 × 10<sup>3</sup>. C'est la valeur habituelle des sujets de bac, donc acceptable ; si on la change, il faut
   mettre à jour les réponses et `tests/references.js`.
2. **5E (Température de Mars)** : la source est le Concours général 2021, pas une annale du bac (la panne le signale).
   `CLAUDE.md` demande des annales du bac : chercher un sujet de bac sur le bilan radiatif, ou accepter l'exception.
3. **3C (Dosage de l'eau recyclée)** : le programme Python prend `V_E = V[i_max]`, le début de l'intervalle où la dérivée
   est maximale. C'est une approximation (le milieu de l'intervalle serait plus juste) : acceptable au niveau bac,
   mais on peut le dire dans la correction.
4. **Couverture du programme** : voir `docs/couverture-programme.md` (synthèse organique absente notamment).

## Méthode, pour refaire une relecture

- Exporter le texte de chaque panne pour les 3 jeux de valeurs (énoncé, questions, aides, corrections) et le lire en entier.
- Recalculer les réponses avec un outil indépendant du jeu (calculatrice, tableur ou script à part), puis comparer.
- Chercher les questions à choix sans explication et les erreurs ciblées qui tombent sur la même valeur.
