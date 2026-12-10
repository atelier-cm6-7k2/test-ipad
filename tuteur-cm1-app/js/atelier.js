// atelier.js : ATELIER D'EXERCICES (outil de test de l'étape 4b, pas la séance). Il joue des exercices réels un par un.
// Il n'écrit RIEN dans IndexedDB, sauf les réglages de présentation (touche barre, taille des touches, police) : le journal reste en mémoire.
// Décision Q90 : l'atelier est retiré de la version finale (4d) ; il n'est jamais accessible à l'enfant.
import { chargerLots, lireParFetch, ErreurLot } from './chargeur_lots.js';
import { creerExercice, creerExempleTravaille, el } from './composants.js';
import { DEFAUT, CHOIX_REGLAGES, lireReglages, ecrireReglages } from './reglages.js';
import { CONFIG_DEFAUT } from './moteur/config.mjs';
import { rngSysteme } from './moteur/rng.mjs';

const vider = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
const hms = (ms) => new Date(ms).toLocaleTimeString('fr-FR');
const LIBELLES = { touche_barre: ['Touche barre', { '↓': '↓ (passe au dénominateur)', '/': '/ (barre de fraction)' }], taille_touche: ['Taille des touches', { 56: '56 pt', 64: '64 pt', 72: '72 pt' }],
  declenchement: ['Déclenchement d’une touche', { relachement: 'au relâchement (usuel)', toucher: 'au toucher' }], police: ['Taille du texte', { normale: 'normale', grande: 'grande', tres_grande: 'très grande' }] };

export function ligneJournal(r, ex, ms) {
  const c = r.classement;
  return `${hms(ms)}  ${ex.id}  ${ex.gabarit}  ` + (r.passe ? 'PASSÉ' : r.juste ? 'juste' : 'faux') + `  sans_aide=${r.sans_aide ? 'oui' : 'non'}  aide_max=${r.niveau_aide_max}  tentatives=${r.tentatives}  durée=${r.duree_ms} ms`
    + (r.reponses && r.reponses.length ? '  réponses=[' + r.reponses.map(String).join(' | ') + ']' : '')
    + (r.classements.length ? '  classements=[' + r.classements.map((x) => x.resultat + (x.code ? ':' + x.code : '') + (x.rapide ? ':rapide' : '')).join(', ') + ']' : '') + (c && c.code && r.passe === false ? '' : '');
}

export async function afficherAtelier({ racine, depot, horloge, version, retour }) {
  vider(racine); racine.classList.add('large');
  const journal = []; let reglages = await lireReglages(depot); let dernier = null; let selection = { matiere: 'FRA', niveau: 'FRA-N1', gabarit: 'tous' };
  racine.append(el('p', { classe: 'aide', texte: 'Chargement des lots…' }));
  let lots;
  try { ({ lots } = await chargerLots({ lire: lireParFetch })); }
  catch (e) { vider(racine); racine.append(el('div', { classe: 'bandeau' }, el('strong', { texte: 'Les exercices ne peuvent pas être chargés. ' }), el('span', { id: 'erreur-lots', texte: (e instanceof ErreurLot ? `[${e.code}] ` : '') + (e && e.message ? e.message : String(e)) })), el('div', { classe: 'ligne' }, boutonRetour(retour))); return; }
  const niveaux = Object.keys(lots).sort();
  const exercices = (niv) => lots[niv].exercices;
  const parId = new Map(); for (const n of niveaux) for (const x of exercices(n)) parId.set(x.id, x);

  function menu() {
    document.body.classList.remove('en-exercice'); vider(racine);
    racine.append(el('div', { classe: 'ligne haut' }, boutonRetour(retour), el('h2', { texte: `Atelier d’exercices (outil de test, version ${version})` })),
      el('p', { classe: 'aide', texte: `${niveaux.length} lots chargés, ${parId.size} exercices. Aucune donnée n’est enregistrée : le journal reste sur cet écran.` }));
    const radios = (nom, valeurs, courant, onChange) => { const d = el('div', { classe: 'choix', role: 'radiogroup', 'aria-label': nom }); for (const [v, t] of valeurs) { const i = el('input', { type: 'radio', name: nom, value: String(v) }); if (String(v) === String(courant)) i.checked = true; i.addEventListener('change', () => onChange(v)); d.append(el('label', {}, i, document.createTextNode(t))); } return d; };
    const matieres = [...new Set(niveaux.map((n) => n.split('-')[0]))];
    const gabarits = (niv) => ['tous', ...new Set(exercices(niv).map((x) => x.gabarit))];
    const zoneNiveau = el('div', {}); const zoneGabarit = el('div', {});
    const dessinerChoix = () => {
      vider(zoneNiveau); vider(zoneGabarit);
      zoneNiveau.append(el('p', { classe: 'aide', texte: 'Niveau' }), radios('Niveau', niveaux.filter((n) => n.startsWith(selection.matiere)).map((n) => [n, n]), selection.niveau, (v) => { selection.niveau = v; selection.gabarit = 'tous'; dessinerChoix(); }));
      zoneGabarit.append(el('p', { classe: 'aide', texte: 'Gabarit' }), radios('Gabarit', gabarits(selection.niveau).map((g) => [g, g === 'tous' ? 'tous' : g]), selection.gabarit, (v) => { selection.gabarit = v; }));
    };
    dessinerChoix();
    const carteChoix = el('div', { classe: 'carte' }, el('p', { classe: 'aide', texte: 'Matière' }), radios('Matière', matieres.map((m) => [m, m === 'FRA' ? 'Fractions (FRA)' : 'Accord sujet-verbe (ACC)']), selection.matiere, (v) => { selection.matiere = v; selection.niveau = niveaux.find((n) => n.startsWith(v)); selection.gabarit = 'tous'; dessinerChoix(); }), zoneNiveau, zoneGabarit);
    const tirer = el('button', { type: 'button', classe: 'btn', id: 'tirer', texte: 'Tirer un exercice' });
    tirer.addEventListener('click', () => { const liste = exercices(selection.niveau).filter((x) => selection.gabarit === 'tous' || x.gabarit === selection.gabarit); const choix = liste.filter((x) => !dernier || x.id !== dernier.id); const pool = choix.length ? choix : liste; jouer(pool[Math.floor(rngSysteme() * pool.length)]); });
    const idSaisie = el('input', { type: 'text', classe: 'champ-id', id: 'id-exercice', placeholder: 'FRA-N1-0001', 'aria-label': 'Identifiant d’un exercice', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    const ouvrir = el('button', { type: 'button', classe: 'btn sec', id: 'ouvrir', texte: 'Ouvrir cet exercice' }); const msg = el('p', { classe: 'msg', role: 'status' });
    ouvrir.addEventListener('click', () => { const x = parId.get(idSaisie.value.trim().toUpperCase()); if (x) jouer(x); else msg.textContent = 'Identifiant inconnu.'; });
    racine.append(carteChoix, el('div', { classe: 'ligne' }, tirer), el('div', { classe: 'carte' }, el('p', { classe: 'aide', texte: 'Ouvrir un exercice précis' }), el('div', { classe: 'ligne' }, idSaisie, ouvrir), msg), carteReglages(), carteJournal());
  }

  function carteReglages() {
    const c = el('div', { classe: 'carte', id: 'reglages' }, el('h2', { texte: 'Réglages de présentation' }), el('p', { classe: 'aide', texte: 'Conservés sur cet iPad. Valeurs par défaut validées : ↓, 64 pt, au relâchement, texte normal.' }));
    for (const [k, [titre, valeurs]] of Object.entries(LIBELLES)) {
      const d = el('div', { classe: 'choix', role: 'radiogroup', 'aria-label': titre }); c.append(el('p', { classe: 'aide', texte: titre }));
      for (const v of CHOIX_REGLAGES[k]) { const i = el('input', { type: 'radio', name: 'r-' + k, value: String(v), 'data-reglage': k }); if (String(reglages[k]) === String(v)) i.checked = true; i.addEventListener('change', async () => { reglages = await ecrireReglages(depot, { ...reglages, [k]: v }); }); d.append(el('label', {}, i, document.createTextNode(valeurs[v]))); }
      c.append(d);
    }
    const b = el('button', { type: 'button', classe: 'btn sec', texte: 'Valeurs par défaut' }); b.addEventListener('click', async () => { reglages = await ecrireReglages(depot, { ...DEFAUT }); menu(); }); c.append(el('div', { classe: 'ligne' }, b));
    return c;
  }
  function carteJournal() {
    const pre = el('pre', { classe: 'detail', id: 'journal', texte: journal.length ? journal.join('\n') : '(aucun exercice joué)' }); const etat = el('p', { classe: 'aide', 'aria-live': 'polite' });
    const copier = el('button', { type: 'button', classe: 'btn sec', texte: 'Copier le journal' });
    copier.addEventListener('click', async () => { try { await navigator.clipboard.writeText(journal.join('\n')); etat.textContent = 'Journal copié.'; } catch (_) { const r = document.createRange(); r.selectNodeContents(pre); const s = document.getSelection(); s.removeAllRanges(); s.addRange(r); etat.textContent = 'Copie automatique impossible : le texte est sélectionné, utilise « Copier » du menu.'; } });
    const effacer = el('button', { type: 'button', classe: 'btn sec', texte: 'Vider le journal' }); effacer.addEventListener('click', () => { journal.length = 0; pre.textContent = '(aucun exercice joué)'; });
    return el('div', { classe: 'carte' }, el('h2', { texte: 'Journal (en mémoire)' }), pre, el('div', { classe: 'ligne' }, copier, effacer), etat);
  }

  function barreAtelier(ex, extra = []) {
    const b = el('button', { type: 'button', classe: 'btn sec petit', id: 'vers-menu', texte: 'Menu de l’atelier' }); b.addEventListener('click', menu);
    return el('div', { classe: 'barre-atelier' }, b, el('span', { classe: 'identifiant', texte: ex.id }), ...extra);
  }
  function jouer(ex) {
    document.body.classList.add('en-exercice'); vider(racine); dernier = ex;
    const c = creerExercice({ ex, config: CONFIG_DEFAUT, rng: rngSysteme, horloge, reglages, surEvenement: () => {}, montrerReponse: true,
      surFin: (resultat, presente) => { journal.push(ligneJournal(resultat, presente, horloge.maintenant())); apres(presente, resultat); } });
    racine.append(barreAtelier(ex), c.noeud); c.focus();
  }
  function apres(ex, r) {
    vider(racine);
    const exemple = el('button', { type: 'button', classe: 'btn sec', id: 'voir-exemple', texte: 'Voir l’exemple travaillé' }); exemple.addEventListener('click', () => { vider(racine); racine.append(barreAtelier(ex), creerExempleTravaille({ ex, reglages, surCompris: () => apres(ex, r) }).noeud); });
    const jumeau = el('button', { type: 'button', classe: 'btn sec', id: 'jouer-jumeau', texte: 'Jouer le jumeau' }); jumeau.addEventListener('click', () => { const j = parId.get(ex.jumeau_id); if (j) jouer(j); });
    const meme = el('button', { type: 'button', classe: 'btn', id: 'un-autre', texte: 'Un autre exercice' }); meme.addEventListener('click', () => { const liste = exercices(ex.competence_id).filter((x) => x.id !== ex.id && (selection.gabarit === 'tous' || x.gabarit === selection.gabarit)); jouer((liste.length ? liste : exercices(ex.competence_id))[Math.floor(rngSysteme() * (liste.length || exercices(ex.competence_id).length))]); });
    racine.append(barreAtelier(ex), el('div', { classe: 'carte' }, el('h2', { texte: 'Exercice terminé' }), el('pre', { classe: 'detail', id: 'dernier-resultat', texte: JSON.stringify(r, null, 1) }), el('div', { classe: 'ligne' }, meme, exemple, jumeau)));
  }
  menu();
}
function boutonRetour(retour) { const b = el('button', { type: 'button', classe: 'btn sec petit', id: 'vers-technique', texte: '← Page technique' }); b.addEventListener('click', retour); return b; }
