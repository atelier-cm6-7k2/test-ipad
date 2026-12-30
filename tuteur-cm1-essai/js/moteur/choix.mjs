// choix.mjs : choix du prochain exercice d'entraînement (hors défis) : thème, point fragile, bonus.
// Fonction pure : le hasard vient de `rng`. Renvoie { item_id, ... } ou { aucun: raison }.
import { melanger } from './rng.mjs';
import { servis } from './contenu.mjs';
import { niveauDe } from './etat.mjs';

// Étape de remédiation en attente (exemple travaillé puis jumeau), prioritaire sur tout autre choix.
function remediation(ctx, n) {
  const r = n.diff.remediation; if (!r) return null;
  if (r.etape === 'exemple') return { exemple: { source_id: r.source_id, exemple_travaille: ctx.contenu.parId.get(r.source_id).exemple_travaille } };
  const ex = ctx.contenu.parId.get(r.jumeau_id);
  return { item_id: ex.id, difficulte: ex.difficulte, jumeau: true, usage: 'entrainement' };
}

// opts : { competence_id, rng, code (point fragile), theme (priorité parent) }
export function choisirExercice(ctx, etat, { competence_id, rng, code = null, theme = null }) {
  const c = ctx.config; const n = niveauDe(etat, competence_id);
  const rem = remediation(ctx, n);
  if (rem) return { competence_id, ...rem };
  const decouverte = n.decouverte_faits < c.nb_decouverte;
  let pool = servis(ctx.contenu, competence_id, c).filter((e) => e.usages.includes(decouverte ? 'decouverte' : 'entrainement'));
  if (code) pool = pool.filter((e) => e.code_ref === code || (e.expose || []).includes(code));
  if (pool.length === 0) return { aucun: code ? 'aucun_exercice_pour_ce_code' : 'aucun_exercice' };
  // Pas d'exercice récemment servi ; si tout est récent, on ne garde que les 5 derniers.
  const recents = new Set(n.exos_recents);
  let frais = pool.filter((e) => !recents.has(e.id));
  if (frais.length === 0) { const derniers = new Set(n.exos_recents.slice(-5)); frais = pool.filter((e) => !derniers.has(e.id)); }
  if (frais.length === 0) return { aucun: 'contenu_epuise' };
  // Difficulté visée : découverte = les 5 premiers par difficulté croissante (d2 puis d3, H10) ; sinon la cible de la fenêtre.
  const visee = decouverte ? (n.decouverte_faits < Math.floor(c.nb_decouverte / 2) ? 2 : 3) : n.diff.cible;
  // Q64 : découverte en d3 épuisée (ou récente) : un exercice d'entraînement en d3 ; jamais un exercice de découverte en d2 à la place.
  let repli = false;
  if (decouverte && visee === 3 && !frais.some((e) => e.difficulte === 3)) {
    const r3 = servis(ctx.contenu, competence_id, c).filter((e) => e.usages.includes('entrainement') && e.difficulte === 3 && !e.usages.includes('decouverte') && !recents.has(e.id) && e.type !== 'vrai_faux' && (!code || e.code_ref === code || (e.expose || []).includes(code)));
    if (r3.length) { frais = r3; repli = true; }
  }
  const ecart = (e) => Math.abs(e.difficulte - visee) * 10 + (e.difficulte > visee ? 1 : 0);   // à égalité, la plus facile
  const meilleur = Math.min(...frais.map(ecart));
  let cand = frais.filter((e) => ecart(e) === meilleur);
  if (theme) { const lies = cand.filter((e) => (e.themes || []).includes(theme)); if (lies.length) cand = lies; }
  const derniere = n.exos_recents.length ? ctx.contenu.parId.get(n.exos_recents[n.exos_recents.length - 1]) : null;
  if (derniere) { const autre = cand.filter((e) => e.famille_id !== derniere.famille_id); if (autre.length) cand = autre; }
  const e = melanger(cand, rng)[0];
  return { competence_id, item_id: e.id, difficulte: e.difficulte, jumeau: false, usage: decouverte ? 'decouverte' : 'entrainement', visee, ...(repli ? { repli_entrainement: true } : {}) };
}
