# 4b-1b — Prototype du clavier (fractions, nombres, texte) — page seule

Version affichée sur l'écran d'accueil : `4b-1b` (4b-1 + réglage de la touche barre + épreuve texte, décisions PM du 9 décembre). Page autonome : aucun service worker, aucun stockage, aucune dépendance, aucune requête externe. Rien ne quitte l'iPad. Elle ne touche pas à l'application 4a.

## Ce que fait la page
- Écran d'accueil : choisir l'épreuve (fractions ou nombres), le déclenchement (au relâché = `click`, ou au toucher = `pointerdown`), la taille des touches (56, 64 ou 72 pt).
- Épreuve : 10 cibles (fractions : 5 en écriture empilée, 5 en mots, par exemple « sept douzièmes » ; nombres : 1 à 99). On saisit avec le clavier de la page, puis « Valider ».
- Clavier : 0–9, barre (passe au dénominateur, seulement si le numérateur n'est pas vide), effacer (retire le dernier chiffre ; sur un dénominateur vide, revient au numérateur sans rien effacer). 3 chiffres maximum par case, pas de zéro de tête, aucune simplification de fraction.
- « Valider » reste grisé tant que c'est incomplet ; un appui trop tôt est compté, avec un message.
- Résumé final copiable (bouton « Copier ») : durée par cible, erreurs, corrections, appuis trop tôt, anomalies détectées.

## Nouveautés 4b-1b
- Réglage « Touche barre » : `↓` (défaut) ou `/`. Noté dans le résumé des fractions.
- Épreuve « Texte avec accents » : 5 verbes réels des lots ACC (étaient, lançaient, étiez, écoutaient, écouterons), clavier du système (rangée d'accents). Champ avec autocomplete, autocorrect, autocapitalize et spellcheck désactivés ; police 28 px (≥16 px : pas de zoom automatique de Safari au focus).
- Comparaison : casse et espaces tolérés, accents EXACTS (comme les lots).
- Après chaque verbe réussi, Haytam coche : « La barre de prédiction proposait la bonne forme » = oui / non / barre absente. « Suite » reste inactif tant que rien n'est coché. La durée d'un verbe va de l'affichage à la première réponse juste : le temps passé sur la case n'est PAS compté.
- Résumé texte : durée, corrections (caractères supprimés), tentatives, prédiction par verbe et total.
- Écart au brief : j'ai ajouté une 3e réponse « barre absente » (si la barre de prédiction n'est pas affichée, « non » serait faux).

## Test iPad de l'épreuve texte (≈ 5 min)
Vérifier la rangée d'accents du clavier, la barre de prédiction, l'absence de correction automatique, de majuscule automatique et de zoom au focus, le comportement en paysage (clavier ouvert : champ et « Valider » visibles) et en portrait. Taper les accents avec la rangée du clavier (appui long sur e, c, a).

## Déploiement (dossier séparé, sans toucher à 4a)
1. Dans le dépôt GitHub (préfixe `tuteur-cm1-`), créer un sous-dossier distinct, par exemple `clavier/`, à côté de l'application 4a.
2. Y déposer le CONTENU de `tuteur-cm1-clavier/` (index.html, manifest.json, style.css, js/, icônes). Les dossiers `tests/` et `package.json` sont facultatifs en ligne.
3. Attendre la publication GitHub Pages, puis ouvrir `https://<compte>.github.io/<dépôt>/clavier/` dans Safari sur l'iPad.
4. Ne pas « Ajouter à l'écran d'accueil » pour ce test (inutile ; évite toute confusion avec 4a).

## Protocole de test sur l'iPad réel (≈ 10 minutes)
Faire d'abord la série fractions, puis la série nombres. Idéalement avec l'enfant, sinon par un adulte qui saisit comme un enfant (un doigt, sans précaution).

| # | Test | À observer |
|---|---|---|
| 1 | Paysage, touches 64, au relâché : les 10 fractions | La page reste fixe, aucun zoom, aucune sélection de texte, aucun menu |
| 2 | Même série, au toucher (pointerdown) | Plus rapide ressenti ? Doubles prises en compte ? (le résumé les signale) |
| 3 | Touches 56 puis 72 | Lesquelles gênent ou sont ratées ? |
| 4 | Taper très vite deux touches (7 puis 3) | Les deux chiffres sont-ils comptés ? |
| 5 | Poser deux doigts en même temps | Une anomalie « multi-doigts » doit apparaître, rien ne plante |
| 6 | Appui long sur une touche | Pas de loupe, pas de sélection, pas de menu |
| 7 | Double tape rapide sur une touche | Pas de zoom de page |
| 8 | Tourner l'iPad en portrait en pleine saisie | La saisie en cours est conservée, mise en page correcte |
| 9 | Valider trop tôt (case vide) | Message clair, pas de faute comptée |
| 10 | Série nombres (10 cibles) | Même ressenti que les fractions ? |
| 11 | À la fin : « Copier », coller dans Notes, envoyer le texte au PM | Le résumé est complet |

À noter en plus, à la main : la touche « ↓ » (passage au dénominateur) est-elle comprise sans explication ? Le dénominateur est-il confondu avec le numérateur ?

## Tests automatiques (Node 18+, Playwright et Chrome pour le second)
- `npm test` : 25 tests Node (machine à états, séquences aléatoires, mots, cibles, mesures, sécurité des fichiers, manifeste) puis 16 tests navigateur (écrans 1080x810 et 810x1080, tactile émulé).
- `CAPTURES=/tmp/cap node tests/tests_navigateur.mjs` enregistre des captures d'écran.
- Les tests détectent bien une régression : mutation vérifiée (limite à 4 chiffres ; suppression du dédoublonnage du toucher).

## Limites connues (à ne pas confondre avec des résultats)
Les tests navigateur émulent le tactile sur Chrome. Ils ne prouvent rien sur Safari iPadOS : zoom au double toucher, loupe à l'appui long, touches fantômes à deux doigts, latence pointerdown/click et rotation sont des HYPOTHÈSES à vérifier sur l'iPad.
