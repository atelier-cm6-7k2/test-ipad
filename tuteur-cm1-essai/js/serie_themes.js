// serie_themes.js : écran PARENT « Thèmes de la semaine » et réglages de la série (affiché dans la zone parent, donc derrière son calcul de contrôle).
// Le parent coche les étiquettes à travailler, choisit le niveau, le thème de l'histoire, le top chrono (catégorie, chrono visible), la mission sur papier, et règle la durée d'une séance,
// le plafond du jour, le nombre de séances par jour et la pause (bornes du fichier de configuration). Tout est enregistré dans meta (serie_selection, serie_reglages) dès qu'on appuie.
import { el } from './composants.js';
import { chargerSerie } from './chargeur_serie.js';
import { lireParFetch } from './chargeur_lots.js';
import { normaliserReglages, CLES_REGLAGES } from './serie_reglages.js';
import { budgetDuJour } from './budget_jour.js';
import { lireSeancesSerieDuJour } from './serie_depot.js';
import { constituerReserve, normaliserSelection, stockEtiquette, stockBas, NIVEAUX, cochesSansEffet, niveauDe, MATIERES_NIVEAU } from './serie_tirage.js';
import { filtreDuJour } from './serie_notions_acces.js';
import { TEXTES_NOTIONS, TEXTES_INDICES } from './serie_textes.js';
import { CATEGORIES } from './serie_generateur.mjs';
import { TEXTES_PARENT, NOMS_CATEGORIES, NOMS_DOMAINES, NOMS_COURTS_MATIERES, texteRefus, nomsCourts } from './serie_textes.js';
import { CLE_SELECTION, CLE_VUS } from './serie.js';
import { dateLocale } from './session.js';
import { typo } from './messages.js';
import { syntheseDuNavigateur, attendreVoix, meilleureVoix, dire } from './voix.js';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
const ORDRE_DOMAINES = ['maths', 'francais', 'anglais', 'logique', 'culture'];
const jjmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

// Y a-t-il au moins une mission sur papier utilisable pour le thème choisi (neutres + celles du thème) ? Sinon le bouton « Inclure une mission » est grisé (décision PM 79).
export const missionDisponible = (contenu, selection, permis = null) => constituerReserve(contenu.ensembles, selection.theme_id, permis).missions.length > 0;
// Alertes « stock bas » (serie-2g, décision PM 361) : par MATIÈRE ACTIVE (maths, français, logique ; anglais seulement s'il est allumé), avec les leçons ouvertes (« Vu en classe »),
// et seulement si le parent a coché des thèmes : dans ces thèmes seulement. On alerte quand il reste moins d'exercices JAMAIS VUS (tous niveaux : un exercice neuf passe avant l'écart de niveau)
// qu'il n'en faut pour une séance longue dans la matière (composition.longue.repartition). Jamais avant la première séance (aucun exercice vu), sauf si des thèmes cochés sont presque vides.
// Fonction pure : [{ code, domaine, libelle, non_vus, besoin }] (`code` = `domaine`, `libelle` = nom court : « maths »).
export function alertesStock({ contenu, selection, vus, permis = null }) {
  const reserve = constituerReserve(contenu.ensembles, selection.theme_id, permis);
  const L = contenu.configuration.composition.longue;
  const rep = selection.anglais && L.repartition_anglais ? L.repartition_anglais : L.repartition;
  const jamaisJoue = !vus || Object.keys(vus).length === 0;
  if (jamaisJoue && !selection.etiquettes.length) return [];
  const ouvert = (c) => contenu.etiquettes.has(c) && contenu.etiquettes.get(c).statut === 'ouvert';
  const sorties = [];
  for (const d of Object.keys(rep)) {
    if (d === 'anglais' && !selection.anglais) continue;
    const codesD = [...contenu.etiquettes.values()].filter((e) => e.domaine === d && ouvert(e.code)).map((e) => e.code);
    const coches = selection.etiquettes.filter((c) => codesD.includes(c));
    if (selection.etiquettes.length && !coches.length) continue;      // des thèmes sont cochés, aucun dans cette matière : elle n'est pas tirée
    const codes = coches.length ? coches : codesD;
    const neufs = reserve.corriges.filter(({ ex }) => codes.includes(ex.etiquette) && !(vus || {})[ex.id]).length
      + (d === 'francais' ? (reserve.lecture || []).reduce((n, g) => n + g.questions.filter((q) => codes.includes(q.etiquette) && !(vus || {})[q.id]).length, 0) : 0);
    if (neufs < rep[d]) sorties.push({ code: d, domaine: d, libelle: NOMS_COURTS_MATIERES[d] || d, non_vus: neufs, besoin: rep[d] });
  }
  return sorties;
}

// serie-2g, étape 6 : l'écran se montre par « vue » (une seule préoccupation à la fois) ; chaque vue garde les identifiants de ses boutons.
export const VUES_THEMES = Object.freeze({ themes: 'Travailler un thème précis', niveau: 'Niveau', duree: 'Durée d’une séance', plafond: 'Plafond du jour', histoire: 'Histoire (thème)', chrono: 'Top chrono', mission: 'Mission sur papier', erreurs: 'Erreurs refaites', decouverte: 'Moment découverte', indices: 'Indices', anglais: 'Anglais et voix', clavier: 'Clavier de l’application' });
export async function afficherThemesSemaine({ racine, depot, horloge, retour, vue = 'themes', lire = lireParFetch }) {
  let contenu;
  try { contenu = await chargerSerie({ lire }); }
  catch (e) { vider(racine); racine.append(el('section', { classe: 'carte', id: 'themes-erreur' }, el('p', { classe: 'grand etat-ko', texte: TEXTES_PARENT.carte_erreur }), el('p', { classe: 'aide', texte: e && e.message ? e.message : String(e) }), el('button', { type: 'button', classe: 'btn sec', id: 'themes-retour', texte: TEXTES_PARENT.retour_zone }))); racine.querySelector('#themes-retour').addEventListener('click', () => retour()); return; }
  const config = contenu.configuration;
  let selection = normaliserSelection(await depot.lireMeta(CLE_SELECTION), contenu);
  let { reglages } = normaliserReglages(await depot.lireMeta('serie_reglages'), config);
  const vus = (await depot.lireMeta(CLE_VUS)) || {};
  const voixListe = await attendreVoix(syntheseDuNavigateur(), 800);
  const msg = el('p', { classe: 'msg', id: 'msg-themes', role: 'status', 'aria-live': 'polite' });
  const btn = (texte, fn, { id, sec = true, pressed, desactive = false, label } = {}) => {
    const b = el('button', { type: 'button', classe: 'btn petit' + (sec ? ' sec' : '') + (pressed ? ' choisi' : ''), id }); b.textContent = texte;
    if (pressed !== undefined) b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    if (label) b.setAttribute('aria-label', label);
    if (desactive) b.setAttribute('aria-disabled', 'true'); else b.addEventListener('click', async () => { await fn(); });
    return b;
  };
  const enregistrerSelection = async (n) => { selection = normaliserSelection({ ...selection, ...n }, contenu); await depot.ecrireMeta(CLE_SELECTION, selection); await dessiner(); msg.textContent = TEXTES_PARENT.enregistre; };
  const enregistrerReglages = async (k, v) => { await depot.ecrireMeta('serie_reglages', { ...reglages, [k]: v }); reglages = normaliserReglages({ ...reglages, [k]: v }, config).reglages; await dessiner(); msg.textContent = TEXTES_PARENT.enregistre; };

  async function dessiner() {
    const maintenant = horloge.maintenant(); const date = dateLocale(maintenant);
    const { filtre } = await filtreDuJour(depot, contenu, date); const permis = filtre.permis;      // serie-2e : « Vu en classe »
    const reserve = constituerReserve(contenu.ensembles, selection.theme_id, permis); const complete = constituerReserve(contenu.ensembles, selection.theme_id);
    const seuil = config.stock_bas_seuil;
    vider(racine);
    const parts = {}; const P = (k) => (parts[k] ||= []);
    racine.append(el('h2', { id: 'titre-themes', texte: VUES_THEMES[vue] || TEXTES_PARENT.themes_titre }), ...(vue === 'themes' ? [el('p', { classe: 'aide', texte: typo(TEXTES_PARENT.themes_intro) })] : []), msg);
    // Étiquettes, par domaine.
    const sect = el('section', { classe: 'carte', id: 'themes-etiquettes' }, el('h3', { texte: TEXTES_PARENT.etiquettes_titre }));
    for (const d of ORDRE_DOMAINES) {
      const liste = [...contenu.etiquettes.values()].filter((e) => e.domaine === d); if (!liste.length) continue;
      const ul = el('ul', { classe: 'liste-etiquettes' });
      for (const e of liste) {
        const li = el('li', { 'data-etiquette': e.code });
        if (e.statut !== 'ouvert') { li.append(el('span', { classe: 'etiquette-grisee', texte: `${e.libelle} : ${e.raison || 'pas encore ouverte'}` })); ul.append(li); continue; }
        const st = stockEtiquette(reserve, e.code, niveauDe(selection, e.domaine), vus); const coche = selection.etiquettes.includes(e.code);
        if (st.total === 0 && stockEtiquette(complete, e.code, niveauDe(selection, e.domaine), vus).total > 0) {      // serie-2e (233) : thème entièrement fermé, grisé ; s'il était coché, il est ignoré
          li.append(el('span', { classe: 'etiquette-grisee', id: `etq-ferme-${e.code}`, texte: `${e.libelle} : ${TEXTES_NOTIONS.theme_ferme}` })); ul.append(li); continue;
        }
        li.append(btn(e.libelle, () => enregistrerSelection({ etiquettes: coche ? selection.etiquettes.filter((c) => c !== e.code) : [...selection.etiquettes, e.code], date_coches: new Date(maintenant).toISOString() }), { id: `etq-${e.code}`, pressed: coche, desactive: st.total === 0 }));
        li.append(el('span', { classe: 'stock' + (st.total && stockBas(st, seuil) ? ' etat-att' : ''), id: `stock-${e.code}`, texte: st.total === 0 ? TEXTES_PARENT.aucun_exercice : TEXTES_PARENT.stock(st.non_vus, stockBas(st, seuil)) }));
        ul.append(li);
      }
      sect.append(el('h4', { texte: NOMS_DOMAINES[d] || d }), ul);
    }
    if (selection.date_coches) sect.append(el('p', { classe: 'aide', id: 'date-coches', texte: TEXTES_PARENT.coches_du(jjmm(selection.date_coches)) }));
    P('themes').push(sect);
    // Niveau, thème.
    // serie-2g (décision PM 287) : « Même niveau partout » (par défaut, comme avant) ou un niveau par matière. La lecture suit le français ; le top chrono garde son propre niveau.
    const parMatiere = selection.niveau_mode === 'par_matiere';
    const sectionNiveau = el('section', { classe: 'carte', id: 'themes-niveau' }, el('h3', { texte: TEXTES_PARENT.niveau_titre }),
      el('div', { classe: 'ligne' }, btn(TEXTES_PARENT.niveau_meme, () => enregistrerSelection({ niveau_mode: 'meme' }), { id: 'niveau-mode-meme', pressed: !parMatiere }), btn(TEXTES_PARENT.niveau_par_matiere, () => enregistrerSelection({ niveau_mode: 'par_matiere', niveaux: Object.fromEntries(MATIERES_NIVEAU.map((m) => [m, selection.niveaux[m]])) }), { id: 'niveau-mode-matiere', pressed: parMatiere })));
    if (!parMatiere) sectionNiveau.append(el('div', { classe: 'ligne' }, ...NIVEAUX.map((n) => btn(`Niveau ${n}`, () => enregistrerSelection({ niveau: n, niveaux: Object.fromEntries(MATIERES_NIVEAU.map((m) => [m, n])) }), { id: `niveau-${n}`, pressed: selection.niveau === n }))));
    else for (const m of MATIERES_NIVEAU) sectionNiveau.append(el('div', { classe: 'ligne niveau-matiere', 'data-matiere': m }, el('span', { classe: 'nom-reglage', texte: NOMS_DOMAINES[m] || m }), ...NIVEAUX.map((n) => btn(`Niveau ${n}`, () => enregistrerSelection({ niveaux: { ...selection.niveaux, [m]: n } }), { id: `niveau-${m}-${n}`, pressed: selection.niveaux[m] === n, label: `${NOMS_DOMAINES[m] || m} : niveau ${n}` }))));
    sectionNiveau.append(el('p', { classe: 'aide', id: 'niveau-aide', texte: typo(TEXTES_PARENT.niveau_aide) }), ...(parMatiere ? [el('p', { classe: 'aide', id: 'niveau-matiere-aide', texte: typo(TEXTES_PARENT.niveau_par_matiere_aide) })] : []));
    P('niveau').push(sectionNiveau);
    P('histoire').push(el('section', { classe: 'carte', id: 'themes-theme' }, el('h3', { texte: TEXTES_PARENT.theme_titre }), el('div', { classe: 'ligne' },
      btn(TEXTES_PARENT.sans_theme, () => enregistrerSelection({ theme_id: null }), { id: 'theme-aucun', pressed: selection.theme_id === null }),
      ...[...contenu.themes.values()].map((t) => btn(t.titre, () => enregistrerSelection({ theme_id: t.id }), { id: `theme-${t.id}`, pressed: selection.theme_id === t.id })))));
    // Top chrono, mission papier.
    P('chrono').push(el('section', { classe: 'carte', id: 'themes-chrono' }, el('h3', { texte: TEXTES_PARENT.chrono_titre }),
      el('div', { classe: 'ligne' }, btn(TEXTES_PARENT.chrono_actif, () => enregistrerSelection({ chrono_actif: !selection.chrono_actif }), { id: 'chrono-actif', pressed: selection.chrono_actif }), btn(TEXTES_PARENT.chrono_visible, () => enregistrerSelection({ chrono_visible: !selection.chrono_visible }), { id: 'chrono-visible', pressed: selection.chrono_visible })),
      el('div', { classe: 'ligne' }, btn(NOMS_CATEGORIES.melange, () => enregistrerSelection({ chrono_categorie: 'melange' }), { id: 'chrono-cat-melange', pressed: selection.chrono_categorie === 'melange' }), btn(TEXTES_PARENT.chrono_auto, () => enregistrerSelection({ chrono_categorie: 'auto' }), { id: 'chrono-cat-auto', pressed: selection.chrono_categorie === 'auto' }), ...CATEGORIES.filter((c) => c !== 'melange').map((c) => btn(NOMS_CATEGORIES[c], () => enregistrerSelection({ chrono_categorie: c }), { id: `chrono-cat-${c}`, pressed: selection.chrono_categorie === c })))));
    P('chrono').push(el('section', { classe: 'carte', id: 'themes-chrono-niveau' }, el('h3', { texte: TEXTES_PARENT.chrono_niveau_titre }), el('div', { classe: 'ligne' },
      btn(parMatiere ? TEXTES_PARENT.chrono_niveau_comme_maths : TEXTES_PARENT.chrono_niveau_comme, () => enregistrerSelection({ chrono_niveau: 'comme' }), { id: 'chrono-niveau-comme', pressed: selection.chrono_niveau === 'comme' }),
      ...NIVEAUX.map((n) => btn(`Niveau ${n}`, () => enregistrerSelection({ chrono_niveau: n }), { id: `chrono-niveau-${n}`, pressed: selection.chrono_niveau === n }))), el('p', { classe: 'aide', id: 'chrono-niveau-aide', texte: typo(TEXTES_PARENT.niveau_aide) })));
    P('mission').push(el('section', { classe: 'carte', id: 'themes-mission' }, el('h3', { texte: TEXTES_PARENT.mission_titre }), el('div', { classe: 'ligne' }, btn(TEXTES_PARENT.mission_actif, () => enregistrerSelection({ mission: !selection.mission }), { id: 'mission-actif', pressed: selection.mission && missionDisponible(contenu, selection, permis), desactive: !missionDisponible(contenu, selection, permis) })),
      ...(missionDisponible(contenu, selection, permis) ? [] : [el('p', { classe: 'aide etat-att', id: 'mission-aucune', texte: TEXTES_PARENT.mission_aucune })])));
    // serie-2c (décision PM 194) : erreurs refaites, allumées par défaut.
    P('erreurs').push(el('section', { classe: 'carte', id: 'themes-erreurs' }, el('h3', { texte: TEXTES_PARENT.erreurs_titre }), el('div', { classe: 'ligne' }, btn(TEXTES_PARENT.erreurs_actif, () => enregistrerSelection({ erreurs_refaites: !selection.erreurs_refaites }), { id: 'erreurs-actif', pressed: selection.erreurs_refaites })), el('p', { classe: 'aide', texte: typo(TEXTES_PARENT.erreurs_aide) })));
    // serie-2h (décision PM 403) : « Mini-leçons », allumées par défaut.
    P('erreurs').push(el('section', { classe: 'carte', id: 'themes-lecons' }, el('h3', { texte: TEXTES_PARENT.lecons_titre }), el('div', { classe: 'ligne' }, btn(TEXTES_PARENT.lecons_actif, () => enregistrerSelection({ mini_lecons: !selection.mini_lecons }), { id: 'lecons-actif', pressed: selection.mini_lecons })), el('p', { classe: 'aide', texte: typo(TEXTES_PARENT.lecons_aide) })));
    // serie-2h (décision PM 404) : « Clavier de l'application », allumé par défaut.
    P('clavier').push(el('section', { classe: 'carte', id: 'themes-clavier' }, el('h3', { texte: TEXTES_PARENT.clavier_titre }), el('div', { classe: 'ligne' }, btn(TEXTES_PARENT.clavier_actif, () => enregistrerSelection({ clavier_app: !selection.clavier_app }), { id: 'clavier-actif', pressed: selection.clavier_app })), el('p', { classe: 'aide', texte: typo(TEXTES_PARENT.clavier_aide) })));
    // serie-2g (décision PM 326) : « Moment découverte », allumé par défaut.
    P('decouverte').push(el('section', { classe: 'carte', id: 'themes-decouverte' }, el('h3', { texte: TEXTES_PARENT.decouverte_titre }), el('div', { classe: 'ligne' }, btn(TEXTES_PARENT.decouverte_actif, () => enregistrerSelection({ decouverte: !selection.decouverte }), { id: 'decouverte-actif', pressed: selection.decouverte })), el('p', { classe: 'aide', texte: typo(TEXTES_PARENT.decouverte_aide) })));
    // serie-2e (décision PM 249) : « Indices disponibles après », 1 minute par défaut.
    const dl = selection.indices_delai;
    P('indices').push(el('section', { classe: 'carte', id: 'themes-indices' }, el('h3', { texte: TEXTES_INDICES.titre }), el('div', { classe: 'ligne' },
      btn(TEXTES_INDICES.tout, () => enregistrerSelection({ indices_delai: 'tout' }), { id: 'indices-tout', pressed: dl === 'tout' }), btn(TEXTES_INDICES.t60, () => enregistrerSelection({ indices_delai: 60 }), { id: 'indices-60', pressed: dl === 60 }),
      btn(TEXTES_INDICES.t120, () => enregistrerSelection({ indices_delai: 120 }), { id: 'indices-120', pressed: dl === 120 }), btn(TEXTES_INDICES.jamais, () => enregistrerSelection({ indices_delai: 'jamais' }), { id: 'indices-jamais', pressed: dl === 'jamais' })),
      el('p', { classe: 'aide', texte: typo(TEXTES_INDICES.aide(Object.keys(contenu.indices || {}).length)) })));
    // serie-1k (décision PM 156) : anglais écrit, éteint par défaut.
    const anglaisDispo = reserve.corriges.some(({ ex }) => contenu.etiquettes.get(ex.etiquette) && contenu.etiquettes.get(ex.etiquette).domaine === 'anglais' && contenu.etiquettes.get(ex.etiquette).statut === 'ouvert');
    P('anglais').push(el('section', { classe: 'carte', id: 'themes-anglais' }, el('h3', { texte: TEXTES_PARENT.anglais_titre }), el('div', { classe: 'ligne' }, btn(TEXTES_PARENT.anglais_actif, () => enregistrerSelection({ anglais: !selection.anglais }), { id: 'anglais-actif', pressed: selection.anglais })),
      el('p', { classe: 'aide', texte: typo(TEXTES_PARENT.anglais_aide) }), ...(anglaisDispo ? [] : [el('p', { classe: 'aide etat-att', id: 'anglais-aucun', texte: TEXTES_PARENT.anglais_aucun })])));
    // serie-2a (décisions PM 168, 169) : voix anglaise. Éteinte par défaut ; grisée sans voix anglaise (message + chemin des réglages de l'iPad) ; « Tester » parle à l'appui seulement.
    {
      const env = syntheseDuNavigateur(); const voix = meilleureVoix(env ? voixListe : []);
      const bTest = btn(TEXTES_PARENT.voix_tester, () => { dire(env, TEXTES_PARENT.voix_essai, voix); }, { id: 'voix-test', desactive: !voix });
      P('anglais').push(el('section', { classe: 'carte', id: 'themes-voix' }, el('h3', { texte: TEXTES_PARENT.voix_titre }), el('div', { classe: 'ligne' },
        btn(TEXTES_PARENT.voix_actif, () => enregistrerSelection({ ecouter: !selection.ecouter }), { id: 'voix-actif', pressed: voix ? selection.ecouter : false, desactive: !voix }), bTest),
        el('p', { classe: 'aide', texte: typo(TEXTES_PARENT.voix_aide) }),
        voix ? el('p', { classe: 'aide', id: 'voix-nom', texte: TEXTES_PARENT.voix_nom(voix.name || voix.lang) }) : el('p', { classe: 'aide etat-att', id: 'voix-aucune', texte: TEXTES_PARENT.voix_aucune })));
    }
    // Réglages : durée d'une séance (vue « duree ») ; plafond du jour, séances par jour et pause (vue « plafond »).
    const ligneReglage = (k) => { const b = config.bornes[k]; const v = reglages[k]; const u = TEXTES_PARENT.unite[k]; const nom = TEXTES_PARENT.reglage[k];
      return el('div', { classe: 'ligne reglage', 'data-reglage': k }, el('span', { classe: 'nom-reglage', texte: nom }),
        btn('−', () => enregistrerReglages(k, v - b.pas), { id: `moins-${k}`, desactive: v - b.pas < b.min, label: `${nom} : diminuer` }),
        el('strong', { id: `valeur-${k}`, texte: `${v}${u ? ' ' + u : ''}` }),
        btn('+', () => enregistrerReglages(k, v + b.pas), { id: `plus-${k}`, desactive: v + b.pas > b.max, label: `${nom} : augmenter` })); };
    P('duree').push(el('section', { classe: 'carte', id: 'themes-reglages' }, ligneReglage('duree_seance_min')));
    P('plafond').push(el('section', { classe: 'carte', id: 'themes-reglages' }, ...CLES_REGLAGES.filter((k) => k !== 'duree_seance_min').map(ligneReglage)));
    // Alerte stock bas.
    const bas = alertesStock({ contenu, selection, vus, permis });
    if (bas.length) P('themes').push(el('section', { classe: 'carte', id: 'alerte-stock' }, el('p', { classe: 'grand etat-att', id: 'texte-alerte-stock', texte: typo(TEXTES_PARENT.alerte_stock_bas(nomsCourts(bas.map((s) => s.libelle), 4))) })));
    const sansEffet = cochesSansEffet(reserve, contenu.etiquettes, selection);
    if (sansEffet) P('themes').push(el('section', { classe: 'carte', id: 'coches-sans-effet' }, el('p', { classe: 'grand etat-att', id: 'texte-coches-sans-effet', texte: typo(TEXTES_NOTIONS.coches_sans_effet) })));
    racine.append(...(parts[vue] || []));
  }
  await dessiner();
}

// serie-2g, étape 6 : peut-on lancer une séance maintenant ? { autorise, refus (texte), sansEffet }. Mêmes règles que l'ancien bouton « Lancer la série » de l'écran des thèmes.
export async function etatLancement({ contenu, depot, horloge, lire = lireParFetch }) {
  const config = contenu.configuration; const date = dateLocale(horloge.maintenant());
  const selection = normaliserSelection(await depot.lireMeta(CLE_SELECTION), contenu); const { reglages } = normaliserReglages(await depot.lireMeta('serie_reglages'), config);
  const { filtre } = await filtreDuJour(depot, contenu, date); const reserve = constituerReserve(contenu.ensembles, selection.theme_id, filtre.permis);
  const seancesSerie = await lireSeancesSerieDuJour(depot, date, { sansEssai: true });
  const duJourTuteur = (await depot.lireSeancesDuJour(date)).filter((s) => !!s && typeof s.debut_ms === 'number' && !!s.blocs);
  const b = budgetDuJour({ seancesTuteur: duJourTuteur, seancesSerie, reglages, temps: config.temps, maintenantMs: horloge.maintenant() });
  const sansEffet = cochesSansEffet(reserve, contenu.etiquettes, selection);
  return { autorise: b.autorise && !sansEffet, sansEffet, refus: b.autorise ? null : typo(texteRefus(b, reglages)), selection, reglages };
}
