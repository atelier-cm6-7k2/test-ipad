// serie_notions_acces.js : lecture de « Vu en classe » dans meta (clé serie_notions, donc dans la sauvegarde) et filtre du jour. Une ancienne sauvegarde sans cette clé s'importe normalement.
import { CLE_NOTIONS, normaliserNotions, creerFiltre, versSaisie } from './serie_notions.mjs';
export { CLE_NOTIONS };
export async function lireEtatsNotions(depot, contenu) { return normaliserNotions(await depot.lireMeta(CLE_NOTIONS), contenu.notions || []); }
export async function ecrireEtatsNotions(depot, etats) { await depot.ecrireMeta(CLE_NOTIONS, versSaisie(etats)); }
export async function filtreDuJour(depot, contenu, aujourdhui) {
  const etats = await lireEtatsNotions(depot, contenu);
  return { etats, filtre: creerFiltre({ notions: contenu.notions || [], ensembles: contenu.ensembles, etats, aujourdhui }) };
}
