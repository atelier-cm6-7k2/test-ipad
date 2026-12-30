// referentiel.mjs : lecture du référentiel (niveaux, ordre, prérequis). Fonctions pures sur l'objet JSON du référentiel.
import { ErreurMoteur } from './erreurs.mjs';

export function creerReferentiel(ref) {
  const ids = Object.keys(ref.competences);
  const rang = (id) => Number(id.split('-N')[1]);
  const niveaux = ids.map((id) => ({ id, matiere: ref.competences[id].matiere, rang: rang(id), codes: ref.competences[id].codes }));
  const parId = Object.fromEntries(niveaux.map((n) => [n.id, n]));
  const prerequis = Object.entries(ref.prerequis).map(([code, v]) => ({ code, des: v.des }));
  for (const p of prerequis) if (!parId[p.des]) throw new ErreurMoteur('referentiel', `prérequis ${p.code} : niveau « ${p.des} » inconnu`);
  return {
    niveaux,
    ids,
    niveau: (id) => { if (!parId[id]) throw new ErreurMoteur('niveau_inconnu', `niveau inconnu : ${id}`); return parId[id]; },
    // niveau k-1 de la même matière, ou null pour le niveau 1
    precedent: (id) => { const n = parId[id]; if (!n) throw new ErreurMoteur('niveau_inconnu', `niveau inconnu : ${id}`); return n.rang === 1 ? null : `${n.matiere}-N${n.rang - 1}`; },
    prerequis,
    prerequisDe: (id) => prerequis.filter((p) => p.des === id).map((p) => p.code)
  };
}
