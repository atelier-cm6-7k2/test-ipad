// serie_parent.js : carte « Série du week-end » de la zone parent. Lecture seule : durée active par séance et par jour, résultats par étiquette, records du top chrono (avec le nombre d'erreurs),
// alerte « stock bas ». Le temps affiché est un temps ACTIF (pauses de plus de 30 secondes non comptées) ; il n'est JAMAIS montré à l'enfant.
import { el } from './composants.js';
import { chargerSerie } from './chargeur_serie.js';
import { lireParFetch } from './chargeur_lots.js';
import { normaliserSeance } from './budget_jour.js';
import { CLE_INDEX, cleSeance } from './serie_depot.js';
import { CLE_RECORDS, formaterTemps } from './serie_records.js';
import { CLE_SELECTION, CLE_VUS } from './serie.js';
import { normaliserSelection, constituerReserve, cochesSansEffet } from './serie_tirage.js';
import { filtreDuJour } from './serie_notions_acces.js';
import { ouvertesDepuis, ouverte } from './serie_notions.mjs';
import { dateLocale } from './session.js';
import { TEXTES_NOTIONS, TEXTES_INDICES } from './serie_textes.js';
import { beaucoupDIndices } from './serie_indices.mjs';
import { alertesStock } from './serie_themes.js';
import { TEXTES_PARENT, NOMS_CATEGORIES, nomsCourts } from './serie_textes.js';
import { typo } from './messages.js';
import { normaliserReglages } from './serie_reglages.js';
import { jourDeLaSemaine } from './parent_accueil.mjs';

const jjmm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const minutes = (ms) => (ms < 60000 ? 'moins d’une minute' : `${Math.round(ms / 60000)} min`);
const LIBELLE_FIN = { termine: 'terminée', plafond: 'arrêtée au plafond du jour', null: 'en cours' };

// Top chrono « Mélange » : erreurs par opération (parent seulement), d'après la première lettre de la clé de l'opération (+ − × ÷).
const OPERATIONS_CLES = { '+': 'additions', '-': 'soustractions', '*': 'multiplications', '/': 'divisions' };
export function erreursParOperation(operations) {
  const r = { additions: 0, soustractions: 0, multiplications: 0, divisions: 0 };
  for (const o of operations || []) { const n = OPERATIONS_CLES[String(o.cle || '')[0]]; if (n && o.donnee !== null && o.juste === false) r[n]++; }
  return r;
}
// Fonction PURE : résume une liste de séances de la série. Renvoie { seances: [...], jours: [{date, seances, actif_ms}], etiquettes: {code: {justes, total, passes}} }.
export function resumerSeries(seances, { temps, maintenantMs }) {
  const lignes = []; const jours = new Map(); const etiquettes = {};
  for (const s of [...seances].sort((a, b) => a.debut_ms - b.debut_ms)) {
    const n = normaliserSeance(s, temps, maintenantMs); if (!n) continue;
    let justes = 0, total = 0, passes = 0; const chronos = [];
    for (const r of s.emplacements || []) {
      if (r.type === 'top_chrono') { if (!r.saute) chronos.push({ categorie: r.categorie, niveau: r.niveau, temps_ms: r.temps_ms, erreurs: r.erreurs, repondues: r.repondues, record: r.record, par_operation: r.categorie === 'melange' ? erreursParOperation(r.operations) : null }); continue; }
      if (r.type === 'mission_papier' || r.type === 'mini_lecon') continue;
      total++; if (r.passe) passes++; if (r.juste === true) justes++;
      const e = (etiquettes[r.etiquette] ||= { justes: 0, total: 0, passes: 0 }); e.total++; if (r.passe) e.passes++; if (r.juste === true) e.justes++;
    }
    lignes.push({ id: s.id, date: s.date, heure_ms: s.debut_ms, actif_ms: n.actif_ms, fin: s.fin || null, justes, total, passes, chronos, mode: s.mode || 'essai', alertes: (s.plan && s.plan.alertes) || [] });
    const j = jours.get(s.date) || { date: s.date, seances: 0, actif_ms: 0 }; j.seances++; j.actif_ms += n.actif_ms; jours.set(s.date, j);
  }
  return { seances: lignes, jours: [...jours.values()], etiquettes };
}

export async function carteSerieParent({ depot, horloge, ouvrirThemes, ouvrirNotions = null, ouvrirCompteRendu = null, ouvrirProgres = null, ouvrirBilan = null, lancer, detail = false, lire = lireParFetch }) {
  const carte = el('section', { classe: 'carte', id: 'carte-serie' }, el('h2', { texte: TEXTES_PARENT.carte_titre }));
  let contenu = null;
  try { contenu = await chargerSerie({ lire }); } catch (_) { carte.append(el('p', { classe: 'grand etat-ko', id: 'serie-illisible', texte: TEXTES_PARENT.carte_erreur })); return carte; }
  const bouton = (texte, fn, id, sec) => { const b = el('button', { type: 'button', classe: 'btn' + (sec ? ' sec' : ''), id }); b.textContent = texte; b.addEventListener('click', () => fn()); return b; };
  const aujourdhui = dateLocale(horloge.maintenant());
  const selection0 = normaliserSelection(await depot.lireMeta(CLE_SELECTION), contenu);
  const { etats: etatsNotions, filtre } = await filtreDuJour(depot, contenu, aujourdhui);
  const sansEffet = cochesSansEffet(constituerReserve(contenu.ensembles, selection0.theme_id, filtre.permis), contenu.etiquettes, selection0);
  const boutonLancer = bouton(TEXTES_PARENT.carte_lancer, lancer, 'serie-lancer', true); if (sansEffet) { boutonLancer.setAttribute('aria-disabled', 'true'); boutonLancer.disabled = true; }
  if (!detail) carte.append(el('div', { classe: 'ligne' }, bouton(TEXTES_PARENT.carte_ouvrir, ouvrirThemes, 'serie-themes', false), ...(ouvrirNotions ? [bouton(TEXTES_NOTIONS.bouton, ouvrirNotions, 'serie-notions', true)] : []), boutonLancer, ...(ouvrirCompteRendu ? [bouton('Compte rendu des séances', ouvrirCompteRendu, 'serie-compte-rendu', true)] : []), ...(ouvrirProgres ? [bouton('Progrès par thème', ouvrirProgres, 'serie-progres', true)] : []), ...(ouvrirBilan ? [bouton('Bilan de niveau', ouvrirBilan, 'serie-bilan', true)] : [])));
  const vus = (await depot.lireMeta(CLE_VUS)) || {};
  const selection = normaliserSelection(await depot.lireMeta(CLE_SELECTION), contenu);
  const bas = alertesStock({ contenu, selection, vus, permis: filtre.permis });
  if (!detail) for (const o of ouvertesDepuis(etatsNotions, contenu.notions, aujourdhui)) carte.append(el('p', { classe: 'grand etat-att', id: `serie-ouvert-${o.code}`, texte: typo(TEXTES_NOTIONS.ouvert_depuis(`${o.depuis.slice(8, 10)}/${o.depuis.slice(5, 7)}`, o.libelle)) }));
  if (!detail && sansEffet) carte.append(el('p', { classe: 'grand etat-att', id: 'serie-coches-sans-effet', texte: typo(TEXTES_NOTIONS.coches_sans_effet) }));
  if (!detail && bas.length) carte.append(el('p', { classe: 'grand etat-att', id: 'serie-stock-bas', texte: typo(TEXTES_PARENT.alerte_stock_bas(nomsCourts(bas.map((s) => s.libelle), 4))) }));
  const index = ((await depot.lireMeta(CLE_INDEX)) || []).slice(-30);
  const seances = []; for (const e of index) { const s = await depot.lireMeta(cleSeance(e.id)); if (s) seances.push(s); }
  if (!detail && beaucoupDIndices(seances)) carte.append(el('p', { classe: 'grand etat-att', id: 'serie-indices-beaucoup', texte: typo(TEXTES_INDICES.beaucoup) }));
  const r = resumerSeries(seances, { temps: contenu.configuration.temps, maintenantMs: horloge.maintenant() });
  if (!r.seances.length) { carte.append(el('p', { classe: 'aide', id: 'serie-aucune', texte: TEXTES_PARENT.carte_aucune })); return carte; }
  carte.append(el('h3', { texte: 'Séances récentes' }));
  const ul = el('ul', { id: 'serie-seances' });
  for (const s of r.seances.slice(-8).reverse()) {
    const d = new Date(s.heure_ms); const h = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
    const li = el('li', { 'data-seance': s.id, texte: `${jjmm(s.date)} à ${h} · ${s.mode === 'tirage' ? 'tirée au sort' : 'parcours d’essai'} · temps actif ${minutes(s.actif_ms)} · ${s.justes} juste${s.justes > 1 ? 's' : ''} sur ${s.total}${s.passes ? ` (${s.passes} passé${s.passes > 1 ? 's' : ''})` : ''} · ${LIBELLE_FIN[s.fin] || s.fin}` });
    for (const c of s.chronos) li.append(el('div', { classe: 'aide', texte: `Top chrono ${NOMS_CATEGORIES[c.categorie] || c.categorie}, niveau ${c.niveau} : ${formaterTemps(c.temps_ms)}, ${c.erreurs} erreur${c.erreurs > 1 ? 's' : ''} sur ${c.repondues}${c.par_operation && c.erreurs ? ` (${Object.entries(c.par_operation).filter(([, n]) => n).map(([k, n]) => `${n} en ${k}`).join(', ')})` : ''}.` }));
    if (s.alertes.length) li.append(el('div', { classe: 'aide etat-att', texte: TEXTES_PARENT.alerte_seance(nomsCourts(s.alertes.map((a) => { const l = contenu.etiquettes.get(a.etiquette); return l ? l.libelle : a.etiquette; }))) }));
    ul.append(li);
  }
  carte.append(ul);
  carte.append(el('h3', { texte: 'Par jour' }), el('ul', { id: 'serie-jours' }, ...r.jours.slice(-7).reverse().map((j) => el('li', { texte: `${jjmm(j.date)} : ${j.seances} séance${j.seances > 1 ? 's' : ''}, temps actif ${minutes(j.actif_ms)}.` }))));
  const codes = Object.keys(r.etiquettes).sort();
  if (codes.length) carte.append(el('h3', { texte: 'Résultats par thème' }), el('ul', { id: 'serie-etiquettes' }, ...codes.map((c) => { const e = r.etiquettes[c]; const l = contenu.etiquettes.get(c); return el('li', { 'data-etiquette': c, texte: `${l ? l.libelle : c} : ${e.justes} juste${e.justes > 1 ? 's' : ''} sur ${e.total}${e.passes ? ` (${e.passes} passé${e.passes > 1 ? 's' : ''})` : ''}` }); })));
  const records = (await depot.lireMeta(CLE_RECORDS)) || {};
  const cles = Object.keys(records).filter((k) => typeof records[k].temps_ms === 'number').sort();
  if (cles.length) carte.append(el('h3', { texte: 'Records du top chrono' }), el('ul', { id: 'serie-records' }, ...cles.map((k) => { const [cat, niv] = k.split('|'); return el('li', { texte: `${NOMS_CATEGORIES[cat] || cat}, niveau ${niv} : ${formaterTemps(records[k].temps_ms)} (${jjmm(records[k].date)})` }); })));
  carte.append(el('p', { classe: 'aide', texte: TEXTES_PARENT.carte_temps_actif }));
  return carte;
}

// serie-2g, étape 6 : tout ce que l'accueil de l'espace parents doit savoir de la série, en une lecture. null = contenu illisible (l'accueil se passe alors des lignes d'état).
export async function etatAccueilSerie({ depot, horloge, lire = lireParFetch }) {
  let contenu; try { contenu = await chargerSerie({ lire }); } catch (_) { return null; }
  const aujourdhui = dateLocale(horloge.maintenant());
  const selection = normaliserSelection(await depot.lireMeta(CLE_SELECTION), contenu);
  const { reglages } = normaliserReglages(await depot.lireMeta('serie_reglages'), contenu.configuration);
  const { etats, filtre } = await filtreDuJour(depot, contenu, aujourdhui);
  const sansEffet = cochesSansEffet(constituerReserve(contenu.ensembles, selection.theme_id, filtre.permis), contenu.etiquettes, selection);
  const ouvertes = ouvertesDepuis(etats, contenu.notions, aujourdhui);
  const vus = (await depot.lireMeta(CLE_VUS)) || {};
  const bas = alertesStock({ contenu, selection, vus, permis: filtre.permis });
  const index = ((await depot.lireMeta(CLE_INDEX)) || []).slice(-30);
  const seances = []; for (const e of index) { const s = await depot.lireMeta(cleSeance(e.id)); if (s) seances.push(s); }
  const r = resumerSeries(seances, { temps: contenu.configuration.temps, maintenantMs: horloge.maintenant() });
  const derniere = r.seances.length ? r.seances[r.seances.length - 1] : null;
  return { contenu, selection, reglages, sansEffet, ouvertes, bas, beaucoupIndices: beaucoupDIndices(seances), derniere: derniere ? { jour: jourDeLaSemaine(derniere.date), justes: derniere.justes, total: derniere.total } : null,
    lecons_fermees: contenu.notions.filter((n) => etats[n.code] && !ouverte(etats[n.code], aujourdhui)).length };
}
