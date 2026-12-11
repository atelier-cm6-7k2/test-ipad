// flux.js : déroulé d'un exercice (spec couche plaisir v3.1, section 3.2). Fonctions PURES : aucune lecture du DOM ni de l'horloge,
// le temps (en ms, horloge de l'application) est toujours passé en paramètre.
//
// Règles :
//  - saisie libre : 1re erreur -> erreur_1 (nouvel essai) ; 2e erreur et suivantes -> erreur_2 (indice proposé) ; on peut continuer à répondre
//    jusqu'à une réponse juste ou « Je passe » (HYPOTHÈSE à confirmer, question Q-B1).
//  - QCM et vrai/faux : UNE seule tentative. Erreur -> erreur_qcm, l'exercice est terminé (indice encore consultable, sans effet sur le résultat).
//  - Aide : 4 niveaux, un par appui. Une aide prise rend l'exercice « avec aide ».
//  - « Je passe » : toujours possible tant que l'exercice n'est pas terminé ; non réussi, aucun code d'erreur.
//  - sans_aide = juste du 1er essai sans aucune aide (définition du livrable 1).
export const NIVEAUX_AIDE = 4;
export const UNE_SEULE_TENTATIVE = (ex) => ex.type === 'qcm' || ex.type === 'vrai_faux';

export function etatInitial(ex, msDebut) {
  return Object.freeze({
    une_seule: UNE_SEULE_TENTATIVE(ex), phase: 'repondre',   // 'repondre' | 'termine'
    tentatives: 0, aide: 0, juste: false, passe: false, reponses: [], tolerances: [],
    message: null, indice_propose: false, classements: [],
    debut_ms: msDebut, debut_essai_ms: msDebut, fin_ms: null,
  });
}
// Durée à donner à classerReponse pour l'essai en cours : depuis le début de l'essai (1er affichage, puis retour d'une erreur).
export const dureeEssai = (e, ms) => Math.max(0, ms - e.debut_essai_ms);

export function appliquerFlux(e, action) {
  if (e.phase === 'termine') {
    // Après la fin : seule l'aide est encore consultable, et seulement après une erreur de QCM (jamais après une réussite ou « Je passe »).
    if (action.type === 'aide' && !e.juste && !e.passe && e.aide < NIVEAUX_AIDE) return { etat: Object.freeze({ ...e, aide: e.aide + 1 }), effet: 'aide_apres_fin' };
    return { etat: e, effet: 'ignore_exercice_termine' };
  }
  switch (action.type) {
    case 'valider': {
      const c = action.classement; if (!c || (c.resultat !== 'juste' && c.resultat !== 'faux')) return { etat: e, effet: 'ignore_classement_invalide' };
      const tentatives = e.tentatives + 1; const classements = [...e.classements, c]; const reponses = [...e.reponses, action.reponse === undefined ? null : action.reponse]; const tolerances = [...(e.tolerances || []), action.tolerance || null];
      if (c.resultat === 'juste') {
        const message = tentatives === 1 && e.aide === 0 ? 'juste' : e.aide > 0 ? 'juste_apres_indice' : 'juste_apres_correction';
        return { etat: Object.freeze({ ...e, tentatives, classements, reponses, tolerances, juste: true, phase: 'termine', message, fin_ms: action.ms }), effet: 'juste' };
      }
      if (e.une_seule) return { etat: Object.freeze({ ...e, tentatives, classements, reponses, tolerances, phase: 'termine', message: 'erreur_qcm', indice_propose: true, fin_ms: action.ms }), effet: 'faux_definitif' };
      const premiere = tentatives === 1;
      return { etat: Object.freeze({ ...e, tentatives, classements, reponses, tolerances, message: premiere ? 'erreur_1' : 'erreur_2', indice_propose: !premiere, debut_essai_ms: action.ms }), effet: premiere ? 'faux_1' : 'faux_2' };
    }
    case 'aide': {
      if (e.aide >= NIVEAUX_AIDE) return { etat: e, effet: 'ignore_plus_de_niveau' };
      return { etat: Object.freeze({ ...e, aide: e.aide + 1 }), effet: 'aide' };
    }
    case 'passe': return { etat: Object.freeze({ ...e, phase: 'termine', passe: true, message: 'passe_ok', fin_ms: action.ms }), effet: 'passe' };
    default: return { etat: e, effet: 'ignore_action_inconnue' };
  }
}

// Résultat unique d'un exercice (donné à enregistrerExercice en 4c ; affiché dans le journal en 4b).
// classement = classement de la dernière tentative (null si « Je passe » sans aucune tentative) ; classements = toutes les tentatives, dans l'ordre.
export function resultat(e) {
  if (e.phase !== 'termine') return null;
  return {
    sans_aide: e.juste && e.tentatives === 1 && e.aide === 0, juste: e.juste, passe: e.passe,
    niveau_aide_max: e.aide, tentatives: e.tentatives, duree_ms: e.fin_ms - e.debut_ms,
    classement: e.classements.length ? e.classements[e.classements.length - 1] : null, classements: e.classements, reponses: e.reponses, tolerances: e.tolerances || [],
  };
}
