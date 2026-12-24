// serie_tirage.js : tirage et composition d'une séance de la série (fonctions PURES : ni DOM, ni horloge, ni base ; l'aléa vient d'une graine enregistrée).
// Règles (décisions PM 16, 29, 30 ; format série § 7) :
//  - étiquettes candidates = étiquettes cochées par le parent (statut « ouvert ») ; sans coche : toutes les étiquettes ouvertes qui ont des exercices, la moins récemment vue d'abord ;
//  - au plus `domaines_max` domaines par séance, de `exercices_par_domaine.min` à `.max` exercices par domaine (valeurs du fichier de configuration, jamais écrites ici) ;
//  - exercices jamais vus d'abord (décision PM 126), puis le niveau le plus proche du niveau choisi, puis les moins récemment vus ; « jamais d'échec » : si le stock manque, on reprend des exercices déjà vus
//    (puis d'un autre niveau) et le parent voit « stock bas » ;
//  - exercices neutres + exercices habillés par le thème choisi (« sans thème » : neutres seulement) ;
//  - un top chrono (un générateur du niveau choisi) et une mission sur papier, chacun compté comme un emplacement.
import { creerAleatoire, CATEGORIES } from './serie_generateur.mjs';

export const TYPES_CORRIGES = ['saisie_nombre', 'saisie_texte', 'qcm', 'vrai_faux'];
export const SEUIL_STOCK_BAS_DEFAUT = 4;
export const NIVEAUX = [1, 2, 3];

const themeDe = (ex, ens) => (ex.theme_id !== undefined ? ex.theme_id : (ens.en_tete.theme_id !== undefined ? ens.en_tete.theme_id : null));
const autorise = (ex, ens, themeId) => { const t = themeDe(ex, ens); return t === null || t === (themeId || null); };

// Exercices corrigés utilisables pour un thème, et missions sur papier utilisables. Chaque entrée : { ex, ens }.
export function constituerReserve(ensembles, themeId) {
  const corriges = []; const missions = [];
  for (const id of Object.keys(ensembles).sort()) {
    const ens = ensembles[id];
    for (const ex of ens.exercices) {
      if (!autorise(ex, ens, themeId)) continue;
      if (TYPES_CORRIGES.includes(ex.type)) corriges.push({ ex, ens }); else if (ex.type === 'mission_papier') missions.push({ ex, ens });
    }
  }
  return { corriges, missions };
}

// Réglages de la sélection du parent (stockés dans meta, « serie_selection ») ramenés à des valeurs permises.
export function normaliserSelection(saisie, { etiquettes, themes }) {
  const s = saisie && typeof saisie === 'object' && !Array.isArray(saisie) ? saisie : {};
  const codes = Array.isArray(s.etiquettes) ? s.etiquettes.filter((c, i, l) => etiquettes.has(c) && etiquettes.get(c).statut === 'ouvert' && l.indexOf(c) === i) : [];
  const cats = ['auto', ...CATEGORIES];
  return {
    etiquettes: codes,
    niveau: NIVEAUX.includes(s.niveau) ? s.niveau : 1,
    theme_id: typeof s.theme_id === 'string' && themes.has(s.theme_id) ? s.theme_id : null,
    chrono_actif: s.chrono_actif === undefined ? true : s.chrono_actif === true,
    chrono_categorie: cats.includes(s.chrono_categorie) ? s.chrono_categorie : 'melange',      // décision PM 75 : « Mélange » par défaut
    chrono_visible: s.chrono_visible === true,
    mission: s.mission === undefined ? true : s.mission === true,
    date_coches: typeof s.date_coches === 'string' ? s.date_coches : null,
  };
}

const dernierVu = (liste, vus) => liste.reduce((m, { ex }) => { const v = vus[ex.id]; return v && v > m ? v : m; }, '');

// Stock d'une étiquette : nombre d'exercices utilisables (tous niveaux), au niveau choisi, et au niveau choisi jamais vus.
export function stockEtiquette(reserve, code, niveau, vus = {}) {
  const l = reserve.corriges.filter(({ ex }) => ex.etiquette === code);
  const auNiveau = l.filter(({ ex }) => ex.niveau === niveau);
  return { total: l.length, au_niveau: auNiveau.length, non_vus: auNiveau.filter(({ ex }) => !vus[ex.id]).length };
}
export const stockBas = (stock, seuil = SEUIL_STOCK_BAS_DEFAUT) => stock.non_vus < seuil;

// Catégorie du top chrono jouée le moins récemment (au niveau choisi) ; égalité : ordre de la liste.
export function categorieChronoAuto(records, niveau) {
  let meilleure = CATEGORIES[0]; let ref = null;
  for (const c of CATEGORIES) { const d = (records && records[`${c}|${niveau}`] && records[`${c}|${niveau}`].dernier) || ''; if (ref === null || d < ref) { ref = d; meilleure = c; } }
  return meilleure;
}

const classer = (liste, cle, rnd) => liste.map((x) => ({ x, k: cle(x), r: rnd() })).sort((a, b) => { for (let i = 0; i < a.k.length; i++) { if (a.k[i] < b.k[i]) return -1; if (a.k[i] > b.k[i]) return 1; } return a.r - b.r; }).map((o) => o.x);

// composerSeance : renvoie { etapes, domaines, etiquettes, alertes }.
//  etapes : [{ emplacement, type: 'top_chrono'|'exercice'|'mission_papier', id | generateur_id, categorie, niveau, graine }]
//  alertes : [{ etiquette, motif: 'stock_bas'|'deja_vus'|'autre_niveau'|'manque' }] (pour le parent, jamais pour l'enfant).
export function composerSeance({ reserve, etiquettes, selection, vus = {}, composition, dureeMin, graine, generateurs, records = {}, seuil = SEUIL_STOCK_BAS_DEFAUT }) {
  if (composition.longue && dureeMin >= composition.longue.duree_min_seuil) return composerSeanceLongue({ reserve, etiquettes, selection, vus, composition, graine, generateurs, records, seuil });
  const rnd = creerAleatoire(graine);
  const niveau = selection.niveau;
  const avecExercices = new Set(reserve.corriges.map(({ ex }) => ex.etiquette));
  const ouvertes = [...etiquettes.values()].filter((e) => e.statut === 'ouvert' && avecExercices.has(e.code));
  let codes = selection.etiquettes.filter((c) => avecExercices.has(c) && etiquettes.has(c) && etiquettes.get(c).statut === 'ouvert');
  if (codes.length === 0) codes = ouvertes.map((e) => e.code);
  const parEtiquette = (c) => reserve.corriges.filter(({ ex }) => ex.etiquette === c);
  // Domaines : ceux des étiquettes candidates, le moins récemment travaillé d'abord.
  const domainesDe = new Map();
  for (const c of codes) { const d = etiquettes.get(c).domaine; if (!domainesDe.has(d)) domainesDe.set(d, []); domainesDe.get(d).push(c); }
  const dernierDomaine = (d) => domainesDe.get(d).reduce((m, c) => { const v = dernierVu(parEtiquette(c), vus); return v > m ? v : m; }, '');
  const domaines = classer([...domainesDe.keys()], (d) => [dernierDomaine(d)], rnd).slice(0, composition.domaines_max);
  const { min, max } = composition.exercices_par_domaine;
  const parDomaine = Math.max(min, Math.min(max, Math.round(dureeMin / 5)));
  const alertes = []; const etapes = []; let emplacement = 0; const utilisees = [];
  const noter = (etiquette, motif) => { if (!alertes.some((a) => a.etiquette === etiquette && a.motif === motif)) alertes.push({ etiquette, motif }); };

  const chronoCat = selection.chrono_categorie === 'auto' ? categorieChronoAuto(records, niveau) : selection.chrono_categorie;
  const gen = [...generateurs.values()].find((g) => g.categorie === chronoCat && g.niveau === niveau);
  if (selection.chrono_actif && gen) etapes.push({ emplacement: ++emplacement, type: 'top_chrono', generateur_id: gen.id, categorie: gen.categorie, niveau, graine: `${graine}|chrono|${gen.id}` });

  for (const d of domaines) {
    const cs = classer(domainesDe.get(d), (c) => [dernierVu(parEtiquette(c), vus)], rnd).slice(0, 2);       // au plus 2 étiquettes par domaine
    const quotas = cs.map((_, i) => Math.floor(parDomaine / cs.length) + (i < parDomaine % cs.length ? 1 : 0));
    const dejaPris = new Set(); const bloc = [];
    cs.forEach((c, i) => {
      const candidats = classer(parEtiquette(c), ({ ex }) => [vus[ex.id] ? 1 : 0, Math.abs(ex.niveau - niveau), vus[ex.id] || ''], rnd);     // décision PM 126 : jamais vu d'abord, puis le niveau le plus proche, puis le moins récemment vu
      let pris = 0;
      for (const { ex } of candidats) { if (pris >= quotas[i]) break; if (dejaPris.has(ex.id)) continue; dejaPris.add(ex.id); bloc.push(ex); pris++; if (vus[ex.id]) noter(c, 'deja_vus'); if (ex.niveau !== niveau) noter(c, 'autre_niveau'); }
      if (pris < quotas[i]) noter(c, 'manque');
      if (stockBas(stockEtiquette(reserve, c, niveau, vus), seuil)) noter(c, 'stock_bas');
      utilisees.push(c);
    });
    // Mélange léger dans le bloc (alterner les étiquettes), l'ordre reste reproductible.
    for (const ex of classer(bloc, (e) => [e.etiquette === cs[0] ? 0 : 1], rnd)) etapes.push({ emplacement: ++emplacement, type: 'exercice', id: ex.id });
  }
  if (selection.mission && reserve.missions.length) {
    const m = classer(reserve.missions, ({ ex }) => [vus[ex.id] ? 1 : 0, utilisees.includes(ex.etiquette) ? 0 : 1, vus[ex.id] || ''], rnd)[0];     // jamais vue d'abord (non-répétition), puis étiquette travaillée dans la séance
    etapes.push({ emplacement: ++emplacement, type: 'mission_papier', id: m.ex.id });
    if (vus[m.ex.id]) noter(m.ex.etiquette, 'deja_vus');
  }
  return { etapes, domaines, etiquettes: utilisees, alertes, chrono: gen ? gen.id : null };
}

// Étapes du parcours FIXE d'un ensemble (lot d'essai) pour une séance donnée : même forme que composerSeance.
export function etapesDuParcours(ensemble, numeroSeance, generateurs, graine) {
  const par = new Map(ensemble.exercices.map((x) => [x.id, x]));
  const etapes = [];
  for (const p of (ensemble.parcours || []).filter((x) => x.seance === numeroSeance).sort((a, b) => a.emplacement - b.emplacement)) {
    for (const id of p.ids) {
      const ex = par.get(id);
      if (p.type === 'top_chrono') { const g = generateurs.get(ex.generateur_id); etapes.push({ emplacement: p.emplacement, type: 'top_chrono', generateur_id: g.id, categorie: g.categorie, niveau: g.niveau, graine: `${graine}|chrono|${g.id}` }); }
      else etapes.push({ emplacement: p.emplacement, type: p.type === 'mission_papier' ? 'mission_papier' : 'exercice', id });
    }
  }
  return etapes;
}

// Séance LONGUE (décision PM 125 ; durée réglée ≥ composition.longue.duree_min_seuil) :
//  top chrono 1 ; 12 exercices ; mission sur papier ; 12 exercices ; top chrono 2 (autre catégorie) ; fin.
//  24 exercices répartis par domaine (maths / français / logique : composition.longue.repartition), au plus `max_par_etiquette` par étiquette
//  (si les étiquettes cochées sont trop peu nombreuses, on relâche ce plafond puis on complète avec les autres domaines : jamais de plantage, l'alerte « manque » est gardée).
//  Priorité au neuf (126) : jamais vu, puis niveau le plus proche, puis le moins récemment vu. Les deux moitiés mélangent les domaines.
export function composerSeanceLongue({ reserve, etiquettes, selection, vus = {}, composition, graine, generateurs, records = {}, seuil = SEUIL_STOCK_BAS_DEFAUT }) {
  const rnd = creerAleatoire(graine); const L = composition.longue; const niveau = selection.niveau;
  const avecExercices = new Set(reserve.corriges.map(({ ex }) => ex.etiquette));
  let codes = selection.etiquettes.filter((c) => avecExercices.has(c) && etiquettes.has(c) && etiquettes.get(c).statut === 'ouvert');
  if (codes.length === 0) codes = [...etiquettes.values()].filter((e) => e.statut === 'ouvert' && avecExercices.has(e.code)).map((e) => e.code);
  const alertes = []; const noter = (etiquette, motif) => { if (!alertes.some((a) => a.etiquette === etiquette && a.motif === motif)) alertes.push({ etiquette, motif }); };
  const pris = new Set(); const parEt = {}; const choisis = new Map();       // domaine -> exercices
  const rang = ({ ex }) => [vus[ex.id] ? 1 : 0, Math.abs(ex.niveau - niveau), vus[ex.id] || ''];
  const candidatsDe = (domaine) => classer(reserve.corriges.filter(({ ex }) => codes.includes(ex.etiquette) && etiquettes.get(ex.etiquette).domaine === domaine), rang, rnd);
  const prendre = (domaine, n, plafond) => {
    const l = choisis.get(domaine) || []; choisis.set(domaine, l);
    for (const { ex } of candidatsDe(domaine)) {
      if (l.length >= n) break; if (pris.has(ex.id)) continue;
      if (plafond !== null && (parEt[ex.etiquette] || 0) >= plafond) continue;
      pris.add(ex.id); parEt[ex.etiquette] = (parEt[ex.etiquette] || 0) + 1; l.push(ex);
      if (vus[ex.id]) noter(ex.etiquette, 'deja_vus'); if (ex.niveau !== niveau) noter(ex.etiquette, 'autre_niveau');
    }
  };
  const domaines = Object.keys(L.repartition);
  for (const d of domaines) prendre(d, L.repartition[d], L.max_par_etiquette);
  const total = 2 * L.exercices_par_moitie;
  const nb = () => [...choisis.values()].reduce((t, l) => t + l.length, 0);
  // Manque : on relâche d'abord le plafond par étiquette dans le domaine, puis on complète avec les autres domaines.
  for (const d of domaines) { if ((choisis.get(d) || []).length < L.repartition[d]) { prendre(d, L.repartition[d], null); } }
  for (const d of domaines) if ((choisis.get(d) || []).length < L.repartition[d]) for (const c of codes) if (etiquettes.get(c).domaine === d) noter(c, 'manque');
  if (nb() < total) {
    for (const d of domaines) { if (nb() >= total) break; const l = choisis.get(d) || []; choisis.set(d, l); for (const { ex } of candidatsDe(d)) { if (nb() >= total) break; if (!pris.has(ex.id)) { pris.add(ex.id); l.push(ex); if (vus[ex.id]) noter(ex.etiquette, 'deja_vus'); } } }
    // domaines hors de la répartition (par exemple anglais) en dernier recours
    if (nb() < total) for (const { ex } of classer(reserve.corriges.filter(({ ex: e }) => codes.includes(e.etiquette) && !pris.has(e.id)), rang, rnd)) { if (nb() >= total) break; const dd = etiquettes.get(ex.etiquette).domaine; if (!choisis.has(dd)) choisis.set(dd, []); choisis.get(dd).push(ex); pris.add(ex.id); }
    if (nb() < total) for (const c of codes) noter(c, 'manque');
  }
  for (const c of codes) if (stockBas(stockEtiquette(reserve, c, niveau, vus), seuil)) noter(c, 'stock_bas');
  // Donne en alternance aux deux moitiés (domaine par domaine), puis mélange chaque moitié.
  const liste = []; for (const [, l] of choisis) for (const ex of l) liste.push(ex);
  const A = []; const B = []; liste.forEach((ex, i) => (i % 2 === 0 ? A : B).push(ex));
  while (A.length > L.exercices_par_moitie && A.length > B.length + 1) B.push(A.pop());
  while (B.length > L.exercices_par_moitie && B.length > A.length + 1) A.push(B.pop());
  const melanger = (l) => classer(l, () => [0], rnd);
  const etapes = []; let emplacement = 0;
  const chronoCat = selection.chrono_categorie === 'auto' ? categorieChronoAuto(records, niveau) : selection.chrono_categorie;
  const gen = [...generateurs.values()].find((g) => g.categorie === chronoCat && g.niveau === niveau);
  const ancien = (c) => (records && records[`${c}|${niveau}`] && records[`${c}|${niveau}`].dernier) || '';
  const autres = CATEGORIES.filter((c) => c !== chronoCat && [...generateurs.values()].some((g) => g.categorie === c && g.niveau === niveau)).sort((a, b) => (ancien(a) < ancien(b) ? -1 : ancien(a) > ancien(b) ? 1 : CATEGORIES.indexOf(a) - CATEGORIES.indexOf(b)));
  const gen2 = autres.length ? [...generateurs.values()].find((g) => g.categorie === autres[0] && g.niveau === niveau) : null;
  const chrono = (g, n) => ({ emplacement: ++emplacement, type: 'top_chrono', generateur_id: g.id, categorie: g.categorie, niveau, graine: `${graine}|chrono${n}|${g.id}` });
  if (selection.chrono_actif && gen) etapes.push(chrono(gen, 1));
  for (const ex of melanger(A)) etapes.push({ emplacement: ++emplacement, type: 'exercice', id: ex.id });
  if (selection.mission && reserve.missions.length) {
    const m = classer(reserve.missions, ({ ex }) => [vus[ex.id] ? 1 : 0, parEt[ex.etiquette] ? 0 : 1, vus[ex.id] || ''], rnd)[0];
    etapes.push({ emplacement: ++emplacement, type: 'mission_papier', id: m.ex.id }); if (vus[m.ex.id]) noter(m.ex.etiquette, 'deja_vus');
  }
  for (const ex of melanger(B)) etapes.push({ emplacement: ++emplacement, type: 'exercice', id: ex.id });
  if (selection.chrono_actif && gen2) etapes.push(chrono(gen2, 2));
  return { etapes, domaines: [...choisis.keys()].filter((d) => choisis.get(d).length), etiquettes: Object.keys(parEt), alertes, chrono: gen ? gen.id : null, longue: true };
}
