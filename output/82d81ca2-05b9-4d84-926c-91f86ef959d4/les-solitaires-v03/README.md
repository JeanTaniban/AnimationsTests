# Les Solitaires V03 — rendu terminé
Source Sync figée e1e7689954147625babf8ad24a58c0ad6387c5df. Mix V02 identique bit pour bit, SHA256 57e625c133e7fa938937d94490dd1d9e465aa2df452fa4198292709fb62d47d5.
 
## Corrections
22 plans motivés, suppression des séries de punch-ins V02, variation entre plans fixes, inserts, suivi latéral et zoom final demandé. Tunnel longitudinal de 2840 pixels, déplacement physique de Marc de 1330 pixels entre 65,678 s et 77,216 s. Cadre fixe au départ puis travelling et parallaxe. Inserts sans doublon du personnage. CTC séparé par piste, 37 activations Marc / 36 Brigette, run 49849663813 réussi, fichiers Marc.json et Brigette.json archivés. Le rendu associe les détections aux enveloppes énergétiques des stems propres à chaque personnage. Voix off sans articulation. Coupe sur Marc à 61,43 s avant « OK, j'arrive », fin du plan réponse à 63,005 s.
 
## Validation
12 tests réussis, 440 contrôles géométriques. 2630 images, 30 fps, 1920x1080 (base 1280x720 redimensionnée), vidéo 87,666667 s, audio 87,648 s. Décodage intégral réussi, corrélation PCM/AAC 0,99970646, décalage 0 ms, -16 LUFS, crête réelle -1,4 dBFS. SHA256 vidéo fe8b80ee73f9dd7eb2bf1eba9344069803ee35153fd9322ffeb866227219f8fa.
 
## Livraison et limites
Les_Solitaires_V03.mp4 et Les_Solitaires_V03_Sources.zip (61 fichiers : render.py, scenery.py, mix.py, encode_all.sh, tests, données CTC, WAV, rapports et captures) validés et livrés dans le chat. Le code de rendu local et les binaires restent dans le ZIP, non transférés au dépôt. Les instructions, données CTC et rapport sont sauvegardés ici. Le tunnel reste 2.5D latéral, les poses stylisées. Les activations CTC ne sont pas un alignement phonétique exact, ASR V01 inchangée, pas de visionnage intégral ni vérification auditive manuelle complète. Contrôle visuel par planches et extraits du MP4 final. Aucun nouveau calcul distant après le run CTC déjà réussi.
