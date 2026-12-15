# Déploiement de Sync
Le dépôt AnimationsTests a été rendu public par son propriétaire pour activer Pages. Les ressources et leur historique sont donc publics ; ne jamais y enregistrer de contenu confidentiel. Le code de la PWA est indépendant de la visibilité des données ; le navigateur communique avec l'API GitHub par HTTPS via un PAT fourni localement.

## GitHub Pages (si disponible pour ce dépôt)
Dans Settings > Pages, choisir GitHub Actions comme source. Lancer manuellement Actions > Sync — publier la PWA. Ce workflow ne publie que sept fichiers de l'interface, pas Sync-Data/, output/, audio/, ni l'historique. Il faut vérifier que Pages est autorisé par le plan et les réglages du dépôt. Après une modification du code sur main, Sync — tests V0 exécute la suite de tests ; seul un succès déclenche la publication automatique du commit testé. Les modifications de Sync-Data ne déclenchent pas ces tests ni la publication. Le lancement manuel reste disponible. L'URL exacte est fournie par le workflow après succès.

Alternative : héberger les sept fichiers statiques sur un hébergement HTTPS distinct (idéalement origine dédiée), sans secret dans les fichiers. Le dépôt de données reste le même. Ne pas publier toute la racine du dépôt. Une instance locale peut être testée avec python3 -m http.server 8000 depuis Sync-App/ et Chrome sur http://localhost:8000.

## Recette Android
Ouvrir l'URL HTTPS, installer depuis Chrome, autoriser le microphone. Générer un PAT limité au dépôt avec Contents: Read and write ; préférer un token par appareil et ne pas le mémoriser sur un appareil partagé. Le PAT autorise l'ensemble du dépôt, pas uniquement Sync-Data. Les autres applications servies sur la même origine peuvent accéder au stockage du navigateur : une origine dédiée est préférable.
Créer un projet fictif, ajouter deux enregistrements et deux commentaires depuis deux appareils, contrôler le mixage, couper le réseau, vérifier la reprise et la conservation des données. Ne déclarer cette recette validée que lorsque les deux appareils physiques ont été testés.
