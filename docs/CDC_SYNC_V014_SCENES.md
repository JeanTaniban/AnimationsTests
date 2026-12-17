# Mission Sync V0.14 — scènes

Objectif : organiser une histoire en scènes ordonnées strictement internes au projet ; même direction artistique et contexte pour toutes les scènes.

Périmètre : Sync-App/core.mjs, app.mjs, index.html, style.css, sw.js, tests, contrat et documentation agents. Pas de changement des fichiers audio ni des sorties existantes, ni de publication de données. Le projet reste la seule unité de synchronisation ; les scènes ne sont jamais des projets indépendants.

Choix : manifeste v2 à l'activation des scènes, listes plates pistes/clips et association des pistes à une scène par UUID. Un projet v1 apparaît comme une scène implicite ; migration sans perte lors de la première modification de scènes. Les anciennes versions de Sync doivent être mises à jour avant édition d'un v2. Une direction artistique commune est décrite au niveau projet uniquement. Chaque scène possède nom, description et ordre ; la lecture et les opérations timeline s'appliquent à la scène sélectionnée. L'ordre est narratif, pas un assemblage audio automatique. Réorganisation par boutons, sans transfert interprojet. Suppression de scènes hors périmètre initial.

Tests : migration sans déplacement audio, création, ordre, métadonnées, isolation des pistes/clips, validation références, fusion v1/v2 et v2, conflits, undo/redo, persistance, synchronisation entre appareils, navigation et non-régression des tests existants. Risques : versions clientes anciennes, scripts consommateurs du manifeste, édition concurrente, espace écran. Critères : aucune perte ni mélange de contenus ; version publiée uniquement après validation automatisée ; limites physiques documentées.
