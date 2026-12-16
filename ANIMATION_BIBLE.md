# AnimationsTests — Bible d'instructions complète

## 1. Objet du dépôt

Ce dépôt sert à centraliser **toutes les instructions de production** pour les animations 2D / 2.5D en Python autour de l'univers des **asticots humanisés**.

Il doit contenir :

- la direction artistique,
- les personnages,
- les règles d'animation,
- les workflows de rendu et de validation,
- les pipelines audio / lipsync,
- les scènes de référence déjà développées,
- les contraintes de mise en scène et de caméra,
- les règles de sauvegarde et d'export.

Ce document doit être considéré comme la **référence principale** du projet.

---

## 2. Vision générale du projet

Créer un univers d'**asticots anthropomorphes** stylisés, capables de jouer des scènes narratives, comiques ou dramatiques, dans un style cartoon doux 2.5D.

Les objectifs principaux sont :

1. produire des **courts métrages animés** cohérents,
2. conserver une **base de personnages réutilisables**,
3. améliorer progressivement le **jeu d'acteur**,
4. fiabiliser un **workflow Python + GitHub + rendu local**,
5. permettre un pipeline intégrant plus tard :
   - transcription,
   - horodatage des mots,
   - phonèmes / visèmes,
   - lipsync,
   - sous-titres,
   - mise en scène semi-procédurale.

---

## 3. Principes globaux à respecter

### 3.1 Moteur de production

- Le rendu final doit être fait **en Python**.
- Les illustrations et rendus du projet d'animation doivent rester **cohérents de plan en plan**.
- Le rendu vidéo final cible par défaut :
  - **1920 × 1080**,
  - **30 FPS**,
  - **MP4**,
  - avec ou sans audio selon la mission.

### 3.2 Workflow visuel

Le workflow doit toujours prévoir des étapes de contrôle :

1. génération de captures,
2. planches de contact,
3. observation critique,
4. correction,
5. rendu partiel,
6. rendu final.

**Règle importante** : il faut souvent rendre des captures, observer les résultats et corriger, comme si l'on analysait une image envoyée par l'utilisateur.

### 3.3 Définition d'une démo

Une **démo** est une vidéo montrant **tous les états pertinents** d'un objet, d'un personnage ou d'un système pour validation.

Par exemple, pour un personnage :
- expressions,
- déplacements,
- demi-tours,
- poses de parole,
- costumes,
- variations émotionnelles.

---

## 4. Direction artistique

### 4.1 Style général

Le style de base retenu est proche du **Style 1 (doux)** parmi les explorations de style déjà effectuées.

Caractéristiques :

- cartoon doux,
- volumes lisibles,
- couleurs assez contenues,
- design simple mais expressif,
- ambiance 2.5D,
- décors lisibles et hiérarchisés,
- rendu compatible avec l'animation procédurale.

### 4.2 Ce qu'il faut éviter

- couleurs trop saturées partout,
- foules composées de simples clones trop visibles,
- caméra trop statique,
- caméra qui coupe mal les visages ou les bouches,
- faux raccords de décor, direction ou échelle,
- trop d'éléments qui attirent l'œil au détriment du sujet principal,
- mouvements mécaniques, trop rigides ou non hiérarchisés.

### 4.3 Règles de lisibilité

Il faut toujours :

- guider le regard,
- distinguer clairement le sujet principal,
- contrôler la hiérarchie des couleurs,
- éviter que la foule vole l'attention,
- faire ressortir les interlocuteurs pendant les dialogues,
- préserver les visages et les bouches dans les plans parlés.

---

## 5. Personnages — Bible du casting

### 5.1 Règle générale des personnages

Tous les personnages principaux sont des **asticots humanisés**.

Ils doivent :

- conserver leur nature d'asticot,
- être habillés en humain selon leur rôle,
- pouvoir exprimer des émotions faciales,
- se déplacer de façon procédurale,
- être reconnaissables par silhouette, couleur et costume.

Leur corps doit rester articulé visuellement même si le système est simplifié.

---

### 5.2 Personnage principal historique — l'asticot vert

Description :
- asticot vert,
- avec yeux,
- personnage principal de départ,
- base des premiers tests de locomotion et d'expression.

Il doit pouvoir :
- se déplacer,
- exprimer plusieurs émotions,
- réagir au décor,
- servir de base à l'exploration du workflow.

---

### 5.3 Casting humanisé principal

#### Voss
- rôle : dictateur / autorité / parfois chauffeur de taxi dans la scène V14,
- design : plus rigide, plus sévère,
- signe distinctif : **petite moustache**,
- attitudes : autoritaire, soupçonneux, strict,
- jeu : gestes secs, doigt qui désigne, menton haut, contrôle,
- dans les scènes comiques : peut devenir excessif, méfiant ou ridicule.

#### Pistache
- rôle : rebelle / protagoniste principal,
- attitude : plus vivant, plus humain, plus libre,
- jeu : énergie, regard complice, gestes francs,
- doit être lisible dans les scènes dialoguées,
- joue souvent le contrepoint face à Voss.

#### Rose
- rôle : civile / alliée,
- attitude : sensible, attentive, un peu inquiète,
- jeu : réactions mesurées, regards latéraux, prudence,
- peut ouvrir une porte, guider, écouter, rassurer.

#### Grain
- rôle : civil / personnage plus fragile,
- attitude : hésitant, sensible, parfois apeuré,
- jeu : gêne, retenue, courage progressif,
- accessoire récurrent possible : **lanterne**.

#### Silex
- rôle : soldat,
- attitude : d'abord strict, puis plus humain,
- arc narratif : peut désobéir au pouvoir,
- jeu : posture droite, retenue, puis relâchement progressif,
- actions emblématiques : protection, changement de camp, retrait du casque.

#### Basile
- rôle : aide / réparateur,
- utilisation : scène de la librairie / atelier,
- jeu : gestes techniques, proximité avec un objet.

#### Alma
- rôle : soutien,
- attitude : calme, constructive.

#### Octave
- rôle : soutien,
- attitude : calme, observation, participation au groupe.

#### Milo
- rôle : habitant / témoin,
- attitude : curiosité, découverte.

#### Nora
- rôle : habitante / témoin,
- attitude : découverte, réaction à la lumière ou à l'événement.

---

### 5.4 Classes de personnages à conserver

Le système doit aussi pouvoir produire facilement :

- un soldat,
- un dictateur,
- 5 civils,
- un rebelle,
- un pauvre,
- un riche,
- des figurants de foule,
- des gardes anonymes,
- des passants anonymes.

Les figurants ne doivent pas être des copies trop visibles du casting principal.

---

## 6. Règles de design costume

Les costumes doivent être améliorés et observés de près.

### 6.1 Objectifs
- silhouette claire,
- lecture rapide du rôle,
- cohérence avec la personnalité,
- compatibilité avec l'animation,
- non-interférence excessive avec la bouche et les mains.

### 6.2 Exemples
- Voss : uniforme ou tenue stricte, accessoires d'autorité, moustache.
- Silex : soldat reconnaissable, casque, arme, puis casque amovible.
- Pistache : élément distinctif rebelle (foulard, bandeau, détail plus libre).
- Rose / Grain : civils plus doux, moins agressifs, plus organiques.

---

## 7. Règles de locomotion

La locomotion est un point essentiel déjà corrigé plusieurs fois.

### 7.1 Posture générale
Les personnages **ne doivent pas être complètement plats au sol**.

Règle retenue :
- le **haut du corps se relève** pour donner une impression debout,
- mais le reste du corps ne doit pas paraître mal posé ou incohérent,
- l'appui au sol doit rester crédible.

### 7.2 Demi-tours
Le demi-tour doit être **procédural**.

Règles :
- la tête / haut du corps initie le changement de direction,
- la queue suit progressivement,
- le corps doit se comporter comme une suite de segments,
- **la queue ne doit pas basculer bizarrement d'un seul coup**,
- éviter les retournements secs et les inversions de silhouette absurdes.

### 7.3 Dynamisme du déplacement
Le déplacement doit être :
- plus dynamique,
- plus lisible,
- avec une inertie légère,
- avec continuité segmentaire,
- avec vitesse cohérente selon la scène.

### 7.4 Cohérence physique
Toujours vérifier :
- appui au sol,
- continuité de courbe du corps,
- absence de clipping,
- absence de saut brutal,
- vitesse raccord avec la caméra et le décor.

---

## 8. Expressions faciales et jeu d'acteur

Quand un personnage parle, le jeu doit être **beaucoup plus expressif**.

### 8.1 Visage
À renforcer :
- bouche mobile,
- plusieurs formes de bouche,
- sourcils actifs,
- paupières vivantes,
- regards dirigés,
- tension du visage.

### 8.2 Tête
Ajouter :
- hochements,
- inclinaisons,
- à-coups d'insistance,
- réactions entre les phrases,
- orientation claire vers l'interlocuteur ou la foule.

### 8.3 Buste et bras
Ajouter :
- gestes de mains,
- accompagnement du propos,
- torse en avant / arrière,
- poses plus marquées,
- réactions du corps pendant l'écoute.

### 8.4 Timing du jeu
Ajouter :
- anticipation avant une réplique,
- accentuation sur certains mots,
- micro-pauses,
- overshoots légers,
- fins de phrase jouées.

### 8.5 Différenciation par personnage
Les personnages ne doivent **pas tous parler de la même façon**.

- Voss : autoritaire, sec, directif.
- Pistache : plus humain, souple, spontané.
- Rose : retenue et sensibilité.
- Grain : hésitation, fragilité, gêne.
- Silex : contrôle puis humanisation progressive.

### 8.6 Réaction de l'auditeur
Quand un personnage parle, l'autre ne doit pas être inerte.

Prévoir :
- écoute,
- respiration,
- clignements,
- micro-réactions,
- regards,
- tension corporelle.

---

## 9. Caméra et mise en scène

L'utilisateur souhaite **plus de dynamisme dans la caméra**.

### 9.1 À intégrer
- travellings,
- zooms motivés,
- recadrages,
- plans rapprochés utiles,
- mouvements modestes mais intentionnels,
- anticipation des réactions.

### 9.2 Ce qu'il faut éviter
- secousses gratuites,
- coupes au milieu d'un mot important,
- coupure des bouches pendant les dialogues,
- confusion de l'espace,
- répétition de cadrages plats.

### 9.3 Règles de montage
Le montage doit :
- garder la logique spatiale,
- respecter l'axe,
- éviter les faux raccords,
- garder les deux personnages visibles quand nécessaire,
- éviter les champ / contrechamp trop rapides sur des micro-répliques.

---

## 10. Décors et foules

### 10.1 Décors
Les décors doivent être simples mais efficaces.

Ils doivent :
- soutenir la scène,
- rester cohérents,
- conserver des volumes lisibles,
- ne pas écraser les personnages,
- servir la narration.

### 10.2 Foule
Instruction importante :
**une foule doit sembler opaque.**

Elle ne doit pas être un simple assemblage visible de copies de personnages.

Règles :
- masse compacte,
- couches de profondeur,
- variations de silhouettes,
- figurants simplifiés,
- niveau de détail inférieur au premier plan,
- couleurs désaturées / moins attractives,
- ne pas attirer plus l'œil que les personnages clés.

### 10.3 Guidage du regard
Toujours hiérarchiser :
- sujet principal,
- second plan,
- foule,
- décor,
- lumière,
- couleurs.

---

## 11. Effets visuels et filtres

Des explorations ont été demandées avec :
- bit reduction,
- bruit,
- contouring,
- wind effects,
- détails FX,
- vie dans le décor.

Règle :
les effets doivent soutenir le ton et non dégrader la lisibilité.

---

## 12. Historique des scènes de référence

### 12.1 Démo émotions / locomotion
Objectif :
- valider expressions,
- valider locomotion,
- valider demi-tours.

### 12.2 Scène du balcon / dictature
Éléments clés :
- Voss au balcon,
- place publique,
- foule dense,
- ambiance autoritaire,
- petits signes de contestation.

### 12.3 La dernière lanterne
Film plus long de 5 minutes.

Éléments clés :
- couvre-feu,
- place,
- ruelles,
- librairie / cave,
- lanterne comme fil rouge,
- Silex change de camp,
- montée collective,
- retour de la lumière,
- dénouement à l'aube.

### 12.4 Le guichet des réclamations (V13)
But :
- premier test d'animation à partir d'un audio,
- signal sonore utilisé pour animer grossièrement la bouche,
- scène humoristique administrative.

### 12.5 Taxi V14 — « Vous avez dit quelque chose ? »
Scène retenue comme base sérieuse pour le workflow audio.

Distribution interprétée :
- Voss = chauffeur,
- Pistache = passager.

Intentions :
- humour par malentendu,
- regards au rétroviseur,
- soupçon croissant,
- gêne du passager,
- chute visuelle finale.

---

## 13. Pipeline audio / lipsync

### 13.1 Objectif idéal
À terme, le système audio doit permettre :
- transcription,
- timings des mots,
- compréhension,
- expressions faciales et corporelles,
- lipsync,
- sous-titres.

### 13.2 Ce qui est déjà en place
Dans le dépôt / workflow :
- transcription ASR française,
- timing des mots,
- SRT brut,
- détections phonétiques acoustiques,
- classes de visèmes,
- timeline préparée pour Taxi V14.

### 13.3 Règles importantes
Il faut distinguer :

1. **phrases / segments**,
2. **mots horodatés**,
3. **phonèmes / visèmes**,
4. **locuteurs**,
5. **événements sonores non verbaux**.

### 13.4 Sous-titres
Les sous-titres doivent être :
- synchronisés,
- lisibles,
- regroupés intelligemment,
- corrigés si nécessaire après écoute,
- indépendants de la seule animation de bouche.

### 13.5 Bouche
Règles :
- utiliser plusieurs visèmes,
- interpoler entre eux,
- éviter une bouche qui « claque » à chaque frame,
- intégrer anticipations et maintiens,
- donner priorité aux fermetures M/B/P,
- conserver les silences réels.

### 13.6 Locuteurs
Ne jamais supposer un locuteur avec certitude si l'information ne l'est pas.
Conserver un statut :
- confirmé,
- supposé,
- inconnu.

---

## 14. Workflow GitHub / rendu local

### 14.1 Rôle de GitHub
GitHub sert à :
- stocker les instructions,
- stocker les données structurées,
- lancer des calculs auxiliaires si nécessaire,
- exécuter certains paquets non disponibles localement ici,
- sauvegarder les résultats d'analyse audio.

### 14.2 Rôle du rendu local
Le rendu vidéo principal doit rester **local** / Python.

Usage :
- développement,
- rendu MP4,
- assemblage audio / vidéo,
- contrôle visuel.

### 14.3 Gestion du quota GitHub
Éviter de consommer inutilement le quota gratuit.

Règles :
- pas de rendu vidéo distant par défaut,
- seulement des analyses utiles,
- jobs limités en temps,
- pas de répétitions inutiles,
- réutilisation des résultats déjà générés.

### 14.4 Workflow conseillé
1. déposer ou référencer la source audio,
2. lancer ASR + timings,
3. lancer phonèmes si nécessaire,
4. préparer une timeline JSON,
5. rendre localement une démo courte,
6. valider,
7. rendre la séquence complète,
8. produire ZIP + MP4.

---

## 15. Structure recommandée du dépôt

```text
AnimationsTests/
├── README.md
├── ANIMATION_BIBLE.md
├── projects/
│   ├── taxi_v14/
│   │   ├── CDC.md
│   │   ├── timeline.json
│   │   ├── script_notes.md
│   │   └── render_notes.md
│   ├── lanterne_v12/
│   ├── balcon_v11/
│   └── audio_v13/
├── characters/
│   ├── bible.md
│   ├── voss.md
│   ├── pistache.md
│   ├── rose.md
│   ├── grain.md
│   ├── silex.md
│   └── extras.md
├── audio/
│   ├── analyze.py
│   ├── acoustic_phones.py
│   └── input/ (ou fichiers de test)
├── results/
│   └── test01/
├── engine/
├── environments/
├── tests/
└── .github/workflows/
```

---

## 16. Scripts et intentions narratives à conserver

### 16.1 Taxi V14 — résumé de script
- passager monte dans le taxi,
- confirmation de destination,
- petits malentendus,
- soupçon du chauffeur,
- gêne du passager,
- montée comique,
- arrivée,
- chute finale silencieuse.

### 16.2 La dernière lanterne — résumé de script
- instauration du couvre-feu,
- fuite du groupe,
- refuge,
- réparation / circulation de la lumière,
- habitants qui rallument la ville,
- changement de Silex,
- affaiblissement de Voss,
- lever du jour.

### 16.3 Balcon / dictature — résumé de script
- apparition du dictateur,
- discours,
- foule encadrée,
- tension collective,
- premières fissures dans l'obéissance.

---

## 17. Règles de validation avant rendu final

Avant tout rendu final :

### 17.1 Validation visuelle
- planches de contact,
- gros plans critiques,
- bouche visible,
- mains cohérentes,
- accessoires cohérents,
- foule lisible mais secondaire.

### 17.2 Validation animation
- posture correcte,
- appui au sol,
- demi-tours crédibles,
- pas de saut de segment,
- pas de double apparition involontaire,
- continuité des accessoires.

### 17.3 Validation audio
- durée correcte,
- pas de décalage audio / vidéo,
- sous-titres conformes,
- timings mots / bouche cohérents,
- respect des silences.

### 17.4 Validation export
- décodage intégral du MP4,
- bon nombre d'images,
- bon FPS,
- résolution correcte,
- ZIP source complet.

---

## 18. Directives pour la suite

### 18.1 Priorités de perfectionnement
- améliorer encore la locomotion,
- raffiner le lipsync,
- mieux identifier les locuteurs,
- renforcer les gestes des mains,
- enrichir légèrement les foules,
- mieux exploiter les silences comiques,
- améliorer la précision phonétique.

### 18.2 Méthode recommandée
Pour chaque nouvelle scène :
1. écrire la mission,
2. définir décor et personnages,
3. produire captures / planches,
4. corriger,
5. faire une démo courte si audio,
6. rendre la scène complète,
7. sauvegarder le tout proprement.

### 18.3 Principe fondamental
Toujours considérer que :

- le rendu final n'est que la dernière étape,
- la vraie qualité vient du contrôle intermédiaire,
- les personnages doivent rester identifiables,
- l'animation doit être lisible avant d'être sophistiquée.

---

## 19. Résumé exécutable

Le projet doit produire des animations Python 2D / 2.5D d'asticots humanisés, avec :

- personnages récurrents,
- locomotion segmentée crédible,
- caméra plus dynamique,
- jeu d'acteur expressif,
- foules traitées en masses lisibles,
- scènes politiques, narratives et humoristiques,
- support audio avec transcription, timings et visèmes,
- workflow de validation par captures,
- sauvegarde GitHub des instructions et données,
- rendu local final en MP4 1080p.

Ce document constitue la **bible d'instructions complète** à partir de tous les retours utilisateur fournis jusqu'à présent.

---

## 20. Retours de la mission Les Solitaires — règles pour les prochaines animations

### Jeu silencieux pendant une voix off
- La narration et les dialogues sont des pistes différentes. Seuls les véritables dialogues du personnage doivent commander ses visèmes. La voix off ne commande jamais son articulation.
- Même lorsqu'il ne parle pas, un personnage **joue** : posture, inclinaison de la tête, sourcils, paupières, direction du regard, tension du visage, respiration, gestes et réactions. Une bouche fermée peut sourire, se pincer ou exprimer une moue.
- Construire une piste d'intentions émotionnelles continue à partir du sens de la narration et des actions. Exploiter les accents audio pour le rythme sans réduire le jeu à l'amplitude sonore. Maintenir les accessoires attachés aux mains et conserver une courbe corporelle continue.
- Préserver les arrêts expressément demandés (pose et caméra figées lors d'un gag).

### Montage dynamique et qualité du décor
- Varier plans larges, plans moyens, gros plans, inserts et réactions ; utiliser des punch-ins rapides et raccordés au propos, comme dans un montage YouTube moderne.
- Les mouvements de caméra sont motivés par l'action, la surprise, un objet ou une expression ; éviter secousses gratuites et zoom permanent. Garder la silhouette et le visage lisibles.
- Construire les grottes comme des volumes organiques, avec relief rocheux, entrée irrégulière, lumière et ombres, profondeur, plans de végétation et détails fonctionnels de l'intérieur. Éviter la simple juxtaposition de formes plates. Examiner les captures en grand et corriger les défauts avant le rendu intégral.

### Préparation et volume audio
- Mesurer le niveau sonore de chaque piste avant analyse et mixage. Si l'enregistrement est faible, créer une copie de travail amplifiée, éventuellement filtrée et légèrement compressée. Respecter les silences, les offsets, la durée et les chevauchements du montage Sync.
- Normaliser le niveau des voix séparément ; contrôler le mix global avec un objectif de l'ordre de -16 LUFS et une crête réelle sous -1 dBFS pour ce type de vidéo. Adapter les valeurs à la mission. Ne jamais écraser les sources originales.
- Utiliser les copies corrigées pour les prochaines analyses ASR/phonétiques. L'amplification ne garantit pas une transcription plus exacte ; mesurer le bénéfice si l'analyse est relancée. Éviter de consommer du quota GitHub pour répéter un calcul sans objectif.

---

## 21. Retours V03 — continuité spatiale, caméra et voix indépendantes

- Éviter les séries de punch-ins arbitraires et les zooms en aller-retour : choisir pour chaque plan un objectif narratif, une taille, une durée et un mouvement cohérent. Alterner plan fixe, déplacement du sujet dans le cadre, travelling, panoramique motivé, insert et gros plan. Réserver le zoom rapide aux accents importants ou explicitement demandés ; préserver les temps de respiration.
- Un personnage qui se déplace doit avancer dans le monde, pas seulement onduler sur place. Définir une trajectoire en coordonnées du décor, avec repères fixes, contact au sol et déplacement relatif au fond. Le travelling suit le personnage ; le parallaxe et les changements de repères rendent le déplacement perceptible. Tester la distance parcourue, les raccords et les arrêts.
- Associer explicitement chaque piste de dialogue Sync à un personnage. Exécuter reconnaissance phonétique et estimation d'activité sur les clips propres à cette piste, dans des processus indépendants ; ne jamais déduire les mouvements labiaux du mix global. Préserver les offsets, silences et chevauchements. La voix off reste indépendante.
- Monter les champs/contrechamps sur les détections réelles et les intentions. Par exemple dans Les Solitaires, couper de Brigette à Marc avant « OK, j'arrive ». Un clip long peut contenir des silences : sa simple durée ne signifie pas que le personnage parle. Contrôler à la fois le signal de commande labiale et le personnage visible. Documenter les incertitudes des détections CTC, qui ne sont pas un alignement phonétique exact.

---

## 22. Retours V05 — orientation du corps, POV et ouverture

- Un plan axial doit montrer le personnage réellement de face ou de dos selon l'orientation caméra/personnage. Ne pas simplement conserver un sprite latéral devant un décor axial. La tête, le buste, la queue et les accessoires doivent partager la projection. Contrôler la silhouette connexe, la profondeur de la queue et les appuis au sol.
- Les plans POV doivent utiliser une caméra ancrée au personnage et un fond cohérent avec son orientation et son déplacement. Les repères du décor doivent évoluer en perspective ; ne pas seulement coller un accessoire devant un fond immobile ou recadré. Éviter les doublons visibles du personnage dans les inserts.
- Dynamiser particulièrement l'ouverture par des valeurs de plans différentes et des raccords motivés par le récit. Ne pas confondre dynamisme et fréquence arbitraire des zooms.
- Si l'utilisateur demande une validation avant régénération, préparer les corrections, les tests, les planches et des extraits de contrôle, puis attendre son accord explicite avant l'export du film intégral. Conserver un état de reprise et une empreinte des sources afin de ne pas réutiliser de blocs rendus par un autre code.
