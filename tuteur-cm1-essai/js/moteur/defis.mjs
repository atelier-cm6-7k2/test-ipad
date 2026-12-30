// defis.mjs : cycle de vie d'un défi (D01 à D13) : prêt, proposé, en cours, interrompu, terminé.
// Un niveau a au plus un défi courant (n.defi) : la chaîne R1, A, B, C1, C2, ENTRETIEN impose les dépendances.
import { exiger } from './erreurs.mjs';
import { ecart } from './dates.mjs';
import { cloner, nouvelleSortie, message, niveauDe } from './etat.mjs';
import { composerSerie, composerVisite, contenuSuffisant } from './contenu.mjs';
import { appliquerResultatDefi } from './statuts.mjs';

const fin = (e, out) => ({ etat: e, ...out });
const longue = (type) => type === 'A' || type === 'B';
// Message d'invitation selon le type de défi (D02).
export const MESSAGE_INVITATION = { A: 'gardien_invitation', B: 'gardien_serie_b', R1: 'bloc_revisions', C1: 'visite_invitation', C2: 'visite_invitation', ENTRETIEN: 'visite_invitation' };
const exclusSeries = (n) => new Set(n.series_recentes.flat());
const exclusVisites = (n) => new Set(n.vus_recents);

// D01, D01b : un défi en attente dont la date est atteinte devient prêt, si le contenu validé suffit ; sinon il reste bloqué.
function verifierPret(ctx, n, date, out) {
  const d = n.defi;
  if (d.etat !== 'ATTENTE' || ecart(d.prete, date) < 0) return;
  const s = contenuSuffisant(ctx.contenu, n.competence_id, d.type, ctx.config, { exclusSeries: exclusSeries(n), exclusVisites: exclusVisites(n) });
  if (s.ok) { d.etat = 'PRET'; d.bloque_contenu = false; d.raison_blocage = null; }
  else { d.bloque_contenu = true; d.raison_blocage = s.raison; out.bloques.push({ competence_id: n.competence_id, type_defi: d.type, raison: s.raison }); }
}

// Début de séance : D01, D10, D11 (et remise en état d'un défi resté « proposé »).
export function debutSeance(ctx, etat, { date }) {
  const e = cloner(etat); const out = nouvelleSortie(); const c = ctx.config;
  for (const n of Object.values(e.niveaux)) {
    const d = n.defi;
    if (!d) continue;
    if (d.etat === 'PROPOSE') d.etat = 'PRET';
    if (d.etat === 'INTERROMPU') {
      if (ecart(date, d.limite_reprise) >= 0) {                                   // D10 : reprise à l'exercice k+1, mêmes exercices
        d.etat = 'EN_COURS';
        out.reprises.push({ competence_id: n.competence_id, type_defi: d.type, k: d.reponses.length });
        message(out, MESSAGE_INVITATION[d.type], n.competence_id);
      } else {                                                                     // D11 : série annulée, nouvelle série, ni échec ni refus
        if (longue(d.type)) n.series_recentes = [...n.series_recentes, d.exercices].slice(-c.series_exclues);
        else n.vus_recents = [...n.vus_recents, ...d.exercices].slice(-c.memoire_visites);
        out.annules.push({ competence_id: n.competence_id, type_defi: d.type });
        Object.assign(d, { etat: 'ATTENTE', prete: date, debut: null, limite_reprise: null, exercices: null, reponses: [] });
      }
    }
    verifierPret(ctx, n, date, out);
  }
  return fin(e, out);
}

// D02, D03, D04 : défis à proposer pendant la séance. tempsActifMin = temps actif écoulé de la séance.
export function defisProposables(ctx, etat, { date, tempsActifMin = 0 }) {
  const c = ctx.config;
  const prets = Object.values(etat.niveaux).filter((n) => n.defi && n.defi.etat === 'PRET')
    .map((n) => ({ competence_id: n.competence_id, type_defi: n.defi.type, prete: n.defi.prete, retard_jours: ecart(n.defi.prete, date), en_premier: ecart(n.defi.prete, date) > c.seuil_retard_jours, message: MESSAGE_INVITATION[n.defi.type] }));
  if (tempsActifMin >= c.limite_defi_min) return { proposables: [], reportes: prets };      // D04 : reporté, pas un refus
  const tri = (a, b) => (a.en_premier !== b.en_premier ? (a.en_premier ? -1 : 1) : a.en_premier ? b.retard_jours - a.retard_jours : a.prete < b.prete ? -1 : a.prete > b.prete ? 1 : a.competence_id < b.competence_id ? -1 : 1);
  return { proposables: prets.sort(tri), reportes: [] };
}

export function proposerDefi(ctx, etat, id) {
  const e = cloner(etat); const n = niveauDe(e, id);
  exiger(n.defi && n.defi.etat === 'PRET', 'defi_non_pret', `${id} : aucun défi prêt`);
  n.defi.etat = 'PROPOSE';
  return fin(e, nouvelleSortie());
}

// D05, D06, D07 : réponse de l'enfant à la proposition.
export function repondreProposition(ctx, etat, id, oui, { date, rng }) {
  const c = ctx.config;
  const e = cloner(etat); const out = nouvelleSortie(); const n = niveauDe(e, id); const d = n.defi;
  exiger(d && d.etat === 'PROPOSE', 'defi_non_propose', `${id} : aucun défi proposé`);
  if (!oui) {
    d.etat = 'PRET'; d.refus += 1;                                                // D06 : date prête inchangée
    message(out, 'gardien_pas_aujourdhui', id);
    if (d.refus >= c.seuil_refus) out.alertes.push({ type: 'refus_repetes', competence_id: id, type_defi: d.type, refus: d.refus });   // D07
    return fin(e, out);
  }
  const ids = longue(d.type) ? composerSerie(ctx.contenu, id, c, exclusSeries(n), rng) : composerVisite(ctx.contenu, id, c, exclusVisites(n), rng);
  if (!ids) {                                                                      // le contenu a changé depuis D01 : retour en attente, bloqué
    d.etat = 'ATTENTE'; d.bloque_contenu = true; d.raison_blocage = 'composition_impossible';
    out.bloques.push({ competence_id: id, type_defi: d.type, raison: 'composition_impossible' });
    return fin(e, out);
  }
  Object.assign(d, { etat: 'EN_COURS', refus: 0, debut: date, limite_reprise: null, exercices: ids, reponses: [], bloque_contenu: false, raison_blocage: null });   // D05
  if (longue(d.type)) message(out, 'gardien_indice', id);
  out.demarre = { competence_id: id, type_defi: d.type, exercices: ids };
  return fin(e, out);
}

// Une question du défi est terminée. q : { item_id, sans_aide, codes }. À la dernière question : D08 et la table 1.
export function enregistrerQuestionDefi(ctx, etat, id, q, { date }) {
  const e = cloner(etat); const out = nouvelleSortie(); const n = niveauDe(e, id); const d = n.defi;
  exiger(d && d.etat === 'EN_COURS', 'defi_non_en_cours', `${id} : aucun défi en cours`);
  exiger(d.exercices[d.reponses.length] === q.item_id, 'question_hors_ordre', `${id} : la question attendue est ${d.exercices[d.reponses.length]}, reçu ${q.item_id}`);
  (e.vus ||= {})[q.item_id] = date;
  d.reponses.push({ item_id: q.item_id, sans_aide: q.sans_aide === true, codes: q.codes || [] });
  if (d.reponses.length === d.exercices.length) { appliquerResultatDefi(ctx, e, n, date, out); out.termine = true; }
  return fin(e, out);
}

// D09 : séance close avant la fin du défi.
export function interrompreDefi(ctx, etat, id, { date }) {
  const e = cloner(etat); const out = nouvelleSortie(); const n = niveauDe(e, id); const d = n.defi;
  exiger(d && d.etat === 'EN_COURS', 'defi_non_en_cours', `${id} : aucun défi en cours`);
  d.etat = 'INTERROMPU';
  const [y, m, j] = d.debut.split('-').map(Number);
  d.limite_reprise = new Date(Date.UTC(y, m - 1, j + ctx.config.limite_interruption_jours)).toISOString().slice(0, 10);
  return fin(e, out);
}
