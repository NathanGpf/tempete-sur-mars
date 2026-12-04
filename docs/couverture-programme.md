# Couverture du programme par les 30 pannes

Comparaison entre les pannes du jeu et le programme de physique-chimie de spécialité, classe terminale, voie générale
(BO spécial n° 8 du 25 juillet 2019, [texte du programme](https://education.gouv.fr/media/11552/download)).
Ce document ne propose aucune nouvelle panne : il sert à savoir ce que le jeu fait réviser, et ce qu'il faut réviser ailleurs.

Légende : **oui** = la notion est questionnée dans au moins une panne ; **en partie** = la notion apparaît, mais une partie des
contenus du programme n'est pas questionnée ; **non** = absente du jeu. « CN » = capacité numérique (programmation).

État au 4 décembre 2026, après les questions Python de 1A et 6B. À mettre à jour si une panne change de contenu.

## En bref

- **Bien couverts** : mouvement et interactions (sauf l'aspect énergétique), énergie (thermodynamique), ondes (sauf la somme
  de signaux), transformations nucléaires (désintégration α et décroissance), titrage pH-métrique, cinétique d'ordre 1.
- **Grand absent** : la partie « Élaborer des stratégies en synthèse organique » (formules topologiques, familles fonctionnelles,
  isomérie, polymères, stratégies multi-étapes, chimie verte). Seule l'optimisation par le rendement est travaillée (4C), et la
  spectroscopie IR (4D) touche aux familles ester et acide carboxylique.
- **Autres absences notables** : titrage conductimétrique et loi de Kohlrausch, mécanisme réactionnel (flèches courbes),
  radioactivités β et γ et diagramme (N, Z), diagrammes de distribution, indicateurs colorés et solutions tampons, aspects
  énergétiques du mouvement, somme de deux signaux sinusoïdaux, cellule photovoltaïque, capteurs capacitifs.

## Constitution et transformations de la matière

| Partie du programme | Notion | Pannes | Couverture |
|---|---|---|---|
| 1.A Transformations acide-base | Transfert d'ion H<sup>+</sup>, couples acide-base, réaction acide-base | 3B, 3C, 4E | oui |
| | Couples de l'eau, de l'acide carbonique, des acides carboxyliques | 3B, 3C, 4E | oui |
| | Couples des amines ; espèce amphotère | — | non |
| 1.B Analyse physique | pH et concentration en ions oxonium | 3B, 4E | oui |
| | Absorbance, loi de Beer-Lambert | 3D | oui |
| | Conductance, conductivité, loi de Kohlrausch | — | non |
| | Spectroscopie IR : groupes caractéristiques | 4D | oui |
| | Spectroscopie UV-visible : identification d'espèces | — | non (3D utilise l'absorbance pour un dosage, pas pour identifier) |
| 1.C Analyse chimique | Titre massique, densité d'une solution | — | non |
| | Titrage avec suivi pH-métrique | 3C | oui |
| | Titrage avec suivi conductimétrique | — | non |
| | CN : quantités de matière des espèces en fonction du volume versé | — | non (le programme Python de 3C repère l'équivalence par la dérivée) |
| 2.A Cinétique | Temps de demi-réaction, loi de vitesse d'ordre 1 | 4A | oui |
| | Facteurs cinétiques, catalyse | 4A | en partie (le catalyseur est cité dans l'histoire, pas questionné) |
| | Vitesses volumiques de disparition et d'apparition | — | non |
| | CN : évolution temporelle d'une concentration | 4A | en partie (boucle `while` sur *C*(*t*), sans tracé) |
| | Mécanisme réactionnel : acte élémentaire, intermédiaire, flèches courbes | — | non |
| 2.B Transformations nucléaires | Radioactivité α, équation de réaction nucléaire, isotopes | 1A | oui |
| | Radioactivités β<sup>−</sup>, β<sup>+</sup>, γ ; stabilité, diagramme (N, Z) | — | non (seuls des distracteurs de 1A citent l'électron et le positon) |
| | Loi de décroissance, constante radioactive, demi-vie | 1B, 1A | oui |
| | Décroissance radioactive en Python (Éduscol) | 1A | oui |
| 3.A Sens d'évolution, piles | Quotient de réaction, constante d'équilibre, critère d'évolution | 4B | oui |
| | Pile, réactif limitant, capacité | 1C | oui |
| | Tension à vide ; oxydants et réducteurs usuels | — | non |
| 3.B Force des acides et des bases | *K*<sub>A</sub>, p*K*<sub>A</sub>, diagramme de prédominance | 3B | oui |
| | Acides forts et faibles, taux d'avancement final | 4E | oui |
| | Produit ionique de l'eau *K*<sub>e</sub> | — | non |
| | Diagramme de distribution, indicateurs colorés, solutions tampons | — | non |
| | CN : diagramme de distribution ; taux d'avancement final | — | non |
| 3.C Transformations forcées | Électrolyse, électrolyseur | 3A | oui |
| | Stockage et conversion de l'énergie chimique | 1C, 3A | en partie |
| 4 Synthèse organique | Optimisation : vitesse, rendement | 4C | en partie (rendement seulement) |
| | Formules topologiques, familles fonctionnelles, isomérie de constitution | 4D | en partie (familles ester et acide par l'IR) |
| | Polymères ; stratégies multi-étapes, protection ; synthèses écoresponsables | — | non |

## Mouvement et interactions

| Partie du programme | Notion | Pannes | Couverture |
|---|---|---|---|
| 1 Décrire un mouvement | Vecteurs vitesse et accélération | 6B, 6C | oui |
| | Mouvement circulaire uniforme, repère de Frenet | 6C | oui |
| | Mouvement rectiligne uniformément accéléré | 6A, 6D | oui |
| | CN : représenter des vecteurs accélération | 6B | oui |
| 2 Lois de Newton | Référentiel galiléen, deuxième loi de Newton | 6A, 6B, 6C | oui |
| | Équilibre d'un système | 6E | oui |
| | Mouvement dans un champ de pesanteur uniforme | 6B | oui |
| | Particule chargée dans un champ électrique uniforme, accélérateur linéaire | 6D | oui |
| | Aspects énergétiques (énergies cinétique, potentielle, mécanique) | 6D | en partie (théorème de l'énergie cinétique seulement) |
| | CN : évolution des grandeurs énergétiques | — | non |
| | Champ de gravitation : orbite circulaire, période, lois de Kepler | 6C | oui |
| | Satellite géostationnaire ; CN : tester les lois de Kepler sur des données | — | non |
| 3 Fluides | Poussée d'Archimède | 6E | oui |
| | Débit volumique, relation de Bernoulli, effet Venturi | 5D | oui |

## L'énergie : conversions et transferts

| Partie du programme | Notion | Pannes | Couverture |
|---|---|---|---|
| 1 Gaz parfait | Équation d'état, température thermodynamique | 3E | oui |
| 2 Premier principe | Énergie interne, premier principe, capacité thermique | 5C | oui |
| | Modes de transfert, flux et résistance thermique | 5A | oui |
| | Bilan radiatif, albédo | 5E | oui |
| | Loi de Newton, temps caractéristique | 5B | oui |

## Ondes et signaux

| Partie du programme | Notion | Pannes | Couverture |
|---|---|---|---|
| 1 Phénomènes ondulatoires | Intensité et niveau d'intensité sonore, atténuation | 2E | oui |
| | Diffraction | 2B | oui |
| | Interférences, fentes d'Young, interfrange | 2C | oui |
| | Effet Doppler | 2A | oui |
| | CN : somme de deux signaux sinusoïdaux synchrones | — | non |
| 2.A Lunette astronomique | Lunette afocale, grossissement | 2D | oui |
| 2.B Photons | Énergie du photon, effet photoélectrique, travail d'extraction | 1E | oui |
| | Absorption et émission de photons ; rendement d'une cellule photovoltaïque | — | non |
| 3 Dynamique d'un système électrique | Condensateur, circuit RC, temps caractéristique | 1D | oui |
| | Capteurs capacitifs | — | non |

## Ce que l'enseignant peut en faire

Le bilan de fin de partie indique les notions travaillées par chaque équipe. Les notions marquées **non** ci-dessus
ne sont jamais évaluées par le jeu : à prévoir dans une autre séance de révision, en priorité la synthèse organique,
qui représente une partie entière du programme.
