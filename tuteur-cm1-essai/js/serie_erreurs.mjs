// serie_erreurs.mjs : « erreurs refaites » (serie-2c, décision PM 194). Fonctions PURES : ni DOM, ni horloge, ni base.
//  - Un exercice raté ou passé peut revenir au plus tôt 5 jours plus tard ; réussi, il ne revient plus pour cette raison ; au 3e échec de suite il s'arrête et le parent voit « à travailler ensemble ».
//  - Au plus 4 par séance longue (2 maths, 1 français, 1 logique ou anglais), 2 par séance courte ; jamais en première ni en dernière place des exercices ; chacun prend la place d'un exercice de SA matière (la répartition par matière ne bouge jamais).
//  - Une question de lecture ne revient jamais seule. Rien n'est annoncé à l'enfant (l'étape garde la même forme ; seule la marque `refait` est écrite, pour le parent).
//  - Réglage éteint : cette fonction n'est jamais appelée, le tirage est identique à serie-2b.
import { creerAleatoire } from './serie_generateur.mjs';
import { construireCompteRendu } from './compte_rendu.mjs';

export const DELAI_JOURS = 5;
export const MAX_LONGUE = Object.freeze({ total: 4, maths: 2, francais: 1, autre: 1 });
export const MAX_COURTE = 2;
export const ECHECS_MAX = 3;

const jours = (d) => { const [a, m, j] = d.split('-').map(Number); return Math.floor(Date.UTC(a, m - 1, j) / 86400000); };

// Historique de chaque exercice d'après les séances déjà jouées (les erreurs déjà enregistrées comptent).
// Renvoie Map(id -> { echecs, attente (doit revenir une fois), vue (date de la dernière fois où l'enfant l'a vu), arret (ne revient plus : passé à la reprise), modifie, derniere_ms }).
// serie-2e (décisions 217 à 219, 238, 243) :
//  - juste : remis à zéro ; juste avec le 3e indice (hors reprise) : revient UNE fois, sans compter comme un échec ;
//  - passé : revient une fois ; passé À LA REPRISE : ne revient plus, même s'il avait été raté avant, et figure dans « À travailler ensemble » ;
//  - raté : un échec de plus ; « Énoncé pas clair » : ne compte pas, mais le délai de 5 jours repart de ce jour ;
//  - jamais de retour moins de 5 jours après la dernière fois où l'exercice a été vu (hors note « À retravailler »).
export function historiqueErreurs(seances, ctx, notes = {}) {
  const h = new Map();
  for (const s of [...seances].sort((a, b) => a.debut_ms - b.debut_ms)) {
    const cr = construireCompteRendu(s, ctx);
    for (const l of cr.lignes) {
      if (l.genre !== 'exercice') continue; const id = (s.emplacements.find((e) => e.emplacement === l.emplacement) || {}).id; if (!id) continue;
      const x = h.get(id) || { echecs: 0, attente: false, vue: null, arret: false, modifie: false };
      const vu = { derniere_ms: s.debut_ms, vue: s.date };
      if (l.modifie || !l.copie) { h.set(id, { ...x, modifie: true, ...vu }); continue; }       // exercice supprimé ou dont la correction a changé : il ne revient pas
      if (l.statut === 'juste') h.set(id, { echecs: 0, attente: (l.indices || 0) >= 3 && !l.refait, vue: s.date, arret: false, modifie: false, derniere_ms: s.debut_ms });
      else if (l.statut === 'passe') h.set(id, l.refait ? { ...x, modifie: false, attente: false, arret: true, ...vu } : { ...x, modifie: false, attente: true, ...vu });
      else { const n = notes[`${s.id}|${id}`]; if (n && n.etat === 'pas_clair') h.set(id, { ...x, modifie: false, ...vu }); else { const echecs = x.echecs + 1; h.set(id, { ...x, modifie: false, echecs, attente: true, arret: echecs >= ECHECS_MAX, ...vu }); } }
    }
  }
  return h;
}
// serie-2g (décision PM 336) : y a-t-il au moins un exercice « à revoir » en attente de revenir ? (raté ou passé, pas arrêté, encore présent)
export const enAttente = (h) => [...h.values()].some((x) => x.attente === true && !x.arret && !x.modifie);
// « À travailler ensemble » : ids ratés 3 fois de suite, ou passés à la reprise.
export const aTravaillerEnsemble = (h) => [...h].filter(([, x]) => (x.echecs >= ECHECS_MAX || x.arret) && !x.modifie).map(([id]) => id).sort();
// Erreurs prêtes à revenir : au moins 5 jours depuis la dernière fois vue, pas arrêtée, exercice présent. Le plus ancien d'abord.
export function erreursPretes(h, aujourdhui, exOf, notes = {}) {
  const out = [];
  // « À retravailler » (note du parent, décision 195) : l'exercice revient dès la séance d'un autre jour, tant qu'il n'a pas été rejoué depuis la séance notée.
  for (const n of Object.values(notes)) {
    if (n.etat !== 'a_retravailler' || !n.seance_date || n.seance_date >= aujourdhui) continue; const x = h.get(n.exercice); if (x && (x.modifie || (x.derniere_ms || 0) > n.seance_debut_ms)) continue; const e = exOf(n.exercice); if (!e || e.texte_id !== undefined) continue;
    out.push({ id: n.exercice, domaine: e.domaine, depuis: '0000-' + n.seance_date, note: true });
  }
  for (const [id, x] of h) { if (x.modifie || x.arret || !x.attente || x.echecs >= ECHECS_MAX || !x.vue) continue; if (jours(aujourdhui) - jours(x.vue) < DELAI_JOURS) continue; const e = exOf(id); if (!e || e.texte_id !== undefined) continue; out.push({ id, domaine: e.domaine, depuis: x.vue }); }
  const vus_ = new Set(); return out.filter((o) => (vus_.has(o.id) ? false : (vus_.add(o.id), true))).sort((a, b) => (a.depuis < b.depuis ? -1 : a.depuis > b.depuis ? 1 : a.id < b.id ? -1 : 1));
}

// Remplace dans `etapes` des exercices par des erreurs à refaire. exOf(id) -> { domaine, texte_id? }. Renvoie { etapes, refaits: [ids] }.
export function injecterErreurs({ etapes, pretes, longue, exOf, graine }) {
  const rnd = creerAleatoire(`${graine}|erreurs`);
  const pos = etapes.map((e, i) => (e.type === 'exercice' ? i : -1)).filter((i) => i >= 0);
  if (pos.length < 3 || !pretes.length) return { etapes, refaits: [] };
  const deja = new Set(etapes.filter((e) => e.type === 'exercice').map((e) => e.id));
  const libres = pos.slice(1, -1).filter((i) => { const e = exOf(etapes[i].id); return e && e.texte_id === undefined && !etapes[i].bloc_mots; });        // ni la première ni la dernière place, ni une question de lecture
  const sortie = etapes.map((e) => ({ ...e })); const refaits = []; const comptes = { maths: 0, francais: 0, autre: 0 };
  const plafond = (d) => (!longue ? MAX_COURTE : d === 'maths' ? MAX_LONGUE.maths : d === 'francais' ? MAX_LONGUE.francais : MAX_LONGUE.autre);
  const cle = (d) => (d === 'maths' || d === 'francais' ? d : 'autre');
  const max = longue ? MAX_LONGUE.total : MAX_COURTE;
  for (const p of pretes) {
    if (refaits.length >= max) break; if (deja.has(p.id)) continue;
    if (longue && comptes[cle(p.domaine)] >= plafond(p.domaine)) continue;
    const places = libres.filter((i) => { const e = exOf(sortie[i].id); return !sortie[i].refait && e && e.domaine === p.domaine; });
    if (!places.length) continue;
    const i = places[Math.floor(rnd() * places.length)];
    sortie[i] = { emplacement: sortie[i].emplacement, type: 'exercice', id: p.id, refait: true }; deja.add(p.id); refaits.push(p.id); comptes[cle(p.domaine)]++;
  }
  return { etapes: sortie, refaits };
}
