// prerequis.mjs : prérequis diagnostiques (table 3 du livrable 1, P01 à P06).
// Une question par code ; posée une fois par séance tant qu'elle n'est pas validée ; ignorée par les fenêtres et par B01 à B05.
import { exiger } from './erreurs.mjs';
import { cloner, nouvelleSortie } from './etat.mjs';
import { normaliser } from './normaliser.mjs';
import { prerequisServable } from './contenu.mjs';

const fin = (e, out) => ({ etat: e, ...out });
const RANG_RA = ['reussi_avec_aide', 'autonome', 'consolide'];

// « Exposition » (décision Q19) : le niveau 1 dès la 1re séance ; le niveau k quand k-1 est au moins RA ; un niveau ouvert (par le parent) aussi.
export function niveauExpose(ctx, etat, id) {
  const n = etat.niveaux[id];
  if (n.rang === 1 || n.ouvert) return true;
  const prec = ctx.ref.precedent(id);
  return prec !== null && RANG_RA.includes(etat.niveaux[prec].statut);
}

// Question à poser pour un code : la question d'origine la 1re fois, puis une variante (P03, P04).
function choisirQuestion(p, echecs) {
  if (echecs === 0 || !p.variantes || p.variantes.length === 0) return { question: p.question, reponses_acceptees: p.reponses_acceptees, tolerances: p.tolerances, variante: null, sans_variante: echecs > 0 };
  const k = (echecs - 1) % p.variantes.length;
  const v = p.variantes[k];
  return { question: v.question, reponses_acceptees: v.reponses_acceptees, tolerances: p.tolerances, variante: k, sans_variante: false };
}

// P01, P03 : questions de prérequis à poser dans le bloc révisions de cette séance (contexte « prerequis »).
export function prerequisAPoser(ctx, etat, { seanceId }) {
  const res = [];
  for (const code of Object.keys(etat.prerequis).sort()) {
    const s = etat.prerequis[code];
    if (s.etat === 'valide' || s.derniere_seance === seanceId) continue;
    if (!niveauExpose(ctx, etat, s.des)) continue;
    const p = ctx.contenu.prerequis[code];
    if (!p || !prerequisServable(p, ctx.config)) continue;                      // contenu non validé : rien à poser
    res.push({ code, des: s.des, contexte: 'prerequis', ...choisirQuestion(p, s.echecs) });
  }
  return res;
}

// Correction d'une réponse de prérequis (même normalisation que les exercices).
export function verifierPrerequis(question, reponse) {
  const r = normaliser(reponse, question.tolerances);
  return question.reponses_acceptees.some((a) => normaliser(a, question.tolerances) === r);
}

// P02, P03, P04 : résultat d'une question de prérequis. juste_sans_indice = juste et sans indice (décision Q20).
export function enregistrerPrerequis(ctx, etat, code, { juste_sans_indice, date, seanceId }) {
  const e = cloner(etat); const out = nouvelleSortie();
  const s = e.prerequis[code];
  exiger(s, 'prerequis_inconnu', `prérequis inconnu : ${code}`);
  exiger(s.etat !== 'valide', 'prerequis_deja_valide', `${code} est déjà validé (définitif)`);
  s.derniere_seance = seanceId; s.derniere_date = date;
  if (juste_sans_indice === true) s.etat = 'valide';                            // P02 : définitif
  else {
    s.etat = 'rate'; s.echecs += 1;                                             // P03, P04
    if (s.echecs === 2) out.alertes.push({ type: 'prerequis_rate', code, des: s.des, echecs: s.echecs });   // alerte parent à n = 2
  }
  return fin(e, out);
}
