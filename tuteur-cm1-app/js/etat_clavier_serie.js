// etat_clavier_serie.js : le clavier d'un exercice de la série, avec un nombre de chiffres par case réglable (chiffres_max, 1 à 4).
// Module PUR. Il ne modifie pas etat_clavier.js (copie du clavier validé en 4b-1b, identique octet par octet à sa source) : il le complète.
// Sans `max` (ou max = 3), tout est délégué à etat_clavier.js : le tuteur ne passe jamais ici et reste strictement inchangé.
import { MAX_CHIFFRES, etatVide as etatVideBase, appliquer as appliquerBase } from './etat_clavier.js';

export const MAX_CHIFFRES_SERIE = 4;

export function etatVide(mode, max) {
  if (max === undefined || max === MAX_CHIFFRES) return etatVideBase(mode);
  if (!Number.isInteger(max) || max < 1 || max > MAX_CHIFFRES_SERIE) throw new RangeError(`chiffres_max : entier de 1 à ${MAX_CHIFFRES_SERIE} attendu (reçu : ${max}).`);
  return { ...etatVideBase(mode), max };
}

export function appliquer(e, action) {
  if (e.max === undefined) return appliquerBase(e, action);
  const { max, ...sansMax } = e;
  if (action.type === 'vider') return { etat: etatVide(e.mode, max), effet: 'vide' };
  if (action.type === 'chiffre') {
    const d = String(action.d);
    if (!/^[0-9]$/.test(d)) return { etat: e, effet: 'ignore_touche_inconnue' };
    const v = e[e.actif];
    if (v === '0') return appliquerBase({ ...sansMax }, action).effet === 'ignore_zero_en_tete' ? { etat: e, effet: 'ignore_zero_en_tete' } : { etat: { ...e, [e.actif]: d }, effet: 'remplace_zero' };
    if (v.length >= max) return { etat: e, effet: 'ignore_limite' };
    return { etat: { ...e, [e.actif]: v + d }, effet: 'ajoute' };
  }
  const r = appliquerBase(sansMax, action);
  return { etat: r.etat === sansMax ? e : { ...r.etat, max }, effet: r.effet };
}
