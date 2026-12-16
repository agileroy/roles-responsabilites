# roles-responsabilites

Jeu de formation PSM / PSPO sur les rôles et responsabilités de Scrum, en temps réel et sans publicité.

**Site : https://agileroy.github.io/roles-responsabilites/**

## Fonctionnement

- Le **formateur** crée une partie sur l'écran projeté : un **code de salle** à 4 lettres et un **QR code** s'affichent. Il anime, il ne joue pas.
- Les **participants** (10 au maximum) rejoignent depuis leur téléphone, avec le QR code ou le code, et saisissent un prénom unique dans la salle. Pas de compte.
- Avant de lancer, le formateur règle le **nombre de cartes par personne** (5 par défaut, à saisir au clavier ou avec − et +, dans la limite du maximum possible) et un **chrono** facultatif (30, 45 ou 60 secondes).
- Au lancement, chaque participant reçoit **sa propre main** : les pièges font **environ 20 % des cartes distribuées** (au plus un par main), et ne sont **jamais la première carte d'une main** : le premier tour de table n'en contient aucun, et les mains qui en ont un le jouent à des tours différents. Avec une carte chacun, le premier à jouer n'a jamais de piège. Cette règle n'est volontairement affichée nulle part dans le jeu, pour qu'on ne puisse pas en déduire les réponses.
- **Tour par tour**, le joueur actif retourne la carte suivante de sa main et la place dans le **diagramme de Venn** : Product Owner, Scrum Master, Developers, leurs intersections, le centre « Scrum Team », ou la zone **Piège** (responsabilité qui n'existe pas dans Scrum). Tout le monde voit son hésitation en direct.
- **Correction immédiate** pour toute la salle : juste, partiel ou faux, avec une explication tirée du Scrum Guide 2020, ciblée selon l'erreur commise. Le formateur passe à la carte suivante quand la discussion est terminée.
- Verdict : juste si la région est exacte ; partiel si le choix est incomplet (par exemple « Product Owner » pour une carte « Scrum Team ») ; faux sinon, et en particulier dès qu'il y a un rôle en trop (« Scrum Team » pour une carte « Product Owner ») ou entre la zone Piège et un rôle. Tout placer au centre ne rapporte donc rien.
- **Arrivée tardive** : le retardataire pioche autant de cartes qu'il en reste aux autres, dans la limite du paquet ; sinon il suit en spectateur.
- Le formateur peut **passer le tour** d'un joueur absent (la carte reste dans sa main pour son prochain tour), **retirer** un participant et **terminer** la partie à tout moment.
- **Fin de partie** : score de l'équipe, podium des trois meilleurs pourcentages (1 point par carte juste, 0,5 par carte partielle) et récapitulatif des erreurs avec leurs explications.
- Les salles sont **supprimées au bout de 24 heures** (par le navigateur du prochain formateur qui crée une partie), ou à tout moment par leur formateur.

## Mode défi

Dans la salle d'attente, le formateur choisit le **mode de jeu** : « Tour par tour » (ci-dessus, par défaut) ou **« Défi »** :

- le formateur règle le **nombre de cartes**, de 5 à tout le paquet (10 par défaut) : **les mêmes pour tout le monde**, dans le même ordre, avec environ 20 % de pièges et **au moins un**, jamais en premier ni deux de suite ;
- chacun répond **à son rythme** sur son téléphone : il choisit une région, valide, et passe à la carte suivante, **sans correction** avant la fin ;
- l'écran projeté montre le chrono, la progression de chacun et le QR code pour un retardataire (il joue les mêmes cartes, chrono lancé à son arrivée) ; le formateur peut terminer le défi à tout moment (les cartes sans réponse comptent fausses) ;
- **quand tout le monde a terminé**, les résultats s'affichent : score de l'équipe, **podium**, classement complet et, pour le débrief, les cartes les moins réussies avec les réponses données ; chacun voit son rang et ses erreurs expliquées ;
- classement aux points (1 juste, 0,5 partiel), puis **au chrono en cas d'égalité** : temps entre le lancement (ou l'arrivée) et la dernière réponse, horodaté par le serveur.

## Entraînement seul

Depuis l'accueil, « S'entraîner seul » lance une partie sans formateur ni code, pour réviser à son rythme :

- **10 cartes par défaut**, nombre modifiable au clavier (de 1 à tout le paquet), tirées au hasard, dont **environ 20 % de pièges** (au moins un dès 3 cartes), **jamais en premier ni deux de suite** ;
- même déroulé qu'en groupe (carte à retourner, Venn, correction expliquée), sans chrono ;
- à la fin : score, récapitulatif des erreurs et **« Rejouer mes erreurs »**, qui relance une partie avec uniquement les cartes ratées.

Tout se passe dans le navigateur, sans Firebase : rien n'est enregistré, et l'entraînement reste disponible même si le service temps réel est injoignable.

## Paquet de cartes

Le paquet est dans [`site/data/cards.json`](site/data/cards.json) : pour chaque carte, son texte, sa bonne région (`po`, `sm`, `dev`, `po-sm`, `po-dev`, `sm-dev`, `team` ou `trap`), une explication générale, la section du Scrum Guide 2020, et des explications ciblées par mauvaise région (`errors`). Vocabulaire : traduction française officielle du Scrum Guide, avec « Product Goal », « Sprint Goal » et « refinement » gardés en anglais.

Après une modification, `npm run cartes` régénère [`docs/cartes.md`](docs/cartes.md), la vue de relecture ; `npm test` vérifie le format du paquet.

## Réseau d'entreprise

Le VPN de l'entreprise (proxy Zscaler) bloque GitHub Pages et Firebase : jouer hors VPN, et faire rejoindre les participants bloqués depuis leur téléphone avec le QR code.

## Tuto vidéo

Un tuto de 1 min 15, intégré directement dans le bandeau de l'accueil (lecteur à droite du texte, 540 px au plus), montre comment rejoindre une partie, puis une révision seul de bout en bout (placer une carte, correction, pièges, erreurs à revoir) et le principe d'une partie en groupe. Fichiers : `site/video/tuto.mp4`, aperçu `.jpg`, sous-titres `.vtt` (la vidéo ne se charge qu'à la lecture).

## Architecture

Site statique (HTML/CSS/JavaScript, sans build) publié sur GitHub Pages ; l'état partagé des salles est dans Firebase Realtime Database (connexion anonyme), sous la branche `rolesGame`.

- `site/js/game-core.js` : logique métier pure (verdict, explications, tirage, joueur suivant, retardataires, scores, podium), testée avec Node.js ;
- `site/js/game-store.js` : actions de la partie et réactions automatiques du navigateur du formateur (révéler une carte, admettre un retardataire) ;
- `site/js/firebase-db.js` : seul module qui parle à Firebase ;
- `site/js/memory-db.js` : base en mémoire de même interface, pour les tests de parcours et le **mode démo** (`?demo` dans l'adresse : les onglets d'un même navigateur partagent une partie, sans Firebase) ;
- `site/js/venn.js` : diagramme de Venn en SVG ; `site/js/ui.js` : interface ; `site/js/app.js` : point d'entrée ;
- `site/vendor/` : générateur de QR code `qrcode-generator` 1.4.4 (licence MIT) ;
- `database.rules.json` : règles de sécurité de la base, limitées à la branche `rolesGame`, dans le projet Firebase propre au jeu (`roles-responsabilites-vleroy`, désigné par `firebase.json` et `.firebaserc`). Elles sont publiées automatiquement à chaque push sur `main`, après les tests, par le job `rules` du workflow (Firebase CLI avec le compte de service du secret `FIREBASE_SERVICE_ACCOUNT`) ; sans ce secret, le job est sauté avec un avertissement et les règles sont à publier à la main dans la console Firebase.

## Développement

```sh
npm test                                          # logique métier, paquet de cartes, parcours de partie, règles
npm run cartes                                    # régénère docs/cartes.md
python3 -m http.server 8765 --directory site      # puis http://localhost:8765/?demo
```

Chaque push sur `main` lance les tests, publie les règles Firebase puis publie `site/` sur GitHub Pages ; un test en échec bloque les deux publications.

## Méthode

Le projet suit le développement piloté par les spécifications avec [OpenSpec](https://github.com/Fission-AI/OpenSpec) : `openspec/specs/` décrit le comportement attendu, `openspec/changes/` les changements en cours. Commandes Claude Code : `/opsx:explore`, `/opsx:propose`, `/opsx:apply`, `/opsx:archive`.

## Points forts et points à revoir

À la fin d'un entraînement, le score est détaillé par rôle (Product Owner, Scrum Master, Developers, cartes pièges) : une carte compte pour chacun des groupes de sa bonne réponse. Le groupe le plus faible sous 75 % est signalé « À revoir en priorité » ; « Rejouer mes erreurs » relance les cartes ratées.
