// temps.mjs : temps actif d'une séance. Le chronomètre se met en pause après `inactivite_s` secondes sans interaction.
// `interactions` : instants (ms) de chaque action de l'enfant (début d'exercice, réponse, aide, tap). Aucune horloge lue ici.
export function tempsActifMs(interactions, config, maintenantMs = null) {
  const pts = maintenantMs === null ? interactions : [...interactions, maintenantMs];
  const max = config.inactivite_s * 1000;
  let t = 0;
  for (let i = 1; i < pts.length; i++) t += Math.min(Math.max(pts[i] - pts[i - 1], 0), max);
  return t;
}
export function etatTemps(interactions, config, maintenantMs = null) {
  const ms = tempsActifMs(interactions, config, maintenantMs);
  const min = ms / 60000;
  return { actif_ms: ms, actif_min: min, cloture: min >= config.cloture_min, defis_possibles: min < config.limite_defi_min };
}
