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

// ---------- serie-2h, étape 5 (décision PM 405) : « Progrès par thème » sur une PÉRIODE choisie ----------
// Mêmes règles que ci-dessus (exercices refaits à part, moins de 4 réponses : pas de proportion, essais exclus), mais une seule case par thème sur la période.
// Périodes : 'semaine' (du lundi de la semaine en cours à aujourd'hui), '4semaines' (défaut : 4 lundis, semaine en cours comprise), 'debut' (depuis la première séance), 'dates' (deux dates choisies, bornes comprises).
export const PERIODES = Object.freeze(['semaine', '4semaines', 'debut', 'dates']);
export const PERIODE_DEFAUT = '4semaines';
export function bornesPeriode(choix, aujourdhui, { du = null, au = null } = {}) {
  if (choix === 'semaine') return { debut: dateDeJour(lundiDe(aujourdhui)), fin: aujourdhui };
  if (choix === 'debut') return { debut: null, fin: aujourdhui };
  if (choix === 'dates') { if (!du || !au || du > au) return null; return { debut: du, fin: au }; }
  return { debut: dateDeJour(lundiDe(aujourdhui) - 21), fin: aujourdhui };
}
export function construireProgresPeriode(seances, ctx, { debut, fin }) {
  const themes = new Map(); const chronos = new Map(); let seancesCompteesN = 0;
  for (const s of seances) {
    if (!s.date || s.mode === 'essai') continue; if ((debut && s.date < debut) || (fin && s.date > fin)) continue;
    let vu = false;
    for (const l of construireCompteRendu(s, ctx).lignes) {
      if (l.genre === 'chrono') { if (l.saute) continue; const cle = `${l.categorie}|${l.niveau}`; const x = chronos.get(cle) || { categorie: l.categorie, niveau: l.niveau, temps: [] }; if (l.temps_ms !== undefined && l.temps_ms !== null) x.temps.push(l.temps_ms); chronos.set(cle, x); continue; }
      if (l.genre !== 'exercice' || !l.etiquette) continue;
      vu = true;
      const t = themes.get(l.etiquette) || { etiquette: l.etiquette, libelle: l.libelle, domaine: l.domaine, justes: 0, total: 0, refaits: { justes: 0, total: 0 } };
      const c = l.refait ? t.refaits : t; c.total++; if (l.statut === 'juste') c.justes++; themes.set(l.etiquette, t);
    }
    if (vu) seancesCompteesN++;
  }
  const liste = [...themes.values()].map((t) => ({ ...t, assez: t.total >= SEUIL_REPONSES })).filter((t) => t.total + t.refaits.total > 0)
    .sort((a, b) => ((a.domaine || '') < (b.domaine || '') ? -1 : (a.domaine || '') > (b.domaine || '') ? 1 : a.libelle < b.libelle ? -1 : 1));
  const chrono = [...chronos.values()].filter((x) => x.temps.length).map((x) => ({ categorie: x.categorie, niveau: x.niveau, passages: x.temps.length, meilleur_ms: Math.min(...x.temps), median_ms: med(x.temps) }));
  return { debut, fin, seances: seancesCompteesN, themes: liste, chrono };
}
// Mot (jamais une note, jamais rouge) posé à côté du nombre : seulement si le thème a assez de réponses.
export function motProgres(t) { if (!t.assez) return 'Peu de réponses'; const r = t.justes / t.total; return r >= 0.8 ? 'Bien acquis' : r >= 0.5 ? 'En cours' : 'À revoir'; }
export const MOIS = Object.freeze(['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']);
// « 28 décembre 2026 » ; l'année n'est écrite que si elle diffère de `annee` (jamais « 28/12 » seul).
export function dateLongue(d, annee = null) { if (!d) return ''; const [a, m, j] = d.split('-').map(Number); return `${j === 1 ? '1er' : j} ${MOIS[m - 1]}${String(a) === String(annee) ? '' : ' ' + a}`; }
export function phrasePeriode(b, aujourdhui) { const an = aujourdhui.slice(0, 4); if (!b) return ''; return b.debut ? `Du ${dateLongue(b.debut, an)} au ${dateLongue(b.fin, an)}` : `Depuis le début, jusqu’au ${dateLongue(b.fin, an)}`; }
