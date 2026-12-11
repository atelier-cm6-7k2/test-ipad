// parent.mjs : logique PURE de la zone parent (4d-1) : rappel de sauvegarde, calcul de contrôle, tableau simple des niveaux,
// réponses acceptées en forme tolérée, carte de protection du stockage. Aucun DOM, aucun accès au stockage : tout est passé en paramètre.
export const SEUIL_RAPPEL_JOURS = 7;
export const CLE_DERNIER_EXPORT = 'dernier_export';        // meta : date ISO du dernier export RÉUSSI (ou de la sauvegarde importée)
export const CLE_PERSISTANCE = 'persistance';              // meta : { accorde, disponible, date } : dernière réponse du système
const JOUR = 86400000;

// Nombre de jours entiers entre deux dates (AAAA-MM-JJ ou ISO complet), sur la date SEULE (jour civil, sans heure d'été).
export function joursEntre(a, b) {
  const t = (x) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(x)); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; };
  const d = (t(b) - t(a)) / JOUR; return Number.isFinite(d) ? Math.round(d) : null;
}

// Carte « Dernière sauvegarde » (Q76) : zone parent seulement, à partir de 7 jours sans export, sans blocage.
// Référence : le dernier export réussi ; à défaut, le premier jour de séance (rien à sauvegarder = aucune carte).
export function rappelSauvegarde({ dernierExport, premiereDate, aujourdhui }) {
  const ref = dernierExport || premiereDate || null;
  if (!ref) return { afficher: false, jamais: !dernierExport, jours: null, texte: 'Aucune donnée à sauvegarder pour l’instant.' };
  const jours = joursEntre(ref, aujourdhui);
  if (jours === null) return { afficher: false, jamais: !dernierExport, jours: null, texte: 'Date de dernière sauvegarde illisible.' };
  const jamais = !dernierExport;
  const quand = jours <= 0 ? 'aujourd’hui' : jours === 1 ? 'hier' : `il y a ${jours} jours`;
  const texte = jamais ? (jours <= 0 ? 'Aucune sauvegarde pour l’instant (première séance aujourd’hui).' : `Aucune sauvegarde depuis la première séance (${quand}).`) : `Dernière sauvegarde : ${quand}.`;
  return { afficher: jours >= SEUIL_RAPPEL_JOURS, jamais, jours, texte };
}

// Calcul de contrôle de l'entrée (appui long puis calcul) : (a × b) + c, hors de portée d'un enfant de CM1 sans calculer. PAS une sécurité forte.
export function calculParent(rng) {
  const tire = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  const a = tire(12, 19), b = tire(12, 19), c = tire(11, 49);
  return { question: `${a} × ${b} + ${c}`, reponse: String(a * b + c) };
}

export const NOM_MATIERE = { FRA: 'Les fractions', ACC: 'L’accord sujet-verbe' };
export const REGLES_TOLEREES = {
  pronom: 'pronom devant le verbe', auxiliaire: 'auxiliaire accepté avec le verbe', encadrement: 'encadrement (« entre … et … »)', fraction_equivalente: 'fraction équivalente',
};
export const libelleRegle = (r) => REGLES_TOLEREES[r] || String(r);

// Tableau simple : un rang par niveau (fractions puis accord), dans l'ordre du moteur. Aucune interprétation, tout vient de l'état enregistré.
export function tableauNiveaux({ etat, tentatives = [], statutsAffiches = {} }) {
  if (!etat || !etat.niveaux) return [];
  const derniere = new Map(); const toleres = new Map();
  for (const t of tentatives) {
    if (t.contexte !== 'prerequis' && t.date && (!derniere.has(t.competence_id) || t.date > derniere.get(t.competence_id))) derniere.set(t.competence_id, t.date);
    if (t.tolerance) toleres.set(t.competence_id, (toleres.get(t.competence_id) || 0) + 1);
  }
  // Ouverture à la main (D4 réduite) : seulement le PROCHAIN niveau fermé de chaque matière (jamais un saut de plusieurs niveaux).
  const prochain = new Map();
  for (const n of Object.values(etat.niveaux)) if (!n.ouvert && (!prochain.has(n.matiere) || n.rang < prochain.get(n.matiere))) prochain.set(n.matiere, n.rang);
  return Object.values(etat.niveaux).sort((x, y) => (x.matiere === y.matiere ? x.rang - y.rang : x.matiere === 'FRA' ? -1 : 1)).map((n) => ({
    ouvrable: !n.ouvert && prochain.get(n.matiere) === n.rang,
    id: n.competence_id, matiere: n.matiere, rang: n.rang, nom: `${NOM_MATIERE[n.matiere] || n.matiere}, niveau ${n.rang}`,
    ouvert: !!n.ouvert, statut: n.statut,
    libelle: !n.ouvert ? 'Pas encore ouvert' : (statutsAffiches[n.statut] || n.statut),
    ouvert_par_parent: !!n.ouvert_par_parent, derniere_date: derniere.get(n.competence_id) || null, nb_toleres: toleres.get(n.competence_id) || 0,
  }));
}

// Dernières réponses acceptées en forme tolérée : la réponse de l'enfant (brute) et la règle appliquée. Les plus récentes d'abord.
export function reponsesToleres(tentatives, limite = 10) {
  return tentatives.filter((t) => t.tolerance).sort((a, b) => (b.ms || 0) - (a.ms || 0)).slice(0, limite).map((t) => {
    const e = (t.essais || []).find((x) => x.resultat === 'juste') || {};
    return { date: t.date, competence_id: t.competence_id, item_id: t.item_id, reponse: e.reponse ?? null, regle: t.tolerance, regle_libelle: libelleRegle(t.tolerance) };
  });
}

// Protection du stockage : un refus ou une absence de l'API se dit au parent, avec le geste qui compense (exporter chaque semaine).
export function messageStockage(p) {
  if (!p || p.disponible === false) return { ok: false, texte: 'Cet iPad ne permet pas de savoir si le stockage est protégé. Exportez la sauvegarde une fois par semaine.' };
  if (p.accorde) return { ok: true, texte: 'Le stockage est protégé par le système.' };
  return { ok: false, texte: 'Le système n’a pas accordé la protection du stockage : en cas de manque de place, l’iPad pourrait effacer les données. Exportez la sauvegarde une fois par semaine.' };
}

// Quelle date compte comme « premier jour » : la plus ancienne séance enregistrée, sinon la plus ancienne tentative.
export function premiereDate(seances = [], tentatives = []) {
  const ds = [...seances.map((s) => s.date), ...tentatives.map((t) => t.date)].filter(Boolean).sort();
  return ds[0] || null;
}
