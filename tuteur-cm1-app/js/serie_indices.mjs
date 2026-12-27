// serie_indices.mjs : les trois indices de la série (serie-2e, décisions PM 235 à 253). Fonctions PURES : ni DOM, ni horloge, ni base.
//  - 3 indices par exercice concerné (fichier indices.json), ouverts UN PAR UN par l'enfant AVANT de répondre ; un seul essai, jamais de réponse donnée.
//  - « Chercher d'abord » : le premier indice est disponible après `premier` ms de temps ACTIF sur l'exercice, le suivant `suivant` ms après l'ouverture du précédent.
//  - Réglage du parent « Indices disponibles après » : tout de suite (0 et 0), 1 minute (défaut), 2 minutes, jamais (aucun indice, écran identique à serie-2d).
//  - Le nombre d'indices ouverts (0 à 3) est enregistré par exercice ; le texte des indices n'est JAMAIS copié dans la séance.
export const NB_INDICES = 3;
export const DELAIS_INDICES = Object.freeze(['tout', 60, 120, 'jamais']);
export const DELAI_INDICES_DEFAUT = 60;
export const PAUSE_SUIVANT_MS = 30000;
export const normaliserDelaiIndices = (v) => (DELAIS_INDICES.includes(v) ? v : DELAI_INDICES_DEFAUT);
// { premier, suivant } en ms, ou null (« jamais »).
export function delaisIndices(delai) {
  const d = normaliserDelaiIndices(delai);
  if (d === 'jamais') return null; if (d === 'tout') return { premier: 0, suivant: 0 };
  return { premier: d * 1000, suivant: PAUSE_SUIVANT_MS };
}
// Etat à un instant : actif_ms = temps actif écoulé sur l'exercice ; ouverts_a = temps actif auquel chaque indice déjà ouvert l'a été.
// -> { ouverts, termine (les 3 sont ouverts : le bouton disparaît), disponible, reste_ms (jamais montré à l'enfant) }
export function etatIndices({ delai, actif_ms, ouverts_a = [] }) {
  const d = delaisIndices(delai); const ouverts = Math.min(NB_INDICES, ouverts_a.length);
  if (!d) return { ouverts, termine: true, disponible: false, reste_ms: 0, jamais: true };
  if (ouverts >= NB_INDICES) return { ouverts, termine: true, disponible: false, reste_ms: 0 };
  const besoin = ouverts === 0 ? d.premier : ouverts_a[ouverts - 1] + d.suivant; const reste = Math.max(0, besoin - actif_ms);
  return { ouverts, termine: false, disponible: reste === 0, reste_ms: reste };
}
// Temps actif : on ne compte que ce qui s'écoule page visible, par pas plafonné (une veille ou un onglet gelé ne compte pas).
export const PAS_MAX_MS = 2000;
export const avancerActif = (actif_ms, dernier_ms, maintenant_ms, masque) => (masque ? actif_ms : actif_ms + Math.min(PAS_MAX_MS, Math.max(0, maintenant_ms - dernier_ms)));

// ---- Compte rendu et usage (zone parent seulement) ----
export const texteUsageIndices = (ouverts, avec) => `Indices ouverts sur ${ouverts} exercice${ouverts > 1 ? 's' : ''} sur ${avec} qui en ont.`;
export const texteIndices = (n) => (n > 0 ? `avec ${n} indice${n > 1 ? 's' : ''}` : '');
// Pour une séance : { ouverts: exercices où au moins un indice a été ouvert, avec: exercices qui en avaient (proposés) }. Anciennes séances : rien.
export function usageIndices(seance) {
  let avec = 0; let ouverts = 0;
  for (const r of (seance && seance.emplacements) || []) { if (Number.isInteger(r.indices)) { avec++; if (r.indices > 0) ouverts++; } }
  return { ouverts, avec };
}
export const SEUIL_AVEC = 4;
// Plus de la moitié des exercices à indices, aux DEUX dernières séances (de la série, jouées), avec au moins 4 exercices à indices chacune.
export function beaucoupDIndices(seances) {
  const jouees = seances.filter((s) => s && s.mode !== 'essai' && s.emplacements).sort((a, b) => a.debut_ms - b.debut_ms).slice(-2);
  if (jouees.length < 2) return false;
  return jouees.every((s) => { const u = usageIndices(s); return u.avec >= SEUIL_AVEC && u.ouverts * 2 > u.avec; });
}
