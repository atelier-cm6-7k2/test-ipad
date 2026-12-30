// contenu.mjs : index du contenu, règle « qui est servi », composition des séries et des visites. Fonctions pures.
//
// Règle de service (décision PM) : seuls les exercices au statut « validé par l'expert » sont servis.
// Les exercices des lots synthétiques (origine « test ») ne sont JAMAIS servis, sauf si config.servir_lots_test vaut true
// (désactivé par défaut). L'origine « test » est posée par le chargeur selon le dossier d'où vient le lot, pas par le schéma.
import { melanger } from './rng.mjs';

// lots : [{ lot, origine: 'reel' | 'test' }] ; prerequis : [{ lot, origine }]
export function indexerContenu({ lots = [], prerequis = [] } = {}) {
  const exercices = {};
  const parId = new Map();
  for (const { lot, origine } of lots) {
    const niveau = lot.en_tete.niveau;
    for (const ex of lot.exercices) {
      const e = { ...ex, origine };
      (exercices[niveau] ||= []).push(e);
      parId.set(e.id, e);
    }
  }
  const pre = {};
  for (const { lot, origine } of prerequis) for (const p of lot.prerequis) pre[p.code] = { ...p, origine };
  return { exercices, parId, prerequis: pre };
}

export function servable(ex, config) {
  if (ex.origine === 'test') return config.servir_lots_test === true;
  return ex.statut_contenu === 'valide';
}
export const prerequisServable = servable;

export const servis = (contenu, niveau, config) => (contenu.exercices[niveau] || []).filter((e) => servable(e, config));
// « Validable » : servable, usage « validation », hors vrai/faux.
export const validables = (contenu, niveau, config) => servis(contenu, niveau, config).filter((e) => e.usages.includes('validation') && e.type !== 'vrai_faux');

const estQcm = (e) => e.type === 'qcm';
function tirer(groupe, n, rng) {
  // Hors QCM d'abord (mélangés), puis QCM (mélangés) : le nombre de QCM est ainsi le plus petit possible.
  const sans = melanger(groupe.filter((e) => !estQcm(e)), rng);
  const avec = melanger(groupe.filter(estQcm), rng);
  return [...sans, ...avec].slice(0, n);
}

// Série A ou B : repartition_serie (3 x d2, 4 x d3, 3 x d4), au plus qcm_max_par_serie QCM, aucun exercice de `exclus`.
// Renvoie la liste d'identifiants (difficulté croissante) ou null si la composition est impossible.
export function composerSerie(contenu, niveau, config, exclus, rng) {
  const pool = validables(contenu, niveau, config).filter((e) => !exclus.has(e.id));
  const choisis = [];
  for (const [d, n] of [[2, config.repartition_serie.d2], [3, config.repartition_serie.d3], [4, config.repartition_serie.d4]]) {
    const groupe = pool.filter((e) => e.difficulte === d);
    if (groupe.length < n) return null;
    choisis.push(...tirer(groupe, n, rng));
  }
  if (choisis.filter(estQcm).length > config.qcm_max_par_serie) return null;
  return choisis.map((e) => e.id);
}

// Visite (R1, C1, C2, entretien), décision Q41 : taille_visite exercices validables, répartis d2, d3, d3,
// de familles différentes si possible, hors exercices vus récemment. Si une difficulté manque, on complète avec
// les autres difficultés validables (hypothèse H8) ; la visite n'est impossible que s'il reste moins de taille_visite exercices.
const REPARTITION_VISITE = [2, 3, 3];
export function composerVisite(contenu, niveau, config, exclus, rng) {
  const pool = validables(contenu, niveau, config).filter((e) => !exclus.has(e.id));
  if (pool.length < config.taille_visite) return null;
  const cibles = REPARTITION_VISITE.slice(0, config.taille_visite);
  // Plusieurs tirages, on garde celui qui a le plus de familles différentes (le premier à égalité : déterministe avec `rng`).
  let meilleur = null; let score = -1;
  for (let essai = 0; essai < 12 && score < cibles.length; essai++) {
    const choisis = []; const familles = new Set();
    const prendre = (cand) => {
      const libres = cand.filter((e) => !choisis.includes(e));
      const neuves = libres.filter((e) => !familles.has(e.famille_id));
      const e = melanger(neuves.length ? neuves : libres, rng)[0];
      if (!e) return false; choisis.push(e); familles.add(e.famille_id); return true;
    };
    for (const d of cibles) { if (!prendre(pool.filter((e) => e.difficulte === d))) prendre(pool); }
    while (choisis.length < config.taille_visite) if (!prendre(pool)) return null;
    if (familles.size > score) { score = familles.size; meilleur = choisis; }
  }
  return meilleur.map((e) => e.id);
}

// Contenu suffisant pour que le défi `type` du niveau soit prêt (D01, D01b) ?
export function contenuSuffisant(contenu, niveau, type, config, { exclusSeries, exclusVisites }) {
  const sans = () => 0.5;
  if (type === 'A' || type === 'B') {
    if (validables(contenu, niveau, config).length < config.validables_min) return { ok: false, raison: 'sous_le_minimum' };
    return composerSerie(contenu, niveau, config, exclusSeries, sans) ? { ok: true } : { ok: false, raison: 'serie_impossible' };
  }
  return composerVisite(contenu, niveau, config, exclusVisites, sans) ? { ok: true } : { ok: false, raison: 'pas_assez_non_vus' };
}
