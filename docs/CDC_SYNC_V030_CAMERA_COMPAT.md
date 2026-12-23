# Mission Sync V0.30 — stabilisation caméra PC / Android

## Objectif
Éviter le blocage après la première détection lors de la calibration ou de la préparation d'une prise. Conserver la capture de keypoints, les profils synchronisés, les horodatages d'acquisition et l'absence de vidéo enregistrée.

## Briques et critères
- Acquisition : un callback vidéo interrompu doit déclencher une acquisition de secours indépendante, avec un élément vidéo technique invisible si nécessaire, sans analyser deux fois la même image. Nettoyer les callbacks, timers, piste et élément à la fermeture.
- Stabilisation : trois images réellement distinctes et valides ; tolérance bornée à la latence d'inférence mesurée. Aucun démarrage sur un visage absent ni sur une image figée. Les horodatages enregistrés ne doivent pas être décalés vers la livraison des calculs.
- Compatibilité : une relance CPU en préparation si le moteur échoue ou perd durablement le suivi après une première détection ; pas de redémarrage de la prise en cours. Afficher l'avancement et signaler un blocage de la caméra distinct d'une absence de visage. Aucun nouveau bouton.
- PWA : version 0.30 et renouvellement du cache.

## Tests
Simuler l'interruption des callbacks, un moteur lent, un moteur GPU qui perd le visage ou lève une exception, une image figée, puis vérifier la fermeture. Tester Chromium et Firefox avec une caméra synthétique ; exécuter les tests existants de préparation, de synchronisation et de capture. Vérifier la CI et le déploiement. La webcam physique Windows/Android de l'utilisateur ne peut pas être testée à distance.

## Risques
Ne pas recycler une image pour atteindre le seuil de stabilité ; ne pas retarder artificiellement le lipsync ; ne pas modifier les profils/calibrations existants, leur format, ni les fichiers Sync-Data. Les calculs CPU peuvent être plus lents ; la récupération est bornée et réservée à l'avant-prise.
