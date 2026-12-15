# CDC mission — Taxi V14 / « Vous avez dit quelque chose ? »

## Objectif
Refaire la V13 avec l'audio original de 54,6481875 s, en mettant en scène un trajet en taxi avec Voss (conducteur) et Pistache (passager). Cette distribution et le contexte du taxi sont une interprétation du dialogue, pas une identification acoustique certifiée. Aucun nouveau dialogue ni son ajouté.

## Préproduction validée techniquement
- Source SHA-256 d6bd2f6b4a22bd54f1456f0b8c7744c30b1d4fb099970876861ae6ad0cdcaa2a, identique au fichier du rendu local.
- ASR : results/test01/asr.json, 13 segments, 61 tokens mots/ponctuation. SRT brut conservé.
- Phonétique : results/test01/phonemes_acoustic.json, 154 détections CTC, pas 20 ms, 8 classes de visèmes. L'intervalle d'activation CTC moyen est ~23 ms ; ce n'est pas la durée réelle du phonème.
- timeline.json : 16 plans, 13 répliques brutes, hypothèses de locuteurs, 21 pics non verbaux candidats. Dix vérifications structurelles réussies. Pas de rendu visuel ni de contrôle d'écoute intégral à ce stade.

## Découpage et direction artistique
Style cartoon 2.5D Python existant, formes et matériaux volumétriques, éclairage naturel, taxi jaune ocre patiné, habitacle brun/gris doux, rue urbaine animée par parallaxe. Pas de générateur d'images. Proportions des asticots et costumes issus du rig précédent. Assises compatibles avec leur corps segmenté, appuis visibles, volant et ceinture adaptés. Le conducteur regarde principalement la route ; les regards au miroir créent le gag. Eviter les tremblements caméra génériques.
La comédie progresse par répétition, silences, incrédulité et gêne, non par accumulation d'effets. Chute silencieuse à la fin. Les 16 plans sont une proposition ajustable après contrôle du son.

## Architecture de synchronisation
Horloge unique : t = i / 30 (rendu 1920x1080, 1640 images). Audio original conservé. Source SHA vérifiée avant tout calcul. Tous les événements stockés en secondes ; arrondi en images seulement au rendu.
1. Garder ASR, timings des mots, détections CTC, locuteurs, signaux acoustiques et montage artistique dans des pistes distinctes.
2. Corriger la transcription par écoute et comparer la phonétique à la transcription ; conserver une piste brute immuable. Revoir en priorité les segments 0, 1, 7 et 10 ; pas de correction présentée comme certaine sans vérification.
3. Attribuer A/B par contexte, contrôler avec des caractéristiques vocales et, si nécessaire, embeddings de locuteurs. Ne pas utiliser la hauteur seule. Conserver unknown et confidence distinctement. Pas de token ou modèle soumis à autorisation sans validation.
4. Reconstruire les intervalles articulatoires à partir des centres CTC, des frontières de mots et de l'énergie locale ; ne pas assimiler les pics CTC à des durées. Prévoir anticipation de fermeture, maintien des voyelles, transitions par interpolation de ~1-3 images, limites de fermeture et d'ouverture, silence réel. Paramètres normalisés ouverture, largeur, arrondi/protrusion, fermeture, dents/lèvre et langue. Priorité aux fermetures M/B/P. Ne pas produire une bouche vibrante au rythme de chaque pic.
5. Le locuteur actif anime bouche et gestes ; l'auditeur anime regards, clignements, respiration, posture, réactions. Détecter les accents et l'intonation pour les gestes ; le texte donne l'intention. Un pic hors réplique ne déclenche jamais automatiquement la bouche.
6. Sous-titres : horodatage de base ASR, correction indépendante du texte brut, regroupement des échanges très rapides (deux lignes si besoin), confort de lecture sans écraser un changement de locuteur.
7. Caméra : conserver les axes et les deux visages dans les échanges rapides, anticiper de quelques images les réactions, préserver le plan durant les silences comiques. Décor cohérent, orientation et vitesse entre plans.
8. Export local seulement : mux audio original + images ; vérifier durée, décalage, 1640 images, décodage intégral, contrôler échantillons et transitions, écouter et visionner les passages critiques.

## Tests prévus pour la prochaine mission
- Test des 8 visèmes, fermetures et interpolation, aucun locuteur animé hors fenêtre confirmée.
- Test de scène statique : habitacle, volant, siège, regard et miroir.
- Démo courte sur 14,65–18,75 s : dialogue des deux personnages, rendu local, comparaison image/audio. Valider avant l'animation complète.
- Vérification des trajectoires des mains et accessoires, absence de clipping et sauts de position.
- Validation des sous-titres, plans, lecture et exactitude de l'audio après encodage.

## Budget GitHub
Aucun rendu vidéo distant. Aucun calcul supplémentaire pour cette préproduction. Réutiliser les données archivées par empreinte, ne relancer ASR/CTC que pour un nouvel audio ou changement de modèle. Limiter les futurs jobs à une exécution utile, plafond de 8 minutes ; pas de matrice ni relances automatiques. Si nécessaire, envisager une étape supplémentaire d'alignement forcé ou d'embeddings après évaluation de la valeur. Les durées de traitement ne sont pas des minutes facturées ; le solde de quota du compte n'est pas vérifié.

## Limites et statut
La CTC ne remplace pas un alignement forcé complet. Les locuteurs et les bruits restent hypothétiques, certaines phrases ASR sont ambiguës. Aucune animation taxi ni vidéo nouvelle n'a été produite. Le plan, les données et le CDC sont prêts pour implémentation et contrôle.
