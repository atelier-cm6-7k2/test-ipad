// figures.js : figures des exercices (SVG). La géométrie est calculée par des fonctions PURES (testées sans navigateur) ;
// le dessin ne fait que les traduire en éléments SVG (attributs seulement : aucun style en ligne, CSP stricte).
export const NS = 'http://www.w3.org/2000/svg';

// Bande : n parts égales, les p premières (à gauche) sont coloriées. Largeur 600, hauteur 80, bords compris.
export function geometrieBande(n, p) {
  if (!Number.isInteger(n) || n < 2 || n > 20) throw new RangeError('bande_parts : n doit être un entier de 2 à 20');
  if (!Number.isInteger(p) || p < 0 || p > n) throw new RangeError('bande_parts : p doit être un entier de 0 à n');
  const x0 = 10; const largeur = 580; const y = 10; const hauteur = 60;
  const parts = []; for (let i = 0; i < n; i++) parts.push({ x: x0 + (largeur * i) / n, largeur: largeur / n, coloriee: i < p });
  return { largeurTotale: 600, hauteurTotale: 80, x0, y, largeur, hauteur, parts, n, p };
}
// Demi-droite graduée de 0 à 1 : « espaces » espaces égaux, donc espaces + 1 traits. repere = nombre d'espaces entre 0 et le point.
export function geometrieDemiDroite(espaces, repere) {
  if (!Number.isInteger(espaces) || espaces < 2 || espaces > 20) throw new RangeError('demi_droite : espaces doit être un entier de 2 à 20');
  if (!Number.isInteger(repere) || repere < 0 || repere > espaces) throw new RangeError('demi_droite : repere doit être un entier de 0 à espaces');
  const x0 = 30; const largeur = 540; const yLigne = 60;
  const traits = []; for (let i = 0; i <= espaces; i++) traits.push({ x: x0 + (largeur * i) / espaces, etiquette: i === 0 ? '0' : i === espaces ? '1' : null, principal: i === 0 || i === espaces });
  return { largeurTotale: 600, hauteurTotale: 110, x0, largeur, yLigne, traits, espaces, repere, point: { x: x0 + (largeur * repere) / espaces, y: yLigne } };
}
export const descriptionFigure = (fig) => (fig.type === 'bande_parts'
  ? `Une bande coupée en ${fig.n} parts égales, dont ${fig.p} ${fig.p > 1 ? 'sont coloriées' : 'est coloriée'}.`
  : `Une demi-droite graduée de 0 à 1, coupée en ${fig.espaces} espaces égaux, soit ${fig.espaces + 1} traits. Un point est placé après ${fig.repere} ${fig.repere > 1 ? 'espaces' : 'espace'}.`);

const el = (nom, attrs = {}) => { const e = document.createElementNS(NS, nom); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };

export function dessinerFigure(fig) {
  const g = fig.type === 'bande_parts' ? geometrieBande(fig.n, fig.p) : geometrieDemiDroite(fig.espaces, fig.repere);
  const svg = el('svg', { viewBox: `0 0 ${g.largeurTotale} ${g.hauteurTotale}`, class: 'figure ' + (fig.type === 'bande_parts' ? 'fig-bande' : 'fig-droite'), role: 'img', 'aria-label': descriptionFigure(fig), focusable: 'false' });
  if (fig.type === 'bande_parts') {
    // Coloriée = couleur ET hachures (jamais la couleur seule) : un motif de hachures est défini dans la figure.
    const defs = el('defs'); const motif = el('pattern', { id: 'hachures', width: 10, height: 10, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    motif.append(el('rect', { width: 10, height: 10, class: 'fig-fond-colorie' }), el('line', { x1: 0, y1: 0, x2: 0, y2: 10, class: 'fig-hachure', 'stroke-width': 4 }));
    defs.append(motif); svg.append(defs);
    for (const part of g.parts) svg.append(el('rect', { x: part.x, y: g.y, width: part.largeur, height: g.hauteur, class: part.coloriee ? 'fig-part fig-colorie' : 'fig-part fig-vide', fill: part.coloriee ? 'url(#hachures)' : '#ffffff', 'data-coloriee': part.coloriee ? '1' : '0' }));
    svg.append(el('rect', { x: g.x0, y: g.y, width: g.largeur, height: g.hauteur, class: 'fig-contour', fill: 'none' }));
  } else {
    svg.append(el('line', { x1: g.x0, y1: g.yLigne, x2: g.x0 + g.largeur, y2: g.yLigne, class: 'fig-axe' }));
    for (const t of g.traits) {
      svg.append(el('line', { x1: t.x, y1: g.yLigne - (t.principal ? 16 : 10), x2: t.x, y2: g.yLigne + (t.principal ? 16 : 10), class: 'fig-trait' + (t.principal ? ' fig-trait-principal' : ''), 'data-trait': '1' }));
      if (t.etiquette !== null) { const tx = el('text', { x: t.x, y: g.yLigne + 42, class: 'fig-etiquette', 'text-anchor': 'middle' }); tx.textContent = t.etiquette; svg.append(tx); }
    }
    svg.append(el('circle', { cx: g.point.x, cy: g.point.y - 24, r: 9, class: 'fig-point' }), el('line', { x1: g.point.x, y1: g.point.y - 15, x2: g.point.x, y2: g.point.y - 4, class: 'fig-fleche' }));
  }
  return svg;
}
