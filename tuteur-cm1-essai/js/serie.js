// serie.js : la série du week-end (adresses #serie : séance tirée au sort selon les choix du parent ; #serie-essai : parcours FIXE du lot d'essai).
// Une séance = une liste d'étapes (top chrono, exercices à un seul essai, mission sur papier). Aucune donnée du tuteur n'est lue ni modifiée ; aucun statut ; rien n'alimente le moteur.
// Les séances, les exercices déjà vus et les records sont dans `meta` (serie_seance:<id>, serie_index, serie_vus, serie_records) ; les choix du parent dans serie_selection et serie_reglages.
// Le budget du jour est contrôlé à l'ouverture ET après chaque étape : au plafond du jour la séance s'arrête ; à la durée prévue, l'enfant peut finir ou continuer.
import { chargerSerie } from './chargeur_serie.js';
import { lireParFetch } from './chargeur_lots.js';
import { lireReglages } from './reglages.js';
import { normaliserReglages } from './serie_reglages.js';
import { budgetDuJour, minutesRestantesPourSeance, normaliserSeance } from './budget_jour.js';
import { CLE_CULTURE, normaliserCulture, noterReponse, noterMomentJoue, composerMoment, momentPossible } from './culture.mjs';
import { texteRefus, TEXTES_ENFANT } from './serie_textes.js';
import { nouvelleSeance, noterInteraction, ajouterResultat, terminerSeance, lireSeancesSerieDuJour, enregistrerSeanceSerie, CLE_INDEX } from './serie_depot.js';
import { creerExerciceSerie } from './serie_exercice.js';
import { creerTopChrono } from './serie_chrono.js';
import { constituerReserve, composerSeance, normaliserSelection, etapesDuParcours, cochesSansEffet } from './serie_tirage.js';
import { filtreDuJour } from './serie_notions_acces.js';
import { CLE_RECORDS, majRecord, formaterTemps } from './serie_records.js';
import { el, brancher, illustration } from './composants.js';
import { dateLocale } from './session.js';
import { typo } from './messages.js';
import { copieDe, normaliserNotes, CLE_NOTES } from './compte_rendu.mjs';
import { montrerMiniLecon, ouvrirRevoirLecon } from './serie_lecon_ecran.js';
import { CLE_LECONS, normaliserLecons, noterLecon, choisirLecon, insererLecon, leconDeExercice } from './serie_lecons.mjs';
import { historiqueErreurs, erreursPretes, injecterErreurs } from './serie_erreurs.mjs';
import { enregistrerFinSeance } from './plaisir.mjs';
import { evaluerMissions, dispoDepuis } from './plaisir_missions.mjs';
import { TEXTES_PLAISIR, blocMissionsFin } from './plaisir_ecrans.js';
import { evaluerBadges, blocBadgesFin } from './plaisir_badges.js';
import { syntheseDuNavigateur, attendreVoix, meilleureVoix, dire, arreter } from './voix.js';

export const CLE_VUS = 'serie_vus';
export const CLE_SELECTION = 'serie_selection';
const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
const vraieSeanceTuteur = (s) => !!s && typeof s.debut_ms === 'number' && !!s.blocs;

// Parcours FIXE : le premier ensemble qui a un parcours ; séance 1, 2... selon les séances déjà terminées de cet ensemble.
export function choisirParcours(ensembles, termineesParEnsemble = {}) {
  const ids = Object.keys(ensembles).filter((id) => Array.isArray(ensembles[id].parcours) && ensembles[id].parcours.length).sort();
  if (!ids.length) return null;
  const id = ids[0]; const parcours = ensembles[id].parcours; const numeros = [...new Set(parcours.map((p) => p.seance))].sort((a, b) => a - b);
  const faites = termineesParEnsemble[id] || 0; const seance = numeros[faites % numeros.length];
  return { id, seance, emplacements: parcours.filter((p) => p.seance === seance).sort((a, b) => a.emplacement - b.emplacement) };
}

// Décision après une étape (fonction pure, testée) : 'plafond' (arrêt : le plafond du jour est atteint), 'duree' (la durée prévue est écoulée : on propose de finir), ou null.
export function decisionApresEtape({ seance, autresSeancesSerie = [], seancesTuteur = [], reglages, temps, maintenantMs, dureeAvertie = false, restantes }) {
  if (restantes <= 0) return null;                                    // rien à décider : la séance est finie
  const reste = minutesRestantesPourSeance({ seancesTuteur, seancesSerie: [...autresSeancesSerie, seance], reglages, temps, maintenantMs });
  if (reste <= 0) return 'plafond';
  const n = normaliserSeance(seance, temps, maintenantMs);
  if (!dureeAvertie && n && n.actif_ms >= reglages.duree_seance_min * 60000) return 'duree';
  return null;
}

export async function afficherSerie({ racine, depot, horloge, retour, lire = lireParFetch, mode = 'tirage', aleatoire = null }) {
  vider(racine); racine.classList.add('large'); document.body.classList.add('enfant'); document.body.classList.remove('en-exercice');
  const reglagesPres = await lireReglages(depot);
  const ecran = (...noeuds) => { document.body.classList.add('enfant'); document.body.classList.remove('en-exercice'); vider(racine); racine.append(el('div', { classe: `ecran-enfant serie f-${reglagesPres.police}` }, ...noeuds)); };
  const gros = (texte, fn, { id, sec = false } = {}) => { const b = el('button', { type: 'button', classe: `btn gros${sec ? ' sec' : ''}`, id, texte }); let pris = false; brancher(b, async () => { if (pris) return; pris = true; try { await fn(); } finally { pris = false; } }, reglagesPres.declenchement); return b; };
  const sortie = (id, texte) => ecran(illustration(id === 'refus-serie' ? 'refus' : 'sortie'), el('h1', { texte: 'Série du week-end' }), el('p', { classe: 'grand', id, texte }), gros(TEXTES_ENFANT.retour_accueil, () => retour(), { id: 'retour-serie', sec: true }));
  let contenu;
  try { contenu = await chargerSerie({ lire }); }
  catch (e) { console.error('serie', e); ecran(el('h1', { texte: 'Série du week-end' }), el('p', { classe: 'grand', id: 'erreur-serie', texte: TEXTES_ENFANT.contenu_illisible }), el('p', { classe: 'aide', id: 'detail-erreur-serie', texte: e && e.message ? e.message : String(e) }), gros(TEXTES_ENFANT.retour_accueil, () => retour(), { id: 'retour-serie', sec: true })); return; }
  const config = contenu.configuration;
  const { reglages } = normaliserReglages(await depot.lireMeta('serie_reglages'), config);
  const maintenant = horloge.maintenant(); const date = dateLocale(maintenant);
  const toutesSeances = await lireSeancesSerieDuJour(depot, date);
  const seancesSerie = toutesSeances.filter((s) => s.mode !== 'essai');          // décision PM 80 : le parcours d'essai ne compte pas dans le budget du jour
  const index = (await depot.lireMeta(CLE_INDEX)) || [];
  let seance = toutesSeances.find((s) => !s.fin_ms && !s.fin && ((s.mode === 'essai') === (mode === 'essai'))) || null;           // séance ouverte aujourd'hui (du même genre) : on la reprend
  const duJourTuteur = (await depot.lireSeancesDuJour(date)).filter(vraieSeanceTuteur);
  const selection = normaliserSelection(await depot.lireMeta(CLE_SELECTION), contenu);
  reglagesPres.clavier_app = selection.clavier_app;      // serie-2h, étape 4 : clavier de lettres de l'application (allumé par défaut)
  const exercices = new Map(); for (const ens of Object.values(contenu.ensembles)) for (const x of ens.exercices) exercices.set(x.id, x);
  // serie-2a : la voix n'est cherchée que si le parent a allumé « Écouter les mots anglais ».
  let ecouter = null; let envVoix = null;
  if (selection.ecouter) { const env = syntheseDuNavigateur(); envVoix = env; const voix = env ? meilleureVoix(await attendreVoix(env, 800)) : null; if (voix) ecouter = (t) => { dire(env, t, voix); }; }
  const filtreJour = (await filtreDuJour(depot, contenu, date)).filtre;      // serie-2h : « Revoir la leçon » respecte « Vu en classe »
  const textesLecture = new Map(); for (const ens of Object.values(contenu.ensembles)) for (const t of ens.textes || []) textesLecture.set(t.id, t);

  if (!seance) {
    if (mode !== 'essai') {
      const b = budgetDuJour({ seancesTuteur: duJourTuteur, seancesSerie, reglages, temps: config.temps, maintenantMs: maintenant });
      if (!b.autorise) return sortie('refus-serie', typo(texteRefus(b, reglages)));
    }
    const graine = `${date}-${maintenant}`;
    let plan;
    if (mode === 'essai') {
      const termineesParEnsemble = {};
      for (const e of index) { const s = await depot.lireMeta(`serie_seance:${e.id}`); if (s && s.fin_ms && s.mode === 'essai') termineesParEnsemble[s.ensemble] = (termineesParEnsemble[s.ensemble] || 0) + 1; }
      const choix = choisirParcours(contenu.ensembles, termineesParEnsemble);
      if (!choix) return sortie('aucune-serie', TEXTES_ENFANT.aucune_serie);
      plan = { mode: 'essai', ensemble: choix.id, numero: choix.seance, theme_id: contenu.ensembles[choix.id].en_tete.theme_id || null, etapes: etapesDuParcours(contenu.ensembles[choix.id], choix.seance, contenu.generateurs, graine), alertes: [] };
    } else {
      const vus = (await depot.lireMeta(CLE_VUS)) || {}; const records = (await depot.lireMeta(CLE_RECORDS)) || {};
      const { filtre } = await filtreDuJour(depot, contenu, date);       // serie-2e : « Vu en classe », une seule fois, à la constitution de la réserve
      const reserve = constituerReserve(contenu.ensembles, selection.theme_id, filtre.permis);
      if (cochesSansEffet(reserve, contenu.etiquettes, selection)) return sortie('rien-a-jouer', TEXTES_ENFANT.rien_a_jouer);       // thèmes cochés pas encore vus en classe : jamais de reprise silencieuse de tous les thèmes
      const r = composerSeance({ reserve, etiquettes: contenu.etiquettes, selection, vus, composition: config.composition, dureeMin: reglages.duree_seance_min, graine, generateurs: contenu.generateurs, records, seuil: config.stock_bas_seuil, mots: contenu.mots || [] });
      let etapesTirage = r.etapes; let refaits = [];
      if (selection.erreurs_refaites) {       // serie-2c (194) : quelques erreurs d'avant reviennent à la place d'exercices de leur matière ; rien n'est dit à l'enfant
        const exOf = (id) => { const ex = exercices.get(id); return ex && filtre.permis(ex) ? { domaine: (contenu.etiquettes.get(ex.etiquette) || {}).domaine, texte_id: ex.texte_id } : null; };
        const anciennes = []; for (const e of index) { const x = await depot.lireMeta(`serie_seance:${e.id}`); if (x && x.mode !== 'essai' && x.emplacements) anciennes.push(x); }
        const notesParent = normaliserNotes(await depot.lireMeta(CLE_NOTES));
        const histo = historiqueErreurs(anciennes, { exercices, textes: textesLecture, etiquettes: contenu.etiquettes }, notesParent);
        const inj = injecterErreurs({ etapes: r.etapes, pretes: erreursPretes(histo, date, exOf, notesParent), longue: r.longue === true, exOf, graine }); etapesTirage = inj.etapes; refaits = inj.refaits;
      }
      let leconId = null;       // serie-2h (374 à 377, 403) : une mini-leçon au plus, séance longue seulement, avant le premier exercice de sa leçon
      if (selection.mini_lecons && r.longue === true && (contenu.lecons || []).length) {
        const anciennesLecons = []; for (const e of index) { const x = await depot.lireMeta(`serie_seance:${e.id}`); if (x && x.mode !== 'essai' && x.emplacements) anciennesLecons.push(x); }
        const choix = choisirLecon({ lecons: contenu.lecons, notions: contenu.notions || [], ensembles: contenu.ensembles, etapes: etapesTirage, exOf: (id) => exercices.get(id) || null, fermees: filtre.fermees, vues: normaliserLecons(await depot.lireMeta(CLE_LECONS)).vues, seances: anciennesLecons, aujourdhui: date });
        if (choix) { etapesTirage = insererLecon(etapesTirage, choix.lecon, choix.position); leconId = choix.lecon.id; }
      }
      plan = { mode: 'tirage', ensemble: 'TIRAGE', numero: null, longue: r.longue === true, theme_id: selection.theme_id, niveau: selection.niveau, ...(selection.niveau_mode === 'par_matiere' ? { niveaux: { ...selection.niveaux } } : {}), etapes: etapesTirage, alertes: r.alertes, etiquettes: r.etiquettes, domaines: r.domaines, ...(refaits.length ? { refaits } : {}), ...(leconId ? { lecon_id: leconId } : {}) };
      if (!r.etapes.length) return sortie('rien-a-jouer', TEXTES_ENFANT.rien_a_jouer);
    }
    seance = { ...nouvelleSeance({ id: `${date}-${maintenant}`, date, debut_ms: maintenant, ensemble: plan.ensemble, version_contenu_series: contenu.manifeste.version_contenu_series }), numero: plan.numero, mode: plan.mode, graine, plan };
    await enregistrerSeanceSerie(depot, seance);
  }
  const plan = seance.plan; const etapes = plan.etapes;
  const theme = plan.theme_id ? contenu.themes.get(plan.theme_id) : null;
  const autres = seancesSerie.filter((s) => s.id !== seance.id);
  const sauver = async (s) => { seance = s; await enregistrerSeanceSerie(depot, s); };
  const note = (ms) => { seance = noterInteraction(seance, ms); };
  let dureeAvertie = !!seance.duree_avertie;
  const marquerVu = async (id) => { const vus = (await depot.lireMeta(CLE_VUS)) || {}; vus[id] = date; await depot.ecrireMeta(CLE_VUS, vus); };

  async function terminer(raison = 'termine') {
    await sauver(terminerSeance(seance, horloge.maintenant(), config.temps, raison));
    // serie-2b (décision 180) : séance terminée (fin ou plafond ou durée) ; jamais l'essai. Réglage éteint : rien n'est lu ni écrit.
    let boutonTresor = null; let blocBadges = null; let blocMissions = null;
    if (seance.mode !== 'essai') { const r = await enregistrerFinSeance(depot, { source: 'serie', id: seance.id, date }).catch(() => null); if (r && r.nouvelle) { const bs = await evaluerBadges(depot, { date }).catch(() => []); if (bs.length) blocBadges = blocBadgesFin(bs); const mr = contenu.culture && contenu.culture.missions ? await evaluerMissions(depot, { seance, catalogue: contenu.culture.missions, date, dispo: dispoDepuis(selection) }).catch((err) => { console.error('missions', err); return null; }) : null; if (mr && (mr.mission || mr.trophee)) blocMissions = await blocMissionsFin(mr).catch(() => null); } if (r && r.tresor) boutonTresor = gros(TEXTES_PLAISIR.tresor_attend, () => { globalThis.location.hash = '#tresor'; }, { id: 'tresor-attend' }); }
    ecran(illustration('fin'), el('h1', { id: 'fin-serie', texte: raison === 'plafond' ? TEXTES_ENFANT.fin_serie_plafond : TEXTES_ENFANT.fin_serie }), el('p', { classe: 'aide', texte: TEXTES_ENFANT.fin_pied }), blocBadges, blocMissions, boutonTresor, gros(TEXTES_ENFANT.retour_accueil, () => retour(), { id: 'retour-serie' }));
  }
  // serie-2g (décisions PM 323 à 326, 337, 338) : « Moment découverte » = 5 questions de culture après les exercices d'une séance LONGUE, s'il reste au moins 3 minutes (durée prévue ET plafond du jour). Un seul essai, pas d'indice,
  // la bonne réponse puis « Le savais-tu ? ». Les réponses vont dans `serie_culture` et dans la séance (champ `culture`, jamais dans `emplacements` : rien n'entre dans le bilan, les progrès ni les erreurs refaites).
  async function terminerAvecMoment() {
    const questions = contenu.culture ? contenu.culture.questions : [];
    if (seance.mode === 'essai' || !plan.longue || !selection.decouverte || !questions.length || !contenu.culture.rotation) return terminer();
    const parId = new Map(questions.map((q) => [q.id, q])); let ids = seance.moment ? seance.moment.ids : null;
    if (!ids) {
      const etat = normaliserCulture(await depot.lireMeta(CLE_CULTURE)); const choisies = composerMoment({ questions, rotation: contenu.culture.rotation, etat });
      const n = normaliserSeance(seance, config.temps, horloge.maintenant());
      const resteDuree = reglages.duree_seance_min - (n ? n.actif_ms : 0) / 60000;
      const restePlafond = minutesRestantesPourSeance({ seancesTuteur: duJourTuteur, seancesSerie: [...autres, seance], reglages, temps: config.temps, maintenantMs: horloge.maintenant() });
      if (!momentPossible({ longue: true, actif: true, restant_min: Math.min(resteDuree, restePlafond), questions: choisies })) return terminer();
      ids = choisies.map((q) => q.id); await sauver({ ...seance, moment: { ids } });
    }
    const faites = new Set((seance.culture || []).map((c) => c.id)); const aFaire = ids.filter((id) => !faites.has(id) && parId.has(id));
    const finMoment = async () => {
      if (!(seance.moment && seance.moment.joue)) { await depot.ecrireMeta(CLE_CULTURE, noterMomentJoue(await depot.lireMeta(CLE_CULTURE))); await sauver({ ...seance, moment: { ...seance.moment, joue: true } }); }
      return terminer();
    };
    if (!aFaire.length) return finMoment();
    const question = async (k) => {
      if (k >= aFaire.length) return finMoment();
      const q = parId.get(aFaire[k]); document.body.classList.add('en-exercice'); vider(racine);
      const c = creerExerciceSerie({ ex: q, indices: null, culture: true, ecouter: null, texte: null, reglages: reglagesPres, horloge, aleatoire: aleatoire || undefined, surInteraction: note,
        surFin: async (b) => { try {
          const juste = b.juste === true; await depot.ecrireMeta(CLE_CULTURE, noterReponse(await depot.lireMeta(CLE_CULTURE), q.id, juste, date));
          await sauver({ ...noterInteraction(seance, horloge.maintenant()), culture: [...(seance.culture || []), { id: q.id, etiquette: q.etiquette, niveau: q.niveau, juste, reponse: b.reponse, copie: b.copie }] });
          await question(k + 1);
        } catch (err) { console.error('serie', err); } } });
      racine.append(el('p', { classe: 'aide', id: 'culture-rang', texte: TEXTES_ENFANT.decouverte_question(ids.indexOf(q.id) + 1, ids.length) }), c.noeud); c.focus();
    };
    if (!faites.size) { ecran(el('h1', { id: 'titre-decouverte', texte: TEXTES_ENFANT.decouverte_titre }), el('p', { classe: 'grand', id: 'intro-decouverte', texte: typo(TEXTES_ENFANT.decouverte_intro) }), gros(TEXTES_ENFANT.commencer, () => question(0), { id: 'commencer-decouverte' })); return; }
    return question(0);
  }
  // Passage à l'étape suivante, après contrôle du budget du jour (plafond) et de la durée prévue de la séance.
  async function apres(i) {
    if (i >= etapes.length) return terminerAvecMoment();
    const d = seance.mode === 'essai' ? null : decisionApresEtape({ seance, autresSeancesSerie: autres, seancesTuteur: duJourTuteur, reglages, temps: config.temps, maintenantMs: horloge.maintenant(), dureeAvertie, restantes: etapes.length - i });
    if (d === 'plafond') return terminer('plafond');
    if (d === 'duree') {
      dureeAvertie = true; await sauver({ ...seance, duree_avertie: true });
      ecran(el('h1', { id: 'duree-ecoulee', texte: TEXTES_ENFANT.duree_ecoulee }), el('div', { classe: 'colonne' }, gros(TEXTES_ENFANT.duree_terminer, () => terminer(), { id: 'duree-terminer' }), gros(TEXTES_ENFANT.duree_continuer, () => etape(i), { id: 'duree-continuer', sec: true })));
      return;
    }
    return etape(i);
  }
  const motsMontres = new Set();
  // serie-2h (378, 402) : écran « Les 3 mots du jour » juste avant les 3 questions du groupe ; aucun résultat n'y est noté.
  function ecranMots(i, groupe) {
    const lignes = groupe.mots.map((m, k) => { const l = el('div', { classe: 'ligne-mot' }, el('p', { classe: 'grand', id: `mot-${k + 1}`, texte: typo(`${m.en} = ${m.fr}`) })); if (ecouter && m.dire_en) l.append(gros(TEXTES_ENFANT.mots_ecouter, () => ecouter(m.dire_en), { id: `mot-ecouter-${k + 1}`, sec: true })); return l; });
    ecran(el('h1', { id: 'titre-mots', texte: TEXTES_ENFANT.mots_titre }), el('div', { classe: 'colonne', id: 'liste-mots' }, ...lignes), gros(TEXTES_ENFANT.mots_parti, () => { motsMontres.add(i); etape(i); }, { id: 'mots-parti' }));
  }
  async function etape(i) {
    if (i >= etapes.length) return terminerAvecMoment();
    const e = etapes[i]; const ex = e.id ? exercices.get(e.id) : null;
    if (e.mots_groupe && !motsMontres.has(i)) { const g = (contenu.mots || []).find((x) => x.id === e.mots_groupe); if (g) return ecranMots(i, g); }
    const base = { emplacement: e.emplacement, type: e.type, id: e.id || e.generateur_id, etiquette: ex ? ex.etiquette : (contenu.generateurs.get(e.generateur_id) || {}).etiquette, niveau: ex ? ex.niveau : e.niveau, ...(e.refait ? { refait: true } : {}), ...(ex && ex.texte_id ? { texte_id: ex.texte_id } : {}) };
    const suite = async (extra) => { const { exercice_en_cours: _x, ...sansProgres } = ajouterResultat(noterInteraction(seance, horloge.maintenant()), { ...base, ...extra }); await sauver(sansProgres); if (e.id) await marquerVu(e.id); await apres(i + 1); };
    if (e.type === 'top_chrono') {
      document.body.classList.add('en-exercice'); vider(racine);
      const c = creerTopChrono({ etape: e, generateurs: contenu.generateurs, reglages: reglagesPres, horloge, visible: selection.chrono_visible, surInteraction: note,
        surFin: async (b) => {
          try {
            document.body.classList.remove('en-exercice');
            const extra = { juste: null, passe: b.saute, saute: b.saute, categorie: e.categorie, graine: e.graine, temps_ms: b.temps_ms, repondues: b.repondues, erreurs: b.erreurs, operations: b.operations };
            if (b.saute) { await suite(extra); return; }
            const rec = majRecord((await depot.lireMeta(CLE_RECORDS)) || {}, { categorie: e.categorie, niveau: e.niveau, temps_ms: b.temps_ms, repondues: b.repondues, nombre: b.operations.length, date, graine: e.graine });
            await depot.ecrireMeta(CLE_RECORDS, rec.records);
            await sauver(ajouterResultat(noterInteraction(seance, horloge.maintenant()), { ...base, ...extra, record: rec.issue }));
            const phrases = [illustration('chrono-resultat'), el('h1', { id: 'chrono-fini', texte: typo(TEXTES_ENFANT.chrono_fini(formaterTemps(b.temps_ms))) })];
            const texteRecord = rec.issue === 'premier' ? TEXTES_ENFANT.chrono_record_premier : rec.issue === 'nouveau' ? TEXTES_ENFANT.chrono_record_nouveau : rec.issue === 'egal' ? TEXTES_ENFANT.chrono_record_egal : rec.issue === 'non_battu' ? TEXTES_ENFANT.chrono_record_autre(formaterTemps(rec.precedent_ms)) : TEXTES_ENFANT.chrono_non_compte;
            phrases.push(el('p', { classe: 'grand', id: 'chrono-record', texte: typo(texteRecord) }));
            ecran(...phrases, gros(TEXTES_ENFANT.continuer, () => apres(i + 1), { id: 'continuer-chrono' }));
          } catch (err) { console.error('serie', err); }
        } });
      racine.append(c.noeud); return;
    }
    if (e.type === 'mini_lecon') {       // serie-2h : mini-leçon ; les 2 questions ne comptent ni dans le bilan, ni dans les progrès, ni dans les erreurs refaites
      const lecon = (contenu.lecons || []).find((x) => x.id === e.lecon_id);
      if (!lecon) { await suite({ juste: null, passe: false, reponse: null, lecon_id: e.lecon_id, lecon_titre: '', finie: false, lecon_absente: true }); return; }
      montrerMiniLecon({ lecon, graine: seance.id, horloge, ecran, gros, note: () => note(horloge.maintenant()), surFin: async ({ lu_ms, reponses }) => {
        try { await depot.ecrireMeta(CLE_LECONS, noterLecon(normaliserLecons(await depot.lireMeta(CLE_LECONS)), lecon.id, date)); await suite({ juste: null, passe: false, reponse: null, lecon_id: lecon.id, lecon_titre: lecon.titre, finie: true, lu_ms, justes: reponses.filter(Boolean).length, sur: 2 }); } catch (err) { console.error('serie', err); }
      } });
      return;
    }
    if (e.type === 'mission_papier') {
      const noeuds = [illustration('mission'), el('h1', { id: 'titre-mission', texte: TEXTES_ENFANT.mission_titre }), el('p', { classe: 'grand', id: 'consigne-mission', texte: typo(ex.consigne) })];
      if (ex.explication_adulte === true) noeuds.push(el('p', { classe: 'grand', id: 'explication-adulte', texte: typo(TEXTES_ENFANT.explication_adulte) }));
      noeuds.push(el('p', { classe: 'aide', texte: TEXTES_ENFANT.mission_pied }), gros(TEXTES_ENFANT.c_est_fait, () => suite({ juste: null, passe: false, reponse: null, mission_faite: true, copie: copieDe(ex) }), { id: 'mission-faite' }));
      ecran(...noeuds); return;
    }
    document.body.classList.add('en-exercice'); vider(racine);
    // serie-2e : trois indices (60 exercices, fichier indices.json) ; le temps actif et les indices ouverts survivent à une reprise de la séance.
    const textesIndices = selection.indices_delai !== 'jamais' && contenu.indices ? contenu.indices[ex.id] || null : null;
    const prog = seance.exercice_en_cours && seance.exercice_en_cours.emplacement === e.emplacement ? seance.exercice_en_cours : null;
    const surProgres = (p) => { sauver({ ...seance, exercice_en_cours: { emplacement: e.emplacement, actif_ms: p.actif_ms, ouverts_a: p.ouverts_a } }).catch((err) => console.error('serie', err)); };
    const leconLiee = selection.mini_lecons && seance.mode !== 'essai' ? leconDeExercice({ lecons: contenu.lecons || [], notions: contenu.notions || [], ensembles: contenu.ensembles, exerciceId: ex.id, fermees: filtreJour.fermees }) : null;
    const c = creerExerciceSerie({ ex, indices: textesIndices, revoirLecon: leconLiee ? () => ouvrirRevoirLecon({ lecon: leconLiee, racine, gros, note: () => note(horloge.maintenant()) }) : null, delaiIndices: selection.indices_delai, progres: prog, surProgres, ecouter, texte: ex.texte_id ? textesLecture.get(ex.texte_id) || null : null, reglages: reglagesPres, horloge, aleatoire: aleatoire || undefined, surInteraction: note, surFin: async (bilan) => { try { arreter(envVoix); await suite(bilan); } catch (err) { console.error('serie', err); } } });
    racine.append(c.noeud); c.focus();
  }
  async function accueil() {
    const noeuds = [illustration(theme ? `theme-${plan.theme_id}` : 'introduction'), el('h1', { id: 'titre-serie', texte: theme ? theme.titre : 'Série du week-end' })];
    if (theme) for (const phrase of theme.introduction) noeuds.push(el('p', { classe: 'grand', texte: typo(phrase) }));
    noeuds.push(el('div', { classe: 'colonne' }, gros(TEXTES_ENFANT.commencer, () => apres(Math.min(seance.emplacements.length, etapes.length)), { id: 'commencer-serie' }), gros(TEXTES_ENFANT.retour_accueil, () => retour(), { id: 'retour-serie', sec: true })));
    ecran(...noeuds);
  }
  await accueil();
}
