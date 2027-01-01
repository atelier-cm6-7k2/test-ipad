// bilan_niveau_ecran.js : écran PARENT « Bilan de niveau » (serie-2g, décisions PM 276 à 286). JAMAIS atteint depuis l'écran de l'enfant, jamais dans le fichier partagé.
// Tout est calculé d'après les séances déjà enregistrées : rien de nouveau dans la sauvegarde. Texte écrit par textContent. Aucune note, aucune moyenne, pas de rouge ; toujours le mot ET le nombre.
import { el } from './composants.js';
import { chargerSerie } from './chargeur_serie.js';
import { lireParFetch } from './chargeur_lots.js';
import { CLE_INDEX, cleSeance } from './serie_depot.js';
import { normaliserNotes, CLE_NOTES } from './compte_rendu.mjs';
import { construireBilan, MOTS_BILAN, PHRASES_AIDE, PHRASE_LIMITE, NIVEAUX_BILAN, texteLecon } from './bilan_niveau.mjs';
import { typo } from './messages.js';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
export const TEXTES_BILAN = Object.freeze({
  bouton: 'Bilan de niveau', titre: 'Bilan de niveau', fermer: 'Fermer', limite: PHRASE_LIMITE,
  intro: 'Les 20 dernières réponses de chaque case, au niveau de l’exercice joué. Cet écran est réservé au parent : l’enfant ne le voit jamais.',
  niveau: (n) => `Niveau ${n}`, sur: (j, t) => `${j} sur ${t}`, reponses: (n) => (n === 0 ? 'Aucune réponse' : `${n} réponse${n > 1 ? 's' : ''}`), aide: (n) => `dont avec aide : ${n}`,
  conseil_titre: 'Conseil', conseil: (niveau, texte) => `Niveau ${niveau} : ${texte}`, aucun_conseil: 'Pas encore de conseil : il faut au moins 20 réponses au même niveau.',
  mots_titre: 'Que veulent dire ces mots ?', exclus: 'Ne comptent pas : les vrai ou faux, les exercices refaits, les réponses notées « Énoncé pas clair », le top chrono, les missions et le parcours d’essai. Un exercice juste avec le troisième indice compte dans le total, pas dans les justes.',
  aucune: 'Aucune réponse à compter pour le moment.' });

export async function afficherBilanNiveau({ racine, depot, horloge, retour, lire = lireParFetch, aujourdhui = null }) {
  vider(racine);
  const fermer = () => { const b = el('button', { type: 'button', classe: 'btn petit sec', id: 'bilan-fermer' }); b.textContent = TEXTES_BILAN.fermer; b.addEventListener('click', () => { retour(); }); return b; };
  let contenu; try { contenu = await chargerSerie({ lire }); } catch (_) { racine.append(el('section', { classe: 'carte', id: 'bilan-erreur' }, el('p', { classe: 'grand etat-ko', texte: 'Le contenu des séries n’a pas pu être lu.' }), fermer())); return; }
  const exercices = new Map(); const textes = new Map(); for (const ens of Object.values(contenu.ensembles)) { for (const x of ens.exercices) exercices.set(x.id, x); for (const t of ens.textes || []) textes.set(t.id, t); }
  const index = (await depot.lireMeta(CLE_INDEX)) || []; const seances = []; for (const e of index) { const s = await depot.lireMeta(cleSeance(e.id)); if (s) seances.push(s); }
  const notes = normaliserNotes(await depot.lireMeta(CLE_NOTES));
  const d = new Date(horloge.maintenant()); const auj = aujourdhui || `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const b = construireBilan(seances, { exercices, textes, etiquettes: contenu.etiquettes }, { notions: contenu.notions || [], ensembles: contenu.ensembles }, auj, notes);
  const sec = el('section', { classe: 'carte', id: 'bilan' }, el('h2', { id: 'bilan-titre', texte: TEXTES_BILAN.titre }), el('p', { classe: 'aide', id: 'bilan-limite', texte: TEXTES_BILAN.limite }), el('p', { classe: 'aide', texte: TEXTES_BILAN.intro }));
  if (!b.reponses) sec.append(el('p', { classe: 'grand', id: 'bilan-aucune', texte: TEXTES_BILAN.aucune }));
  // serie-2h (décision PM 409) : une carte par matière au lieu du grand tableau ; le conseil d'abord, les trois niveaux au toucher (flèche). Calculs inchangés.
  const conseils = el('div', { id: 'bilan-conseils' });
  for (const m of b.matieres) {
    const carte = el('section', { classe: 'carte bn-carte', 'data-matiere': m.matiere, id: `bilan-carte-${m.matiere}` });
    const bloc = el('div', { classe: 'bn-matiere', 'data-matiere': m.matiere }, el('h3', { texte: m.nom }));
    if (m.conseil) bloc.append(el('p', { classe: 'bn-conseil', texte: typo(TEXTES_BILAN.conseil(m.conseil.niveau, m.conseil.texte)) }));
    else bloc.append(el('p', { classe: 'aide bn-pas-conseil', texte: TEXTES_BILAN.aucun_conseil }));
    if (m.lecon) bloc.append(el('p', { classe: 'bn-lecon', texte: typo(texteLecon(m.lecon.libelle)) }));
    const bt = el('button', { type: 'button', classe: 'progres-ligne notions-tete', id: `bn-ouvrir-${m.matiere}`, 'aria-expanded': 'false' });
    const fleche = el('span', { classe: 'fleche', 'aria-hidden': 'true', texte: '▸' }); bt.append(el('span', { classe: 'pl-nom', texte: 'Les trois niveaux' }), fleche);
    const niv = el('div', { classe: 'bn-niveaux cache', id: `bn-niveaux-${m.matiere}` });
    for (const c of m.cases) {
      const td = el('div', { classe: `bn-case bn-${c.mot}`, 'data-niveau': String(c.niveau), 'data-mot': c.mot });
      const esp = () => document.createTextNode(' ');       // l'espace sert à la lecture vocale et à la copie
      if (c.mot === 'peu') td.append(el('strong', { classe: 'bn-mot', texte: MOTS_BILAN.peu }), esp(), el('span', { classe: 'bn-nb', texte: TEXTES_BILAN.reponses(c.total) }));
      else { td.append(el('span', { classe: 'bn-nb', texte: TEXTES_BILAN.sur(c.justes, c.total) }), esp(), el('strong', { classe: 'bn-mot', texte: MOTS_BILAN[c.mot] })); if (c.aide > 0) td.append(esp(), el('span', { classe: 'bn-aide', texte: TEXTES_BILAN.aide(c.aide) })); }
      niv.append(el('div', { classe: 'bn-ligne-niveau' }, el('h4', { texte: TEXTES_BILAN.niveau(c.niveau) }), td));
    }
    bt.addEventListener('click', () => { const ouvert = niv.classList.toggle('cache') === false; bt.setAttribute('aria-expanded', ouvert ? 'true' : 'false'); fleche.textContent = ouvert ? '▾' : '▸'; });
    carte.append(bloc, bt, niv); conseils.append(carte);
  }
  sec.append(el('h3', { texte: TEXTES_BILAN.conseil_titre }), conseils, el('p', { classe: 'aide', id: 'bilan-exclus', texte: TEXTES_BILAN.exclus }));
  const det = el('details', { id: 'bilan-mots' }, el('summary', { texte: TEXTES_BILAN.mots_titre }), el('ul', {}, ...['bien', 'consolider', 'reprendre', 'peu'].map((k) => el('li', { 'data-mot': k }, el('strong', { texte: `${MOTS_BILAN[k]} : ` }), document.createTextNode(typo(PHRASES_AIDE[k]))))));
  sec.append(det, fermer()); racine.append(sec);
}
