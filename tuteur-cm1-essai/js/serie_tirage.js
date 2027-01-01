// serie_tirage.js : tirage et composition d'une séance de la série (fonctions PURES : ni DOM, ni horloge, ni base ; l'aléa vient d'une graine enregistrée).
// Règles (décisions PM 16, 29, 30 ; format série § 7) :
//  - étiquettes candidates = étiquettes cochées par le parent (statut « ouvert ») ; sans coche : toutes les étiquettes ouvertes qui ont des exercices, la moins récemment vue d'abord ;
//  - au plus `domaines_max` domaines par séance, de `exercices_par_domaine.min` à `.max` exercices par domaine (valeurs du fichier de configuration, jamais écrites ici) ;
//  - exercices jamais vus d'abord (décision PM 126), puis le niveau le plus proche du niveau choisi, puis les moins récemment vus ; « jamais d'échec » : si le stock manque, on reprend des exercices déjà vus
//    (puis d'un autre niveau) et le parent voit « stock bas » ;
//  - exercices neutres + exercices habillés par le thème choisi (« sans thème » : neutres seulement) ;
//  - un top chrono (un générateur du niveau choisi) et une mission sur papier, chacun compté comme un emplacement.
import { creerAleatoire, CATEGORIES } from './serie_generateur.mjs';
import { normaliserDelaiIndices } from './serie_indices.mjs';

export const TYPES_CORRIGES = ['saisie_nombre', 'saisie_texte', 'qcm', 'vrai_faux'];
export const SEUIL_STOCK_BAS_DEFAUT = 4;
export const NIVEAUX = [1, 2, 3];
// serie-2c (décision PM 201) : niveau du top chrono, séparé de celui des exercices. « comme » = le niveau des exercices.
// serie-2g (décision PM 287) : « Même niveau partout » (réglage d'avant, par défaut) ou un niveau par matière (maths, français, logique, anglais). La lecture suit le français ; le top chrono garde son propre niveau,
// et « comme les exercices » veut dire, avec un niveau par matière, comme les maths (le top chrono est du calcul). Toute autre matière (ou aucune) : le niveau « partout ».
export const MATIERES_NIVEAU = Object.freeze(['maths', 'francais', 'logique', 'anglais']);
export const niveauDe = (selection, domaine) => (selection.niveau_mode === 'par_matiere' && MATIERES_NIVEAU.includes(domaine) && NIVEAUX.includes(selection.niveaux && selection.niveaux[domaine]) ? selection.niveaux[domaine] : selection.niveau);
export const niveauChrono = (selection) => (selection.chrono_niveau === 1 || selection.chrono_niveau === 2 || selection.chrono_niveau === 3 ? selection.chrono_niveau : niveauDe(selection, 'maths'));

const themeDe = (ex, ens) => (ex.theme_id !== undefined ? ex.theme_id : (ens.en_tete.theme_id !== undefined ? ens.en_tete.theme_id : null));
const autorise = (ex, ens, themeId) => { const t = themeDe(ex, ens); return t === null || t === (themeId || null); };

// serie-1k (décisions PM 153 à 156) : étiquettes d'anglais ouvertes utilisables. Réglage éteint : AUCUN exercice d'anglais, jamais.
// Réglage allumé : étiquettes d'anglais cochées si le parent en a coché, sinon toutes les étiquettes d'anglais ouvertes ; il faut au moins un exercice.
export const estAnglais = (etiquettes, code) => !!etiquettes.get(code) && etiquettes.get(code).domaine === 'anglais';
export function codesAnglais({ reserve, etiquettes, selection }) {
  if (!selection.anglais) return [];
  const avec = new Set(reserve.corriges.map(({ ex }) => ex.etiquette));
  const ouverts = [...etiquettes.values()].filter((e) => e.domaine === 'anglais' && e.statut === 'ouvert' && avec.has(e.code)).map((e) => e.code);
  const coches = selection.etiquettes.filter((c) => ouverts.includes(c));
  return coches.length ? coches : ouverts;
}

// Exercices corrigés utilisables pour un thème, et missions sur papier utilisables. Chaque entrée : { ex, ens }.
// serie-2e (décisions PM 227 à 232) : `permis(ex)` = filtre « Vu en classe », appliqué UNE SEULE fois ici (séances courte et longue, complément, erreurs refaites et missions passent toutes par cette réserve).
export function constituerReserve(ensembles, themeId, permis = null) {
  const corriges = []; const missions = []; const textes = new Map();
  for (const id of Object.keys(ensembles).sort()) {
    const ens = ensembles[id];
    for (const t of ens.textes || []) textes.set(t.id, { texte: t, questions: [] });
    for (const ex of ens.exercices) {
      if (!autorise(ex, ens, themeId)) continue;
      if (permis && !permis(ex)) continue;
      // serie-2a (décision PM 165) : une question de lecture ne se tire jamais seule ; elle vient avec son texte et ses deux sœurs.
      if (ex.texte_id !== undefined) { if (textes.has(ex.texte_id)) textes.get(ex.texte_id).questions.push(ex); continue; }
      if (TYPES_CORRIGES.includes(ex.type)) corriges.push({ ex, ens }); else if (ex.type === 'mission_papier') missions.push({ ex, ens });
    }
  }
  const lecture = [...textes.values()].filter((g) => g.questions.length === 3).map((g) => ({ ...g, questions: g.questions.sort((a, b) => a.ordre - b.ordre) }));
  return { corriges, missions, lecture, textes: new Map(lecture.map((g) => [g.texte.id, g])) };
}

// Réglages de la sélection du parent (stockés dans meta, « serie_selection ») ramenés à des valeurs permises.
export function normaliserSelection(saisie, { etiquettes, themes }) {
  const s = saisie && typeof saisie === 'object' && !Array.isArray(saisie) ? saisie : {};
  const codes = Array.isArray(s.etiquettes) ? s.etiquettes.filter((c, i, l) => etiquettes.has(c) && etiquettes.get(c).statut === 'ouvert' && l.indexOf(c) === i) : [];
  const cats = ['auto', ...CATEGORIES];
  return {
    etiquettes: codes,
    niveau: NIVEAUX.includes(s.niveau) ? s.niveau : 1,
    niveau_mode: s.niveau_mode === 'par_matiere' ? 'par_matiere' : 'meme',      // serie-2g, décision PM 287 : « Même niveau partout » par défaut (réglage d'avant conservé)
    niveaux: Object.fromEntries(MATIERES_NIVEAU.map((m) => [m, NIVEAUX.includes(s.niveaux && s.niveaux[m]) ? s.niveaux[m] : (NIVEAUX.includes(s.niveau) ? s.niveau : 1)])),
    theme_id: typeof s.theme_id === 'string' && themes.has(s.theme_id) ? s.theme_id : null,
    chrono_actif: s.chrono_actif === undefined ? true : s.chrono_actif === true,
    chrono_categorie: cats.includes(s.chrono_categorie) ? s.chrono_categorie : 'melange',      // décision PM 75 : « Mélange » par défaut
    chrono_visible: s.chrono_visible === true,
    mission: s.mission === undefined ? true : s.mission === true,
    chrono_niveau: [1, 2, 3].includes(s.chrono_niveau) ? s.chrono_niveau : 'comme',      // serie-2c, décision PM 201 : « comme les exercices » par défaut, ou 1, 2, 3
    erreurs_refaites: s.erreurs_refaites === undefined ? true : s.erreurs_refaites === true,      // serie-2c, décision PM 194 : allumé par défaut
    indices_delai: normaliserDelaiIndices(s.indices_delai),      // serie-2e, décision PM 249 : « Indices disponibles après » : tout de suite, 1 minute (défaut), 2 minutes, jamais
    decouverte: s.decouverte === undefined ? true : s.decouverte === true,      // serie-2g, décision PM 326 : « Moment découverte » allumé par défaut
    clavier_app: s.clavier_app === undefined ? true : s.clavier_app === true,      // serie-2h, décision PM 404 : « Clavier de l'application » allumé par défaut (série ET tuteur)
    mini_lecons: s.mini_lecons === undefined ? true : s.mini_lecons === true,      // serie-2h, décision PM 403 : « Mini-leçons » allumé par défaut
    anglais: s.anglais === true,                      // serie-1k, décision PM 156 : désactivé par défaut
    ecouter: s.ecouter === true,                      // serie-2a, décision PM 168 : « Écouter les mots anglais », éteint par défaut
    date_coches: typeof s.date_coches === 'string' ? s.date_coches : null,
  };
}

// serie-2e (227) : étiquettes cochées par le parent qui ont encore des exercices permis. Le parent a coché quelque chose, mais plus rien n'est utilisable = on ne reprend PAS tous les thèmes en silence.
export const cochesUtilisables = (reserve, etiquettes, selection) => selection.etiquettes.filter((c) => etiquettes.has(c) && etiquettes.get(c).statut === 'ouvert' && (reserve.corriges.some(({ ex }) => ex.etiquette === c) || (reserve.lecture || []).some((g) => g.questions.some((q) => q.etiquette === c))));
export const cochesSansEffet = (reserve, etiquettes, selection) => selection.etiquettes.length > 0 && cochesUtilisables(reserve, etiquettes, selection).length === 0;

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

// serie-2h (décisions PM 378, 402) : « Les 3 mots du jour ». UN seul groupe de 3 mots par séance, ses 3 questions de suite. Ordre : celui de mots_anglais.json ; 1er tour : niveau 1 (reconnaître) pour les 6 groupes,
// 2e tour : niveau 2 (retrouver) ; puis on recommence. Un groupe n'avance que si ses 3 questions ont été vues (calculé sur `vus` : une séance interrompue ne fait pas avancer). Tout vu : on recommence par le moins récemment vu.
export function groupeDuJour({ mots = [], reserve, vus = {} }) {
  const questionsDe = (g, niveau) => reserve.corriges.map(({ ex }) => ex).filter((ex) => ex.etiquette === g.etiquette && ex.niveau === niveau && ex.type === 'qcm').sort((a, b) => (a.id < b.id ? -1 : 1));
  const candidats = [];
  for (const niveau of [1, 2]) for (const g of mots) { const q = questionsDe(g, niveau); if (q.length === 3) candidats.push({ groupe: g, niveau, questions: q }); }
  if (!candidats.length) return null;
  const fait = (c) => c.questions.every((q) => vus[q.id]);
  const premier = candidats.find((c) => !fait(c)); if (premier) return premier;
  const dernier = (c) => c.questions.reduce((m, q) => (vus[q.id] > m ? vus[q.id] : m), '');
  return candidats.map((c, i) => ({ c, i })).sort((a, b) => (dernier(a.c) < dernier(b.c) ? -1 : dernier(a.c) > dernier(b.c) ? 1 : a.i - b.i))[0].c;
}
const etapesMots = (gdj, emplacementDe) => gdj.questions.map((q, k) => ({ emplacement: emplacementDe(), type: 'exercice', id: q.id, bloc_mots: true, ...(k === 0 ? { mots_groupe: gdj.groupe.id } : {}) }));

const classer = (liste, cle, rnd) => liste.map((x) => ({ x, k: cle(x), r: rnd() })).sort((a, b) => { for (let i = 0; i < a.k.length; i++) { if (a.k[i] < b.k[i]) return -1; if (a.k[i] > b.k[i]) return 1; } return a.r - b.r; }).map((o) => o.x);

// composerSeance : renvoie { etapes, domaines, etiquettes, alertes }.
//  etapes : [{ emplacement, type: 'top_chrono'|'exercice'|'mission_papier', id | generateur_id, categorie, niveau, graine }]
//  alertes : [{ etiquette, motif: 'stock_bas'|'deja_vus'|'autre_niveau'|'manque' }] (pour le parent, jamais pour l'enfant).
export function composerSeance({ reserve, etiquettes, selection, vus = {}, composition, dureeMin, graine, generateurs, records = {}, seuil = SEUIL_STOCK_BAS_DEFAUT, mots = [] }) {
  if (composition.longue && dureeMin >= composition.longue.duree_min_seuil) return composerSeanceLongue({ reserve, etiquettes, selection, vus, composition, graine, generateurs, records, seuil, mots });
  const rnd = creerAleatoire(graine);
  const nivC = niveauChrono(selection); const nivEt = (code) => { const e = etiquettes.get(code); return niveauDe(selection, e ? e.domaine : null); };
  const avecExercices = new Set(reserve.corriges.map(({ ex }) => ex.etiquette));
  const ouvertes = [...etiquettes.values()].filter((e) => e.statut === 'ouvert' && e.domaine !== 'anglais' && avecExercices.has(e.code));
  let codes = selection.etiquettes.filter((c) => avecExercices.has(c) && etiquettes.has(c) && etiquettes.get(c).statut === 'ouvert' && !estAnglais(etiquettes, c));
  if (codes.length === 0) codes = ouvertes.map((e) => e.code);
  const parEtiquette = (c) => reserve.corriges.filter(({ ex }) => ex.etiquette === c);
  // Domaines : ceux des étiquettes candidates, le moins récemment travaillé d'abord.
  const domainesDe = new Map();
  for (const c of codes) { const d = etiquettes.get(c).domaine; if (!domainesDe.has(d)) domainesDe.set(d, []); domainesDe.get(d).push(c); }
  const dernierDomaine = (d) => domainesDe.get(d).reduce((m, c) => { const v = dernierVu(parEtiquette(c), vus); return v > m ? v : m; }, '');
  let domaines = classer([...domainesDe.keys()], (d) => [dernierDomaine(d)], rnd).slice(0, composition.domaines_max);
  // serie-1k : règle de la séance courte avec anglais = un bloc de 2 exercices d'anglais, jamais en premier ni en dernier quand il y a au moins 2 autres domaines ; il prend la place du domaine le moins récemment classé (le nombre de domaines reste ≤ domaines_max).
  const gdj = selection.anglais ? groupeDuJour({ mots, reserve, vus }) : null;      // serie-2h : 3 exercices d'anglais (un groupe de 3 mots), jamais 2 dispersés
  const ang = gdj ? ['*mots*'] : codesAnglais({ reserve, etiquettes, selection });
  if (ang.length) { domainesDe.set('anglais', ang); domaines = domaines.slice(0, Math.max(1, composition.domaines_max - 1)); domaines.splice(Math.min(1, domaines.length), 0, 'anglais'); }
  const { min, max } = composition.exercices_par_domaine;
  const parDomaineNormal = Math.max(min, Math.min(max, Math.round(dureeMin / 5)));
  const alertes = []; const etapes = []; let emplacement = 0; const utilisees = [];
  const noter = (etiquette, motif) => { if (!alertes.some((a) => a.etiquette === etiquette && a.motif === motif)) alertes.push({ etiquette, motif }); };

  const chronoCat = selection.chrono_categorie === 'auto' ? categorieChronoAuto(records, nivC) : selection.chrono_categorie;
  const gen = [...generateurs.values()].find((g) => g.categorie === chronoCat && g.niveau === nivC);
  if (selection.chrono_actif && gen) etapes.push({ emplacement: ++emplacement, type: 'top_chrono', generateur_id: gen.id, categorie: gen.categorie, niveau: nivC, graine: `${graine}|chrono|${gen.id}` });

  for (const d of domaines) {
    if (d === 'anglais' && gdj) { for (const et of etapesMots(gdj, () => ++emplacement)) etapes.push(et); utilisees.push(gdj.groupe.etiquette); continue; }
    const parDomaine = d === 'anglais' ? Math.min(2, parDomaineNormal) : parDomaineNormal;
    const cs = classer(domainesDe.get(d), (c) => [dernierVu(parEtiquette(c), vus)], rnd).slice(0, 2);       // au plus 2 étiquettes par domaine
    const quotas = cs.map((_, i) => Math.floor(parDomaine / cs.length) + (i < parDomaine % cs.length ? 1 : 0));
    const dejaPris = new Set(); const bloc = [];
    cs.forEach((c, i) => {
      const niveau = nivEt(c);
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

// serie-2a (décisions PM 165, 166) : le texte de lecture d'une séance longue. Proposé si le parent n'a coché aucune étiquette ou a coché F-COM.
// Un texte dont les 3 questions sont jamais vues passe d'abord (niveau le plus proche) ; sinon, seulement si F-COM est coché : le moins récemment vu.
export function lectureProposee({ reserve, selection, vus = {}, niveau, rnd }) {
  const groupes = reserve.lecture || []; if (!groupes.length) return null;
  const coche = selection.etiquettes.includes('F-COM');
  if (selection.etiquettes.length && !coche) return null;
  const nbVus = (g) => g.questions.filter((q) => vus[q.id]).length;
  const dernier = (g) => g.questions.reduce((m, q) => (vus[q.id] && vus[q.id] > m ? vus[q.id] : m), '');
  const neufs = groupes.filter((g) => nbVus(g) === 0);
  const pool = neufs.length ? neufs : coche ? groupes : [];
  if (!pool.length) return null;
  return classer(pool, (g) => [Math.abs(g.texte.niveau - niveau), dernier(g)], rnd)[0];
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
export function composerSeanceLongue({ reserve, etiquettes, selection, vus = {}, composition, graine, generateurs, records = {}, seuil = SEUIL_STOCK_BAS_DEFAUT, mots = [] }) {
  const rnd = creerAleatoire(graine); const L = composition.longue; const nivC = niveauChrono(selection); const nivEt = (code) => { const e = etiquettes.get(code); return niveauDe(selection, e ? e.domaine : null); }; const niveauFr = niveauDe(selection, 'francais');
  const avecExercices = new Set(reserve.corriges.map(({ ex }) => ex.etiquette));
  // serie-1k (décisions PM 155, 156) : sans le réglage, aucun exercice d'anglais, même en stock bas ; avec le réglage et du stock, 11 / 7 / 3 / 3 ; stock vide : retour à 13 / 8 / 3.
  let codes = selection.etiquettes.filter((c) => avecExercices.has(c) && etiquettes.has(c) && etiquettes.get(c).statut === 'ouvert' && !estAnglais(etiquettes, c));
  if (codes.length === 0) codes = [...etiquettes.values()].filter((e) => e.statut === 'ouvert' && e.domaine !== 'anglais' && avecExercices.has(e.code)).map((e) => e.code);
  const gdj = selection.anglais ? groupeDuJour({ mots, reserve, vus }) : null;      // serie-2h (378, 402) : un seul groupe de 3 mots, ses 3 questions de suite, précédées de l'écran des mots
  const ang = gdj ? [] : codesAnglais({ reserve, etiquettes, selection });
  codes = [...codes, ...ang];
  // serie-2a (165) : au plus UN texte de lecture par séance longue ; ses 3 questions se suivent et prennent la place de 3 exercices de français.
  const groupes = lectureProposee({ reserve, selection, vus, niveau: niveauFr, rnd });
  const texteChoisi = groupes;
  const repartition = { ...((ang.length || gdj) && L.repartition_anglais ? L.repartition_anglais : L.repartition) };
  if (gdj) delete repartition.anglais;
  if (texteChoisi) repartition.francais = Math.max(0, (repartition.francais || 0) - 3);
  const alertes = []; const noter = (etiquette, motif) => { if (!alertes.some((a) => a.etiquette === etiquette && a.motif === motif)) alertes.push({ etiquette, motif }); };
  const pris = new Set(); const parEt = {}; const choisis = new Map();       // domaine -> exercices
  const rang = ({ ex }) => [vus[ex.id] ? 1 : 0, Math.abs(ex.niveau - nivEt(ex.etiquette)), vus[ex.id] || ''];
  const candidatsDe = (domaine) => classer(reserve.corriges.filter(({ ex }) => codes.includes(ex.etiquette) && etiquettes.get(ex.etiquette).domaine === domaine), rang, rnd);
  const prendre = (domaine, n, plafond, neufSeul = false) => {
    const l = choisis.get(domaine) || []; choisis.set(domaine, l);
    for (const { ex } of candidatsDe(domaine)) {
      if (l.length >= n) break; if (pris.has(ex.id)) continue; if (neufSeul && vus[ex.id]) continue;
      if (plafond !== null && (parEt[ex.etiquette] || 0) >= plafond) continue;
      pris.add(ex.id); parEt[ex.etiquette] = (parEt[ex.etiquette] || 0) + 1; l.push(ex);
      if (vus[ex.id]) noter(ex.etiquette, 'deja_vus'); if (ex.niveau !== nivEt(ex.etiquette)) noter(ex.etiquette, 'autre_niveau');
    }
  };
  const domaines = Object.keys(repartition);
  // serie-1j (six jours de suite) : un exercice jamais vu passe avant le plafond par étiquette ; le plafond ne cède qu'avant une répétition.
  for (const d of domaines) { prendre(d, repartition[d], L.max_par_etiquette, true); prendre(d, repartition[d], null, true); prendre(d, repartition[d], L.max_par_etiquette); }
  const total = 2 * L.exercices_par_moitie - (texteChoisi ? 3 : 0) - (gdj ? 3 : 0);
  const nb = () => [...choisis.values()].reduce((t, l) => t + l.length, 0);
  // Manque : on relâche d'abord le plafond par étiquette dans le domaine, puis on complète avec les autres domaines.
  for (const d of domaines) { if ((choisis.get(d) || []).length < repartition[d]) { prendre(d, repartition[d], null); } }
  for (const d of domaines) if ((choisis.get(d) || []).length < repartition[d]) for (const c of codes) if (etiquettes.get(c).domaine === d) noter(c, 'manque');
  if (nb() < total) {
    for (const d of domaines) { if (nb() >= total) break; const l = choisis.get(d) || []; choisis.set(d, l); for (const { ex } of candidatsDe(d)) { if (nb() >= total) break; if (!pris.has(ex.id)) { pris.add(ex.id); l.push(ex); if (vus[ex.id]) noter(ex.etiquette, 'deja_vus'); } } }
    // domaines hors de la répartition (par exemple anglais) en dernier recours
    if (nb() < total) for (const { ex } of classer(reserve.corriges.filter(({ ex: e }) => codes.includes(e.etiquette) && !pris.has(e.id)), rang, rnd)) { if (nb() >= total) break; const dd = etiquettes.get(ex.etiquette).domaine; if (!choisis.has(dd)) choisis.set(dd, []); choisis.get(dd).push(ex); pris.add(ex.id); }
    if (nb() < total) for (const c of codes) noter(c, 'manque');
  }
  for (const c of codes) if (stockBas(stockEtiquette(reserve, c, nivEt(c), vus), seuil)) noter(c, 'stock_bas');
  // Donne en alternance aux deux moitiés (domaine par domaine), puis mélange chaque moitié.
  const liste = []; for (const [, l] of choisis) for (const ex of l) liste.push(ex);
  const A = []; const B = []; liste.forEach((ex, i) => (i % 2 === 0 ? A : B).push(ex));
  const blocDansA = texteChoisi ? rnd() < 0.5 : false;
  const motsDansA = gdj ? (texteChoisi ? !blocDansA : rnd() < 0.5) : false;      // le bloc des mots va dans l'autre moitié que le texte de lecture
  const cibleA = L.exercices_par_moitie - (texteChoisi && blocDansA ? 3 : 0) - (gdj && motsDansA ? 3 : 0); const cibleB = L.exercices_par_moitie - (texteChoisi && !blocDansA ? 3 : 0) - (gdj && !motsDansA ? 3 : 0);
  if (texteChoisi || gdj) { while (A.length > cibleA) B.push(A.pop()); while (B.length > cibleB) A.push(B.pop()); }
  else { while (A.length > L.exercices_par_moitie && A.length > B.length + 1) B.push(A.pop()); while (B.length > L.exercices_par_moitie && B.length > A.length + 1) A.push(B.pop()); }
  // serie-1k : les exercices d'anglais sont répartis dans chaque moitié (jamais deux de suite quand c'est possible, donc jamais trois).
  const melanger = (l) => {
    const m = classer(l, () => [0], rnd); const an = m.filter((e) => estAnglais(etiquettes, e.etiquette)); if (!an.length) return m;
    const autres = m.filter((e) => !estAnglais(etiquettes, e.etiquette)); const n = m.length; const sortie = new Array(n).fill(null);
    an.forEach((e, k) => { sortie[Math.min(n - 1, Math.floor(((k + 0.5) * n) / an.length))] = e; });
    let i = 0; return sortie.map((e) => e || autres[i++]);
  };
  const etapes = []; let emplacement = 0;
  const chronoCat = selection.chrono_categorie === 'auto' ? categorieChronoAuto(records, nivC) : selection.chrono_categorie;
  const gen = [...generateurs.values()].find((g) => g.categorie === chronoCat && g.niveau === nivC);
  const ancien = (c) => (records && records[`${c}|${nivC}`] && records[`${c}|${nivC}`].dernier) || '';      // serie-2g : la clé du record est celle du niveau du top chrono (avant, une clé du niveau des exercices pouvait manquer)
  const autres = CATEGORIES.filter((c) => c !== chronoCat && [...generateurs.values()].some((g) => g.categorie === c && g.niveau === nivC)).sort((a, b) => (ancien(a) < ancien(b) ? -1 : ancien(a) > ancien(b) ? 1 : CATEGORIES.indexOf(a) - CATEGORIES.indexOf(b)));
  const gen2 = autres.length ? [...generateurs.values()].find((g) => g.categorie === autres[0] && g.niveau === nivC) : null;
  const chrono = (g, n) => ({ emplacement: ++emplacement, type: 'top_chrono', generateur_id: g.id, categorie: g.categorie, niveau: nivC, graine: `${graine}|chrono${n}|${g.id}` });
  if (selection.chrono_actif && gen) etapes.push(chrono(gen, 1));
  const avecBloc = (liste_, ici, iciMots) => {
    const l = melanger(liste_); const ids = l.map((ex) => ({ id: ex.id }));
    if (texteChoisi && ici) { const pos = l.length ? 1 + Math.floor(rnd() * Math.max(1, l.length - 1)) : 0; ids.splice(Math.min(pos, ids.length), 0, ...texteChoisi.questions.map((q) => ({ id: q.id }))); }
    if (gdj && iciMots) { const pos = ids.length ? 1 + Math.floor(rnd() * Math.max(1, ids.length - 1)) : 0; ids.splice(Math.min(pos, ids.length), 0, ...gdj.questions.map((q, k) => ({ id: q.id, bloc_mots: true, ...(k === 0 ? { mots_groupe: gdj.groupe.id } : {}) }))); }
    return ids;
  };
  for (const x of avecBloc(A, blocDansA, motsDansA)) etapes.push({ emplacement: ++emplacement, type: 'exercice', ...x });
  if (selection.mission && reserve.missions.length) {
    const m = classer(reserve.missions, ({ ex }) => [vus[ex.id] ? 1 : 0, parEt[ex.etiquette] ? 0 : 1, vus[ex.id] || ''], rnd)[0];
    etapes.push({ emplacement: ++emplacement, type: 'mission_papier', id: m.ex.id }); if (vus[m.ex.id]) noter(m.ex.etiquette, 'deja_vus');
  }
  for (const x of avecBloc(B, !blocDansA, gdj ? !motsDansA : false)) etapes.push({ emplacement: ++emplacement, type: 'exercice', ...x });
  if (selection.chrono_actif && gen2) etapes.push(chrono(gen2, 2));
  return { etapes, domaines: [...choisis.keys()].filter((d) => choisis.get(d).length), etiquettes: [...Object.keys(parEt), ...(texteChoisi ? ['F-COM'] : []), ...(gdj ? [gdj.groupe.etiquette] : [])], alertes, chrono: gen ? gen.id : null, longue: true, ...(texteChoisi ? { texte_id: texteChoisi.texte.id } : {}) };
}
