// serie_records.js : records personnels du top chrono (décision PM 27). Fonctions PURES. Stockés dans meta, clé « serie_records », rangés par couple (catégorie, niveau).
//  - un record ne compte que si les 12 opérations ont été répondues (justes ou fausses), sans condition de précision ;
//  - le nombre d'erreurs est gardé pour le parent seulement, jamais montré à l'enfant ;
//  - un temps égal n'est pas un nouveau record. « Jamais d'échec » : une série non comptée ne change rien au record.
export const CLE_RECORDS = 'serie_records';
export const cleRecord = (categorie, niveau) => `${categorie}|${niveau}`;

// Renvoie { records (nouvel objet), issue: 'nouveau' | 'premier' | 'egal' | 'non_battu' | 'non_compte', precedent_ms }.
export function majRecord(records, { categorie, niveau, temps_ms, repondues, nombre, date, graine }) {
  const cle = cleRecord(categorie, niveau); const prec = (records && records[cle]) || null;
  const base = { ...(records || {}) };
  const compte = repondues === nombre && Number.isFinite(temps_ms) && temps_ms > 0;
  const entree = { ...(prec || {}), dernier: date };
  if (!compte) { base[cle] = entree; return { records: base, issue: 'non_compte', precedent_ms: prec ? prec.temps_ms : null }; }
  if (!prec || typeof prec.temps_ms !== 'number') { base[cle] = { ...entree, temps_ms, date, graine }; return { records: base, issue: 'premier', precedent_ms: null }; }
  if (temps_ms < prec.temps_ms) { base[cle] = { ...entree, temps_ms, date, graine }; return { records: base, issue: 'nouveau', precedent_ms: prec.temps_ms }; }
  base[cle] = entree; return { records: base, issue: temps_ms === prec.temps_ms ? 'egal' : 'non_battu', precedent_ms: prec.temps_ms };
}
// « 1 min 23 s » ou « 47 s » (arrondi à la seconde).
export function formaterTemps(ms) { const s = Math.round(ms / 1000); return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`; }
