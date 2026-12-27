// plaisir_ecrans.js : écrans de la couche « Avatar, badges et trésors » (serie-2b) : « Un trésor t'attend », lecture d'un trésor, « Ma vitrine ».
// Réglage éteint : ces écrans ne s'ouvrent pas (retour à l'accueil) et rien n'est lu ni écrit. Jamais pendant un exercice. Texte brut (textContent) ; images = fichiers SVG de l'application (aucun style, aucun script).
import { el, brancher } from './composants.js';
import { lireJsonParFetch, lireTexteParFetch } from './chargeur_lots.js';
import { lireReglages } from './reglages.js';
import { badgesVisibles, lireEtat, estActif, tresorEnAttente, tresorsVisibles, marquer, noterAvatar } from './plaisir.mjs';
import { cadrerVignette, PERSONNAGES, PALETTES, objetsObtenus, avatarValide, basculer, couches, recolorer, urlDonnees, objetsNouveaux } from './plaisir_avatar.mjs';
import { typo } from './messages.js';

export const TEXTES_PLAISIR = Object.freeze({
  tresor_attend: 'Un trésor t’attend', ouvrir: 'Ouvrir', ma_vitrine: 'Ma vitrine', vitrine_vide: 'Les trésors que tu trouves se rangent ici.', fermer: 'Fermer', mes_badges: 'Mes badges', mon_avatar: 'Mon avatar', mon_personnage: 'Mon personnage', la_loutre: 'La loutre', l_enfant: 'L’enfant', mes_couleurs: 'Mes couleurs', mes_objets: 'Mes objets',
});
const NS = 'http://www.w3.org/2000/svg';
const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
export async function chargerTresors(lire = lireJsonParFetch) { return lire('./contenu/plaisir/tresors.json'); }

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

// « Ma vitrine » : seulement ce qui est obtenu, aucune case vide, aucun compteur.
export async function afficherVitrine(ctx) {
  const { ecran, gros, etat } = await preparer(ctx);
  if (!estActif(etat)) return ctx.retour();
  const catalogue = await chargerTresors(ctx.lireJson); const visibles = tresorsVisibles(etat).map((t) => catalogue.find((c) => c.id === t.id)).filter(Boolean);
  const obtenus = badgesVisibles(etat); let noms = {}; if (obtenus.length) { const bj = await (ctx.lireJson || lireJsonParFetch)('./contenu/plaisir/badges.json'); noms = Object.fromEntries(bj.badges.map((b) => [b.id, b.nom])); }
  const cartesBadges = obtenus.map((b) => el('div', { classe: 'carte-badge', 'data-badge': b.id }, el('img', { src: `./plaisir/badges/${b.id}.svg`, alt: '', width: '96', height: '96', classe: 'image-badge' }), el('span', { classe: 'nom-carte-badge', texte: typo(noms[b.id] || '') })));
  const cartes = visibles.map((t) => { const b = el('button', { type: 'button', classe: 'carte-tresor', 'data-tresor': t.id, 'aria-label': `${t.titre}. ${t.categorie}` }, imageTresor(t.id), el('span', { classe: 'titre-carte-tresor', texte: typo(t.titre) }), el('span', { classe: 'etiquette', texte: t.categorie }));
    b.addEventListener('click', () => afficherLectureTresor(ctx, t, () => afficherVitrine(ctx))); return b; });
  ecran(el('div', { classe: 'entete-vitrine' }, el('h1', { id: 'titre-vitrine', texte: TEXTES_PLAISIR.ma_vitrine }), gros(TEXTES_PLAISIR.fermer, () => ctx.retour(), { id: 'vitrine-fermer', sec: true })),
    el('div', { classe: 'ligne-avatar' }, gros(TEXTES_PLAISIR.mon_avatar, () => { globalThis.location.hash = '#avatar'; }, { id: 'vitrine-avatar' })),
    (!cartes.length && !cartesBadges.length) ? el('p', { classe: 'grand', id: 'vitrine-vide', texte: typo(TEXTES_PLAISIR.vitrine_vide) }) : null,
    cartes.length ? el('div', { classe: 'grille-tresors', id: 'grille-tresors' }, ...cartes) : null,
    cartesBadges.length ? el('h2', { id: 'titre-badges', texte: TEXTES_PLAISIR.mes_badges }) : null,
    cartesBadges.length ? el('div', { classe: 'grille-badges', id: 'grille-badges' }, ...cartesBadges) : null);
}


// ---- « Mon avatar » : aperçu, personnage, couleurs, objets obtenus (jamais de case vide, jamais de compteur) ----
export async function afficherAvatar(ctx) {
  const { ecran, gros, etat } = await preparer(ctx);
  if (!estActif(etat)) return ctx.retour();
  const nb = etat.seances.length; const obtenus = objetsObtenus(nb); let avatar = avatarValide(etat.avatar, nb); const nouveaux = new Set(objetsNouveaux(nb, etat.objets_vus));
  const textes = {}; for (const p of PERSONNAGES) textes[p] = await (ctx.lireTexte || lireTexteParFetch)(`./plaisir/avatar/${p}.svg`);
  const vignettes = {}; for (const o of obtenus) vignettes[o.id] = urlDonnees(cadrerVignette(await (ctx.lireTexte || lireTexteParFetch)(`./plaisir/avatar/objets/${o.id}.svg`), o.id));       // serie-2d : vignettes cadrées sur l'objet
  const apercu = el('div', { classe: 'apercu-avatar', id: 'apercu-avatar' });
  const dessiner = () => { while (apercu.firstChild) apercu.removeChild(apercu.firstChild);
    for (const c of couches(avatar)) apercu.appendChild(el('img', typeof c === 'string' ? { src: c, alt: '', classe: 'couche-avatar' } : { src: urlDonnees(recolorer(textes[c.base], c.palette)), alt: '', classe: 'couche-avatar', 'data-base': c.base })); };
  const enregistrer = async () => { await noterAvatar(ctx.depot, avatar).catch(() => null); };
  const boutonsPerso = PERSONNAGES.map((p) => { const b = el('button', { type: 'button', classe: 'choix-avatar', id: `perso-${p}`, 'aria-pressed': String(avatar.perso === p) }, el('span', { texte: p === 'loutre' ? TEXTES_PLAISIR.la_loutre : TEXTES_PLAISIR.l_enfant })); return b; });
  const boutonsPal = PALETTES.map((c, i) => { const b = el('button', { type: 'button', classe: 'palette-avatar', id: `pal-${i}`, 'aria-label': `Palette ${i + 1}`, 'aria-pressed': String(avatar.palette === i) }, el('span', { classe: `pastille pastille-${i}` })); return b; });
  const boutonsObj = obtenus.map((o) => { const b = el('button', { type: 'button', classe: 'objet-avatar' + (nouveaux.has(o.id) ? ' badge-nouveau' : ''), id: `obj-${o.id}`, 'data-objet': o.id, 'aria-label': o.nom, 'aria-pressed': String(avatar.portes.includes(o.id)) }, el('img', { src: vignettes[o.id], alt: '', width: '72', height: '72' })); return b; });
  const maj = () => { boutonsPerso.forEach((b, i) => b.setAttribute('aria-pressed', String(avatar.perso === PERSONNAGES[i]))); boutonsPal.forEach((b, i) => b.setAttribute('aria-pressed', String(avatar.palette === i))); boutonsObj.forEach((b, i) => b.setAttribute('aria-pressed', String(avatar.portes.includes(obtenus[i].id)))); dessiner(); };
  boutonsPerso.forEach((b, i) => b.addEventListener('click', async () => { avatar = { ...avatar, perso: PERSONNAGES[i] }; maj(); await enregistrer(); }));
  boutonsPal.forEach((b, i) => b.addEventListener('click', async () => { avatar = { ...avatar, palette: i }; maj(); await enregistrer(); }));
  boutonsObj.forEach((b, i) => b.addEventListener('click', async () => { avatar = basculer(avatar, obtenus[i].id, nb); maj(); await enregistrer(); }));
  dessiner();
  ecran(el('div', { classe: 'entete-vitrine' }, el('h1', { id: 'titre-avatar', texte: TEXTES_PLAISIR.mon_avatar }), gros(TEXTES_PLAISIR.fermer, () => { globalThis.location.hash = '#vitrine'; }, { id: 'avatar-fermer', sec: true })),
    el('div', { classe: 'avatar-mise-en-page' }, apercu, el('div', { classe: 'avatar-choix' },
      el('h2', { texte: TEXTES_PLAISIR.mon_personnage }), el('div', { classe: 'rangee-avatar' }, ...boutonsPerso),
      el('h2', { texte: TEXTES_PLAISIR.mes_couleurs }), el('div', { classe: 'rangee-avatar palettes' }, ...boutonsPal),
      el('h2', { texte: TEXTES_PLAISIR.mes_objets }), el('div', { classe: 'rangee-avatar objets' }, ...boutonsObj))));
  if (nouveaux.size) await noterAvatar(ctx.depot, avatar, obtenus.length).catch(() => null);   // les objets vus ne réapparaissent plus doucement
}
