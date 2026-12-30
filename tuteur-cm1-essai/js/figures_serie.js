// figures_serie.js : figures des exercices de la série. Géométrie PURE (testée sans navigateur) ; le dessin ne fait que la traduire en SVG (attributs seulement, aucun style en ligne : CSP stricte).
// Vocabulaire fermé (décision de format) : forme, remplissage, taille, rotation, nombre, couleur. La couleur ne porte JAMAIS seule la différence (remplissage et forme existent toujours).
import { NS } from './figures.js';

const TAILLE = { p: 0.5, m: 0.75, g: 1 };
// Contour d'une forme dans un carré de 100 x 100 centré en (50, 50), avant mise à l'échelle et rotation.
export function pointsForme(forme) {
  switch (forme) {
    case 'triangle': return [[50, 8], [92, 88], [8, 88]];
    case 'losange': return [[50, 4], [92, 50], [50, 96], [8, 50]];
    case 'etoile': { const pts = []; for (let i = 0; i < 10; i++) { const r = i % 2 === 0 ? 46 : 19; const a = -Math.PI / 2 + (i * Math.PI) / 5; pts.push([+(50 + r * Math.cos(a)).toFixed(2), +(50 + r * Math.sin(a)).toFixed(2)]); } return pts; }
    default: return null;      // cercle et carré : dessinés par un élément de base
  }
}
// Disposition d'un motif : `nombre` formes côte à côte dans une case de 100 de haut. Renvoie { largeur, formes: [{ cx, echelle, rotation }] }.
export function dispositionMotif(m) {
  const n = m.nombre || 1; const e = TAILLE[m.taille] / (n === 1 ? 1 : n === 2 ? 1.5 : 2); const largeur = 100 * Math.max(1, n * 0.62 + 0.38);
  const formes = []; for (let i = 0; i < n; i++) formes.push({ cx: largeur / 2 + (i - (n - 1) / 2) * 100 * e * 1.05, echelle: e, rotation: m.rotation || 0 });
  return { largeur, formes };
}
export function descriptionMotif(m) {
  const F = { cercle: ['cercle', 'm'], carre: ['carré', 'm'], triangle: ['triangle', 'm'], losange: ['losange', 'm'], etoile: ['étoile', 'f'] };
  const R = { plein: ['plein', 'pleine'], vide: ['vide', 'vide'], raye: ['rayé', 'rayée'] }; const T = { p: ['petit', 'petite'], m: ['moyen', 'moyenne'], g: ['grand', 'grande'] };
  const n = m.nombre || 1; const [nom, genre] = F[m.forme]; const g = genre === 'm' ? 0 : 1; const pl = n > 1 ? 's' : '';
  const rempl = R[m.remplissage][g]; const taille = T[m.taille][g];
  return `${n} ${nom}${pl} ${rempl}${pl}, ${taille}${pl}${m.rotation ? `, tourné${g ? 'e' : ''}${pl} de ${m.rotation} degrés` : ''}`;
}

const el = (nom, attrs = {}) => { const e = document.createElementNS(NS, nom); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
let compteurMotif = 0;
// Dessine un motif dans un élément <svg> de 100 de haut (hauteur fixe) ; renvoie le <svg>.
export function dessinerMotif(m, { description = true } = {}) {
  const d = dispositionMotif(m); const svg = el('svg', { viewBox: `0 0 ${d.largeur} 100`, class: 'motif', role: description ? 'img' : 'presentation', 'aria-label': description ? descriptionMotif(m) : '' });
  const idHachure = `hm${++compteurMotif}`;
  if (m.remplissage === 'raye') { const defs = el('defs'); const p = el('pattern', { id: idHachure, width: 12, height: 12, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }); p.append(el('rect', { width: 12, height: 12, class: 'motif-fond' }), el('line', { x1: 0, y1: 0, x2: 0, y2: 12, class: 'motif-hachure', 'stroke-width': 5 })); defs.append(p); svg.append(defs); }
  const remplir = m.remplissage === 'plein' ? 'motif-plein' : m.remplissage === 'vide' ? 'motif-vide' : 'motif-raye';
  const couleur = m.couleur ? ` mc-${m.couleur}` : '';
  for (const f of d.formes) {
    const g = el('g', { transform: `translate(${f.cx} 50) rotate(${f.rotation}) scale(${f.echelle}) translate(-50 -50)`, class: `${remplir}${couleur}` });
    const pts = pointsForme(m.forme);
    const attrs = m.remplissage === 'raye' ? { fill: `url(#${idHachure})` } : {};
    if (m.forme === 'cercle') g.append(el('circle', { cx: 50, cy: 50, r: 44, class: 'motif-forme', ...attrs }));
    else if (m.forme === 'carre') g.append(el('rect', { x: 8, y: 8, width: 84, height: 84, class: 'motif-forme', ...attrs }));
    else g.append(el('polygon', { points: pts.map((p) => p.join(',')).join(' '), class: 'motif-forme', ...attrs }));
    svg.append(g);
  }
  return svg;
}
// Suite de motifs : une rangée de cases ; la case manquante affiche « ? ».
export function dessinerSuiteMotifs(fig) {
  const rangee = document.createElement('div'); rangee.className = 'suite-motifs'; rangee.setAttribute('role', 'img'); rangee.setAttribute('aria-label', fig.alt);
  for (const m of fig.cases) { const c = document.createElement('div'); c.className = 'case-motif' + (m === null ? ' manquante' : ''); c.setAttribute('aria-hidden', 'true'); if (m === null) c.textContent = '?'; else c.append(dessinerMotif(m, { description: false })); rangee.append(c); }
  return rangee;
}
// Suite de nombres : « 3, 6, ?, 12 ».
export function dessinerSuiteNombres(fig) {
  const p = document.createElement('p'); p.className = 'suite-nombres'; p.setAttribute('role', 'img'); p.setAttribute('aria-label', fig.alt);
  p.textContent = fig.termes.map((t) => (t === null ? '?' : String(t))).join('  ·  '); return p;
}
export const dessinerFigureSerie = (fig) => (fig.type === 'suite_motifs' ? dessinerSuiteMotifs(fig) : dessinerSuiteNombres(fig));
