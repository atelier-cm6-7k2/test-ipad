// budget_jour.js : budget du jour de la série (décisions PM 53, 56, 61). Fonctions pures : aucune lecture de l'horloge, du DOM ni de la base.
// Le budget ne bloque QUE les séances de la série. Les séances du tuteur y sont comptées (une séance du tuteur est une des séances du jour,
// ses minutes actives comptent dans le plafond du jour) mais ses propres règles ne changent pas.
// Le temps actif est celui du moteur (js/moteur/temps.mjs) : les écarts entre deux interactions sont plafonnés à `inactivite_s` secondes.
import { tempsActifMs } from './moteur/temps.mjs';

export const RAISONS = ['seance_en_cours', 'seances_faites', 'plafond_minutes', 'pause'];
const MIN = 60000;

// Séance normalisée : { debut_ms, fin_ms (null si en cours), actif_ms, vide }.
// Une séance du tuteur ou de la série enregistre `debut_ms`, `interactions` (instants en ms), `fin_ms` ; la séance du tuteur ajoute `fin_detail.vide`.
// Décision PM 120 : une séance du TUTEUR quittée sans être finie ne bloque pas la série : elle compte comme une séance du jour, avec ses minutes actives ;
// sa fin est sa dernière interaction (pour la pause). `tuteur: true` : jamais « en cours ».
export function normaliserSeance(s, { inactivite_s }, maintenantMs, { tuteur = false } = {}) {
  if (!s || typeof s.debut_ms !== 'number') return null;
  const enCours = !tuteur && !s.fin_ms && !s.fin;
  const inter = Array.isArray(s.interactions) && s.interactions.length ? s.interactions : [s.debut_ms];
  const actif_ms = typeof s.temps_actif_ms === 'number' && !enCours ? s.temps_actif_ms : tempsActifMs(inter, { inactivite_s }, enCours ? maintenantMs : null);   // sans « maintenant » : l'écart après la dernière interaction n'est pas compté
  const vide = !!(s.fin_detail && s.fin_detail.vide) || s.vide === true;
  return { debut_ms: s.debut_ms, fin_ms: enCours ? null : (typeof s.fin_ms === 'number' ? s.fin_ms : inter[inter.length - 1]), actif_ms, vide };
}

// Renvoie { autorise, raison, seancesFaites, minutesActives, resteMinutes, reprise_ms, enCours }.
//  - seancesTuteur, seancesSerie : séances du JOUR (déjà filtrées par date locale par l'appelant) ;
//  - reglages : { plafond_jour_min, seances_par_jour, pause_min } (objet des réglages du parent, jamais des constantes) ;
//  - temps : { inactivite_s } (configuration).
// Ordre des refus : séance en cours, nombre de séances, plafond de minutes, pause.
export function budgetDuJour({ seancesTuteur = [], seancesSerie = [], reglages, temps, maintenantMs }) {
  const toutes = [...seancesTuteur.map((s) => normaliserSeance(s, temps, maintenantMs, { tuteur: true })), ...seancesSerie.map((s) => normaliserSeance(s, temps, maintenantMs))].filter((s) => s && !s.vide);
  const enCours = toutes.some((s) => s.fin_ms === null);
  const seancesFaites = toutes.length;
  const actifMs = toutes.reduce((t, s) => t + s.actif_ms, 0);
  const minutesActives = actifMs / MIN;
  const resteMinutes = Math.max(0, reglages.plafond_jour_min - minutesActives);
  const dernierFin = toutes.reduce((m, s) => (s.fin_ms !== null && s.fin_ms > m ? s.fin_ms : m), -Infinity);
  const reprise_ms = reglages.pause_min > 0 && dernierFin !== -Infinity ? dernierFin + reglages.pause_min * MIN : null;
  const r = { seancesFaites, minutesActives, resteMinutes, reprise_ms, enCours };
  if (enCours) return { ...r, autorise: false, raison: 'seance_en_cours' };
  if (seancesFaites >= reglages.seances_par_jour) return { ...r, autorise: false, raison: 'seances_faites' };
  if (minutesActives >= reglages.plafond_jour_min) return { ...r, autorise: false, raison: 'plafond_minutes' };
  if (reprise_ms !== null && maintenantMs < reprise_ms) return { ...r, autorise: false, raison: 'pause' };
  return { ...r, autorise: true, raison: null };
}

// Séance de la série en cours : minutes actives restantes avant le plafond du jour (la séance s'arrête dès que le plafond est atteint).
export function minutesRestantesPourSeance({ seancesTuteur = [], seancesSerie = [], reglages, temps, maintenantMs }) {
  const toutes = [...seancesTuteur.map((s) => normaliserSeance(s, temps, maintenantMs, { tuteur: true })), ...seancesSerie.map((s) => normaliserSeance(s, temps, maintenantMs))].filter((s) => s && !s.vide);
  const fait = toutes.reduce((t, s) => t + s.actif_ms, 0) / MIN;
  return Math.max(0, reglages.plafond_jour_min - fait);
}
