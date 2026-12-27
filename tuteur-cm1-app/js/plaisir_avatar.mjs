// plaisir_avatar.mjs : l'avatar (serie-2b, décision 181). Fonctions pures. L'enfant choisit son personnage, ses couleurs et ses objets dans « Ma vitrine ».
// 4 objets au départ ; ensuite UN de plus toutes les DEUX séances terminées (pendant que le réglage est allumé), dans l'ordre du concepteur. Aucun hasard, aucune annonce à l'avance.
export const PERSONNAGES = ['loutre', 'enfant'];
// Couples (pelage, ventre) : les 8 palettes du concepteur. La palette 0 est celle des fichiers d'origine.
export const PALETTES = [['#B98A55', '#F0DDB5'], ['#E8C98A', '#F7EBCB'], ['#A9B8C4', '#E4EBF0'], ['#9CC48A', '#E3F0D8'], ['#D9866F', '#F6DAD0'], ['#8CC1DA', '#DCEEF6'], ['#E0B04A', '#F7E3A8'], ['#B6A3D4', '#E6DFF2']];
// Ordre de déblocage : les 4 premiers sont ceux du départ.
export const OBJETS = [
  { id: 'fond-ciel', cat: 'fond', nom: 'Fond ciel et mer' }, { id: 'tete-bonnet', cat: 'tete', nom: 'Bonnet à pompon' }, { id: 'haut-gilet', cat: 'haut', nom: 'Gilet de navigation' }, { id: 'acc-sacoche', cat: 'acc', nom: 'Sacoche de cartographe' },
  { id: 'bas-short', cat: 'bas', nom: 'Short de toile' }, { id: 'fond-couchant', cat: 'fond', nom: 'Fond soleil couchant' }, { id: 'tete-capitaine', cat: 'tete', nom: 'Chapeau de capitaine' }, { id: 'acc-longue-vue', cat: 'acc', nom: 'Longue-vue' },
];
export const NB_DEPART = 4;
export const CATEGORIES_PILE = ['fond', 'bas', 'haut', 'acc', 'tete'];   // du fond vers l'avant ; le personnage se pose entre « fond » et « bas »
export const objetsObtenus = (nbSeances) => OBJETS.slice(0, Math.min(OBJETS.length, NB_DEPART + Math.floor(Math.max(0, nbSeances || 0) / 2)));
export const avatarParDefaut = () => ({ perso: 'loutre', palette: 0, portes: OBJETS.slice(0, NB_DEPART).map((o) => o.id) });
// Lecture tolérante : une valeur abîmée redonne le défaut ; on ne porte jamais un objet non obtenu.
export function avatarValide(a, nbSeances) {
  const d = avatarParDefaut(); if (!a || typeof a !== 'object') return d;
  const ok = new Set(objetsObtenus(nbSeances).map((o) => o.id));
  return { perso: PERSONNAGES.includes(a.perso) ? a.perso : d.perso, palette: Number.isInteger(a.palette) && a.palette >= 0 && a.palette < PALETTES.length ? a.palette : 0, portes: Array.isArray(a.portes) ? a.portes.filter((id) => ok.has(id)) : d.portes };
}
// Porter ou retirer un objet : une seule pièce par catégorie (« tête » : bonnet OU capitaine ; un seul fond ; un seul accessoire).
export function basculer(avatar, idObjet, nbSeances) {
  const o = objetsObtenus(nbSeances).find((x) => x.id === idObjet); if (!o) return avatar;
  const deja = avatar.portes.includes(idObjet); const sans = avatar.portes.filter((id) => (OBJETS.find((x) => x.id === id) || {}).cat !== o.cat);
  return { ...avatar, portes: deja ? sans : [...sans, idObjet] };
}
// Les couches à empiler, dans l'ordre (pas de HTML : des images).
export function couches(avatar) {
  const par = (cat) => avatar.portes.map((id) => OBJETS.find((o) => o.id === id)).filter((o) => o && o.cat === cat).map((o) => `./plaisir/avatar/objets/${o.id}.svg`);
  return [...par('fond'), { base: avatar.perso, palette: avatar.palette }, ...par('bas'), ...par('haut'), ...par('acc'), ...par('tete')];
}
// Change les couleurs du personnage dans le texte du SVG (pelage et ventre), sans analyser de HTML.
export function recolorer(texteSvg, palette) {
  const [pelage, ventre] = PALETTES[palette] || PALETTES[0];
  return texteSvg.replace(/class="pelage" fill="#[0-9A-Fa-f]{6}"/g, `class="pelage" fill="${pelage}"`).replace(/class="ventre" fill="#[0-9A-Fa-f]{6}"/g, `class="ventre" fill="${ventre}"`);
}
// serie-2d (décision 206) : cadrage des vignettes. Chaque objet est dessiné dans la grille 400 × 400 du personnage et paraît minuscule ; la vignette montre seulement le carré qui entoure l'objet
// (mesuré une fois avec le navigateur : boîte du dessin + 8 de marge, rendue carrée). Les fonds restent entiers.
export const CADRES_VIGNETTES = Object.freeze({ 'acc-longue-vue': [252, 181, 112], 'acc-sacoche': [144, 196, 140], 'bas-short': [134, 251, 132], 'fond-ciel': [0, 0, 400], 'fond-couchant': [0, 0, 400], 'haut-gilet': [122, 176, 156], 'tete-bonnet': [120, 15, 160], 'tete-capitaine': [106, 4, 188] });
export function cadrerVignette(texteSvg, idObjet) {
  const c = CADRES_VIGNETTES[idObjet]; if (!c) return texteSvg;
  return texteSvg.replace(/viewBox="[^"]*"/, `viewBox="${c[0]} ${c[1]} ${c[2]} ${c[2]}"`);
}
export const urlDonnees = (texteSvg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(texteSvg);
// Objets pas encore vus (pour l'apparition douce, une fois).
export const objetsNouveaux = (nbSeances, vus = NB_DEPART) => objetsObtenus(nbSeances).slice(Math.max(NB_DEPART, vus || 0)).map((o) => o.id);
