// verbes.js : les 5 verbes réels (avec accents) de l'épreuve « texte » du prototype.
// Copie des exercices saisie_texte d'ACC dont la réponse contient un accent (lots-reels : ACC-N3 et ACC-N4).
// Un test compare cette liste aux lots quand ceux-ci sont présents (tests/tests_noeud.mjs).
export const VERBES = [
  { id: 'ACC-N3-0015', consigne: 'Écris le verbe à l’imparfait : Avant, les enfants (être) contents.', valeur: 'étaient' },
  { id: 'ACC-N3-0020', consigne: 'Écris le verbe à l’imparfait : Avant, elles (lancer) la balle.', valeur: 'lançaient' },
  { id: 'ACC-N3-0023', consigne: 'Écris le verbe à l’imparfait : Avant, vous (être) contents.', valeur: 'étiez' },
  { id: 'ACC-N3-0042', consigne: 'Écris le verbe à l’imparfait : Avant, elles (écouter)', valeur: 'écoutaient' },
  { id: 'ACC-N4-0015', consigne: 'Écris le verbe au futur : Demain, nous (écouter) la radio.', valeur: 'écouterons' }
];
// Comparaison de l'épreuve : casse et espaces tolérés, accents EXACTS (comme les lots : tolerances.accents = false).
export const normaliserTexte = (s) => String(s).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
