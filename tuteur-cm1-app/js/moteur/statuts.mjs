// statuts.mjs : transitions de statut de la table 1 du livrable 1 (T01 à T21) et résultat des défis (D08, D13).
import { ErreurMoteur, exiger } from './erreurs.mjs';
import { ajouter, plusTard } from './dates.mjs';
import { erreurRepetee } from './classification.mjs';
import { cloner, nouvelleSortie, message, niveauDe, changerStatut, nouveauDefi, CONTEXTES_APPRENTISSAGE, CONTEXTES_SERVIS } from './etat.mjs';

const fin = (e, out) => ({ etat: e, ...out });

// ---------- entrées dans un statut ----------
function entrerEC(n, date, out, { aRevoir }) {
  changerStatut(n, 'en_construction', date, out, aRevoir);
  n.fenetre = [];                                    // la fenêtre n'est vidée qu'à l'entrée en EC
  n.defi = null; n.L = null; n.au_date = null; n.a_fin = null; n.echecs = { A: 0, B: 0 }; n.erreurs_A = null;
}
function entrerRA(ctx, n, date, out, { messageId }) {
  const c = ctx.config;
  changerStatut(n, 'reussi_avec_aide', date, out, false);
  n.L = date; n.au_date = null; n.a_fin = null; n.echecs = { A: 0, B: 0 }; n.erreurs_A = null;
  n.defi = nouveauDefi('R1', ajouter(date, c.delai_r1));
  message(out, messageId, n.competence_id, 'fin_de_seance');
}
function entrerAutonome(ctx, n, date, out, { de }) {
  const c = ctx.config;
  changerStatut(n, 'autonome', date, out, false);
  n.au_date = date; n.echecs = { A: 0, B: 0 }; n.erreurs_A = null;
  n.defi = nouveauDefi('C1', ajouter(date, c.delai_c1));
}

// ---------- T03, T04, T05, T06 : un exercice répondu ----------
// a : { competence_id, item_id, type, difficulte, jumeau, contexte, sans_aide, date }
// À appeler UNE fois par exercice (résultat final de l'exercice : une 2e tentative ne crée pas un 2e exercice).
// Les questions de prérequis passent par enregistrerPrerequis ; les défis par enregistrerQuestionDefi.
export function enregistrerExercice(ctx, etat, a) {
  const c = ctx.config;
  exiger(CONTEXTES_SERVIS.includes(a.contexte) && a.contexte !== 'prerequis', 'contexte_invalide', `contexte non valide pour un exercice : ${a.contexte}`);
  const e = cloner(etat); const out = nouvelleSortie();
  const n = niveauDe(e, a.competence_id);
  exiger(n.ouvert, 'niveau_ferme', `${n.competence_id} n'est pas ouvert`);
  if (a.contexte === 'entretien_libre') {                                    // Q78 b : on note seulement la date de dernière vue
    (e.vus ||= {})[a.item_id] = a.date; out.usage = 'entretien_libre'; return fin(e, out);
  }
  (e.vus ||= {})[a.item_id] = a.date;
  n.nb_repondus += 1;
  const entrainement = CONTEXTES_APPRENTISSAGE.includes(a.contexte);
  // Usage de la tentative (décision Q3 i) : les 5 premiers exercices d'entraînement d'un niveau sont de la découverte.
  out.usage = !entrainement ? 'validation' : (n.decouverte_faits < c.nb_decouverte ? 'decouverte' : 'entrainement');
  if (entrainement && !a.jumeau) n.decouverte_faits += 1;
  n.exos_recents = [...n.exos_recents, a.item_id].slice(-30);
  if (n.statut === 'a_decouvrir' && entrainement) {                         // T03
    changerStatut(n, 'en_construction', a.date, out, false);
    n.fenetre = [];
    message(out, 'carte_en_construction', n.competence_id, 'fin_de_seance');
  }
  const compte = entrainement && a.difficulte >= 2 && a.type !== 'vrai_faux' && !a.jumeau;
  if (n.statut === 'en_construction' && compte) {                           // T04, T05, T06
    n.fenetre.push({ item_id: a.item_id, sans_aide: a.sans_aide === true });
    n.fenetre = n.fenetre.slice(-c.fenetre_apprentissage);
    const sans = n.fenetre.filter((x) => x.sans_aide).length;
    if (n.fenetre.length >= c.fenetre_apprentissage && sans >= c.seuil_fenetre) entrerRA(ctx, n, a.date, out, { messageId: 'carte_reussi_avec_aide' });
  }
  return fin(e, out);
}

// ---------- T01, T20 : fin de séance, ouverture des niveaux ----------
export function finDeSeance(ctx, etat, { date }) {
  const e = cloner(etat); const out = nouvelleSortie();
  for (const n of ctx.ref.niveaux) {
    const s = e.niveaux[n.id];
    if (s.ouvert) continue;
    const prec = ctx.ref.precedent(n.id);
    const precOk = prec !== null && ['reussi_avec_aide', 'autonome', 'consolide'].includes(e.niveaux[prec].statut);
    const preOk = ctx.ref.prerequisDe(n.id).every((code) => e.prerequis[code].etat === 'valide');
    if (precOk && preOk) { s.ouvert = true; s.ouvert_le = date; out.ouvertures.push(n.id); }
  }
  // T20 : la chute d'un niveau k-1 ne ferme jamais le niveau k (rien à faire : « ouvert » n'est jamais recalculé à la baisse).
  return fin(e, out);
}

// ---------- T02, T21 : le parent ouvre un niveau ----------
export function ouvrirNiveau(ctx, etat, id, { date }) {
  const e = cloner(etat); const out = nouvelleSortie();
  const n = niveauDe(e, id);
  if (!n.ouvert) { n.ouvert = true; n.ouvert_le = date; n.ouvert_par_parent = true; out.ouvertures.push(id); }
  return fin(e, out);
}

// ---------- Résultat d'un défi terminé (D08 puis table 1 et D13) ----------
// questions : une entrée par question { item_id, sans_aide, codes: [codes comptés] }.
export function appliquerResultatDefi(ctx, e, n, date, out) {
  const c = ctx.config; const d = n.defi; const type = d.type; const id = n.competence_id;
  const q = d.reponses;
  const sans = q.filter((x) => x.sans_aide).length;
  const longue = type === 'A' || type === 'B';
  let ok = sans >= (longue ? c.seuil_serie : c.seuil_visite);
  let repetees = [];
  if (type === 'B') {
    repetees = erreurRepetee([...(n.erreurs_A || []), ...q.map((x) => x.codes || [])], c.erreur_repetee_seuil);
    if (repetees.length) ok = false;
  }
  out.defis_termines.push({ competence_id: id, type_defi: type, essai: d.essai, questions_total: q.length, questions_traitees: q.length, valide: ok, sans_aide: sans, erreurs_repetees: repetees });
  // mémoire des exercices servis
  if (longue) n.series_recentes = [...n.series_recentes, d.exercices].slice(-c.series_exclues);
  else n.vus_recents = [...n.vus_recents, ...d.exercices].slice(-c.memoire_visites);

  const echec = (cle) => {                                          // T10a/b, T12a/b, D13a/b
    if (n.echecs[cle] + 1 >= c.echecs_avant_ec) { entrerEC(n, date, out, { aRevoir: true }); message(out, 'gardien_pas_encore', id); message(out, 'carte_a_visiter', id, 'fin_de_seance'); }
    else { n.echecs[cle] += 1; n.defi = nouveauDefi(type, ajouter(date, c.delai_rejeu), d.essai + 1); message(out, 'gardien_pas_encore', id); }
  };
  const chuteVersRA = () => { entrerRA(ctx, n, date, out, { messageId: 'carte_a_visiter' }); };   // T15, T17 : fenêtre NON vidée

  if (type === 'R1') {
    if (ok) n.defi = nouveauDefi('A', plusTard(ajouter(n.L, c.delai_a), ajouter(date, c.delai_apres_visite)));   // T07
    else { entrerEC(n, date, out, { aRevoir: true }); message(out, 'carte_a_visiter', id, 'fin_de_seance'); }    // T08
  } else if (type === 'A') {
    if (ok) { n.a_fin = date; n.echecs.A = 0; n.erreurs_A = q.map((x) => x.codes || []); n.defi = nouveauDefi('B', ajouter(date, c.delai_b)); message(out, 'gardien_serie_a_ok', id); }  // T09
    else echec('A');
  } else if (type === 'B') {
    if (ok) { entrerAutonome(ctx, n, date, out, { de: 'reussi_avec_aide' }); message(out, 'gardien_valide', id); message(out, 'carte_autonome', id, 'fin_de_seance'); }   // T11
    else echec('B');
  } else if (type === 'C1') {
    if (ok) { n.defi = nouveauDefi('C2', plusTard(ajouter(n.au_date, c.delai_c2), ajouter(date, c.delai_apres_visite))); message(out, 'visite_ok', id); }  // T14
    else chuteVersRA();                                                                                           // T15
  } else if (type === 'C2') {
    if (ok) { changerStatut(n, 'consolide', date, out, false); n.defi = nouveauDefi('ENTRETIEN', plusTard(ajouter(n.au_date, c.delai_entretien), ajouter(date, c.delai_apres_visite))); message(out, 'visite_ok', id); message(out, 'carte_consolide', id, 'fin_de_seance'); } // T16
    else chuteVersRA();                                                                                           // T17
  } else if (type === 'ENTRETIEN') {
    if (ok) { n.defi = null; message(out, 'visite_ok', id); }                                                     // T18
    else { entrerAutonome(ctx, n, date, out, { de: 'consolide' }); message(out, 'carte_a_visiter', id, 'fin_de_seance'); }  // T19
  } else throw new ErreurMoteur('defi_inconnu', `type de défi inconnu : ${type}`);
}
