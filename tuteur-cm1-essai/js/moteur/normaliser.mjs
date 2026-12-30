// Normalisation des réponses : référence unique, utilisée par le validateur, les détecteurs et (plus tard) l'appli.
export function normaliser(valeur, tol) {
  let s = String(valeur);
  const t = tol || { casse: true, espaces: true, accents: true, decimal: true };
  if (t.accents) { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } else { s = s.normalize('NFC'); }
  if (t.casse) { s = s.toLowerCase(); }
  if (t.espaces) { s = s.replace(/\s+/g, ' ').trim().replace(/\s*\/\s*/g, '/'); }
  if (t.decimal) { s = s.replace(/,/g, '.'); }
  return s;
}
