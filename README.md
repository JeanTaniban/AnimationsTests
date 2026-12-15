# AnimationsTests — moteur d'animation 2.5D

## CDC global
Produire des courts métrages d'asticots humanisés en Python, avec décor procédural, caméra dynamique, jeu d'acteur, locomotion continue, costumes articulés, sous-titres et export local 1920×1080/30 FPS. GitHub sert de sauvegarde et de calcul auxiliaire exclusivement pour les dépendances indisponibles dans l'environnement de rendu. Aucun rendu vidéo distant par défaut.

## Mission 01 — analyse de parole
- Entrée : audio/input.mp3 (français, dialogue).
- Sorties : JSON segments/mots horodatés et confiance, sous-titres SRT, phonèmes et visèmes estimés, rapport de performance.
- Faster-Whisper CPU int8 modèle small, eSpeak NG pour la prononciation. Pas de GPU, pas de token, pas de service payant.
- Le timing des phonèmes est estimé à l'intérieur des mots, pas un alignement phonétique acoustique. La diarisation n'est pas implémentée ; ne pas inventer les locuteurs.
- Test de bout en bout sur un court échantillon de voix synthétique si l'audio original n'est pas fourni.
- Limite : un seul job de 8 min, sans matrice ni relance automatique. Rétention des artifacts 3 jours. Pas de vidéo sur le runner.
- Critères : sorties JSON valides, mots non vides et horaires valides, sous-titres lisibles, rapport et logs disponibles. Validation humaine de la transcription réelle nécessaire avant intégration au film V13.

## Workflow
Déposer le MP3 original sous audio/input.mp3 dans ce dépôt privé (ou utiliser le test synthétique), puis Actions > Analyse audio > Run workflow. Un push de l'audio ou de la définition initiale du workflow déclenche également un test. Ne pas déclencher deux fois. Les résultats se trouvent dans l'artifact audio-analysis du run. Aucun résultat n'est commité automatiquement.

Le rendu MP4 et les captures restent dans l'environnement Python local de ChatGPT. Le modèle ASR n'est pas stocké dans Git. Ne pas ajouter de secret ou de token à ce dépôt.
