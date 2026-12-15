# Test V01 — rendu Python 2.5D

Source immuable : commit 9a2ea0437c87cb6fab32858b3891b8bae409e9cc, clip 6d38d7c3-4d81-481f-948a-38567cc05ff1.webm, SHA-256 98aa08120922e9a1bd8d5e30a48263d62fd52aff3999f1913481b6c0eca9c105.

Pistache dans un studio, choix artistique provisoire (locuteur non confirmé). Animation des visèmes ASR heuristiques (43) et énergie du signal, respiration, gestes, clignements, caméra progressive. Sous-titres ASR non confirmés à l'écoute.

## Reproduction

Depuis la racine du dépôt, après extraction du clip source au commit de référence :

```sh
python -m pip install pillow numpy cairosvg
python output/0964647a-7fc3-4ea3-aae0-836a26c68655/test-v01/render.py --audio Sync-Data/projects/0964647a-7fc3-4ea3-aae0-836a26c68655/audio/6d38d7c3-4d81-481f-948a-38567cc05ff1.webm --analysis output/0964647a-7fc3-4ea3-aae0-836a26c68655/test-v01/analysis/analysis.json --out output/0964647a-7fc3-4ea3-aae0-836a26c68655/test-v01/
```

FFmpeg et libcairo nécessaires. Contrôler que le hash du clip correspond à la source. L'export est nommé Test.mp4.

## Validation réelle

Rendu local, 1920 × 1080, 30 fps, 236 images, H.264 + AAC mono, 7,866667 s. Décodage intégral sans erreur FFmpeg. Corrélation PCM audio à 16 kHz 0,99915. Planche de contact examinée et cadrage corrigé. MP4 SHA-256 000eb2ca6558d2a88e367332275c03cfa1a207f70e6e212d55b7dade24af7ec3. MP4 et ZIP livrés séparément dans la conversation ; non stockés dans ce commit. Les données originales Sync sont inchangées.

Limites : pas de contrôle perceptif exhaustif de toutes les images, pas de validation humaine de la transcription ni de diarisation. Visèmes estimés, non acoustiquement alignés avec certitude.
