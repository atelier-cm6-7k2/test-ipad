// parent_accueil.mjs : serie-2g, étape 6 (décisions PM 305 à 310). Fonctions PURES de l'accueil de l'espace parents : lignes d'état des quatre gros boutons,
// choix du seul message « À faire » (dans l'ordre de la décision 306), détection de la première visite. Aucun accès au stockage ici.
export const JOURS = Object.freeze(['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']);
export const NOMS_NIVEAUX = Object.freeze({ 1: 'Facile', 2: 'Moyen', 3: 'Difficile' });

export const TEXTES_ACCUEIL = Object.freeze({
  titre: 'Espace parents', quitter: 'Quitter', autres: 'Autres réglages', retour: 'Retour',
  lancer: 'Lancer une séance', resultats: 'Voir les résultats', exercices: 'Choisir les exercices', sauvegarder: 'Sauvegarder',
  etat_exercices: 'Niveau, durée, leçons vues en classe',
  aucune_seance: 'Pas encore de séance',
  a_faire_titre: 'À faire',
  date: 'La date de l’iPad semble fausse.', date_bouton: 'Voir quoi faire',
  sauvegarde_bouton: 'Sauvegarder',
  lecons_bouton: 'Voir les leçons', themes_bouton: 'Choisir les thèmes', indices_bouton: 'Régler les indices', exercices_bouton: 'Choisir les exercices',
});

// Jour de la semaine d'une date locale « AAAA-MM-JJ ».
export const jourDeLaSemaine = (iso) => { const [a, m, j] = String(iso).split('-').map(Number); return JOURS[new Date(a, m - 1, j, 12).getDay()]; };

// Ligne d'état de « Lancer une séance » : « 50 minutes, niveau 2 » (un niveau par matière : « niveaux choisis par matière »).
export function ligneLancer({ selection, reglages }) {
  const niveau = selection && selection.niveau_mode === 'par_matiere' ? 'niveaux choisis par matière' : `niveau ${selection ? selection.niveau : 1}`;
  return `${reglages.duree_seance_min} minutes, ${niveau}`;
}
// Ligne d'état de « Voir les résultats » : la dernière séance (jour de la semaine, justes sur total).
export function ligneResultats(derniere) {
  if (!derniere) return TEXTES_ACCUEIL.aucune_seance;
  return `${derniere.jour} : ${derniere.justes} juste${derniere.justes > 1 ? 's' : ''} sur ${derniere.total}`;
}
// Ligne d'état de « Sauvegarder » : « Il y a 8 jours », « Hier », « Aujourd’hui », « Jamais ».
export function ligneSauvegarde({ jours, jamais }) {
  if (jamais || jours === null || jours === undefined) return 'Jamais';
  return jours <= 0 ? 'Aujourd’hui' : jours === 1 ? 'Hier' : `Il y a ${jours} jours`;
}

// Le seul message « À faire », le plus urgent (décision 306) : date de l'iPad fausse ; sauvegarde à faire (7 jours ou plus, ou jamais) ; leçon ouverte par sa date ;
// thèmes cochés inutilisables ; beaucoup d'indices ; exercices bientôt épuisés. Renvoie { cle, texte, bouton, vers } ou null. `vers` = écran où mène le bouton.
export function choisirAFaire({ recul = null, sauvegarde = null, ouvertes = [], sansEffet = false, beaucoupIndices = false, textes = {} }) {
  if (recul) return { cle: 'date', texte: textes.date, bouton: TEXTES_ACCUEIL.date_bouton, vers: 'date' };
  if (sauvegarde && (sauvegarde.afficher)) return { cle: 'sauvegarde', texte: textes.sauvegarde, bouton: TEXTES_ACCUEIL.sauvegarde_bouton, vers: 'sauvegarde' };
  if (ouvertes.length) return { cle: 'lecons', texte: textes.lecons, bouton: TEXTES_ACCUEIL.lecons_bouton, vers: 'lecons' };
  if (sansEffet) return { cle: 'themes', texte: textes.themes, bouton: TEXTES_ACCUEIL.themes_bouton, vers: 'themes' };
  if (beaucoupIndices) return { cle: 'indices', texte: textes.indices, bouton: TEXTES_ACCUEIL.indices_bouton, vers: 'indices' };
  if (textes.bas) return { cle: 'bientot_epuises', texte: textes.bas, bouton: TEXTES_ACCUEIL.exercices_bouton, vers: 'exercices' };
  return null;
}

// Première visite (décision 309) : aucun réglage enregistré (ni choix de la série, ni durée, ni leçons vues en classe).
export const estPremiereVisite = ({ selection, reglages, notions }) => selection == null && reglages == null && notions == null;
