// tolerances.mjs : tolérances de forme de la réponse, décision PM du 10/12 (côté APPLICATION, jamais dans les lots, moteur inchangé).
// Fonction pure, partagée par le validateur et l'application (copie octet pour octet : voir tests/copies.mjs).
//
// adapterReponse(ex, saisie) renvoie { reponse, regle } :
//  - reponse : le texte à donner au classement. C'est la réponse acceptée (écrite comme dans le lot) si la saisie n'en diffère que par une
//    tolérance de forme ; sinon la saisie TELLE QUELLE. La réponse brute de l'enfant reste enregistrée à part (flux.reponses).
//  - regle : 'pronom' | 'auxiliaire' | 'encadrement' | 'fraction_equivalente' | null.
// Règles, toutes limitées à un exercice en saisie libre :
//  1. pronom : accord (gabarit saisie_texte) : on retire un pronom écrit devant le verbe s'il correspond au sujet de la consigne
//     (« tu chantes » pour « Tu (chanter) »). « ils chantent » pour « Tu (chanter) » reste faux : le reste n'est pas la forme attendue.
//  2. auxiliaire : si la consigne donne l'auxiliaire (« Il a (jouer) »), on accepte « a joué », « il a joué » ; un autre auxiliaire reste faux.
//  3. encadrement : réponse acceptée « a et b » : « entre a et b », « b et a », « entre b et a ».
//  4. fraction équivalente : SEULEMENT le modèle operation_fractions (FRA-N4, saisie_fraction) : « 10/14 » pour « 5/7 » (équivalence exacte).
// Une saisie égale à une mauvaise réponse DÉCLARÉE du lot n'est jamais adaptée (la détection d'erreur reste celle du lot) ;
// le validateur, lui, signale ce conflit (option ignorerDeclarees : V-TOL-04).
import { normaliser } from './moteur/normaliser.mjs';

const TOL = { casse: true, espaces: true, accents: true, decimal: true };
const PRONOMS = { je: '1s', 'j\'': '1s', tu: '2s', il: '3s', elle: '3s', on: '3s', nous: '1p', vous: '2p', ils: '3p', elles: '3p' };
const AUXILIAIRES = ['ai', 'as', 'a', 'avons', 'avez', 'ont', 'suis', 'es', 'est', 'sommes', 'etes', 'sont'];
const DET_PLUR = ['les', 'mes', 'tes', 'ses', 'nos', 'vos', 'leurs', 'ces'];
const DET_SING = ['le', 'la', 'l\'', 'un', 'une', 'ma', 'ta', 'sa', 'mon', 'ton', 'son', 'ce', 'cette', 'notre', 'votre', 'leur'];
const base = (s) => normaliser(String(s).replace(/[’‘]/g, '\''), { casse: true, espaces: true, accents: true, decimal: false });   // la virgule sépare les groupes de la consigne : on la garde

// Sujet et auxiliaire donnés par la consigne : le groupe qui précède la parenthèse du verbe à écrire.
export function sujetDeConsigne(consigne) {
  const m = /^([^(]*)\(/.exec(String(consigne)); if (!m) return { classe: null, aux: null };
  let g = base(m[1]); g = g.slice(g.lastIndexOf(':') + 1); g = g.slice(g.lastIndexOf(',') + 1).trim();
  if (!g) return { classe: null, aux: null };
  const j = /^j'(ai)$/.exec(g); if (j) return { classe: '1s', aux: 'ai' };
  const mots = g.split(' ').filter(Boolean); let aux = null;
  if (mots.length >= 2 && AUXILIAIRES.includes(mots[mots.length - 1])) aux = mots.pop();
  else if (mots.length === 1 && AUXILIAIRES.includes(mots[0]) && g === mots[0]) return { classe: null, aux: null };
  const sujet = mots.join(' ');
  let classe = PRONOMS[sujet] || null;
  if (!classe && mots.length) { if (DET_PLUR.includes(mots[0]) || /\bet\b/.test(sujet)) classe = '3p'; else if (DET_SING.includes(mots[0]) || /^l'/.test(mots[0])) classe = '3s'; }
  return { classe, aux };
}

export const pronomsDe = (classe) => Object.keys(PRONOMS).filter((p) => PRONOMS[p] === classe || (classe === '3p' && (p === 'ils' || p === 'elles')));

// Retire UN pronom en tête de la saisie (déjà en forme de base) s'il est compatible avec la classe du sujet.
function sansPronom(t, classe) {
  if (!classe) return t;
  for (const p of pronomsDe(classe)) {
    if (p === 'j\'') { if (t.startsWith('j\'') && t.length > 2) return t.slice(2).trim(); }
    else if (t.startsWith(p + ' ')) return t.slice(p.length + 1).trim();
  }
  return t;
}
const pgcd = (a, b) => (b === 0 ? a : pgcd(b, a % b));
const fraction = (s) => { const m = /^(\d+)\/(\d+)$/.exec(s); if (m) return [Number(m[1]), Number(m[2])]; const e = /^(\d+)$/.exec(s); return e ? [Number(e[1]), 1] : null; };

export function adapterReponse(ex, saisie, { ignorerDeclarees = false } = {}) {
  const brut = { reponse: saisie, regle: null };
  if (!ex || ex.type !== 'saisie_libre' || typeof saisie !== 'string' || !Array.isArray(ex.reponses_acceptees)) return brut;
  const tol = ex.tolerances || TOL; const norm = (v) => normaliser(v, tol);
  const acceptees = ex.reponses_acceptees; const nAcc = new Map(acceptees.map((a) => [norm(a), a]));
  const r = norm(saisie);
  if (nAcc.has(r)) return brut;                                                                       // déjà juste : rien à adapter
  if (!ignorerDeclarees && (ex.mauvaises_reponses || []).some((m) => norm(m.valeur) === r)) return brut;                   // mauvaise réponse déclarée : on garde la détection du lot
  const trouve = (candidat, regle) => { const a = nAcc.get(norm(candidat)); return a !== undefined ? { reponse: a, regle } : null; };
  const mat = ex.competence_id && String(ex.competence_id).slice(0, 3);

  if (mat === 'ACC' && ex.gabarit === 'saisie_texte') {
    const { classe, aux } = sujetDeConsigne(ex.consigne);
    // Deux écritures de la saisie, de même longueur : « plain » (sans accents ni casse) sert à repérer pronom et auxiliaire ;
    // « fid » garde les accents que l'exercice exige (tolérances du lot) pour la comparaison finale.
    const plain = base(saisie).replace(/\s+/g, ' ').trim(); const fid = norm(String(saisie).replace(/[’‘]/g, '\'')).replace(/\s+/g, ' ').trim();
    if (plain.length !== fid.length) return brut;
    const coupe = (p, f, n) => ({ p: p.slice(n).trim(), f: f.slice(n).trim() });
    let cur = { p: plain, f: fid };
    const rest = sansPronom(cur.p, classe); const apresPronom = rest === cur.p ? cur : coupe(cur.p, cur.f, cur.p.length - rest.length);
    if (aux) {
      if (apresPronom.p.startsWith(aux + ' ')) { const x = trouve(coupe(apresPronom.p, apresPronom.f, aux.length).f, 'auxiliaire'); if (x) return x; }
    }
    if (apresPronom !== cur) { const x = trouve(apresPronom.f, 'pronom'); if (x) return x; }
    return brut;
  }
  if (ex.gabarit === 'saisie_texte') {                                                                  // encadrement : « a et b »
    const cible = acceptees.map((a) => /^(\d+) et (\d+)$/.exec(norm(a))).find(Boolean); if (!cible) return brut;
    const m = /^(?:entre )?(\d+) et (\d+)$/.exec(r); if (!m) return brut;
    const memes = (m[1] === cible[1] && m[2] === cible[2]) || (m[1] === cible[2] && m[2] === cible[1]);
    return memes ? { reponse: nAcc.get(cible[0]), regle: 'encadrement' } : brut;
  }
  if (ex.gabarit === 'saisie_fraction' && ex.donnees && ex.donnees.modele === 'operation_fractions') {    // fraction équivalente
    const s = fraction(r); if (!s || s[1] === 0) return brut;
    for (const a of acceptees) { const f = fraction(norm(a)); if (f && f[1] !== 0 && s[0] * f[1] === f[0] * s[1] && pgcd(s[0], s[1]) > 1) return { reponse: a, regle: 'fraction_equivalente' }; }
  }
  return brut;
}
