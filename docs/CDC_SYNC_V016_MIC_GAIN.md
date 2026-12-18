# Mission Sync V0.16 — gain d'entrée et anti-clip

## Objectif et périmètre
Ajouter aux paramètres micro un gain numérique manuel de -24 à +24 dB (0 dB par défaut) et un anti-clip à bascule, appliqués aux nouvelles prises avant MediaRecorder. Préréglage brut : gain unitaire, anti-clip désactivé ; traité : gain unitaire, anti-clip activé. Les anciens réglages locaux restent lisibles. Aucun changement de manifeste, clip existant, import, mix de lecture ni droits GitHub.

## Briques et validations
1. Préférences locales : normalisation, bornes, conversion dB/facteur, profil, contraintes navigateur inchangées ; tests unitaires de compatibilité et validation.
2. Limiteur : AudioWorklet, compression des pics au-dessus de -6 dBFS (ratio 12:1), plafond de crête PCM -1 dBFS, anticipation d'un bloc et relâchement exponentiel (80 ms). Gain avant limiteur. Tests synthétiques : faible niveau transparent (après latence), pics sur les deux canaux, récupération, surcharge, transitoires et gain. Sans traitement, conserver le flux brut.
3. UI et enregistrement : réglages persistants, annulation, rapport, pré-roll, écoute des pistes isolée du micro, libération des ressources et erreur explicite si le traitement ne peut être installé. Tests Chromium avec microphone virtuel et signal synthétique, y compris réouverture et enregistrement traité.
4. Intégration : tests existants de synchronisation, montage, scènes et transport ; contrôle syntaxique, cache PWA et inclusion du worklet dans le déploiement.

## Risques et limites
Le gain numérique et le limiteur ne récupèrent pas un signal déjà saturé matériellement. Le plafond est mesuré avant encodage, qui peut générer des crêtes supplémentaires. Le limiteur ajoute un bloc de latence (environ 2,7 ms à 48 kHz). Le mode brut doit rester sans Web Audio sauf écoute simultanée. Le gain automatique du navigateur peut modifier le niveau avant le gain manuel ; il reste indépendant. Vérification finale sur microphone et Android réels hors environnement CI.
