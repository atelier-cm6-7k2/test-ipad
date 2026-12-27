// serie_reglages.js : configuration de la série (valeurs par défaut et bornes) et réglages du parent. Fonctions pures.
// Le fichier contenu/series/configuration_series.json ne porte que les valeurs par défaut et les bornes ; les réglages du parent
// (durée d'une séance, plafond du jour, séances par jour, pause) sont stockés dans meta, clé « serie_reglages », et passés en paramètre
// au budget du jour, au tirage et à la composition : aucune constante en dur ailleurs (décisions PM 60 et 61).
export const CLES_REGLAGES = ['duree_seance_min', 'plafond_jour_min', 'seances_par_jour', 'pause_min'];
export const FORMAT_CONFIGURATION = 'tuteur-cm1-configuration-series';

const entier = (x) => Number.isInteger(x);
const estObjet = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Valeur permise : entier dans [min, max], sur la grille min + k × pas.
export const valeurPermise = (v, b) => entier(v) && v >= b.min && v <= b.max && (v - b.min) % b.pas === 0;

// Contrôle de la configuration : renvoie la liste des erreurs (vide = valide).
export function validerConfiguration(c) {
  const e = [];
  if (!estObjet(c)) return ['configuration : objet attendu.'];
  if (!estObjet(c.en_tete) || c.en_tete.format !== FORMAT_CONFIGURATION || c.en_tete.schema_version !== 1) e.push(`en_tete : format « ${FORMAT_CONFIGURATION} », schema_version 1 attendus.`);
  for (const k of CLES_REGLAGES) {
    const b = c.bornes && c.bornes[k];
    if (!estObjet(b) || !entier(b.min) || !entier(b.max) || !entier(b.pas) || b.min > b.max || b.pas < 1 || b.min < 0) { e.push(`bornes.${k} : { min, max, pas } entiers attendus (min ≤ max, pas ≥ 1).`); continue; }
    if (!c.defaut || !valeurPermise(c.defaut[k], b)) e.push(`defaut.${k} : valeur permise par les bornes attendue.`);
  }
  if (c.stock_bas_seuil !== undefined && !(entier(c.stock_bas_seuil) && c.stock_bas_seuil >= 1)) e.push('stock_bas_seuil : entier ≥ 1 attendu (nombre d\'exercices neufs en dessous duquel le parent voit « stock bas »).');
  if (!c.temps || !entier(c.temps.inactivite_s) || c.temps.inactivite_s < 1) e.push('temps.inactivite_s : entier ≥ 1 attendu (secondes).');
  const co = c.composition;
  if (!estObjet(co) || !entier(co.domaines_max) || co.domaines_max < 1 || !estObjet(co.exercices_par_domaine) || !entier(co.exercices_par_domaine.min) || !entier(co.exercices_par_domaine.max) || co.exercices_par_domaine.min < 1 || co.exercices_par_domaine.min > co.exercices_par_domaine.max
    || co.top_chrono_nombre !== 12 || !entier(co.emplacements_top_chrono) || !entier(co.emplacements_mission_papier)) e.push('composition : domaines_max, exercices_par_domaine {min ≤ max}, top_chrono_nombre = 12, emplacements_top_chrono et emplacements_mission_papier attendus.');
  if (estObjet(co) && co.longue !== undefined) {       // décision PM 125 : séance longue (facultative ; absente = jamais de séance longue)
    const L = co.longue; const rep = estObjet(L) ? L.repartition : null;
    if (!estObjet(L) || !entier(L.duree_min_seuil) || L.duree_min_seuil < 1 || !entier(L.exercices_par_moitie) || L.exercices_par_moitie < 1 || !estObjet(rep) || !Object.values(rep).every((v) => entier(v) && v >= 0) || Object.values(rep).reduce((t, v) => t + v, 0) !== 2 * L.exercices_par_moitie || !entier(L.max_par_etiquette) || L.max_par_etiquette < 1) e.push('composition.longue : duree_min_seuil ≥ 1, exercices_par_moitie ≥ 1, repartition (entiers dont la somme vaut 2 × exercices_par_moitie), max_par_etiquette ≥ 1 attendus.');
    if (estObjet(L) && L.repartition_anglais !== undefined) { const ra = L.repartition_anglais; if (!estObjet(ra) || !Object.values(ra).every((v) => entier(v) && v >= 0) || Object.values(ra).reduce((t, v) => t + v, 0) !== 2 * L.exercices_par_moitie) e.push('composition.longue.repartition_anglais : entiers dont la somme vaut 2 × exercices_par_moitie attendus.'); }
  }
  return e;
}

// Réglages effectifs : chaque valeur saisie est reprise si elle est permise, sinon la valeur par défaut est utilisée (jamais d'exception à l'ouverture).
// `ecarts` liste ce qui a été remplacé, pour que l'écran des réglages puisse le dire au parent.
export function normaliserReglages(saisis, config) {
  const errs = validerConfiguration(config); if (errs.length) throw new Error(`configuration de la série invalide : ${errs[0]}`);
  const r = {}; const ecarts = [];
  for (const k of CLES_REGLAGES) {
    const v = estObjet(saisis) ? saisis[k] : undefined;
    if (v === undefined) r[k] = config.defaut[k];
    else if (valeurPermise(v, config.bornes[k])) r[k] = v;
    else { r[k] = config.defaut[k]; ecarts.push(k); }
  }
  return { reglages: r, ecarts };
}
