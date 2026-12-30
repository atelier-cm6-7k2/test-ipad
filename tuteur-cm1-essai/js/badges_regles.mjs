// badges.mjs : conditions de déblocage des 15 badges, en fonctions pures.
//
// Chaque badge est une fonction (historique) => booléen, sans effet de bord :
// pas de lecture de l'horloge, pas de hasard, pas d'accès au stockage, pas de mutation.
// Le fuseau Europe/Paris est traité en amont : l'appli fournit `date_locale` ("AAAA-MM-JJ").
//
// CONTRAT DE DONNÉES (historique) : tous les tableaux sont facultatifs (vides par défaut).
// `ordre` est un compteur entier unique et croissant partagé par TOUS les événements
// (séances, tentatives, défis, erreurs retenues, changements de statut, trésors lus).
//
// tentatives[] : { ordre, item_id, famille_id, competence_id, seance_id,
//                  contexte: 'revision'|'theme'|'fragile'|'gardien'|'visite'|'bonus'  (comptés par les badges)
//                            | 'prerequis'|'melange'                                 (connus, IGNORÉS par les badges ; 'melange' réservé, non servi en V1)
//                            Tout autre contexte, ou un contexte absent, est ignoré aussi (v3.1, changement E4).
//                  numero_tentative (1, 2, 3...), indice_niveau (0 = sans indice),
//                  correct, passe ("Je passe" : correct=false, erreur_type=null),
//                  rapide (posé par le moteur : tentative FAUSSE en moins de 2 secondes ; B03 et B04 l'ignorent),
//                  erreur_type (code du référentiel ou null),
//                  expose: [codes d'erreur que l'exercice peut révéler] }
// seances[]    : { id, ordre, date_locale, ecran_fin_atteint, nb_items_repondus }
// defis[]      : { id, ordre, competence_id, type_defi: 'R1'|'A'|'B'|'C1'|'C2'|'ENTRETIEN', essai (1 = première fois, 2 = rejeu...),
//                  seance_id, questions_total, questions_traitees, valide }
//                Les défis du Gardien sont les séries A et B ; R1, C1, C2 et ENTRETIEN sont des visites.
//                `serie: 'A'|'B'` (ancien champ, v3) reste accepté quand `type_defi` est absent (changement E5).
// erreurs_retenues[] : { ordre, erreur_type, competence_id }   (retenue par le moteur après 2 occurrences)
// statuts[]    : { ordre, competence_id, de, vers, date_locale, a_revoir }
//                a_revoir (booléen) : marque « à revoir » réservée à l'écran parent ; ignorée par les badges (changement E6).
// tresors_lus[]: { ordre, tresor_id, categorie, lu }            (lu = bouton « Suivant » atteint)

export const MIN_ITEMS_SEANCE = 5;
// v3.1 (E4) : contextes de tentative. Seuls les contextes comptés alimentent B01 à B05.
export const CONTEXTES_COMPTES = ['revision', 'theme', 'fragile', 'gardien', 'visite', 'bonus'];
export const CONTEXTES_IGNORES = ['prerequis', 'melange'];
export const contexteCompte = (a) => CONTEXTES_COMPTES.includes(a.contexte);
// v3.1 (E5) : un défi du Gardien est une série A ou B (type_defi, ou à défaut l'ancien champ serie).
export const estDefiGardien = (d) => ['A', 'B'].includes(d.type_defi ?? d.serie);
export const STATUTS = ['a_decouvrir', 'en_construction', 'reussi_avec_aide', 'autonome', 'consolide'];

// ---------- utilitaires purs ----------
const jourDepuisEpoque = (d) => {
  const [y, m, j] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, j) / 86400000;
};
// Index de semaine ISO (lundi = début), continu à travers les changements d'année.
export const indexSemaine = (d) => Math.floor((jourDepuisEpoque(d) + 3) / 7);
// 0 = lundi ... 6 = dimanche
export const indexJourSemaine = (d) => (((jourDepuisEpoque(d) + 3) % 7) + 7) % 7;
export const estWeekend = (d) => indexJourSemaine(d) >= 5;
export const ecartJours = (d1, d2) => jourDepuisEpoque(d2) - jourDepuisEpoque(d1);

export const estTerminee = (s) => s.ecran_fin_atteint === true && s.nb_items_repondus >= MIN_ITEMS_SEANCE;
// « Sans aide » = juste du premier coup, sans indice.
export const reussiSeul = (a) => a.correct === true && a.numero_tentative === 1 && a.indice_niveau === 0;

const normaliser = (h) => {
  const n = { tentatives: [], seances: [], defis: [], erreurs_retenues: [], statuts: [], tresors_lus: [], ...h };
  return { ...n, tentatives: n.tentatives.filter(contexteCompte) };
};
const trier = (xs) => [...xs].sort((a, b) => a.ordre - b.ordre);
const seanceDe = (h, id) => h.seances.find((s) => s.id === id);
const seancesTerminees = (h) => trier(h.seances.filter(estTerminee));
const semainesWeekend = (h) =>
  new Set(seancesTerminees(h).filter((s) => estWeekend(s.date_locale)).map((s) => indexSemaine(s.date_locale)));

// ---------- les 15 badges ----------
const brut = {
  // B01 Premier coup de pouce : un indice utilisé, puis réussite du même exercice dans la même séance.
  B01: (h) =>
    h.tentatives.some(
      (a) =>
        a.indice_niveau >= 1 &&
        h.tentatives.some(
          (b) => b.item_id === a.item_id && b.seance_id === a.seance_id && b.correct === true && b.ordre >= a.ordre,
        ),
    ),

  // B02 Plus besoin d'indice : réussite avec indice en séance S1, puis, dans une séance
  // ultérieure, réussite SANS indice (1re ou 2e tentative) sur un exercice de la même famille.
  B02: (h) =>
    h.tentatives.some((a) => {
      if (!(a.correct === true && a.indice_niveau >= 1)) return false;
      const sa = seanceDe(h, a.seance_id);
      if (!sa) return false;
      return h.tentatives.some((b) => {
        const sb = seanceDe(h, b.seance_id);
        return b.famille_id === a.famille_id && b.correct === true && b.indice_niveau === 0 && sb && sb.ordre > sa.ordre;
      });
    }),

  // B03 Je me corrige : au moins 3 exercices (cumul) avec 1re tentative fausse (ni « Je passe » ni erreur rapide),
  // puis 2e tentative juste, sans indice aux deux.
  B03: (h) => {
    const groupes = new Map();
    for (const a of h.tentatives) {
      const cle = `${a.seance_id}|${a.item_id}`;
      if (!groupes.has(cle)) groupes.set(cle, []);
      groupes.get(cle).push(a);
    }
    let n = 0;
    for (const g of groupes.values()) {
      const a1 = g.find((a) => a.numero_tentative === 1);
      const a2 = g.find((a) => a.numero_tentative === 2);
      if (a1 && a2 && !a1.correct && !a1.passe && !a1.rapide && a1.indice_niveau === 0 && a2.correct && a2.indice_niveau === 0) n += 1;
    }
    return n >= 3;
  },

  // B04 Retour sur une erreur : un exercice de la famille F faux (ni « Je passe » ni erreur rapide) et jamais corrigé
  // dans sa séance, puis un exercice de la même famille F réussi SANS AIDE (1re tentative, sans indice)
  // dans une séance dont la date_locale est strictement postérieure.
  B04: (h) =>
    h.tentatives.some((a) => {
      if (a.correct || a.passe || a.rapide) return false;
      const sa = seanceDe(h, a.seance_id);
      if (!sa) return false;
      const corrigeeLeMemeJour = h.tentatives.some(
        (c) => c.item_id === a.item_id && c.seance_id === a.seance_id && c.correct,
      );
      if (corrigeeLeMemeJour) return false;
      return h.tentatives.some((b) => {
        const sb = seanceDe(h, b.seance_id);
        return b.famille_id === a.famille_id && reussiSeul(b) && sb && sb.date_locale > sa.date_locale;
      });
    }),

  // B05 Erreur apprivoisée : après qu'une erreur E a été retenue par le moteur, les 5 premières
  // tentatives (1re tentative, hors « Je passe ») sur des exercices EXPOSANT E ne contiennent aucune erreur E,
  // et sont réparties sur au moins 2 séances.
  B05: (h) =>
    h.erreurs_retenues.some((r) => {
      const apres = trier(
        h.tentatives.filter(
          (a) => a.ordre > r.ordre && a.numero_tentative === 1 && !a.passe && a.expose.includes(r.erreur_type),
        ),
      );
      const cinq = apres.slice(0, 5);
      return cinq.length === 5 && cinq.every((a) => a.erreur_type !== r.erreur_type) && new Set(cinq.map((a) => a.seance_id)).size >= 2;
    }),

  // B06 Première mission : au moins une séance terminée (écran de fin atteint ET >= 5 exercices répondus).
  B06: (h) => seancesTerminees(h).length >= 1,

  // B07 Face au Gardien : un défi du Gardien mené jusqu'à la dernière question, quel que soit le résultat.
  // v3.1 (E5) : seuls les défis du Gardien (séries A et B) comptent, pas les visites (R1, C1, C2, ENTRETIEN).
  B07: (h) => h.defis.some((d) => estDefiGardien(d) && d.questions_total > 0 && d.questions_traitees >= d.questions_total),

  // B08 Je retente : défi d'une compétence C mené jusqu'au bout dans une séance ultérieure,
  // alors qu'un défi antérieur de C n'avait pas été validé.
  // v3.1 (E5) : d1 et d2 sont des défis du Gardien ; le rejeu d'une série ratée (essai 2) déclenche B08 (décision Q24).
  B08: (h) =>
    h.defis.some(
      (d1) =>
        estDefiGardien(d1) &&
        d1.valide === false &&
        h.defis.some(
          (d2) =>
            estDefiGardien(d2) &&
            d2.competence_id === d1.competence_id &&
            d2.ordre > d1.ordre &&
            d2.seance_id !== d1.seance_id &&
            d2.questions_total > 0 &&
            d2.questions_traitees >= d2.questions_total,
        ),
    ),

  // B09 Rendez-vous tenu : séances terminées un week-end de deux semaines ISO consécutives.
  B09: (h) => {
    const w = semainesWeekend(h);
    return [...w].some((i) => w.has(i + 1));
  },

  // B10 Bon retour : séance terminée au moins 14 jours après la séance terminée précédente.
  B10: (h) => {
    const t = seancesTerminees(h);
    return t.some((s, i) => i > 0 && ecartJours(t[i - 1].date_locale, s.date_locale) >= 14);
  },

  // B11 Cinq week-ends : 5 semaines ISO distinctes (consécutives ou non) avec une séance terminée un samedi ou dimanche.
  B11: (h) => semainesWeekend(h).size >= 5,

  // B12 Première île éclairée : une compétence passe au statut Autonome.
  // v3.1 (E6) : la chute Consolidé -> Autonome (entretien raté) n'est pas une « première île éclairée ».
  B12: (h) => h.statuts.some((s) => s.vers === 'autonome' && s.de !== 'consolide'),

  // B13 Savoir solide : une compétence passe au statut Consolidé.
  B13: (h) => h.statuts.some((s) => s.vers === 'consolide'),

  // B14 Trois trésors : 3 trésors différents lus jusqu'au bouton « Suivant ».
  B14: (h) => new Set(h.tresors_lus.filter((t) => t.lu === true).map((t) => t.tresor_id)).size >= 3,

  // B15 Autour du monde : au moins un trésor lu dans chacune de 3 catégories différentes.
  B15: (h) => new Set(h.tresors_lus.filter((t) => t.lu === true).map((t) => t.categorie)).size >= 3,
};

export const BADGES = Object.fromEntries(Object.entries(brut).map(([id, f]) => [id, (h) => f(normaliser(h))]));
export const ORDRE_BADGES = Object.keys(BADGES);

// Évaluation en fin de séance. Attribution unique : l'appelant n'enregistre comme obtenus
// que `annonces` ; les `differes` restent vrais et seront annoncés à la séance suivante.
export function badgesAAnnoncer(historique, obtenus = [], maxParSeance = 2) {
  const deja = new Set(obtenus);
  const nouveaux = ORDRE_BADGES.filter((id) => !deja.has(id) && BADGES[id](historique));
  return { nouveaux, annonces: nouveaux.slice(0, maxParSeance), differes: nouveaux.slice(maxParSeance) };
}
