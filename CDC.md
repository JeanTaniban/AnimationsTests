# CDC global — Animation 2.5D et Sync

## Objectif
Faciliter la transformation d'idées partagées (audio et texte) en projets créatifs. Sync collecte et organise les ressources humaines ; un agent peut s'en servir librement pour concevoir et réaliser une scène. GitHub assure la sauvegarde et peut fournir du calcul. Plusieurs projets indépendants sont possibles.

## Sync V0
PWA installable Android, utilisable sur ordinateur, HTTPS, stockage local IndexedDB, API REST GitHub, sans serveur dédié. Une timeline partagée, couleur par auteur, quatre catégories : dialogue, voiceover, vocal_note, text_note. Pistes ajoutables/supprimables, enregistrement micro, import, placement, lecture commune, mute/solo, volume, zoom, commentaires. Gestion des projets par UUID, création/renommage/choix ; suppression logique synchronisée (archived=true), sans effacement destructif des fichiers. Sauvegarde locale puis synchronisation après 2 s d'inactivité, contrôle distant toutes les 10 s au premier plan, ETag, synchronisation manuelle et à l'ouverture, reprise après reconnexion. Conflits explicites sans perte silencieuse. Le mode édition PC/Android permet déplacement, rognage non destructif et découpe au curseur ; les raccourcis PC et le menu contextuel facilitent le montage. Undo/redo local et persistant (50 actions par projet/appareil) protège les modifications distantes et synchronise les éditions résultantes. Les formes d’onde réelles prennent en compte le volume du clip et de sa piste ainsi que la compression dynamique, avec rendu PCM hors ligne, calcul progressif, cache local et prise en compte du montage non destructif. La règle temporelle permet le glissement du curseur ; le déplacement inter-pistes compatibles est disponible à la souris et au doigt. Le micro enregistre un pré-roll d’au moins 1,2 s masqué par offset avant le signal de départ. Les réglages micro proposent deux profils brut/traité et une personnalisation locale indépendante des trois traitements du navigateur, avec rapport des valeurs effectives. La lecture fonctionne aussi sans audio actif. Pendant la lecture, la règle temporelle permet de repositionner le curseur et reprendre le son au relâchement. Après une prise, le curseur revient à son départ. Le défilement du pavé tactile est natif dans les deux axes ; Ctrl+molette contrôle le zoom. Les effets audio par clip incluent volume, compression dynamique et suppression non destructive des silences avec confirmation, synchronisation et historique. Le ZIP et l’affichage micro en direct restent des objectifs à tester.

## Production créative
Aucun style, format de vidéo, méthode de traitement du son, moteur, résolution ou procédé de rendu imposé globalement. Chaque mission définit ses propres objectifs et contraintes. L'agent dispose librement des ressources pertinentes et choisit ses outils. Les projets historiques sont des exemples, pas des modèles obligatoires. Les réalisations sont rangées dans output/<project-id>/<run-id>/ avec une trace de leur source et de leur état.

## Calcul
GitHub Actions peut être utilisé à la demande lorsque pertinent. Pas de calcul automatique à chaque modification de Sync. Tenir compte des quotas, du coût et des limites de taille des fichiers. Les agents peuvent ajouter les outils nécessaires dans une zone clairement documentée.

## Validation
Tests de contrat, conflits, persistance, audio, deux appareils, export, installation Android pour Sync. Pour une création, adapter les tests au résultat attendu et documenter les limites. Voir AGENTS.md.

## Direction artistique — univers des asticots
[ANIMATION_BIBLE.md](ANIMATION_BIBLE.md) est la référence artistique et technique pour les missions de cet univers, dont Test. Le CDC global reste générique pour les autres projets Sync. En cas de mission explicitement différente, ses contraintes propres priment ; les données Sync originales restent intactes.

## Sync V0.14 — scènes
Un projet représente une seule histoire et une seule direction artistique. Il contient des scènes ordonnées, chacune avec nom, description et timeline autonome. Aucun transfert de scène entre projets. La direction artistique est commune au niveau du projet. Les projets existants apparaissent comme une scène implicite ; lors de la première modification de scène ou de direction artistique, le manifeste passe en v2 sans réécriture des audios. La réorganisation des scènes ne modifie pas les positions locales des clips. La synchronisation, les conflits et l’historique restent gérés au niveau du projet. Voir docs/CDC_SYNC_V014_SCENES.md et docs/SYNC_DATA.md.

## Sync V0.15 — métadonnées des clips
Chaque clip audio ou texte accepte un nom et une description facultatifs, synchronisés, annulables et conservés lors du montage. Le contenu original reste distinct des métadonnées.

## Sync V0.16 — entrée micro, mute par clip et paysage
Gain manuel numérique -24 à +24 dB et anti-clip optionnel (compression des crêtes avant l’encodage). Mute/unmute individuel non destructif dans le menu contextuel, avec appui long tactile. Les commandes hautes sont repliables en paysage et la préférence est locale. Voir docs/CDC_SYNC_V016_MIC_GAIN.md et docs/CDC_SYNC_V016_CONTEXT_LAYOUT.md.

## Sync V0.17 — navigation en lecture
Le zoom et le déplacement de la vue restent utilisables pendant la lecture sans modifier le transport ni les clips. La navigation manuelle suspend le suivi automatique jusqu'au recentrage ou à la prochaine lecture. Voir docs/CDC_SYNC_V017_PLAYBACK_VIEW.md.

## Sync V0.18 — propriétés de clip et précision
Modifier le nom, la description ou le texte conserve exactement les temps si ces champs n'ont pas changé. Les saisies temporelles modifiées sont validées explicitement, avec point ou virgule, sans validation HTML flottante des durées. Voir docs/CDC_SYNC_V018_CLIP_TIME.md.

## Sync V0.19 — menu contextuel
Le clic droit et l'appui long sur un clip ne déplacent pas le curseur. « Édition » ouvre directement les propriétés ; la bascule du mode édition reste dans la barre et au raccourci E. La découpe contextuelle utilise le curseur déjà placé. Voir docs/CDC_SYNC_V019_CONTEXT.md.

## Sync V0.20 — capture faciale
Piste d'expressions faciales optionnelle, enregistrement visage seul ou simultané avec le micro. Les repères, coefficients et poses sont enregistrés avec leur horodatage ; aucune image ou vidéo ne quitte l'appareil ni n'est sauvegardée. Aperçu personnage rétractable indépendamment de la capture et du transport ; audio seul par défaut. Voir docs/CDC_SYNC_V020_FACE_CAPTURE.md.

## Sync V0.21 — compression et prises longues
Compression faciale sans perte par différences entre trames et gzip (ancien format brut toujours lisible). Capture continue par blocs de 30 s environ, sauvegarde locale progressive, synchronisation après arrêt, montage par bloc ; sans redémarrage de caméra ni micro. Aucun média vidéo ni photo. Les limites audio et quotas réels demeurent. Voir docs/CDC_SYNC_V021_FACE_LONG.md et docs/SYNC_DATA.md.

## Sync V0.22 — préparation du visage et espace mobile
Lorsque l'aperçu facial est visible, la préparation audio et faciale précède le démarrage du transport et la reprise après seek ; l'aperçu masqué ne bloque pas la lecture audio. Personnage de test expressif piloté par les coefficients existants, sans modification de format. Repli des commandes projet/scène en portrait étroit et paysage compact ; conservation des sélections et du curseur, y compris lors de la saisie manuelle du temps et d'un changement d'orientation. Voir docs/CDC_SYNC_V022_PLAY_FACE_UI.md.

## Sync V0.23 — calibration par acteur et acquisition prête
Profils faciaux nommés et sélectionnables, setup de poses guidées local, priorisation de l'articulation par géométrie des lèvres et calibration des coefficients. Profil dérivé numérique dans chaque nouveau bloc, sources brutes et données existantes inchangées. Échauffement et validation du suivi avant départ commun, horodatage vidéo avant analyse, correction temporelle par clip ou prise (ms, annulable), sans aucune image conservée. Voir docs/CDC_SYNC_V023_CALIBRATION.md et docs/SYNC_DATA.md.

## Sync V0.24 — rig de calibration et données d'animation
Références synthétiques de toutes les poses, aperçu cible/suivi réel, galerie sans caméra, contrôle du profil avant enregistrement. Les formes de bouche et les expressions indépendantes pilotent un rig continu et exportable : chaque bloc facial génère une source SYNCRIG1 (JSON numérique compressé gzip) synchronisée avec les keymaps via rigPath ; anciens clips dérivables sans changer leurs sources. Les animations tierces utilisent directement les canaux et temps précalculés. Aucun média vidéo ni échantillon de setup publié ; profils nommés locaux, données dérivées portables. Voir docs/CDC_SYNC_V024_EXPRESSION_RIG.md et docs/SYNC_DATA.md.

## Sync V0.25 — mouvements de tête et sourire gradué
Six axes de tête réellement suivis depuis les matrices faciales, référence figée au départ de prise et partagée entre blocs. Personnage 2.5D mobile (corps ancré), galerie de 54 poses, nouveau setup de 36 étapes avec quatre sourires supplémentaires et calibration de leur intensité continue. Profil et fichiers V1 anciens lisibles ; SYNCRIG2 précalcule les six axes et les commandes de sourire, régénération explicite non destructive des anciens clips. Aucun média vidéo/photo publié. Voir docs/CDC_SYNC_V025_HEAD_SMILES.md et docs/SYNC_DATA.md.

## Sync V0.26 — expressions personnalisées
Calibration spécifique de colère et tristesse : signatures discriminantes des actions faciales par acteur, repères géométriques de sourcils/commissures et poses négatives de contrôle, avec avertissement lorsque le contraste est insuffisant. Assistant de retouche ciblé de 11 poses préservant les réglages bouche/sourires, niveaux en direct, statut du profil effectivement utilisé. Le rig restitue les expressions via sourcils/commissures sans retarder ni modifier la géométrie lipsync. Profil V3 et extension numérique rétrocompatible, SYNCRIG2 conserve ses canaux. Voir docs/CDC_SYNC_V026_EMOTIONS.md.

## Sync V0.27 — tristesse reproductible
Reconnaissance de tristesse plus tolérante sur les signatures V3 existantes, sans modifier la colère. Modèle combiné optionnel V4 (actions normalisées depuis le neutre, seuil appris sur les témoins) pour traiter des indices individuellement ambigus. Test en direct sans enregistrement et retouche ciblée conservant la colère et les autres réglages. Extension d'en-tête numérique rétrocompatible ; SYNCRIG2 inchangé, expressionAlgorithm 3. Voir docs/CDC_SYNC_V027_SADNESS.md.

## Sync V0.28 — références de poses persistantes et test indépendant
Une seule liste par profil, capture/recapture individuelle, sauvegarde explicite du brouillon et test de mime en aveugle sur de nouvelles trames. Les résumés numériques des poses sont locaux dans IndexedDB et ne sont jamais téléversés ; les réglages dérivés restent portables dans chaque nouvelle source faciale. Les anciennes références non stockées ne peuvent pas être récupérées ; le profil et les réglages précédents sont conservés, deux poses suffisent à affiner la tristesse. Le V5 apprend les variations signées neutre→cible, pondérées selon le bruit ; les poses témoins distinctes atténuent les confusions, une pose identique est signalée au lieu de bloquer la sauvegarde. Test de proximité avec alternatives et inconnu, sans modifier la calibration. Voir docs/CDC_SYNC_V028_SADNESS_REFERENCE.md.

## Sync V0.29 — profils faciaux partagés entre appareils
Les profils nommés, réglages dérivés V1–V5 et résumés numériques des poses sont synchronisés indépendamment des projets via `Sync-Data/face-profiles/<UUID>.json`, après autorisation explicite du partage sur le dépôt public. L'application importe les profils locaux existants et conserve les UUID et références réellement disponibles ; le choix actif reste local à chaque appareil. Sauvegarde locale avant réseau, détection SHA, synchronisation habituelle à la fermeture du setup, à l'ouverture, sur Sync et après reconnexion. La suppression utilise un marqueur synchronisé ; les modifications concurrentes du même profil préservent les deux versions jusqu'à résolution explicite. Aucun média, jeton, choix actif ou clip existant n'est publié/modifié par ce mécanisme. Voir docs/CDC_SYNC_V029_PROFILE_SYNC.md et docs/SYNC_DATA.md.

## Sync V0.30 — stabilisation et compatibilité caméra
Surveillance des callbacks vidéo, acquisition de secours sans aperçu vidéo visible, stabilisation tolérante à la latence mesurée du moteur, relance CPU bornée avant prise, diagnostic caméra figée et progression 1/3 à 3/3. Les profils et keymaps existants ne sont pas modifiés ; les temps de prise restent basés sur l'acquisition. Voir docs/CDC_SYNC_V030_CAMERA_COMPAT.md.
