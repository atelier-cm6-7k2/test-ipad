// mots.js : une fraction dite en mots (« sept douzièmes »), pour tester la saisie quand l'énoncé n'est pas un modèle à recopier.
const NUM = { 1: 'un', 2: 'deux', 3: 'trois', 4: 'quatre', 5: 'cinq', 6: 'six', 7: 'sept', 8: 'huit', 9: 'neuf', 10: 'dix', 11: 'onze', 12: 'douze', 13: 'treize', 14: 'quatorze', 15: 'quinze' };
const DEN = { 2: ['demi', 'demis'], 3: ['tiers', 'tiers'], 4: ['quart', 'quarts'], 5: ['cinquième', 'cinquièmes'], 6: ['sixième', 'sixièmes'], 7: ['septième', 'septièmes'], 8: ['huitième', 'huitièmes'],
  9: ['neuvième', 'neuvièmes'], 10: ['dixième', 'dixièmes'], 11: ['onzième', 'onzièmes'], 12: ['douzième', 'douzièmes'] };
export function motsFraction(n, d) {
  if (!NUM[n] || !DEN[d]) throw new Error(`fraction hors table : ${n}/${d}`);
  return `${NUM[n]} ${DEN[d][n === 1 ? 0 : 1]}`;
}
