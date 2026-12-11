// erreurs_retenues.mjs : une erreur est « retenue » à sa 2e occurrence (couche plaisir : erreur_revient, B05).
// À appeler UNE fois par question, avec le code de la 1re tentative fausse de la question.
// Ne comptent que les codes sûrs ou déclarés (compte_meme_erreur) et jamais une tentative rapide (décision Q27).
import { cloner, nouvelleSortie, niveauDe } from './etat.mjs';

export function noterErreur(ctx, etat, competence_id, classement, { contexte = null } = {}) {
  const e = cloner(etat); const out = nouvelleSortie();
  niveauDe(e, competence_id);
  if (contexte === 'entretien_libre') return { etat: e, ...out };           // Q78 b : l'entretien n'alimente pas les erreurs retenues
  if (classement.resultat !== 'faux' || classement.rapide || !classement.compte_meme_erreur || !classement.code) return { etat: e, ...out };
  const k = `${competence_id}|${classement.code}`;
  const s = (e.erreurs[k] ||= { n: 0, retenue: false });
  s.n += 1;
  if (!s.retenue && s.n >= ctx.config.erreur_retenue_seuil) { s.retenue = true; out.erreurs_retenues.push({ erreur_type: classement.code, competence_id }); }
  return { etat: e, ...out };
}
