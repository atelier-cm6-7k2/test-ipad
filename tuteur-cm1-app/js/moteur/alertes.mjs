// alertes.mjs : ce que l'écran parent doit signaler (calculé depuis l'état, jamais stocké).
import { niveauExpose } from './prerequis.mjs';
import { prerequisServable, servis } from './contenu.mjs';

const RANG_RA = ['reussi_avec_aide', 'autonome', 'consolide'];

export function alertesParent(ctx, etat) {
  const a = [];
  const c = ctx.config;
  for (const s of Object.values(etat.prerequis)) {
    if (s.etat === 'rate' && s.echecs >= 2) a.push({ type: 'prerequis_rate', code: s.code, des: s.des, echecs: s.echecs });
  }
  for (const n of Object.values(etat.niveaux)) {
    const attendus = ctx.ref.prerequisDe(n.competence_id).filter((code) => etat.prerequis[code].etat !== 'valide');
    if (n.ouvert && attendus.length && (n.rang === 1 || n.ouvert_par_parent)) a.push({ type: 'prerequis_non_valides', competence_id: n.competence_id, codes: attendus });   // P05, P06
    // Q67 : niveau bloqué par un prérequis SANS contenu validé : c'est le contenu qui manque, pas l'enfant.
    const sansContenu = ctx.ref.prerequisDe(n.competence_id).filter((code) => !(ctx.contenu.prerequis[code] && prerequisServable(ctx.contenu.prerequis[code], c)));
    const prec = ctx.ref.precedent(n.competence_id);
    const enAttente = n.ouvert || n.rang === 1 || (prec !== null && RANG_RA.includes(etat.niveaux[prec].statut));
    if (sansContenu.length && enAttente && (!n.ouvert || n.statut === 'a_decouvrir')) {
      a.push({ type: 'prerequis_contenu_manquant', competence_id: n.competence_id, codes: sansContenu, ouvert: n.ouvert,
        message_parent: `Le niveau ${n.competence_id} ne peut pas s'ouvrir tout seul : il manque le contenu des questions de départ (${sansContenu.join(', ')}). Votre enfant n'y est pour rien : c'est le contenu qui n'est pas encore livré.` });
    }
    if (n.a_revoir) a.push({ type: 'a_revoir', competence_id: n.competence_id });
    const d = n.defi;
    if (d && d.etat === 'PRET' && d.refus >= c.seuil_refus) a.push({ type: 'refus_repetes', competence_id: n.competence_id, type_defi: d.type, refus: d.refus });   // D07
    if (d && d.bloque_contenu) a.push({ type: 'contenu_insuffisant', competence_id: n.competence_id, type_defi: d.type, raison: d.raison_blocage });             // D01b
  }
  return a;
}

// Indicateur parent « niveaux restants avec contenu » : niveaux dont au moins un exercice est servable et qui ne sont pas encore
// Consolidé. Permet de voir venir l'épuisement du contenu. Calculé depuis l'état, jamais stocké.
export function niveauxRestants(ctx, etat) {
  const restants = []; const sansContenu = [];
  for (const id of ctx.ref.ids) {
    const n = etat.niveaux[id];
    if (servis(ctx.contenu, id, ctx.config).length === 0) { if (n.statut !== 'consolide') sansContenu.push(id); continue; }
    if (n.statut !== 'consolide') restants.push(id);
  }
  const parMatiere = {}; for (const id of restants) { const m = id.slice(0, 3); parMatiere[m] = (parMatiere[m] || 0) + 1; }
  return { nombre: restants.length, niveaux: restants, par_matiere: parMatiere, sans_contenu: sansContenu, nombre_sans_contenu: sansContenu.length };
}
