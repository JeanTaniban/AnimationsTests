# Test vocal neuronal — patate

Objectif : remplacer eSpeak par une voix française naturelle, idéalement un chuchotement sarcastique. Texte : « Chuuut, ferme ta gueule. Tu sens le prout après une raclette. »

Périmètre : audio seulement ; aucun changement à Sync ni aux données utilisateur. Comparer Qwen3-TTS VoiceDesign (instruction de chuchotement, CPU) et Pocket TTS (référence française naturelle, CPU). Aucun secret ni service vocal distant ; téléchargement des modèles publics. Budget : deux jobs isolés, durée maximale 12 min chacun. Critères techniques : fichier WAV décodable, durée 2–20 s, signal non silencieux et non saturé ; qualité subjective, prononciation et chuchotement à vérifier à l'écoute. Résultats en artifacts Actions, rétention 7 jours. Aucun modèle dans Git. Risques : RAM CPU, téléchargement des modèles, dépendances et quotas Actions. Pas de modification de main.

Reproduction : lancer le workflow de la branche test/patate-tts-neuronal. Le script écrit des WAV et affiche des métriques. Ne pas considérer le chuchotement validé par les seules métriques.
