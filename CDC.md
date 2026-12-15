# CDC global — Animation 2.5D et Sync

## Objectif
Passer rapidement de propositions humaines (dialogues, voix off, intentions vocales et texte) à des scènes animées 2.5D reproductibles. Sync constitue l'entrée humaine ; un agent prépare et réalise la scène ; GitHub sauvegarde les sources et fournit des runners à la demande ; output contient les livrables. Plusieurs projets indépendants sont possibles.

## Sync V0
PWA installable Android, utilisable sur ordinateur, HTTPS, stockage local IndexedDB, API REST GitHub, pas de serveur ni abonnement dédié. Une timeline partagée, couleur par auteur, quatre catégories : dialogue, voiceover, vocal_note, text_note. Pistes ajoutables/supprimables, enregistrement micro, import, placement, lecture commune, mute/solo, volume, zoom, commentaires. Gestion des projets par UUID, création/renommage/choix ; archivage plutôt que suppression destructive. Sauvegarde locale puis synchronisation après 2 s d'inactivité, contrôle distant toutes les 10 s au premier plan, ETag, synchronisation manuelle et à l'ouverture, reprise après reconnexion. Conflits explicites sans perte silencieuse. Les améliorations découpage graphique, undo/redo et ZIP restent des critères du CDC détaillé, pas des fonctionnalités déclarées avant test.

## Animation
Style cartoon doux 2.5D, asticots humanisés, décors cohérents, caméra dynamique motivée, jeu d'acteur, locomotion et costumes articulés, sous-titres, 1920×1080 à 30 FPS par défaut. Les notes ne deviennent pas du dialogue. Préserver les voix sources, distinguer hypothèses et mesures. L'analyse ASR et phonèmes existante est réutilisable ; l'alignement précis, la diarisation et le moteur de rendu complet ne sont pas présumés disponibles. Valider démos des états, synchronisation, caméra et transitions avant film final.

## Calcul GitHub
Runner uniquement sur demande explicite (pas à chaque édition Sync). Préproduction bornée à 8 minutes par défaut ; vidéo sur runner uniquement si mission explicitement autorisée et budget défini, après petit test. Pas de GPU, service payant ou relance automatique par défaut. Ne pas considérer le rendu distant comme déjà implémenté. Stocker les gros livrables en artifacts, ne versionner que les résultats raisonnables et approuvés.

## Validation
Tests de contrat, conflits, persistance, audio, deux appareils, export, installation Android ; pipeline : validation, provenance du commit source, traitement des notes distinct, contrôles de durée et rapport. Ne déclarer une brique fonctionnelle qu'après test approprié. Voir AGENTS.md.
