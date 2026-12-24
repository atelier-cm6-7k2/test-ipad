// serie_themes.js : écran PARENT « Thèmes de la semaine » et réglages de la série (affiché dans la zone parent, donc derrière son calcul de contrôle).
// Le parent coche les étiquettes à travailler, choisit le niveau, le thème de l'histoire, le top chrono (catégorie, chrono visible), la mission sur papier, et règle la durée d'une séance,
// le plafond du jour, le nombre de séances par jour et la pause (bornes du fichier de configuration). Tout est enregistré dans meta (serie_selection, serie_reglages) dès qu'on appuie.
import { el } from './composants.js';
import { chargerSerie } from './chargeur_serie.js';
import { lireParFetch } from './chargeur_lots.js';
import { normaliserReglages, CLES_REGLAGES } from './serie_reglages.js';
import { budgetDuJour } from './budget_jour.js';
import { lireSeancesSerieDuJour } from './serie_depot.js';
import { constituerReserve, normaliserSelection, stockEtiquette, stockBas, NIVEAUX } from './serie_tirage.js';
import { CATEGORIES } from './serie_generateur.mjs';
import { TEXTES_PARENT, NOMS_CATEGORIES, NOMS_DOMAINES, texteRefus, nomsCourts } from './serie_textes.js';
import { CLE_SELECTION, CLE_VUS } from './serie.js';
import { dateLocale } from './session.js';
import { typo } from './messages.js';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
const ORDRE_DOMAINES = ['maths', 'francais', 'anglais', 'logique', 'culture'];
const jjmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

// Y a-t-il au moins une mission sur papier utilisable pour le thème choisi (neutres + celles du thème) ? Sinon le bouton « Inclure une mission » est grisé (décision PM 79).
export const missionDisponible = (contenu, selection) => constituerReserve(contenu.ensembles, selection.theme_id).missions.length > 0;
// Alertes « stock bas » pour une sélection (fonction pure, réutilisée par la carte de la zone parent) : [{ code, libelle, non_vus }].
export function alertesStock({ contenu, selection, vus }) {
  const reserve = constituerReserve(contenu.ensembles, selection.theme_id);
  const seuil = contenu.configuration.stock_bas_seuil;
  const avec = new Set(reserve.corriges.map(({ ex }) => ex.etiquette));
  const codes = selection.etiquettes.length ? selection.etiquettes : [...contenu.etiquettes.values()].filter((e) => e.statut === 'ouvert' && avec.has(e.code)).map((e) => e.code);
  return codes.filter((c) => avec.has(c)).map((c) => ({ code: c, libelle: contenu.etiquettes.get(c).libelle, ...stockEtiquette(reserve, c, selection.niveau, vus) })).filter((s) => stockBas(s, seuil));
}

export async function afficherThemesSemaine({ racine, depot, horloge, retour, lancer, lire = lireParFetch }) {
  let contenu;
  try { contenu = await chargerSerie({ lire }); }
  catch (e) { vider(racine); racine.append(el('section', { classe: 'carte', id: 'themes-erreur' }, el('p', { classe: 'grand etat-ko', texte: TEXTES_PARENT.carte_erreur }), el('p', { classe: 'aide', texte: e && e.message ? e.message : String(e) }), el('button', { type: 'button', classe: 'btn sec', id: 'themes-retour', texte: TEXTES_PARENT.retour_zone }))); racine.querySelector('#themes-retour').addEventListener('click', () => retour()); return; }
  const config = contenu.configuration;
  let selection = normaliserSelection(await depot.lireMeta(CLE_SELECTION), contenu);
  let { reglages } = normaliserReglages(await depot.lireMeta('serie_reglages'), config);
  const vus = (await depot.lireMeta(CLE_VUS)) || {};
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
    const reserve = constituerReserve(contenu.ensembles, selection.theme_id);
    const seuil = config.stock_bas_seuil;
    vider(racine);
    racine.append(el('h2', { id: 'titre-themes', texte: TEXTES_PARENT.themes_titre }), el('p', { classe: 'aide', texte: typo(TEXTES_PARENT.themes_intro) }));
    // Étiquettes, par domaine.
    const sect = el('section', { classe: 'carte', id: 'themes-etiquettes' }, el('h3', { texte: TEXTES_PARENT.etiquettes_titre }));
    for (const d of ORDRE_DOMAINES) {
      const liste = [...contenu.etiquettes.values()].filter((e) => e.domaine === d); if (!liste.length) continue;
      const ul = el('ul', { classe: 'liste-etiquettes' });
      for (const e of liste) {
        const li = el('li', { 'data-etiquette': e.code });
        if (e.statut !== 'ouvert') { li.append(el('span', { classe: 'etiquette-grisee', texte: `${e.libelle} : ${e.raison || 'pas encore ouverte'}` })); ul.append(li); continue; }
        const st = stockEtiquette(reserve, e.code, selection.niveau, vus); const coche = selection.etiquettes.includes(e.code);
        li.append(btn(e.libelle, () => enregistrerSelection({ etiquettes: coche ? selection.etiquettes.filter((c) => c !== e.code) : [...selection.etiquettes, e.code], date_coches: new Date(maintenant).toISOString() }), { id: `etq-${e.code}`, pressed: coche, desactive: st.total === 0 }));
        li.append(el('span', { classe: 'stock' + (st.total && stockBas(st, seuil) ? ' etat-att' : ''), id: `stock-${e.code}`, texte: st.total === 0 ? TEXTES_PARENT.aucun_exercice : TEXTES_PARENT.stock(st.non_vus, stockBas(st, seuil)) }));
        ul.append(li);
      }
      sect.append(el('h4', { texte: NOMS_DOMAINES[d] || d }), ul);
    }
    if (selection.date_coches) sect.append(el('p', { classe: 'aide', id: 'date-coches', texte: TEXTES_PARENT.coches_du(jjmm(selection.date_coches)) }));
    racine.append(sect);
    // Niveau, thème.
    racine.append(el('section', { classe: 'carte', id: 'themes-niveau' }, el('h3', { texte: TEXTES_PARENT.niveau_titre }), el('div', { classe: 'ligne' }, ...NIVEAUX.map((n) => btn(`Niveau ${n}`, () => enregistrerSelection({ niveau: n }), { id: `niveau-${n}`, pressed: selection.niveau === n })))));
    racine.append(el('section', { classe: 'carte', id: 'themes-theme' }, el('h3', { texte: TEXTES_PARENT.theme_titre }), el('div', { classe: 'ligne' },
      btn(TEXTES_PARENT.sans_theme, () => enregistrerSelection({ theme_id: null }), { id: 'theme-aucun', pressed: selection.theme_id === null }),
      ...[...contenu.themes.values()].map((t) => btn(t.titre, () => enregistrerSelection({ theme_id: t.id }), { id: `theme-${t.id}`, pressed: selection.theme_id === t.id })))));
    // Top chrono, mission papier.
    racine.append(el('section', { classe: 'carte', id: 'themes-chrono' }, el('h3', { texte: TEXTES_PARENT.chrono_titre }),
      el('div', { classe: 'ligne' }, btn(TEXTES_PARENT.chrono_actif, () => enregistrerSelection({ chrono_actif: !selection.chrono_actif }), { id: 'chrono-actif', pressed: selection.chrono_actif }), btn(TEXTES_PARENT.chrono_visible, () => enregistrerSelection({ chrono_visible: !selection.chrono_visible }), { id: 'chrono-visible', pressed: selection.chrono_visible })),
      el('div', { classe: 'ligne' }, btn(NOMS_CATEGORIES.melange, () => enregistrerSelection({ chrono_categorie: 'melange' }), { id: 'chrono-cat-melange', pressed: selection.chrono_categorie === 'melange' }), btn(TEXTES_PARENT.chrono_auto, () => enregistrerSelection({ chrono_categorie: 'auto' }), { id: 'chrono-cat-auto', pressed: selection.chrono_categorie === 'auto' }), ...CATEGORIES.filter((c) => c !== 'melange').map((c) => btn(NOMS_CATEGORIES[c], () => enregistrerSelection({ chrono_categorie: c }), { id: `chrono-cat-${c}`, pressed: selection.chrono_categorie === c })))));
    racine.append(el('section', { classe: 'carte', id: 'themes-mission' }, el('h3', { texte: TEXTES_PARENT.mission_titre }), el('div', { classe: 'ligne' }, btn(TEXTES_PARENT.mission_actif, () => enregistrerSelection({ mission: !selection.mission }), { id: 'mission-actif', pressed: selection.mission && missionDisponible(contenu, selection), desactive: !missionDisponible(contenu, selection) })),
      ...(missionDisponible(contenu, selection) ? [] : [el('p', { classe: 'aide etat-att', id: 'mission-aucune', texte: TEXTES_PARENT.mission_aucune })])));
    // Réglages.
    const regl = el('section', { classe: 'carte', id: 'themes-reglages' }, el('h3', { texte: TEXTES_PARENT.reglages_titre }));
    for (const k of CLES_REGLAGES) {
      const b = config.bornes[k]; const v = reglages[k]; const u = TEXTES_PARENT.unite[k]; const nom = TEXTES_PARENT.reglage[k];
      regl.append(el('div', { classe: 'ligne reglage', 'data-reglage': k }, el('span', { classe: 'nom-reglage', texte: nom }),
        btn('−', () => enregistrerReglages(k, v - b.pas), { id: `moins-${k}`, desactive: v - b.pas < b.min, label: `${nom} : diminuer` }),
        el('strong', { id: `valeur-${k}`, texte: `${v}${u ? ' ' + u : ''}` }),
        btn('+', () => enregistrerReglages(k, v + b.pas), { id: `plus-${k}`, desactive: v + b.pas > b.max, label: `${nom} : augmenter` })));
    }
    racine.append(regl);
    // Alerte stock bas.
    const bas = alertesStock({ contenu, selection, vus });
    if (bas.length) racine.append(el('section', { classe: 'carte', id: 'alerte-stock' }, el('p', { classe: 'grand etat-att', id: 'texte-alerte-stock', texte: typo(TEXTES_PARENT.alerte_stock_bas(nomsCourts(bas.map((s) => s.libelle)))) })));
    // Lancer, retour.
    const seancesSerie = await lireSeancesSerieDuJour(depot, date, { sansEssai: true });
    const duJourTuteur = (await depot.lireSeancesDuJour(date)).filter((s) => !!s && typeof s.debut_ms === 'number' && !!s.blocs);
    const b = budgetDuJour({ seancesTuteur: duJourTuteur, seancesSerie, reglages, temps: config.temps, maintenantMs: maintenant });
    const bas2 = el('div', { classe: 'ligne' });
    if (b.autorise) bas2.append(btn(TEXTES_PARENT.lancer, async () => lancer(), { id: 'lancer-serie', sec: false }));
    else { bas2.append(btn(TEXTES_PARENT.lancer, async () => {}, { id: 'lancer-serie', sec: false, desactive: true })); bas2.append(el('p', { classe: 'aide etat-att', id: 'lancer-refus', texte: `${TEXTES_PARENT.lancer_refus} ${typo(texteRefus(b, reglages))}` })); }
    bas2.append(btn(TEXTES_PARENT.retour_zone, async () => retour(), { id: 'themes-retour' }));
    racine.append(bas2, msg);
  }
  await dessiner();
}
