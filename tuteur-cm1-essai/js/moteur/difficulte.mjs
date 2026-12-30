// difficulte.mjs : fenêtre de difficulté (hors défis). Règle PM : cible 75 à 85 % de réussite sur les 10 derniers exercices ;
// action seulement à 10/10 (monter d'un cran) ou à 6/10 et moins (descendre d'un cran, avec exemple travaillé puis exercice jumeau) ;
// la fenêtre est remise à zéro après chaque action.
// Compte dans la fenêtre : usage « entraînement » (après les 5 exercices de découverte), hors jumeau, hors vrai/faux (H9).
// Ne comptent pas : révisions, défis, visites, prérequis.
import { cloner, nouvelleSortie, niveauDe, CONTEXTES_APPRENTISSAGE } from './etat.mjs';

const fin = (e, out) => ({ etat: e, ...out });

// a : { competence_id, item_id, type, jumeau, contexte, sans_aide, usage } ; `usage` vient de enregistrerExercice.
export function noterDifficulte(ctx, etat, a) {
  const c = ctx.config;
  const e = cloner(etat); const out = nouvelleSortie(); out.action_difficulte = null;
  const n = niveauDe(e, a.competence_id); const d = n.diff;
  // Fin de la remédiation : le jumeau demandé est répondu.
  if (a.jumeau && d.remediation && d.remediation.etape === 'jumeau' && d.remediation.jumeau_id === a.item_id) d.remediation = null;
  const compte = CONTEXTES_APPRENTISSAGE.includes(a.contexte) && a.usage === 'entrainement' && !a.jumeau && a.type !== 'vrai_faux';
  if (!compte) return fin(e, out);
  d.fenetre.push({ item_id: a.item_id, ok: a.sans_aide === true });
  d.fenetre = d.fenetre.slice(-c.fenetre_difficulte);
  if (d.fenetre.length < c.fenetre_difficulte) return fin(e, out);
  const reussis = d.fenetre.filter((x) => x.ok).length;
  if (reussis >= c.action_difficulte_haut && d.cible < c.difficulte_max) {
    out.action_difficulte = { action: 'monter', competence_id: a.competence_id, de: d.cible, vers: d.cible + 1, reussis };
    d.cible += 1; d.fenetre = [];
  } else if (reussis <= c.action_difficulte_bas) {
    const vers = Math.max(c.difficulte_min, d.cible - 1);
    const rate = [...d.fenetre].reverse().find((x) => !x.ok);                    // dernier exercice raté de la fenêtre
    const src = rate && ctx.contenu.parId.get(rate.item_id);
    const possible = src && src.exemple_travaille && src.jumeau_id;
    out.action_difficulte = { action: 'baisser', competence_id: a.competence_id, de: d.cible, vers, reussis, source_id: possible ? src.id : null, sans_exemple: !possible };
    d.cible = vers; d.fenetre = [];
    d.remediation = possible ? { etape: 'exemple', source_id: src.id, jumeau_id: src.jumeau_id } : null;
  }
  return fin(e, out);
}

// L'enfant a vu l'exemple travaillé : le jumeau est le prochain exercice.
export function exempleVu(ctx, etat, competence_id) {
  const e = cloner(etat); const n = niveauDe(e, competence_id);
  if (n.diff.remediation && n.diff.remediation.etape === 'exemple') n.diff.remediation.etape = 'jumeau';
  return fin(e, nouvelleSortie());
}
