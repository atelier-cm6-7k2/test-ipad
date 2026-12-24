// serie_exercice.js : l'exercice court de la série. UN SEUL essai, pas d'aide, pas de « tentative suivante ». Une réponse fausse ne s'affiche JAMAIS en rouge :
// la bonne réponse est montrée sur un fond neutre, l'enfant appuie sur « Suivant ». Rien n'est noté ni compté devant l'enfant, aucun temps n'est affiché.
// Le texte est écrit par textContent. Les saisies sont celles du tuteur (clavier de l'écran avec chiffres_max, clavier du système, choix).
import { el, creerClavier, creerChampTexte, creerChoix, brancher } from './composants.js';
import { corriger, ordreChoix } from './serie_correction.js';
import { dessinerFigureSerie, dessinerMotif } from './figures_serie.js';
import { typo } from './messages.js';
import { TEXTES_ENFANT } from './serie_textes.js';

// options : { ex, reglages, horloge, aleatoire, surInteraction(ms), surFin({ juste, passe, reponse, debut_ms, fin_ms }) }
export function creerExerciceSerie({ ex, reglages, horloge, aleatoire = Math.random, surInteraction, surFin }) {
  const debut_ms = horloge.maintenant(); let termine = false;
  const note = () => { if (surInteraction) surInteraction(horloge.maintenant()); };
  const racine = el('section', { classe: `exercice serie t${reglages.taille_touche} f-${reglages.police} g-${ex.type}`, 'data-exercice': ex.id, 'data-type': ex.type });
  const enonce = el('div', { classe: 'enonce' }, el('p', { classe: 'consigne', texte: typo(ex.consigne) }));
  if (ex.type === 'vrai_faux') enonce.append(el('p', { classe: 'affirmation', texte: typo(ex.affirmation) }));
  if (ex.figure && ex.figure.type !== undefined) enonce.append(dessinerFigureSerie(ex.figure));
  const indice = ex.indice ? el('p', { classe: 'indice-serie cache', texte: typo(ex.indice) }) : null;   // l'indice écrit par l'expert n'est PAS montré : un seul essai, sans aide (il reste dans le contenu pour la relecture)
  void indice;
  const retour = el('p', { classe: 'retour retour-serie', role: 'status', 'aria-live': 'polite' });
  enonce.append(retour);

  const valider = el('button', { type: 'button', classe: 'btn valider', 'aria-disabled': 'true', texte: TEXTES_ENFANT.valider });
  const majValider = () => valider.setAttribute('aria-disabled', saisie.complet() ? 'false' : 'true');
  let saisie; let choixAffiches = null;
  if (ex.type === 'saisie_nombre') {
    saisie = creerClavier({ mode: 'nombre', reglages, chiffresMax: ex.chiffres_max === undefined ? 3 : ex.chiffres_max, surChange: () => { if (saisie) { majValider(); note(); } } });
    if (ex.unite) enonce.append(el('p', { classe: 'unite-serie', texte: `Réponse en ${ex.unite}` }));
  } else if (ex.type === 'saisie_texte') {
    saisie = creerChampTexte({ surSaisie: () => { majValider(); note(); }, surEntree: () => tenter() });
  } else if (ex.type === 'qcm') {
    choixAffiches = ordreChoix(ex, aleatoire);
    saisie = creerChoix({ choix: choixAffiches, reglages, groupe: 'Réponses possibles', surChoix: () => { majValider(); note(); } });
    choixAffiches.forEach((c) => { if (c.figure) { const b = saisie.noeud.querySelector(`[data-choix="${c.id}"]`); if (b) b.insertBefore(dessinerMotif(c.figure, { description: false }), b.querySelector('.choix-texte')); } });
  } else {
    saisie = creerChoix({ choix: [{ id: 'vrai', texte: TEXTES_ENFANT.vrai }, { id: 'faux', texte: TEXTES_ENFANT.faux }], reglages, groupe: 'Vrai ou faux', surChoix: () => { majValider(); note(); } });
  }
  majValider();
  const bPasse = el('button', { type: 'button', classe: 'btn sec passe', texte: TEXTES_ENFANT.je_passe });
  const bSuivant = el('button', { type: 'button', classe: 'btn suivant cache', texte: TEXTES_ENFANT.suivant });
  racine.append(enonce, el('div', { classe: 'reponse' }, saisie.noeud, el('div', { classe: 'actions' }, valider, bPasse, bSuivant)));

  let bilan = null;
  function conclure(juste, passe, reponse) {
    if (termine) return; termine = true; note();
    const c = corriger(ex, ex.type === 'vrai_faux' && reponse !== null ? reponse === true : reponse);
    const fin_ms = horloge.maintenant();
    bilan = { juste: passe ? null : juste, passe, reponse: reponse === undefined ? null : reponse, debut_ms, fin_ms };
    saisie.desactiver(); if (ex.type === 'saisie_nombre') saisie.noeud.classList.add('clavier-masque');
    valider.classList.add('cache'); bPasse.classList.add('cache'); bSuivant.classList.remove('cache');
    // Jamais de rouge, jamais « faux » ou « raté » : une réponse juste est saluée ; sinon, la bonne réponse est montrée sur fond neutre.
    if (juste && !passe) { retour.textContent = typo(TEXTES_ENFANT.juste); retour.className = 'retour retour-serie juste'; }
    else { retour.textContent = typo(TEXTES_ENFANT.la_reponse_est(c.attendue)); retour.className = 'retour retour-serie neutre'; }
    racine.classList.add('termine'); if (bSuivant.focus) bSuivant.focus({ preventScroll: true });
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
  return { noeud: racine, focus: () => { if (saisie.focus) saisie.focus(); }, bilan: () => bilan };
}
