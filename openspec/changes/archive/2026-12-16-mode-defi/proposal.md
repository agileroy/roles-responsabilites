## Why

En équipe, chacun tire une carte à son tour puis on débriefe ensemble. Les formateurs veulent aussi un format plus compétitif : tout le monde répond aux mêmes cartes en même temps, et un podium désigne les meilleurs, le chrono départageant les ex aequo.

## What Changes

- Nouveau réglage **Mode de jeu** dans la salle d'attente : « Tour par tour » (inchangé, par défaut) ou « Défi ».
- **Défi** : de 5 cartes à tout le paquet (10 par défaut), les mêmes pour tous, avec au moins un piège (environ 20 %, jamais en premier ni deux de suite). Chacun répond à son rythme sur son téléphone, sans correction avant la fin ; réponses horodatées par le serveur.
- Écran de suivi du formateur : chrono, progression de chacun, retardataires, fin anticipée.
- Fin automatique quand tout le monde a terminé : score d'équipe, podium avec temps, classement complet (points, puis temps), cartes à revoir pour le débrief, erreurs de chacun sur son téléphone.
- Règles Firebase : `meta/mode`, `meta/challengeCount`, `meta/challengeCards`, `answers/$uid/$i` (écrites par le participant lui-même, une fois, pendant un défi).

## Capabilities

### New Capabilities

- `challenge-mode` : mode Défi d'une partie en salle.

### Modified Capabilities

_Aucune : le mode tour par tour reste le comportement par défaut._

## Impact

`site/js/game-core.js`, `site/js/game-store.js`, `site/js/ui.js`, `site/index.html`, `site/app.css`, `database.rules.json`, `tests/challenge.test.mjs`, `tests/rules.test.mjs`, `README.md`.
