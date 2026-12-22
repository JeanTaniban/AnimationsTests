# Mission Sync V0.26 — expressions personnalisées
Objectif : vérifier la chaîne de calibration et mieux restituer tristesse et colère, sans altérer la synchronisation labiale.
Périmètre : face-calibration, face-data, face-preview, face-animation, setup et état de profil dans app/index/style, tests, cache et documentation. Aucun accès/modification des prises humaines, pas de média supplémentaire ni de nouveau modèle réseau.
Constat V0.25 : le profil figure bien dans la capture et la lecture, mais sad/angry ne sont utilisés que pour les maxima génériques; les scores d'expression sont des sommes fixes et ne pilotent pas directement le dessin.
Briques et tests avant intégration :
1. Apprendre un petit modèle discriminant pour chaque expression avec neutralité, pose cible et poses négatives (parole, regard, expressions voisines). Mesures de sourcils et courbure des lèvres en complément des blendshapes. Test déterministe : faibles coefficients discriminants, confusion de parole/yeux fermés, neutralité, intensité progressive, poses indiscernables signalées, étalonnage individuel.
2. Appliquer les sorties au rig (sourcils, paupières, commissures) sans modifier ouverture/largeur mesurées ni horodatage. Test : colère et tristesse distinctes en parlant, valeurs exportées et rendu cohérents, expressions et visèmes existants.
3. Migration non destructive : profil V3 compatible, extension numérique bornée dans l'en-tête brut (V1 + smileCalibration pour anciens lecteurs), lecture V1/V2, SYNCRIG2 même canaux + métadonnées optionnelles. Test roundtrip brut/compact et rig, segments, profil existant et profil mis à jour.
4. Setup ciblé : retouche colère/tristesse avec poses témoins, conserver géométrie des visèmes et ancres de sourire ; feedback de qualité et niveau en direct, possibilité de reprendre une pose. Test navigateur : setup complet, retouche mobile, sélection persistante, capture, lecture appareil distinct, absence de publication de données de setup.
Risques : surinterprétation du visage, confusion d'AU communes, calibration insuffisante, tête hors axe, profils anciens sans signatures et anciens rigs immuables. Les scores représentent des commandes d'animation, pas l'état mental. Ne pas revendiquer une précision mesurée sur le téléphone. Pas de classification dure, aucun lissage retardant le lipsync.
Critères : tests unitaires, régression navigateur et pipeline GitHub Pages; sources humaines inchangées; message clair sur calibrations ambiguës et ancienne exportation.

## Audit et références
Audit du commit de données e2d045a1 (lecture en flux des seuls en-têtes, pas de stockage ni lecture des valeurs de trames dans le rapport) : 4/4 sources faciales possèdent la calibration (52 valeurs de base/max, 11 visèmes), 2/4 ont les six ancres de sourire V0.25, 4/4 rigs déclarent calibrated=true et les canaux colère/tristesse. Le défaut d'apprentissage spécifique est donc confirmé par le code, indépendamment du transfert/sauvegarde. Aucune donnée humaine modifiée.
Références : description officielle des sorties du modèle https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker ; actions faciales FACS (AU1/AU2/AU4/AU7/AU15) https://noldus.com/facereader/facs ; ce sont des indices physiques, non une inférence certaine du sentiment.

## Validation locale
- 94 tests core, 51 scénarios navigateur généralistes, tests face/calibration/rig/tête/expressions : OK.
- Tests des deux acteurs synthétiques, faibles amplitudes et géométrie seule, neuf poses témoins, transitions graduelles, lèvres inchangées en parole : OK.
- MediaPipe réel (modèle épinglé, portrait public) : détection, pente de sourcils finie, matrice/repères, compression exacte et worker OK. La fidélité de la colère/tristesse sur des personnes réelles n'est pas quantifiée par ce test.
- 54 références Canvas, planche inspectée ; préparation/timestamps, navigateur facial complet (deux profils, retouche V2→V3, 95 s, transits entre blocs, reprise après erreurs et export) : OK.
- Pas de test sur le téléphone Android physique de l'utilisateur ni d'intégration spécifique au rig Unity. Les essais mobiles ont été effectués via Chromium avec dimensions portrait/paysage et événements tactiles.
