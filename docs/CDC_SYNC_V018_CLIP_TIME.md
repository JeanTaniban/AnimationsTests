# Mission Sync V0.18 — propriétés et précision temporelle

Objectif : renommer un clip, modifier sa description/son texte ou sa piste ne doit jamais provoquer de validation de durée non modifiée, ni changer début, durée, offset ou fichier source.

Constat : les propriétés utilisent des contrôles HTML numériques avec min=0,01 s et max égal à la durée flottante actuelle pour un audio. Une prise valide de moins de 10 ms a donc min > max. Les valeurs sont aussi relues systématiquement du formulaire, même en cas de modification du seul nom.

Périmètre : Sync-App/core.mjs (validation pure), app.mjs (champ décimal et enregistrement des seuls temps modifiés), tests, version/cache et documentation. Aucun changement de schéma, pas de réécriture des audios, pas de migration.

Critères :
- Le début et la durée sont présentés avec leur valeur exacte, sans arrondi imposé. Seuls les champs effectivement modifiés et différents de l'original sont interprétés ; les valeurs d'origine restent intactes.
- L'entrée décimale accepte point et virgule. Validation numérique explicite ; écart flottant insignifiant (quelques ULP) normalisé à la valeur exacte. Durée positive, bornes existantes pour une modification réelle ; un clip plus court que 10 ms reste éditable. Le formulaire de propriétés ne prolonge pas un audio au-delà de sa durée actuelle, comme auparavant (extension par poignées de rognage). Une vraie valeur hors bornes est refusée avant la fermeture du dialogue, avec message clair et correction possible.
- Tests noyau des décimales, valeurs limites, fractions, clips très courts, arrondis binaires et valeurs invalides. Tests navigateur sur source PCM de 5 ms, métadonnées et conservation stricte des temps, saisie française, modification réelle et rejet d'un dépassement, puis non-régression de toute la suite.
- Limites : test Chromium et simulation tactile ; vérification sur téléphone physique non réalisée.
