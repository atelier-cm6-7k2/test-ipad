// messages.js : textes de retour à l'enfant. Décision Q91 : première variante de chaque message de la spec couche plaisir v3.1
// (couche_plaisir_v3_1/messages/messages.json), en attendant l'étape 5 (choix de la variante par compteur).
// Règle : aucun message ne contient la réponse ni de pression. Les textes sont écrits par textContent (jamais en HTML).
export const MESSAGES = Object.freeze({
  juste: 'Exact.',
  erreur_1: 'Pas tout à fait. Regarde encore, tu peux réessayer.',
  erreur_2: 'On regarde ensemble ? Un indice est disponible si tu veux.',
  erreur_qcm: 'Pas celle-là. Un indice est disponible si tu veux.',
  juste_apres_correction: 'Tu as corrigé ton erreur par toi-même.',
  juste_apres_indice: 'Cet indice a aidé. On continue.',
  passe_ok: 'D’accord, on y reviendra.',
});
// Libellés des boutons (spec v3.1, section « boutons »), plus ceux propres aux exercices.
export const BOUTONS = Object.freeze({
  indice: 'Un indice', je_passe: 'Je passe', suivant: 'Suivant', valider: 'Valider', vrai: 'Vrai', faux: 'Faux',
  compris: 'J’ai compris',
});

// Typographie française à l'AFFICHAGE seulement (remarque 1 du PM) : espace insécable avant « ? » et « : ». Les lots ne sont jamais modifiés.
export const typo = (t) => String(t == null ? '' : t).replace(/[ \t]+([?:])/g, '\u00a0$1');
// Texte provisoire (décision PM Q-H1) : phrase affichée après « Je passe », hors questions de défi. Hors MESSAGES : elle contient la réponse à dessein. Final à l'étape 5.
export const reponseEtait = (r) => `La réponse était ${r}.`;
