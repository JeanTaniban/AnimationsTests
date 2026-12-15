# Contrat Sync-Data v1

Source de vérité par projet : Sync-Data/projects/<UUID>/project.json. Les UUID sont générés côté client et ne changent pas lors du renommage. Fichiers audio immuables sous audio/<clip UUID>.<extension>. Aucun index global mutable : lister les dossiers de projets. Les manifests contiennent les textes, pas de fichier texte séparé obligatoire.

Exemple (illustratif, aucun audio réel) :
```json
{"schemaVersion":1,"id":"11111111-1111-4111-8111-111111111111","name":"Scène 1","archived":false,"tracks":[{"id":"22222222-2222-4222-8222-222222222222","type":"text_note","name":"Notes","order":0,"volume":1,"muted":false,"solo":false}],"clips":[{"id":"33333333-3333-4333-8333-333333333333","trackId":"22222222-2222-4222-8222-222222222222","start":1.5,"duration":2,"offset":0,"authorId":"44444444-4444-4444-8444-444444444444","authorName":"Auteur","color":"#3885e8","text":"Zoom ici"}]}
```
- schemaVersion = 1 ; id UUID ; name non vide ; archived booléen ; tracks et clips tableaux.
- track.type: dialogue, voiceover, vocal_note, text_note ; order numérique ; volume 0..1 ; muted/solo booléens ; id unique.
- clip : UUID, trackId existant, start >=0, duration >0, offset >=0, secondes ; authorId, authorName, color #RRGGBB. Texte sur text_note ; sur les autres, audioPath relatif exactement audio/<clip-id>.<extension>, mimeType ; offset+duration doit rester dans la source décodée (à vérifier). Le texte éventuel de description n'est pas une transcription certifiée.
- Les notes écrites n'émettent aucun son. La lecture interactive inclut tous les audios actifs ; le mix film exclut vocal_note, y compris si solo. Pour le film, solo s'applique uniquement parmi les pistes dialogue et voiceover.
- Enregistrer localement avant réseau ; envoyer blob avant manifeste ; fichier audio immuable ; un manifeste publié ne référence pas un upload inachevé. Si déplacement/découpe, modifier uniquement le manifeste. Ne pas supprimer automatiquement un blob : historique et autres références éventuelles.
- Fusion à trois voies (base, local, distant) par identité de piste/clip ; changements indépendants combinés, modification ou suppression concurrente du même objet signalée. Ne jamais appliquer last-write-wins silencieux. Le SHA du fichier sert de contrôle optimiste ; relire et refusionner si course. Conserver le brouillon local en cas de conflit. Le contrôle ETag toutes les 10 s concerne le dernier commit de la branche, puis ne lire que le projet affiché lorsque nécessaire.
- L'auteur indique le créateur du clip et sa couleur, pas un compte GitHub ni un locuteur. Le PAT ne figure dans aucun manifeste.
- Les agents lisent un commit immuable, contrôlent les fichiers et leurs empreintes ; ne modifient pas les entrées. L'export dérivé se trouve dans output.
