# AnimationsTests — production d'animation 2.5D

Deux fonctions complémentaires : **Sync**, carnet collaboratif audio/texte sur une timeline commune, et la chaîne de production de scènes 2.5D. Lire [CDC.md](CDC.md), [AGENTS.md](AGENTS.md) et [contrat des données](docs/SYNC_DATA.md) avant toute modification.

| Dossier | Responsabilité |
|---|---|
| Sync-App/ | PWA, documentation et tests |
| Sync-Data/projects/ | Un dossier par projet Sync ; entrées humaines |
| output/ | Livrables versionnés par projet et par exécution |
| pipeline/ | Outils de validation et préproduction |
| audio/ | Scripts historiques ASR et phonèmes |
| projects/ | Préproductions historiques (dont taxi_v14), à conserver |
| results/ | Résultats historiques, à conserver |

Le dépôt reste privé tant que son propriétaire ne décide pas explicitement de changer sa visibilité. Ne pas publier des voix sans autorisation. L'application doit être servie via HTTPS (localhost pour développement). Voir Sync-App/README.md pour le déploiement.

## Historique conservé
Le README initial est archivé dans docs/legacy/README-initial.md. Les deux workflows historiques d'analyse restent inchangés. Ils ne constituent pas une chaîne de rendu vidéo complète.

## Direction artistique — univers des asticots
[ANIMATION_BIBLE.md](ANIMATION_BIBLE.md) est la référence artistique et technique pour les missions de cet univers, dont Test. Le CDC global reste générique pour les autres projets Sync. En cas de mission explicitement différente, ses contraintes propres priment ; les données Sync originales restent intactes.
