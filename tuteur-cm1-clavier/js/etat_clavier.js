// etat_clavier.js : état du clavier de fractions et de nombres. Fonctions pures : aucune lecture du DOM ni de l'horloge.
// Mode « fraction » : deux cases (numérateur, dénominateur) ; mode « nombre » : une seule case (le numérateur).
// Réglages de comportement (à valider sur iPad) :
//  - 3 chiffres au plus par case ;
//  - pas de zéro en tête : « 0 » puis un chiffre remplace le zéro ; un second « 0 » sur « 0 » est ignoré ;
//  - « effacer » enlève le dernier chiffre de la case active ; sur le dénominateur vide, il revient au numérateur sans rien effacer ;
//  - la touche « barre » passe au dénominateur, seulement si le numérateur n'est pas vide ;
//  - jamais de réduction ni de calcul : « 4/10 » reste « 4/10 ».
export const MAX_CHIFFRES = 3;
export const etatVide = (mode) => ({ mode, num: '', den: '', actif: 'num' });

export function appliquer(e, action) {
  const s = { ...e };
  const champ = s.actif;
  switch (action.type) {
    case 'chiffre': {
      const d = String(action.d);
      if (!/^[0-9]$/.test(d)) return { etat: e, effet: 'ignore_touche_inconnue' };
      const v = s[champ];
      if (v === '0') { if (d === '0') return { etat: e, effet: 'ignore_zero_en_tete' }; s[champ] = d; return { etat: s, effet: 'remplace_zero' }; }
      if (v.length >= MAX_CHIFFRES) return { etat: e, effet: 'ignore_limite' };
      s[champ] = v + d; return { etat: s, effet: 'ajoute' };
    }
    case 'effacer': {
      if (s[champ] !== '') { s[champ] = s[champ].slice(0, -1); return { etat: s, effet: 'efface' }; }
      if (champ === 'den') { s.actif = 'num'; return { etat: s, effet: 'retour_numerateur' }; }
      return { etat: e, effet: 'ignore_rien_a_effacer' };
    }
    case 'barre': {
      if (s.mode !== 'fraction') return { etat: e, effet: 'ignore_pas_de_barre' };
      if (champ === 'den') return { etat: e, effet: 'ignore_deja_denominateur' };
      if (s.num === '') return { etat: e, effet: 'ignore_barre_sans_numerateur' };
      s.actif = 'den'; return { etat: s, effet: 'bascule' };
    }
    case 'activer': {
      if (action.champ !== 'num' && action.champ !== 'den') return { etat: e, effet: 'ignore_case_inconnue' };
      if (s.mode !== 'fraction' && action.champ === 'den') return { etat: e, effet: 'ignore_pas_de_denominateur' };
      if (s.actif === action.champ) return { etat: e, effet: 'ignore_deja_active' };
      s.actif = action.champ; return { etat: s, effet: 'bascule_direct' };
    }
    case 'vider': return { etat: etatVide(s.mode), effet: 'vide' };
    default: return { etat: e, effet: 'ignore_action_inconnue' };
  }
}
export const complet = (e) => (e.mode === 'fraction' ? e.num !== '' && e.den !== '' : e.num !== '');
export function manque(e) {
  if (e.mode === 'fraction') { if (e.num === '') return 'Écris le numérateur (en haut).'; if (e.den === '') return 'Écris aussi le dénominateur (en bas).'; return null; }
  return e.num === '' ? 'Écris un nombre.' : null;
}
// Valeur transmise au classement : « 7/12 » (fraction) ou « 47 » (nombre). Aucune réduction.
export const valeur = (e) => (!complet(e) ? null : e.mode === 'fraction' ? `${e.num}/${e.den}` : e.num);
export const annonce = (e) => (e.mode === 'fraction'
  ? `numérateur ${e.num === '' ? 'vide' : e.num}, dénominateur ${e.den === '' ? 'vide' : e.den}`
  : `nombre ${e.num === '' ? 'vide' : e.num}`);
