// serie_lecons.mjs : serie-2h, mini-leçons (décisions PM 374 à 377, 391 à 395, 403). Logique pure, sans écran.
//  - au plus UNE mini-leçon par séance LONGUE, placée juste avant le premier exercice de sa leçon (la notion « Vu en classe » doit être ouverte) ;
//  - une leçon jamais montrée passe d'abord (ordre du fichier) ; une leçon déjà montrée revient si 3 des 5 dernières réponses de sa notion sont fausses, et pas avant 7 jours ;
//  - les 2 questions de la leçon ne comptent dans aucun bilan, aucun progrès, aucune « erreur refaite » : elles sont rangées dans `emplacements` avec le type `mini_lecon`.
import { indexerNotions } from './serie_notions.mjs';

export const CLE_LECONS = 'serie_lecons';
export const SEUIL_FAUSSES = 3;
export const SUR_DERNIERES = 5;
export const DELAI_JOURS = 7;
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
const jours = (d) => Math.floor(Date.parse(`${d}T12:00:00Z`) / 86400000);

// Mémoire des leçons montrées : { version: 1, vues: { 'LE-X': { premiere, derniere, fois } } }. Une ancienne sauvegarde sans cette clé s'importe normalement.
export function normaliserLecons(saisie) {
  const vues = {};
  const src = saisie && typeof saisie === 'object' && saisie.vues && typeof saisie.vues === 'object' ? saisie.vues : {};
  for (const [id, v] of Object.entries(src)) {
    if (!/^LE-[A-Z0-9-]{1,40}$/.test(id) || !v || typeof v !== 'object') continue;
    if (!DATE_ISO.test(v.derniere || '')) continue;
    vues[id] = { premiere: DATE_ISO.test(v.premiere || '') ? v.premiere : v.derniere, derniere: v.derniere, fois: Number.isInteger(v.fois) && v.fois > 0 ? v.fois : 1 };
  }
  return { version: 1, vues };
}
export const noterLecon = (etat, id, date) => {
  const v = etat.vues[id];
  return { version: 1, vues: { ...etat.vues, [id]: v ? { ...v, derniere: date, fois: v.fois + 1 } : { premiere: date, derniere: date, fois: 1 } } };
};

// Les réponses (justes / fausses) aux exercices d'une notion, de la plus ancienne à la plus récente. Séances d'essai exclues ; un exercice passé n'est ni juste ni faux.
export function reponsesDeLaNotion({ seances, notion, index }) {
  const out = [];
  for (const s of [...seances].sort((a, b) => a.debut_ms - b.debut_ms)) {
    if (!s || s.mode === 'essai' || !Array.isArray(s.emplacements)) continue;
    for (const r of s.emplacements) {
      if (r.type !== 'exercice' || r.passe === true || typeof r.juste !== 'boolean') continue;
      const codes = index.parExercice.get(r.id); if (codes && codes.includes(notion)) out.push(r.juste);
    }
  }
  return out;
}
export const souventRatee = (reponses) => { const d = reponses.slice(-SUR_DERNIERES); return d.length >= SEUIL_FAUSSES && d.filter((j) => j === false).length >= SEUIL_FAUSSES; };

// Choix de la leçon d'une séance. `etapes` : étapes du plan ; `exOf(id)` : l'exercice (pour écarter les questions d'un bloc, texte de lecture ou mots du jour) ; `fermees` : codes de notions fermées.
// Renvoie { lecon, position } (position = index de l'étape avant laquelle on l'insère) ou null.
export function choisirLecon({ lecons = [], notions = [], ensembles, etapes, exOf, fermees = new Set(), vues = {}, seances = [], aujourdhui }) {
  if (!lecons.length || !notions.length) return null;
  const index = indexerNotions(notions, ensembles);
  const premiereEtape = (notion) => etapes.findIndex((e) => {
    if (e.type !== 'exercice' || e.bloc_mots) return false; const ex = exOf(e.id); if (!ex || ex.texte_id !== undefined) return false;
    const codes = index.parExercice.get(e.id); return !!codes && codes.includes(notion);
  });
  const candidates = lecons.map((l) => ({ lecon: l, position: fermees.has(l.notion) ? -1 : premiereEtape(l.notion) })).filter((c) => c.position >= 0);
  const jamais = candidates.find((c) => !vues[c.lecon.id]); if (jamais) return jamais;
  return candidates.find((c) => {
    const v = vues[c.lecon.id]; if (!v || !DATE_ISO.test(aujourdhui) || jours(aujourdhui) - jours(v.derniere) < DELAI_JOURS) return false;
    return souventRatee(reponsesDeLaNotion({ seances, notion: c.lecon.notion, index }));
  }) || null;
}

// Insère l'étape de la leçon avant `position` et renumérote les emplacements (1, 2, 3 …).
export function insererLecon(etapes, lecon, position) {
  const sortie = etapes.slice(); sortie.splice(position, 0, { type: 'mini_lecon', lecon_id: lecon.id });
  return sortie.map((e, i) => ({ ...e, emplacement: i + 1 }));
}

// La leçon liée à un exercice (bouton « Revoir la leçon ») : la notion doit être ouverte dans « Vu en classe ». Aucune leçon : null.
export function leconDeExercice({ lecons = [], notions = [], ensembles, exerciceId, fermees = new Set() }) {
  if (!lecons.length || !notions.length) return null;
  const codes = indexerNotions(notions, ensembles).parExercice.get(exerciceId); if (!codes) return null;
  return lecons.find((l) => codes.includes(l.notion) && !fermees.has(l.notion)) || null;
}

// Nombre de mini-leçons terminées (les deux questions répondues), chaque leçon une seule fois : compteur de mission `mini_lecons_finies`.
export function compterLeconsFinies(seances) {
  const ids = new Set();
  for (const s of seances) { if (!s || s.mode === 'essai' || !Array.isArray(s.emplacements)) continue; for (const r of s.emplacements) if (r.type === 'mini_lecon' && r.finie === true && typeof r.lecon_id === 'string') ids.add(r.lecon_id); }
  return ids.size;
}
