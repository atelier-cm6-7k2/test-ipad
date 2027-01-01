// plaisir_ecrans.js : écrans de la couche « Avatar, badges et trésors » (serie-2b) : « Un trésor t'attend », lecture d'un trésor, « Ma vitrine ».
// Réglage éteint : ces écrans ne s'ouvrent pas (retour à l'accueil) et rien n'est lu ni écrit. Jamais pendant un exercice. Texte brut (textContent) ; images = fichiers SVG de l'application (aucun style, aucun script).
import { el, brancher } from './composants.js';
import { lireJsonParFetch, lireTexteParFetch } from './chargeur_lots.js';
import { lireReglages } from './reglages.js';
import { badgesVisibles, lireEtat, estActif, tresorEnAttente, tresorsVisibles, marquer, noterAvatar } from './plaisir.mjs';
import { cadrerVignette, PERSONNAGES, PALETTES, tousObjets, avatarValide, basculer, couches, recolorer, urlDonnees, objetsNouveaux, couleurCheveux, recolorerCheveux, RUBRIQUES } from './plaisir_avatar.mjs';
import { typo } from './messages.js';
import { chargerSerie } from './chargeur_serie.js';
import { lireParFetch } from './chargeur_lots.js';
import { normaliserSelection } from './serie_tirage.js';
import { historiqueErreurs, enAttente } from './serie_erreurs.mjs';
import { normaliserNotes, CLE_NOTES } from './compte_rendu.mjs';
import { validerMissions, missionsVisibles, objetsDeMissions, trophéesGagnés, missionsDe, dispoDepuis } from './plaisir_missions.mjs';

export const TEXTES_PLAISIR = Object.freeze({
  tresor_attend: 'Un trésor t’attend', ouvrir: 'Ouvrir', ma_vitrine: 'Ma vitrine', vitrine_vide: 'Les trésors que tu trouves se rangent ici.', fermer: 'Fermer', mes_badges: 'Mes badges', mon_avatar: 'Mon avatar', mon_personnage: 'Mon personnage', la_loutre: 'La loutre', l_enfant: 'L’enfant', mes_couleurs: 'Mes couleurs', mes_objets: 'Mes objets',
  changer: 'Changer', mes_missions: 'Mes missions', onglet_tresors: 'Trésors', onglet_badges: 'Badges', onglet_trophees: 'Trophées', mission_faite: 'Mission faite !', trophee_gagne: 'Trophée gagné !',
});
const NS = 'http://www.w3.org/2000/svg';
const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
export async function chargerTresors(lire = lireJsonParFetch) { return lire('./contenu/plaisir/tresors.json'); }
// serie-2g : missions.json (textes, cibles, fichiers, cadres : il fait foi). Refusé s'il est abîmé : la vitrine se montre alors sans missions.
export async function chargerMissions(lire = lireJsonParFetch) { const c = await lire('./contenu/culture/missions.json'); const e = validerMissions(c); if (e.length) throw new Error('missions.json refusé : ' + e[0]); return c; }
const cadreSvg = (texte, c) => texte.replace(/viewBox="[^"]*"/, `viewBox="${c.x} ${c.y} ${c.cote} ${c.cote}"`);
// Vignette d'un accessoire (cadrée sur l'objet) : image en données, aucun style.
async function vignetteMission(m, lireTexte) { const t = await (lireTexte || lireTexteParFetch)(`./plaisir/avatar/objets/${m.fichier}`); return el('img', { src: urlDonnees(cadreSvg(t, m.cadre)), alt: '', classe: 'vignette-mission', width: '72', height: '72' }); }
// Fin de séance : « Mission faite ! » (accessoire) et « Trophée gagné ! », avec leur message ; apparition douce une fois (classe badge-nouveau : 0,6 s, coupée par « calme » et prefers-reduced-motion).
export async function blocMissionsFin({ mission, trophee }, lireTexte) {
  const blocs = [];
  if (mission && mission.cadre) { const img = await vignetteMission({ fichier: mission.fichier, cadre: mission.cadre }, lireTexte); img.setAttribute('width', '160'); img.setAttribute('height', '160'); blocs.push(el('div', { classe: 'mission-fin badge-nouveau', id: 'mission-fin', 'data-mission': mission.code }, img, el('p', { classe: 'grand nom-badge', texte: typo(TEXTES_PLAISIR.mission_faite) }), el('p', { classe: 'texte-badge', texte: typo(mission.message) }))); }
  if (trophee) blocs.push(el('div', { classe: 'mission-fin trophee-fin badge-nouveau', id: 'trophee-fin', 'data-trophee': trophee.code }, el('img', { src: `./plaisir/trophees/${trophee.fichier}`, alt: '', classe: 'image-trophee', width: '160', height: '160' }), el('p', { classe: 'grand nom-badge', texte: typo(trophee.nom) }), el('p', { classe: 'texte-badge', texte: typo(trophee.message) })));
  return blocs.length ? el('div', { classe: 'badges-fin missions-fin', id: 'missions-fin' }, ...blocs) : null;
}

// Le coffre fermé de la maquette, construit nœud par nœud (pas d'analyse de HTML). Le couvercle porte la classe « coffre-couvercle » : seule animation, une fois, 1 s, coupée par « calme » et par prefers-reduced-motion (style_enfant.css).
export function creerCoffre() {
  const n = (tag, a = {}, ...enf) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...enf); return e; };
  const trait = { stroke: '#1B2A38', 'stroke-width': '4' };
  const svg = n('svg', { viewBox: '-170 -130 340 270', width: '340', height: '270', focusable: 'false', 'aria-hidden': 'true' },
    n('ellipse', { cx: '0', cy: '96', rx: '120', ry: '14', fill: '#1B2A38', opacity: '.12' }),
    n('rect', { x: '-110', y: '-10', width: '220', height: '104', rx: '10', fill: '#B5703A', ...trait }),
    n('path', { d: 'M -110 30 H 110 M -50 -10 V 94 M 50 -10 V 94', stroke: '#8B5E34', 'stroke-width': '5', fill: 'none' }),
    n('g', { class: 'coffre-couvercle' }, n('path', { d: 'M -110 -10 C -110 -78 110 -78 110 -10 Z', fill: '#C8834A', ...trait, 'stroke-linejoin': 'round' }),
      n('path', { d: 'M -50 -10 C -50 -64 -40 -68 -40 -68 M 50 -10 C 50 -64 40 -68 40 -68', stroke: '#8B5E34', 'stroke-width': '5', fill: 'none' })),
    n('rect', { x: '-16', y: '12', width: '32', height: '40', rx: '7', fill: '#FFD84D', stroke: '#1B2A38', 'stroke-width': '3.5' }),
    n('circle', { cx: '0', cy: '28', r: '5', fill: '#1B2A38' }), n('path', { d: 'M 0 30 V 40', stroke: '#1B2A38', 'stroke-width': '3.5', 'stroke-linecap': 'round' }));
  const d = el('div', { classe: 'coffre tt-anime', id: 'coffre' }); d.append(svg); return d;
}

const imageTresor = (id, classe) => el('img', { src: `./plaisir/tresors/${id}.svg`, alt: '', classe: classe || 'image-tresor', width: '300', height: '160' });

// Contexte commun : { racine, depot, horloge, retour, ouvrirTresor, ouvrirVitrine }. `retour` ramène à l'accueil.
async function preparer({ racine, depot }) {
  const reglages = await lireReglages(depot); const etat = await lireEtat(depot);
  const ecran = (...noeuds) => { document.body.classList.add('enfant'); document.body.classList.remove('en-exercice'); vider(racine); racine.classList.add('large'); racine.append(el('div', { classe: `ecran-enfant ecran-plaisir f-${reglages.police}` }, ...noeuds)); };
  const gros = (texte, fn, { id, sec = false } = {}) => { const b = el('button', { type: 'button', classe: `btn gros${sec ? ' sec' : ''}`, id, texte }); let pris = false; brancher(b, async () => { if (pris) return; pris = true; try { await fn(); } finally { pris = false; } }, reglages.declenchement); return b; };
  return { ecran, gros, etat, reglages };
}

// Lecture d'un trésor : image, titre, texte. « Fermer » = lu (le trésor ne peut pas se perdre : il reste dans la vitrine).
export async function afficherLectureTresor(ctx, tresor, suite) {
  const { ecran, gros } = await preparer(ctx);
  ecran(el('article', { classe: 'carte tresor-lu', id: 'tresor-lu', 'data-tresor': tresor.id }, imageTresor(tresor.id, 'image-tresor grande'), el('h1', { id: 'tresor-titre', texte: typo(tresor.titre) }), el('p', { classe: 'etiquette', id: 'tresor-categorie', texte: tresor.categorie }), el('p', { classe: 'grand', id: 'tresor-texte', texte: typo(tresor.texte) })),
    gros(TEXTES_PLAISIR.fermer, async () => { await marquer(ctx.depot, tresor.id, 'lu'); await suite(); }, { id: 'tresor-fermer' }));
}

// « Un trésor t'attend » : un coffre, un seul bouton. Rien à l'écran si le réglage est éteint ou si aucun trésor n'attend.
export async function afficherTresor(ctx) {
  const { ecran, gros, etat } = await preparer(ctx);
  const attend = tresorEnAttente(etat); if (!estActif(etat) || !attend) return ctx.retour();
  const catalogue = await chargerTresors(ctx.lireJson); const tresor = catalogue.find((t) => t.id === attend.id); if (!tresor) return ctx.retour();
  ecran(el('h1', { id: 'titre-tresor-attend', texte: TEXTES_PLAISIR.tresor_attend }), creerCoffre(),
    gros(TEXTES_PLAISIR.ouvrir, async () => { await marquer(ctx.depot, tresor.id, 'ouvert'); await afficherLectureTresor(ctx, tresor, () => ctx.retour()); }, { id: 'tresor-ouvrir' }));
}

// « Ma vitrine » (serie-2g, décisions PM 328, 336, 344, 347) : trois zones comme les maquettes — mon avatar (et « Changer »), mes missions (trois au plus), onglets Trésors / Badges / Trophées.
// Seulement ce qui est obtenu : jamais une case vide. Jamais pendant un exercice.
async function contexteMissions(ctx, etat) {
  try {
    const catalogue = await chargerMissions(ctx.lireJson || lireJsonParFetch); let contenu = null; try { contenu = await chargerSerie({ lire: ctx.lireBinaire || lireParFetch }); } catch (_) { contenu = null; }
    const selection = contenu ? normaliserSelection(await ctx.depot.lireMeta('serie_selection'), contenu) : null; const dispo = selection ? dispoDepuis(selection) : {};
    let visibles = missionsVisibles(catalogue, etat, { dispo, aRevoir: true });
    if (visibles.some((m) => m.condition)) {       // M07 : seulement s'il y a un exercice à revoir
      let aRevoir = false;
      if (contenu && (dispo.erreurs_refaites !== false)) {
        const index = (await ctx.depot.lireMeta('serie_index')) || []; const seances = []; for (const e of index) { const x = await ctx.depot.lireMeta(`serie_seance:${e.id}`); if (x && x.mode !== 'essai' && x.emplacements) seances.push(x); }
        const exercices = new Map(); const textes = new Map(); for (const ens of Object.values(contenu.ensembles)) { for (const x of ens.exercices) exercices.set(x.id, x); for (const t of ens.textes || []) textes.set(t.id, t); }
        aRevoir = enAttente(historiqueErreurs(seances, { exercices, textes, etiquettes: contenu.etiquettes }, normaliserNotes(await ctx.depot.lireMeta(CLE_NOTES))));
      }
      visibles = missionsVisibles(catalogue, etat, { dispo: { ...dispo, erreurs_refaites: dispo.erreurs_refaites }, aRevoir });
    }
    return { catalogue, visibles, contenu };
  } catch (e) { console.error('vitrine', e); return null; }
}
// serie-2h : une couche de l'aperçu. Chaîne = objet tel quel ; { cheveux } = coiffure recolorée avec les cheveux du personnage ; { base } = personnage avec sa palette.
const imgCouche = (c, textes, perso) => {
  if (typeof c === 'string') return el('img', { src: c, alt: '', classe: 'couche-avatar' });
  if (c.cheveux) return el('img', { src: textes['obj:' + c.cheveux] ? urlDonnees(recolorerCheveux(textes['obj:' + c.cheveux], couleurCheveux(textes[perso]))) : c.url, alt: '', classe: 'couche-avatar', 'data-objet-couche': c.cheveux });
  return el('img', { src: urlDonnees(recolorer(textes[c.base], c.palette)), alt: '', classe: 'couche-avatar', 'data-base': c.base });
};
const lireCoiffures = async (textes, extra, lire) => { for (const o of extra) if (o.cat === 'cheveux') { try { textes['obj:' + o.id] = await lire(`./plaisir/avatar/objets/${o.id}.svg`); } catch (_) { /* couleur d'origine */ } } };

export async function afficherVitrine(ctx) {
  const { ecran, gros, etat } = await preparer(ctx);
  if (!estActif(etat)) return ctx.retour();
  const lireTexte = ctx.lireTexte || lireTexteParFetch;
  const catalogue = await chargerTresors(ctx.lireJson); const visibles = tresorsVisibles(etat).map((t) => catalogue.find((c) => c.id === t.id)).filter(Boolean);
  const obtenus = badgesVisibles(etat); let noms = {}; if (obtenus.length) { const bj = await (ctx.lireJson || lireJsonParFetch)('./contenu/plaisir/badges.json'); noms = Object.fromEntries(bj.badges.map((b) => [b.id, b.nom])); }
  const cm = await contexteMissions(ctx, etat); const extra = cm ? objetsDeMissions(cm.catalogue, etat) : [];
  const cartesBadges = obtenus.map((b) => el('div', { classe: 'carte-badge', 'data-badge': b.id }, el('img', { src: `./plaisir/badges/${b.id}.svg`, alt: '', width: '96', height: '96', classe: 'image-badge' }), el('span', { classe: 'nom-carte-badge', texte: typo(noms[b.id] || '') })));
  const cartes = visibles.map((t) => { const b = el('button', { type: 'button', classe: 'carte-tresor', 'data-tresor': t.id, 'aria-label': `${t.titre}. ${t.categorie}` }, imageTresor(t.id), el('span', { classe: 'titre-carte-tresor', texte: typo(t.titre) }), el('span', { classe: 'etiquette', texte: typo(t.categorie) }));
    b.addEventListener('click', () => afficherLectureTresor(ctx, t, () => afficherVitrine(ctx))); return b; });
  // Zone 1 : l'avatar tel qu'il est porté.
  const nb = etat.seances.length; const avatar = avatarValide(etat.avatar, nb, extra); const apercu = el('div', { classe: 'apercu-avatar apercu-vitrine', id: 'apercu-vitrine' });
  const textes = {}; for (const p of PERSONNAGES) textes[p] = await lireTexte(`./plaisir/avatar/${p}.svg`);
  await lireCoiffures(textes, extra, lireTexte);
  for (const c of couches(avatar, extra)) apercu.appendChild(imgCouche(c, textes, avatar.perso));
  const zoneAvatar = el('section', { classe: 'zone-vitrine zone-avatar', id: 'zone-avatar' }, el('h2', { texte: TEXTES_PLAISIR.mon_avatar }), apercu, gros(TEXTES_PLAISIR.changer, () => { globalThis.location.hash = '#avatar'; }, { id: 'vitrine-avatar', sec: true }));
  // Zone 2 : trois missions au plus, dans l'ordre ; jamais une case vide.
  let zoneMissions = null;
  if (cm && cm.visibles.length) {
    const lignes = []; for (const m of cm.visibles) lignes.push(el('li', { classe: 'mission-carte', 'data-mission': m.code }, await vignetteMission(m, lireTexte), el('div', { classe: 'mission-corps' }, el('p', { classe: 'mission-texte', texte: typo(m.texte) }), el('div', { classe: 'mission-ligne' }, el('span', { classe: 'mission-avancement', texte: m.avancement }), el('progress', { classe: 'mission-barre', max: String(m.cible), value: String(m.n), 'aria-label': m.avancement })))));
    zoneMissions = el('section', { classe: 'zone-vitrine zone-missions', id: 'zone-missions' }, el('h2', { texte: TEXTES_PLAISIR.mes_missions }), el('ul', { classe: 'liste-missions', id: 'liste-missions' }, ...lignes));
  }
  // Zone 3 : onglets Trésors / Badges / Trophées (Trésors d'abord).
  const trophees = cm ? trophéesGagnés(cm.catalogue, etat) : []; const panneau = el('div', { classe: 'onglet-panneau', id: 'onglet-panneau', role: 'tabpanel' });
  const contenuOnglet = {
    tresors: () => [(!cartes.length && !cartesBadges.length && !trophees.length) ? el('p', { classe: 'grand', id: 'vitrine-vide', texte: typo(TEXTES_PLAISIR.vitrine_vide) }) : null, cartes.length ? el('div', { classe: 'grille-tresors', id: 'grille-tresors' }, ...cartes) : null],
    badges: () => [cartesBadges.length ? el('h3', { id: 'titre-badges', texte: TEXTES_PLAISIR.mes_badges }) : null, cartesBadges.length ? el('div', { classe: 'grille-badges', id: 'grille-badges' }, ...cartesBadges) : null],
    trophees: () => [el('p', { classe: 'aide texte-onglet-trophees', id: 'texte-onglet-trophees', texte: typo(cm ? cm.catalogue.texte_onglet_trophees : '') }),
      trophees.length ? el('div', { classe: 'grille-trophees', id: 'grille-trophees' }, ...trophees.map((t) => el('div', { classe: 'carte-trophee', 'data-trophee': t.code }, el('img', { src: `./plaisir/trophees/${t.fichier}`, alt: '', width: '120', height: '120', classe: 'image-trophee' }), el('span', { classe: 'nom-carte-badge', texte: typo(t.nom) })))) : null],
  };
  const onglets = [['tresors', TEXTES_PLAISIR.onglet_tresors], ['badges', TEXTES_PLAISIR.onglet_badges], ['trophees', TEXTES_PLAISIR.onglet_trophees]]; const boutons = new Map();
  const choisir = (k) => { for (const [id, b] of boutons) { b.setAttribute('aria-selected', String(id === k)); b.classList.toggle('onglet-actif', id === k); } vider(panneau); for (const n of contenuOnglet[k]()) if (n) panneau.append(n); };
  for (const [k, texte] of onglets) { const b = el('button', { type: 'button', classe: 'onglet', id: `onglet-${k}`, role: 'tab', 'aria-selected': 'false', texte }); b.addEventListener('click', () => choisir(k)); boutons.set(k, b); }
  const zoneOnglets = el('section', { classe: 'zone-vitrine zone-onglets', id: 'zone-onglets' }, el('div', { classe: 'onglets', role: 'tablist' }, ...boutons.values()), panneau);
  choisir('tresors');
  ecran(el('div', { classe: 'entete-vitrine' }, el('h1', { id: 'titre-vitrine', texte: TEXTES_PLAISIR.ma_vitrine }), gros(TEXTES_PLAISIR.fermer, () => ctx.retour(), { id: 'vitrine-fermer', sec: true })),
    el('div', { classe: 'vitrine-grille' }, zoneAvatar, el('div', { classe: 'vitrine-droite' }, zoneMissions, zoneOnglets)));
  const enveloppe = racine_(ctx).querySelector('.ecran-plaisir'); if (enveloppe) enveloppe.classList.add('ecran-vitrine');       // plus large que les autres écrans de l'enfant (maquettes : deux colonnes en paysage)
}
const racine_ = (ctx) => ctx.racine;


// ---- « Mon avatar » : aperçu, personnage, couleurs, objets obtenus (jamais de case vide, jamais de compteur) ----
export async function afficherAvatar(ctx) {
  const { ecran, gros, etat } = await preparer(ctx);
  if (!estActif(etat)) return ctx.retour();
  const nb = etat.seances.length; let extra = []; try { extra = objetsDeMissions(await chargerMissions(ctx.lireJson || lireJsonParFetch), etat); } catch (_) { extra = []; }
  const obtenus = tousObjets(nb, extra); let avatar = avatarValide(etat.avatar, nb, extra); const nouveaux = new Set(objetsNouveaux(nb, etat.objets_vus));
  const textes = {}; for (const p of PERSONNAGES) textes[p] = await (ctx.lireTexte || lireTexteParFetch)(`./plaisir/avatar/${p}.svg`);
  await lireCoiffures(textes, extra, ctx.lireTexte || lireTexteParFetch);
  const vignettes = {}; for (const o of obtenus) vignettes[o.id] = urlDonnees(cadrerVignette(await (ctx.lireTexte || lireTexteParFetch)(`./plaisir/avatar/objets/${o.id}.svg`), o.id, extra));       // serie-2d : vignettes cadrées sur l'objet
  const apercu = el('div', { classe: 'apercu-avatar', id: 'apercu-avatar' });
  const dessiner = () => { while (apercu.firstChild) apercu.removeChild(apercu.firstChild);
    for (const c of couches(avatar, extra)) apercu.appendChild(imgCouche(c, textes, avatar.perso)); };
  const enregistrer = async () => { await noterAvatar(ctx.depot, avatar).catch(() => null); };
  const boutonsPerso = PERSONNAGES.map((p) => { const b = el('button', { type: 'button', classe: 'choix-avatar', id: `perso-${p}`, 'aria-pressed': String(avatar.perso === p) }, el('span', { texte: p === 'loutre' ? TEXTES_PLAISIR.la_loutre : TEXTES_PLAISIR.l_enfant })); return b; });
  const boutonsPal = PALETTES.map((c, i) => { const b = el('button', { type: 'button', classe: 'palette-avatar', id: `pal-${i}`, 'aria-label': `Palette ${i + 1}`, 'aria-pressed': String(avatar.palette === i) }, el('span', { classe: `pastille pastille-${i}` })); return b; });
  const boutonsObj = obtenus.map((o) => { const b = el('button', { type: 'button', classe: 'objet-avatar' + (nouveaux.has(o.id) ? ' badge-nouveau' : ''), id: `obj-${o.id}`, 'data-objet': o.id, 'aria-label': o.nom, 'aria-pressed': String(avatar.portes.includes(o.id)) }, el('img', { src: vignettes[o.id], alt: '', width: '72', height: '72' })); return b; });
  // serie-2h (décision PM 397) : les objets gagnés, rangés par rubrique ; une rubrique sans objet gagné n'apparaît pas.
  const rubriques = RUBRIQUES.map(([cat, nom]) => { const bs = boutonsObj.filter((b, i) => obtenus[i].cat === cat); return bs.length ? el('div', { classe: 'rubrique-avatar', 'data-rubrique': cat }, el('h3', { classe: 'titre-rubrique', texte: nom }), el('div', { classe: 'rangee-avatar objets' }, ...bs)) : null; }).filter(Boolean);
  const maj = () => { boutonsPerso.forEach((b, i) => b.setAttribute('aria-pressed', String(avatar.perso === PERSONNAGES[i]))); boutonsPal.forEach((b, i) => b.setAttribute('aria-pressed', String(avatar.palette === i))); boutonsObj.forEach((b, i) => b.setAttribute('aria-pressed', String(avatar.portes.includes(obtenus[i].id)))); dessiner(); };
  boutonsPerso.forEach((b, i) => b.addEventListener('click', async () => { avatar = { ...avatar, perso: PERSONNAGES[i] }; maj(); await enregistrer(); }));
  boutonsPal.forEach((b, i) => b.addEventListener('click', async () => { avatar = { ...avatar, palette: i }; maj(); await enregistrer(); }));
  boutonsObj.forEach((b, i) => b.addEventListener('click', async () => { avatar = basculer(avatar, obtenus[i].id, nb, extra); maj(); await enregistrer(); }));
  dessiner();
  ecran(el('div', { classe: 'entete-vitrine' }, el('h1', { id: 'titre-avatar', texte: TEXTES_PLAISIR.mon_avatar }), gros(TEXTES_PLAISIR.fermer, () => { globalThis.location.hash = '#vitrine'; }, { id: 'avatar-fermer', sec: true })),
    el('div', { classe: 'avatar-mise-en-page' }, apercu, el('div', { classe: 'avatar-choix' },
      el('h2', { texte: TEXTES_PLAISIR.mon_personnage }), el('div', { classe: 'rangee-avatar' }, ...boutonsPerso),
      el('h2', { texte: TEXTES_PLAISIR.mes_couleurs }), el('div', { classe: 'rangee-avatar palettes' }, ...boutonsPal),
      el('h2', { texte: TEXTES_PLAISIR.mes_objets }), ...rubriques)));
  if (nouveaux.size) await noterAvatar(ctx.depot, avatar, obtenus.length).catch(() => null);   // les objets vus ne réapparaissent plus doucement
}
