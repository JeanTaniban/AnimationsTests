# Étude de personnage 01 — Pistache de face

Source : 0920728e15da4992e039aaaed0bf052890f11dea ; palette, proportions faciales et moteur issus de test-v01/render.py. Référence : ANIMATION_BIBLE.md.

## CDC de mission
Objectif : image de face, corps et visage à 0°, sans bras ni vêtements, fond blanc, Python/CairoSVG. Conserver les couleurs et les traits du personnage V01. Aucun changement de Sync ou du rendu historique. Les autres orientations, costumes, bras et animation sont hors périmètre de cette première étude.

## Reproduction
```sh
python -m pip install cairosvg
python output/0964647a-7fc3-4ea3-aae0-836a26c68655/character-study-01/render.py
```
Produit un SVG et un PNG 800 × 800. Rendu local exécuté, dimensions vérifiées, contenu non blanc entièrement dans le cadre (253, 113, 547, 673), contrôle visuel effectué. SHA-256 PNG local : 349ef9ae68006dcae839a1a2960b0cfcd420d5d7808b29f623ade0619dc3cdaf.

Limites : projection 2D statique, queue superposée derrière le corps ; pas de modèle rotatif ni de validation utilisateur. Les autres angles devront préserver le volume et l'identité. Le PNG est livré dans le chat et reproductible depuis le script.