# Sync — prototype V0

PWA statique sans dépendance de build. HTML/CSS/JavaScript modules (choix de simplicité, migration TypeScript possible). Une timeline partagée, quatre types de pistes, enregistrement et import, commentaires, projets indépendants et API GitHub. Les métadonnées et les audios sont dans ../Sync-Data/projects/<UUID>/.

## Démarrage local
Depuis la racine du dépôt :
```sh
python3 -m http.server 8000
```
Ouvrir http://localhost:8000/Sync-App/ dans Chrome sur l'ordinateur. Pour Android, déployer les fichiers de Sync-App/ sur un hébergement HTTPS approuvé (GitHub Pages si disponible). Une URL HTTP sur le réseau local n'est pas suffisante pour les API sécurisées du micro et de la PWA. La PWA est publiée à https://jeantaniban.github.io/AnimationsTests/ ; la publication automatique du code testé est configurée. Voir [le guide de déploiement](../docs/SYNC_DEPLOYMENT.md). Le dépôt est actuellement public ; les audios et leur historique le sont également. Ne pas enregistrer de données confidentielles.

## Configuration
1. Ouvrir Configuration, définir prénom et couleur.
2. Générer un PAT GitHub à granularité fine, avec accès au dépôt JeanTaniban/AnimationsTests et Contents: Read and write (seuls les droits nécessaires). Un compte disposant des droits peut créer un token distinct par appareil. Ne jamais coller le token dans Git ou les logs.
3. Coller le token dans l'application. Par défaut il reste en mémoire ; la case Mémoriser l'enregistre en local sur cet appareil (risque en cas de script malveillant ou accès à l'appareil). Révoquer les tokens inutilisés.

## Utilisation
Créer/choisir un projet, sélectionner une piste, placer le curseur, enregistrer/importer ou ajouter un commentaire écrit. Lecture simultanée des pistes audio actives, mute/solo/volume. Cliquer sur un clip ouvre un formulaire intégré avec position, durée, piste, commentaire et suppression. La barre de transport est en bas sur mobile. Avant d'enregistrer, activer « Écouter les pistes pendant la prise » pour jouer les audios actifs depuis le curseur. Le clip temporaire grandit en direct ; l'enregistrement continue après la fin des pistes existantes. Terminer arrête aussi l'écoute et sauvegarde la prise. Utiliser un casque pour éviter la reprise du haut-parleur par le microphone. La latence matérielle n'est pas compensée. Renommer ou supprimer un projet depuis le menu ⋯. Supprimer retire le projet de tous les appareils après synchronisation (archived=true) ; audios, historique et outputs restent conservés. Le JSON est exportable. Le dépôt contient les fichiers sources audio.
Enregistrement et édition locale avant synchronisation. Poll toutes les 10 s au premier plan, tentative après 2 s d'inactivité, et à l'ouverture/reconnexion. Depuis V0.4, la synchronisation réseau n'utilise plus le verrou d'édition. Elle envoie un instantané immuable, puis intègre les réponses lorsque l'interface est disponible ; les modifications locales ultérieures sont rebasées et envoyées ensuite. Le bouton de conflit peut être ouvert pendant une synchronisation active ; le choix est sauvegardé et traité par la file réseau. Les nouveaux projets ont deux pistes Dialogue, puis Voix off, Commentaire vocal et Commentaire écrit. Les projets existants ne sont pas migrés. Les requêtes expirent après 30 s si la connexion ne répond pas. Un verrou navigateur évite l'édition dans deux onglets du même profil lorsque Web Locks est disponible. Les clips superposés sont répartis sur des rangées distinctes. Un audio est envoyé avant le manifeste. Limite provisoire : 10 Mio par clip. Les clips téléchargés ou enregistrés restent en IndexedDB, sous réserve de la politique de stockage du navigateur.

## Conflits
La fusion à trois voies combine automatiquement les modifications indépendantes. En cas de conflit, le bouton « Résoudre le conflit » donne deux choix : récupérer la version Sync (remplace entièrement le projet local par le manifeste GitHub) ou imposer ma version locale (remplace entièrement le manifeste de ce projet sur GitHub, avec le SHA frais et les audios préalablement envoyés). Aucun force-push de branche. Un projet absent peut être recréé en imposant le local ou retiré en récupérant le distant. Le choix reste en attente si le réseau échoue. Une sauvegarde locale est créée avant le remplacement. Les modifications postérieures au choix sont protégées par rebase ou conflit explicite. Export JSON local/base/distant disponible.

## Validation et limites
```sh
node Sync-App/tests/core.test.mjs
node --check Sync-App/app.mjs
```
16 tests du noyau et 13 scénarios Chromium (API simulée, microphone virtuel), dont les deux choix de résolution, conflit structurel, suppression synchronisée et édition pendant réseau ralenti, réussis sur [GitHub Actions](https://github.com/JeanTaniban/AnimationsTests/actions/runs/49660629324), commit d8cc538. Les tests navigateur sont dans tests/browser.test.mjs et s'exécutent via le workflow Sync — tests V0. L'installation Android, le PAT réel, les échanges avec l'API GitHub réelle et le mixage sur appareils physiques restent à valider. Le prototype ne comprend pas encore le découpage graphique, les formes d'onde, glisser-déposer, undo/redo ou import/export ZIP complet. Les commentaires, les fichiers et les anciens commits restent visibles à toute personne ayant accès au dépôt. Le token donne accès à l'ensemble du dépôt, pas à un seul dossier.
