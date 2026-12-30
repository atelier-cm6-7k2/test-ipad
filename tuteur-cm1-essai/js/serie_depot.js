// serie_depot.js : stockage des séances de la série, dans `meta` (aucun nouveau store, aucun changement du format de sauvegarde).
//  - `serie_seance:<id>` : une séance (déroulement, résultats par exercice) ; `serie_index` : liste { id, date } pour retrouver les séances d'un jour ; `serie_reglages` : réglages du parent.
// Fonctions de forme pure (construction des enregistrements) + deux fonctions qui lisent et écrivent via le dépôt.
import { tempsActifMs } from './moteur/temps.mjs';

export const CLE_INDEX = 'serie_index';
export const cleSeance = (id) => `serie_seance:${id}`;

export function nouvelleSeance({ id, date, debut_ms, ensemble, version_contenu_series }) {
  return { id, date, ensemble, version_contenu_series, debut_ms, interactions: [debut_ms], emplacements: [], fin: null, fin_ms: null, temps_actif_ms: 0, version: 1 };
}
export const noterInteraction = (s, ms) => ({ ...s, interactions: [...s.interactions, ms] });
// resultat : { emplacement, type, id, juste (bool|null), passe (bool), reponse, etiquette, niveau, debut_ms, fin_ms }
export const ajouterResultat = (s, resultat) => ({ ...s, emplacements: [...s.emplacements, resultat] });
export function terminerSeance(s, ms, temps, raison = 'termine') {
  const interactions = [...s.interactions, ms];
  return { ...s, interactions, fin: raison, fin_ms: ms, temps_actif_ms: tempsActifMs(interactions, { inactivite_s: temps.inactivite_s }) };
}

// sansEssai : écarte les séances du parcours d'essai fixe (décision PM 80 : l'essai ne compte pas dans le budget du jour).
export async function lireSeancesSerieDuJour(depot, date, { sansEssai = false } = {}) {
  const index = (await depot.lireMeta(CLE_INDEX)) || [];
  const sortie = [];
  for (const e of index) if (e.date === date) { const s = await depot.lireMeta(cleSeance(e.id)); if (s && !(sansEssai && s.mode === 'essai')) sortie.push(s); }
  return sortie;
}
export async function enregistrerSeanceSerie(depot, s) {
  await depot.ecrireMeta(cleSeance(s.id), s);
  const index = (await depot.lireMeta(CLE_INDEX)) || [];
  if (!index.some((e) => e.id === s.id)) await depot.ecrireMeta(CLE_INDEX, [...index, { id: s.id, date: s.date }]);
}
