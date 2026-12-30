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

// serie-1j (décision 143) : code à 4 chiffres, rangé dans meta (cle « code_parent », { code }). Pas une sécurité forte : il évite que l'enfant entre au hasard.
export const CLE_CODE_PARENT = 'code_parent';
export const codeValide = (c) => typeof c === 'string' && /^\d{4}$/.test(c);
export const codeEnregistre = (v) => (v && codeValide(v.code) ? v.code : null);
// Calcul long, pour un code oublié : deux multiplications à deux chiffres.
export function calculParentLong(rng) {
  const tire = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  const a = tire(21, 49), b = tire(21, 49), c = tire(21, 49), d = tire(21, 49);
  return { question: `${a} × ${b} + ${c} × ${d}`, reponse: String(a * b + c * d) };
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
// serie-2g (décision PM 303) : les séances de la série (liste `serie_index` : { id, date }) comptent aussi. Avant, une famille qui n'utilisait que la série et n'avait jamais sauvegardé n'était jamais prévenue.
export function premiereDate(seances = [], tentatives = [], seancesSerie = []) {
  const ds = [...seances.map((s) => s.date), ...tentatives.map((t) => t.date), ...(Array.isArray(seancesSerie) ? seancesSerie : []).map((s) => s && s.date)].filter((d) => typeof d === 'string' && d).sort();
  return ds[0] || null;
}

// Accord du pluriel en français : 0 et 1 au singulier.
export const compteur = (n, un, plusieurs) => `${n} ${n < 2 ? un : plusieurs}`;

// ---- 4d-3 : « Aujourd'hui : rien à travailler » (D5), indicateurs de contenu (Q79), alerte « la date a reculé » (D6) ----
const nomNiveau = (id) => { const m = /^([A-Z]+)-N(\d+)$/.exec(String(id)); return m ? `${NOM_MATIERE[m[1]] || m[1]}, niveau ${m[2]}` : String(id); };
export const nomsNiveaux = (ids) => (ids || []).map(nomNiveau).join(' ; ');
const jjmmaaaa = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');

// La séance du jour qui s'est terminée « vide » (hors bonus), ou null.
export function seanceVideDuJour(seances, aujourdhui) {
  return (seances || []).find((s) => s && s.date === aujourdhui && !s.bonus && s.fin_detail && s.fin_detail.vide) || null;
}

// Raisons pour lesquelles il n'y avait rien à travailler, calculées depuis l'état (jamais stockées). Une liste : plusieurs peuvent s'appliquer.
// entree : { seanceVide, etat, alertes, restants, aujourdhui }. Renvoie null s'il n'y a pas de séance vide aujourd'hui.
export function rienATravailler({ seanceVide, etat, alertes = [], restants = null, aujourdhui }) {
  if (!seanceVide) return null;
  const code = seanceVide.fin_detail.raison_vide || null; const raisons = [];
  if (code === 'desactive') raisons.push({ cle: 'entretien_desactive', texte: 'L’entretien libre est désactivé : il aurait pu compléter une séance sans contenu à servir.' });
  else if (code === 'deja_fait') raisons.push({ cle: 'entretien_deja_fait', texte: 'L’entretien libre a déjà eu lieu aujourd’hui (une fois par jour) : il ne se représente pas.' });
  else if (code === 'aucun_niveau') raisons.push({ cle: 'entretien_aucun_niveau', texte: 'L’entretien libre n’a pas pu être proposé : aucun niveau de cette matière n’est encore réussi.' });
  else if (code === 'pas_assez_exercices') raisons.push({ cle: 'entretien_pas_assez', texte: 'L’entretien libre n’a pas pu être proposé : moins de 3 exercices disponibles dans les niveaux réussis.' });
  const manquant = alertes.filter((a) => a.type === 'prerequis_contenu_manquant');
  const sansContenu = restants && restants.sans_contenu ? restants.sans_contenu : [];
  if (manquant.length || sansContenu.length) {
    const ids = [...new Set([...manquant.map((a) => a.competence_id), ...sansContenu])];
    raisons.push({ cle: 'attente_contenu', texte: `C’est le contenu qui manque, pas l’enfant : ${nomsNiveaux(ids)} attend des exercices validés.` });
  }
  const attentes = Object.values((etat && etat.niveaux) || {}).filter((n) => n.defi && n.defi.etat === 'ATTENTE' && !n.defi.bloque_contenu && n.defi.prete && n.defi.prete > aujourdhui).map((n) => n.defi.prete).sort();
  if (attentes.length) raisons.push({ cle: 'attente_date', texte: `Un défi est en attente jusqu’au ${jjmmaaaa(attentes[0])}.` });
  if (restants && restants.nombre === 0 && !sansContenu.length) raisons.push({ cle: 'tout_acquis', texte: 'Tous les niveaux qui ont du contenu sont consolidés : l’enfant a tout réussi pour l’instant.' });
  return { code, raisons: raisons.length ? raisons : [{ cle: 'aucune_precision', texte: 'La séance du jour n’avait rien à proposer.' }] };
}

// Deux chiffres séparés (Q79).
export function indicateursContenu(restants) {
  if (!restants) return null;
  return { restants: restants.nombre, par_matiere: restants.par_matiere || {}, sans_contenu: restants.sans_contenu || [], nombre_sans_contenu: restants.nombre_sans_contenu || 0 };
}

// D6 : la date de l'iPad est antérieure à la dernière date enregistrée (séance, tentative ou création de l'état). Renvoie null si tout va bien.
export function dateReculee({ aujourdhui, seances = [], tentatives = [], etat = null, seancesSerie = [] }) {
  let derniere = null;
  const voir = (d) => { if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && (!derniere || d > derniere)) derniere = d; };
  for (const s of seances) voir(s && s.date);
  for (const t of tentatives) voir(t && t.date);
  for (const e of seancesSerie) voir(e && e.date);      // serie-2g, étape 6 : les séances de la série comptent aussi (une famille qui n'utilise que la série est prévenue)
  if (etat) voir(etat.cree_le);
  return derniere && aujourdhui < derniere ? { aujourdhui, derniere } : null;
}
