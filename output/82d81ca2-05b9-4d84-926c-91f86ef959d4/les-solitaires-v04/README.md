# Les Solitaires V04 — rendu validé
Source Sync figée e1e7689954147625babf8ad24a58c0ad6387c5df. V03 intacte, aucun nouveau calcul distant.

## Corrections
Trajectoire extérieure continue, de 318 à 940 px puis retour à 318 px. Obstacle fixe, décalage caméra indépendant. Cycle de compression et extension des sections du corps avec appui au sol, avance modulée. Progression de 1330 px dans le tunnel. Plan axial avec perspective évolutive des arches et du sol, raccord aux plans latéraux. Sourcils asymétriques et regards orientés vers les appels. Interpolation et lissage des activations CTC exclusivement au sein de chaque piste de dialogue. 37 activations Marc / 36 Brigette conservées, aucune nouvelle reconnaissance. Pause comique et raccord sur la réponse de Marc préservés. 22 plans.

## Validation
17 tests et 440 vérifications géométriques réussis. Une première tentative d'encodage interrompue ; blocs incomplets écartés. Transformations affines optimisées avec OpenCV et cache de fonds ; tous les blocs régénérés. MP4 1920x1080 (base 1280x720), 30 fps, 2630 images, vidéo 87,666667 s, audio 87,648 s. Décodage intégral réussi. Les deux flux commencent à zéro. Audio AAC V03 copié sans réencodage, PCM décodé strictement identique. Volume -16 LUFS conservé. SHA256 vidéo f789a469a5a00b86c141d7ee988d251ba305a732b81d968acbf836cf5269e926.

## Livraison
Les_Solitaires_V04.mp4 et Les_Solitaires_V04_Sources.zip (72 fichiers) livrés dans le chat. Le ZIP contient les sources Python, audio, données CTC, scripts d'export, tests, manifest et captures. Reproduction : installer requirements.txt, FFmpeg et DejaVu Sans, lancer bash encode_all.sh. Le rapport est sauvegardé ici, pas l'intégralité des sources et binaires.

## Limites
Locomotion encore procédurale ; retournement par coupe, sprite trois-quarts dans le tunnel axial, pas de rig 3D complet. Le retour extérieur reste rapide pour respecter le montage. Phonèmes estimés, transcription inchangée. Validation visuelle par captures, pas visionnage intégral. Film plus volumineux que V03 en raison de l'encodeur plus rapide.
