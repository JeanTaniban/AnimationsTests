# Les Solitaires V01 — rendu terminé
Source Sync figée : e1e7689954147625babf8ad24a58c0ad6387c5df. Dix clips, montage start/duration/offset préservé. [Analyse audio GitHub Actions](https://github.com/JeanTaniban/AnimationsTests/actions/runs/49834352216), artifact 17016617484. 18 segments, 202 tokens mots/ponctuation. Pas de modification Sync-Data.
 
## Production
Marc et Brigette : silhouette continue de la queue à la tête, sections balayées le long d'une courbe Catmull-Rom, costumes intégrés et bras ancrés. Marc vert, Brigette âgée, gilet rose, perles, rides, chignon. 20 plans. Inserts bouteille et montre « 5 minutes », déjection, cuisine, tunnel, arrêt et regard caméra à 77,216 s, feuille et reprise du zoom à 83,656 s. Les trois pistes restent distinctes, la narration ne commande pas la bouche de Marc. Réverbération de Brigette depuis la grotte, gain commun, signal direct non déplacé.

## Validation
Rendu Python local 1280×720 redimensionné en 1920×1080 ; H.264/AAC, 30 fps. 2630 images, vidéo 87,666667 s, audio 87,648 s. Décodage intégral réussi. Corrélation audio après encodage 0,988985 ; décalage mesuré 0 ms. 440 vérifications géométriques et 6 tests de régression réussis (silhouette connexe, caméra et pose figées, narration, notes, sous-titres).
 
## Livraison et limites
Les fichiers Les_Solitaires_V01.mp4 et Les_Solitaires_V01_Sources.zip (46 fichiers, avec render.py, mix.py, encode_all.sh, test_render.py, WAV, analyse, captures et rapports) sont livrés dans le chat. Le code de rendu local et les binaires ne sont pas transférés au dépôt ; le script de préparation et l'analyse sont sauvegardés ici. La synchronisation phonétique est estimée, et la transcription ASR contient des passages incertains : le SRT reste séparé, sans incrustation. Validation visuelle par captures, pas visionnage intégral. Aucun rendu vidéo sur GitHub ; aucune nouvelle exécution depuis l'analyse initiale.