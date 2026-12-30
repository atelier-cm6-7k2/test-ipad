// schema.js : description de la base IndexedDB « tuteur-cm1 » (version 1). Aucune dépendance : utilisé par l'appli, l'export et les tests.
export const NOM_BASE = 'tuteur-cm1-essai';
export const VERSION_BASE = 1;
// cle : champ clé (keyPath) ; auto : clé numérique automatique ; index : index utiles aux requêtes futures.
export const STORES = {
  meta:              { cle: 'cle',   index: [] },                                   // état du moteur, dernière matière, séance en cours, réglages parent
  tentatives:        { auto: true,    index: ['seance_id', 'competence_id', 'date'] },
  seances:           { cle: 'id',    index: ['date'] },
  defis:             { cle: 'id',    index: ['competence_id'] },
  statuts:           { auto: true,    index: ['competence_id', 'date'] },
  erreurs_retenues:  { cle: 'cle',   index: [] },
  refus_defis:       { auto: true,    index: ['competence_id'] },
  tresors_lus:       { cle: 'id',    index: [] },
  curiosite_posees:  { cle: 'id',    index: [] },
  badges_obtenus:    { cle: 'id',    index: [] },
};
// Hors export : copies de sécurité automatiques avant un import (les 3 dernières).
export const STORE_SAUVEGARDES = 'sauvegardes';
export const SAUVEGARDES_GARDEES = 3;
export const NOMS_STORES = Object.keys(STORES);
