// plaisir_historique.mjs : traduit les données de l'appli vers l'historique que lisent les 15 badges (badges_regles.mjs, v3.1, INCHANGÉ).
// Fonction pure : aucune lecture de stockage, d'horloge ni de hasard. serie-2b, décisions PM 171, 179, 180.
// Règles de traduction (à lire avec la note de livraison) :
//  - Seules comptent les séances notées dans meta.plaisir.seances (terminées PENDANT que le réglage est allumé) : rien de rétroactif.
//  - Séance du tuteur : ses tentatives, défis, statuts et erreurs retenues sont lus dans les stores ; « ecran_fin_atteint » = vrai (elle est notée à l'écran de fin).
//  - Séance de la série : notée comme terminée (décision 179), avec nb_items_repondus = MIN_ITEMS_SEANCE ; elle n'apporte ni tentative ni défi au tuteur.
//  - Une tentative de l'appli (un exercice) devient autant de lignes que d'essais : numero_tentative = rang de l'essai ; correct = essai « juste ».
//    L'appli ne garde que le niveau d'aide MAXIMUM de l'exercice : indice_niveau = ce niveau pour chacune de ses lignes (lecture prudente).
//  - « ordre » : compteur unique croissant, séance après séance dans l'ordre où elles ont été notées ; les erreurs retenues et les statuts d'une séance sont placés après ses tentatives.
import { MIN_ITEMS_SEANCE } from './badges_regles.mjs';

export function construireHistorique({ plaisir, donnees = {}, index = {}, categories = {} }) {
  const tent = donnees.tentatives || []; const seancesApp = donnees.seances || []; const defis = donnees.defis || []; const statuts = donnees.statuts || []; const retenues = donnees.erreurs_retenues || [];
  const h = { tentatives: [], seances: [], defis: [], erreurs_retenues: [], statuts: [], tresors_lus: [] };
  let ordre = 0;
  for (const s of (plaisir.seances || [])) {
    const ordreSeance = ++ordre;
    if (s.source !== 'tuteur') { h.seances.push({ id: s.id, ordre: ordreSeance, date_locale: s.date, ecran_fin_atteint: true, nb_items_repondus: MIN_ITEMS_SEANCE }); continue; }
    const mes = tent.filter((t) => t.seance_id === s.id).sort((a, b) => (a.ms || 0) - (b.ms || 0) || (a.etape_no || 0) - (b.etape_no || 0));
    let repondus = 0;
    for (const t of mes) {
      const info = index[t.item_id] || {}; const base = { item_id: t.item_id, famille_id: info.famille_id || null, competence_id: t.competence_id, seance_id: s.id, contexte: t.contexte, indice_niveau: t.niveau_aide_max || 0, expose: info.expose || [] };
      if (t.passe) { h.tentatives.push({ ...base, ordre: ++ordre, numero_tentative: 1, correct: false, passe: true, rapide: false, erreur_type: null }); continue; }
      const essais = Array.isArray(t.essais) ? t.essais : []; if (essais.length) repondus += 1;
      essais.forEach((e, i) => h.tentatives.push({ ...base, ordre: ++ordre, numero_tentative: i + 1, correct: e.resultat === 'juste', passe: false, rapide: !!e.rapide, erreur_type: e.code || null }));
    }
    h.seances.push({ id: s.id, ordre: ordreSeance, date_locale: s.date, ecran_fin_atteint: true, nb_items_repondus: repondus });
    for (const d of defis.filter((x) => x.seance_id === s.id)) h.defis.push({ id: d.id, ordre: ++ordre, competence_id: d.competence_id, type_defi: d.type_defi, essai: d.essai, seance_id: s.id, questions_total: d.questions_total, questions_traitees: d.questions_traitees, valide: d.valide });
    for (const r of retenues.filter((x) => x.seance_id === s.id)) h.erreurs_retenues.push({ ordre: ++ordre, erreur_type: r.erreur_type, competence_id: r.competence_id });
    for (const x of statuts.filter((y) => y.seance_id === s.id)) h.statuts.push({ ordre: ++ordre, competence_id: x.competence_id, de: x.de, vers: x.vers, date_locale: x.date_locale || x.date, a_revoir: !!x.a_revoir });
  }
  for (const t of (plaisir.tresors || [])) h.tresors_lus.push({ ordre: ++ordre, tresor_id: t.id, categorie: categories[t.id] || null, lu: t.lu === true });
  return h;
}

// Index « exercice -> famille, erreurs révélées » depuis les lots chargés.
export function indexExercices(lots) {
  const idx = {};
  for (const lot of Object.values(lots || {})) for (const e of (lot.exercices || [])) idx[e.id] = { famille_id: e.famille_id || null, expose: Array.isArray(e.expose) ? e.expose : [] };
  return idx;
}
