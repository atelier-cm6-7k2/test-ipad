// plaisir_missions.mjs : missions, accessoires et trophées (serie-2g, décisions PM 327 à 331, 334 à 336, 344 à 347). Fonctions PURES, plus deux fonctions qui lisent et écrivent la clé `plaisir` (comme le reste de la couche).
// RÈGLES : même réglage que les autres récompenses (éteint par défaut) ; éteint = rien n'est lu, rien n'est écrit, rien n'est affiché ; rien de rétroactif (tout compte à partir de l'allumage) ; allumé, éteint, rallumé : rien n'est perdu.
// Une mission récompense ce que l'enfant FAIT (répondre suffit, juste ou non) : jamais une note, une vitesse, un « sans faute » ni un « sans indice ». Textes, cibles, noms, fichiers et cadres : contenu/culture/missions.json (il fait foi).
import { lireEtat, estActif, CLE_PLAISIR } from './plaisir.mjs';
import { estWeekend, indexSemaine } from './badges_regles.mjs';
import { avatarValide } from './plaisir_avatar.mjs';

export const MAX_VISIBLES = 3;                 // décision PM 328
export const MAX_MISSIONS_PAR_SEANCE = 1;      // décision PM 345
export const MAX_TROPHEES_PAR_SEANCE = 1;
export const missionsVides = () => ({ traitees: [], compteurs: { textes: 0, chrono: 0, papier: 0, problemes: 0, refaits: 0, culture: 0 }, themes: {}, lecons: [], faites: [], trophees: [], affichages: {} });
const copie = (x) => JSON.parse(JSON.stringify(x));
// Lecture tolérante : une valeur abîmée donne l'état vide ; rien n'est inventé.
export function normaliserMissions(brut) {
  const v = missionsVides(); if (!brut || typeof brut !== 'object') return v;
  const entier = (n) => (Number.isInteger(n) && n >= 0 ? n : 0);
  for (const k of Object.keys(v.compteurs)) v.compteurs[k] = entier(brut.compteurs && brut.compteurs[k]);
  if (Array.isArray(brut.traitees)) v.traitees = brut.traitees.filter((x) => typeof x === 'string');
  if (Array.isArray(brut.lecons)) v.lecons = [...new Set(brut.lecons.filter((x) => typeof x === 'string' && /^LE-[A-Z0-9-]{1,40}$/.test(x)))];      // serie-2h : leçons terminées, chacune une seule fois
  if (brut.themes && typeof brut.themes === 'object') for (const [k, n] of Object.entries(brut.themes)) if (entier(n) > 0) v.themes[k] = entier(n);
  const liste = (l) => (Array.isArray(l) ? l.filter((x) => x && typeof x.code === 'string').map((x) => ({ code: x.code, date: typeof x.date === 'string' ? x.date : null })) : []);
  v.faites = liste(brut.faites); v.trophees = liste(brut.trophees);
  if (brut.affichages && typeof brut.affichages === 'object') for (const [k, n] of Object.entries(brut.affichages)) v.affichages[k] = entier(n);
  return v;
}
export const missionsDe = (etat) => normaliserMissions(etat && etat.missions);

// Forme du contenu missions.json (refusé s'il est abîmé).
const COMPTES = ['seances_terminees', 'textes_lecture_finis', 'questions_culture_repondues', 'tops_chrono_finis', 'missions_papier_faites', 'problemes_repondus', 'exercices_refaits', 'weekends_avec_seance', 'themes_culture_rencontres', 'questions_culture_repondues_dans_le_theme', 'mini_lecons_finies'];
export function validerMissions(c) {
  const e = []; if (!c || typeof c !== 'object' || !Array.isArray(c.missions) || !Array.isArray(c.trophees)) return ['missions et trophees : listes attendues.'];
  const vus = new Set();
  for (const m of [...c.missions, ...c.trophees]) {
    if (!m || typeof m.code !== 'string' || vus.has(m.code)) { e.push(`code invalide ou répété : ${m && m.code}.`); continue; } vus.add(m.code);
    if (!COMPTES.includes(m.compte)) e.push(`${m.code} : compteur « ${m.compte} » inconnu.`);
    if (!Number.isInteger(m.cible) || m.cible < 1) e.push(`${m.code} : cible entière attendue.`);
    if (typeof m.texte !== 'string' || !m.texte) e.push(`${m.code} : texte attendu.`);
    if (!Array.isArray(m.message) || m.message.length !== 3 || m.message.some((t) => typeof t !== 'string' || !t)) e.push(`${m.code} : trois messages attendus.`);
    if (typeof m.fichier !== 'string' || !/^[a-z0-9-]+\.svg$/.test(m.fichier)) e.push(`${m.code} : nom de fichier SVG attendu.`);
  }
  for (const m of c.missions) { if (!m.cadre_vignette || !['x', 'y', 'cote'].every((k) => Number.isFinite(m.cadre_vignette[k]))) e.push(`${m.code} : cadre_vignette {x, y, cote} attendu.`); if (!['cou', 'pieds', 'fond', 'bas', 'haut', 'acc', 'tete', 'cheveux', 'lunettes'].includes(m.categorie)) e.push(`${m.code} : catégorie inconnue.`); }
  if (c.compagnon !== undefined) {       // serie-2h (399) : la mouette, gagnée avec une mission, jamais annoncée
    const k = c.compagnon; if (!k || typeof k !== 'object' || typeof k.code !== 'string' || typeof k.fichier !== 'string' || !/^[a-z0-9-]+\.svg$/.test(k.fichier) || k.categorie !== 'compagnon' || typeof k.nom !== 'string' || !k.nom || k.annonce !== false) e.push('compagnon : code, fichier .svg, catégorie « compagnon », nom et annonce: false attendus.');
    else if (!c.missions.some((m) => m.code === k.gagne_avec)) e.push(`compagnon : la mission « ${k.gagne_avec} » n'existe pas.`); else if (vus.has(k.code)) e.push('compagnon : code déjà utilisé.');
  }
  return e;
}

// Valeur du compteur d'une mission ou d'un trophée. Séances et week-ends : lus dans les séances notées PENDANT que le réglage est allumé (donc rien de rétroactif).
export function valeurDe(m, etat) {
  const x = missionsDe(etat); const seances = Array.isArray(etat.seances) ? etat.seances : [];
  switch (m.compte) {
    case 'seances_terminees': return seances.length;
    case 'textes_lecture_finis': return x.compteurs.textes;
    case 'questions_culture_repondues': return x.compteurs.culture;
    case 'tops_chrono_finis': return x.compteurs.chrono;
    case 'missions_papier_faites': return x.compteurs.papier;
    case 'problemes_repondus': return x.compteurs.problemes;
    case 'exercices_refaits': return x.compteurs.refaits;
    case 'weekends_avec_seance': return new Set(seances.filter((s) => typeof s.date === 'string' && estWeekend(s.date)).map((s) => indexSemaine(s.date))).size;
    case 'mini_lecons_finies': return x.lecons.length;
    case 'themes_culture_rencontres': return Object.keys(x.themes).length;
    case 'questions_culture_repondues_dans_le_theme': return x.themes[m.etiquette] || 0;
    default: return 0;
  }
}
export const estFaite = (etat, code) => missionsDe(etat).faites.some((f) => f.code === code);
export const estGagne = (etat, code) => missionsDe(etat).trophees.some((f) => f.code === code);

// Ce qu'une séance terminée ajoute aux compteurs : répondre suffit, juste ou non ; un exercice passé n'est pas répondu.
export function effetsDeSeance(seance, { themesCulture = [] } = {}) {
  const e = { textes: 0, chrono: 0, papier: 0, problemes: 0, refaits: 0, culture: 0, themes: {}, lecons: [] };
  const textes = new Set();
  for (const r of seance.emplacements || []) {
    if (r.type === 'top_chrono') { if (!r.saute && !r.passe) e.chrono++; continue; }
    if (r.type === 'mission_papier') { if (r.mission_faite === true) e.papier++; continue; }
    if (r.type === 'mini_lecon') { if (r.finie === true && typeof r.lecon_id === 'string' && !e.lecons.includes(r.lecon_id)) e.lecons.push(r.lecon_id); continue; }      // serie-2h : les 2 questions d'une mini-leçon ne sont pas des exercices répondus ; la leçon terminée compte une fois
    if (r.passe === true) continue;
    if (r.texte_id) textes.add(r.texte_id);
    if (r.etiquette === 'M-PB') e.problemes++;
    if (r.refait === true) e.refaits++;
  }
  e.textes = textes.size;
  for (const c of Array.isArray(seance.culture) ? seance.culture : []) { e.culture++; if (c.etiquette) e.themes[c.etiquette] = (e.themes[c.etiquette] || 0) + 1; }
  void themesCulture; return e;
}
// Réglages du parent qui rendent une mission possible (décision PM 328 : une mission impossible à cause d'un réglage n'est pas montrée).
export const reglageDispo = (nom, d) => nom === null || nom === undefined || d[nom] !== false;
// Réglages du parent lus dans « serie_selection » (déjà normalisée). Une mission dont le réglage est éteint n'est pas montrée.
export const dispoDepuis = (sel) => ({ lecture: sel.etiquettes.length === 0 || sel.etiquettes.includes('F-COM'), moment_decouverte: sel.decouverte !== false, top_chrono: sel.chrono_actif !== false, missions_papier: sel.mission !== false, erreurs_refaites: sel.erreurs_refaites !== false, mini_lecons: sel.mini_lecons !== false });
// Les missions montrées : celles qui ne sont pas faites, possibles, et (M07) seulement s'il y a un exercice à revoir ; les trois premières dans l'ordre.
export function missionsVisibles(catalogue, etat, { dispo = {}, aRevoir = false } = {}) {
  return catalogue.missions.slice().sort((a, b) => a.ordre - b.ordre)
    .filter((m) => !estFaite(etat, m.code) && reglageDispo(m.necessite_reglage, dispo) && (m.condition_affichage !== 'exercice_a_revoir_en_attente' || (aRevoir === true && dispo.erreurs_refaites !== false)))
    .slice(0, MAX_VISIBLES).map((m) => { const n = Math.min(valeurDe(m, etat), m.cible); return { code: m.code, texte: m.texte, n, cible: m.cible, avancement: `${n} ${n > 1 ? m.unite_pluriel : m.unite_singulier} sur ${m.cible}`, fichier: m.fichier, cadre: m.cadre_vignette, atteinte: n >= m.cible, condition: m.condition_affichage || null }; });
}
// Accessoires gagnés : { id (nom du fichier sans .svg), cat, nom, cadre: [x, y, cote] }.
export const CADRE_COMPAGNON = Object.freeze([0, 268, 112]);      // la mouette occupe le coin en bas à gauche de la grille 400 × 400
export function objetsDeMissions(catalogue, etat) {
  const objets = catalogue.missions.filter((m) => estFaite(etat, m.code)).sort((a, b) => a.ordre - b.ordre).map((m) => ({ id: m.fichier.replace(/\.svg$/, ''), cat: m.categorie, nom: m.nom, cadre: [m.cadre_vignette.x, m.cadre_vignette.y, m.cadre_vignette.cote] }));
  const k = catalogue.compagnon; if (k && estFaite(etat, k.gagne_avec)) objets.push({ id: k.fichier.replace(/\.svg$/, ''), cat: 'compagnon', nom: k.nom, cadre: [...CADRE_COMPAGNON] });       // serie-2h : gagné avec sa mission, sans annonce
  return objets;
}
export const trophéesGagnés = (catalogue, etat) => { const x = missionsDe(etat); return catalogue.trophees.slice().sort((a, b) => a.ordre - b.ordre).filter((t) => x.trophees.some((g) => g.code === t.code)); };
export const progressionTexte = (m, n) => `${n} ${n > 1 ? m.unite_pluriel : m.unite_singulier} sur ${m.cible}`;
// Variante du message : compteur d'affichages du code, modulo 3 (jamais de hasard).
export const varianteMessage = (m, affichages) => m.message[((affichages && affichages[m.code]) || 0) % m.message.length];

// Fin d'une séance terminée (appelée UNE fois par séance, après enregistrerFinSeance). Éteint : ne fait rien et n'écrit rien.
// Compte tout (même les missions pas encore visibles), puis annonce AU PLUS une mission et UN trophée ; le reste attend la séance suivante, sans être perdu.
export async function evaluerMissions(depot, { seance, catalogue, date, dispo = {} }) {
  const etat = await lireEtat(depot); if (!estActif(etat) || !catalogue) return { mission: null, trophee: null };
  const m = missionsDe(etat); if (m.traitees.includes(seance.id)) return { mission: null, trophee: null };
  const fx = effetsDeSeance(seance);
  for (const k of ['textes', 'chrono', 'papier', 'problemes', 'refaits', 'culture']) m.compteurs[k] += fx[k];
  for (const [t, n] of Object.entries(fx.themes)) m.themes[t] = (m.themes[t] || 0) + n;
  for (const id of fx.lecons) if (!m.lecons.includes(id)) m.lecons.push(id);
  m.traitees.push(seance.id);
  const n = { ...etat, missions: m };
  const atteinte = (liste, faites) => liste.slice().sort((a, b) => a.ordre - b.ordre).filter((x) => !faites.some((f) => f.code === x.code) && valeurDe(x, n) >= x.cible && reglageDispo(x.necessite_reglage, dispo));
  const annonce = (x, journal) => { const msg = varianteMessage(x, m.affichages); m.affichages[x.code] = (m.affichages[x.code] || 0) + 1; journal.push({ code: x.code, date }); return { code: x.code, nom: x.nom, texte: x.texte, message: msg, fichier: x.fichier, cadre: x.cadre_vignette || null }; };
  const aMission = atteinte(catalogue.missions, m.faites).slice(0, MAX_MISSIONS_PAR_SEANCE); const aTrophee = atteinte(catalogue.trophees, m.trophees).slice(0, MAX_TROPHEES_PAR_SEANCE);
  const mission = aMission.length ? annonce(aMission[0], m.faites) : null; const trophee = aTrophee.length ? annonce(aTrophee[0], m.trophees) : null;
  let avatar = etat.avatar;
  const k = catalogue.compagnon;      // serie-2h (399) : la mouette arrive avec sa mission ; elle est portée d'emblée (l'enfant peut la cacher dans « Mon avatar »), sans être annoncée
  if (k && mission && mission.code === k.gagne_avec) { const id = k.fichier.replace(/\.svg$/, ''); const base = avatarValide(etat.avatar, (etat.seances || []).length, objetsDeMissions(catalogue, n)); avatar = { ...base, portes: base.portes.includes(id) ? base.portes : [...base.portes.filter((x) => x !== id), id] }; }
  await depot.ecrireMeta(CLE_PLAISIR, { ...etat, ...(avatar ? { avatar } : {}), missions: copie(m) });
  return { mission, trophee };
}
