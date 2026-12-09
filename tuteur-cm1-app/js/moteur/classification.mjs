// classification.mjs : classement d'une réponse (juste, faux, code d'erreur) pour les 4 types d'exercice,
// et suivi des erreurs répétées. S'appuie sur les détecteurs du dossier lots-cm1 (une seule source de règles).
import { classer, detecterTous } from './detecteurs.mjs';
import { normaliser } from './normaliser.mjs';
import { ErreurMoteur } from './erreurs.mjs';

const JUSTE = { resultat: 'juste', code: null, source: null, fiabilite: null, compte_meme_erreur: false, rapide: false };
const faux = (code, source, fiabilite, compte, rapide) => ({ resultat: 'faux', code, source, fiabilite, compte_meme_erreur: compte, rapide });

// reponse : texte (saisie_libre), id de choix (qcm), booléen (vrai_faux), objet (manipulation : {ordre}, {p}, {position}).
// options.dureeMs : durée de réponse ; une réponse fausse plus rapide que config.seuil_rapide_ms est « rapide » :
// elle reste fausse mais son code est nul et elle ne compte dans aucune détermination de cause (décision Q27).
export function classerReponse(ex, reponse, { dureeMs = null, config } = {}) {
  const rapide = dureeMs !== null && dureeMs < config.seuil_rapide_ms;
  let r;
  if (ex.type === 'saisie_libre') {
    if (typeof reponse !== 'string') throw new ErreurMoteur('reponse_invalide', 'saisie_libre : la réponse doit être un texte');
    r = classer(ex, reponse, { rapide });
  } else if (ex.type === 'qcm') {
    const c = (ex.choix || []).find((x) => x.id === reponse);
    if (!c) throw new ErreurMoteur('reponse_invalide', `qcm : choix inconnu « ${reponse} »`);
    r = c.correct ? { ...JUSTE } : rapide ? { ...faux(null, null, null, false, false) } : c.erreur_type ? faux(c.erreur_type, 'declare', null, true, false) : faux(null, null, null, false, false);
  } else if (ex.type === 'vrai_faux') {
    if (typeof reponse !== 'boolean') throw new ErreurMoteur('reponse_invalide', 'vrai_faux : la réponse doit être un booléen');
    if (reponse === ex.reponse_attendue) r = { ...JUSTE };
    else if (rapide) r = faux(null, null, null, false, false);
    else if (ex.erreur_type_si_erreur) r = faux(ex.erreur_type_si_erreur, 'declare', null, true, false);
    else {
      // Pas de code déclaré : un détecteur unique peut reconnaître la réponse (ex. « 9/8 est plus petite que 1 », vrai : FRA-14).
      const tol = { casse: true, espaces: true, accents: true, decimal: false };
      const t = ex.donnees ? detecterTous(ex.donnees, normaliser(reponse ? 'vrai' : 'faux', tol), tol) : [];
      r = t.length === 1 ? faux(t[0].code, 'auto', t[0].fiabilite, t[0].fiabilite === 'sur', false) : faux(null, null, null, false, false);
    }
  } else if (ex.type === 'manipulation') {
    r = classerManipulation(ex, reponse, rapide);
  } else {
    throw new ErreurMoteur('type_inconnu', `type d'exercice inconnu : ${ex.type}`);
  }
  if (r.resultat === 'faux' && rapide) return { ...r, rapide: true };
  return { ...r, rapide: false };
}

function clef(ex, v) {
  if (v === null || typeof v !== 'object') throw new ErreurMoteur('reponse_invalide', 'manipulation : la réponse doit être un objet');
  if (ex.gabarit === 'ranger_fractions') return JSON.stringify((v.ordre || []).map((x) => String(x).replace(/\s/g, '')));
  if (ex.gabarit === 'colorier_parts') return JSON.stringify(v.p);
  if (ex.gabarit === 'placer_demi_droite') return JSON.stringify(String(v.position).replace(/\s/g, ''));
  throw new ErreurMoteur('type_inconnu', `gabarit de manipulation inconnu : ${ex.gabarit}`);
}
function classerManipulation(ex, reponse, rapide) {
  const c = ex.cible;
  const bonne = ex.gabarit === 'ranger_fractions' ? { ordre: c.ordre } : ex.gabarit === 'colorier_parts' ? { p: c.p } : { position: c.position };
  const k = clef(ex, reponse);
  if (k === clef(ex, bonne)) return { ...JUSTE };
  if (rapide) return faux(null, null, null, false, false);
  const d = (ex.mauvaises_reponses || []).find((m) => clef(ex, m.valeur) === k);
  if (d) return faux(d.erreur_type, 'declare', null, d.erreur_type !== null, false);
  return faux(null, null, null, false, false);
}

// Codes d'erreur comptés pour une question (résultat de classerReponse sur ses tentatives fausses) :
// seuls comptent les codes d'erreurs « sûres » (ou déclarées), jamais une tentative rapide (décision Q27).
export function codesComptes(tentativesClassees) {
  return [...new Set(tentativesClassees.filter((t) => t.resultat === 'faux' && !t.rapide && t.compte_meme_erreur && t.code).map((t) => t.code))];
}

// Critère de la série B : la même erreur_type au moins `seuil` fois sur l'ensemble des questions de A + B.
// listes : tableau (une entrée par question) de tableaux de codes comptés. Une question compte une fois par code.
export function erreurRepetee(listes, seuil = 2) {
  const n = {};
  for (const codes of listes) for (const c of new Set(codes)) n[c] = (n[c] || 0) + 1;
  return Object.entries(n).filter(([, v]) => v >= seuil).map(([c]) => c).sort();
}
