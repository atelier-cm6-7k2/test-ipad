// progres_ecran.js : écran PARENT « Progrès par thème » (serie-2c). Tableau simple avec les nombres ; aucune note globale ; aucune couleur seule ; texte par textContent.
import { el } from './composants.js';
import { chargerSerie } from './chargeur_serie.js';
import { lireParFetch } from './chargeur_lots.js';
import { CLE_INDEX, cleSeance } from './serie_depot.js';
import { formaterTemps } from './serie_records.js';
import { NOMS_CATEGORIES } from './serie_textes.js';
import { construireProgresPeriode, bornesPeriode, motProgres, phrasePeriode, PERIODE_DEFAUT } from './progres.mjs';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
const NOMS_DOMAINES = { maths: 'Mathématiques', francais: 'Français', logique: 'Logique', anglais: 'Anglais', culture: 'Culture' };
export const TEXTES_PROGRES = Object.freeze({ titre: 'Progrès par thème', intro: 'Réponses justes sur le total, thème par thème. Ce ne sont pas des notes : juste un repère pour choisir quoi retravailler. Cet écran est réservé au parent.',
  periodes: { semaine: 'Cette semaine', '4semaines': '4 semaines', debut: 'Depuis le début', dates: 'Choisir les dates' },
  du: 'Du', au: 'Au', afficher: 'Afficher', dates_invalides: 'Choisissez deux dates : la première ne doit pas être après la seconde.',
  sur: (j, t) => `${j} sur ${t}`, detail: 'Détail', refaits: (j, t) => `Exercices refaits (comptés à part) : ${j} sur ${t}`, seances: (n) => (n === 1 ? '1 séance' : `${n} séances`),
  aucun: 'Aucune réponse sur cette période.', refaits_titre: 'Exercices refaits (comptés à part)', chrono_titre: 'Top chrono', fermer: 'Fermer' });
const NB = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;

export async function afficherProgres({ racine, depot, horloge, retour, lire = lireParFetch, aujourdhui = null, periode = PERIODE_DEFAUT, dates = {} }) {
  vider(racine);
  const fermer = () => { const b = el('button', { type: 'button', classe: 'btn sec', id: 'progres-fermer' }); b.textContent = TEXTES_PROGRES.fermer; b.addEventListener('click', () => { retour(); }); return b; };
  let contenu; try { contenu = await chargerSerie({ lire }); } catch (_) { racine.append(el('section', { classe: 'carte', id: 'progres-erreur' }, el('p', { classe: 'grand etat-ko', texte: 'Le contenu des séries n’a pas pu être lu.' }), fermer())); return; }
  const exercices = new Map(); const textes = new Map(); for (const ens of Object.values(contenu.ensembles)) { for (const x of ens.exercices) exercices.set(x.id, x); for (const t of ens.textes || []) textes.set(t.id, t); }
  const index = (await depot.lireMeta(CLE_INDEX)) || []; const seances = []; for (const e of index) { const s = await depot.lireMeta(cleSeance(e.id)); if (s) seances.push(s); }
  const d = new Date(horloge.maintenant()); const auj = aujourdhui || `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ouvrir = (choix, plage = {}) => afficherProgres({ racine, depot, horloge, retour, lire, aujourdhui, periode: choix, dates: plage });
  const haut = el('section', { classe: 'carte', id: 'progres' }, el('h2', { id: 'progres-titre', texte: TEXTES_PROGRES.titre }), el('p', { classe: 'aide', texte: TEXTES_PROGRES.intro }));
  const barre = el('div', { classe: 'ligne progres-periodes', role: 'group', 'aria-label': 'Période' });
  for (const [k, nom] of Object.entries(TEXTES_PROGRES.periodes)) { const b = el('button', { type: 'button', classe: `btn${k === periode ? '' : ' sec'}`, id: `periode-${k}`, 'aria-pressed': k === periode ? 'true' : 'false' }); b.textContent = nom; b.addEventListener('click', () => ouvrir(k, k === 'dates' ? dates : {})); barre.append(b); }
  haut.append(barre);
  if (periode === 'dates') {
    const du = el('input', { type: 'date', classe: 'champ', id: 'progres-du', 'aria-label': 'Du' }); const au = el('input', { type: 'date', classe: 'champ', id: 'progres-au', 'aria-label': 'Au' }); du.value = dates.du || ''; au.value = dates.au || '';
    const ok = el('button', { type: 'button', classe: 'btn', id: 'progres-dates-ok' }); ok.textContent = TEXTES_PROGRES.afficher; ok.addEventListener('click', () => ouvrir('dates', { du: du.value, au: au.value }));
    haut.append(el('div', { classe: 'progres-dates' }, el('label', {}, TEXTES_PROGRES.du + ' ', du), el('label', {}, TEXTES_PROGRES.au + ' ', au), ok));
  }
  racine.append(haut);
  const b = bornesPeriode(periode, auj, dates);
  if (!b) { haut.append(el('p', { classe: 'grand', id: 'progres-dates-invalides', texte: TEXTES_PROGRES.dates_invalides })); racine.append(fermer()); return; }
  const p = construireProgresPeriode(seances, { exercices, textes, etiquettes: contenu.etiquettes }, b);
  haut.append(el('p', { classe: 'grand', id: 'progres-periode-texte', texte: phrasePeriode(b, auj) + (p.seances ? ` · ${TEXTES_PROGRES.seances(p.seances)}` : '') }));
  if (!p.themes.length && !p.chrono.length) haut.append(el('p', { classe: 'grand', id: 'progres-aucun', texte: TEXTES_PROGRES.aucun }));
  // Une carte par matière ; le thème montre l'essentiel (nom, « j sur t », un mot) ; le détail s'ouvre au toucher (flèche).
  const parDomaine = new Map(); for (const t of p.themes) { if (!parDomaine.has(t.domaine)) parDomaine.set(t.domaine, []); parDomaine.get(t.domaine).push(t); }
  for (const [dom, liste] of parDomaine) {
    const carte = el('section', { classe: 'carte progres-matiere', id: `progres-${dom}`, 'data-domaine': dom }, el('h3', { texte: NOMS_DOMAINES[dom] || 'Autre' }));
    for (const t of liste) {
      const ligne = el('div', { classe: 'progres-theme', 'data-theme': t.etiquette });
      const bt = el('button', { type: 'button', classe: 'progres-ligne', 'aria-expanded': 'false' });
      const fleche = el('span', { classe: 'fleche', 'aria-hidden': 'true', texte: '▸' });
      bt.append(el('span', { classe: 'pl-nom', texte: t.libelle }), el('span', { classe: 'pl-nb', texte: t.total ? TEXTES_PROGRES.sur(t.justes, t.total) : '–' }), el('span', { classe: `pl-mot mot-${t.total ? (t.assez ? 'ok' : 'peu') : 'peu'}`, texte: t.total ? motProgres(t) : 'Peu de réponses' }), fleche);
      const det = el('div', { classe: 'progres-detail cache' });
      det.append(el('p', { texte: t.total ? `${TEXTES_PROGRES.sur(t.justes, t.total)} ${t.total > 1 ? 'réponses' : 'réponse'} sur la période.` : 'Aucune réponse hors exercices refaits.' }));
      if (t.refaits.total) det.append(el('p', { classe: 'aide', texte: TEXTES_PROGRES.refaits(t.refaits.justes, t.refaits.total) }));
      if (t.total && !t.assez) det.append(el('p', { classe: 'aide', texte: 'Moins de 4 réponses : pas encore assez pour se faire une idée.' }));
      bt.addEventListener('click', () => { const ouvert = det.classList.toggle('cache') === false; bt.setAttribute('aria-expanded', ouvert ? 'true' : 'false'); fleche.textContent = ouvert ? '▾' : '▸'; });
      ligne.append(bt, det); carte.append(ligne);
    }
    racine.append(carte);
  }
  if (p.chrono.length) { const c = el('section', { classe: 'carte', id: 'progres-chrono-carte' }, el('h3', { texte: TEXTES_PROGRES.chrono_titre })); const ul = el('ul', { id: 'progres-chrono' }); for (const x of p.chrono) ul.append(el('li', { texte: `${NOMS_CATEGORIES[x.categorie] || x.categorie}, niveau ${x.niveau} : ${NB(x.passages, 'passage', 'passages')}, meilleur temps ${formaterTemps(x.meilleur_ms)}, temps médian ${formaterTemps(x.median_ms)}` })); c.append(ul); racine.append(c); }
  racine.append(fermer());
}
