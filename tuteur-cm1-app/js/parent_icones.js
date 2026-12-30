// parent_icones.js : serie-2g, étape 6. Petites icônes SVG de l'accueil de l'espace parents (dessinées ici, aucune dépendance). Une icône n'est JAMAIS seule : elle accompagne toujours un mot.
const NS = 'http://www.w3.org/2000/svg';
const DESSINS = Object.freeze({
  lancer: ['M8 5v14l11-7z'],                                                       // triangle « lecture »
  resultats: ['M5 20V10h3.5v10z', 'M10.5 20V4h3.5v16z', 'M16 20v-7h3.5v7z'],      // trois barres
  exercices: ['M4 6h2v2H4z', 'M9 6.5h11v1.5H9z', 'M4 11h2v2H4z', 'M9 11.5h11V13H9z', 'M4 16h2v2H4z', 'M9 16.5h11V18H9z'],   // liste à puces
  sauvegarder: ['M5 4h11l3 3v13H5z', 'M8 4v5h7V4', 'M8 20v-6h8v6'],               // disquette
  reglages: ['M4 7h10', 'M18 7h2', 'M4 17h2', 'M10 17h10', 'M14 4v6', 'M6 14v6'],
});
export function icone(nom) {
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '36'); svg.setAttribute('height', '36'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false'); svg.setAttribute('class', 'icone-parent');
  const plein = nom === 'lancer' || nom === 'resultats' || nom === 'exercices';
  for (const d of DESSINS[nom] || []) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); if (plein) p.setAttribute('fill', 'currentColor'); else { p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linejoin', 'round'); p.setAttribute('stroke-linecap', 'round'); } svg.append(p); }
  return svg;
}
