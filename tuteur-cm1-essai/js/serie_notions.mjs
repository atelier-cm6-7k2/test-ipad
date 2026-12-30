// serie_notions.mjs : « Vu en classe » (serie-2e, décisions PM 227 à 234). Fonctions PURES : ni DOM, ni horloge, ni base.
//  - Chaque notion (fichier notions.json) est « vu », « pas_vu » ou « date » (fermée jusqu'à la veille, ouverte le jour dit, jour civil local).
//  - Un exercice est permis si TOUTES ses notions sont ouvertes ; sans notion, il est toujours permis. Le type top_chrono n'est jamais filtré.
//  - Une notion d'un exercice = une notion qui le liste dans `exercices`, ou dont un couple { etiquette, sous_domaine } de `couvre` est le sien.
//  - Le filtre s'applique UNE SEULE fois, à la constitution de la réserve (voir constituerReserve) ; rien n'est modifié dans les exercices.
export const CLE_NOTIONS = 'serie_notions';
export const ETATS_NOTION = Object.freeze(['vu', 'pas_vu', 'date']);
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
export const dateValide = (d) => typeof d === 'string' && DATE_ISO.test(d) && !Number.isNaN(Date.parse(d + 'T12:00:00Z')) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d;

// Saisie du parent (meta) -> { code: { etat, date?, acquitte } } pour TOUTES les notions du contenu. Toute valeur invalide retombe sur le défaut du fichier ; les codes inconnus sont ignorés.
export function normaliserNotions(saisie, notions) {
  const brut = saisie && typeof saisie === 'object' && !Array.isArray(saisie) && saisie.notions && typeof saisie.notions === 'object' && !Array.isArray(saisie.notions) ? saisie.notions : {};
  const sortie = {};
  for (const n of notions) {
    const b = brut[n.code]; const defaut = { etat: n.defaut === 'pas_vu' ? 'pas_vu' : 'vu', acquitte: true };
    if (!b || typeof b !== 'object' || !ETATS_NOTION.includes(b.etat)) { sortie[n.code] = defaut; continue; }
    if (b.etat === 'date') sortie[n.code] = dateValide(b.date) ? { etat: 'date', date: b.date, acquitte: b.acquitte === true } : defaut; else sortie[n.code] = { etat: b.etat, acquitte: true };
  }
  return sortie;
}
export const versSaisie = (etats) => ({ version: 1, notions: etats });

// Une notion est ouverte aujourd'hui (date locale AAAA-MM-JJ) ?
export const ouverte = (e, aujourdhui) => e.etat === 'vu' || (e.etat === 'date' && aujourdhui >= e.date);

// Modification d'une notion par le parent : renvoie les nouveaux états. Toucher une ligne l'acquitte (le message « Ouvert depuis… » disparaît) ; changer la date le réarme.
export function changerNotion(etats, code, choix, date = null) {
  if (!etats[code]) return etats;
  if (choix === 'date') { if (!dateValide(date)) return etats; return { ...etats, [code]: { etat: 'date', date, acquitte: false } }; }
  if (choix !== 'vu' && choix !== 'pas_vu') return etats;
  return { ...etats, [code]: { etat: choix, acquitte: true } };
}
export const acquitter = (etats, code) => (etats[code] && !etats[code].acquitte ? { ...etats, [code]: { ...etats[code], acquitte: true } } : etats);

// Messages « Ouvert depuis le 12/01 : Aire. » : notions à date arrivée, pas encore touchées par le parent.
export const ouvertesDepuis = (etats, notions, aujourdhui) => notions.filter((n) => { const e = etats[n.code]; return e && e.etat === 'date' && aujourdhui >= e.date && !e.acquitte; }).map((n) => ({ code: n.code, libelle: n.libelle, depuis: etats[n.code].date }));

const memo = new WeakMap();
// Index : exercice (id) -> codes des notions ; notion -> ids des exercices (hors top_chrono).
export function indexerNotions(notions, ensembles) {
  const cle = ensembles; const deja = memo.get(cle); if (deja && deja.notions === notions) return deja.index;
  const exercices = []; for (const id of Object.keys(ensembles).sort()) for (const ex of ensembles[id].exercices) if (ex.type !== 'top_chrono') exercices.push(ex);
  const parExercice = new Map(); const parNotion = new Map(notions.map((n) => [n.code, []]));
  for (const ex of exercices) {
    const codes = [];
    for (const n of notions) {
      const lie = (n.exercices || []).includes(ex.id) || (n.couvre || []).some((c) => c.etiquette === ex.etiquette && c.sous_domaine === ex.sous_domaine);
      if (lie) { codes.push(n.code); parNotion.get(n.code).push(ex.id); }
    }
    if (codes.length) parExercice.set(ex.id, codes);
  }
  const index = { parExercice, parNotion, ids: exercices.map((e) => e.id), exercices }; memo.set(cle, { notions, index }); return index;
}
// Filtre pour un jour donné : { permis(ex), fermees (Set de codes), ferme(ex) }. Sans notions (contenu ancien) : tout est permis.
export function creerFiltre({ notions, ensembles, etats, aujourdhui }) {
  if (!notions || !notions.length) return { permis: () => true, fermees: new Set(), actif: false };
  const idx = indexerNotions(notions, ensembles); const fermees = new Set(notions.filter((n) => !ouverte(etats[n.code] || { etat: 'vu' }, aujourdhui)).map((n) => n.code));
  const permis = (ex) => { if (!ex || ex.type === 'top_chrono' || !fermees.size) return true; const codes = idx.parExercice.get(ex.id); return !codes || codes.every((c) => !fermees.has(c)); };
  return { permis, fermees, actif: true };
}
// Nombres pour l'écran du parent : exercices de la notion ; exercices encore proposés (tous types sauf top_chrono) ; exercices que FERMER cette notion fermerait en plus.
export function comptesNotions({ notions, ensembles, etats, aujourdhui }) {
  const idx = indexerNotions(notions, ensembles); const f = creerFiltre({ notions, ensembles, etats, aujourdhui });
  const proposes = idx.exercices.filter((ex) => f.permis(ex)).length;
  const parNotion = {};
  for (const n of notions) {
    const fermeeDeja = f.fermees.has(n.code); const etatsSi = { ...etats, [n.code]: { etat: 'pas_vu', acquitte: true } }; const fSi = creerFiltre({ notions, ensembles, etats: etatsSi, aujourdhui });
    parNotion[n.code] = { exercices: idx.parNotion.get(n.code).length, fermerait: fermeeDeja ? 0 : idx.exercices.filter((ex) => f.permis(ex) && !fSi.permis(ex)).length };
  }
  return { proposes, total: idx.exercices.length, parNotion };
}
