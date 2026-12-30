// etat.mjs : état du moteur (JSON simple, stockable tel quel dans IndexedDB) et utilitaires communs.
// Toutes les fonctions du moteur sont pures : elles reçoivent un état et en renvoient un NOUVEL état, avec la liste
// des événements produits (changements de statut, messages, alertes parent). L'appelant attribue les `ordre` et stocke.
import { ErreurMoteur } from './erreurs.mjs';

export const VERSION_ETAT = 3;
export const STATUTS = ['a_decouvrir', 'en_construction', 'reussi_avec_aide', 'autonome', 'consolide'];
export const CONTEXTES_APPRENTISSAGE = ['theme', 'fragile', 'bonus'];     // entraînement
export const CONTEXTES_VALIDATION = ['revision', 'gardien', 'visite'];    // validation
export const CONTEXTES_PREREQUIS = ['prerequis'];
export const CONTEXTES_ENTRETIEN = ['entretien_libre'];                   // ni statut, ni fenêtre, ni erreurs retenues
export const CONTEXTES_SERVIS = [...CONTEXTES_APPRENTISSAGE, ...CONTEXTES_VALIDATION, ...CONTEXTES_PREREQUIS, ...CONTEXTES_ENTRETIEN];
// « melange » est réservé et jamais servi en V1 (décision Q22).

export const cloner = (x) => structuredClone(x);

export function nouvelleSortie() {
  return { statuts: [], messages: [], alertes: [], defis_termines: [], ouvertures: [], erreurs_retenues: [], reprises: [], annules: [], bloques: [] };
}
export const message = (out, id, competence_id, moment = 'avec_defi') => out.messages.push({ message: id, competence_id, moment });

export function nouveauDefi(type, prete, essai = 1) {
  return { type, etat: 'ATTENTE', prete, essai, refus: 0, debut: null, limite_reprise: null, exercices: null, reponses: [], bloque_contenu: false, raison_blocage: null };
}

export function etatInitial(ctx, { date }) {
  const niveaux = {};
  for (const n of ctx.ref.niveaux) {
    niveaux[n.id] = {
      competence_id: n.id, matiere: n.matiere, rang: n.rang,
      statut: 'a_decouvrir', ouvert: n.rang === 1, ouvert_le: n.rang === 1 ? date : null, ouvert_par_parent: false, a_revoir: false,
      L: null, au_date: null, a_fin: null,
      fenetre: [], nb_repondus: 0, echecs: { A: 0, B: 0 }, erreurs_A: null,
      defi: null, series_recentes: [], vus_recents: [],
      decouverte_faits: 0, diff: { cible: ctx.config.difficulte_depart, fenetre: [], remediation: null }, exos_recents: []
    };
  }
  const prerequis = {};
  for (const p of ctx.ref.prerequis) prerequis[p.code] = { code: p.code, des: p.des, etat: 'a_poser', echecs: 0, derniere_seance: null, derniere_date: null };
  return { version_etat: VERSION_ETAT, cree_le: date, niveaux, prerequis, erreurs: {}, theme_parent: null, vus: {}, entretien_libre: { actif: true, dernier_jour: null } };
}

export function niveauDe(e, id) {
  const n = e.niveaux[id];
  if (!n) throw new ErreurMoteur('niveau_inconnu', `niveau inconnu : ${id}`);
  return n;
}

export function changerStatut(n, vers, date, out, a_revoir) {
  if (n.statut !== vers) out.statuts.push({ competence_id: n.competence_id, de: n.statut, vers, date_locale: date, a_revoir });
  n.statut = vers;
  n.a_revoir = a_revoir;
}

// Nombre d'exercices distincts répondus dans une séance, hors prérequis et pratique mélangée (décision Q31).
// Sert à `nb_items_repondus` (couche plaisir : B06, trésors).
export function nbItemsRepondus(tentatives) {
  return new Set(tentatives.filter((t) => ![...CONTEXTES_PREREQUIS, 'melange'].includes(t.contexte)).map((t) => t.item_id)).size;
}
