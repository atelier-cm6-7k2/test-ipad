// serie_exercice.js : l'exercice court de la série. UN SEUL essai, pas d'aide, pas de « tentative suivante ». Une réponse fausse ne s'affiche JAMAIS en rouge :
// la bonne réponse est montrée sur un fond neutre, l'enfant appuie sur « Suivant ». Rien n'est noté ni compté devant l'enfant, aucun temps n'est affiché.
// Le texte est écrit par textContent. Les saisies sont celles du tuteur (clavier de l'écran avec chiffres_max, clavier du système, choix).
import { el, creerClavier, creerChampTexte, creerChoix, brancher, ajouterTexteFractions } from './composants.js';
import { corriger, ordreChoix } from './serie_correction.js';
import { dessinerFigureSerie, dessinerMotif } from './figures_serie.js';
import { typo } from './messages.js';
import { copieDe } from './compte_rendu.mjs';
import { TEXTES_ENFANT } from './serie_textes.js';
import { etatIndices, avancerActif, NB_INDICES } from './serie_indices.mjs';

// options : { ex, reglages, horloge, aleatoire, surInteraction(ms), surFin({ juste, passe, reponse, debut_ms, fin_ms }) }
// serie-2e (décisions PM 235 à 253) : `indices` = les 3 textes de cet exercice (ou null), `delaiIndices` = réglage du parent, `progres` = { actif_ms, ouverts_a } repris si la séance reprend,
// `surProgres({ actif_ms, ouverts_a })` = enregistrement (à l'ouverture d'un indice, toutes les 10 s de temps actif, quand la page se masque).
export function creerExerciceSerie({ ex, texte = null, ecouter = null, reglages, horloge, aleatoire = Math.random, surInteraction, surFin, indices = null, delaiIndices = 60, progres = null, surProgres = null, culture = false, revoirLecon = null, documentRef = globalThis.document }) {
  const debut_ms = horloge.maintenant(); let termine = false;
  const note = () => { if (surInteraction) surInteraction(horloge.maintenant()); };
  const racine = el('section', { classe: `exercice serie t${reglages.taille_touche} f-${reglages.police} g-${ex.type}`, 'data-exercice': ex.id, 'data-type': ex.type });
  const enonce = el('div', { classe: 'enonce' }, ajouterTexteFractions(el('p', { classe: 'consigne' }), typo(ex.consigne)));
  if (ex.type === 'vrai_faux') enonce.append(ajouterTexteFractions(el('p', { classe: 'affirmation' }), typo(ex.affirmation)));
  if (ex.figure && ex.figure.type !== undefined) enonce.append(dessinerFigureSerie(ex.figure));
  // Trois indices : un bouton sous l'énoncé, avant la réponse ; chaque appui en ouvre un de plus, les précédents restent affichés ; après le 3e, le bouton disparaît ; aucun compteur, aucun rouge, rien qui clignote.
  const avecIndices = Array.isArray(indices) && indices.length === NB_INDICES && etatIndices({ delai: delaiIndices, actif_ms: 0, ouverts_a: [] }).jamais !== true;
  let actif_ms = progres && Number.isFinite(progres.actif_ms) ? Math.max(0, progres.actif_ms) : 0; const ouverts_a = progres && Array.isArray(progres.ouverts_a) ? progres.ouverts_a.slice(0, NB_INDICES).filter(Number.isFinite) : [];
  let dernierTick = horloge.maintenant(); let minuteur = null; let dernierEnreg = actif_ms;
  const zoneIndices = avecIndices ? el('div', { classe: 'indices-serie', id: 'indices-serie', role: 'status', 'aria-live': 'polite' }) : null;
  const boutonIndice = avecIndices ? el('button', { type: 'button', classe: 'btn sec indice-bouton', id: 'bouton-indice', texte: TEXTES_ENFANT.un_indice, 'aria-describedby': 'indice-attente' }) : null;
  const texteAttente = avecIndices ? el('p', { classe: 'aide indice-attente', id: 'indice-attente', texte: TEXTES_ENFANT.indice_attente }) : null;
  const montrerIndice = (k) => zoneIndices.append(ajouterTexteFractions(el('p', { classe: 'indice-ouvert', id: `indice-${k + 1}`, 'data-indice': String(k + 1) }), typo(indices[k])));
  const enregistrerProgres = () => { dernierEnreg = actif_ms; if (surProgres) surProgres({ actif_ms, ouverts_a: ouverts_a.slice() }); };
  const majIndices = () => {
    if (!avecIndices) return; const e = etatIndices({ delai: delaiIndices, actif_ms, ouverts_a });
    if (termine || e.termine) { boutonIndice.classList.add('cache'); texteAttente.classList.add('cache'); return; }
    boutonIndice.setAttribute('aria-disabled', e.disponible ? 'false' : 'true'); texteAttente.classList.toggle('cache', e.disponible);
    // serie-2f (décision PM 264) : avant le premier indice « Cherche d’abord. » ; entre deux indices « Essaie avec cet indice. »
    const mot = ouverts_a.length > 0 ? TEXTES_ENFANT.indice_essaie : TEXTES_ENFANT.indice_attente; if (texteAttente.textContent !== mot) texteAttente.textContent = mot;
  };
  const tick = () => { const m = horloge.maintenant(); actif_ms = avancerActif(actif_ms, dernierTick, m, documentRef && documentRef.hidden); dernierTick = m; majIndices(); if (actif_ms - dernierEnreg >= 10000) enregistrerProgres(); };
  const visibilite = () => { if (documentRef.hidden) { tick(); enregistrerProgres(); } else dernierTick = horloge.maintenant(); };
  if (avecIndices) {
    ouverts_a.forEach((_, k) => montrerIndice(k));
    boutonIndice.addEventListener('click', () => {
      tick(); const e = etatIndices({ delai: delaiIndices, actif_ms, ouverts_a }); if (termine || e.termine || !e.disponible) return;
      ouverts_a.push(actif_ms); montrerIndice(ouverts_a.length - 1); note(); enregistrerProgres(); majIndices();
    });
    enonce.append(boutonIndice, texteAttente, zoneIndices);
    minuteur = setInterval(tick, 1000); documentRef.addEventListener('visibilitychange', visibilite); majIndices();
  }
  const nettoyerIndices = () => { if (minuteur) { clearInterval(minuteur); minuteur = null; } if (documentRef && avecIndices) documentRef.removeEventListener('visibilitychange', visibilite); };
  const retour = el('p', { classe: 'retour retour-serie', role: 'status', 'aria-live': 'polite' });
  enonce.append(retour);

  const valider = el('button', { type: 'button', classe: 'btn valider', 'aria-disabled': 'true', texte: TEXTES_ENFANT.valider });
  const majValider = () => valider.setAttribute('aria-disabled', saisie.complet() ? 'false' : 'true');
  let saisie; let choixAffiches = null;
  if (ex.type === 'saisie_nombre') {
    saisie = creerClavier({ mode: 'nombre', reglages, chiffresMax: ex.chiffres_max === undefined ? 3 : ex.chiffres_max, surChange: () => { if (saisie) { majValider(); note(); } } });
    if (ex.unite) enonce.append(el('p', { classe: 'unite-serie', texte: `Réponse en ${ex.unite}` }));
  } else if (ex.type === 'saisie_texte') {
    saisie = creerChampTexte({ surSaisie: () => { majValider(); note(); }, surEntree: () => tenter(), clavier: reglages.clavier_app === true, declenchement: reglages.declenchement });
  } else if (ex.type === 'qcm') {
    choixAffiches = ordreChoix(ex, aleatoire);
    saisie = creerChoix({ choix: choixAffiches, reglages, groupe: 'Réponses possibles', surChoix: () => { majValider(); note(); } });
    choixAffiches.forEach((c) => { if (c.figure) { const b = saisie.noeud.querySelector(`[data-choix="${c.id}"]`); if (b) b.insertBefore(dessinerMotif(c.figure, { description: false }), b.querySelector('.choix-texte')); } });
  } else {
    saisie = creerChoix({ choix: [{ id: 'vrai', texte: TEXTES_ENFANT.vrai }, { id: 'faux', texte: TEXTES_ENFANT.faux }], reglages, groupe: 'Vrai ou faux', surChoix: () => { majValider(); note(); } });
  }
  majValider();
  const bPasse = el('button', { type: 'button', classe: `btn sec passe${culture ? ' cache' : ''}`, texte: TEXTES_ENFANT.je_passe });      // serie-2g (323 à 326) : moment découverte = un seul essai, pas de « Je passe », pas d'indices
  const bSuivant = el('button', { type: 'button', classe: 'btn suivant cache', texte: TEXTES_ENFANT.suivant });
  const bRevoir = revoirLecon ? el('button', { type: 'button', classe: 'btn sec revoir-lecon cache', id: 'revoir-lecon', texte: TEXTES_ENFANT.lecon_revoir }) : null;      // serie-2h (376) : « Revoir la leçon » seulement APRÈS la réponse
  // serie-2a (décisions PM 165, 166) : question de lecture : le texte reste affiché pendant la question (paysage : à côté ; portrait : au-dessus, avec défilement). Texte brut seulement (textContent).
  if (texte) {
    racine.classList.add('avec-texte');
    const panneau = el('article', { classe: 'texte-lecture', 'aria-labelledby': 'texte-lecture-titre', tabindex: '0' }, el('h2', { id: 'texte-lecture-titre', texte: typo(texte.titre) }));
    for (const p of texte.paragraphes) panneau.append(ajouterTexteFractions(el('p'), typo(p)));
    racine.append(panneau);
  }
  // serie-2a (décision PM 168) : bouton « Écouter », seulement si le parent a allumé le son, qu'une voix anglaise existe et que l'exercice a un mot à dire. Jamais de lecture automatique.
  if (ecouter && typeof ex.dire_en === 'string' && ex.dire_en) {
    const b = el('button', { type: 'button', classe: 'btn sec ecouter', id: 'ecouter-mot', texte: TEXTES_ENFANT.ecouter, lang: 'fr' });
    b.addEventListener('click', () => { note(); ecouter(ex.dire_en); }); enonce.insertBefore(b, retour);
  }
  racine.append(enonce, el('div', { classe: 'reponse', ...(ex.lang === 'en' ? { lang: 'en' } : {}) }, saisie.noeud, el('div', { classe: 'actions' }, valider, bPasse, bSuivant, ...(bRevoir ? [bRevoir] : []))));

  let bilan = null;
  function conclure(juste, passe, reponse) {
    if (termine) return; termine = true; note(); if (avecIndices) { tick(); nettoyerIndices(); }
    const c = corriger(ex, ex.type === 'vrai_faux' && reponse !== null ? reponse === true : reponse);
    const fin_ms = horloge.maintenant();
    bilan = { juste: passe ? null : juste, passe, reponse: reponse === undefined ? null : reponse, debut_ms, fin_ms, copie: copieDe(ex, choixAffiches, texte), ...(avecIndices ? { indices: ouverts_a.length } : {}) };   // serie-2c (190) : copie de ce qui a été affiché, pour le compte rendu du parent
    saisie.desactiver(); if (ex.type === 'saisie_nombre') saisie.noeud.classList.add('clavier-masque');
    valider.classList.add('cache'); bPasse.classList.add('cache'); bSuivant.classList.remove('cache'); if (bRevoir) bRevoir.classList.remove('cache');
    // Jamais de rouge, jamais « faux » ou « raté » : une réponse juste est saluée ; sinon, la bonne réponse est montrée sur fond neutre.
    if (culture) {       // serie-2g (325) : juste ou non, la bonne réponse puis « Le savais-tu ? » ; jamais de rouge, jamais « faux »
      retour.textContent = ''; ajouterTexteFractions(retour, typo(juste && !passe ? `${TEXTES_ENFANT.juste} ${TEXTES_ENFANT.la_reponse_est(c.attendue)}` : TEXTES_ENFANT.la_reponse_est(c.attendue))); retour.className = `retour retour-serie ${juste && !passe ? 'juste' : 'neutre'}`;
      if (ex.le_savais_tu) enonce.append(el('div', { classe: 'savais-tu', id: 'savais-tu' }, el('h2', { classe: 'savais-tu-titre', texte: TEXTES_ENFANT.savais_tu }), el('p', { classe: 'savais-tu-texte', texte: typo(ex.le_savais_tu) })));
    } else
    if (juste && !passe) { retour.textContent = typo(TEXTES_ENFANT.juste); retour.className = 'retour retour-serie juste'; }
    else { retour.textContent = ''; ajouterTexteFractions(retour, typo(TEXTES_ENFANT.la_reponse_est(c.attendue))); retour.className = 'retour retour-serie neutre'; }
    majIndices(); racine.classList.add('termine'); if (bSuivant.focus) bSuivant.focus({ preventScroll: true });
  }
  function reponseBrute() { return ex.type === 'vrai_faux' ? saisie.valeur() === 'vrai' : saisie.valeur(); }
  function tenter() {
    if (termine) return;
    if (!saisie.complet()) { retour.textContent = saisie.manque(); retour.className = 'retour retour-serie info'; note(); return; }
    const r = reponseBrute(); conclure(corriger(ex, r).juste, false, r);
  }
  brancher(valider, tenter, reglages.declenchement);
  brancher(bPasse, () => { if (!termine) conclure(false, true, null); }, reglages.declenchement);
  bSuivant.addEventListener('click', () => { if (surFin && bilan) surFin(bilan); });
  if (bRevoir) bRevoir.addEventListener('click', () => { note(); revoirLecon(); });
  return { noeud: racine, focus: () => { if (saisie.focus) saisie.focus(); }, bilan: () => bilan };
}
