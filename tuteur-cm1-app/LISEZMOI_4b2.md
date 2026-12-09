# Étape 4b-2 : atelier d'exercices, moteur et lots embarqués (version 4b-2-1)

## Contenu ajouté à 4a
- `js/atelier.js` : atelier (outil de test, retiré en 4d, Q90). Accès : page technique, carte « Atelier d'exercices (test) » (adresse `#atelier`). Choix matière / niveau / gabarit, « Tirer un exercice », ouverture par identifiant, exemple travaillé, jumeau, journal en mémoire, réglages.
- `js/composants.js` : composants de l'enfant (réutilisés en 4c) : clavier fractions / nombres, champ texte (clavier système), QCM, vrai/faux, retour, indices, « Je passe », exemple travaillé. `js/flux.js` : déroulé d'un exercice (fonctions pures). `js/figures.js` : bande et demi-droite (SVG). `js/messages.js` : 1res variantes (Q91). `js/reglages.js` : touche barre, taille des touches, déclenchement, police.
- `js/chargeur_lots.js` : lit les lots dans le cache, contrôle l'empreinte SHA-256 et la forme, refuse un lot invalide avec un message.
- `js/moteur/*.mjs` : copies du moteur gelé 0.2.1 et des détecteurs (normaliser, detecteurs, classification, qcm, rng, erreurs, config). `js/etat_clavier.js` : copie de l'état du clavier validé en 4b-1b.
- `contenu/manifeste.json`, `contenu/lots/*.json` : les 8 lots réels (392 exercices).
- `outils/copier_contenu.mjs` : régénère les copies et le manifeste depuis les sources (`npm run copier`).

## Écriture de données
Rien n'est enregistré par les exercices (pas de tentative, pas d'état). Seule écriture : les réglages de présentation (store `meta`, clé `reglages`).

## Tests (`npm test`, depuis `tuteur-cm1/tuteur-cm1-app`, les dossiers côte à côte)
- `tests_noeud.mjs` (7, 4a) et `tests_noeud_4b.mjs` (31) : copies octet par octet, empreintes, lots d'origine réelle, chargeur (19 refus), parité du classement sur 392 exercices (et identité avec le moteur gelé), figures n = 2 à 20, déroulé, messages, réglages, absence d'écriture, taille.
- `tests_navigateur.mjs` (12, 4a) et `tests_navigateur_4b.mjs` (23) : vrai Chrome, toucher, 1080x810 et 810x1080, balayage des 392 exercices, CSP, requêtes externes, hors ligne, lot abîmé, captures dans `../captures-4b2`.

## Test sur l'iPad réel (protocole 4b-2)
1. Publier le dossier (version 4b-2-1). Depuis l'application 4a installée : ouvrir, « Chercher une mise à jour », « Mettre à jour maintenant ». Vérifier : version 4b-2-1, l'essai d'écriture 4a est toujours compté. Attendre la fin de l'installation (927 Ko) avant le mode avion.
2. Mode avion, fermer l'application, la rouvrir : « Ouvrir l'atelier » : « 8 lots chargés, 392 exercices ».
3. Jouer un exercice de chaque gabarit : FRA-N1-0001 (fraction), un exercice « nombre » (menu : FRA, gabarit saisie_nombre), ACC-N1-0001 (texte), FRA-N1-0007 (QCM), un vrai/faux (FRA, gabarit vrai_faux), FRA-N2-0001 (demi-droite). En paysage puis en portrait.
4. Fractions : touches fantômes, zoom, sélection de texte ? « ↓ » ou « / » ? 56 / 64 / 72 pt (réglages). Noter.
5. Texte (ACC) : clavier système : correction, majuscule initiale, barre de prédiction ? Le champ ne doit rien proposer.
6. Erreurs : se tromper deux fois (attendre 2 s avant de répondre : une erreur plus rapide est classée « rapide »), prendre les 4 indices, « Je passe » : lire le journal.
7. Figures : compter les parts de la bande et les traits de la demi-droite à la main.
8. Lisibilité du texte à bout de bras ; réglage « texte grand ».
