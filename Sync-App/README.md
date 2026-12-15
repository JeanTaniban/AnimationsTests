# Sync — prototype V0

PWA statique sans dépendance de build. HTML/CSS/JavaScript modules (choix de simplicité, migration TypeScript possible). Une timeline partagée, quatre types de pistes, enregistrement et import, commentaires, projets indépendants et API GitHub. Les métadonnées et les audios sont dans ../Sync-Data/projects/<UUID>/.

## Démarrage local
Depuis la racine du dépôt :
```sh
python3 -m http.server 8000
```
Ouvrir http://localhost:8000/Sync-App/ dans Chrome sur l'ordinateur. Pour Android, déployer les fichiers de Sync-App/ sur un hébergement HTTPS approuvé (GitHub Pages si disponible). Une URL HTTP sur le réseau local n'est pas suffisante pour les API sécurisées du micro et de la PWA. La publication Pages n'est pas activée par ce commit. Le dépôt privé peut nécessiter un plan GitHub compatible avec Pages ; ne pas le rendre public sans accord du propriétaire.

## Configuration
1. Ouvrir Configuration, définir prénom et couleur.
2. Générer un PAT GitHub à granularité fine, avec accès au dépôt JeanTaniban/AnimationsTests et Contents: Read and write (seuls les droits nécessaires). Un compte disposant des droits peut créer un token distinct par appareil. Ne jamais coller le token dans Git ou les logs.
3. Coller le token dans l'application. Par défaut il reste en mémoire ; la case Mémoriser l'enregistre en local sur cet appareil (risque en cas de script malveillant ou accès à l'appareil). Révoquer les tokens inutilisés.

## Utilisation
Créer/choisir un projet, sélectionner une piste, placer le curseur, enregistrer/importer ou ajouter un commentaire écrit. Lecture simultanée des pistes audio actives, mute/solo/volume. Cliquer sur un clip pour modifier ses propriétés (prototype par dialogues natifs). Renommer ou archiver un projet sans effacer ses fichiers. Le JSON est exportable. Le dépôt contient les fichiers sources audio.
Enregistrement et édition locale avant synchronisation. Poll toutes les 10 s au premier plan, tentative après 2 s d'inactivité, et à l'ouverture/reconnexion. Les contrôles sont momentanément bloqués pendant les opérations réseau, l'enregistrement ou la lecture ; le polling est différé pendant ces opérations. Un audio est envoyé avant le manifeste. Limite provisoire : 10 Mio par clip. Les clips téléchargés ou enregistrés restent en IndexedDB, sous réserve de la politique de stockage du navigateur.

## Conflits
La fusion à trois voies combine les objets modifiés indépendamment. Si le même objet est modifié de deux côtés, le projet reste en conflit et le brouillon est conservé. Exporter le JSON (local/base/distant) pour préparer une résolution manuelle ; aucune résolution automatique destructive. La V0 n'a pas encore d'écran de résolution interactive.

## Validation et limites
```sh
node Sync-App/tests/core.test.mjs
node --check Sync-App/app.mjs
```
Tests de validation/fusion/filtrage audio du noyau : 10 scénarios. Le navigateur, l'installation Android, le PAT, le réseau GitHub, la capture et la lecture réelle doivent être testés sur deux appareils avant recette. Le prototype ne comprend pas encore le découpage graphique, les formes d'onde, glisser-déposer, undo/redo ou import/export ZIP complet. Les commentaires, les fichiers et les anciens commits restent visibles à toute personne ayant accès au dépôt. Le token donne accès à l'ensemble du dépôt, pas à un seul dossier.
