// copies.mjs : liste des fichiers copiés dans l'application, avec leur source et les SEULES différences autorisées (chemins d'import).
// Utilisé par outils/copier_contenu.mjs (qui fabrique les copies) et par tests_noeud.mjs (qui les compare octet par octet).
export const COPIES = [
  { copie: 'js/moteur/normaliser.mjs', source: '../lots-cm1/validateur/normaliser.mjs' },
  { copie: 'js/moteur/detecteurs.mjs', source: '../lots-cm1/validateur/detecteurs.mjs' },
  { copie: 'js/moteur/classification.mjs', source: '../moteur-cm1/src/classification.mjs', remplacements: [
    ["from '../../lots-cm1/validateur/detecteurs.mjs'", "from './detecteurs.mjs'"],
    ["from '../../lots-cm1/validateur/normaliser.mjs'", "from './normaliser.mjs'"] ] },
  { copie: 'js/moteur/qcm.mjs', source: '../moteur-cm1/src/qcm.mjs' },
  { copie: 'js/moteur/rng.mjs', source: '../moteur-cm1/src/rng.mjs' },
  { copie: 'js/moteur/erreurs.mjs', source: '../moteur-cm1/src/erreurs.mjs' },
  { copie: 'js/moteur/config.mjs', source: '../moteur-cm1/src/config.mjs' },
  { copie: 'js/etat_clavier.js', source: '../tuteur-cm1-clavier/js/etat_clavier.js' },
];
export const LOTS_SOURCE = '../lots-reels/lots';
