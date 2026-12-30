// culture.mjs : le « Moment découverte » (serie-2g, décisions PM 323 à 326, 337, 338, 343). Fonctions PURES, sans écran.
// La culture n'est jamais dans le tirage ordinaire : le chargeur la met à part (`contenu.culture`), elle n'entre dans aucun ensemble, aucune étiquette, aucun bilan.
// Les réponses sont gardées dans `meta` (clé `serie_culture`) : { version, moments, ordre, vues: { id: { date, juste, ordre } } }. Une question est « vue » quand l'enfant y a répondu.
export const CLE_CULTURE = 'serie_culture';
export const DOMAINE_CULTURE = 'culture';
export const MAX_MOTS_SAVAIS = 30;
export const DUREE_MIN_MOMENT = 3;          // minutes restantes au moins pour que le moment ait lieu (décision PM 323 : « 3 à 4 minutes », il n'a pas lieu si le temps est fini)
const motsDe = (t) => String(t).trim().split(/\s+/).filter(Boolean).length;

export const cultureVide = () => ({ version: 1, moments: 0, ordre: 0, vues: {} });
// Lecture tolérante : une valeur absente ou abîmée donne l'état vide ; les entrées illisibles sont écartées.
export function normaliserCulture(brut) {
  const c = cultureVide(); if (!brut || typeof brut !== 'object') return c;
  if (Number.isInteger(brut.moments) && brut.moments >= 0) c.moments = brut.moments;
  if (brut.vues && typeof brut.vues === 'object') for (const [id, v] of Object.entries(brut.vues)) {
    if (!v || typeof v !== 'object' || typeof v.juste !== 'boolean') continue;
    c.vues[id] = { date: typeof v.date === 'string' ? v.date : null, juste: v.juste, ordre: Number.isInteger(v.ordre) ? v.ordre : 0 };
  }
  c.ordre = Math.max(Number.isInteger(brut.ordre) ? brut.ordre : 0, ...Object.values(c.vues).map((v) => v.ordre));
  return c;
}
export function noterReponse(etat, id, juste, date) {
  const e = normaliserCulture(etat); const ordre = e.ordre + 1;
  return { ...e, ordre, vues: { ...e.vues, [id]: { date, juste: juste === true, ordre } } };
}
export const noterMomentJoue = (etat) => { const e = normaliserCulture(etat); return { ...e, moments: e.moments + 1 }; };

// Forme du contenu : rotation_culture.json et missions.json (refusés si abîmés, jamais corrigés en silence).
export function validerRotation(r, codesThemes) {
  const e = [];
  if (!r || typeof r !== 'object' || !Number.isInteger(r.questions_par_moment) || r.questions_par_moment < 1) e.push('questions_par_moment : entier attendu.');
  else if (!Array.isArray(r.rotation) || !r.rotation.length) e.push('rotation : liste non vide attendue.');
  else r.rotation.forEach((m, i) => {
    if (!Array.isArray(m) || !m.length) { e.push(`rotation ${i + 1} : liste de [thème, nombre] attendue.`); return; }
    let n = 0; const vus = new Set();
    for (const p of m) { if (!Array.isArray(p) || p.length !== 2 || !codesThemes.includes(p[0]) || !Number.isInteger(p[1]) || p[1] < 1 || vus.has(p[0])) { e.push(`rotation ${i + 1} : paire invalide ${JSON.stringify(p)}.`); continue; } vus.add(p[0]); n += p[1]; }
    if (n !== r.questions_par_moment) e.push(`rotation ${i + 1} : ${n} questions au lieu de ${r.questions_par_moment}.`);
  });
  return e;
}

// Les questions de culture : { id, etiquette (thème), niveau, ... }. `etat` = état normalisé. `rotation` = contenu de rotation_culture.json.
// Règles : thème de la rotation du moment (moments mod nombre de rotations) ; dans un thème, niveau 1 puis 2 puis 3, jamais deux fois la même question tant qu'il en reste de neuves ;
// un thème sans assez de questions neuves est complété par celui qui en a le plus ; quand tout est vu : d'abord les questions ratées, puis les plus anciennes.
export function composerMoment({ questions, rotation, etat }) {
  const e = normaliserCulture(etat); const total = rotation.questions_par_moment; const plan = rotation.rotation[e.moments % rotation.rotation.length];
  const parTheme = new Map(); for (const q of questions) { if (!parTheme.has(q.etiquette)) parTheme.set(q.etiquette, []); parTheme.get(q.etiquette).push(q); }
  const ordreNeuf = (a, b) => a.niveau - b.niveau || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const neuves = (t) => (parTheme.get(t) || []).filter((q) => !e.vues[q.id]).sort(ordreNeuf);
  const dejaVues = (t) => (parTheme.get(t) || []).filter((q) => e.vues[q.id]).sort((a, b) => (e.vues[a.id].juste === e.vues[b.id].juste ? 0 : e.vues[a.id].juste ? 1 : -1) || e.vues[a.id].ordre - e.vues[b.id].ordre || ordreNeuf(a, b));
  const choisies = []; const pris = new Set();
  const prendre = (liste, n) => { for (const q of liste) { if (n <= 0) break; if (pris.has(q.id)) continue; pris.add(q.id); choisies.push(q); n--; } return n; };
  let manque = 0;
  for (const [theme, n] of plan) manque += prendre(neuves(theme), n);
  // Complément : le thème (hors ceux déjà choisis) qui a le plus de questions neuves ; égalité : ordre alphabétique du code.
  while (manque > 0) {
    const reste = [...parTheme.keys()].map((t) => ({ t, n: neuves(t).filter((q) => !pris.has(q.id)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || (a.t < b.t ? -1 : 1));
    if (!reste.length) break; manque = prendre(neuves(reste[0].t), manque);
  }
  // Tout est vu : d'abord les ratées, puis les plus anciennes (toutes matières confondues), un thème de la rotation d'abord.
  if (manque > 0) {
    const toutes = [...parTheme.keys()].flatMap((t) => dejaVues(t)).filter((q) => !pris.has(q.id)).sort((a, b) => (e.vues[a.id].juste === e.vues[b.id].juste ? 0 : e.vues[a.id].juste ? 1 : -1) || e.vues[a.id].ordre - e.vues[b.id].ordre || ordreNeuf(a, b));
    manque = prendre(toutes, manque);
  }
  return choisies.slice(0, total);
}

// Le moment a-t-il lieu ? séance longue, réglage allumé, assez de temps (décisions PM 323, 326). `restant_min` = le plus petit des temps qui restent (durée prévue, plafond du jour).
export const momentPossible = ({ longue, actif, restant_min, questions }) => longue === true && actif === true && Number.isFinite(restant_min) && restant_min >= DUREE_MIN_MOMENT && Array.isArray(questions) && questions.length > 0;

// Thème de chaque question (pour les trophées) et nombre de réponses par thème.
export const reponsesParTheme = (etat, questions) => { const e = normaliserCulture(etat); const th = new Map(questions.map((q) => [q.id, q.etiquette])); const r = {}; for (const id of Object.keys(e.vues)) { const t = th.get(id); if (t) r[t] = (r[t] || 0) + 1; } return r; };
export { motsDe };
