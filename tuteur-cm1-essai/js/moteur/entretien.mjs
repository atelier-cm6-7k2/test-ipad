// entretien.mjs : séance « entretien libre » (décision Q78 b). Fonctions pures ; le hasard est injecté.
//
// Quand la séance du jour n'a RIEN à servir (ni révision, ni thème, ni défi, ni point fragile), au lieu de l'écran E12
// on propose un court entretien : quelques exercices d2 et d3 tirés dans les niveaux déjà ouverts de la matière
// (Réussi avec aide, Autonome, Consolidé), en privilégiant ceux vus depuis le plus longtemps.
// L'entretien ne change AUCUN statut, n'entre dans AUCUNE fenêtre (apprentissage ou difficulté) et n'alimente pas les erreurs retenues.
import { melanger } from './rng.mjs';
import { servis } from './contenu.mjs';

export const STATUTS_ENTRETIEN = ['reussi_avec_aide', 'autonome', 'consolide'];

// Réglage parent (case, activée par défaut). Un état sans le champ est considéré actif.
export const entretienActif = (etat) => !(etat.entretien_libre && etat.entretien_libre.actif === false);
export function definirEntretienLibre(etat, actif) {
  const e = structuredClone(etat);
  e.entretien_libre = { dernier_jour: null, ...(e.entretien_libre || {}), actif: actif !== false };
  return { etat: e };
}

export const niveauxEntretien = (ctx, etat, matiere) => Object.values(etat.niveaux)
  .filter((n) => n.matiere === matiere && n.ouvert && STATUTS_ENTRETIEN.includes(n.statut)).map((n) => n.competence_id);

// Exercices candidats : servables, d2 ou d3, ni vrai/faux, usage entraînement ou découverte.
function candidats(ctx, ids) {
  const res = [];
  for (const id of ids) for (const e of servis(ctx.contenu, id, ctx.config)) {
    if ((e.difficulte === 2 || e.difficulte === 3) && e.type !== 'vrai_faux' && (e.usages.includes('entrainement') || e.usages.includes('decouverte'))) res.push({ ...e, competence_id: id });
  }
  return res;
}

// Peut-on proposer l'entretien aujourd'hui ? Renvoie { possible } ou { possible: false, raison }.
// raisons : 'desactive' | 'deja_fait' | 'aucun_niveau' | 'pas_assez_exercices'.
export function entretienDisponible(ctx, etat, matiere, date) {
  if (!entretienActif(etat)) return { possible: false, raison: 'desactive' };
  if (etat.entretien_libre && etat.entretien_libre.dernier_jour === date) return { possible: false, raison: 'deja_fait' };
  const ids = niveauxEntretien(ctx, etat, matiere);
  if (!ids.length) return { possible: false, raison: 'aucun_niveau' };
  if (candidats(ctx, ids).length < ctx.config.entretien_libre_min) return { possible: false, raison: 'pas_assez_exercices' };
  return { possible: true };
}

// Règle de tirage :
//  1. candidats = exercices servables d2 ou d3 (hors vrai/faux) des niveaux éligibles ;
//  2. tri par date de dernière vue croissante (jamais vu = le plus ancien), égalités départagées par le hasard ;
//  3. d2 d'abord (entretien_libre_d2), puis d3 (le reste de entretien_libre_taille) ; une famille d'exercices n'apparaît
//     qu'une fois (sauf si le contenu ne suffit pas, 2e passage sans cette contrainte) ; si une difficulté manque, l'autre complète ;
//  4. ordre de présentation : difficulté croissante.
export function tirerEntretien(ctx, etat, matiere, rng) {
  const c = ctx.config; const vus = etat.vus || {};
  const tous = candidats(ctx, niveauxEntretien(ctx, etat, matiere));
  const tries = melanger(tous, rng).sort((a, b) => (vus[a.id] || '') < (vus[b.id] || '') ? -1 : (vus[a.id] || '') > (vus[b.id] || '') ? 1 : 0);
  const choisis = []; const familles = new Set();
  const prendre = (diff, n, famillesDistinctes) => {
    let k = 0;
    for (const e of tries) {
      if (k >= n) break;
      if (e.difficulte !== diff || choisis.includes(e)) continue;
      if (famillesDistinctes && familles.has(e.famille_id)) continue;
      choisis.push(e); familles.add(e.famille_id); k += 1;
    }
    return k;
  };
  const visees = [[2, c.entretien_libre_d2], [3, c.entretien_libre_taille - c.entretien_libre_d2]];
  for (const [d, n] of visees) prendre(d, n, true);
  for (const [d, n] of visees) { const deja = choisis.filter((e) => e.difficulte === d).length; if (deja < n) prendre(d, n - deja, false); }
  // complément avec l'autre difficulté si l'une manque
  while (choisis.length < c.entretien_libre_taille) { const e = tries.find((x) => !choisis.includes(x) && !familles.has(x.famille_id)) || tries.find((x) => !choisis.includes(x)); if (!e) break; choisis.push(e); familles.add(e.famille_id); }
  if (choisis.length < c.entretien_libre_min) return { aucun: 'pas_assez_exercices' };
  choisis.sort((a, b) => a.difficulte - b.difficulte);
  return { items: choisis.map((e) => ({ competence_id: e.competence_id, item_id: e.id, difficulte: e.difficulte })) };
}
