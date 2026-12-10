// dates.mjs : dates locales « AAAA-MM-JJ » (fuseau Europe/Paris). Fonctions pures.
// Un « jour » est un jour calendaire : le changement d'heure ne décale jamais rien.
const RE = /^\d{4}-\d{2}-\d{2}$/;
export function estDate(d) {
  if (typeof d !== 'string' || !RE.test(d)) return false;
  const [y, m, j] = d.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, j));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === j;
}
function exiger(d) { if (!estDate(d)) throw new Error(`date invalide : ${JSON.stringify(d)}`); }
export function jourEpoque(d) { exiger(d); const [y, m, j] = d.split('-').map(Number); return Date.UTC(y, m - 1, j) / 86400000; }
export function ajouter(d, n) { return new Date((jourEpoque(d) + n) * 86400000).toISOString().slice(0, 10); }
export function ecart(d1, d2) { return jourEpoque(d2) - jourEpoque(d1); }
export function plusTard(...ds) { return ds.reduce((a, b) => (jourEpoque(b) > jourEpoque(a) ? b : a)); }
// 0 = lundi ... 6 = dimanche
export function jourSemaine(d) { return (((jourEpoque(d) + 3) % 7) + 7) % 7; }
// Date locale d'un instant (millisecondes depuis 1970) dans un fuseau.
export function dateLocale(instantMs, fuseau = 'Europe/Paris') {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(instantMs));
  const g = (t) => p.find((x) => x.type === t).value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}
