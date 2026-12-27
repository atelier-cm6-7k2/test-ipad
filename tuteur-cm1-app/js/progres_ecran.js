// progres_ecran.js : écran PARENT « Progrès par thème » (serie-2c). Tableau simple avec les nombres ; aucune note globale ; aucune couleur seule ; texte par textContent.
import { el } from './composants.js';
import { chargerSerie } from './chargeur_serie.js';
import { lireParFetch } from './chargeur_lots.js';
import { CLE_INDEX, cleSeance } from './serie_depot.js';
import { formaterTemps } from './serie_records.js';
import { NOMS_CATEGORIES } from './serie_textes.js';
import { construireProgres, SEUIL_REPONSES } from './progres.mjs';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
const NOMS_DOMAINES = { maths: 'Mathématiques', francais: 'Français', logique: 'Logique', anglais: 'Anglais', culture: 'Culture' };
export const TEXTES_PROGRES = Object.freeze({ titre: 'Progrès par thème', intro: 'Les 8 dernières semaines : réponses justes sur le total, thème par thème. Cet écran est réservé au parent. Ce ne sont pas des notes : juste un repère pour choisir quoi retravailler.', pas_assez: 'pas encore assez de réponses', peu: 'peu de réponses', aucun: 'Aucune séance de la série dans les 8 dernières semaines.', refaits_titre: 'Exercices refaits (comptés à part)', chrono_titre: 'Top chrono', fermer: 'Fermer' });

export async function afficherProgres({ racine, depot, horloge, retour, lire = lireParFetch, aujourdhui = null }) {
  vider(racine);
  const fermer = () => { const b = el('button', { type: 'button', classe: 'btn petit sec', id: 'progres-fermer' }); b.textContent = TEXTES_PROGRES.fermer; b.addEventListener('click', () => { retour(); }); return b; };
  let contenu; try { contenu = await chargerSerie({ lire }); } catch (_) { racine.append(el('section', { classe: 'carte', id: 'progres-erreur' }, el('p', { classe: 'grand etat-ko', texte: 'Le contenu des séries n’a pas pu être lu.' }), fermer())); return; }
  const exercices = new Map(); const textes = new Map(); for (const ens of Object.values(contenu.ensembles)) { for (const x of ens.exercices) exercices.set(x.id, x); for (const t of ens.textes || []) textes.set(t.id, t); }
  const index = (await depot.lireMeta(CLE_INDEX)) || []; const seances = []; for (const e of index) { const s = await depot.lireMeta(cleSeance(e.id)); if (s) seances.push(s); }
  const d = new Date(horloge.maintenant()); const auj = aujourdhui || `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const p = construireProgres(seances, { exercices, textes, etiquettes: contenu.etiquettes }, auj);
  const sec = el('section', { classe: 'carte', id: 'progres' }, el('h2', { id: 'progres-titre', texte: TEXTES_PROGRES.titre }), el('p', { classe: 'aide', texte: TEXTES_PROGRES.intro }));
  if (!p.themes.length && !p.chrono.length) sec.append(el('p', { classe: 'grand', id: 'progres-aucun', texte: TEXTES_PROGRES.aucun }));
  const jjmm = (dd) => `${dd.slice(8, 10)}/${dd.slice(5, 7)}`;
  let domaine = null; let table = null;
  const ouvrirTable = (nom) => { sec.append(el('h3', { texte: NOMS_DOMAINES[nom] || 'Autre' })); table = el('table', { classe: 'progres-table' }); const tr = el('tr', {}, el('th', { texte: 'Thème' })); for (const w of p.semaines) tr.append(el('th', { texte: `sem. ${jjmm(w)}` })); table.append(el('thead', {}, tr)); table.append(el('tbody')); sec.append(el('div', { classe: 'progres-defile' }, table)); };
  for (const t of p.themes) {
    if (t.domaine !== domaine || !table) { domaine = t.domaine; ouvrirTable(t.domaine); }
    const tr = el('tr', { 'data-theme': t.etiquette }, el('th', { scope: 'row', texte: t.libelle }));
    if (!t.assez && t.total > 0) tr.append(el('td', { colspan: String(p.semaines.length), classe: 'aide', texte: `${TEXTES_PROGRES.pas_assez} (${t.justes}/${t.total})` }));
    else for (const c of t.cases) tr.append(el('td', { texte: c.total === 0 ? '–' : c.assez ? `${c.justes}/${c.total}` : `${TEXTES_PROGRES.peu} (${c.justes}/${c.total})`, classe: c.total && !c.assez ? 'aide' : '' }));
    table.lastChild.append(tr);
  }
  const refaits = p.themes.filter((t) => t.refaits.total > 0);
  if (refaits.length) { sec.append(el('h3', { texte: TEXTES_PROGRES.refaits_titre })); const ul = el('ul', { id: 'progres-refaits' }); for (const t of refaits) ul.append(el('li', { texte: `${t.libelle} : ${t.refaits.justes} juste${t.refaits.justes > 1 ? 's' : ''} sur ${t.refaits.total}` })); sec.append(ul); }
  if (p.chrono.length) { sec.append(el('h3', { texte: TEXTES_PROGRES.chrono_titre })); const ul = el('ul', { id: 'progres-chrono' }); for (const c of p.chrono) ul.append(el('li', { texte: `${NOMS_CATEGORIES[c.categorie] || c.categorie}, niveau ${c.niveau} : ${c.passages} passage${c.passages > 1 ? 's' : ''}, meilleur ${formaterTemps(c.meilleur_ms)}, médian ${formaterTemps(c.median_ms)}` })); sec.append(ul); }
  sec.append(fermer()); racine.append(sec);
}
