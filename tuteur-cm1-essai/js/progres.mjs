// progres.mjs : « Progrès par thème » (serie-2c, décision PM 196). Fonctions PURES, parent seulement.
//  - Huit dernières semaines (lundi à dimanche, la semaine en cours comprise) ; par thème (étiquette) et par semaine : réponses justes / total, en nombres.
//  - Une case de moins de 4 réponses n'a pas de proportion (« peu de réponses ») ; un thème de moins de 4 réponses en tout : « pas encore assez de réponses ».
//  - Les exercices REFAITS (erreurs revenues) sont comptés à part, jamais dans les proportions principales.
//  - Aucune note globale, aucune comparaison avec d'autres enfants.
//  - Top chrono : par catégorie et niveau, nombre de passages, meilleur temps et temps médian sur ces huit semaines.
import { construireCompteRendu } from './compte_rendu.mjs';

export const SEMAINES = 8;
export const SEUIL_REPONSES = 4;
const jours = (d) => { const [a, m, j] = d.split('-').map(Number); return Math.floor(Date.UTC(a, m - 1, j) / 86400000); };
const lundiDe = (d) => { const n = jours(d); return n - ((n + 3) % 7); };      // 1970-01-01 = jeudi ; (n + 3) % 7 = 0 le lundi
export const dateDeJour = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const med = (a) => { const t = [...a].sort((x, y) => x - y); const k = t.length; return k ? (k % 2 ? t[(k - 1) / 2] : Math.round((t[k / 2 - 1] + t[k / 2]) / 2)) : null; };

export function construireProgres(seances, ctx, aujourdhui) {
  const lundi0 = lundiDe(aujourdhui); const debut = lundi0 - 7 * (SEMAINES - 1);
  const semaines = Array.from({ length: SEMAINES }, (_, i) => dateDeJour(debut + 7 * i));          // dates des lundis, de la plus ancienne à la courante
  const themes = new Map(); const chronos = new Map();
  for (const s of seances) {
    if (!s.date || s.mode === 'essai') continue; const k = Math.floor((lundiDe(s.date) - debut) / 7); if (k < 0 || k >= SEMAINES) continue;
    for (const l of construireCompteRendu(s, ctx).lignes) {
      if (l.genre === 'chrono') { if (l.saute) continue; const cle = `${l.categorie}|${l.niveau}`; const x = chronos.get(cle) || { categorie: l.categorie, niveau: l.niveau, temps: [] }; x.temps.push(l.temps_ms); chronos.set(cle, x); continue; }
      if (l.genre !== 'exercice' || !l.etiquette) continue;
      const t = themes.get(l.etiquette) || { etiquette: l.etiquette, libelle: l.libelle, domaine: l.domaine, cases: Array.from({ length: SEMAINES }, () => ({ justes: 0, total: 0 })), refaits: { justes: 0, total: 0 } };
      const c = l.refait ? t.refaits : t.cases[k]; c.total++; if (l.statut === 'juste') c.justes++; themes.set(l.etiquette, t);
    }
  }
  const liste = [...themes.values()].map((t) => { const total = t.cases.reduce((n, c) => n + c.total, 0); const justes = t.cases.reduce((n, c) => n + c.justes, 0); return { ...t, total, justes, assez: total >= SEUIL_REPONSES, cases: t.cases.map((c) => ({ ...c, assez: c.total >= SEUIL_REPONSES })) }; }).filter((t) => t.total + t.refaits.total > 0)
    .sort((a, b) => (a.domaine || '') < (b.domaine || '') ? -1 : (a.domaine || '') > (b.domaine || '') ? 1 : a.libelle < b.libelle ? -1 : 1);
  const chrono = [...chronos.values()].map((x) => ({ categorie: x.categorie, niveau: x.niveau, passages: x.temps.length, meilleur_ms: Math.min(...x.temps), median_ms: med(x.temps) })).sort((a, b) => (a.categorie < b.categorie ? -1 : a.categorie > b.categorie ? 1 : a.niveau - b.niveau));
  return { semaines, themes: liste, chrono };
}
