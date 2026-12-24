// serie_correction.js : correction d'un exercice de la série (module PUR, un seul essai). Aucune aide, aucun statut, aucun lien avec le moteur du tuteur.
// Les tolérances sont celles écrites dans l'exercice (casse, espaces, accents, décimal) ; la normalisation est celle du noyau de règles partagé avec l'outil de validation.
import { normaliser } from './regles_serie.mjs';

const TOL_NOMBRE = { casse: false, espaces: true, accents: false, decimal: false };

// reponse : texte saisi (nombre, texte), identifiant du choix (qcm), booléen (vrai_faux). Renvoie { juste, attendue } ; `attendue` est le texte montré à l'enfant si la réponse est fausse.
export function corriger(ex, reponse) {
  switch (ex.type) {
    case 'saisie_nombre': {
      const n = String(reponse === undefined || reponse === null ? '' : reponse);
      return { juste: ex.reponses_acceptees.some((a) => normaliser(a, TOL_NOMBRE) === normaliser(n, TOL_NOMBRE)), attendue: ex.reponses_acceptees[0] + (ex.unite ? ' ' + ex.unite : '') };
    }
    case 'saisie_texte': {
      const t = String(reponse === undefined || reponse === null ? '' : reponse);
      return { juste: ex.reponses_acceptees.some((a) => normaliser(a, ex.tolerances) === normaliser(t, ex.tolerances)), attendue: ex.reponses_acceptees[0] };
    }
    case 'qcm': {
      const bon = ex.choix.find((c) => c.correct === true);
      return { juste: reponse === bon.id, attendue: bon.texte };
    }
    case 'vrai_faux':
      return { juste: reponse === ex.reponse_attendue, attendue: ex.reponse_attendue ? 'Vrai' : 'Faux' };
    default: throw new RangeError(`type d'exercice non corrigé : ${ex.type}`);
  }
}

// Ordre d'affichage des choix : mélangé si l'exercice le demande (le mélange est reproductible avec une graine ; ici : générateur fourni par l'appelant).
export function ordreChoix(ex, aleatoire) {
  const ch = [...ex.choix];
  if (ex.melanger) for (let i = ch.length - 1; i > 0; i--) { const j = Math.floor(aleatoire() * (i + 1)); [ch[i], ch[j]] = [ch[j], ch[i]]; }
  return ch;
}
