## 1. Logique

- [x] 1.1 Tirage commun, bornes (5 à tout le paquet), classement points puis temps, podium, bilan par carte (`game-core.js`). Vérification : `tests/challenge.test.mjs`.
- [x] 1.2 Lancement, réponses horodatées, retardataires, fin automatique (`game-store.js`). Vérification : parcours complet sur la base en mémoire.
- [x] 1.3 Règles Firebase des nouveaux nœuds. Vérification : `tests/rules.test.mjs`.

## 2. Interface

- [x] 2.1 Choix du mode et réglage du nombre de cartes dans la salle d'attente ; annonce côté participant.
- [x] 2.2 Parcours du participant (carte, Venn, validation, chrono, attente) et suivi du formateur.
- [x] 2.3 Écran de fin : podium avec temps, classement, cartes à revoir (formateur), erreurs personnelles (participant). Vérification : parcours en mode démo (formateur + 2 participants) dans Chrome, sans erreur JavaScript.
