# Mission Sync V0.17 — navigation visuelle pendant la lecture

Objectif : permettre de déplacer et zoomer la vue de timeline pendant la lecture normale (avec ou sans audio), sans arrêter, relancer ou déplacer le transport ni éditer les clips.
- Ctrl/Cmd+molette zoome sur le pointeur ; le curseur de zoom fonctionne au centre de la vue. Maj+molette défile horizontalement, molette normale verticalement, pavé tactile et glissement sur la timeline restent utilisables.
- La navigation manuelle (y compris les barres et boutons) suspend le suivi automatique de la tête de lecture jusqu'au bouton Recentrer ou au prochain lancement de lecture. La tête continue d'avancer sur son horloge. Le bouton de recentrage indique quand le suivi est suspendu.
- Les interactions d'édition, le verrou des projets/scènes, la capture et la préparation restent protégés. Le seek par la règle temporelle reste distinct ; pas de geste de zoom pendant un seek/drag actif. La capture n'est pas modifiée.
- Périmètre : Sync-App/app.mjs (navigation et contrôle), style.css (tactile quand édition verrouillée), index.html/sw.js (version/cache), README, tests navigateur. Aucune modification du schéma, des effets audio ou des sources.
- Tests : lecture réelle d'une source PCM longue sur Chromium, Ctrl+molette (ancrage), Maj+molette, molette verticale, curseur de zoom, déplacement manuel sur plus de 3 s, recentrage et poursuite de l'horloge (sans appel supplémentaire à start/stop des sources). Vérifier que les clips/projets ne sont pas modifiables pendant play, données inchangées ; vérifier aussi zoom et déplacement tactile en lecture sur viewport Android simulé, et régressions existantes.
- Limites : simulation tactile et navigateur ; contrôle sur matériel Android physique à confirmer.
