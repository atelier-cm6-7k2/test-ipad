# Étape 4a : socle de l'application (PWA, IndexedDB, sauvegarde, mise à jour)

## Contenu
- `index.html`, `style.css`, `manifest.json`, `sw.js`, icônes : squelette PWA repris de la page de test iPad (service worker, flux de mise à jour). CSP stricte, aucune ressource externe.
- `js/schema.js` : base « tuteur-cm1 » version 1 : 10 stores du cahier des charges + `sauvegardes` (copies de sécurité automatiques, hors export).
- `js/db.js` : ouverture, migrations (v1 crée tout ; les suivantes ne supprimeront jamais de données), transaction tout ou rien.
- `js/depot.js` : écritures et lectures. `enregistrerExercice` = tentative + état du moteur + séance dans UNE transaction. Export, import, copies de sécurité (3 dernières), stockage persistant.
- `js/format.js` : format de sauvegarde (`tuteur-cm1-sauvegarde`, version 1, empreinte SHA-256). Tout est contrôlé avant la moindre écriture.
- `js/horloge.js` : la seule horloge de l'application, jamais en recul (alimentera noterInteraction en 4c).
- `js/maj.js` : enregistrement du service worker et mise à jour : la nouvelle version attend ; elle ne s'applique que sur demande.
- `js/main.js` : page technique provisoire (état, essai d'écriture, export, import, mise à jour). Remplacée par les vrais écrans en 4b à 4d.

## Ce qui n'est pas dans 4a (volontairement)
Écrans de l'enfant, moteur embarqué, lots, clavier de fractions (4b), séance et noterInteraction (4c), zone parent, messages de fin, matière du jour, écran « rien à travailler » (4d).

## Tests
- `node tests/tests_noeud.mjs` : 7 tests (horloge, format et refus d'import, liste du service worker complète, CSP, ressources externes, manifeste, schéma).
- `node tests/tests_navigateur.mjs` : 12 tests dans un vrai Chrome (Playwright) : base, atomicité, persistance, export/import, import refusé sans effet, copies de sécurité, retour arrière, service worker, hors ligne, mise à jour (attente, application, ancien cache supprimé, données conservées).
- `npm test` lance les deux. Le second demande Playwright et Chrome (`CHROME=/chemin` si besoin).
- Mutations vérifiées : transactions séparées au lieu d'une seule, skipWaiting à l'installation : les tests les détectent.

## Test sur l'iPad réel (à faire avant la validation de 4a)
1. Déposer le dossier dans le dépôt GitHub Pages (préfixe `tuteur-cm1-`), ouvrir l'adresse dans Safari, « Sur l'écran d'accueil », ouvrir depuis l'icône.
2. « Écrire un essai » : message vert « Écrit et relu ».
3. Mode avion, fermer complètement l'application (balayage), la rouvrir : elle s'ouvre, la version s'affiche, « Écrire un essai » marche.
4. « Exporter » : le fichier part dans la feuille de partage (Fichiers ou AirDrop). Noter le nom.
5. « Importer » ce même fichier : confirmation, puis « Sauvegarde importée ».
6. Mise à jour : changer `VERSION` dans `sw.js` (ex. `4a-2`), publier, ouvrir l'application, « Chercher une mise à jour » : le bandeau jaune apparaît, la version affichée est encore l'ancienne ; « Mettre à jour maintenant » : la page se recharge, nouvelle version, l'essai est toujours compté.
7. Noter la ligne « Stockage protégé par le système » (oui, refusé ou non disponible).
