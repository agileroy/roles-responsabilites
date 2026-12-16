# Challenge Mode Specification

## Purpose
Mode « Défi » d'une partie en salle : tout le monde répond aux mêmes cartes, chacun à son rythme sur son téléphone, sans correction avant la fin ; quand tout le monde a terminé, résultats, podium et classement, le chrono départageant les ex aequo. Couvre `site/js/game-core.js` (tirage, classement), `site/js/game-store.js` (lancement, réponses, fin automatique), l'interface de `site/js/ui.js` et les nœuds `meta/mode`, `meta/challengeCount`, `meta/challengeCards` et `answers` de `database.rules.json`.

## Requirements

### Requirement: Choix du mode
Dans la salle d'attente, le formateur SHALL choisir le mode de jeu : « Tour par tour » (par défaut, le déroulé habituel) ou « Défi ». En mode Défi, le réglage du nombre de cartes SHALL porter sur les cartes communes à tous (de 5 à toutes les cartes du paquet, 10 par défaut, avec − et + ou au clavier, une valeur hors bornes étant ramenée dans les bornes), et le chrono par carte SHALL être masqué. La salle d'attente des participants SHALL annoncer le mode Défi, le nombre de cartes et la règle de départage. Une nouvelle partie créée depuis l'écran de fin d'un défi SHALL garder le mode Défi et son nombre de cartes.

#### Scenario: Réglage du défi
- **GIVEN** une salle en mode Défi
- **WHEN** le formateur saisit 3 cartes
- **THEN** le nombre de cartes est ramené à 5

### Requirement: Mêmes cartes pour tous
Au lancement d'un défi, le jeu SHALL tirer une seule suite de cartes différentes, la même pour tous les participants, dans le même ordre : environ 20 % de pièges et au moins un, jamais en premier ni deux de suite (même règle que l'entraînement seul). L'heure de lancement SHALL être enregistrée par le serveur.

#### Scenario: Un piège au moins
- **GIVEN** un défi de 5 cartes
- **WHEN** la partie est lancée
- **THEN** les 5 cartes sont identiques pour tous, contiennent au moins un piège, et la première n'en est pas un

### Requirement: Réponses à son rythme, sans correction
Chaque participant SHALL voir les cartes une à une sur son téléphone, choisir une région et valider ; la validation est définitive et passe à la carte suivante. Aucun verdict ni explication MUST NOT être affiché avant la fin du défi. Chaque réponse SHALL être horodatée par le serveur ; les règles de sécurité MUST n'accepter que les réponses du participant lui-même, une seule fois par carte, pendant un défi en cours. Le participant SHALL voir son chrono et sa progression ; une fois toutes ses cartes répondues, il SHALL voir son temps et le nombre de participants qui ont terminé.

#### Scenario: Pas de correction pendant le défi
- **GIVEN** Julie qui valide « Product Owner » pour une carte « Scrum Master »
- **WHEN** elle valide
- **THEN** la carte suivante s'affiche, sans verdict

### Requirement: Suivi par le formateur
Pendant le défi, l'écran du formateur SHALL afficher le chrono depuis le lancement, la progression de chaque participant (cartes répondues, puis son temps quand il a terminé), le nombre de participants qui ont terminé, et le QR code pour un retardataire. Il SHALL pouvoir retirer un participant et terminer le défi à tout moment ; les cartes sans réponse comptent alors comme fausses.

### Requirement: Arrivée tardive pendant un défi
Un participant qui rejoint un défi en cours SHALL jouer les mêmes cartes, avec un chrono qui part de son arrivée.

### Requirement: Fin automatique
Quand tous les participants non retirés ont répondu à toutes les cartes, le navigateur du formateur SHALL terminer la partie, et les résultats SHALL s'afficher pour tout le monde.

#### Scenario: Le dernier termine
- **GIVEN** un défi à 3 participants dont 2 ont terminé
- **WHEN** le troisième valide sa dernière carte
- **THEN** l'écran de fin s'affiche chez tout le monde

### Requirement: Classement, podium et départage au chrono
Le score d'un participant SHALL être la somme de ses points (1 juste, 0,5 partiel, 0 faux) sur toutes les cartes du défi. Le classement SHALL ordonner les participants par points décroissants, puis cartes répondues décroissantes, puis temps croissant : à score égal, le plus rapide l'emporte. Le temps d'un participant SHALL être l'écart entre le lancement (ou son arrivée, s'il est arrivé après) et sa dernière réponse. Seuls des participants à égalité parfaite (mêmes points, même temps) partagent un rang. L'écran de fin SHALL afficher le score de l'équipe, un podium des trois premiers rangs avec score et temps, et le classement complet. Le formateur SHALL voir, pour le débrief, les cartes ratées par au moins un participant (les moins réussies d'abord) avec le nombre de bonnes réponses, les autres réponses données et l'explication ; chaque participant SHALL voir son score, son temps, son rang et ses propres erreurs expliquées.

#### Scenario: Départage au chrono
- **GIVEN** Julie et Marc avec 4 points chacun, Julie en 48,3 s et Marc en 52,1 s
- **WHEN** les résultats s'affichent
- **THEN** Julie est 1re et Marc 2e
