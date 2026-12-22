# Contrat Sync-Data v1

Source de vérité : Sync-Data/projects/<UUID>/project.json. Le UUID reste stable lors du renommage. Fichiers audio sous audio/<clip UUID>.<extension>. Aucun index global mutable : lister les dossiers de projets. Les textes sont dans le manifeste.

Exemple :
```json
{"schemaVersion":1,"id":"11111111-1111-4111-8111-111111111111","name":"Scène 1","archived":false,"tracks":[{"id":"22222222-2222-4222-8222-222222222222","type":"text_note","name":"Notes","order":0,"volume":1,"muted":false,"solo":false}],"clips":[{"id":"33333333-3333-4333-8333-333333333333","trackId":"22222222-2222-4222-8222-222222222222","start":1.5,"duration":2,"offset":0,"authorId":"44444444-4444-4444-8444-444444444444","authorName":"Auteur","color":"#3885e8","text":"Zoom ici"}]}
```
- schemaVersion = 1 ; id UUID ; name non vide ; archived booléen ; tracks et clips tableaux.
- track.type: dialogue, voiceover, vocal_note, text_note ; order numérique ; volume 0..1 ; muted/solo booléens ; id unique.
- clip : UUID, trackId existant, start >=0, duration >0, offset >=0, secondes ; authorId, authorName, color #RRGGBB. Texte sur text_note ; sur les autres, audioPath relatif exactement audio/<clip-id>.<extension>, mimeType ; offset+duration doit rester dans la source décodée.
- Dans Sync, les notes écrites n'émettent aucun son ; les audios actifs sont joués ensemble. Les types servent à informer l'agent, pas à lui imposer un mix ou une création.
- Sauvegarder localement avant réseau ; envoyer blob avant manifeste ; fichier audio immuable. Ne pas supprimer automatiquement un blob. Fusion à trois voies par identité de piste/clip ; conflit explicite si même objet modifié, ou suppression concurrente. Utiliser le SHA du fichier pour détecter les courses. Conserver le brouillon local en cas de conflit. Contrôle distant toutes les 10 s en premier plan.
- L'auteur indique le créateur du clip et sa couleur, pas un compte GitHub ni un locuteur. Le PAT ne figure dans aucun manifeste.
- Les agents lisent les ressources à un commit donné et rangent leurs créations dans output/. Aucun format de sortie créative imposé.

- Un projet supprimé dans Sync est marqué archived=true et retiré de la liste active sur tous les clients ; les fichiers et l'historique restent conservés. Une résolution explicite de conflit peut remplacer le manifeste entier par la version choisie (locale ou distante). L'écriture utilise le SHA frais du manifeste et ne réécrit jamais l'historique de la branche.

- Montage V0.6 : start est la position sur la timeline, offset la position dans le fichier source et duration la longueur jouée. sourceDuration est une durée source facultative en secondes. Une découpe attribue un UUID et un chemin audio distincts au second clip ; le blob source est copié sans transformation, puis les deux régions sont définies par offset/duration. Le contrat v1 et les fichiers existants restent compatibles. Les agents doivent appliquer offset et duration au rendu.

- Effets V0.11 : le champ facultatif `effects` sur un clip audio contient `volume` (facteur 0..2), `compressor` (booléen), `threshold` (dB, -60..0), `ratio` (1..20). Si absent : volume 1, compression désactivée, seuil -24, ratio 4. Sync applique la compression dynamique Web Audio (attack 0,003 s, release 0,25 s, knee 12 dB), puis le gain égal au volume du clip multiplié par celui de la piste. Les agents souhaitant reproduire le mix doivent respecter ces réglages. La suppression des silences est représentée par des clips contigus avec offset/duration et UUID distincts ; les effets sont conservés. Aucun audio original n'est réécrit. Les anciennes applications ignorent les effets facultatifs à la lecture.

- V0.12 : aucun changement de manifeste. La visualisation du clip isolé applique le gain du clip et de la piste ; le rendu compressé réutilise le graphe Web Audio de lecture. Le cache est purement local et ne constitue pas un fichier audio de production.

## Contrat v2 — scènes (Sync V0.14)
Le manifeste conserve son chemin, son identifiant de projet, ses tableaux plats `tracks` et `clips` et tous les chemins audio. La version v1 reste lisible et représente une scène implicite dont l'identifiant est celui du projet. La première édition de scènes ou de direction artistique transforme le manifeste en v2 :
- `schemaVersion: 2` ; `artDirection` est une chaîne commune à toutes les scènes, éventuellement vide.
- `scenes` est un tableau non vide de `{id, name, description, order}`. UUID unique dans le projet ; nom non vide ; description chaîne ; ordre entier non négatif. Trier par order puis UUID (égalité possible lors de créations concurrentes). Les scènes appartiennent au projet, jamais à un autre projet.
- Chaque piste a un `sceneId` référençant une scène du manifeste. Les clips restent rattachés à leurs pistes via `trackId`. Un clip appartient donc à la scène de sa piste. Les temps sont locaux à cette scène. Les UUID et chemins des audios existants ne changent pas ; la scène initiale reçoit toutes les pistes existantes.
- La fusion à trois voies normalise les manifestes v1/v2 si nécessaire, fusionne scènes, pistes et clips par UUID et la direction artistique comme champ commun. Une modification concurrente incompatible de la même scène donne un conflit explicite. Le réordonnancement modifie uniquement order. Les opérations de scène et de direction artistique sont annulables sans rétrograder le schéma.
- La lecture, le mute/solo et les éditions timeline ne concernent que la scène choisie. L'export JSON conserve tout le projet. Les anciens clients v0.13 refusent les manifestes v2 : mettre à jour tous les appareils avant l'activation des scènes. Les consommateurs doivent filtrer les pistes et clips par scène avant toute lecture ou rendu ; les temps locaux ne doivent pas être superposés entre scènes.

- V0.15 : champs facultatifs `name` (chaîne, maximum 80 caractères) et `description` (chaîne, maximum 300 caractères) pour tous les clips v1/v2. Absence = affichage historique ; champs vides retirés lors de l'édition. Ils ne remplacent ni `text` ni `authorName` ni `audioPath`. Les agents doivent les lire comme contexte complémentaire. Les découpes conservent les deux champs ; le schéma et les références audio restent inchangés.

- V0.16 : `muted` booléen facultatif sur les clips audio ; absent ou false = actif, true = exclu du mix et de l'écoute pendant les prises. Ne modifie pas les temps ni le fichier audio. Les découpes conservent cet état ; les clients antérieurs l'ignorent. Le gain d'entrée et l'anti-clip micro sont des réglages locaux appliqués avant encodage, et ne constituent pas des effets de lecture dans le manifeste.

## Capture faciale V0.20
Les pistes de type `facial` sont optionnelles et restent dans leur scène. Les anciens clients connaissant uniquement les quatre catégories refuseront ces manifestes : actualiser tous les appareils avant la première capture. Les clips faciaux possèdent `facePath: "face/<clip UUID>.face"`, `sourceDuration` (secondes), `start`, `duration`, `offset` comme les clips audio. Ni audio, ni texte, ni effet audio sur un clip facial. Les pistes faciales n'interviennent pas dans le mix audio, ni dans le solo audio. Les sources sont immuables, synchronisées avant le manifeste, et copiées lors d'une découpe. Enregistrement simultané : deux clips indépendants ayant le même `start`. Les décalages de latence matériels ne sont pas compensés.
### Fichier .face, format SYNCFAC1
- Octets 0–7 : ASCII `SYNCFAC1`. Octets 8–11 : uint32 little-endian de longueur de l'en-tête JSON UTF-8 suivant.
- L'en-tête contient format, model, landmarks=478, blendshapes (52 noms dans l'ordre fixe), landmarkScale=8192, frameBytes=3044, frameCount et duration (secondes). La durée et les temps réels ne supposent pas un FPS constant.
- Chaque trame : uint32 temps écoulé en millisecondes depuis le départ, uint8 validité (0 ou 1), trois octets réservés ; 478 triplets XYZ int16 little-endian divisés par 8192 (coordonnées normalisées MediaPipe, modèle float16/1) ; 52 uint16 little-endian divisés par 65535 ; 16 float32 little-endian de la matrice de transformation faciale fournie par le modèle, ordre brut MediaPipe. Si validité=0, ignorer toutes les valeurs qui suivent l'horodatage.
- Interpoler les expressions entre échantillons valides proches (200 ms maximum), ne pas inventer de visage dans un trou de suivi. L'aperçu utilise un rig stylisé ; pour un personnage Unity, transférer les coefficients selon le rig et appliquer la pose dans son référentiel.
- Maximum 8 Mio par capture (arrêt à la limite du nombre de trames, environ 90 s à 30 FPS). Les données brutes sont sensibles ; le dépôt public ne reçoit que les keymaps numériques si l'utilisateur autorise explicitement le partage. Aucune image, photo ou vidéo n'est enregistrée.
